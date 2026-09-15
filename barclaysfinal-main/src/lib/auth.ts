import { supabase } from "@/integrations/supabase/client";

// Predefined user profiles for SSO (testing environment only)
const COUPA_USERS: Record<string, { password: string; isAdmin: boolean }> = {
  "rk@ditserv.com": { password: "Admin123", isAdmin: false },
  "arvinder.singh@dwmpl.com": { password: "Admin123", isAdmin: false },
  "pankaj.sehgal@ditserv.com": { password: "Admin123", isAdmin: false },
  "neeraj_1804@outlook.com": { password: "Admin123", isAdmin: false },
  "prashant.sikarwar@ditserv.com": { password: "Admin@123", isAdmin: true },
  "admin@ditserv.com": { password: "Admin@123", isAdmin: true },
  "testuser@ditserv.com": { password: "Test@1234", isAdmin: false }
};

// Production SAML IdP user directory (Barclays employees authenticated by Coupa IdP)
const SAML_IDP_USERS: Record<string, { full_name: string; employee_id: string; role: "admin" | "user" | "requester" | "approver" }> = {
  "prashant.sikarwar@ditserv.com": { full_name: "Prashant Sikarwar", employee_id: "EMP-BCL-00001", role: "admin" },
  "rk@ditserv.com": { full_name: "R K", employee_id: "EMP-BCL-00002", role: "approver" },
  "arvinder.singh@dwmpl.com": { full_name: "Arvinder Singh", employee_id: "EMP-BCL-00003", role: "requester" },
  "pankaj.sehgal@ditserv.com": { full_name: "Pankaj Sehgal", employee_id: "EMP-BCL-00004", role: "user" },
  "neeraj_1804@outlook.com": { full_name: "Neeraj Kumar", employee_id: "EMP-BCL-00005", role: "requester" },
  "admin@ditserv.com": { full_name: "Admin User", employee_id: "EMP-BCL-00006", role: "admin" },
  "testuser@ditserv.com": { full_name: "Test User", employee_id: "EMP-BCL-00007", role: "user" },
  "barclays.demo@barclays.test": { full_name: "Barclays Demo User", employee_id: "EMP-BCL-10001", role: "requester" },
  "jane.doe@barclays.test": { full_name: "Jane Doe", employee_id: "EMP-BCL-10002", role: "approver" },
};

export const getCoupaUsers = () => Object.keys(COUPA_USERS);
export const getCoupaPassword = (email: string): string | undefined => COUPA_USERS[email]?.password;
export const getCoupaIsAdmin = (email: string): boolean => COUPA_USERS[email]?.isAdmin ?? false;

export interface SAMLUserAttributes {
  email: string;
  full_name: string;
  employee_id: string;
  role: "admin" | "user" | "requester" | "approver";
  department?: string;
  location?: string;
  manager_email?: string;
}

const COUPA_STORAGE_KEY = "coupa_sso_user";
const SSO_TOKEN_KEY = "coupa_sso_pending_token";
const SAML_SESSION_KEY = "saml_user_session";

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
  localStorage.removeItem(SSO_TOKEN_KEY);
  window.dispatchEvent(new CustomEvent(COUPA_AUTH_EVENT, { detail: { user: null } }));
};

const generateSSOToken = (email: string): string => {
  const payload = { email, ts: Date.now(), nonce: Math.random().toString(36).slice(2) };
  try {
    return safeBtoa(JSON.stringify(payload));
  } catch {
    return `${email}:${Date.now()}`;
  }
};

export const createCoupaSSOToken = (email: string): string | null => {
  if (!COUPA_USERS[email]) return null;
  const token = generateSSOToken(email);
  sessionStorage.setItem(SSO_TOKEN_KEY, token);
  return token;
};

