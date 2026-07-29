import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import { motion } from "framer-motion";
import { Package, ShoppingBag, Heart, User } from "lucide-react";
import { Link } from "react-router-dom";

const CustomerDashboard = () => {
  const { user } = useAuth();

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").eq("user_id", user!.id).single();
      return data;
    },
    enabled: !!user,
  });

  const { data: orders } = useQuery({
    queryKey: ["my-orders", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("orders").select("*, order_items(*, products(name, image_url))").eq("user_id", user!.id).order("created_at", { ascending: false });
      return data || [];
    },
    enabled: !!user,
  });

  if (!user) return <Layout><div className="container mx-auto px-4 py-20 text-center"><p>Please <Link to="/login" className="text-accent font-semibold">sign in</Link>.</p></div></Layout>;

  return (
    <Layout>
      <div className="container mx-auto px-4 py-10">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center gap-4 mb-8">
            <div className="p-3 bg-accent/10 rounded-full"><User className="h-8 w-8 text-accent" /></div>
            <div>
              <h1 className="text-2xl font-display font-bold text-foreground">Welcome, {profile?.full_name || "Customer"}</h1>
              <p className="text-muted-foreground">{profile?.email}</p>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mb-10">
            {[
              { icon: ShoppingBag, label: "Total Orders", value: orders?.length || 0, to: "#orders" },
              { icon: Package, label: "Cart", value: "View", to: "/cart" },
              { icon: Heart, label: "Wishlist", value: "View", to: "/wishlist" },
            ].map((s, i) => (
              <Link key={i} to={s.to}>
                <div className="bg-card border border-border rounded-xl p-6 card-shadow hover:card-shadow-hover transition-all">
                  <s.icon className="h-6 w-6 text-accent mb-3" />
                  <p className="text-sm text-muted-foreground">{s.label}</p>
                  <p className="text-2xl font-display font-bold text-foreground">{s.value}</p>
                </div>
              </Link>
            ))}
          </div>

          <h2 id="orders" className="text-xl font-display font-bold text-foreground mb-4">Order History</h2>
          {orders && orders.length > 0 ? (
            <div className="space-y-4">
              {orders.map((order) => (
                <div key={order.id} className="bg-card border border-border rounded-xl p-6 card-shadow">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <p className="font-display font-semibold text-foreground">Order #{order.id.slice(0, 8)}</p>
                      <p className="text-sm text-muted-foreground">{new Date(order.created_at).toLocaleDateString()}</p>
                    </div>
                    <div className="text-right">
                      <span className="inline-block px-3 py-1 bg-accent/10 text-accent text-xs font-semibold rounded-full capitalize">{order.status}</span>
                      <p className="font-bold text-foreground mt-1">₹{Number(order.total_amount).toLocaleString()}</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {(order.order_items as any[])?.map((item: any) => (
                      <div key={item.id} className="flex items-center gap-3 text-sm">
                        <div className="w-10 h-10 bg-muted rounded overflow-hidden flex-shrink-0">
                          {item.products?.image_url ? <img src={item.products.image_url} alt="" className="w-full h-full object-cover" /> : null}
                        </div>
                        <span className="text-foreground flex-1">{item.product_name}</span>
                        <span className="text-muted-foreground">x{item.quantity}</span>
                        <span className="font-semibold">₹{Number(item.product_price).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 bg-card border border-border rounded-xl">
              <Package className="h-12 w-12 mx-auto mb-3 text-muted-foreground/30" />
              <p className="text-muted-foreground">No orders yet. Start shopping!</p>
            </div>
          )}
        </motion.div>
      </div>
    </Layout>
  );
};

export default CustomerDashboard;
