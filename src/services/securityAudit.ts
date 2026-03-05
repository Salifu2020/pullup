/**
 * Security Audit Service
 * 
 * Provides logging and monitoring of security-relevant events.
 */

import { supabase } from './supabase';
import { maskEmail } from './encryption';

// Event types
export type SecurityEventType =
  | 'auth_login'
  | 'auth_logout'
  | 'auth_failed_login'
  | 'auth_password_change'
  | 'auth_password_reset'
  | 'auth_session_expired'
  | 'data_access'
  | 'data_export'
  | 'data_delete'
  | 'data_encryption'
  | 'data_decryption'
  | 'profile_update'
  | 'sensitive_field_update'
  | 'permission_denied'
  | 'rate_limit_exceeded'
  | 'suspicious_activity'
  | 'account_locked'
  | 'account_unlocked'
  | 'admin_action'
  | 'api_key_used'
  | 'location_access';

export type AuditAction = 
  | 'create' 
  | 'read' 
  | 'update' 
  | 'delete' 
  | 'login' 
  | 'logout' 
  | 'attempt' 
  | 'export'
  | 'deny'
  | 'grant';

export type AuditStatus = 'success' | 'failure' | 'blocked' | 'warning';

export interface SecurityAuditLog {
  id: string;
  event_type: SecurityEventType;
  user_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  resource_type: string | null;
  resource_id: string | null;
  action: AuditAction;
  status: AuditStatus;
  details: Record<string, any> | null;
  created_at: string;
}

export interface LogSecurityEventParams {
  eventType: SecurityEventType;
  action: AuditAction;
  resourceType?: string;
  resourceId?: string;
  status?: AuditStatus;
  details?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

/**
 * Log a security event
 */
export async function logSecurityEvent(params: LogSecurityEventParams): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    
    const { error } = await supabase
      .from('security_audit_log')
      .insert({
        event_type: params.eventType,
        user_id: user?.id || null,
        ip_address: params.ipAddress || null,
        user_agent: params.userAgent || null,
        resource_type: params.resourceType || null,
        resource_id: params.resourceId || null,
        action: params.action,
        status: params.status || 'success',
        details: params.details || null,
      });

    if (error) {
      console.error('Failed to log security event:', error);
      // Don't throw - logging should not break the main flow
    }
  } catch (error) {
    console.error('Security audit logging error:', error);
  }
}

/**
 * Log authentication events
 */
export const authAudit = {
  async login(success: boolean, method: string = 'email'): Promise<void> {
    await logSecurityEvent({
      eventType: success ? 'auth_login' : 'auth_failed_login',
      action: success ? 'login' : 'attempt',
      status: success ? 'success' : 'failure',
      details: { method },
    });
  },

  async logout(): Promise<void> {
    await logSecurityEvent({
      eventType: 'auth_logout',
      action: 'logout',
      status: 'success',
    });
  },

  async passwordChange(): Promise<void> {
    await logSecurityEvent({
      eventType: 'auth_password_change',
      action: 'update',
      status: 'success',
    });
  },

  async passwordReset(email: string): Promise<void> {
    await logSecurityEvent({
      eventType: 'auth_password_reset',
      action: 'attempt',
      status: 'success',
      details: { email_masked: maskEmail(email) },
    });
  },

  async sessionExpired(): Promise<void> {
    await logSecurityEvent({
      eventType: 'auth_session_expired',
      action: 'logout',
      status: 'warning',
    });
  },
};

/**
 * Log data access events
 */
export const dataAudit = {
  async access(resourceType: string, resourceId?: string): Promise<void> {
    await logSecurityEvent({
      eventType: 'data_access',
      action: 'read',
      resourceType,
      resourceId,
      status: 'success',
    });
  },

  async export(resourceType: string): Promise<void> {
    await logSecurityEvent({
      eventType: 'data_export',
      action: 'export',
      resourceType,
      status: 'success',
    });
  },

  async delete(resourceType: string, resourceId?: string): Promise<void> {
    await logSecurityEvent({
      eventType: 'data_delete',
      action: 'delete',
      resourceType,
      resourceId,
      status: 'success',
    });
  },

  async encrypt(resourceType: string): Promise<void> {
    await logSecurityEvent({
      eventType: 'data_encryption',
      action: 'update',
      resourceType,
      status: 'success',
    });
  },

  async decrypt(resourceType: string): Promise<void> {
    await logSecurityEvent({
      eventType: 'data_decryption',
      action: 'read',
      resourceType,
      status: 'success',
    });
  },
};

/**
 * Log security violations
 */
