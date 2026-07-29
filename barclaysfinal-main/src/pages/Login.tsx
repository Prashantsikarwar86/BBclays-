import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signIn } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import Layout from "@/components/Layout";
import { motion } from "framer-motion";
import { LogIn } from "lucide-react";

const Login = () => {
  const [email, setEmail] = useState("prashant.sikarwar@ditserv.com");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const { data, error } = await signIn(normalizedEmail, password);
      setLoading(false);
      if (error) {
        console.error("Login error details:", error);
        toast.error(error.message || "Invalid email or password");
      } else {
        toast.success("Login successful");
        if (data?.user?.email === 'prashant.sikarwar@ditserv.com') {
          navigate("/admin");
        } else {
          navigate("/");
        }
      }
    } catch (err) {
      setLoading(false);
      console.error("Unexpected login error:", err);
      toast.error("An unexpected error occurred. Please check the console.");
    }
  };

  return (
    <Layout>
      <div className="min-h-[80vh] flex items-center justify-center py-12 px-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <div className="bg-card border border-border rounded-2xl p-8 card-shadow">
            <div className="text-center mb-8">
              <div className="inline-flex p-3 bg-accent/10 rounded-full mb-4">
                <LogIn className="h-6 w-6 text-accent" />
              </div>
              <h1 className="text-2xl font-display font-bold text-foreground">Login</h1>
              <p className="text-muted-foreground mt-1">Sign in to your account</p>
            </div>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your-email@example.com" required className="mt-1.5" />
              </div>
              <div>
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required className="mt-1.5" />
              </div>
              <Button type="submit" disabled={loading} className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-semibold">
                {loading ? "Signing in..." : "Sign In"}
              </Button>
            </form>
            <p className="text-center text-sm text-muted-foreground mt-6">Customer checkout works without login.</p>
          </div>
        </motion.div>
      </div>
    </Layout>
  );
};

export default Login;
