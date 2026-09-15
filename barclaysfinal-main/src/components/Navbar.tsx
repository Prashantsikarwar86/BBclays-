import { Link, useNavigate } from "react-router-dom";
import { ShoppingCart, Heart, Menu, Search, X, LogOut, ShoppingBag, Package, UserCog, User, Building2 } from "lucide-react";
import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { signOut, clearSAMLUser, getPunchOutIdentity, clearPunchOutData } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getValidUserId } from "@/lib/utils";

import { motion, AnimatePresence } from "framer-motion";

const navLinks = [
  { label: "Home", to: "/" },
  { label: "Laptops", to: "/category/laptops" },
  { label: "Mobiles", to: "/category/mobiles" },
  { label: "Accessories", to: "/category/accessories" },
];

const resolveFullIdentity = (
  authUser: any,
  saml: any,
  punchOut: any,
): {
  display_name: string;
  initials: string;
  email: string;
  role_label: string;
  role_class: string;
  avatar_class: string;
  source_icon: "coupa" | "saml" | "punchout" | "generic";
  source_label: string;
  employee_id?: string;
  department?: string;
} => {
  const fallback = {
    display_name: "Barclays User",
    initials: "BU",
    email: "",
    role_label: "User",
    role_class: "bg-slate-50 text-slate-700 border-slate-200",
    avatar_class: "bg-gradient-to-br from-slate-500 to-slate-700 text-white",
    source_icon: "generic" as const,
    source_label: "Signed In",
  };

  // 1) PunchOut (HIGHEST PRIORITY — Coupa cXML PunchOutSetupRequest)
  if (punchOut?.email) {
    const name = String(punchOut.full_name || punchOut.fullName || "");
    const display = name || fallback.display_name;
    const initParts = display.split(/\s+/).filter(Boolean).slice(0, 2);
    const initials = initParts.map((s: string) => s[0]?.toUpperCase() || "").join("") || fallback.initials;
    const role = String(punchOut.role || "requester").toLowerCase();
    const roleClass =
      role === "admin"
        ? "bg-amber-50 text-amber-800 border-amber-200"
        : role === "approver"
          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
          : role === "requester"
            ? "bg-blue-50 text-blue-800 border-blue-200"
            : fallback.role_class;
    const avatarClass =
      role === "admin"
        ? "bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 text-white"
        : role === "approver"
          ? "bg-gradient-to-br from-emerald-500 to-teal-600 text-white"
          : "bg-gradient-to-br from-blue-500 to-indigo-600 text-white";
    return {
      display_name: display,
      initials,
      email: String(punchOut.email),
      role_label: role.charAt(0).toUpperCase() + role.slice(1),
      role_class: roleClass,
      avatar_class: avatarClass,
      source_icon: "punchout",
      source_label: "Signed in via Coupa PunchOut",
      employee_id: punchOut.employee_id || punchOut.employeeId,
      department: punchOut.department,
    };
  }

  // 2) SAML (Barclays IdP → Coupa → Dev IT Serv)
  if (saml?.email) {
    const name = String(saml.full_name || "");
    const display = name || fallback.display_name;
    const initParts = display.split(/\s+/).filter(Boolean).slice(0, 2);
    const initials = initParts.map((s: string) => s[0]?.toUpperCase() || "").join("") || fallback.initials;
    const role = String(saml.role || "requester").toLowerCase();
    const roleClass =
      role === "admin"
        ? "bg-amber-50 text-amber-800 border-amber-200"
        : role === "approver"
          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
          : role === "requester"
            ? "bg-blue-50 text-blue-800 border-blue-200"
            : fallback.role_class;
    const avatarClass =
      role === "admin"
        ? "bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 text-white"
        : role === "approver"
          ? "bg-gradient-to-br from-emerald-500 to-teal-600 text-white"
          : "bg-gradient-to-br from-blue-500 to-indigo-600 text-white";
    return {
      display_name: display,
      initials,
      email: String(saml.email),
      role_label: role.charAt(0).toUpperCase() + role.slice(1),
      role_class: roleClass,
      avatar_class: avatarClass,
      source_icon: "saml",
      source_label: "Signed in via Barclays SSO (SAML 2.0)",
      employee_id: saml.employee_id,
      department: saml.department,
    };
  }

  // 3) Regular auth user (Supabase / Coupa SSO local)
  if (authUser?.email) {
    const rawName = String(authUser.full_name || "");
    let display = rawName;
    if (!display) {
      const prefix = String(authUser.email).split("@")[0] || "";
      display = prefix.replace(/[._-]/g, " ").replace(/\b\w/g, (l: string) => l.toUpperCase());
    }
    const initParts = display.split(/\s+/).filter(Boolean).slice(0, 2);
    const initials = initParts.map((s: string) => s[0]?.toUpperCase() || "").join("") || fallback.initials;
    const isAdmin = authUser.email === "prashant.sikarwar@ditserv.com" || authUser.email === "admin@ditserv.com";
    const role = isAdmin ? "admin" : "user";
    const roleClass = isAdmin
      ? "bg-amber-50 text-amber-800 border-amber-200"
      : "bg-blue-50 text-blue-800 border-blue-200";
    const avatarClass = isAdmin
      ? "bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 text-white"
      : "bg-gradient-to-br from-blue-500 to-indigo-600 text-white";
    return {
      display_name: display,
      initials,
      email: String(authUser.email),
      role_label: role.charAt(0).toUpperCase() + role.slice(1),
      role_class: roleClass,
      avatar_class: avatarClass,
      source_icon: "coupa",
      source_label: "Signed in",
    };
  }

  return fallback;
};

