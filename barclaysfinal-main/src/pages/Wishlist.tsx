import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import ProductCard from "@/components/ProductCard";
import { Heart, Trash2 } from "lucide-react";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";

const Wishlist = () => {
  const { user } = useAuth();
  type GuestWishItem = { id: string; name: string; brand: string; price: number; image_url: string | null; rating?: number | null; reviews_count?: number | null };
  const [guestItems, setGuestItems] = useState<GuestWishItem[]>([]);
  const queryClient = useQueryClient();

  const { data: items, isLoading } = useQuery({
    queryKey: ["wishlist", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("wishlist_items").select("*, products(*)").eq("user_id", user!.id);
      return data || [];
    },
    enabled: !!user,
  });

  const removeLogged = useMutation({
    mutationFn: async (productId: string) => {
      await supabase.from("wishlist_items").delete().eq("user_id", user!.id).eq("product_id", productId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wishlist", user?.id] });
      window.dispatchEvent(new Event("wishlist_updated"));
    },
  });

  const removeGuest = (productId: string) => {
    const next = guestItems.filter((i) => i.id !== productId);
    setGuestItems(next);
    localStorage.setItem("guest_wishlist", JSON.stringify(next));
    window.dispatchEvent(new Event("wishlist_updated"));
  };

  useEffect(() => {
    if (!user) {
      try {
        const raw = localStorage.getItem("guest_wishlist");
        const list: GuestWishItem[] = raw ? JSON.parse(raw) : [];
        setGuestItems(list);
      } catch {
        setGuestItems([]);
      }
      const onStorage = (e: StorageEvent) => {
        if (e.key === "guest_wishlist") {
          const list: GuestWishItem[] = e.newValue ? JSON.parse(e.newValue) : [];
          setGuestItems(list);
        }
      };
      window.addEventListener("storage", onStorage);
      return () => window.removeEventListener("storage", onStorage);
    }
  }, [user]);

  return (
    <Layout>
      <div className="container mx-auto px-4 py-10">
        <h1 className="text-3xl font-display font-bold text-foreground mb-8">My Wishlist</h1>
        {user ? (
          isLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">{[...Array(4)].map((_, i) => <div key={i} className="aspect-[3/4] bg-muted rounded-xl animate-pulse" />)}</div>
          ) : items && items.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {items.map((item, i) => {
                const p = item.products as any;
                return (
                  <motion.div key={item.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="relative">
                    <button onClick={() => removeLogged.mutate(p.id)} className="absolute top-2 right-2 z-10 p-2 bg-card/80 border border-border rounded-full hover:bg-card">
                      <Trash2 className="h-4 w-4 text-foreground/70" />
                    </button>
                    <ProductCard id={p.id} name={p.name} brand={p.brand} price={Number(p.price)} originalPrice={p.original_price ? Number(p.original_price) : null} discountPercent={p.discount_percent ? Number(p.discount_percent) : null} imageUrl={p.image_url} rating={p.rating ? Number(p.rating) : null} reviewsCount={p.reviews_count} />
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-20">
              <Heart className="h-16 w-16 mx-auto mb-4 text-muted-foreground/30" />
              <h3 className="text-xl font-display font-semibold text-muted-foreground">Your wishlist is empty</h3>
            </div>
          )
        ) : guestItems && guestItems.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {guestItems.map((p, i) => (
              <motion.div key={p.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="relative">
                <button onClick={() => removeGuest(p.id)} className="absolute top-2 right-2 z-10 p-2 bg-card/80 border border-border rounded-full hover:bg-card">
                  <Trash2 className="h-4 w-4 text-foreground/70" />
                </button>
                <ProductCard id={p.id} name={p.name} brand={p.brand} price={Number(p.price)} originalPrice={null} discountPercent={null} imageUrl={p.image_url || null} rating={p.rating ?? null} reviewsCount={p.reviews_count ?? null} />
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="text-center py-20">
            <Heart className="h-16 w-16 mx-auto mb-4 text-muted-foreground/30" />
            <h3 className="text-xl font-display font-semibold text-muted-foreground">Your wishlist is empty</h3>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Wishlist;
