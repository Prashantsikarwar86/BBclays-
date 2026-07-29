import { useState, useEffect } from "react";
import Layout from "@/components/Layout";
import ProductCard from "@/components/ProductCard";
import BrandScroller from "@/components/BrandScroller";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ArrowRight, Star, Zap, Shield, Globe, Plus } from "lucide-react";

// Import the hero images
import hero1 from "@/assets/ChatGPT Image Jul 24, 2026, 01_43_54 PM.png";
import hero2 from "@/assets/ChatGPT Image Jul 24, 2026, 03_01_31 PM.png";
import hero3 from "@/assets/ChatGPT Image Jul 24, 2026, 12_01_15 PM.png";

const heroImages = [hero1, hero2, hero3];

const Index = () => {
  // Fetch discounted products for Hot Deals
  const { data: hotDeals, isLoading: hotDealsLoading } = useQuery({
    queryKey: ["hot-deals"],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("*")
        .not("discount_percent", "is", null)
        .order("discount_percent", { ascending: false })
        .limit(10);
      return data || [];
    },
  });

  // Fetch new arrivals
  const { data: newArrivals, isLoading: newArrivalsLoading } = useQuery({
    queryKey: ["new-arrivals"],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(10);
      return data || [];
    },
  });

  // Auto-scrolling hero
  const [currentSlide, setCurrentSlide] = useState(0);
  const [carouselHeight, setCarouselHeight] = useState<string | number>("auto");

  useEffect(() => {
    const img = new Image();
    img.src = heroImages[0];
    img.onload = () => {
      // Set height based on the first image's aspect ratio relative to width (100%)
      setCarouselHeight((img.naturalHeight / img.naturalWidth) * 100 + "vw");
    };
  }, [heroImages]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % heroImages.length);
    }, 10000); // 10 seconds
    return () => clearInterval(interval);
  }, []);

  return (
    <Layout>
      {/* Auto-Scrolling Hero Carousel */}
      <section className="relative w-full overflow-hidden">
        <div className="relative" style={{ height: carouselHeight }}>
          <AnimatePresence mode="wait">
            <motion.img
              key={currentSlide}
              src={heroImages[currentSlide]}
              alt={`Hero ${currentSlide + 1}`}
              className="w-full h-full object-cover"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5 }}
            />
          </AnimatePresence>

          {/* Dot Indicators */}
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-2">
            {heroImages.map((_, index) => (
              <button
                key={index}
                onClick={() => setCurrentSlide(index)}
                className={`w-3 h-3 rounded-full transition-all ${
                  index === currentSlide ? "bg-white w-8" : "bg-white/50"
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Brand Scroller */}
      <BrandScroller />

      {/* Features Section (Creative Element) */}
      <section className="py-16 bg-gradient-to-b from-gray-50 to-white">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <motion.h2 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="text-4xl font-display font-bold text-gray-900 mb-4"
            >
              Why Choose Us
            </motion.h2>
            <motion.p 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="text-lg text-gray-600"
            >
              Experience the future of shopping with our premium services
            </motion.p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              { icon: Zap, title: "Fast Delivery", desc: "Get your orders delivered within 24 hours" },
              { icon: Shield, title: "Secure Payment", desc: "100% safe and encrypted transactions" },
              { icon: Globe, title: "Global Brands", desc: "Shop from top international brands" },
              { icon: Star, title: "24/7 Support", desc: "Round the clock customer assistance" }
            ].map((feature, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="bg-white rounded-2xl p-8 card-shadow border border-gray-100 text-center"
              >
                <div className="w-16 h-16 mx-auto mb-6 bg-gradient-to-br from-accent/20 to-accent/5 rounded-2xl flex items-center justify-center">
                  <feature.icon className="w-8 h-8 text-accent" />
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">{feature.title}</h3>
                <p className="text-gray-600">{feature.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Best Deals on a Budget Section */}
      <section className="py-16">
        <div className="container mx-auto px-4">
          <div className="text-center mb-10">
            <motion.h2 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="text-3xl font-display font-bold text-gray-900"
            >
              Best Deals on a <span className="text-accent">Budget</span>
            </motion.h2>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { price: "₹9999", title: "BUDGET FRIENDLY", desc: "Great for students & basic use" },
              { price: "₹14999", title: "MID-RANGE VALUE", desc: "Perfect balance of price & performance" },
              { price: "₹19999", title: "PREMIUM EXPERIENCE", desc: "Top-tier devices for pros & creators" },
              { price: "₹20000+", title: "ULTIMATE CHOICE", desc: "Unmatched power for ultimate productivity" }
            ].map((deal, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="bg-white rounded-2xl card-shadow border border-gray-100 overflow-hidden"
              >
                <div className="relative p-8 bg-gradient-to-br from-cyan-400 to-blue-500 min-h-[300px] flex flex-col items-center justify-center text-center text-white">
                  <div className="absolute inset-0 overflow-hidden">
                    <div className="absolute -top-4 -left-4 w-8 h-8 bg-yellow-400 rounded-full opacity-80"></div>
                    <div className="absolute top-10 right-6 w-6 h-6 bg-yellow-400 rounded-full opacity-60"></div>
                    <div className="absolute bottom-8 left-8 w-5 h-5 bg-cyan-300 rounded-full opacity-70"></div>
                  </div>
                  <div className="relative z-10 border-4 border-white/30 rounded-xl p-6 w-full max-w-[220px]">
                    <div className="text-sm uppercase tracking-wider mb-2 font-semibold text-white/80">Under</div>
                    <div className="text-4xl font-black mb-4">{deal.price}</div>
                    <div className="text-xl font-bold mb-2">{deal.title}</div>
                    <div className="text-sm text-white/70">{deal.desc}</div>
                  </div>
                </div>
                <div className="p-4 flex justify-center">
                  <button className="w-10 h-10 rounded-full bg-gray-800 text-white flex items-center justify-center hover:bg-gray-700 transition">
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Hot Deals Section */}
      {hotDeals && hotDeals.length > 0 && (
        <section className="py-10 bg-gray-50">
          <div className="container mx-auto px-4">
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-3xl font-bold text-gray-900">Hot Deals</h2>
              <Link
                to="/category/laptops"
                className="text-blue-600 font-semibold hover:underline"
              >
                View All
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
              {hotDealsLoading ? (
                [...Array(10)].map((_, i) => (
                  <div
                    key={i}
                    className="bg-gray-100 rounded-2xl border border-gray-100 animate-pulse aspect-[4/3]"
                  />
                ))
              ) : (
                hotDeals.map((product, index) => (
                  <motion.div
                    key={product.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    whileHover={{ y: -3 }}
                  >
                    <ProductCard
                      id={product.id}
                      name={product.name}
                      brand={product.brand}
                      price={Number(product.price)}
                      originalPrice={product.original_price ? Number(product.original_price) : null}
                      discountPercent={product.discount_percent ? Number(product.discount_percent) : null}
                      imageUrl={product.image_url}
                      rating={product.rating ? Number(product.rating) : null}
                      reviewsCount={product.reviews_count}
                      ram={product.ram}
                      rom={product.rom}
                    />
                  </motion.div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      {/* New Arrivals Section */}
      {newArrivals && newArrivals.length > 0 && (
        <section className="py-10">
          <div className="container mx-auto px-4">
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-3xl font-bold text-gray-900">New Arrivals</h2>
              <Link
                to="/category/mobiles"
                className="text-blue-600 font-semibold hover:underline"
              >
                View All
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
              {newArrivalsLoading ? (
                [...Array(10)].map((_, i) => (
                  <div
                    key={i}
                    className="bg-gray-100 rounded-2xl border border-gray-100 animate-pulse aspect-[4/3]"
                  />
                ))
              ) : (
                newArrivals.map((product, index) => (
                  <motion.div
                    key={product.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    whileHover={{ y: -3 }}
                  >
                    <ProductCard
                      id={product.id}
                      name={product.name}
                      brand={product.brand}
                      price={Number(product.price)}
                      originalPrice={product.original_price ? Number(product.original_price) : null}
                      discountPercent={product.discount_percent ? Number(product.discount_percent) : null}
                      imageUrl={product.image_url}
                      rating={product.rating ? Number(product.rating) : null}
                      reviewsCount={product.reviews_count}
                      ram={product.ram}
                      rom={product.rom}
                    />
                  </motion.div>
                ))
              )}
            </div>
          </div>
        </section>
      )}
    </Layout>
  );
};

export default Index;