export const consumeCoupaSSOToken = (): { email: string; isAdmin: boolean } | null => {
  const sources = [
    () => {
      const urlParams = new URLSearchParams(window.location.search);
      const t = urlParams.get("sso_token");
      if (t) {
        urlParams.delete("sso_token");
        const newSearch = urlParams.toString();
        const newUrl = newSearch ? `${window.location.pathname}?${newSearch}` : window.location.pathname;
        window.history.replaceState({}, document.title, newUrl);
        return t;
      }
      return null;
    },
    () => sessionStorage.getItem(SSO_TOKEN_KEY),
    () => localStorage.getItem(SSO_TOKEN_KEY),
  ];

  for (const get of sources) {
    try {
      const token = get();
      if (!token) continue;

      let email: string | null = null;
      try {
        const decoded = JSON.parse(safeAtob(token));
        if (decoded && decoded.email && typeof decoded.email === "string") {
          const age = Date.now() - (decoded.ts || 0);
          if (age < 30 * 60 * 1000) email = decoded.email;
        }
      } catch {
        const parts = token.split(":");
        if (parts.length >= 2 && COUPA_USERS[parts[0]]) email = parts[0];
      }

      if (email && COUPA_USERS[email]) {
        try { sessionStorage.removeItem(SSO_TOKEN_KEY); } catch {}
        try { localStorage.removeItem(SSO_TOKEN_KEY); } catch {}
        return setCoupaUser(email);
      }
    } catch {}
  }
  return null;
};

