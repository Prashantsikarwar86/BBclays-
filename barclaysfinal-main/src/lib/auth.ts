import { supabase } from "@/integrations/supabase/client";

// Predefined user profiles for SSO
const COUPA_USERS = {
  "rk@ditserv.com": { password: "Admin123", isAdmin: false },
  "arvinder.singh@dwmpl.com": { password: "Admin123", isAdmin: false },
  "pankaj.sehgal@ditserv.com": { password: "Admin123", isAdmin: false },
  "neeraj_1804@outlook.com": { password: "Admin123", isAdmin: false },
  "prashant.sikarwar@ditserv.com": { password: "Shivi@21", isAdmin: true }
};

const COUPA_STORAGE_KEY = "coupa_sso_user";

export const getCoupaUser = () => {
  try {
    const stored = localStorage.getItem(COUPA_STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.error("Failed to get Coupa user from storage", e);
  }
  return null;
};

export const COUPA_AUTH_EVENT = "coupa-auth-changed";

export const setCoupaUser = (email: string) => {
  if (COUPA_USERS[email as keyof typeof COUPA_USERS]) {
    const userData = { email, isAdmin: COUPA_USERS[email as keyof typeof COUPA_USERS].isAdmin };
    localStorage.setItem(COUPA_STORAGE_KEY, JSON.stringify(userData));
    window.dispatchEvent(new CustomEvent(COUPA_AUTH_EVENT, { detail: { user: userData } }));
    return userData;
  }
  return null;
};

export const clearCoupaUser = () => {
  localStorage.removeItem(COUPA_STORAGE_KEY);
  window.dispatchEvent(new CustomEvent(COUPA_AUTH_EVENT, { detail: { user: null } }));
};

export const handleCoupaSSO = () => {
  // Check URL params for Coupa SSO
  const urlParams = new URLSearchParams(window.location.search);
  const ssoEmail = urlParams.get("email") || urlParams.get("user_email");
  if (ssoEmail && COUPA_USERS[ssoEmail as keyof typeof COUPA_USERS]) {
    return setCoupaUser(ssoEmail);
  }
  // If no URL param, check existing storage
  return getCoupaUser();
};

export const signUp = async (email: string, password: string, fullName: string) => {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: window.location.origin,
    },
  });
  return { data, error };
};

export const signIn = async (email: string, password: string) => {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPassword = password.trim();

  // First check if it's a Coupa SSO user
  if (COUPA_USERS[normalizedEmail as keyof typeof COUPA_USERS]) {
    if (COUPA_USERS[normalizedEmail as keyof typeof COUPA_USERS].password === normalizedPassword) {
      const user = setCoupaUser(normalizedEmail);

      // Also sign into Supabase auth to get a real session for RLS
      try {
        let { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password: normalizedPassword });
        if (signInError || !signInData.user) {
          // If sign in fails, try to sign up the user first
          const fullName = normalizedEmail.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
          const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
            email: normalizedEmail,
            password: normalizedPassword,
            options: { data: { full_name: fullName, email: normalizedEmail } }
          });
          if (!signUpError && signUpData.user) {
            // If sign up succeeded (or returned existing), try sign in again
            await supabase.auth.signInWithPassword({ email: normalizedEmail, password: normalizedPassword });
          }
        }
      } catch (e) {
        console.error("Supabase sync for Coupa user failed (non-critical):", e);
      }

      return { data: { user: { email: normalizedEmail, id: normalizedEmail } }, error: null };
    } else {
      return { data: null, error: { message: "Invalid password (case-sensitive). Check uppercase letters and symbols." } };
    }
  }
  
  // Fallback to Supabase auth
  const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password: normalizedPassword });
  return { data, error };
};

export const signOut = async () => {
  clearCoupaUser();
  try {
    const { error } = await supabase.auth.signOut();
    return { error };
  } catch (e) {
    console.error("Supabase signOut error (non-critical):", e);
    return { error: null };
  }
};

export const getCurrentUser = async () => {
  // Check Coupa SSO first
  const coupaUser = getCoupaUser();
  if (coupaUser) {
    return { email: coupaUser.email, id: coupaUser.email };
  }
  
  const { data: { user } } = await supabase.auth.getUser();
  return user;
};

export const isAdmin = async (userId: string): Promise<boolean> => {
  // Check Coupa user first
  const coupaUser = getCoupaUser();
  if (coupaUser && coupaUser.email === userId) {
    return coupaUser.isAdmin;
  }
  
  // Fallback to database check
  const { data: roleData } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
    
  if (roleData) return true;

  try {
    const { data: profileData } = await supabase
      .from("profiles")
      .select("email")
      .eq("user_id", userId)
      .maybeSingle();

    return profileData?.email === 'prashant.sikarwar@ditserv.com';
  } catch (err) {
    console.error("Error checking admin status:", err);
    return false;
  }
};
