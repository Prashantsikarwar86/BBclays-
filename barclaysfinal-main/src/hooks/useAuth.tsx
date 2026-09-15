import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { isAdmin, handleCoupaSSO, getCoupaUser, COUPA_AUTH_EVENT, getCoupaIsAdmin, consumeCoupaSSOToken, getSAMLUser, handlePunchOutSSO, getPunchOutIdentity, PunchOutIdentity } from "@/lib/auth";

interface AuthContextType {
  user: any;
  samlUser: any;
  punchOutIdentity: PunchOutIdentity | null;
  isPunchOutSession: boolean;
  isAdminUser: boolean;
  loading: boolean;
  refreshAuth: () => Promise<void>;
}

const syncGetInitialAuth = (): { user: any; isAdminUser: boolean; loading: boolean; punchOut: PunchOutIdentity | null; saml: any } => {
  // 0) PunchOut SSO is the HIGHEST priority (Coupa cXML PunchOutSetupRequest → auto-login)
  try {
    const { identity: punchOut, didAutoLogin } = handlePunchOutSSO();
    if (punchOut && didAutoLogin) {
      return {
        user: {
          email: punchOut.email,
          id: punchOut.email,
          full_name: punchOut.full_name,
          employee_id: punchOut.employee_id,
          role: punchOut.role,
          department: punchOut.department,
          location: punchOut.location,
          manager_email: punchOut.manager_email,
        },
        isAdminUser: punchOut.is_admin || punchOut.role === "admin" || punchOut.email === "prashant.sikarwar@ditserv.com",
        loading: true,
        punchOut,
        saml: getSAMLUser(),
      };
    }
  } catch {}

  // 1) SAML session is the strongest auth (actual Barclays IdP)
  try {
    const saml = getSAMLUser();
    if (saml) {
      return {
        user: { email: saml.email, id: saml.email, full_name: saml.full_name, employee_id: saml.employee_id, role: saml.role },
        isAdminUser: saml.role === "admin" || saml.email === "prashant.sikarwar@ditserv.com",
        loading: true,
        punchOut: getPunchOutIdentity(),
        saml,
      };
    }
  } catch {}

  // 2) Coupa SSO token handoff
  try {
    const fromToken = consumeCoupaSSOToken();
    if (fromToken) {
      return {
        user: { email: fromToken.email, id: fromToken.email },
        isAdminUser: fromToken.isAdmin,
        loading: true,
        punchOut: getPunchOutIdentity(),
        saml: null,
      };
    }
  } catch {}

  // 3) Legacy coupa_sso_user localStorage
  try {
    const stored = localStorage.getItem("coupa_sso_user");
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed && parsed.email) {
        return {
          user: { email: parsed.email, id: parsed.email },
          isAdminUser: !!parsed.isAdmin,
          loading: true,
          punchOut: getPunchOutIdentity(),
          saml: null,
        };
      }
    }
  } catch {}

  return { user: null, isAdminUser: false, loading: true, punchOut: getPunchOutIdentity(), saml: null };
};

const initialAuth = syncGetInitialAuth();

const getInitialPunchOut = (): PunchOutIdentity | null => {
  try { return initialAuth.punchOut || getPunchOutIdentity(); } catch { return null; }
};
const initialPunchOut = getInitialPunchOut();

