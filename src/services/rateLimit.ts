/**
 * Rate Limiting Service
 * 
 * Client-side rate limiting to prevent API abuse.
 * Works with Supabase to enforce server-side limits.
 */

import { supabase } from './supabase';
import * as SecureStore from 'expo-secure-store';
import { logError } from './errorTracking';

// Rate limit configurations
interface RateLimitConfig {
  maxRequests: number;
  windowMs: number; // Time window in milliseconds
}

const RATE_LIMITS: Record<string, RateLimitConfig> = {
  // Authentication
  'auth:login': { maxRequests: 5, windowMs: 60 * 1000 }, // 5 per minute
  'auth:signup': { maxRequests: 3, windowMs: 60 * 1000 }, // 3 per minute
  'auth:password_reset': { maxRequests: 3, windowMs: 60 * 1000 }, // 3 per minute
  
  // Run operations
  'run:create': { maxRequests: 10, windowMs: 60 * 1000 }, // 10 per minute
  'run:join': { maxRequests: 20, windowMs: 60 * 1000 }, // 20 per minute
  'run:leave': { maxRequests: 20, windowMs: 60 * 1000 }, // 20 per minute
  
  // Messaging
  'message:send': { maxRequests: 30, windowMs: 60 * 1000 }, // 30 per minute
  'comment:create': { maxRequests: 20, windowMs: 60 * 1000 }, // 20 per minute
  
  // Social
  'rating:create': { maxRequests: 10, windowMs: 60 * 1000 }, // 10 per minute
  'connection:request': { maxRequests: 20, windowMs: 60 * 1000 }, // 20 per minute
  
  // Search/Discovery
  'search:runs': { maxRequests: 60, windowMs: 60 * 1000 }, // 60 per minute
  'search:facilities': { maxRequests: 60, windowMs: 60 * 1000 }, // 60 per minute
  
  // Uploads
  'upload:image': { maxRequests: 10, windowMs: 60 * 1000 }, // 10 per minute
  
  // Generic API calls
  'api:read': { maxRequests: 100, windowMs: 60 * 1000 }, // 100 per minute
  'api:write': { maxRequests: 50, windowMs: 60 * 1000 }, // 50 per minute
};

// In-memory request tracking
const requestCounts: Map<string, { count: number; resetTime: number }> = new Map();

/**
 * Check if an action is rate limited
 */
export function isRateLimited(action: string): boolean {
  const config = RATE_LIMITS[action] || RATE_LIMITS['api:read'];
  const key = action;
  const now = Date.now();
  
  const current = requestCounts.get(key);
  
  if (!current || now >= current.resetTime) {
    // Window expired, reset counter
    requestCounts.set(key, { count: 1, resetTime: now + config.windowMs });
    return false;
  }
  
  if (current.count >= config.maxRequests) {
    return true;
  }
  
  // Increment counter
  current.count++;
  return false;
}

/**
 * Get remaining requests for an action
 */
export function getRemainingRequests(action: string): number {
  const config = RATE_LIMITS[action] || RATE_LIMITS['api:read'];
  const key = action;
  const now = Date.now();
  
  const current = requestCounts.get(key);
  
  if (!current || now >= current.resetTime) {
    return config.maxRequests;
  }
  
  return Math.max(0, config.maxRequests - current.count);
}

/**
 * Get time until rate limit resets (in milliseconds)
 */
export function getResetTime(action: string): number {
  const key = action;
  const now = Date.now();
  
  const current = requestCounts.get(key);
  
  if (!current || now >= current.resetTime) {
    return 0;
  }
  
  return current.resetTime - now;
}

/**
 * Decorator to rate limit async functions
 */
export function withRateLimit<T extends (...args: any[]) => Promise<any>>(
  action: string,
  fn: T
): T {
  return (async (...args: Parameters<T>): Promise<ReturnType<T>> => {
    if (isRateLimited(action)) {
      throw new RateLimitError(getResetTime(action));
    }
    return fn(...args);
  }) as T;
}

/**
 * Rate limited fetch wrapper
 */
export async function rateLimitedFetch(
  action: string,
  url: string,
  options?: RequestInit
): Promise<Response> {
  if (isRateLimited(action)) {
    const resetTime = getResetTime(action);
    throw new Error(
      `Rate limit exceeded. Please try again in ${Math.ceil(resetTime / 1000)} seconds.`
    );
  }
  
  return fetch(url, options);
}

/**
 * Server-side rate limit check (uses Supabase)
 */
export async function checkServerRateLimit(
  userId: string,
  action: string
): Promise<{ allowed: boolean; remaining: number; resetAt: Date }> {
  try {
    const { data, error } = await supabase.rpc('check_rate_limit', {
      p_user_id: userId,
      p_action: action,
    });
    
    if (error) {
      // On error, allow the request (fail open) but report for visibility
      logError(error, 'warning', { context: 'checkServerRateLimit', action, user_id: userId }).catch(() => {});
      return { allowed: true, remaining: 999, resetAt: new Date() };
    }

    return data || { allowed: true, remaining: 999, resetAt: new Date() };
  } catch (e) {
    // Fail open on network errors but report for visibility
    logError(e instanceof Error ? e : new Error(String(e)), 'warning', { context: 'checkServerRateLimit', action, user_id: userId }).catch(() => {});
    return { allowed: true, remaining: 999, resetAt: new Date() };
  }
}

/**
 * Persistent rate limit tracking (survives app restart)
 */
export class PersistentRateLimiter {
  private storageKey: string;
  private config: RateLimitConfig;
  
  constructor(action: string) {
    this.storageKey = `ratelimit:${action}`;
    this.config = RATE_LIMITS[action] || RATE_LIMITS['api:read'];
  }
  
  async isLimited(): Promise<boolean> {
    try {
      const stored = await SecureStore.getItemAsync(this.storageKey);
      if (!stored) return false;
      
      const data = JSON.parse(stored);
      const now = Date.now();
      
      if (now >= data.resetTime) {
        await SecureStore.deleteItemAsync(this.storageKey);
        return false;
      }
      
      return data.count >= this.config.maxRequests;
    } catch (e) {
      logError(e instanceof Error ? e : new Error(String(e)), 'warning', { context: 'PersistentRateLimiter.isLimited', storageKey: this.storageKey }).catch(() => {});
      return false; // Fail open: allow on storage error
    }
  }
  
  async increment(): Promise<void> {
    try {
      const stored = await SecureStore.getItemAsync(this.storageKey);
      const now = Date.now();
      
      let data = stored ? JSON.parse(stored) : null;
      
      if (!data || now >= data.resetTime) {
        data = { count: 1, resetTime: now + this.config.windowMs };
      } else {
        data.count++;
      }
      
      await SecureStore.setItemAsync(this.storageKey, JSON.stringify(data));
    } catch (e) {
      logError(e instanceof Error ? e : new Error(String(e)), 'warning', { context: 'PersistentRateLimiter.increment', storageKey: this.storageKey }).catch(() => {});
    }
  }
}

/**
 * Rate limit error class
 */
export class RateLimitError extends Error {
  code = 'RATE_LIMIT_EXCEEDED';
  resetTime: number;
  
  constructor(resetTime: number) {
    super(`Rate limit exceeded. Try again in ${Math.ceil(resetTime / 1000)} seconds.`);
    this.resetTime = resetTime;
    this.name = 'RateLimitError';
  }
}

/**
 * Check rate limit and throw if exceeded
 */
export function checkRateLimit(action: string): void {
  if (isRateLimited(action)) {
    throw new RateLimitError(getResetTime(action));
  }
}

// Export config for testing
export { RATE_LIMITS };
