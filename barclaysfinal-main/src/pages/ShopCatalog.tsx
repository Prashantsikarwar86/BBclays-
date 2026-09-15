import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { getSAMLUser, SAMLUserAttributes, getPunchOutIdentity, PunchOutIdentity } from "@/lib/auth";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, ChevronLeft, ChevronRight, SlidersHorizontal, X, ShoppingCart, Check,
  Laptop, Smartphone, Headphones,
  Package, Star, Filter as FilterIcon, Shield, Users, Building2,
  ArrowRight, Heart, Menu as MenuIcon, Home, LayoutGrid, BarChart3, ShoppingBag, User
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { getValidUserId } from "@/lib/utils";

// ============== CATEGORIES (Coupa-style sidebar) ================
interface ShopCategory {
  slug: string;
  name: string;
  Icon: any;
  count?: number;
  sub?: { slug: string; name: string }[];
}

const SHOP_CATEGORIES: ShopCategory[] = [
  { slug: "laptops", name: "Laptops", Icon: Laptop },
  { slug: "mobiles", name: "Mobiles", Icon: Smartphone },
  { slug: "accessories", name: "Accessories", Icon: Headphones },
];

// ===== Ratings filter options =====
const RATING_OPTIONS = [
  { label: "4 & above", value: 4 },
  { label: "3 & above", value: 3 },
  { label: "2 & above", value: 2 },
];

const StarRating = ({ value, size = 14 }: { value: number; size?: number }) => {
  const stars = [0, 1, 2, 3, 4];
  return (
    <div className="inline-flex items-center gap-0.5">
      {stars.map((i) => (
        <Star
          key={i}
          className={i < Math.round(value) ? "fill-yellow-400 text-yellow-400" : "text-slate-300"}
          style={{ width: size, height: size }}
        />
      ))}
    </div>
  );
};

// ===== Product row (Coupa style: horizontal list with details) =====
interface Product {
  id: string;
  name: string;
  description?: string | null;
  brand: string;
  price: number;
  original_price?: number | null;
  discount_percent?: number | null;
  image_url?: string | null;
  rating?: number | null;
  reviews_count?: number | null;
  ram?: string | null;
  rom?: string | null;
  model?: string | null;
  specifications?: Record<string, unknown> | null;
  created_at: string;
}

const formatCurrency = (n: number) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
}).format(n);

interface ResolvedUser {
  display_name: string;
  initials: string;
  email: string;
  role: string;
  role_label: string;
  avatar_class: string;
  location?: string;
  department?: string;
  manager_email?: string;
  employee_id?: string;
  is_punchout: boolean;
  source_label: string;
}

const resolveShopUser = (authUser: any, saml: any, punch: any): ResolvedUser => {
  const fallback = {
    display_name: "Barclays User",
    initials: "BU",
    email: "",
    role: "requester",
    role_label: "Requester",
    avatar_class: "bg-gradient-to-br from-blue-500 to-indigo-600 text-white",
    location: "Barclays Gurugram",
    department: "IT Procurement",
    is_punchout: false,
    source_label: "Guest",
  };

  // 1) PunchOut session (HIGHEST PRIORITY)
  if (punch?.email) {
    const name = String(punch.full_name || punch.fullName || "");
    const display = name || fallback.display_name;
    const initParts = display.split(/\s+/).filter(Boolean).slice(0, 2);
    const initials = initParts.map((s: string) => s[0]?.toUpperCase() || "").join("") || fallback.initials;
    const role = String(punch.role || "requester").toLowerCase();
    return {
      display_name: display,
      initials,
      email: String(punch.email),
      role,
      role_label: role.charAt(0).toUpperCase() + role.slice(1),
      avatar_class:
        role === "admin"
          ? "bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 text-white"
          : role === "approver"
            ? "bg-gradient-to-br from-emerald-500 to-teal-600 text-white"
            : fallback.avatar_class,
      location: punch.location || fallback.location,
      department: punch.department || fallback.department,
      manager_email: punch.manager_email || punch.managerEmail,
      employee_id: punch.employee_id || punch.employeeId,
      is_punchout: true,
      source_label: "Coupa PunchOut",
    };
  }

  // 2) SAML session
  if (saml?.email) {
    const name = String(saml.full_name || "");
    const display = name || fallback.display_name;
    const initParts = display.split(/\s+/).filter(Boolean).slice(0, 2);
    const initials = initParts.map((s: string) => s[0]?.toUpperCase() || "").join("") || fallback.initials;
    const role = String(saml.role || "requester").toLowerCase();
    return {
      display_name: display,
      initials,
      email: String(saml.email),
      role,
      role_label: role.charAt(0).toUpperCase() + role.slice(1),
      avatar_class:
        role === "admin"
          ? "bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 text-white"
          : role === "approver"
            ? "bg-gradient-to-br from-emerald-500 to-teal-600 text-white"
            : fallback.avatar_class,
      location: saml.location || fallback.location,
      department: saml.department || fallback.department,
      manager_email: saml.manager_email,
      employee_id: saml.employee_id,
      is_punchout: false,
      source_label: "Barclays SSO",
    };
  }

  // 3) Supabase auth user fallback
  if (authUser?.email) {
    const prefix = String(authUser.email).split("@")[0] || "";
    const display = prefix.replace(/[._-]/g, " ").replace(/\b\w/g, (l: string) => l.toUpperCase()) || fallback.display_name;
    const initials = display.split(/\s+/).filter(Boolean).slice(0, 2).map((s: string) => s[0]?.toUpperCase() || "").join("") || fallback.initials;
    const isAdmin = authUser.email === "prashant.sikarwar@ditserv.com" || authUser.email === "admin@ditserv.com";
    const role = isAdmin ? "admin" : "requester";
    return {
      display_name: authUser.full_name || display,
      initials,
      email: String(authUser.email),
      role,
      role_label: role.charAt(0).toUpperCase() + role.slice(1),
      avatar_class: isAdmin
        ? "bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 text-white"
        : fallback.avatar_class,
      location: fallback.location,
      department: fallback.department,
      is_punchout: false,
      source_label: "Direct Login",
    };
  }

  return fallback;
};

