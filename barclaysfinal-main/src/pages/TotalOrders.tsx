import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useNavigate } from "react-router-dom";
import Layout from "@/components/Layout";
import { motion } from "framer-motion";
import { ShoppingCart, CheckCircle2, XCircle, Check } from "lucide-react";
import { toast } from "sonner";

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

const TotalOrders = () => {
  const { user, isAdminUser } = useAuth();
  const navigate = useNavigate();

  // Redirect if not admin
  if (user && !isAdminUser) {
    navigate("/");
  }

  const { data: orders, isLoading } = useQuery({
    queryKey: ["total-orders"],
    queryFn: async () => {
      const { data: ordersData, error: ordersError } = await supabase
        .from("orders")
        .select("*, order_items(*)")
        .order("created_at", { ascending: false });
        
      if (ordersError) {
        console.error("Orders error:", ordersError);
        throw ordersError;
      }
      
      return ordersData as unknown as Order[];
    },
    enabled: !!user && isAdminUser,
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
              <ShoppingCart className="h-8 w-8 text-accent" />
              <h1 className="text-3xl font-display font-bold text-foreground">Total Orders</h1>
            </div>
          </div>

          {!user || !isAdminUser ? (
            <div className="text-center py-20 bg-card border border-border rounded-2xl">
              <ShoppingCart className="h-16 w-16 mx-auto mb-4 text-muted-foreground/30" />
              <h3 className="text-xl font-display font-semibold text-muted-foreground mb-2">Access Denied</h3>
              <p className="text-muted-foreground">Only admins can view this page</p>
            </div>
          ) : isLoading ? (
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
                        User: {order.user_email}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {new Date(order.created_at).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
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
              <ShoppingCart className="h-16 w-16 mx-auto mb-4 text-muted-foreground/30" />
              <h3 className="text-xl font-display font-semibold text-muted-foreground mb-2">No orders yet</h3>
              <p className="text-muted-foreground">Orders will appear here once customers place them</p>
            </div>
          )}
        </motion.div>
      </div>
    </Layout>
  );
};

export default TotalOrders;