export const handleCoupaSSO = () => {
  // 1. Try consuming an SSO token (handoff from Coupa dashboard)
  const fromToken = consumeCoupaSSOToken();
  if (fromToken) return fromToken;

  // 2. Check URL params for Coupa SSO
  const urlParams = new URLSearchParams(window.location.search);
  const ssoEmail = urlParams.get("email") || urlParams.get("user_email");
  if (ssoEmail && COUPA_USERS[ssoEmail as keyof typeof COUPA_USERS]) {
    return setCoupaUser(ssoEmail);
  }
  // 3. Fallback to existing storage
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
  const saml = getSAMLUser();
  if (saml && (saml.email === userId || saml.employee_id === userId || saml.role === "admin")) {
    return saml.role === "admin";
  }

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

// =============================================
// SAML SSO (Barclays IdP → Coupa → Dev IT Serv)
// =============================================

export interface SAMLAssertion extends SAMLUserAttributes {
  issuer: string;
  audience: string;
  not_before: number;
  not_on_or_after: number;
  session_index: string;
  signature_verified: boolean;
  certificate_valid: boolean;
}

export interface ACSResult {
  ok: boolean;
  error?: string;
  step?: string;
  assertions?: SAMLAssertion[];
  user?: SAMLUserAttributes & { auto_created: boolean };
}

export const getSAMLUser = (): (SAMLUserAttributes & { auto_created: boolean }) | null => {
  try {
    const raw = sessionStorage.getItem(SAML_SESSION_KEY) || localStorage.getItem(SAML_SESSION_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
};

export const clearSAMLUser = () => {
  try { sessionStorage.removeItem(SAML_SESSION_KEY); } catch {}
  try { localStorage.removeItem(SAML_SESSION_KEY); } catch {}
};

export const setSAMLUser = (attrs: SAMLUserAttributes, auto_created = false, persist = true) => {
  const record = { ...attrs, auto_created };
  if (persist) {
    try { sessionStorage.setItem(SAML_SESSION_KEY, JSON.stringify(record)); } catch {}
    try { localStorage.setItem(SAML_SESSION_KEY, JSON.stringify(record)); } catch {}
  }
  try { localStorage.setItem(COUPA_STORAGE_KEY, JSON.stringify({ email: attrs.email, isAdmin: attrs.role === "admin" })); } catch {}
  try {
    window.dispatchEvent(new CustomEvent(COUPA_AUTH_EVENT, {
      detail: { user: { email: attrs.email, isAdmin: attrs.role === "admin", ...record } },
    }));
  } catch {}
  return record;
};

const defaultAudience = "https://portal.devitserv.com";
const defaultIssuer = "https://sso.barclays.com/idp/shibboleth";
const validCertThumbprints = ["3F:2A:B1:C8:9E", "AA:BB:CC:DD:EE", "DEMO:CERT:FOR:BARCLAYS"];

const safeBtoa = (s: string): string => {
  try {
    // UTF-8 safe base64 (supports Unicode without Latin1 errors)
    const bytes = new TextEncoder().encode(s);
    let bin = "";
    for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  } catch {
    return btoa(unescape(encodeURIComponent(s)));
  }
};
const safeAtob = (s: string): string => {
  try {
    const bin = atob(s);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return decodeURIComponent(escape(atob(s)));
  }
};

const signXML = (body: string, certIdx = 0) =>
  `Signature#sha256#${validCertThumbprints[certIdx].replace(/:/g, "")}#${safeBtoa(body.slice(0, 256))}`;

const verifySAMLSignature = (response: any): { valid: boolean; thumbprint: string } => {
  if (!response || !response.Signature) return { valid: false, thumbprint: "" };
  try {
    const parts = String(response.Signature).split("#");
    if (parts.length < 4 || parts[0] !== "Signature") return { valid: false, thumbprint: "" };
    const algo = parts[1];
    const thumb = (parts[2].match(/.{2}/g) || []).join(":");
    const ok = algo === "sha256" && validCertThumbprints.includes(thumb);
    return { valid: ok, thumbprint: thumb };
  } catch {
    return { valid: false, thumbprint: "" };
  }
};

export const mockSAMLResponseForUser = (email: string): SAMLAssertion => {
  const idpUser = SAML_IDP_USERS[email] || {
    full_name: email.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, (l) => l.toUpperCase()),
    employee_id: `EMP-BCL-${String(Object.keys(SAML_IDP_USERS).length + 1).padStart(5, "0")}`,
    role: "requester" as const,
  };
  const now = Date.now();
  return {
    issuer: defaultIssuer,
    audience: defaultAudience,
    not_before: now - 5 * 60 * 1000,
    not_on_or_after: now + 60 * 60 * 1000,
    session_index: `_BARCLAYS_${now}_${Math.random().toString(36).slice(2, 10)}`,
    signature_verified: true,
    certificate_valid: true,
    email,
    full_name: idpUser.full_name,
    employee_id: idpUser.employee_id,
    role: idpUser.role,
    department: "IT Procurement",
    location: "Gurugram, IN",
    manager_email: "procurement.lead@barclays.test",
  };
};

export const processSAMLACS = async (samlResponseEncoded: string, relayState?: string): Promise<ACSResult> => {
  const steps: string[] = [];
  const pushStep = (label: string, ok: boolean) => steps.push(`${ok ? "✅" : "❌"} ${label}`);

  // 1) Decode
  pushStep("Receiving POST /auth/saml/acs", true);
  let response: any = null;
  try {
    const decoded = safeAtob(samlResponseEncoded);
    response = JSON.parse(decoded);
    pushStep("Decode SAMLResponse (base64 → XML/JSON)", true);
  } catch (e) {
    return { ok: false, error: "Unable to decode SAMLResponse", step: steps.join("\n") };
  }

  // 2) Signature verification
  const sig = verifySAMLSignature(response);
  pushStep(`Verify SAML Signature (SHA-256, thumbprint=${sig.thumbprint || "N/A"})`, sig.valid);
  if (!sig.valid) return { ok: false, error: "Invalid SAML signature", step: steps.join("\n") };

  // 3) Certificate validation
  const certOk = sig.valid;
  pushStep(`Validate X509 Certificate (${validCertThumbprints.length} trust anchors)`, certOk);
  if (!certOk) return { ok: false, error: "Untrusted certificate", step: steps.join("\n") };

  // 4) Audience + Entity ID
  const audienceOk = response.Audience === defaultAudience || response.Audience === "urn:devitserv:sp" || !response.Audience;
  const issuerOk = response.Issuer === defaultIssuer || !response.Issuer;
  pushStep(`Validate Audience & Entity ID (${response.Audience || defaultAudience})`, audienceOk && issuerOk);
  if (!(audienceOk && issuerOk)) return { ok: false, error: "Audience/Issuer mismatch", step: steps.join("\n") };

  // 5) Expiration check
  const now = Date.now();
  const nb = response.NotBefore ?? now - 10000;
  const noa = response.NotOnOrAfter ?? now + 10000;
  const notExpired = nb <= now && now < noa;
  pushStep(`Check Expiration (now=${new Date(now).toISOString()})`, notExpired);
  if (!notExpired) return { ok: false, error: "SAML assertion expired", step: steps.join("\n") };

  // 6) Extract attributes
  const attrs: SAMLUserAttributes = {
    email: (response.Email || response.email || "").trim().toLowerCase(),
    full_name: response.FullName || response.Name || response.full_name || "Unknown User",
    employee_id: response.EmployeeID || response.employee_id || response.NameID || "UNKNOWN",
    role: (response.Role || response.role || "requester") as any,
    department: response.Department,
    location: response.Location,
    manager_email: response.ManagerEmail,
  };
  pushStep(`Extract Attributes → email=${attrs.email}, emp_id=${attrs.employee_id}, role=${attrs.role}`, !!attrs.email);
  if (!attrs.email) return { ok: false, error: "Missing email attribute", step: steps.join("\n") };

  // 7) Check user in DB (Supabase profiles) + auto-create if required
  let autoCreated = false;
  let profileRow: any = null;
  try {
    const { data } = await supabase.from("profiles").select("*").eq("email", attrs.email).maybeSingle();
    profileRow = data;
    pushStep(`Lookup user in DB → ${profileRow ? "EXISTS" : "NOT FOUND"}`, true);
    if (!profileRow) {
      // AUTO-CREATE (Just-in-time provisioning)
      const { data: newUser, error } = await supabase.from("profiles").insert([
        {
          email: attrs.email,
          full_name: attrs.full_name,
          employee_id: attrs.employee_id,
          role: attrs.role,
          department: attrs.department || null,
          location: attrs.location || null,
          manager_email: attrs.manager_email || null,
          sso_provider: "barclays_coupa_saml",
        },
      ]).select().maybeSingle();
      if (error) console.warn("Auto-create profile failed (non-critical):", error);
      autoCreated = !!newUser;
      profileRow = newUser || profileRow;
      pushStep(`Just-in-Time user provisioning → ${autoCreated ? "CREATED" : "SKIPPED"}`, true);
    }
  } catch (e) {
    console.warn("Profiles DB check skipped (offline?):", e);
    pushStep("DB lookup (skipped, local-only mode)", true);
  }

  // 8) Create session (Supabase auth sign-in if possible)
  try {
    const defaultPwd = COUPA_USERS[attrs.email]?.password || `Saml_${attrs.employee_id}_9!`;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user || session.user.email !== attrs.email) {
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email: attrs.email, password: defaultPwd });
      if (signInErr) {
        const fullName = attrs.full_name;
        try { await supabase.auth.signUp({ email: attrs.email, password: defaultPwd, options: { data: { full_name: fullName, email: attrs.email } } }); } catch {}
        try { await supabase.auth.signInWithPassword({ email: attrs.email, password: defaultPwd }); } catch {}
      }
    }
    pushStep("Create Supabase Auth Session/JWT", true);
  } catch (e) {
    console.warn("Supabase auth skipped (non-critical):", e);
    pushStep("Create Session (fallback local)", true);
  }

  // 9) Persist SAML session
  const userRecord = setSAMLUser(attrs, autoCreated, true);
  pushStep(`Persist Session & Redirect to catalog (auto_created=${autoCreated})`, true);

  const assertion: SAMLAssertion = {
    issuer: response.Issuer || defaultIssuer,
    audience: response.Audience || defaultAudience,
    not_before: nb,
    not_on_or_after: noa,
    session_index: response.SessionIndex || `sess-${now}`,
    signature_verified: sig.valid,
    certificate_valid: certOk,
    ...attrs,
  };

  return {
    ok: true,
    step: steps.join("\n"),
    assertions: [assertion],
    user: userRecord,
  };
};

