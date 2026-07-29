import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Trash2, Minus, Plus, ShoppingBag } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { buildPunchOutOrderMessage } from "@/lib/cxml";
import { sendPunchOutToCoupa } from "@/lib/coupa";
import { getValidUserId } from "@/lib/utils";

const Cart = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  interface GuestCartItem { id: string; name: string; brand: string; price: number; image_url: string | null; quantity: number; }
  const [guestItems, setGuestItems] = useState<GuestCartItem[]>([]);
  const validUid = getValidUserId(user);

  const { data: cartItems, isLoading } = useQuery({
    queryKey: ["cart", validUid],
    queryFn: async () => {
      const { data } = await supabase
        .from("cart_items")
        .select("*, products(*)")
        .eq("user_id", validUid!);
      return data || [];
    },
    enabled: !!validUid,
  });

  useEffect(() => {
    if (!validUid) {
      try {
        const raw = localStorage.getItem("guest_cart");
        const items: GuestCartItem[] = raw ? JSON.parse(raw) : [];
        setGuestItems(items);
      } catch {
        setGuestItems([]);
      }
    }
  }, [validUid]);

  const updateQty = useMutation({
    mutationFn: async ({ id, qty }: { id: string; qty: number }) => {
      if (qty <= 0) {
        await supabase.from("cart_items").delete().eq("id", id);
      } else {
        await supabase.from("cart_items").update({ quantity: qty }).eq("id", id);
      }
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["cart"] }); window.dispatchEvent(new Event("cart_updated")); },
  });

  const removeItem = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from("cart_items").delete().eq("id", id);
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["cart"] }); toast.success("Removed from cart"); window.dispatchEvent(new Event("cart_updated")); },
  });

  const updateGuestQty = ({ id, qty }: { id: string; qty: number }) => {
    const next = guestItems.map((i) => i.id === id ? { ...i, quantity: qty } : i).filter((i) => i.quantity > 0);
    setGuestItems(next);
    localStorage.setItem("guest_cart", JSON.stringify(next));
    window.dispatchEvent(new Event("cart_updated"));
  };

  const removeGuestItem = (id: string) => {
    const next = guestItems.filter((i) => i.id !== id);
    setGuestItems(next);
    localStorage.setItem("guest_cart", JSON.stringify(next));
    toast.success("Removed from cart");
    window.dispatchEvent(new Event("cart_updated"));
  };

  const checkout = () => {
    if (!cartItems || cartItems.length === 0) return;
    navigate("/order-form", { state: { cartItems } });
  };

  const checkoutGuest = async () => {
    if (!guestItems || guestItems.length === 0) return;
    try {
      const cxml = buildPunchOutOrderMessage({
        currency: "INR",
        items: guestItems.map((i) => ({
          id: i.id,
          name: i.name,
          quantity: i.quantity,
          unitPrice: Number(i.price || 0),
          imageUrl: i.image_url || null,
        })),
      });
      const ok = await sendPunchOutToCoupa(cxml);
      if (!ok) throw new Error("Coupa submission failed");
      localStorage.removeItem("guest_cart");
      setGuestItems([]);
      toast.success("Order sent to Coupa for approval");
      window.dispatchEvent(new Event("cart_updated"));
      navigate("/");
    } catch (e: any) {
      toast.error(e?.message || "Checkout failed");
    }
  };

  const total = cartItems?.reduce((s, i) => s + Number((i.products as any)?.price || 0) * i.quantity, 0) || 0;
  const guestTotal = guestItems?.reduce((s, i) => s + Number(i?.price || 0) * i.quantity, 0) || 0;

  return (
    <Layout>
      <div className="container mx-auto px-4 py-10">
        <h1 className="text-3xl font-display font-bold text-foreground mb-8">Shopping Cart</h1>
        {validUid ? (
          isLoading ? (
            <div className="space-y-4">{[...Array(3)].map((_, i) => <div key={i} className="h-24 bg-muted rounded-xl animate-pulse" />)}</div>
          ) : cartItems && cartItems.length > 0 ? (
            <div className="grid lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 space-y-4">
                {cartItems.map((item) => {
                  const p = item.products as any;
                  return (
                    <motion.div key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-4 bg-card border border-border rounded-xl p-4 card-shadow">
                      <div className="w-24 h-24 bg-muted rounded-lg overflow-hidden flex-shrink-0">
                        {p?.image_url ? <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">No img</div>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-display font-semibold text-foreground truncate">{p?.name}</h3>
                        <p className="text-sm text-muted-foreground">{p?.brand}</p>
                        <p className="font-bold text-foreground mt-1">₹{Number(p?.price || 0).toLocaleString()}</p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <button onClick={() => removeItem.mutate(item.id)} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                        <div className="flex items-center border border-border rounded">
                          <button onClick={() => updateQty.mutate({ id: item.id, qty: item.quantity - 1 })} className="p-1 hover:bg-muted"><Minus className="h-3 w-3" /></button>
                          <span className="px-3 text-sm font-semibold">{item.quantity}</span>
                          <button onClick={() => updateQty.mutate({ id: item.id, qty: item.quantity + 1 })} className="p-1 hover:bg-muted"><Plus className="h-3 w-3" /></button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            <div className="bg-card border border-border rounded-xl p-6 card-shadow h-fit sticky top-24">
                <h3 className="font-display font-bold text-foreground mb-4">Order Summary</h3>
                <div className="space-y-2 text-sm border-b border-border pb-4 mb-4">
                  <div className="flex justify-between"><span className="text-muted-foreground">Items ({cartItems.length})</span><span>₹{total.toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Delivery</span><span className="text-green-600 font-medium">Free</span></div>
                </div>
                <div className="flex justify-between font-bold text-lg mb-6"><span>Total</span><span>₹{total.toLocaleString()}</span></div>
                <Button onClick={checkout} className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90 font-semibold gap-2" size="lg">
                  <ShoppingBag className="h-5 w-5" /> Place Order
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-center py-20">
              <ShoppingBag className="h-16 w-16 mx-auto mb-4 text-muted-foreground/30" />
              <h3 className="text-xl font-display font-semibold text-muted-foreground mb-2">Your cart is empty</h3>
              <Link to="/"><Button className="mt-4 bg-accent text-accent-foreground">Continue Shopping</Button></Link>
            </div>
          )
        ) : (
          guestItems && guestItems.length > 0 ? (
            <div className="grid lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 space-y-4">
                {guestItems.map((p) => (
                  <motion.div key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-4 bg-card border border-border rounded-xl p-4 card-shadow">
                    <div className="w-24 h-24 bg-muted rounded-lg overflow-hidden flex-shrink-0">
                      {p?.image_url ? <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">No img</div>}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-display font-semibold text-foreground truncate">{p?.name}</h3>
                      <p className="text-sm text-muted-foreground">{p?.brand}</p>
                      <p className="font-bold text-foreground mt-1">₹{Number(p?.price || 0).toLocaleString()}</p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <button onClick={() => removeGuestItem(p.id)} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                      <div className="flex items-center border border-border rounded">
                        <button onClick={() => updateGuestQty({ id: p.id, qty: p.quantity - 1 })} className="p-1 hover:bg-muted"><Minus className="h-3 w-3" /></button>
                        <span className="px-3 text-sm font-semibold">{p.quantity}</span>
                        <button onClick={() => updateGuestQty({ id: p.id, qty: p.quantity + 1 })} className="p-1 hover:bg-muted"><Plus className="h-3 w-3" /></button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
              <div className="bg-card border border-border rounded-xl p-6 card-shadow h-fit sticky top-24">
                <h3 className="font-display font-bold text-foreground mb-4">Order Summary</h3>
                <div className="space-y-2 text-sm border-b border-border pb-4 mb-4">
                  <div className="flex justify-between"><span className="text-muted-foreground">Items ({guestItems.length})</span><span>₹{guestTotal.toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Delivery</span><span className="text-green-600 font-medium">Free</span></div>
                </div>
                <div className="flex justify-between font-bold text-lg mb-6"><span>Total</span><span>₹{guestTotal.toLocaleString()}</span></div>
                <Button onClick={checkoutGuest} className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90 font-semibold gap-2" size="lg">
                  <ShoppingBag className="h-5 w-5" /> Place Order
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-center py-20">
              <ShoppingBag className="h-16 w-16 mx-auto mb-4 text-muted-foreground/30" />
              <h3 className="text-xl font-display font-semibold text-muted-foreground mb-2">Your cart is empty</h3>
              <Link to="/"><Button className="mt-4 bg-accent text-accent-foreground">Continue Shopping</Button></Link>
            </div>
          )
        )}
      </div>
    </Layout>
  );
};

export default Cart;
