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

const OrderForm = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalAmount, setTotalAmount] = useState(0);
  const [formData, setFormData] = useState({
    address: "",
    state: "",
    city: "",
    pinCode: "",
    phone: "",
  });

  // Redirect to cart if no cart items
  useEffect(() => {
    if (!location.state?.cartItems && !user) {
      navigate("/cart");
    }
  }, [location.state, user, navigate]);

  // Get cart items from location state or fetch from Supabase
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
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from("cart_items")
        .select("*, products(*)")
        .eq("user_id", user.id);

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

  // Generate Order ID: first 3 chars of email + product name + unique number
  const generateOrderId = () => {
    const emailPrefix = user?.email ? user.email.substring(0, 3).toUpperCase() : "USR";
    const productNames = cartItems.map(item => item.products.name.replace(/\s+/g, '')).join('');
    const uniqueNum = Date.now().toString().slice(-6);
    return `${emailPrefix}-${productNames.slice(0, 10)}-${uniqueNum}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Please login first");
      return;
    }
    if (cartItems.length === 0) {
      toast.error("Cart is empty");
      return;
    }

    setLoading(true);
    try {
      const orderId = generateOrderId();
      
      // 1. Create order
      const { data: order, error: orderError } = await supabase
        .from("orders")
        .insert({
          user_id: user.id,
          user_email: user.email,
          order_id: orderId,
          total_amount: totalAmount,
          address: formData.address,
          state: formData.state,
          city: formData.city,
          pin_code: formData.pinCode,
          phone: formData.phone,
          status: "pending",
        })
        .select()
        .single();

      if (orderError) throw orderError;

      // 2. Create order items
      const orderItems = cartItems.map(item => ({
        order_id: order.id,
        product_id: item.products.id,
        product_name: item.products.name,
        product_price: item.products.price,
        quantity: item.quantity,
      }));

      const { error: itemsError } = await supabase
        .from("order_items")
        .insert(orderItems);

      if (itemsError) throw itemsError;

      // 3. Clear cart
      await supabase.from("cart_items").delete().eq("user_id", user.id);

      toast.success("Order placed successfully!");
      navigate("/my-orders");
    } catch (error) {
      console.error("Order error:", error);
      toast.error("Failed to place order");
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
                {/* User Email (read-only) */}
                <div>
                  <Label htmlFor="userEmail">User Email</Label>
                  <Input
                    id="userEmail"
                    type="email"
                    value={user?.email || ""}
                    disabled
                    className="bg-muted/50"
                  />
                </div>

                {/* Order ID (read-only) */}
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
