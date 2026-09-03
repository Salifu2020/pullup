import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { Session, User as SupabaseUser } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import { authAudit } from '../services/securityAudit';
import { logError } from '../services/errorTracking';
import { flushAnalytics, resetUser } from '../services/analytics';

interface AuthContextType {
  user: SupabaseUser | null;
  session: Session | null;
  loading: boolean;
  isAdmin: boolean;
  adminLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name?: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminLoading, setAdminLoading] = useState(true);
  const suspendNoticeShown = useRef(false);

  useEffect(() => {
    if (!user) {
      suspendNoticeShown.current = false;
      return;
    }

    let cancelled = false;
    supabase
      .from('users')
      .select('account_status, suspended_until, suspend_reason')
      .eq('id', user.id)
      .maybeSingle()
      .then(async ({ data, error }) => {
        if (cancelled || error || !data) return;
        const until = data.suspended_until ? new Date(data.suspended_until).getTime() : null;
        const activeSuspend =
          data.account_status === 'suspended' && (until == null || until > Date.now());
        if (!activeSuspend) return;
        if (!suspendNoticeShown.current) {
          suspendNoticeShown.current = true;
          Alert.alert(
            'Account suspended',
            data.suspend_reason ||
              'This account is suspended. You can still browse after signing out, but you cannot post or join runs.'
          );
        }
        await supabase.auth.signOut();
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Check admin status whenever user changes
  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      setAdminLoading(false);
      return;
    }

    let cancelled = false;
    setAdminLoading(true);

    supabase
      .from('admins')
      .select('user_id')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          logError(error, 'warning', { context: 'admin_check', user_id: user.id }).catch(() => {});
          setIsAdmin(false);
        } else {
          setIsAdmin(!!data);
        }
        setAdminLoading(false);
      });

    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (email: string, password: string, name?: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: name ? { data: { name } } : undefined,
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    await flushAnalytics();
    resetUser();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    await authAudit.logout();
  }, []);

  const value = useMemo(
    () => ({
      user,
      session,
      loading,
      isAdmin,
      adminLoading,
      signIn,
      signUp,
      signOut,
    }),
    [user, session, loading, isAdmin, adminLoading, signIn, signUp, signOut]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