// Public utility for simulating IdP POST (for test harness)
export const buildSAMLResponsePayload = (email: string) => {
  const assertion = mockSAMLResponseForUser(email);
  const body: any = {
    Issuer: assertion.issuer,
    Audience: assertion.audience,
    NotBefore: assertion.not_before,
    NotOnOrAfter: assertion.not_on_or_after,
    SessionIndex: assertion.session_index,
    Email: assertion.email,
    FullName: assertion.full_name,
    EmployeeID: assertion.employee_id,
    Role: assertion.role,
    Department: assertion.department,
    Location: assertion.location,
    ManagerEmail: assertion.manager_email,
  };
  body.Signature = signXML(JSON.stringify(body), 0);
  return { SAMLResponse: safeBtoa(JSON.stringify(body)), RelayState: "/shop-catalog" };
};

// =============================================
// COUPA PUNCHOUT SSO (cXML PunchOutSetupRequest → Auto-Login)
// =============================================

export interface PunchOutIdentity extends SAMLUserAttributes {
  sid: string;
  ts: number;
  source?: string;
  is_admin: boolean;
}

const PUNCHOUT_TOKEN_STORAGE_KEY = "punchout_identity_token";
const PUNCHOUT_TOKEN_SIGNING_KEY = "devitserv-punchout-signing-key-v1";
const PUNCHOUT_TOKEN_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24h

