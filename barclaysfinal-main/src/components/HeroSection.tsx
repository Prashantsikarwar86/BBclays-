import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Laptop, Smartphone, Headphones } from "lucide-react";
import { Button } from "@/components/ui/button";
import heroBg from "@/assets/hero-bg.png";

const HeroSection = () => {
  return (
    <section className="relative overflow-hidden hero-gradient min-h-[600px] flex items-center">
      {/* Background image with overlay */}
      <div className="absolute inset-0">
        <img src={heroBg} alt="" className="w-full h-full object-cover opacity-30" />
        <div className="absolute inset-0 hero-gradient opacity-80" />
      </div>

      {/* Floating particles */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {[...Array(20)].map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-1 h-1 bg-devit-blue/40 rounded-full"
            style={{ left: `${Math.random() * 100}%`, top: `${Math.random() * 100}%` }}
            animate={{ y: [-20, 20], opacity: [0.2, 0.8, 0.2] }}
            transition={{ duration: 3 + Math.random() * 4, repeat: Infinity, delay: Math.random() * 2 }}
          />
        ))}
      </div>

      <div className="container mx-auto px-4 relative z-10">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7 }}
          >
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="inline-block px-4 py-1.5 bg-devit-blue/10 border border-devit-blue/20 rounded-full text-devit-glow text-sm font-medium mb-6"
            >
              ✨ Premium Tech Solutions
            </motion.div>
            <h1 className="text-4xl md:text-6xl font-display font-bold text-primary-foreground leading-tight mb-6">
              Technology That{" "}
              <span className="text-gradient">Empowers</span>{" "}
              Your World
            </h1>
            <p className="text-lg text-primary-foreground/60 mb-8 max-w-lg">
              Discover the latest laptops, smartphones, and accessories from the world's leading brands. Enterprise-grade solutions for every need.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link to="/category/laptops">
                <Button size="lg" className="bg-secondary text-secondary-foreground hover:bg-secondary/90 font-semibold gap-2 text-base px-8">
                  Shop Now <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/login">
                <Button size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90 font-semibold text-base px-8">
                  Admin Login
                </Button>
              </Link>
            </div>
          </motion.div>

          {/* Category cards */}
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, delay: 0.3 }}
            className="hidden md:grid grid-cols-2 gap-4"
          >
            {[
              { icon: Laptop, label: "Laptops", to: "/category/laptops", color: "from-blue-500/20 to-blue-600/10" },
              { icon: Smartphone, label: "Mobiles", to: "/category/mobiles", color: "from-orange-500/20 to-orange-600/10" },
              { icon: Headphones, label: "Accessories", to: "/category/accessories", color: "from-cyan-500/20 to-cyan-600/10" },
              { icon: ArrowRight, label: "All Products", to: "/category/laptops", color: "from-purple-500/20 to-purple-600/10" },
            ].map((item, i) => (
              <Link key={i} to={item.to}>
                <motion.div
                  whileHover={{ scale: 1.05, y: -5 }}
                  className={`bg-gradient-to-br ${item.color} backdrop-blur-sm border border-primary-foreground/10 rounded-xl p-6 text-center cursor-pointer transition-all`}
                >
                  <item.icon className="h-8 w-8 mx-auto mb-3 text-devit-glow" />
                  <p className="font-display font-semibold text-primary-foreground">{item.label}</p>
                </motion.div>
              </Link>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
