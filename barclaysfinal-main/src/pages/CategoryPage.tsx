import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import Layout from "@/components/Layout";
import ProductCard from "@/components/ProductCard";
import { motion } from "framer-motion";
import { Laptop, Smartphone, Headphones } from "lucide-react";
import laptopsHero from "@/assets/Gemini_Generated_Image_59ly2m59ly2m59ly.png";
import mobilesHero from "@/assets/Gemini_Generated_Image_uha8akuha8akuha8.png";
import accessoriesHero from "@/assets/Gemini_Generated_Image_h05t6jh05t6jh05t.png";

const icons: Record<string, typeof Laptop> = { laptops: Laptop, mobiles: Smartphone, accessories: Headphones };

const CategoryPage = () => {
  const { slug } = useParams<{ slug: string }>();
  interface ProductLite {
    id: string;
    name: string;
    description?: string | null;
    model?: string | null;
    brand: string;
    price: number | string;
    original_price?: number | null;
    discount_percent?: number | null;
    image_url?: string | null;
    rating?: number | null;
    reviews_count?: number | null;
    ram?: string | null;
    rom?: string | null;
    specifications?: Record<string, unknown> | null;
    created_at: string;
  }

  const { data: category } = useQuery({
    queryKey: ["category", slug],
    queryFn: async () => {
      const { data: bySlug } = await supabase.from("categories").select("*").eq("slug", slug!).single();
      if (bySlug) {
        if (bySlug.name === "Desktops") bySlug.name = "Accessories";
        return bySlug;
      }
      if (slug === "accessories") {
        const { data: byOldSlug } = await supabase.from("categories").select("*").eq("slug", "desktops").single();
        if (byOldSlug) {
          byOldSlug.name = "Accessories";
          return byOldSlug;
        }
      }
      const targetName = slug === "accessories" ? "Accessories" : slug;
      const { data: byName } = await supabase.from("categories").select("*").ilike("name", targetName!).limit(1).maybeSingle();
      if (byName) {
        if (byName.name === "Desktops") byName.name = "Accessories";
        return byName;
      }
      return null;
    },
    enabled: !!slug,
  });

  const { data: products, isLoading } = useQuery({
    queryKey: ["products", category?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("category_id", category!.id)
        .order("created_at", { ascending: false });
      return data || [];
    },
    enabled: !!category?.id,
  });

  const Icon = icons[slug || ""] || Laptop;

  const heroImage =
    (slug === "laptops" && (laptopsHero as string)) ||
    (slug === "mobiles" && (mobilesHero as string)) ||
    (slug === "accessories" && (accessoriesHero as string)) ||
    "";
  const heroFallback =
    (slug === "laptops" && "linear-gradient(90deg,#0f62fe,#4fa3ff)") ||
    (slug === "mobiles" && "linear-gradient(90deg,#8b5cf6,#6366f1)") ||
    (slug === "accessories" && "linear-gradient(90deg,#10b981,#22d3ee)") ||
    "linear-gradient(90deg,#0f172a,#1e293b)";

  return (
    <Layout>
      <div className="container mx-auto px-4 py-10">
        <nav className="text-sm text-muted-foreground mb-6">
          <Link to="/" className="hover:text-foreground">Home</Link>
          <span className="mx-2">›</span>
          <span>Electronics</span>
          <span className="mx-2">›</span>
          <span className="text-foreground font-medium">{category?.name || slug}</span>
        </nav>

        {/* Hero Section */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl p-6 md:p-12 mb-8 overflow-hidden relative min-h-[250px] flex items-center"
          style={{
            backgroundImage: heroImage ? `url(${heroImage})` : heroFallback,
            backgroundSize: heroImage ? "cover" : "auto",
            backgroundPosition: "center",
            backgroundRepeat: "no-repeat",
          }}
        >
          <div className="relative z-10 bg-black/40 backdrop-blur-sm p-8 rounded-2xl max-w-2xl">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1 }}
            >
              <h1 className="text-4xl md:text-5xl font-display font-bold text-white mb-3">
                {category?.name || slug}
              </h1>
              <p className="text-white/90 text-lg">
                {slug === "laptops" && "Premium laptops for work & gaming - Performance meets style"}
                {slug === "mobiles" && "Powerful smartphones across every budget - Capture life in style"}
                {slug === "accessories" && "Curated accessories for your setup - Level up your tech game"}
              </p>
            </motion.div>
          </div>
        </motion.div>

        {/* Main Content */}
        <main>
          <h2 className="text-2xl font-display font-bold text-foreground mb-6">
            {category?.name || slug} <span className="text-muted-foreground font-normal">({(products || []).length} Products)</span>
          </h2>

          {/* Products Grid */}
          {isLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="bg-gray-100 rounded-2xl border border-gray-100 animate-pulse aspect-[4/3]" />
              ))}
            </div>
          ) : products && products.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
              {products.map((p: any, i) => {
                const specs = (p.specifications as Record<string, unknown>) || {};
                const ramVal = typeof specs["ram"] === "string" ? (specs["ram"] as string) : null;
                const romVal = typeof specs["rom"] === "string" ? (specs["rom"] as string) : null;
                return (
                  <motion.div key={p.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} whileHover={{ y: -5 }}>
                    <ProductCard
                      id={p.id}
                      name={p.name}
                      brand={p.brand}
                      price={Number(p.price)}
                      originalPrice={p.original_price ? Number(p.original_price) : null}
                      discountPercent={p.discount_percent ? Number(p.discount_percent) : null}
                      imageUrl={p.image_url}
                      rating={p.rating ? Number(p.rating) : null}
                      reviewsCount={p.reviews_count}
                      ram={p.ram || ramVal}
                      rom={p.rom || romVal}
                    />
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-20 bg-card border border-border rounded-2xl">
              <Icon className="h-16 w-16 mx-auto mb-4 text-muted-foreground/30" />
              <h3 className="text-xl font-display font-semibold text-muted-foreground mb-2">No products found</h3>
            </motion.div>
          )}
        </main>
      </div>
    </Layout>
  );
};

export default CategoryPage;