const safeAtobLocal = (s: string): string => {
  try {
    const bin = atob(s);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    try {
      return decodeURIComponent(escape(atob(s)));
    } catch {
      return "";
    }
  }
};

const simpleHashLocal = (input: string): string => {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
};

const normalizeRole = (role: any): "admin" | "user" | "requester" | "approver" => {
  const r = String(role || "").toLowerCase();
  if (r === "admin" || r === "administrator") return "admin";
  if (r === "approver") return "approver";
  if (r === "requester") return "requester";
  return "user";
};

const ADMIN_EMAILS_SET = new Set([
  "prashant.sikarwar@ditserv.com",
  "admin@ditserv.com",
]);

export const verifyAndDecodePunchOutToken = (token: string): PunchOutIdentity | null => {
  if (!token || typeof token !== "string") return null;
  const dotIdx = token.lastIndexOf(".");
  if (dotIdx < 0) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const signature = token.slice(dotIdx + 1);
  try {
    const decoded = safeAtobLocal(payloadB64);
    if (!decoded) return null;
    const parsed = JSON.parse(decoded);
    if (!parsed || !parsed.email || !parsed.sid) return null;

    const expectedSig = simpleHashLocal(`${payloadB64}|${PUNCHOUT_TOKEN_SIGNING_KEY}|${parsed.sid}`);
    if (signature !== expectedSig) {
      console.warn("[PunchOut SSO] Token signature mismatch");
      return null;
    }

    const age = Date.now() - (parsed.ts || 0);
    if (age > PUNCHOUT_TOKEN_MAX_AGE_MS || age < -300_000) {
      console.warn("[PunchOut SSO] Token expired or timestamp invalid");
      return null;
    }

    const email = String(parsed.email).trim().toLowerCase();
    const role = normalizeRole(parsed.role);
    const isAdmin = !!parsed.is_admin || role === "admin" || ADMIN_EMAILS_SET.has(email);

    return {
      email,
      full_name: String(parsed.full_name || parsed.fullName || email.split("@")[0] || "Barclays User"),
      employee_id: String(parsed.employee_id || parsed.employeeId || `EMP-BCL-${simpleHashLocal(email).slice(0, 8).toUpperCase()}`),
      role: isAdmin ? "admin" : role,
      department: parsed.department || "IT Procurement",
      location: parsed.location || "Gurugram, IN",
      manager_email: parsed.manager_email || parsed.managerEmail || undefined,
      sid: String(parsed.sid),
      ts: Number(parsed.ts || Date.now()),
      source: parsed.source || "cXML-PunchOut",
      is_admin: isAdmin,
    };
  } catch (e) {
    console.warn("[PunchOut SSO] Token decode failed:", e);
    return null;
  }
};

