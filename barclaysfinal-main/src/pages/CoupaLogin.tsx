
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { setCoupaUser, getCoupaUser } from "@/lib/auth";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

const COUPA_USERS = {
  "rk@ditserv.com": "Admin123",
  "arvinder.singh@dwmpl.com": "Admin123",
  "pankaj.sehgal@ditserv.com": "Admin123",
  "neeraj_1804@outlook.com": "Admin123",
  "prashant.sikarwar@ditserv.com": "Admin@123",
  "admin@ditserv.com": "Admin@123",
  "testuser@ditserv.com": "Test@1234"
};

const CoupaLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (authLoading) return;
    const existingCoupaUser = getCoupaUser();
    if (existingCoupaUser || user) {
      navigate("/coupa-dashboard", { replace: true });
    }
  }, [navigate, user, authLoading]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPassword = password.trim();
    const expectedPassword = COUPA_USERS[normalizedEmail];
    
    if (!expectedPassword) {
      toast.error(`Email "${normalizedEmail}" is not registered. Use one of: arvinder.singh@dwmpl.com, rk@ditserv.com, pankaj.sehgal@ditserv.com, neeraj_1804@outlook.com, prashant.sikarwar@ditserv.com, admin@ditserv.com, testuser@ditserv.com`);
      setLoading(false);
      return;
    }
    
    if (expectedPassword !== normalizedPassword) {
      toast.error(`Invalid password. Hint: passwords are case-sensitive (check uppercase letters like A, S, @)`);
      setLoading(false);
      return;
    }
    
    setCoupaUser(normalizedEmail);
    toast.success("Logged in to Renew Circuits successfully!");
    setLoading(false);
    navigate("/coupa-dashboard", { replace: true });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50">
      <header className="bg-white shadow-md sticky top-0 z-50">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <a href="https://ditserv.com/" target="_blank" rel="noopener noreferrer">
              <img src="https://ditserv.com/wp-content/uploads/2024/12/Artboard-1-1.png" alt="Dev IT Serv" className="h-10 drop-shadow-sm" />
            </a>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-gray-600 text-sm flex items-center gap-2">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z" />
              </svg>
              Secure
            </span>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-12">
        <div className="max-w-4xl mx-auto">
          <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
            {/* Top Bar */}
            <div className="h-3 bg-gradient-to-r from-green-500 via-emerald-400 to-cyan-400"></div>

            <div className="p-8 md:p-12">
              <div className="max-w-md mx-auto">
                <h2 className="text-4xl font-bold text-gray-800 mb-8">Login</h2>

                <form onSubmit={handleSubmit} className="space-y-6">
                  <div>
                    <Label htmlFor="email" className="text-gray-700 font-semibold text-base mb-2 block">
                      <span className="text-red-500">*</span>Email
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Enter your email"
                      className="border-gray-300 border-2 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 h-11 bg-blue-50"
                      required
                    />
                  </div>

                  <div>
                    <Label htmlFor="password" className="text-gray-700 font-semibold text-base mb-2 block">
                      <span className="text-red-500">*</span>Password
                    </Label>
                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="border-gray-300 border-2 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 h-11 bg-blue-50"
                      required
                    />
                  </div>

                  <div className="pt-6">
                    <Button
                      type="submit"
                      disabled={loading}
                      className="w-full bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white font-bold text-lg py-3 rounded-md shadow-md transition-all"
                    >
                      {loading ? "Logging in..." : "Login"}
                    </Button>
                  </div>
                </form>

                <div className="mt-8 text-center space-y-2">
                  <p className="text-gray-700">
                    New to Renew Circuits? <span className="text-orange-500 font-bold cursor-pointer">CREATE AN ACCOUNT</span>
                  </p>
                  <p className="text-blue-500 cursor-pointer">Forgot your password?</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-green-800 text-white py-8 mt-12">
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            <div>
              <h3 className="font-semibold mb-4 text-green-100 border-b border-green-600 pb-2">Features</h3>
              <ul className="space-y-3 text-green-100">
                <li>Overview</li>
                <li>Sourcing</li>
                <li>Purchase Orders</li>
                <li>Shipment Tracking</li>
                <li>E-invoicing</li>
                <li>Profile</li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold mb-4 text-green-100 border-b border-green-600 pb-2">Solutions</h3>
              <ul className="space-y-3 text-green-100">
                <li>Create a Discoverable Profile</li>
                <li>E-invoicing</li>
                <li>Certify your Diverse Business</li>
                <li>Payments</li>
                <li>Boost your sales with Renew Circuits</li>
                <li>Working Capital Solutions</li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold mb-4 text-green-100 border-b border-green-600 pb-2">Resources</h3>
              <ul className="space-y-3 text-green-100">
                <li>Help</li>
                <li>Training Webinars</li>
                <li>Perks</li>
              </ul>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default CoupaLogin;
