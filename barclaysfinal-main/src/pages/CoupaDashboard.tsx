
import { useEffect, useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { getCoupaUser, signOut, COUPA_AUTH_EVENT, createCoupaSSOToken, buildSAMLResponsePayload } from "@/lib/auth";
import { toast } from "sonner";

const CoupaDashboard = () => {
  const navigate = useNavigate();
  const [coupaUser, setCoupaUserState] = useState(getCoupaUser());

  useEffect(() => {
    const onChange = () => setCoupaUserState(getCoupaUser());
    window.addEventListener(COUPA_AUTH_EVENT, onChange);
    window.addEventListener("storage", onChange);
    window.addEventListener("focus", onChange);
    return () => {
      window.removeEventListener(COUPA_AUTH_EVENT, onChange);
      window.removeEventListener("storage", onChange);
      window.removeEventListener("focus", onChange);
    };
  }, []);

  if (!coupaUser) {
    return <Navigate to="/coupa-login" replace />;
  }

  const handleLogout = () => {
    // --- Synchronous, guaranteed redirect BEFORE any async work ---
    try { localStorage.removeItem("coupa_sso_user"); } catch {}
    try { localStorage.removeItem("sb-" + (import.meta as any).env.VITE_SUPABASE_PROJECT_ID + "-auth-token"); } catch {}
    try { toast.success("Logged out of Renew Circuits"); } catch {}
    setCoupaUserState(null);

    // Kick off Supabase signOut in background (non-blocking)
    signOut().catch((e) => console.error("Async Supabase signOut (non-critical):", e));

    // Hard redirect with fallbacks - NOTHING can block this
    const target = `${window.location.origin}/coupa-login`;
    try { window.location.replace(target); }
    catch (_a) {
      try { window.location.href = target; }
      catch (_b) { setTimeout(() => { window.location.href = target; }, 0); }
    }
  };

  const handleSingleSignOn = () => {
    if (!coupaUser) return;
    toast.success("Redirecting through Barclays Identity Provider (SAML 2.0)...");

    // PRODUCTION-LIKE FLOW: Coupa portal → Barclays IdP → SAML POST to our ACS
    // Simulate IdP SAML 2.0 HTTP-POST binding response
    try {
      const { SAMLResponse, RelayState } = buildSAMLResponsePayload(coupaUser.email);
      // Stash the POST body so the SPA can read it (since Vite doesn't have a real server).
      // A real Node.js/Java/.NET backend would receive the POST form and call processSAMLACS server-side.
      try { sessionStorage.setItem("pending_saml_post", JSON.stringify({ SAMLResponse, RelayState })); } catch {}
      const target = `${window.location.origin}/auth/saml/acs?SAMLResponse=${encodeURIComponent(SAMLResponse)}&RelayState=${encodeURIComponent(RelayState || "/shop-catalog")}`;
      try { window.location.href = target; }
      catch (_a) { setTimeout(() => { window.location.href = target; }, 0); }
    } catch (_b) {
      // Simple fallback: Coupa-level SSO token handoff
      const token = createCoupaSSOToken(coupaUser.email);
      try { localStorage.setItem("coupa_sso_pending_token", token || ""); } catch {}
      const target = token ? `${window.location.origin}/shop-catalog?sso_token=${encodeURIComponent(token)}` : `${window.location.origin}/shop-catalog`;
      try { window.location.href = target; }
      catch (_c) { setTimeout(() => { window.location.href = target; }, 0); }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50">
      <header className="bg-white shadow-md sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <a href="https://ditserv.com/" target="_blank" rel="noopener noreferrer">
              <img src="https://ditserv.com/wp-content/uploads/2024/12/Artboard-1-1.png" alt="Dev IT Serv" className="h-10 drop-shadow-sm" />
            </a>
          </div>
          <div className="flex items-center gap-6">
            <button
              onClick={handleSingleSignOn}
              onMouseDown={(e) => { e.preventDefault(); handleSingleSignOn(); }}
              className="cursor-pointer transition-transform hover:scale-110 duration-300"
              title="Single Sign-On to Dev IT Serv Store"
            >
              <img
                src="https://ditserv.com/wp-content/uploads/2024/12/Artboard-1-1.png"
                alt="Dev IT Serv - SSO"
                className="h-10 drop-shadow-md"
              />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center text-white font-bold">
                {coupaUser.email.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-800">{coupaUser.email}</p>
                <p className="text-xs text-gray-500">
                  {coupaUser.isAdmin ? "Administrator" : "User"}
                </p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              onMouseDown={(e) => { e.preventDefault(); handleLogout(); }}
              className="px-4 py-2 text-sm text-gray-600 hover:text-red-600 font-medium"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-12">
        <div className="bg-gradient-to-r from-emerald-600 via-green-600 to-teal-600 rounded-2xl p-8 mb-12 shadow-2xl overflow-hidden relative">
          <div className="absolute -top-12 -right-12 w-56 h-56 bg-white/10 rounded-full blur-2xl" />
          <div className="absolute bottom-0 left-1/3 w-64 h-64 bg-emerald-300/20 rounded-full blur-3xl" />
          <div className="max-w-4xl mx-auto relative z-10">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 bg-white/15 backdrop-blur-sm px-4 py-1.5 rounded-full mb-4 border border-white/20">
                  <svg className="w-4 h-4 text-yellow-200" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
                  </svg>
                  <span className="text-xs font-semibold text-white tracking-wide uppercase">Single Sign-On Enabled</span>
                </div>
                <h2 className="text-4xl font-black text-white mb-3 tracking-tight">
                  Welcome back, {coupaUser.email.split("@")[0].replace(/[._]/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}!
                </h2>
                <p className="text-emerald-50 text-lg mb-0">
                  Seamlessly access the Dev IT Serv Store with a single click — no extra login required.
                </p>
              </div>
              <div className="flex-shrink-0">
                <button
                  onClick={handleSingleSignOn}
                  onMouseDown={(e) => { e.preventDefault(); handleSingleSignOn(); }}
                  className="group flex items-center gap-3 bg-white text-emerald-700 px-7 py-4 rounded-2xl shadow-2xl hover:shadow-white/30 hover:shadow-2xl transition-all duration-300 hover:-translate-y-1 active:translate-y-0 border-2 border-white/50"
                >
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center shadow-lg">
                    <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                  </div>
                  <div className="text-left leading-tight">
                    <div className="text-sm text-emerald-500 font-semibold">SSO Login</div>
                    <div className="text-xl font-black">Enter Store</div>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-100">
            <h3 className="text-xl font-bold text-gray-800 mb-4">Quick Actions</h3>
            <ul className="space-y-3">
              <li onClick={() => navigate("/my-orders")} className="flex items-center gap-3 text-gray-600 hover:text-blue-600 cursor-pointer hover:bg-blue-50 p-2 rounded-lg transition-colors">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                View Orders
              </li>
              <li onClick={handleSingleSignOn} onMouseDown={(e) => { e.preventDefault(); handleSingleSignOn(); }} className="flex items-center gap-3 text-emerald-700 hover:text-emerald-700 cursor-pointer hover:bg-emerald-50 p-3 rounded-xl transition-colors font-semibold border border-emerald-100 bg-gradient-to-r from-emerald-50/50 to-transparent">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center shadow-sm">
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                Launch Store (Single Sign-On)
                <svg className="w-4 h-4 ml-auto opacity-60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                </svg>
              </li>
              {coupaUser.isAdmin && (
                <>
                  <li onClick={() => navigate("/admin")} className="flex items-center gap-3 text-gray-600 hover:text-blue-600 cursor-pointer hover:bg-blue-50 p-2 rounded-lg transition-colors">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                    </svg>
                    Admin Dashboard (Manage Products)
                  </li>
                  <li onClick={() => navigate("/total-orders")} className="flex items-center gap-3 text-gray-600 hover:text-blue-600 cursor-pointer hover:bg-blue-50 p-2 rounded-lg transition-colors">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2a4 4 0 014-4h4m0 0l-3-3m3 3l-3 3M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Total Orders
                  </li>
                </>
              )}
              <li onClick={handleSingleSignOn} onMouseDown={(e) => { e.preventDefault(); handleSingleSignOn(); }} className="flex items-center gap-3 text-gray-600 hover:text-emerald-600 cursor-pointer hover:bg-emerald-50 p-2 rounded-lg transition-colors">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Open Dev IT Serv Store (SSO)
              </li>
            </ul>
          </div>

          <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-100">
            <h3 className="text-xl font-bold text-gray-800 mb-4">Your Profile</h3>
            <div className="space-y-4">
              <div>
                <p className="text-sm text-gray-500 mb-1">Email Address</p>
                <p className="font-medium text-gray-800">{coupaUser.email}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">Account Type</p>
                <p className={`font-medium ${coupaUser.isAdmin ? "text-green-600" : "text-blue-600"}`}>
                  {coupaUser.isAdmin ? "Administrator" : "Standard User"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="bg-blue-800 text-white py-8 mt-12">
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            <div>
              <h3 className="font-semibold mb-4 text-blue-100 border-b border-blue-600 pb-2">Features</h3>
              <ul className="space-y-3 text-blue-100">
                <li>Overview</li>
                <li>Sourcing</li>
                <li>Purchase Orders</li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold mb-4 text-blue-100 border-b border-blue-600 pb-2">Solutions</h3>
              <ul className="space-y-3 text-blue-100">
                <li>Create Profile</li>
                <li>Invoicing</li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold mb-4 text-blue-100 border-b border-blue-600 pb-2">Resources</h3>
              <ul className="space-y-3 text-blue-100">
                <li>Help</li>
                <li>Support</li>
              </ul>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default CoupaDashboard;
