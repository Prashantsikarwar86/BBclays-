import { Link } from "react-router-dom";
import { Heart, ShoppingCart, Star } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useState } from "react";
import { getValidUserId } from "@/lib/utils";

interface ProductCardProps {
  id: string;
  name: string;
  category?: string | null;
  brand: string;
  price: number;
  originalPrice?: number | null;
  discountPercent?: number | null;
  imageUrl?: string | null;
  rating?: number | null;
  reviewsCount?: number | null;
  ram?: string | null;
  rom?: string | null;
}

interface GuestCartItem {
  id: string;
  name: string;
  brand: string;
  price: number;
  image_url: string | null;
  quantity: number;
}

const ProductCard = ({ id, name, category, brand, price, originalPrice, discountPercent, imageUrl, rating, reviewsCount, ram, rom }: ProductCardProps) => {
  const { user } = useAuth();
  const [adding, setAdding] = useState(false);
  const [wishlisting, setWishlisting] = useState(false);

  const addToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    const validUid = getValidUserId(user);
    if (!validUid) {
      try {
        setAdding(true);
        const raw = localStorage.getItem("guest_cart");
        const cart: GuestCartItem[] = raw ? JSON.parse(raw) : [];
        const idx = cart.findIndex((i) => i.id === id);
        if (idx >= 0) {
          cart[idx].quantity = (cart[idx].quantity || 0) + 1;
        } else {
          cart.push({ id, name, brand, price, image_url: imageUrl || null, quantity: 1 });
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
        .eq("product_id", id)
        .maybeSingle();
      if (selErr) throw selErr;
      if (existing?.id) {
        const newQty = (existing.quantity || 0) + 1;
        const { error: updErr } = await supabase.from("cart_items").update({ quantity: newQty }).eq("id", existing.id);
        if (updErr) throw updErr;
      } else {
        const { error: insErr } = await supabase.from("cart_items").insert({ user_id: validUid, product_id: id, quantity: 1 });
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

  const addToWishlist = async (e: React.MouseEvent) => {
    e.preventDefault();
    const validUid = getValidUserId(user);
    if (!validUid) {
      try {
        setWishlisting(true);
        const raw = localStorage.getItem("guest_wishlist");
        const list: GuestCartItem[] = raw ? JSON.parse(raw) : [];
        if (!list.find((i) => i.id === id)) {
          list.push({ id, name, brand, price, image_url: imageUrl || null, quantity: 1 });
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
        .eq("product_id", id)
        .maybeSingle();
      if (selErr) throw selErr;
      if (existing?.id) {
        toast.success("Already in wishlist");
      } else {
        const { error: insErr } = await supabase.from("wishlist_items").insert({ user_id: validUid, product_id: id });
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

  return (
    <motion.div whileHover={{ y: -3 }} transition={{ duration: 0.2 }}>
      <Link to={`/product/${id}`} className="block group h-full">
        <div className="bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm hover:shadow-md transition-all duration-300 h-full">
          <div className="relative aspect-[4/3] bg-gray-50 overflow-hidden">
            {imageUrl ? (
              <img src={imageUrl} alt={name} className="w-full h-full object-contain p-2 sm:p-3 group-hover:scale-105 transition-transform duration-300" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-400 text-xs">No Image</div>
            )}
            {discountPercent && discountPercent > 0 && (
              <span className="absolute top-2 left-2 bg-orange-500 text-white text-[11px] font-bold px-2 py-0.5 rounded">
                {discountPercent}% OFF
              </span>
            )}
            <button 
              onClick={addToWishlist} 
              disabled={wishlisting}
              className="absolute top-2 right-2 p-1.5 bg-white/90 backdrop-blur-sm rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white disabled:opacity-50"
            >
              <Heart className={`h-3.5 w-3.5 transition-colors ${wishlisting ? 'text-red-500 animate-pulse' : 'text-gray-600 hover:text-red-500'}`} />
            </button>
          </div>
          <div className="p-2.5 flex flex-col h-full">
            <p className="text-[11px] font-semibold text-blue-600 uppercase tracking-wide mb-1">{brand}</p>
            <h3 className="font-semibold text-gray-900 text-[13px] line-clamp-2 mb-1 leading-tight">{name}</h3>
            <div className="mb-2 min-h-[16px]">
              {rating !== null && rating !== undefined && rating > 0 && (
                <div className="flex items-center gap-1">
                  <span className="flex items-center gap-0.5 bg-green-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-sm">
                    {rating} <Star className="h-2.5 w-2.5 fill-current" />
                  </span>
                  <span className="text-[10px] text-gray-500">({reviewsCount || 0})</span>
                </div>
              )}
            </div>
            
            <div className="flex flex-wrap gap-1 mb-2 min-h-[1rem]">
              {ram && <span className="text-[9px] bg-gray-100 text-gray-700 font-semibold px-1.5 py-0.5 rounded-sm uppercase">{ram} RAM</span>}
              {rom && <span className="text-[9px] bg-gray-100 text-gray-700 font-semibold px-1.5 py-0.5 rounded-sm uppercase">{rom} STORAGE</span>}
            </div>

            <div className="flex items-baseline gap-1.5 mb-2">
              <span className="text-base font-bold text-gray-900">₹{price.toLocaleString()}</span>
              {originalPrice && originalPrice > price && (
                <span className="text-[11px] text-gray-500 line-through">₹{originalPrice.toLocaleString()}</span>
              )}
            </div>
            <Button onClick={addToCart} size="sm" disabled={adding} className="w-full bg-blue-600 hover:bg-blue-700 text-white gap-1.5 font-semibold mt-auto py-1.5 text-xs h-8">
              <ShoppingCart className="h-3.5 w-3.5" /> {adding ? "Adding..." : "Add to Cart"}
            </Button>
          </div>
        </div>
      </Link>
    </motion.div>
  );
};

export default ProductCard;