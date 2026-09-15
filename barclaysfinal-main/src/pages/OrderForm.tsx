import { useState, useEffect } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import Layout from "@/components/Layout";
import { motion } from "framer-motion";
import { ShoppingBag, MapPin, CheckCircle2 } from "lucide-react";
import { getValidUserId } from "@/lib/utils";

interface CartItem {
  id: string;
  quantity: number;
  products: {
    id: string;
    name: string;
    price: number;
    image_url?: string | null;
  };
}

const genUUID = (): string => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return (crypto as any).randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const OrderForm = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isGuestCheckout = !!(location.state as any)?.guest;
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalAmount, setTotalAmount] = useState(0);
  const [formData, setFormData] = useState({
    email: "",
    address: "",
    state: "",
    city: "",
    pinCode: "",
    phone: "",
  });

  useEffect(() => {
    if (!location.state?.cartItems && !user) {
      navigate("/cart");
    }
  }, [location.state, user, navigate]);

  useEffect(() => {
    if (location.state?.cartItems) {
      setCartItems(location.state.cartItems);
      const total = location.state.cartItems.reduce(
        (sum: number, item: CartItem) => sum + (item.products?.price || 0) * item.quantity,
        0
      );
      setTotalAmount(total);
    } else if (user) {
      fetchCartItems();
    }
  }, [location.state, user]);

  const fetchCartItems = async () => {
    const validUid = getValidUserId(user);
    if (!validUid) return;
    try {
      const { data, error } = await supabase
        .from("cart_items")
        .select("*, products(*)")
        .eq("user_id", validUid);

      if (error) {
        toast.error("Failed to load cart items");
        navigate("/cart");
        return;
      }

      if (!data || data.length === 0) {
        toast.error("Cart is empty");
        navigate("/cart");
        return;
      }

      setCartItems(data);
      const total = data.reduce(
        (sum, item) => sum + ((item.products as any)?.price || 0) * item.quantity,
        0
      );
      setTotalAmount(total);
    } catch (error) {
      console.error("Error fetching cart items:", error);
      navigate("/cart");
    }
  };

  const generateOrderId = () => {
    const emailSource = formData.email || user?.email || "guest";
    const emailPrefix = emailSource.substring(0, 3).toUpperCase();
    const productNames = cartItems.map(item => (item.products?.name || "item").replace(/\s+/g, '')).join('');
    const uniqueNum = Date.now().toString().slice(-6);
    return `${emailPrefix}-${productNames.slice(0, 10)}-${uniqueNum}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) {
      toast.error("Cart is empty");
      return;
    }
    const effectiveEmail = (formData.email || user?.email || "").trim().toLowerCase();
    if (!effectiveEmail) {
      toast.error("Email is required");
      return;
    }
    if (!user && !/^\S+@\S+\.\S+$/.test(effectiveEmail)) {
      toast.error("Please enter a valid email");
      return;
    }

    setLoading(true);

    try {
      // Validate inventory before placing order
      const productIds = cartItems.map(item => item.products.id);
      const { data: stockData, error: stockError } = await supabase
        .from("products")
        .select("id, name, stock")
        .in("id", productIds);

      if (stockError) {
        throw new Error("Failed to verify inventory");
      }

      for (const item of cartItems) {
        const productStock = stockData?.find(p => p.id === item.products.id)?.stock || 0;
        if (productStock <= 0 || item.quantity > productStock) {
          throw new Error(`Not enough stock for ${item.products.name}. Available: ${productStock}`);
        }
      }

      const effectiveUserId = user?.id || genUUID();
      const orderId = generateOrderId();

      const orderPayload: any = {
        order_id: orderId,
        user_email: effectiveEmail,
        total_amount: totalAmount,
        address: formData.address,
        state: formData.state,
        city: formData.city,
        pin_code: formData.pinCode,
        phone: formData.phone,
        status: "pending",
      };
      try { orderPayload.user_id = effectiveUserId; } catch {}

      const { data: order, error: orderError } = await supabase
        .from("orders")
        .insert(orderPayload)
        .select()
        .maybeSingle()
        .then(({ data, error }: any) => ({ data: data || ({} as any), error }));

      if (orderError) {
        // Retry without user_id FK column (if Supabase RLS / FK rejects it)
        const fallbackPayload = { ...orderPayload };
        delete fallbackPayload.user_id;
        const retry = await supabase
          .from("orders")
          .insert(fallbackPayload)
          .select()
          .maybeSingle();
        if (retry.error) throw retry.error;
        if (!retry.data) throw new Error("Order insert returned empty");
        (orderPayload as any).id = (retry.data as any).id;
      } else {
        (orderPayload as any).id = order?.id || (orderPayload as any).id || genUUID();
      }

      const orderItems = cartItems.map(item => ({
        order_id: (orderPayload as any).id,
        product_id: item.products.id,
        product_name: item.products.name,
        product_price: Number(item.products.price) || 0,
        quantity: item.quantity,
      }));

      const { error: itemsError } = await supabase.from("order_items").insert(orderItems);
      if (itemsError) {
        // Rollback the order if item insertion fails (e.g. out of stock trigger)
        await supabase.from("orders").delete().eq("id", (orderPayload as any).id);
        if (itemsError.message && itemsError.message.includes('Not enough stock')) {
          throw new Error(itemsError.message);
        }
        throw itemsError;
      }

      // Clear cart (both paths: Supabase user cart and localStorage guest cart)
      const validUidForClear = getValidUserId(user);
      if (validUidForClear) {
        try { await supabase.from("cart_items").delete().eq("user_id", validUidForClear); } catch {}
      }
      
      // Clear purchased items from Wishlist
      if (validUidForClear) {
        try {
          await supabase.from("wishlist_items").delete()
            .eq("user_id", validUidForClear)
            .in("product_id", productIds);
        } catch (e) { console.error(e); }
      }

      // Update Local Storage for Cart and Wishlist (Guest mode)
      try {
        if (isGuestCheckout || !user) {
          localStorage.removeItem("guest_cart");
        }
        window.dispatchEvent(new Event("cart_updated"));
        
        const rawWishlist = localStorage.getItem("guest_wishlist");
        if (rawWishlist) {
          const currentWishlist = JSON.parse(rawWishlist);
          const newWishlist = currentWishlist.filter((w: any) => !productIds.includes(w.id || w.product_id));
          localStorage.setItem("guest_wishlist", JSON.stringify(newWishlist));
          window.dispatchEvent(new Event("wishlist_updated"));
        }
      } catch (e) { console.error(e); }

      toast.success("Order placed successfully!");
      navigate("/my-orders", { replace: true });
    } catch (error: any) {
      console.error("Order error:", error);
      toast.error(error?.message || "Failed to place order");
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  // If no cart items, show loading/redirecting state
  if (cartItems.length === 0) {
    return (
      <Layout>
        <div className="container mx-auto px-4 py-20 text-center">
          <ShoppingBag className="h-16 w-16 mx-auto mb-4 text-muted-foreground/30" />
          <h3 className="text-xl font-display font-semibold text-muted-foreground mb-2">
            Your cart is empty
          </h3>
          <p className="text-muted-foreground mb-6">Add items to your cart before placing an order</p>
          <Link to="/">
            <Button className="bg-accent text-accent-foreground">Continue Shopping</Button>
          </Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="container mx-auto px-4 py-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-4xl mx-auto"
        >
          <div className="flex items-center gap-3 mb-8">
            <ShoppingBag className="h-8 w-8 text-accent" />
            <h1 className="text-3xl font-display font-bold text-foreground">Place Your Order</h1>
          </div>

          <div className="grid lg:grid-cols-2 gap-8">
            {/* Order Form */}
            <div className="bg-card border border-border rounded-2xl p-8 card-shadow">
              <h2 className="text-xl font-display font-semibold mb-6">Delivery Details</h2>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="email">
                    Email{user && user.email ? <span className="text-muted-foreground font-normal ml-1">(pre-filled)</span> : <span className="text-red-500 ml-1">*</span>}
                  </Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    value={formData.email || user?.email || ""}
                    onChange={handleInputChange}
                    placeholder={user?.email ? user.email : "you@example.com"}
                    required={!user?.email}
                    disabled={!!(user?.email)}
                    className={user?.email ? "bg-muted/50" : ""}
                  />
                </div>

                <div>
                  <Label htmlFor="orderId">Order ID</Label>
                  <Input
                    id="orderId"
                    value={generateOrderId()}
                    disabled
                    className="bg-muted/50 font-mono text-sm"
                  />
                </div>

                {/* Address */}
                <div>
                  <Label htmlFor="address" className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    Delivery Address
                  </Label>
                  <Input
                    id="address"
                    name="address"
                    value={formData.address}
                    onChange={handleInputChange}
                    placeholder="Enter your full address"
                    required
                  />
                </div>

                {/* State */}
                <div>
                  <Label htmlFor="state">State</Label>
                  <Input
                    id="state"
                    name="state"
                    value={formData.state}
                    onChange={handleInputChange}
                    placeholder="Enter your state"
                    required
                  />
                </div>

                {/* City */}
                <div>
                  <Label htmlFor="city">City</Label>
                  <Input
                    id="city"
                    name="city"
                    value={formData.city}
                    onChange={handleInputChange}
                    placeholder="Enter your city"
                    required
                  />
                </div>

                {/* Pin Code */}
                <div>
                  <Label htmlFor="pinCode">Pin Code</Label>
                  <Input
                    id="pinCode"
                    name="pinCode"
                    value={formData.pinCode}
                    onChange={handleInputChange}
                    placeholder="Enter pin code"
                    required
                  />
                </div>

                {/* Phone Number */}
                <div>
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    name="phone"
                    value={formData.phone}
                    onChange={handleInputChange}
                    placeholder="Enter your phone number"
                    required
                    type="tel"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-semibold mt-4"
                  size="lg"
                >
                  {loading ? "Placing Order..." : "Place Order"}
                </Button>
              </form>
            </div>

            {/* Order Summary */}
            <div className="bg-card border border-border rounded-2xl p-8 card-shadow h-fit sticky top-24">
              <h2 className="text-xl font-display font-semibold mb-6">Order Summary</h2>
              
              <div className="space-y-4 mb-6">
                {cartItems.map((item) => (
                  <div key={item.id} className="flex gap-4 pb-4 border-b border-border last:border-0">
                    <div className="w-16 h-16 bg-muted rounded-lg overflow-hidden flex-shrink-0">
                      {item.products?.image_url ? (
                        <img
                          src={item.products.image_url}
                          alt={item.products.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">
                          No img
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-medium text-foreground truncate">{item.products?.name}</h4>
                      <p className="text-sm text-muted-foreground">Qty: {item.quantity}</p>
                    </div>
                    <p className="font-semibold text-foreground">
                      ₹{((item.products?.price || 0) * item.quantity).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>

              <div className="border-t border-border pt-4">
                <div className="flex justify-between items-center text-lg font-bold">
                  <span>Total Amount</span>
                  <span className="text-accent">₹{totalAmount.toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </Layout>
  );
};

export default OrderForm;