export const securityAudit = {
  async permissionDenied(resourceType: string, resourceId?: string, reason?: string): Promise<void> {
    await logSecurityEvent({
      eventType: 'permission_denied',
      action: 'deny',
      resourceType,
      resourceId,
      status: 'blocked',
      details: { reason },
    });
  },

  async rateLimitExceeded(endpoint: string): Promise<void> {
    await logSecurityEvent({
      eventType: 'rate_limit_exceeded',
      action: 'deny',
      status: 'blocked',
      details: { endpoint },
    });
  },

  async suspiciousActivity(description: string, details?: Record<string, any>): Promise<void> {
    await logSecurityEvent({
      eventType: 'suspicious_activity',
      action: 'attempt',
      status: 'warning',
      details: { description, ...details },
    });
  },

  async accountLocked(reason: string): Promise<void> {
    await logSecurityEvent({
      eventType: 'account_locked',
      action: 'update',
      status: 'warning',
      details: { reason },
    });
  },
};

/**
 * Get audit logs for current user
 */
export async function getMyAuditLogs(
  limit: number = 50,
  offset: number = 0
): Promise<SecurityAuditLog[]> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from('security_audit_log')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Failed to get audit logs:', error);
    return [];
  }
}

/**
 * Get audit logs for admin view
 */
export async function getAuditLogs(
  filters?: {
    userId?: string;
    eventType?: SecurityEventType;
    startDate?: string;
    endDate?: string;
    status?: AuditStatus;
  },
  limit: number = 100,
  offset: number = 0
): Promise<SecurityAuditLog[]> {
  try {
    let query = supabase
      .from('security_audit_log')
      .select('*')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (filters?.userId) {
      query = query.eq('user_id', filters.userId);
    }
    if (filters?.eventType) {
      query = query.eq('event_type', filters.eventType);
    }
    if (filters?.status) {
      query = query.eq('status', filters.status);
    }
    if (filters?.startDate) {
      query = query.gte('created_at', filters.startDate);
    }
    if (filters?.endDate) {
      query = query.lte('created_at', filters.endDate);
    }

    const { data, error } = await query;

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Failed to get audit logs:', error);
    return [];
  }
}

/** Max events to fetch for security summary (avoids unbounded query) */
const SECURITY_SUMMARY_LIMIT = 500;

/**
 * Get security summary for a user
 */
export async function getUserSecuritySummary(userId: string): Promise<{
  totalEvents: number;
  failedLogins: number;
  lastLogin: string | null;
  lastActivity: string | null;
  suspiciousEvents: number;
}> {
  try {
    const [totalRes, failedRes, suspiciousRes, recentRes] = await Promise.all([
      supabase.from('security_audit_log').select('*', { count: 'exact', head: true }).eq('user_id', userId),
      supabase.from('security_audit_log').select('*', { count: 'exact', head: true }).eq('user_id', userId).eq('event_type', 'auth_failed_login'),
      supabase.from('security_audit_log').select('*', { count: 'exact', head: true }).eq('user_id', userId).eq('event_type', 'suspicious_activity'),
      supabase
        .from('security_audit_log')
        .select('event_type, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(SECURITY_SUMMARY_LIMIT),
    ]);

    const recentEvents = recentRes.data;
    if (!recentEvents?.length) {
      return {
        totalEvents: totalRes.count ?? 0,
        failedLogins: failedRes.count ?? 0,
        lastLogin: null,
        lastActivity: null,
        suspiciousEvents: suspiciousRes.count ?? 0,
      };
    }

    const logins = recentEvents.filter((e: { event_type: string }) => e.event_type === 'auth_login');

    return {
      totalEvents: totalRes.count ?? 0,
      failedLogins: failedRes.count ?? 0,
      lastLogin: logins[0]?.created_at ?? null,
      lastActivity: recentEvents[0]?.created_at ?? null,
      suspiciousEvents: suspiciousRes.count ?? 0,
    };
  } catch (error) {
    console.error('Failed to get security summary:', error);
    return {
      totalEvents: 0,
      failedLogins: 0,
      lastLogin: null,
      lastActivity: null,
      suspiciousEvents: 0,
    };
  }
}

/**
 * Check for suspicious login patterns
 */
export async function checkLoginPatterns(userId: string): Promise<{
  isNormal: boolean;
  alerts: string[];
}> {
  try {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    
    const { data: recentEvents } = await supabase
      .from('security_audit_log')
      .select('event_type, ip_address')
      .eq('user_id', userId)
      .in('event_type', ['auth_login', 'auth_failed_login'])
      .gte('created_at', oneHourAgo)
      .limit(200);

    const alerts: string[] = [];
    
    if (recentEvents) {
      // Check for multiple failed logins
      const failedLogins = recentEvents.filter(e => e.event_type === 'auth_failed_login');
      if (failedLogins.length >= 5) {
        alerts.push('Multiple failed login attempts detected');
      }

      // Check for logins from multiple IPs
      const uniqueIPs = new Set(recentEvents.map(e => e.ip_address).filter(Boolean));
      if (uniqueIPs.size > 3) {
        alerts.push('Logins from multiple IP addresses detected');
      }
    }

    return {
      isNormal: alerts.length === 0,
      alerts,
    };
  } catch (error) {
    console.error('Failed to check login patterns:', error);
    return { isNormal: true, alerts: [] };
  }
}

