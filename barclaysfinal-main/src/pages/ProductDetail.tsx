import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { ShoppingCart, Heart, Star, Minus, Plus, Truck, Shield, RotateCcw, ChevronLeft, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { useState } from "react";
import { getValidUserId } from "@/lib/utils";

interface GuestCartItem {
  id: string;
  name: string;
  brand: string;
  price: number;
  image_url: string | null;
  quantity: number;
}

const ProductDetail = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const validUid = getValidUserId(user);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [wishlisting, setWishlisting] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const { data: product, isLoading } = useQuery({
    queryKey: ["product", id],
    queryFn: async () => {
      const { data } = await supabase.from("products").select("*, categories(name, slug)").eq("id", id!).single();
      return data;
    },
    enabled: !!id,
  });

  const addToCart = async () => {
    if (!validUid) {
      try {
        setAdding(true);
        const raw = localStorage.getItem("guest_cart");
        const cart: GuestCartItem[] = raw ? JSON.parse(raw) : [];
        const idx = cart.findIndex((i) => i.id === id);
        if (idx >= 0) {
          cart[idx].quantity = (cart[idx].quantity || 0) + quantity;
        } else {
          cart.push({
            id: id!,
            name: product?.name || "",
            brand: product?.brand || "",
            price: Number(product?.price || 0),
            image_url: product?.image_url || null,
            quantity,
          });
        }
        localStorage.setItem("guest_cart", JSON.stringify(cart));
        toast.success("Added to cart!");
        window.dispatchEvent(new Event("cart_updated"));
      } catch (err: any) {
        toast.error(err?.message || "Failed to add to cart");
      } finally {
        setAdding(false);
      }
      return;
    }
    try {
      setAdding(true);
      const { data: existing, error: selErr } = await supabase
        .from("cart_items")
        .select("id, quantity")
        .eq("user_id", validUid)
        .eq("product_id", id!)
        .maybeSingle();
      if (selErr) throw selErr;
      if (existing?.id) {
        const newQty = (existing.quantity || 0) + quantity;
        const { error: updErr } = await supabase.from("cart_items").update({ quantity: newQty }).eq("id", existing.id);
        if (updErr) throw updErr;
      } else {
        const { error: insErr } = await supabase.from("cart_items").insert({ user_id: validUid, product_id: id!, quantity });
        if (insErr) throw insErr;
      }
      toast.success("Added to cart!");
      window.dispatchEvent(new Event("cart_updated"));
    } catch (err: any) {
      toast.error(err?.message || "Failed to add to cart");
    } finally {
      setAdding(false);
    }
  };

  const addToWishlist = async () => {
    if (!validUid) {
      try {
        setWishlisting(true);
        const raw = localStorage.getItem("guest_wishlist");
        const list: GuestCartItem[] = raw ? JSON.parse(raw) : [];
        if (!list.find((i) => i.id === id)) {
          list.push({
            id: id!,
            name: product?.name || "",
            brand: product?.brand || "",
            price: Number(product?.price || 0),
            image_url: product?.image_url || null,
            quantity: 1,
          });
          localStorage.setItem("guest_wishlist", JSON.stringify(list));
          toast.success("Added to wishlist!");
          window.dispatchEvent(new Event("wishlist_updated"));
        } else {
          toast.success("Already in wishlist");
        }
      } catch (err: any) {
        toast.error(err?.message || "Failed to add to wishlist");
      } finally {
        setWishlisting(false);
      }
      return;
    }
    try {
      setWishlisting(true);
      const { data: existing, error: selErr } = await supabase
        .from("wishlist_items")
        .select("id")
        .eq("user_id", validUid)
        .eq("product_id", id!)
        .maybeSingle();
      if (selErr) throw selErr;
      if (existing?.id) {
        toast.success("Already in wishlist");
      } else {
        const { error: insErr } = await supabase.from("wishlist_items").insert({ user_id: validUid, product_id: id! });
        if (insErr) throw insErr;
        toast.success("Added to wishlist!");
      }
      window.dispatchEvent(new Event("wishlist_updated"));
    } catch (err: any) {
      toast.error(err?.message || "Failed to add to wishlist");
    } finally {
      setWishlisting(false);
    }
  };

  if (isLoading) return (
    <Layout>
      <div className="container mx-auto px-4 py-10">
        <div className="grid md:grid-cols-2 gap-12">
          <div className="aspect-square bg-muted rounded-2xl animate-pulse" />
          <div className="space-y-4">
            {[...Array(6)].map((_, i) => <div key={i} className="h-6 bg-muted rounded animate-pulse" style={{ width: `${80 - i * 10}%` }} />)}
          </div>
        </div>
      </div>
    </Layout>
  );

  if (!product) return <Layout><div className="container mx-auto px-4 py-20 text-center"><h2 className="text-2xl font-display font-bold text-muted-foreground">Product not found</h2></div></Layout>;

  const specs = product.specifications as Record<string, string> | null;

  const gallery: string[] = (() => {
    const imgs = (product?.images as string[] | null) || [];
    const cover = product?.image_url ? [product.image_url] : [];
    const all = [...cover, ...imgs].filter(Boolean);
    return all.length ? all : [];
  })();

  const prev = () => setActiveIndex((i) => Math.max(0, i - 1));
  const next = () => setActiveIndex((i) => Math.min(gallery.length - 1, i + 1));

  return (
    <Layout>
      <div className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid lg:grid-cols-2 gap-12">
          {/* Image */}
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
            <div className="bg-muted/50 rounded-2xl overflow-hidden border border-border card-shadow relative">
              {gallery.length ? (
                <img src={gallery[activeIndex]} alt={product.name} className="w-full h-[520px] object-cover" />
              ) : (
                <div className="w-full h-[520px] flex items-center justify-center text-muted-foreground">No Image</div>
              )}
              {gallery.length > 1 && (
                <>
                  <button onClick={prev} className="absolute left-3 top-1/2 -translate-y-1/2 p-2 bg-card/80 rounded-full hover:bg-card">
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button onClick={next} className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-card/80 rounded-full hover:bg-card">
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
            <div className="flex gap-3">
              <Button onClick={addToCart} size="lg" disabled={adding} className="flex-1 bg-foreground text-background hover:bg-foreground/90 font-semibold gap-2 text-base">
                <ShoppingCart className="h-5 w-5" /> {adding ? "ADDING..." : "ADD TO CART"}
              </Button>
              <Button onClick={addToWishlist} size="lg" variant="outline" disabled={wishlisting} className="gap-2">
                <Heart className={`h-5 w-5 ${wishlisting ? 'text-destructive animate-pulse' : ''}`} /> {wishlisting ? "ADDING..." : "WISHLIST"}
              </Button>
            </div>
            {gallery.length > 1 && (
              <div className="flex items-center gap-3 overflow-x-auto pb-2">
                {gallery.map((src, idx) => (
                  <button key={idx} onClick={() => setActiveIndex(idx)} className={`h-20 w-20 flex-shrink-0 rounded-lg overflow-hidden border ${activeIndex === idx ? 'border-accent' : 'border-border'}`}>
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </motion.div>

          {/* Details */}
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-6 lg:sticky lg:top-24 h-fit">
            {product.categories && (
              <span className="text-xs font-semibold text-accent uppercase tracking-wider">{(product.categories as any).name}</span>
            )}
            <h1 className="text-4xl font-display font-bold text-foreground">{product.name}</h1>
            <p className="text-sm text-muted-foreground uppercase font-semibold">{product.brand}</p>

            {product.rating && Number(product.rating) > 0 && (
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1 bg-green-600 text-primary-foreground text-sm font-bold px-2 py-1 rounded">
                  {Number(product.rating)} <Star className="h-3.5 w-3.5 fill-current" />
                </span>
                <span className="text-sm text-muted-foreground">({product.reviews_count || 0} Reviews)</span>
              </div>
            )}

            <div className="flex items-baseline gap-3">
              {product.discount_percent && Number(product.discount_percent) > 0 && (
                <span className="text-destructive font-bold">-{Number(product.discount_percent)}%</span>
              )}
              <span className="text-4xl font-bold text-foreground">₹{Number(product.price).toLocaleString()}</span>
              {product.original_price && Number(product.original_price) > Number(product.price) && (
                <span className="text-lg text-muted-foreground line-through">MRP: ₹{Number(product.original_price).toLocaleString()}</span>
              )}
            </div>

            <p className="text-sm text-muted-foreground">Inclusive of all taxes</p>

            {/* Quantity */}
            <div className="flex items-center gap-4">
              <span className="text-sm font-semibold text-foreground">Qty:</span>
              <div className="flex items-center border border-border rounded-lg overflow-hidden">
                <button onClick={() => setQuantity(Math.max(1, quantity - 1))} className="p-2 hover:bg-muted transition-colors"><Minus className="h-4 w-4" /></button>
                <span className="px-4 py-2 font-semibold text-foreground min-w-[3rem] text-center">{quantity}</span>
                <button onClick={() => setQuantity(quantity + 1)} className="p-2 hover:bg-muted transition-colors"><Plus className="h-4 w-4" /></button>
              </div>
            </div>

            

            {/* Features */}
            <div className="grid grid-cols-4 gap-4 pt-4 border-t border-border">
              {[
                { icon: Truck, label: "Free Delivery" },
                { icon: Shield, label: "Warranty" },
                { icon: RotateCcw, label: "Easy Returns" },
                { icon: Shield, label: "Secure Pay" },
              ].map((f, i) => (
                <div key={i} className="text-center">
                  <f.icon className="h-5 w-5 mx-auto mb-1 text-accent" />
                  <p className="text-xs text-muted-foreground font-medium">{f.label}</p>
                </div>
              ))}
            </div>

            {/* Specs */}
            <div className="pt-4 border-t border-border">
              <h3 className="font-display font-semibold text-foreground mb-3">Key Details</h3>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                {(product.model || (specs as any)?.model) && (
                  <div className="flex justify-between py-2 border-b border-border/50">
                    <span className="text-muted-foreground">Model</span>
                    <span className="font-medium text-foreground">{product.model || (specs as any)?.model}</span>
                  </div>
                )}
                {(product.ram || (specs as any)?.ram) && (
                  <div className="flex justify-between py-2 border-b border-border/50">
                    <span className="text-muted-foreground">RAM</span>
                    <span className="font-medium text-foreground">{product.ram || (specs as any)?.ram}</span>
                  </div>
                )}
                {(product.rom || (specs as any)?.rom) && (
                  <div className="flex justify-between py-2 border-b border-border/50">
                    <span className="text-muted-foreground">Storage (ROM)</span>
                    <span className="font-medium text-foreground">{product.rom || (specs as any)?.rom}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Description */}
            {product.description && (
              <div className="pt-4 border-t border-border">
                <h3 className="font-display font-semibold text-foreground mb-2">Description</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{product.description}</p>
              </div>
            )}

            {/* Other Specs */}
            {specs && Object.keys(specs).length > 0 && (
              <div className="pt-4 border-t border-border">
                <h3 className="font-display font-semibold text-foreground mb-3">Technical Specifications</h3>
                <div className="space-y-2">
                  {Object.entries(specs).map(([key, val]) => (
                    <div key={key} className="flex justify-between text-sm py-2 border-b border-border/50 last:border-0">
                      <span className="text-muted-foreground">{key}</span>
                      <span className="font-medium text-foreground">{val}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </Layout>
  );
};

export default ProductDetail;
