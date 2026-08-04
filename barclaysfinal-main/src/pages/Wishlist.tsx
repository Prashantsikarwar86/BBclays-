import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import ProductCard from "@/components/ProductCard";
import { Heart, Trash2 } from "lucide-react";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { getValidUserId } from "@/lib/utils";

const Wishlist = () => {
  const { user } = useAuth();
  const validUid = getValidUserId(user);
  type GuestWishItem = { id: string; name: string; brand: string; price: number | string; image_url: string | null; rating?: number | null; reviews_count?: number | null };
  const [guestItems, setGuestItems] = useState<GuestWishItem[]>([]);
  const queryClient = useQueryClient();

  const { data: items, isLoading } = useQuery({
    queryKey: ["wishlist", validUid],
    queryFn: async () => {
      const { data } = await supabase.from("wishlist_items").select("*, products(*)").eq("user_id", validUid!);
      return data || [];
    },
    enabled: !!validUid,
  });

  const removeLogged = useMutation({
    mutationFn: async (productId: string) => {
      await supabase.from("wishlist_items").delete().eq("user_id", validUid!).eq("product_id", productId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wishlist", validUid] });
      window.dispatchEvent(new Event("wishlist_updated"));
    },
  });

  const removeGuest = (productId: string) => {
    const next = guestItems.filter((i) => i.id !== productId && (i as any).product_id !== productId);
    setGuestItems(next);
    localStorage.setItem("guest_wishlist", JSON.stringify(next));
    window.dispatchEvent(new Event("wishlist_updated"));
  };

  useEffect(() => {
    if (!validUid) {
      const read = () => {
        try {
          const raw = localStorage.getItem("guest_wishlist");
          const list: any[] = raw ? JSON.parse(raw) : [];
          const normalized: GuestWishItem[] = list.map((i) => ({
            id: i.id || i.product_id,
            name: i.name,
            brand: i.brand || "",
            price: Number(i.price ?? i.unit_price ?? 0) || 0,
            image_url: i.image_url ?? null,
            rating: i.rating ?? null,
            reviews_count: i.reviews_count ?? null,
          }));
          setGuestItems(normalized);
        } catch {
          setGuestItems([]);
        }
      };
      read();
      const onWish = () => read();
      const onStore = (e: StorageEvent) => { if (e.key === "guest_wishlist") read(); };
      const onVis = () => read();
      window.addEventListener("wishlist_updated", onWish);
      window.addEventListener("storage", onStore);
      document.addEventListener("visibilitychange", onVis);
      return () => {
        window.removeEventListener("wishlist_updated", onWish);
        window.removeEventListener("storage", onStore);
        document.removeEventListener("visibilitychange", onVis);
      };
    }
  }, [validUid]);

  const emptyState = (
    <div className="text-center py-20">
      <Heart className="h-16 w-16 mx-auto mb-4 text-muted-foreground/30" />
      <h3 className="text-xl font-display font-semibold text-muted-foreground">Your wishlist is empty</h3>
    </div>
  );

  const loadingState = (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-6">{[...Array(4)].map((_, i) => <div key={i} className="aspect-[3/4] bg-muted rounded-xl animate-pulse" />)}</div>
  );

  const loggedRender = items && items.length > 0 && (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
      {items.map((item, i) => {
        const raw = (item as any).products || {};
        const p = {
          id: raw.id ?? (item as any).product_id ?? item.id,
          name: raw.name ?? "",
          brand: raw.brand ?? "",
          price: Number(raw.price ?? raw.unit_price ?? 0) || 0,
          original_price: raw.original_price != null ? Number(raw.original_price) : null,
          discount_percent: raw.discount_percent != null ? Number(raw.discount_percent) : null,
          image_url: raw.image_url ?? null,
          rating: raw.rating != null ? Number(raw.rating) : null,
          reviews_count: raw.reviews_count ?? null,
        };
        return (
          <motion.div key={item.id ?? p.id ?? i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="relative">
            <button onClick={() => removeLogged.mutate(p.id)} className="absolute top-2 right-2 z-10 p-2 bg-card/80 border border-border rounded-full hover:bg-card">
              <Trash2 className="h-4 w-4 text-foreground/70" />
            </button>
            <ProductCard id={p.id} name={p.name} brand={p.brand} price={p.price} originalPrice={p.original_price} discountPercent={p.discount_percent} imageUrl={p.image_url} rating={p.rating} reviewsCount={p.reviews_count} />
          </motion.div>
        );
      })}
    </div>
  );

  const guestRender = guestItems && guestItems.length > 0 && (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
      {guestItems.map((p, i) => {
        const price = Number(p.price || 0);
        return (
          <motion.div key={p.id || i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="relative">
            <button onClick={() => removeGuest(p.id)} className="absolute top-2 right-2 z-10 p-2 bg-card/80 border border-border rounded-full hover:bg-card">
              <Trash2 className="h-4 w-4 text-foreground/70" />
            </button>
            <ProductCard id={p.id} name={p.name} brand={p.brand} price={price} originalPrice={null} discountPercent={null} imageUrl={p.image_url || null} rating={p.rating ?? null} reviewsCount={p.reviews_count ?? null} />
          </motion.div>
        );
      })}
    </div>
  );

  return (
    <Layout>
      <div className="container mx-auto px-4 py-10">
        <h1 className="text-3xl font-display font-bold text-foreground mb-8">My Wishlist</h1>
        {validUid
          ? isLoading
            ? loadingState
            : loggedRender || emptyState
          : guestRender || emptyState
        }
      </div>
    </Layout>
  );
};

export default Wishlist;
