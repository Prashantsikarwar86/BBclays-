import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { getCoupaUser, getSAMLUser } from "@/lib/auth";
import Index from "./pages/Index";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import CoupaLogin from "./pages/CoupaLogin";
import CoupaDashboard from "./pages/CoupaDashboard";
import SamlACS from "./pages/SamlACS";
import ShopCatalog from "./pages/ShopCatalog";
import CategoryPage from "./pages/CategoryPage";
import ProductDetail from "./pages/ProductDetail";
import Cart from "./pages/Cart";
import Wishlist from "./pages/Wishlist";
import CustomerDashboard from "./pages/CustomerDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import SearchResults from "./pages/SearchResults";
import NotFound from "./pages/NotFound";
import OrderForm from "./pages/OrderForm";
import MyOrders from "./pages/MyOrders";
import TotalOrders from "./pages/TotalOrders";

const queryClient = new QueryClient(); ``

const HomeRoute = () => {
  const { user, loading, isPunchOutSession } = useAuth();

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4 bg-gradient-to-br from-blue-50 to-indigo-50">
        <div className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-slate-700 font-semibold text-lg">Initializing secure session...</p>
      </div>
    );
  }

  const saml = getSAMLUser();
  const coupa = getCoupaUser();
  const hasPunchOut = !!localStorage.getItem("punchout_session_id");

  if (isPunchOutSession || saml || hasPunchOut) {
    return <Navigate to="/shop-catalog" replace />;
  }
  if (coupa || user) {
    return <Navigate to={coupa?.isAdmin || user?.role === "admin" ? "/shop-catalog" : "/shop-catalog"} replace />;
  }

  return <Navigate to="/coupa-login" replace />;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomeRoute />} />
            <Route path="/main" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/coupa-login" element={<CoupaLogin />} />
            <Route path="/coupa-dashboard" element={<CoupaDashboard />} />
            {/* Production SAML 2.0 HTTP-POST binding endpoint (IdP → SP) */}
            <Route path="/auth/saml/acs" element={<SamlACS />} />
            {/* Dev/test shortcut for SAML flow */}
            <Route path="/saml/acs" element={<SamlACS />} />
            {/* The NEW Coupa-styled catalog page — the landing page after SSO */}
            <Route path="/shop-catalog" element={<ShopCatalog />} />
            <Route path="/shop-catalog/:slug" element={<ShopCatalog />} />
            <Route path="/category/:slug" element={<CategoryPage />} />
            <Route path="/product/:id" element={<ProductDetail />} />
            <Route path="/search" element={<SearchResults />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/wishlist" element={<Wishlist />} />
            <Route path="/dashboard" element={<CustomerDashboard />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/order-form" element={<OrderForm />} />
            <Route path="/my-orders" element={<MyOrders />} />
            <Route path="/total-orders" element={<TotalOrders />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
8