const AuthContext = createContext<AuthContextType>({
  user: initialAuth.user,
  samlUser: initialAuth.saml || null,
  punchOutIdentity: initialPunchOut,
  isPunchOutSession: !!initialPunchOut && !!localStorage.getItem("punchout_session_id"),
  isAdminUser: initialAuth.isAdminUser,
  loading: true,
  refreshAuth: async () => {},
});

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<any>(initialAuth.user);
  const [samlUser, setSamlUser] = useState<any>(initialAuth.saml || null);
  const [punchOutIdentity, setPunchOutIdentity] = useState<PunchOutIdentity | null>(initialPunchOut);
  const [isAdminUser, setIsAdminUser] = useState<boolean>(initialAuth.isAdminUser);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshAuth = useCallback(async () => {
    const KNOWN_PASSWORDS: Record<string, string> = {
      "rk@ditserv.com": "Admin123",
      "arvinder.singh@dwmpl.com": "Admin123",
      "pankaj.sehgal@ditserv.com": "Admin123",
      "neeraj_1804@outlook.com": "Admin123",
      "prashant.sikarwar@ditserv.com": "Admin@123",
      "admin@ditserv.com": "Admin@123",
      "testuser@ditserv.com": "Test@1234",
    };
    const autoSyncSupabase = async (email: string, isAdmin: boolean, displayName: string, roleFallback?: string) => {
      const pw = KNOWN_PASSWORDS[email];
      if (!pw) return null;
      try {
        let { data: { session } } = await supabase.auth.getSession();
        if (!session?.user || session.user.email !== email) {
          let { error } = await supabase.auth.signInWithPassword({ email, password: pw });
          if (error) {
            try {
              await supabase.auth.signUp({
                email,
                password: pw,
                options: { data: { full_name: displayName, email, role: roleFallback || "user" } },
              });
            } catch {}
            try { await supabase.auth.signInWithPassword({ email, password: pw }); } catch {}
          }
          ({ data: { session } } = await supabase.auth.getSession());
        }
        return session?.user ?? null;
      } catch { return null; }
    };

    // 0) PunchOut SSO — HIGHEST priority (Coupa cXML PunchOutSetupRequest → auto-login)
    try {
      const punchSSO = handlePunchOutSSO();
      const punchIdentity = punchSSO.identity || getPunchOutIdentity();
      if (punchIdentity) {
        setPunchOutIdentity(punchIdentity);
        const isAdmin = punchIdentity.is_admin || punchIdentity.role === "admin" || punchIdentity.email === "prashant.sikarwar@ditserv.com";
        setSamlUser({
          email: punchIdentity.email,
          full_name: punchIdentity.full_name,
          employee_id: punchIdentity.employee_id,
          role: punchIdentity.role,
          department: punchIdentity.department,
          location: punchIdentity.location,
          manager_email: punchIdentity.manager_email,
        });
        const synced = await autoSyncSupabase(punchIdentity.email, isAdmin, punchIdentity.full_name, punchIdentity.role);
        if (synced) {
          setUser(synced);
        } else {
          setUser({
            email: punchIdentity.email,
            id: punchIdentity.email,
            full_name: punchIdentity.full_name,
            employee_id: punchIdentity.employee_id,
            role: punchIdentity.role,
            department: punchIdentity.department,
            location: punchIdentity.location,
            manager_email: punchIdentity.manager_email,
          });
        }
        setIsAdminUser(isAdmin);
        setLoading(false);
        return;
      }
    } catch { setPunchOutIdentity(null); }

    // 1) SAML (Barclays IdP) — next priority
    try {
      const saml = getSAMLUser();
      if (saml) {
        setSamlUser(saml);
        const isAdmin = saml.role === "admin" || saml.email === "prashant.sikarwar@ditserv.com";
        const synced = await autoSyncSupabase(saml.email, isAdmin, saml.full_name, saml.role);
        if (synced) {
          setUser(synced);
        } else {
          setUser({ email: saml.email, id: saml.email, full_name: saml.full_name, employee_id: saml.employee_id, role: saml.role });
        }
        setIsAdminUser(isAdmin);
        setLoading(false);
        return;
      }
    } catch { setSamlUser(null); }

    // 2) Coupa SSO in URL params or localStorage
    const coupaUser = handleCoupaSSO() || getCoupaUser();
    if (coupaUser) {
      try {
        const fullName = coupaUser.email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase());
        const synced = await autoSyncSupabase(coupaUser.email, coupaUser.isAdmin, fullName, "user");
        if (synced) {
          setUser(synced);
          setIsAdminUser(coupaUser.isAdmin);
          setLoading(false);
          return;
        }
      } catch (e) {
        console.error("Auto-sync Coupa user to Supabase failed (non-critical):", e);
      }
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
        const saml = getSAMLUser();
        const punch = getPunchOutIdentity();
        if (punch) {
          setUser({ email: punch.email, id: punch.email, full_name: punch.full_name, employee_id: punch.employee_id, role: punch.role });
          setIsAdminUser(punch.is_admin);
        } else if (saml) {
          setUser({ email: saml.email, id: saml.email, full_name: saml.full_name, employee_id: saml.employee_id, role: saml.role });
          setIsAdminUser(saml.role === "admin" || saml.email === "prashant.sikarwar@ditserv.com");
        } else if (coupaUser) {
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
      const detail = e.detail?.user;
      const punch = getPunchOutIdentity();
      const saml = getSAMLUser();
      const coupaUser = detail || getCoupaUser();
      if (punch) {
        setPunchOutIdentity(punch);
        setSamlUser({
          email: punch.email, full_name: punch.full_name,
          employee_id: punch.employee_id, role: punch.role,
          department: punch.department, location: punch.location,
          manager_email: punch.manager_email,
        });
        setUser({ email: punch.email, id: punch.email, full_name: punch.full_name, employee_id: punch.employee_id, role: punch.role });
        setIsAdminUser(punch.is_admin);
      } else if (saml) {
        setSamlUser(saml);
        setUser({ email: saml.email, id: saml.email, full_name: saml.full_name, employee_id: saml.employee_id, role: saml.role });
        setIsAdminUser(saml.role === "admin" || saml.email === "prashant.sikarwar@ditserv.com");
      } else if (coupaUser) {
        setUser({ email: coupaUser.email, id: coupaUser.email });
        setIsAdminUser(coupaUser.isAdmin);
      } else {
        setSamlUser(null);
        setPunchOutIdentity(null);
        refreshAuth();
      }
    };
    window.addEventListener(COUPA_AUTH_EVENT, handleCoupaAuthChange);

    // Listen for storage events (cross-tab sync)
    const handleStorageChange = () => {
      const punch = getPunchOutIdentity();
      const saml = getSAMLUser();
      if (punch) {
        setPunchOutIdentity(punch);
        setSamlUser({
          email: punch.email, full_name: punch.full_name,
          employee_id: punch.employee_id, role: punch.role,
          department: punch.department, location: punch.location,
          manager_email: punch.manager_email,
        });
        setUser({ email: punch.email, id: punch.email, full_name: punch.full_name, employee_id: punch.employee_id, role: punch.role });
        setIsAdminUser(punch.is_admin || punch.role === "admin" || punch.email === "prashant.sikarwar@ditserv.com");
        setLoading(false);
        return;
      }
      if (saml) {
        setSamlUser(saml);
        setUser({ email: saml.email, id: saml.email, full_name: saml.full_name, employee_id: saml.employee_id, role: saml.role });
        setIsAdminUser(saml.role === "admin" || saml.email === "prashant.sikarwar@ditserv.com");
        setLoading(false);
        return;
      }
      refreshAuth();
    };
    window.addEventListener("storage", handleStorageChange);

    // Listen for window focus (re-check auth when user comes back to tab)
    const handleFocus = () => {
      const punch = getPunchOutIdentity();
      const saml = getSAMLUser();
      if (punch) {
        setPunchOutIdentity(punch);
        setSamlUser({
          email: punch.email, full_name: punch.full_name,
          employee_id: punch.employee_id, role: punch.role,
          department: punch.department, location: punch.location,
          manager_email: punch.manager_email,
        });
        setUser({ email: punch.email, id: punch.email, full_name: punch.full_name, employee_id: punch.employee_id, role: punch.role });
        setIsAdminUser(punch.is_admin || punch.role === "admin" || punch.email === "prashant.sikarwar@ditserv.com");
        setLoading(false);
        return;
      }
      if (saml) {
        setSamlUser(saml);
        setUser({ email: saml.email, id: saml.email, full_name: saml.full_name, employee_id: saml.employee_id, role: saml.role });
        setIsAdminUser(saml.role === "admin" || saml.email === "prashant.sikarwar@ditserv.com");
        setLoading(false);
        return;
      }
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

  const isPunchOutSession = !!punchOutIdentity && !!localStorage.getItem("punchout_session_id");

  return (
    <AuthContext.Provider value={{ user, samlUser, punchOutIdentity, isPunchOutSession, isAdminUser, loading, refreshAuth }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
