import { useSearchParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import Layout from "@/components/Layout";
import ProductCard from "@/components/ProductCard";
import { motion } from "framer-motion";

const SearchResults = () => {
  const [params] = useSearchParams();
  const q = params.get("q") || "";

  const { data: products, isLoading } = useQuery({
    queryKey: ["search", q],
    enabled: q.trim().length > 0,
    queryFn: async () => {
      const term = q.trim();
      // Query matches across name, brand, description, model
      const { data } = await supabase
        .from("products")
        .select("*")
        .or(`name.ilike.%${term}%,brand.ilike.%${term}%,description.ilike.%${term}%,model.ilike.%${term}%`)
        .order("created_at", { ascending: false });
      return data || [];
    },
  });

  return (
    <Layout>
      <div className="container mx-auto px-4 py-10">
        <div className="mb-6">
          <nav className="text-sm text-muted-foreground">
            <Link to="/" className="hover:text-foreground">Home</Link>
            <span className="mx-2">›</span>
            <span className="text-foreground font-medium">Search</span>
          </nav>
          <h1 className="text-2xl md:text-3xl font-display font-bold text-foreground mt-2">
            Search results for “{q}”
          </h1>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="bg-card rounded-xl border border-border animate-pulse aspect-[3/4]" />
            ))}
          </div>
        ) : products && products.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {products.map((p: any, i: number) => (
              <motion.div key={p.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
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
                  ram={p.ram || (p.specifications as any)?.ram}
                  rom={p.rom || (p.specifications as any)?.rom}
                />
              </motion.div>
            ))}
          </div>
        ) : (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-20">
            <p className="text-lg text-muted-foreground">No products found. Try a different search.</p>
          </motion.div>
        )}
      </div>
    </Layout>
  );
};

export default SearchResults;
