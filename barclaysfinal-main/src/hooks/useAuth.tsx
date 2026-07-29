import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { isAdmin, handleCoupaSSO, getCoupaUser, COUPA_AUTH_EVENT } from "@/lib/auth";

interface AuthContextType {
  user: any;
  isAdminUser: boolean;
  loading: boolean;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({ user: null, isAdminUser: false, loading: true, refreshAuth: async () => {} });

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<any>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    // First check for Coupa SSO in URL params or localStorage
    const coupaUser = handleCoupaSSO() || getCoupaUser();
    if (coupaUser) {
      // Ensure Coupa user also has a valid Supabase session for RLS
      try {
        const COUPA_USERS_PASSWORDS: Record<string, string> = {
          "rk@ditserv.com": "Admin123",
          "arvinder.singh@dwmpl.com": "Admin123",
          "pankaj.sehgal@ditserv.com": "Admin123",
          "neeraj_1804@outlook.com": "Admin123",
          "prashant.sikarwar@ditserv.com": "Shivi@21"
        };
        const password = COUPA_USERS_PASSWORDS[coupaUser.email];
        if (password) {
          let { data: { session } } = await supabase.auth.getSession();
          if (!session?.user || session.user.email !== coupaUser.email) {
            let { error: signInErr } = await supabase.auth.signInWithPassword({ email: coupaUser.email, password });
            if (signInErr) {
              const fullName = coupaUser.email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase());
              try {
                await supabase.auth.signUp({ email: coupaUser.email, password, options: { data: { full_name: fullName, email: coupaUser.email } } });
              } catch (signupErr) { /* ignore: user may already exist */ }
              try {
                await supabase.auth.signInWithPassword({ email: coupaUser.email, password });
              } catch (signinErr2) { /* ignore: fallback to guest mode */ }
            }
            // Get the new session after sign in
            ({ data: { session } } = await supabase.auth.getSession());
          }
          // Use REAL Supabase user object with UUID id, NOT email as id!
          if (session?.user) {
            setUser(session.user);
            setIsAdminUser(coupaUser.isAdmin);
            setLoading(false);
            return;
          }
        }
      } catch (e) {
        console.error("Auto-sync Coupa user to Supabase failed (non-critical):", e);
      }

      // Fallback (if Supabase sync failed): use localstorage as guest mode (local cart only)
      setUser({ email: coupaUser.email, id: coupaUser.email });
      setIsAdminUser(coupaUser.isAdmin);
      setLoading(false);
      return;
    }

    // Fallback to Supabase auth
    const { data: { session } } = await supabase.auth.getSession();
    const currentUser = session?.user ?? null;
    if (currentUser) {
      setUser(currentUser);
      if (currentUser.email === 'prashant.sikarwar@ditserv.com') {
        setIsAdminUser(true);
      } else {
        try {
          const admin = await isAdmin(currentUser.id);
          setIsAdminUser(admin);
        } catch (error) {
          console.error("Error checking admin status in hook:", error);
        }
      }
    } else {
      setUser(null);
      setIsAdminUser(false);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    refreshAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const currentUser = session?.user ?? null;
      if (currentUser) {
        setUser(currentUser);
        if (currentUser.email === 'prashant.sikarwar@ditserv.com') {
          setIsAdminUser(true);
        } else {
          const admin = await isAdmin(currentUser.id);
          setIsAdminUser(admin);
        }
      } else {
        const coupaUser = getCoupaUser();
        if (coupaUser) {
          setUser({ email: coupaUser.email, id: coupaUser.email });
          setIsAdminUser(coupaUser.isAdmin);
        } else {
          setUser(null);
          setIsAdminUser(false);
        }
      }
    });

    // Listen for Coupa auth change events (same tab)
    const handleCoupaAuthChange = (e: any) => {
      const coupaUser = e.detail?.user || getCoupaUser();
      if (coupaUser) {
        setUser({ email: coupaUser.email, id: coupaUser.email });
        setIsAdminUser(coupaUser.isAdmin);
      } else {
        refreshAuth();
      }
    };
    window.addEventListener(COUPA_AUTH_EVENT, handleCoupaAuthChange);

    // Listen for storage events (cross-tab sync)
    const handleStorageChange = () => {
      refreshAuth();
    };
    window.addEventListener("storage", handleStorageChange);

    // Listen for window focus (re-check auth when user comes back to tab)
    const handleFocus = () => {
      refreshAuth();
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      subscription.unsubscribe();
      window.removeEventListener(COUPA_AUTH_EVENT, handleCoupaAuthChange);
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("focus", handleFocus);
    };
  }, [refreshAuth]);

  return (
    <AuthContext.Provider value={{ user, isAdminUser, loading, refreshAuth }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
