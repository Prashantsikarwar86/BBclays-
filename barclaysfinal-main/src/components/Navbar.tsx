import { Link, useNavigate } from "react-router-dom";
import { ShoppingCart, Heart, Menu, Search, X, LogOut, ShoppingBag, Package } from "lucide-react";
import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { signOut, clearSAMLUser } from "@/lib/auth";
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

const displayName = (u: any): string => {
  if (!u) return "";
  if (u.full_name) return u.full_name;
  const email = u.email || "";
  const prefix = email.split("@")[0] || "";
  return prefix.replace(/[._-]/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
};

const Navbar = () => {
  const { user, samlUser, isAdminUser, loading, refreshAuth } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [cartCount, setCartCount] = useState(0);
  const [wishlistCount, setWishlistCount] = useState(0);
  const validUid = getValidUserId(user);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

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
    try { toast.success("Logged out of Renew Circuits"); } catch {}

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
                <div className="flex items-center gap-2">
                  {isAdminUser && (
                    <Link to="/admin" className="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-muted">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-gradient-to-br from-emerald-500 to-teal-600 text-white text-xs font-bold">
                          {(samlUser?.full_name || displayName(user) || user.email || "U").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium">{samlUser?.full_name || displayName(user)}</span>
                    </Link>
                  )}
                  {!isAdminUser && (
                    <div className="flex items-center gap-2 px-2 py-1 rounded-md">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-gradient-to-br from-blue-500 to-indigo-600 text-white text-xs font-bold">
                          {(samlUser?.full_name || displayName(user) || user.email || "U").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium">{samlUser?.full_name || displayName(user)}</span>
                      {samlUser?.role && (
                        <Badge variant="outline" className="ml-1 text-[10px] px-1.5 py-0 border-blue-200 text-blue-700 capitalize bg-blue-50">
                          {samlUser.role}
                        </Badge>
                      )}
                    </div>
                  )}
                  <button
                    onClick={handleSignOut}
                    onMouseDown={(e) => { e.preventDefault(); handleSignOut(); }}
                    className="p-2 text-foreground/70 hover:text-destructive transition-colors"
                    title="Sign out"
                  >
                    <LogOut className="h-5 w-5" />
                  </button>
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