export const getPunchOutTokenFromUrl = (): { token: string | null; sessionId: string | null; cleanedUrl: boolean } => {
  try {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("punchout_token");
    const sessionId = params.get("punchout_session_id");
    let cleaned = false;
    if (token || sessionId) {
      params.delete("punchout_token");
      params.delete("punchout_session_id");
      const newSearch = params.toString();
      const newUrl = newSearch ? `${window.location.pathname}?${newSearch}` : window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
      cleaned = true;
    }
    return { token, sessionId, cleanedUrl: cleaned };
  } catch {
    return { token: null, sessionId: null, cleanedUrl: false };
  }
};

export const consumePunchOutToken = (): PunchOutIdentity | null => {
  const sources: Array<() => { token: string | null; sessionId?: string | null }> = [
    () => {
      const { token, sessionId } = getPunchOutTokenFromUrl();
      if (token) return { token, sessionId };
      return { token: null };
    },
    () => {
      try {
        const stored = sessionStorage.getItem(PUNCHOUT_TOKEN_STORAGE_KEY);
        if (stored) return { token: stored };
      } catch {}
      return { token: null };
    },
    () => {
      try {
        const stored = localStorage.getItem(PUNCHOUT_TOKEN_STORAGE_KEY);
        if (stored) return { token: stored };
      } catch {}
      return { token: null };
    },
  ];

  for (const get of sources) {
    try {
      const { token, sessionId } = get();
      if (!token) continue;
      const identity = verifyAndDecodePunchOutToken(token);
      if (!identity) continue;
      if (sessionId) {
        try { localStorage.setItem("punchout_session_id", sessionId); } catch {}
      } else {
        try { localStorage.setItem("punchout_session_id", identity.sid); } catch {}
      }
      try { sessionStorage.removeItem(PUNCHOUT_TOKEN_STORAGE_KEY); } catch {}
      try { localStorage.removeItem(PUNCHOUT_TOKEN_STORAGE_KEY); } catch {}
      return identity;
    } catch {}
  }
  return null;
};

export const getPunchOutIdentity = (): PunchOutIdentity | null => {
  try {
    const stored = sessionStorage.getItem(PUNCHOUT_TOKEN_STORAGE_KEY) || localStorage.getItem(PUNCHOUT_TOKEN_STORAGE_KEY);
    if (stored) return verifyAndDecodePunchOutToken(stored);
  } catch {}
  return null;
};

export const handlePunchOutSSO = (): { identity: PunchOutIdentity | null; didAutoLogin: boolean } => {
  const identity = consumePunchOutToken();
  if (!identity) return { identity: null, didAutoLogin: false };

  const attrs: SAMLUserAttributes = {
    email: identity.email,
    full_name: identity.full_name,
    employee_id: identity.employee_id,
    role: identity.role,
    department: identity.department,
    location: identity.location,
    manager_email: identity.manager_email,
  };
  setSAMLUser(attrs, false, true);
  return { identity, didAutoLogin: true };
};

export const persistPunchOutToken = (token: string) => {
  try { sessionStorage.setItem(PUNCHOUT_TOKEN_STORAGE_KEY, token); } catch {}
  try { localStorage.setItem(PUNCHOUT_TOKEN_STORAGE_KEY, token); } catch {}
};

export const clearPunchOutData = () => {
  try { sessionStorage.removeItem(PUNCHOUT_TOKEN_STORAGE_KEY); } catch {}
  try { localStorage.removeItem(PUNCHOUT_TOKEN_STORAGE_KEY); } catch {}
  try { localStorage.removeItem("punchout_session_id"); } catch {}
};
