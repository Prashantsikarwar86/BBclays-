
import { useEffect, useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { getCoupaUser, signOut, COUPA_AUTH_EVENT } from "@/lib/auth";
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

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50">
      <header className="bg-white shadow-md sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-green-600 to-emerald-500 rounded-full flex items-center justify-center">
              <span className="text-white font-bold text-lg">R</span>
            </div>
            <h1 className="text-2xl font-bold text-gray-800">Renew Circuits Portal</h1>
          </div>
          <div className="flex items-center gap-6">
            <button
              onClick={() => navigate("/main")}
              className="cursor-pointer transition-transform hover:scale-110 duration-300"
              title="Click to open Dev IT Serv store"
            >
              <img
                src="https://ditserv.com/wp-content/uploads/2024/12/Artboard-1-1.png"
                alt="Dev IT Serv - Open Store"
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
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl p-8 mb-12 shadow-xl">
          <div className="max-w-3xl">
            <h2 className="text-3xl font-bold text-white mb-2">
              Welcome back, {coupaUser.email.split("@")[0]}!
            </h2>
            <p className="text-blue-100 text-lg">
              Manage your orders, browse products, and access Dev IT Serv store
            </p>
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
              <li onClick={() => navigate("/main")} className="flex items-center gap-3 text-gray-600 hover:text-blue-600 cursor-pointer hover:bg-blue-50 p-2 rounded-lg transition-colors">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                </svg>
                Browse Store / Products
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
              <li onClick={() => navigate("/main")} className="flex items-center gap-3 text-gray-600 hover:text-blue-600 cursor-pointer hover:bg-blue-50 p-2 rounded-lg transition-colors">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Open Dev IT Serv Store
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
