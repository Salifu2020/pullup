/**
 * Error Tracking Service
 * 
 * Free error tracking using Supabase - no external service needed.
 * Logs crashes, errors, and issues to your existing database.
 */

import { supabase } from './supabase';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Types
export interface ErrorLog {
  id: string;
  error_type: 'crash' | 'error' | 'warning' | 'unhandled_rejection' | 'network';
  message: string;
  stack_trace?: string;
  component_stack?: string;
  user_id?: string;
  device_info: DeviceInfo;
  app_version: string;
  extra_data?: Record<string, any>;
  created_at: string;
}

interface DeviceInfo {
  platform: string;
  os_version?: string;
  app_version: string;
  expo_version?: string;
  device_name?: string;
}

// Get device info
function getDeviceInfo(): DeviceInfo {
  return {
    platform: Platform.OS,
    os_version: Platform.Version?.toString(),
    app_version: Constants.expoConfig?.version || '1.0.0',
    expo_version: Constants.expoConfig?.sdkVersion,
    device_name: Constants.deviceName,
  };
}

// Get current user ID safely
async function getCurrentUserId(): Promise<string | null> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    return user?.id || null;
  } catch {
    return null;
  }
}

/**
 * Log an error to Supabase
 */
export async function logError(
  error: Error | string,
  type: ErrorLog['error_type'] = 'error',
  extraData?: Record<string, any>
): Promise<void> {
  try {
    const errorMessage = typeof error === 'string' ? error : error.message;
    const stackTrace = typeof error === 'string' ? undefined : error.stack;
    const userId = await getCurrentUserId();

    await supabase.from('error_logs').insert({
      error_type: type,
      message: errorMessage.slice(0, 1000), // Limit message length
      stack_trace: stackTrace?.slice(0, 5000), // Limit stack trace
      user_id: userId,
      device_info: getDeviceInfo(),
      app_version: Constants.expoConfig?.version || '1.0.0',
      extra_data: extraData,
    });
  } catch (e) {
    // Don't throw - error logging should never break the app
    console.error('Failed to log error:', e);
  }
}

/**
 * Log a crash (unhandled exception)
 */
export async function logCrash(
  error: Error,
  componentStack?: string
): Promise<void> {
  await logError(error, 'crash', { component_stack: componentStack });
}

/**
 * Log a warning
 */
export async function logWarning(
  message: string,
  extraData?: Record<string, any>
): Promise<void> {
  await logError(message, 'warning', extraData);
}

/**
 * Log a network error
 */
export async function logNetworkError(
  url: string,
  status: number,
  message: string
): Promise<void> {
  await logError(message, 'network', { url, status });
}

/**
 * Set up global error handlers
 */
export function initErrorTracking(): void {
  // Handle unhandled JS errors
  const originalHandler = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler(async (error: Error, isFatal?: boolean) => {
    await logError(error, isFatal ? 'crash' : 'unhandled_rejection');
    originalHandler?.(error, isFatal);
  });

  // Handle unhandled promise rejections
  const originalRejectionHandler = (global as any).onunhandledrejection;
  (global as any).onunhandledrejection = async (event: any) => {
    const error = event?.reason || 'Unhandled Promise Rejection';
    await logError(
      error instanceof Error ? error : new Error(String(error)),
      'unhandled_rejection'
    );
    originalRejectionHandler?.(event);
  };
}

/**
 * Wrap an async function with error tracking
 */
export function withErrorTracking<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  context?: string
): T {
  return (async (...args: Parameters<T>): Promise<ReturnType<T>> => {
    try {
      return await fn(...args);
    } catch (error) {
      await logError(
        error instanceof Error ? error : new Error(String(error)),
        'error',
        { context, args: JSON.stringify(args).slice(0, 500) }
      );
      throw error;
    }
  }) as T;
}

/**
 * Higher-order component for error boundary integration
 */
export async function reportErrorBoundary(
  error: Error,
  componentStack: string
): Promise<void> {
  await logCrash(error, componentStack);
}