const Navbar = () => {
  const { user, samlUser, punchOutIdentity, isAdminUser, isPunchOutSession, loading, refreshAuth } = useAuth();
  const [punchOutState, setPunchOutState] = useState<any>(null);
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [cartCount, setCartCount] = useState(0);
  const [wishlistCount, setWishlistCount] = useState(0);
  const validUid = getValidUserId(user);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  // Sync punchOut state from local storage (catches updates from AuthProvider setSAMLUser)
  useEffect(() => {
    const refreshPunch = () => setPunchOutState(getPunchOutIdentity());
    refreshPunch();
    window.addEventListener("storage", refreshPunch);
    window.addEventListener("focus", refreshPunch);
    const interval = setInterval(refreshPunch, 2000);
    return () => {
      window.removeEventListener("storage", refreshPunch);
      window.removeEventListener("focus", refreshPunch);
      clearInterval(interval);
    };
  }, []);

  // Compute identity — always use punchOut state (live) first, then context values
  const identity = resolveFullIdentity(
    user,
    samlUser,
    punchOutState || punchOutIdentity,
  );

  useEffect(() => {
    // Use guest/localStorage mode when NO valid UUID user (logged out or SSO without Supabase session)
    if (!validUid) {
      type GuestCartItem = { quantity: number };
      type GuestWishItem = unknown;
      const updateGuestCounts = () => {
        try {
          const raw = localStorage.getItem("guest_cart");
          const items: GuestCartItem[] = raw ? JSON.parse(raw) : [];
          const count = items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
          setCartCount(count);
        } catch {
          setCartCount(0);
        }
        try {
          const wraw = localStorage.getItem("guest_wishlist");
          const witems: GuestWishItem[] = wraw ? JSON.parse(wraw) : [];
          setWishlistCount(Array.isArray(witems) ? witems.length : 0);
        } catch {
          setWishlistCount(0);
        }
      };
      updateGuestCounts();
      const onStorage = (e: StorageEvent) => { if (e.key === "guest_cart" || e.key === "guest_wishlist") updateGuestCounts(); };
      const onVisible = () => updateGuestCounts();
      const onGuestCartUpdated = () => updateGuestCounts();
      const onGuestWishlistUpdated = () => updateGuestCounts();
      window.addEventListener("storage", onStorage);
      document.addEventListener("visibilitychange", onVisible);
      window.addEventListener("cart_updated", onGuestCartUpdated as EventListener);
      window.addEventListener("wishlist_updated", onGuestWishlistUpdated as EventListener);
      return () => {
        window.removeEventListener("storage", onStorage);
        document.removeEventListener("visibilitychange", onVisible);
        window.removeEventListener("cart_updated", onGuestCartUpdated as EventListener);
        window.removeEventListener("wishlist_updated", onGuestWishlistUpdated as EventListener);
      };
    }

    const fetchCounts = async () => {
      const [{ count: cCount }, { count: wCount }] = await Promise.all([
        supabase.from("cart_items").select("*", { count: 'exact', head: true }).eq("user_id", validUid),
        supabase.from("wishlist_items").select("*", { count: 'exact', head: true }).eq("user_id", validUid)
      ]);
      setCartCount(cCount || 0);
      setWishlistCount(wCount || 0);
    };

    fetchCounts();

    const cartSubscription = supabase
      .channel('cart_count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cart_items', filter: `user_id=eq.${validUid}` }, fetchCounts)
      .subscribe();

    const wishlistSubscription = supabase
      .channel('wishlist_count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wishlist_items', filter: `user_id=eq.${validUid}` }, fetchCounts)
      .subscribe();

    const onLoggedCartUpdated = () => fetchCounts();
    const onLoggedWishlistUpdated = () => fetchCounts();
    window.addEventListener("cart_updated", onLoggedCartUpdated as EventListener);
    window.addEventListener("wishlist_updated", onLoggedWishlistUpdated as EventListener);
    return () => {
      supabase.removeChannel(cartSubscription);
      supabase.removeChannel(wishlistSubscription);
      window.removeEventListener("cart_updated", onLoggedCartUpdated as EventListener);
      window.removeEventListener("wishlist_updated", onLoggedWishlistUpdated as EventListener);
    };
  }, [validUid]);

  const handleSignOut = () => {
    // --- Synchronous, guaranteed redirect BEFORE any async work ---
    try {
      // 0. Clear PunchOut session first
      clearPunchOutData();
      setPunchOutState(null);
    } catch {}

    try {
      // 0. Clear SAML session (Barclays IdP) first
      clearSAMLUser();
    } catch {}

    try {
      // 1. Immediately clear Coupa session (fires coupa-auth-changed)
      (window as any).__LOGOUT_CLEAR__?.();
    } catch {}

    try {
      // Clear localStorage directly (synchronous, cannot fail)
      localStorage.removeItem("coupa_sso_user");
      localStorage.removeItem("coupa_sso_pending_token");
      localStorage.removeItem("saml_user_session");
      try { sessionStorage.removeItem("saml_user_session"); } catch {}
      localStorage.removeItem("sb-" + import.meta.env.VITE_SUPABASE_PROJECT_ID + "-auth-token");
    } catch {}

    // Show toast first
    try { toast.success("Signed out of Dev IT Serv"); } catch {}

    // FIRE REDIRECT SYNCHRONOUSLY - nothing can block this
    // window.location.replace REPLACES browser history so back button can't return to protected page
    const target = `${window.location.origin}/coupa-login`;

    // Kick off async Supabase signOut in background (non-blocking)
    signOut().catch((e) => console.error("Async signOut (non-critical):", e));

    // Hard redirect with multiple fallbacks
    try { window.location.replace(target); }
    catch (_a) {
      try { window.location.href = target; }
      catch (_b) {
        setTimeout(() => { window.location.href = target; }, 0);
      }
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchOpen(false);
    }
  };

  return (
    <nav className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-gray-100 shadow-sm">
      {/* Main navbar */}
      <div className="container mx-auto px-4 py-3 flex items-center justify-between gap-4">
        {/* Logo */}
        <a href="https://ditserv.com/" target="_blank" rel="noopener noreferrer" className="flex-shrink-0">
          <img src="https://ditserv.com/wp-content/uploads/2024/12/Artboard-1-1.png" alt="Dev iT" className="h-9" />
        </a>

        {/* Desktop nav links */}
        <div className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="px-4 py-2 text-sm font-medium text-foreground/80 hover:text-accent transition-colors rounded-md hover:bg-accent/5"
            >
              {link.label}
            </Link>
          ))}
        </div>

        {/* Search */}
        <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search products..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 bg-muted/50 border-transparent focus:border-accent"
            />
          </div>
        </form>

        {/* Right icons */}
        <div className="flex items-center gap-2">
          <button onClick={() => setSearchOpen(!searchOpen)} className="md:hidden p-2 text-foreground/70 hover:text-accent">
            <Search className="h-5 w-5" />
          </button>

          {/* Show loading indicator while auth is checking */}
          {loading ? (
            <div className="h-8 w-8 rounded-full bg-muted animate-pulse" />
          ) : (
            <>
              {user && (
                <Link to="/my-orders" className="p-2 text-foreground/70 hover:text-accent transition-colors" title="My Orders">
                  <ShoppingBag className="h-5 w-5" />
                </Link>
              )}
                    <Link to="/wishlist" className="p-2 text-foreground/70 hover:text-accent transition-colors relative">
                      <Heart className="h-5 w-5" />
                      {wishlistCount > 0 && (
                        <span className="absolute top-1 right-1 bg-destructive text-white text-[10px] font-bold h-4 w-4 flex items-center justify-center rounded-full border-2 border-card">
                          {wishlistCount}
                        </span>
                      )}
                    </Link>
                    <Link to="/cart" className="p-2 text-foreground/70 hover:text-accent transition-colors relative">
                      <ShoppingCart className="h-5 w-5" />
                      {cartCount > 0 && (
                        <span className="absolute top-1 right-1 bg-accent text-accent-foreground text-[10px] font-bold h-4 w-4 flex items-center justify-center rounded-full border-2 border-card">
                          {cartCount}
                        </span>
                      )}
                    </Link>
              {user && isAdminUser && (
                <Link to="/total-orders" className="p-2 text-foreground/70 hover:text-accent transition-colors relative" title="Total Orders">
                  <Package className="h-5 w-5" />
                </Link>
              )}
              {user ? (
                <div className="relative flex items-center gap-2">
                  {/* COUPA-STYLE PROFILE BUTTON (opens dropdown) */}
                  <button
                    onClick={() => setProfileOpen(!profileOpen)}
                    onBlur={() => setTimeout(() => setProfileOpen(false), 180)}
                    className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-full border border-slate-200 hover:border-accent hover:bg-accent/5 transition-all focus:outline-none focus:ring-2 focus:ring-accent/30"
                    title="User Menu"
                  >
                    <Avatar className="h-8 w-8 ring-2 ring-white shadow-sm">
                      <AvatarFallback className={`${identity.avatar_class} text-xs font-bold`}>
                        {identity.initials}
                      </AvatarFallback>
                    </Avatar>
                    <div className="hidden sm:flex flex-col items-start leading-tight">
                      <span className="text-sm font-semibold text-slate-800">
                        {identity.display_name}
                      </span>
                      <span className="text-[10px] text-slate-500 font-medium">
                        {identity.source_icon === "punchout" ? "Coupa PunchOut" : identity.source_icon === "saml" ? "Barclays SSO" : identity.email}
                      </span>
                    </div>
                  </button>

                  {/* Coupa-style profile popup */}
                  <AnimatePresence>
                    {profileOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.98 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 top-full mt-2 w-[320px] rounded-xl shadow-2xl border border-slate-200 bg-white z-[60] overflow-hidden"
                      >
                        {/* Header: avatar + name + source badge */}
                        <div className="p-4 bg-gradient-to-br from-slate-50 to-white border-b border-slate-100">
                          <div className="flex items-start gap-3">
                            <Avatar className="h-14 w-14 ring-2 ring-white shadow-md">
                              <AvatarFallback className={`${identity.avatar_class} text-lg font-bold`}>
                                {identity.initials}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <h3 className="text-base font-bold text-slate-900 leading-tight truncate">
                                {identity.display_name}
                              </h3>
                              <p className="text-xs text-slate-500 mt-0.5 truncate">{identity.email}</p>
                              <div className="flex items-center gap-2 mt-2 flex-wrap">
                                <Badge variant="outline" className={`text-[10px] px-2 py-0.5 border ${identity.role_class}`}>
                                  {identity.role_label}
                                </Badge>
                                {(identity.source_icon === "punchout" || identity.source_icon === "saml") && (
                                  <Badge variant="outline" className="text-[10px] px-2 py-0.5 border-emerald-200 text-emerald-700 bg-emerald-50 flex items-center gap-1">
                                    <Building2 className="h-3 w-3" />
                                    {identity.source_icon === "punchout" ? "Coupa PunchOut" : "Barclays SSO"}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Info rows: Employee ID, Department etc. */}
                        {(identity.employee_id || identity.department || isPunchOutSession) && (
                          <div className="px-4 py-3 space-y-1.5 border-b border-slate-100">
                            {identity.employee_id && (
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-500 flex items-center gap-1.5">
                                  <User className="h-3.5 w-3.5" />
                                  Employee ID
                                </span>
                                <span className="font-semibold text-slate-700">{identity.employee_id}</span>
                              </div>
                            )}
                            {identity.department && (
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-500 flex items-center gap-1.5">
                                  <Building2 className="h-3.5 w-3.5" />
                                  Department
                                </span>
                                <span className="font-semibold text-slate-700">{identity.department}</span>
                              </div>
                            )}
                            {isPunchOutSession && (
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-500 flex items-center gap-1.5">
                                  <ShoppingBag className="h-3.5 w-3.5" />
                                  Order Method
                                </span>
                                <span className="font-semibold text-emerald-700">PunchOut to Coupa</span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Nav Links */}
                        <div className="px-1 py-1.5">
                          <Link
                            to="/my-orders"
                            onClick={() => setProfileOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-accent/10 hover:text-accent-foreground font-medium w-full text-left"
                          >
                            <ShoppingBag className="h-4 w-4 text-slate-500" />
                            My Orders
                          </Link>
                          {isAdminUser && (
                            <>
                              <Link
                                to="/admin"
                                onClick={() => setProfileOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-accent/10 hover:text-accent-foreground font-medium w-full text-left"
                              >
                                <UserCog className="h-4 w-4 text-slate-500" />
                                Admin Dashboard
                              </Link>
                              <Link
                                to="/total-orders"
                                onClick={() => setProfileOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-accent/10 hover:text-accent-foreground font-medium w-full text-left"
                              >
                                <Package className="h-4 w-4 text-slate-500" />
                                All Orders
                              </Link>
                            </>
                          )}
                        </div>

                        {/* Sign Out */}
                        <div className="px-3 pb-3 pt-1 border-t border-slate-100 bg-slate-50/50">
                          <button
                            onClick={() => { setProfileOpen(false); handleSignOut(); }}
                            onMouseDown={(e) => { e.preventDefault(); setProfileOpen(false); handleSignOut(); }}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm w-full font-semibold text-destructive hover:bg-destructive/10"
                          >
                            <LogOut className="h-4 w-4" />
                            Sign Out
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <Link to="/coupa-login">
                  <Button size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90 font-semibold">
                    Login
                  </Button>
                </Link>
              )}
            </>
          )}

          <button onClick={() => setMobileOpen(!mobileOpen)} className="md:hidden p-2 text-foreground/70">
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile search */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="md:hidden overflow-hidden border-t border-border">
            <form onSubmit={handleSearch} className="p-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Search products..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10" autoFocus />
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="md:hidden overflow-hidden border-t border-border bg-card">
            <div className="p-4 flex flex-col gap-1">
              {navLinks.map((link) => (
                <Link key={link.to} to={link.to} onClick={() => setMobileOpen(false)} className="px-4 py-3 text-sm font-medium text-foreground/80 hover:bg-muted rounded-md">
                  {link.label}
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};

export default Navbar;
