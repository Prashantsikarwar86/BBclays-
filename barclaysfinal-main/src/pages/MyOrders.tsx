import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import { motion } from "framer-motion";
import { ShoppingBag, CheckCircle2, Check, XCircle } from "lucide-react";
import { toast } from "sonner";
import { getValidUserId } from "@/lib/utils";

interface OrderItem {
  id: string;
  product_name: string;
  product_price: number;
  quantity: number;
}

interface Order {
  id: string;
  order_id: string;
  user_email: string;
  total_amount: number;
  address: string;
  state: string;
  city: string;
  pin_code: string;
  phone: string;
  status: string;
  created_at: string;
  order_items: OrderItem[];
}

const MyOrders = () => {
  const { user } = useAuth();
  const validUid = getValidUserId(user);

  const { data: orders, isLoading } = useQuery({
    queryKey: ["my-orders", user?.email, validUid],
    queryFn: async () => {
      if (!user) return [];
      
      let query = supabase
        .from("orders")
        .select("*, order_items(*)");
        
      if (validUid && user.email) {
        query = query.or(`user_id.eq.${validUid},user_email.eq.${user.email}`);
      } else if (user.email) {
        query = query.eq("user_email", user.email);
      } else if (validUid) {
        query = query.eq("user_id", validUid);
      }
      
      const { data: ordersData, error: ordersError } = await query.order("created_at", { ascending: false });
        
      if (ordersError) {
        console.error("Orders error:", ordersError);
        throw ordersError;
      }
      
      return ordersData as unknown as Order[];
    },
    enabled: !!user,
  });

  return (
    <Layout>
      <div className="container mx-auto px-4 py-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
              <ShoppingBag className="h-8 w-8 text-accent" />
              <h1 className="text-3xl font-display font-bold text-foreground">My Orders</h1>
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="bg-card border border-border rounded-2xl p-6 animate-pulse">
                  <div className="h-6 bg-muted rounded w-1/3 mb-4"></div>
                  <div className="h-4 bg-muted rounded w-1/2 mb-2"></div>
                  <div className="h-4 bg-muted rounded w-2/3"></div>
                </div>
              ))}
            </div>
          ) : orders && orders.length > 0 ? (
            <div className="space-y-6">
              {orders.map((order) => (
                <motion.div
                  key={order.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="bg-card border border-border rounded-2xl p-6 card-shadow"
                >
                  <div className="flex items-start justify-between mb-4 flex-wrap gap-4">
                    <div>
                      <h3 className="text-lg font-display font-semibold text-foreground">
                        Order: {order.order_id}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {new Date(order.created_at).toLocaleString()}
                      </p>
                    </div>
                    <div className={`flex items-center gap-2 px-3 py-1 rounded-full ${
                      order.status === 'approved' ? 'bg-green-100 text-green-700' :
                      order.status === 'rejected' ? 'bg-red-100 text-red-700' :
                      'bg-accent/10 text-accent'
                    }`}>
                      {order.status === 'approved' ? (
                        <Check className="h-4 w-4" />
                      ) : order.status === 'rejected' ? (
                        <XCircle className="h-4 w-4" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      <span className="text-sm font-medium">{order.status}</span>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-3 gap-4 mb-4 text-sm">
                    <div>
                      <span className="font-medium text-foreground">Total: </span>
                      <span className="text-accent font-bold">₹{order.total_amount.toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="font-medium text-foreground">Phone: </span>
                      <span className="text-muted-foreground">{order.phone}</span>
                    </div>
                    <div>
                      <span className="font-medium text-foreground">Address: </span>
                      <span className="text-muted-foreground">{order.address}</span>
                    </div>
                    <div>
                      <span className="font-medium text-foreground">City: </span>
                      <span className="text-muted-foreground">{order.city}, {order.state}</span>
                    </div>
                    <div>
                      <span className="font-medium text-foreground">Pin Code: </span>
                      <span className="text-muted-foreground">{order.pin_code}</span>
                    </div>
                  </div>

                  <div className="border-t border-border pt-4">
                    <h4 className="font-medium text-foreground mb-3">Items:</h4>
                    <div className="space-y-2">
                      {order.order_items.map((item, index) => (
                        <div key={index} className="flex justify-between items-center text-sm">
                          <span className="text-muted-foreground">{item.product_name} × {item.quantity}</span>
                          <div className="flex gap-4 items-center">
                            <span className="text-muted-foreground">₹{item.product_price.toLocaleString()}</span>
                            <span className="font-medium text-foreground">₹{(item.product_price * item.quantity).toLocaleString()}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          ) : (
            <div className="text-center py-20 bg-card border border-border rounded-2xl">
              <ShoppingBag className="h-16 w-16 mx-auto mb-4 text-muted-foreground/30" />
              <h3 className="text-xl font-display font-semibold text-muted-foreground mb-2">No orders yet</h3>
              <p className="text-muted-foreground mb-6">Start shopping to place your first order!</p>
            </div>
          )}
        </motion.div>
      </div>
    </Layout>
  );
};

export default MyOrders;