const ShopCatalog = () => {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading, isPunchOutSession } = useAuth();
  const [samlUser, setSamlUser] = useState<(SAMLUserAttributes & { auto_created: boolean }) | null>(null);
  const [punchUser, setPunchUser] = useState<PunchOutIdentity | null>(null);

  // UI state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeCategorySlug, setActiveCategorySlug] = useState<string>(slug || "all");
  const [priceRange, setPriceRange] = useState<number[]>([0, 300000]);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [minRating, setMinRating] = useState<number | null>(null);

  const [selectedView, setSelectedView] = useState<"list" | "grid">("list");
  const [sortBy, setSortBy] = useState<string>("relevance");
  const [cartCount, setCartCount] = useState(0);
  const [wishlistCount, setWishlistCount] = useState(0);

  useEffect(() => {
    setSamlUser(getSAMLUser());
    setPunchUser(getPunchOutIdentity());
    const onStore = () => {
      setSamlUser(getSAMLUser());
      setPunchUser(getPunchOutIdentity());
    };
    window.addEventListener("storage", onStore);
    const iv = setInterval(onStore, 1500);
    return () => {
      window.removeEventListener("storage", onStore);
      clearInterval(iv);
    };
  }, []);

  const shopUser = resolveShopUser(user, samlUser, punchUser);

  const validUid = getValidUserId(user);

  const computeGuestCounts = () => {
    try {
      const gcart: { quantity: number }[] = JSON.parse(localStorage.getItem("guest_cart") || "[]");
      setCartCount(gcart.reduce((s, i) => s + (Number(i.quantity) || 0), 0));
    } catch { setCartCount(0); }
    try {
      const gwl: unknown[] = JSON.parse(localStorage.getItem("guest_wishlist") || "[]");
      setWishlistCount(Array.isArray(gwl) ? gwl.length : 0);
    } catch { setWishlistCount(0); }
  };

  useEffect(() => {
    let cancelled = false;
    if (!validUid) {
      computeGuestCounts();
      const onCart = () => computeGuestCounts();
      const onWish = () => computeGuestCounts();
      const onStore = (e: StorageEvent) => { if (e.key === "guest_cart" || e.key === "guest_wishlist") computeGuestCounts(); };
      const onVis = () => computeGuestCounts();
      window.addEventListener("cart_updated", onCart);
      window.addEventListener("wishlist_updated", onWish);
      window.addEventListener("storage", onStore);
      document.addEventListener("visibilitychange", onVis);
      return () => {
        window.removeEventListener("cart_updated", onCart);
        window.removeEventListener("wishlist_updated", onWish);
        window.removeEventListener("storage", onStore);
        document.removeEventListener("visibilitychange", onVis);
      };
    }
    const refresh = async () => {
      const [{ count: cc }, { count: wc }] = await Promise.all([
        supabase.from("cart_items").select("*", { count: "exact", head: true }).eq("user_id", validUid),
        supabase.from("wishlist_items").select("*", { count: "exact", head: true }).eq("user_id", validUid),
      ]);
      if (cancelled) return;
      setCartCount(cc || 0);
      setWishlistCount(wc || 0);
    };
    refresh();
    const onLoggedCart = () => refresh();
    const onLoggedWish = () => refresh();
    window.addEventListener("cart_updated", onLoggedCart);
    window.addEventListener("wishlist_updated", onLoggedWish);
    const cartSub = supabase.channel(`shop_cart_${validUid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "cart_items", filter: `user_id=eq.${validUid}` }, refresh)
      .subscribe();
    const wishSub = supabase.channel(`shop_wish_${validUid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "wishlist_items", filter: `user_id=eq.${validUid}` }, refresh)
      .subscribe();
    return () => {
      cancelled = true;
      window.removeEventListener("cart_updated", onLoggedCart);
      window.removeEventListener("wishlist_updated", onLoggedWish);
      try { supabase.removeChannel(cartSub); } catch {}
      try { supabase.removeChannel(wishSub); } catch {}
    };
  }, [validUid]);

  // Category filter
  useEffect(() => {
    if (slug) setActiveCategorySlug(slug);
  }, [slug]);

  const { data: categories } = useQuery({
    queryKey: ["shop-categories"],
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("*");
      return (data || []) as { id: string; name: string; slug: string; image_url?: string | null }[];
    },
  });

  const { data: products, isLoading: loadingProducts } = useQuery({
    queryKey: ["shop-products-v2", activeCategorySlug, categories],
    queryFn: async () => {
      let q = supabase.from("products").select("*");

      // Filter by category slug (map shop slug → DB category_id)
      if (activeCategorySlug !== "all" && categories) {
        const targetSlug = activeCategorySlug.split("/")[0];
        // Support alias: desktops -> accessories (because we renamed "Desktops" to Accessories in CategoryPage)
        const candidateSlugs = [targetSlug];
        if (targetSlug === "accessories") candidateSlugs.push("desktops");
        if (targetSlug === "desktops") candidateSlugs.push("accessories");

        const match = categories.find((c) => candidateSlugs.includes(c.slug.toLowerCase()));
        if (match) q = q.eq("category_id", match.id);
      }
      const { data } = await q.order("created_at", { ascending: false });
      return (data || []) as Product[];
    },
    enabled: !!categories || activeCategorySlug === "all",
  });

  // Extract distinct brands from products for filter
  const distinctBrands = useMemo(() => {
    const s = new Set<string>();
    (products || []).forEach((p) => p.brand && s.add(p.brand));
    return Array.from(s).sort();
  }, [products]);

  // Filter / sort
  const filteredProducts = useMemo(() => {
    if (!products) return [] as Product[];
    let list = products.slice();

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        (p.model || "").toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q)
      );
    }

    list = list.filter((p) => {
      const price = Number(p.price) || 0;
      return price >= priceRange[0] && price <= priceRange[1];
    });

    if (selectedBrands.length) list = list.filter((p) => selectedBrands.includes(p.brand));
    if (minRating) list = list.filter((p) => (Number(p.rating) || 0) >= minRating);

    switch (sortBy) {
      case "price-asc": list.sort((a, b) => Number(a.price) - Number(b.price)); break;
      case "price-desc": list.sort((a, b) => Number(b.price) - Number(a.price)); break;
      case "rating": list.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0)); break;
      case "newest": list.sort((a, b) => (b.created_at > a.created_at ? 1 : -1)); break;
      default: break;
    }

    return list;
  }, [products, search, priceRange, selectedBrands, minRating, sortBy]);

  const toggleBrand = (b: string) =>
    setSelectedBrands((s) => s.includes(b) ? s.filter((x) => x !== b) : [...s, b]);

  const [addingId, setAddingId] = useState<string | null>(null);
  const [wishlistAddingId, setWishlistAddingId] = useState<string | null>(null);

  const goCart = () => navigate("/cart");

  const handleAddToCart = async (product: Product) => {
    setAddingId(product.id);
    setCartCount((c) => c + 1);
    toast.success(`Added to cart: ${product.name}`, {
      description: "Ready to checkout?",
      action: { label: "Go to Cart →", onClick: goCart },
      duration: 5000,
    });
    setTimeout(() => setAddingId(null), 400);

    (async () => {
      try {
        if (!validUid) {
          const raw = localStorage.getItem("guest_cart");
          const items: any[] = raw ? JSON.parse(raw) : [];
          const existing = items.find((i) => i.product_id === product.id || i.id === product.id);
          if (existing) existing.quantity = (Number(existing.quantity) || 0) + 1;
          else items.push({
            id: product.id,
            product_id: product.id,
            quantity: 1,
            price: Number(product.price || 0),
            name: product.name,
            brand: product.brand,
            image_url: product.image_url,
          });
          localStorage.setItem("guest_cart", JSON.stringify(items));
          window.dispatchEvent(new Event("cart_updated"));
        } else {
          const { data: existing, error: selErr } = await supabase.from("cart_items").select("id, quantity").eq("user_id", validUid).eq("product_id", product.id).maybeSingle();
          if (selErr) throw selErr;
          if (existing) {
            const { error: updErr } = await supabase.from("cart_items").update({ quantity: existing.quantity + 1 }).eq("id", existing.id);
            if (updErr) throw updErr;
          } else {
            const { error: insErr } = await supabase.from("cart_items").insert({
              user_id: validUid,
              product_id: product.id,
              quantity: 1,
            });
            if (insErr) throw insErr;
          }
          window.dispatchEvent(new Event("cart_updated"));
        }
      } catch (err: any) {
        setCartCount((c) => Math.max(0, c - 1));
        toast.error(err?.message || "Failed to add to cart");
        window.dispatchEvent(new Event("cart_updated"));
      }
    })();
  };

  const handleAddToWishlist = async (product: Product) => {
    let isDupLocal = false;
    if (!validUid) {
      try {
        const raw = localStorage.getItem("guest_wishlist");
        const items: any[] = raw ? JSON.parse(raw) : [];
        isDupLocal = !!items.find((i) => i.product_id === product.id || i.id === product.id);
      } catch {}
    }

    setWishlistAddingId(product.id);

    if (isDupLocal) {
      toast.info(`Already in wishlist: ${product.name}`);
      setTimeout(() => setWishlistAddingId(null), 400);
      return;
    }

    setWishlistCount((c) => c + 1);
    toast.success(`Added to wishlist: ${product.name}`);
    setTimeout(() => setWishlistAddingId(null), 400);

    (async () => {
      try {
        if (!validUid) {
          const raw = localStorage.getItem("guest_wishlist");
          const items: any[] = raw ? JSON.parse(raw) : [];
          const existing = items.find((i) => i.product_id === product.id || i.id === product.id);
          if (!existing) {
            items.push({ id: product.id, product_id: product.id, name: product.name, image_url: product.image_url, unit_price: Number(product.price), price: Number(product.price), brand: product.brand, rating: product.rating ?? null, reviews_count: product.reviews_count ?? null });
            localStorage.setItem("guest_wishlist", JSON.stringify(items));
            window.dispatchEvent(new Event("wishlist_updated"));
          } else {
            setWishlistCount((c) => Math.max(0, c - 1));
          }
        } else {
          const { data: existing } = await supabase.from("wishlist_items").select("id").eq("user_id", validUid).eq("product_id", product.id).maybeSingle();
          if (existing) {
            setWishlistCount((c) => Math.max(0, c - 1));
          } else {
            await supabase.from("wishlist_items").insert({ user_id: validUid, product_id: product.id });
            window.dispatchEvent(new Event("wishlist_updated"));
          }
        }
      } catch {
        setWishlistCount((c) => Math.max(0, c - 1));
        toast.error("Failed to add to wishlist");
        window.dispatchEvent(new Event("wishlist_updated"));
      }
    })();
  };

  const activeDisplayName =
    SHOP_CATEGORIES.find((c) => c.slug === activeCategorySlug || activeCategorySlug.startsWith(c.slug + "/"))?.name
    || "All Products";

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#1F2A44]" style={{ fontFamily: '"Inter", "Segoe UI", Roboto, sans-serif' }}>
      {/* ========== TOP GLOBAL NAV (Coupa-styled header) ========== */}
      <header className="sticky top-0 z-40 bg-[#0A2540] text-white shadow-lg border-b border-[#113A66]">
        <div className="px-4 sm:px-6 h-14 flex items-center gap-4">
          <button
            onClick={() => setSidebarOpen((s) => !s)}
            className="p-2 rounded-md hover:bg-white/10 transition md:hidden"
            aria-label="Toggle sidebar"
          >
            <MenuIcon className="w-5 h-5" />
          </button>

          <a href="/main" className="flex items-center gap-2 font-bold tracking-tight">
            <img src="https://ditserv.com/wp-content/uploads/2024/12/Artboard-1-1.png" alt="Dev IT Serv" className="h-9 drop-shadow-sm" />
          </a>

          <nav className="hidden lg:flex items-center gap-1 ml-6">
            <a className="px-3 py-1.5 rounded-md text-sm font-semibold text-white bg-[#113A66]/60" href="#">Shop</a>
            <a className="px-3 py-1.5 rounded-md text-sm text-blue-100 hover:bg-white/10" href="/main">Home</a>
            <a className="px-3 py-1.5 rounded-md text-sm text-blue-100 hover:bg-white/10" href="/my-orders">Orders</a>
            <a className="px-3 py-1.5 rounded-md text-sm text-blue-100 hover:bg-white/10" href="/cart">Cart</a>
            {(shopUser.role === "approver" || shopUser.role === "admin") && (
              <a className="px-3 py-1.5 rounded-md text-sm text-blue-100 hover:bg-white/10" href="/total-orders">Approvals</a>
            )}
          </nav>

          <div className="flex-1" />

          {/* Global search */}
          <div className="hidden md:flex relative max-w-lg w-full mx-4">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8AA4C8]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search the entire catalog, SKU, brand..."
              className="h-9 pl-9 bg-white/10 text-white placeholder-blue-200/70 border-white/10 focus:border-white/40 focus:bg-white/15"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate("/wishlist")}
              className="relative p-2 rounded-md hover:bg-white/10 transition"
              aria-label="Wishlist"
              title="Wishlist"
            >
              <Heart className="w-5 h-5" />
              {wishlistCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-rose-500 text-white text-[10px] font-bold h-4 min-w-[16px] px-1 flex items-center justify-center rounded-full border-2 border-[#0A2540]">
                  {wishlistCount}
                </span>
              )}
            </button>
            <button
              onClick={() => navigate("/cart")}
              className="relative p-2 rounded-md hover:bg-white/10 transition"
              aria-label="Cart"
              title="Cart"
            >
              <ShoppingCart className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-emerald-500 text-white text-[10px] font-bold h-4 min-w-[16px] px-1 flex items-center justify-center rounded-full border-2 border-[#0A2540]">
                  {cartCount}
                </span>
              )}
            </button>
            <div className="flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-md hover:bg-white/10 transition border border-white/0 hover:border-white/20">
              <Avatar className="h-8 w-8 border-2 border-white/25 shadow-sm">
                <AvatarFallback className={`${shopUser.avatar_class} text-[13px] font-bold`}>
                  {shopUser.initials || shopUser.display_name?.charAt(0) || shopUser.email?.charAt(0)?.toUpperCase() || "U"}
                </AvatarFallback>
              </Avatar>
              <div className="hidden sm:block leading-tight text-left">
                <div className="text-[13px] font-semibold text-white truncate max-w-[180px]">
                  {shopUser.display_name || "Guest"}
                </div>
                <div className="text-[11px] text-blue-200 flex items-center gap-1">
                  <Shield className="w-3 h-3" />
                  <span className="capitalize">{shopUser.role_label}</span>
                  <span>· {shopUser.source_label}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ========== COUPA STYLE WELCOME BANNER ========== */}
      {(shopUser.email || isPunchOutSession) && (
        <div className="bg-gradient-to-r from-[#F0F7FF] via-white to-white border-b border-blue-100">
          <div className="px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`w-11 h-11 rounded-full flex items-center justify-center shadow-md ring-2 ring-white ${shopUser.avatar_class}`}>
                <span className="font-bold text-sm">{shopUser.initials || shopUser.display_name?.charAt(0) || "U"}</span>
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0A2540] leading-tight">
                  Welcome, {shopUser.display_name}! 👋
                </h2>
                <p className="text-[12px] text-slate-500 flex items-center gap-2 mt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3 h-3 text-[#1D4ED8]" />
                    {shopUser.department || "Procurement"} · {shopUser.location || "Barclays"}
                  </span>
                  {shopUser.is_punchout || isPunchOutSession ? (
                    <Badge variant="outline" className="text-[10px] h-5 px-2 border-emerald-200 text-emerald-700 bg-emerald-50 flex items-center gap-1 font-medium">
                      <ShoppingBag className="w-3 h-3" />
                      Coupa PunchOut Session
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px] h-5 px-2 border-blue-200 text-blue-700 bg-blue-50 font-medium">
                      {shopUser.source_label}
                    </Badge>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-slate-500">
              {shopUser.employee_id && (
                <span className="inline-flex items-center gap-1.5">
                  <User className="w-3 h-3 text-slate-400" />
                  Employee ID: <span className="font-semibold text-slate-700">{shopUser.employee_id}</span>
                </span>
              )}
              {shopUser.manager_email && (
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3 h-3 text-slate-400" />
                  Reports to: <span className="font-semibold text-slate-700 truncate max-w-[200px]">{shopUser.manager_email}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========== BREADCRUMB + TITLE BAR ========== */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-4">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <a href="/main" className="flex items-center gap-1 hover:text-[#1D4ED8]"><Home className="w-3.5 h-3.5" /> Home</a>
          <span>/</span>
          <a href="/shop-catalog" className="hover:text-[#1D4ED8]">Catalog</a>
          {activeCategorySlug !== "all" && (
            <>
              <span>/</span>
              <span className="text-slate-900 font-medium">{activeDisplayName}</span>
            </>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-[26px] font-bold text-[#0A2540] tracking-tight">
              {activeDisplayName}
              <span className="ml-3 text-sm font-normal text-slate-500">
                {loadingProducts ? "Loading…" : `${filteredProducts.length} items`}
              </span>
            </h1>
            {(shopUser.email) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5 text-[#1D4ED8]" /> Procurement · {shopUser.location || "Barclays Gurugram"}</span>
                {shopUser.manager_email && (
                  <span className="inline-flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-[#1D4ED8]" /> Reports to {shopUser.manager_email}</span>
                )}
                {shopUser.employee_id && (
                  <span className="inline-flex items-center gap-1.5"><BarChart3 className="w-3.5 h-3.5 text-[#1D4ED8]" /> ID: {shopUser.employee_id}</span>
                )}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMobileFiltersOpen(true)}
              className="md:hidden flex items-center gap-2 h-9 px-3 rounded-md border border-slate-300 text-sm font-medium hover:bg-slate-50"
            >
              <FilterIcon className="w-4 h-4" /> Filters
            </button>

            <div className="hidden md:flex items-center gap-2">
              <label className="text-xs text-slate-500">Sort:</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="h-9 rounded-md border border-slate-300 bg-white text-sm px-3 focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
              >
                <option value="relevance">Most Relevant</option>
                <option value="newest">Newest Arrivals</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="rating">Customer Rating</option>
              </select>
            </div>

            <div className="hidden sm:flex items-center gap-1 p-0.5 rounded-md border border-slate-300 bg-white">
              <button
                onClick={() => setSelectedView("list")}
                className={`h-8 w-8 rounded flex items-center justify-center ${selectedView === "list" ? "bg-[#1D4ED8] text-white" : "text-slate-500 hover:bg-slate-100"}`}
                title="List view"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setSelectedView("grid")}
                className={`h-8 w-8 rounded flex items-center justify-center ${selectedView === "grid" ? "bg-[#1D4ED8] text-white" : "text-slate-500 hover:bg-slate-100"}`}
                title="Grid view"
              >
                <ShoppingBag className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ========== MAIN LAYOUT ========== */}
      <div className="flex">
        {/* SIDEBAR (desktop) */}
        <aside
          className={`${sidebarOpen ? "w-72" : "w-0"} hidden md:block shrink-0 transition-[width] duration-200 overflow-hidden border-r border-slate-200 bg-white`}
        >
          <div className="w-72 p-4 space-y-6">
            {/* Categories (flat, Coupa-style) */}
            <div>
              <button
                onClick={() => { setActiveCategorySlug("all"); navigate("/shop-catalog", { replace: true }); }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-sm font-semibold mb-2 ${activeCategorySlug === "all" ? "bg-[#1D4ED8] text-white" : "text-slate-700 hover:bg-slate-100"}`}
              >
                <LayoutGrid className="w-4 h-4" /> All Products
              </button>
              <div className="space-y-0.5">
                {SHOP_CATEGORIES.map((c) => {
                  const isActive = activeCategorySlug === c.slug;
                  return (
                    <button
                      key={c.slug}
                      onClick={() => {
                        setActiveCategorySlug(c.slug);
                        navigate(`/shop-catalog/${c.slug}`, { replace: true });
                      }}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-sm transition ${
                        isActive
                          ? "bg-blue-50 text-[#1D4ED8] font-semibold border-l-4 border-[#1D4ED8] pl-[6px]"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <c.Icon className="w-4 h-4 shrink-0" />
                      <span className="flex-1 text-left">{c.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Separator />

            {/* Price */}
            <div>
              <h3 className="text-sm font-bold text-[#0A2540] mb-3 flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-slate-500" /> Price Range
              </h3>
              <Slider
                value={priceRange}
                onValueChange={setPriceRange as any}
                min={0} max={300000} step={5000}
                className="mb-2"
              />
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>{formatCurrency(priceRange[0])}</span>
                <span>{formatCurrency(priceRange[1])}</span>
              </div>
            </div>

            <Separator />

            {/* Brands */}
            <div>
              <h3 className="text-sm font-bold text-[#0A2540] mb-3 flex items-center gap-2">
                <Package className="w-4 h-4 text-slate-500" /> Brand
              </h3>
              <div className="space-y-2 max-h-60 overflow-auto pr-1">
                {distinctBrands.map((b) => (
                  <label key={b} className="flex items-center gap-2 cursor-pointer group">
                    <Checkbox
                      checked={selectedBrands.includes(b)}
                      onCheckedChange={() => toggleBrand(b)}
                      className="data-[state=checked]:bg-[#1D4ED8] data-[state=checked]:border-[#1D4ED8]"
                    />
                    <span className="text-sm text-slate-700 group-hover:text-[#0A2540]">{b}</span>
                  </label>
                ))}
                {distinctBrands.length === 0 && (
                  <span className="text-xs text-slate-400">No brands to filter</span>
                )}
              </div>
            </div>

            <Separator />

            {/* Rating */}
            <div>
              <h3 className="text-sm font-bold text-[#0A2540] mb-3 flex items-center gap-2">
                <Star className="w-4 h-4 text-slate-500 fill-slate-200" /> Customer Rating
              </h3>
              <div className="space-y-2">
                {RATING_OPTIONS.map((r) => (
                  <button
                    key={r.value}
                    onClick={() => setMinRating(minRating === r.value ? null : r.value)}
                    className={`w-full flex items-center gap-3 px-2 py-1.5 rounded-md border text-sm transition ${
                      minRating === r.value
                        ? "border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]"
                        : "border-transparent hover:bg-slate-50"
                    }`}
                  >
                    <StarRating value={r.value} />
                    <span className="text-xs text-slate-500">{r.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {(selectedBrands.length || minRating || priceRange[0] !== 0 || priceRange[1] !== 300000) && (
              <button
                onClick={() => {
                  setSelectedBrands([]);
                  setMinRating(null);
                  setPriceRange([0, 300000]);
                }}
                className="text-xs text-[#1D4ED8] hover:underline"
              >
                Clear all filters
              </button>
            )}
          </div>
        </aside>

        {/* MOBILE FILTERS DRAWER */}
        <AnimatePresence>
          {mobileFiltersOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                onClick={() => setMobileFiltersOpen(false)}
                className="fixed inset-0 bg-black/40 z-40 md:hidden"
              />
              <motion.aside
                initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
                transition={{ type: "tween", duration: 0.2 }}
                className="fixed left-0 top-0 bottom-0 w-80 max-w-[90%] bg-white z-50 overflow-auto md:hidden shadow-2xl"
              >
                <div className="p-4 flex items-center justify-between border-b border-slate-200 sticky top-0 bg-white">
                  <h2 className="font-bold text-lg">Filters</h2>
                  <button onClick={() => setMobileFiltersOpen(false)} className="p-1.5 rounded-md hover:bg-slate-100">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-4 md:hidden space-y-6">
                  {/* Mirror the sidebar filters for mobile */}
                  <div>
                    <h3 className="text-sm font-bold text-[#0A2540] mb-2">Category</h3>
                    <div className="space-y-1">
                      <button
                        onClick={() => { setActiveCategorySlug("all"); navigate("/shop-catalog"); setMobileFiltersOpen(false); }}
                        className="w-full text-left px-2 py-1.5 rounded-md text-sm hover:bg-slate-100"
                      >
                        All Products
                      </button>
                      {SHOP_CATEGORIES.map((c) => (
                        <button
                          key={c.slug}
                          onClick={() => {
                            setActiveCategorySlug(c.slug);
                            navigate(`/shop-catalog/${c.slug}`);
                            setMobileFiltersOpen(false);
                          }}
                          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm ${
                            activeCategorySlug === c.slug ? "bg-blue-50 text-[#1D4ED8] font-semibold" : "hover:bg-slate-100"
                          }`}
                        >
                          <c.Icon className="w-4 h-4" /> {c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Separator />
                  <div>
                    <h3 className="text-sm font-bold text-[#0A2540] mb-3">Price Range</h3>
                    <Slider value={priceRange} onValueChange={setPriceRange as any} min={0} max={300000} step={5000} className="mb-2" />
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>{formatCurrency(priceRange[0])}</span>
                      <span>{formatCurrency(priceRange[1])}</span>
                    </div>
                  </div>
                  <Separator />
                  <div>
                    <h3 className="text-sm font-bold text-[#0A2540] mb-3">Brand</h3>
                    <div className="space-y-2 max-h-60 overflow-auto">
                      {distinctBrands.map((b) => (
                        <label key={b} className="flex items-center gap-2 cursor-pointer">
                          <Checkbox checked={selectedBrands.includes(b)} onCheckedChange={() => toggleBrand(b)} />
                          <span className="text-sm">{b}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <Separator />
                  <div>
                    <h3 className="text-sm font-bold text-[#0A2540] mb-3">Customer Rating</h3>
                    <div className="space-y-2">
                      {RATING_OPTIONS.map((r) => (
                        <button
                          key={r.value}
                          onClick={() => setMinRating(minRating === r.value ? null : r.value)}
                          className={`w-full flex items-center gap-3 px-2 py-1.5 rounded-md border ${
                            minRating === r.value ? "border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]" : "border-transparent"
                          }`}
                        >
                          <StarRating value={r.value} />
                          <span className="text-xs text-slate-500">{r.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button variant="outline" className="flex-1" onClick={() => {
                      setSelectedBrands([]); setMinRating(null); setPriceRange([0, 300000]);
                    }}>Clear</Button>
                    <Button className="flex-1 bg-[#1D4ED8] hover:bg-[#1741b0]" onClick={() => setMobileFiltersOpen(false)}>
                      Apply
                    </Button>
                  </div>
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* CONTENT */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1800px] mx-auto w-full">
          {/* Mobile search */}
          <div className="md:hidden mb-4 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search catalog, SKU, brand…"
              className="pl-9 h-10 bg-white"
            />
          </div>

          {/* Applied filters badges */}
          {(selectedBrands.length || minRating || priceRange[0] > 0 || priceRange[1] < 300000) && (
            <div className="mb-4 flex flex-wrap gap-2">
              {selectedBrands.map((b) => (
                <Badge key={b} variant="secondary" className="h-7 px-3 text-xs flex items-center gap-1 bg-blue-50 text-[#1D4ED8] border border-blue-200 hover:bg-blue-100">
                  {b}
                  <button onClick={() => toggleBrand(b)}><X className="w-3 h-3" /></button>
                </Badge>
              ))}
              {minRating && (
                <Badge variant="secondary" className="h-7 px-3 text-xs flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200">
                  {minRating}+ Stars
                  <button onClick={() => setMinRating(null)}><X className="w-3 h-3" /></button>
                </Badge>
              )}
              {(priceRange[0] > 0 || priceRange[1] < 300000) && (
                <Badge variant="secondary" className="h-7 px-3 text-xs flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {formatCurrency(priceRange[0])} — {formatCurrency(priceRange[1])}
                  <button onClick={() => setPriceRange([0, 300000])}><X className="w-3 h-3" /></button>
                </Badge>
              )}
            </div>
          )}

          {loadingProducts && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-white rounded-xl border border-slate-200 p-5 h-44 animate-pulse">
                  <div className="flex gap-4">
                    <div className="w-40 h-32 bg-slate-200 rounded-lg" />
                    <div className="flex-1 space-y-3">
                      <div className="h-4 bg-slate-200 rounded w-3/4" />
                      <div className="h-3 bg-slate-200 rounded w-1/2" />
                      <div className="h-3 bg-slate-200 rounded w-full" />
                      <div className="h-3 bg-slate-200 rounded w-5/6" />
                      <div className="h-8 bg-slate-200 rounded w-32 mt-4" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loadingProducts && filteredProducts.length === 0 && (
            <Card className="p-12 text-center bg-white border-dashed">
              <div className="w-16 h-16 rounded-full bg-slate-100 mx-auto flex items-center justify-center mb-4">
                <Package className="w-8 h-8 text-slate-400" />
              </div>
              <h3 className="text-xl font-bold text-slate-800">No items match your filters</h3>
              <p className="text-slate-500 mt-1">Try changing category, clearing filters, or broadening your search.</p>
              <Button
                variant="outline"
                className="mt-5"
                onClick={() => { setSelectedBrands([]); setMinRating(null); setPriceRange([0, 300000]); setSearch(""); }}
              >
                Reset filters
              </Button>
            </Card>
          )}

          {/* LIST VIEW (default, Coupa style) */}
          {!loadingProducts && filteredProducts.length > 0 && selectedView === "list" && (
            <div className="space-y-3">
              <AnimatePresence initial={false}>
                {filteredProducts.map((p, i) => {
                  const price = Number(p.price) || 0;
                  const origPrice = Number(p.original_price) || price;
                  const discount = p.discount_percent
                    ? Number(p.discount_percent)
                    : (origPrice && origPrice > price) ? Math.round(((origPrice - price) / origPrice) * 100) : 0;
                  const rating = Number(p.rating) || 4.3;
                  const reviews = Number(p.reviews_count) || 12;
                  const specs = (p.specifications as Record<string, unknown>) || {};
                  const ram = p.ram || specs.ram || "—";
                  const rom = p.rom || specs.rom || "—";
                  const isAdding = addingId === p.id;
                  return (
                    <motion.article
                      key={p.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(i * 0.02, 0.2) }}
                      className="bg-white rounded-xl border border-slate-200 hover:border-[#1D4ED8]/30 hover:shadow-[0_4px_20px_-8px_rgba(29,78,216,0.25)] transition-all group"
                    >
                      <div className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:gap-5">
                        {/* Image */}
                        <div
                          className="sm:w-48 sm:h-40 shrink-0 rounded-lg bg-slate-50 border border-slate-100 overflow-hidden flex items-center justify-center cursor-pointer"
                          onClick={() => navigate(`/product/${p.id}`)}
                        >
                          {p.image_url ? (
                            <img
                              src={p.image_url}
                              alt={p.name}
                              loading="lazy"
                              className="w-full h-full object-contain mix-blend-multiply group-hover:scale-105 transition-transform"
                              onError={(e: any) => { e.currentTarget.style.display = "none"; }}
                            />
                          ) : (
                            <Laptop className="w-14 h-14 text-slate-300" />
                          )}
                        </div>

                        {/* Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-start gap-2 mb-1.5">
                            {discount > 0 && (
                              <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] px-2 py-0.5">
                                -{discount}%
                              </Badge>
                            )}
                            <Badge variant="outline" className="text-[11px] text-slate-500 border-slate-200">{p.brand}</Badge>
                            {p.model && (
                              <Badge variant="outline" className="text-[11px] text-slate-500 border-slate-200 font-mono">SKU {p.model}</Badge>
                            )}
                          </div>

                          <h3
                            onClick={() => navigate(`/product/${p.id}`)}
                            className="text-base sm:text-[17px] font-semibold text-[#0A2540] leading-snug cursor-pointer hover:text-[#1D4ED8]"
                          >
                            {p.name}
                          </h3>

                          {p.description && (
                            <p className="mt-1 text-[13px] text-slate-600 line-clamp-2">{p.description}</p>
                          )}

                          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200">
                              RAM <span className="font-semibold text-slate-800">{ram}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200">
                              Storage <span className="font-semibold text-slate-800">{rom}</span>
                            </span>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center gap-3">
                            <StarRating value={rating} />
                            <span className="text-xs text-slate-600">{rating.toFixed(1)} ({reviews} reviews)</span>
                            <Badge variant="outline" className="border-emerald-200 text-emerald-700 bg-emerald-50/60 text-[11px]">In stock</Badge>
                          </div>
                        </div>

                        {/* Price + actions */}
                        <div className="sm:w-60 sm:border-l sm:border-slate-100 sm:pl-5 mt-3 sm:mt-0 pt-3 sm:pt-0 flex flex-row sm:flex-col items-end sm:items-end justify-between gap-3">
                          <div className="text-right">
                            <div className="text-2xl font-black text-[#0A2540] tracking-tight">
                              {formatCurrency(price)}
                            </div>
                            {discount > 0 && (
                              <div className="text-xs text-slate-400 line-through mt-0.5">{formatCurrency(origPrice)}</div>
                            )}
                            <div className="text-[11px] text-emerald-700 mt-1">
                              or 3 × {formatCurrency(Math.ceil(price / 3))} interest-free
                            </div>
                          </div>
                          <div className="flex sm:flex-col gap-2 w-full sm:w-auto">
                            <button
                              onClick={() => handleAddToWishlist(p)}
                              disabled={wishlistAddingId === p.id}
                              className={`w-full sm:w-auto px-4 py-2 rounded-xl border-2 text-sm font-semibold transition flex items-center justify-center gap-2 shadow-sm ${
                                wishlistAddingId === p.id
                                  ? "bg-rose-50 border-rose-200 text-rose-700"
                                  : "bg-rose-500 hover:bg-rose-600 border-rose-500 text-white"
                              }`}
                              aria-label="Add to Wishlist"
                              title="Add to Wishlist"
                            >
                              {wishlistAddingId === p.id ? (
                                <>
                                  <Check className="w-4 h-4" /> Added
                                </>
                              ) : (
                                <>
                                  <Heart className="w-4 h-4" /> Add to Wishlist
                                </>
                              )}
                            </button>
                            <Button
                              onClick={() => handleAddToCart(p)}
                              disabled={isAdding}
                              className={`h-10 sm:w-full px-5 rounded-md font-semibold shadow-sm transition ${
                                isAdding
                                  ? "bg-emerald-500 text-white"
                                  : "bg-[#1D4ED8] hover:bg-[#1741b0] text-white"
                              }`}
                            >
                              {isAdding ? (
                                <span className="inline-flex items-center gap-2"><Check className="w-4 h-4" /> Added</span>
                              ) : (
                                <span className="inline-flex items-center gap-2">
                                  <ShoppingCart className="w-4 h-4" /> Add to Cart
                                </span>
                              )}
                            </Button>
                            {isAdding && (
                              <Button
                                onClick={goCart}
                                className="h-10 w-full px-5 rounded-md font-semibold shadow-sm transition bg-emerald-600 hover:bg-emerald-700 text-white"
                              >
                                <ShoppingBag className="w-4 h-4 mr-2" /> Go to Cart & Place Order →
                              </Button>
                            )}
                            <button
                              onClick={() => navigate(`/product/${p.id}`)}
                              className="flex w-full justify-center text-xs text-[#1D4ED8] hover:underline py-1"
                            >
                              View details <ArrowRight className="w-3 h-3 ml-1" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>
          )}

          {/* GRID VIEW */}
          {!loadingProducts && filteredProducts.length > 0 && selectedView === "grid" && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
              <AnimatePresence initial={false}>
                {filteredProducts.map((p, i) => {
                  const price = Number(p.price) || 0;
                  const origPrice = Number(p.original_price) || price;
                  const discount = p.discount_percent
                    ? Number(p.discount_percent)
                    : (origPrice && origPrice > price) ? Math.round(((origPrice - price) / origPrice) * 100) : 0;
                  const rating = Number(p.rating) || 4.3;
                  const isAdding = addingId === p.id;
                  return (
                    <motion.article
                      key={p.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(i * 0.03, 0.25) }}
                      className="bg-white rounded-xl border border-slate-200 hover:border-[#1D4ED8]/30 hover:shadow-lg transition-all group flex flex-col overflow-hidden"
                    >
                      <div className="relative aspect-[4/3] bg-slate-50 overflow-hidden">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            loading="lazy"
                            onClick={() => navigate(`/product/${p.id}`)}
                            className="w-full h-full object-contain p-3 mix-blend-multiply cursor-pointer group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Laptop className="w-12 h-12 text-slate-300" />
                          </div>
                        )}
                        {discount > 0 && (
                          <Badge className="absolute top-2 left-2 bg-emerald-500 text-white text-[11px] px-2 py-0.5">
                            -{discount}%
                          </Badge>
                        )}
                      </div>
                      <div className="p-3 flex-1 flex flex-col">
                        <div className="text-[11px] text-slate-500 font-medium">{p.brand}</div>
                        <h3
                          onClick={() => navigate(`/product/${p.id}`)}
                          className="mt-0.5 text-[13.5px] font-semibold text-[#0A2540] leading-snug line-clamp-2 cursor-pointer hover:text-[#1D4ED8] flex-1"
                        >
                          {p.name}
                        </h3>
                        <div className="mt-1 flex items-center gap-1.5">
                          <StarRating value={rating} size={12} />
                          <span className="text-[11px] text-slate-500">{rating.toFixed(1)}</span>
                        </div>
                        <div className="mt-2 flex items-baseline gap-1.5">
                          <span className="text-lg font-black text-[#0A2540]">{formatCurrency(price)}</span>
                          {discount > 0 && (
                            <span className="text-[11px] text-slate-400 line-through">{formatCurrency(origPrice)}</span>
                          )}
                        </div>
                        <button
                          onClick={() => handleAddToWishlist(p)}
                          disabled={wishlistAddingId === p.id}
                          className={`mt-2 h-8.5 w-full rounded-lg border-2 text-[12px] font-semibold transition flex items-center justify-center gap-1.5 shadow-sm ${
                            wishlistAddingId === p.id
                              ? "bg-rose-50 border-rose-200 text-rose-700"
                              : "bg-rose-500 hover:bg-rose-600 border-rose-500 text-white"
                          }`}
                          style={{ minHeight: "34px" }}
                          aria-label="Add to Wishlist"
                          title="Add to Wishlist"
                        >
                          {wishlistAddingId === p.id ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Added
                            </>
                          ) : (
                            <>
                              <Heart className="w-3.5 h-3.5" /> Add to Wishlist
                            </>
                          )}
                        </button>
                        <Button
                          onClick={() => handleAddToCart(p)}
                          disabled={isAdding}
                          size="sm"
                          className={`mt-2 h-9 w-full rounded-md font-semibold ${
                            isAdding ? "bg-emerald-500 text-white" : "bg-[#1D4ED8] hover:bg-[#1741b0] text-white"
                          }`}
                        >
                          {isAdding ? <Check className="w-4 h-4 mr-1.5" /> : <ShoppingCart className="w-4 h-4 mr-1.5" />}
                          {isAdding ? "Added ✓" : "Add to Cart"}
                        </Button>
                        {isAdding && (
                          <Button
                            onClick={goCart}
                            size="sm"
                            className="mt-2 h-9 w-full rounded-md font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <ShoppingBag className="w-4 h-4 mr-1.5" /> Go to Cart & Place Order →
                          </Button>
                        )}
                      </div>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </main>
      </div>

      {/* Pagination stub */}
      {!loadingProducts && filteredProducts.length > 30 && (
        <div className="flex items-center justify-center gap-1 py-8">
          <button className="h-9 w-9 rounded-md border border-slate-300 hover:bg-slate-50 flex items-center justify-center">
            <ChevronLeft className="w-4 h-4" />
          </button>
          {[1, 2, 3, 4].map((p) => (
            <button
              key={p}
              className={`h-9 min-w-9 px-3 rounded-md text-sm ${
                p === 1 ? "bg-[#1D4ED8] text-white font-semibold" : "border border-slate-300 hover:bg-slate-50"
              }`}
            >
              {p}
            </button>
          ))}
          <button className="h-9 w-9 rounded-md border border-slate-300 hover:bg-slate-50 flex items-center justify-center">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export default ShopCatalog;
