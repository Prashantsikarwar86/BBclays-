import { Link } from "react-router-dom";


const Footer = () => {
  return (
    <footer className="bg-devit-navy text-primary-foreground">
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-8">
          <div className="col-span-1">
            <img src="https://ditserv.com/wp-content/uploads/2024/12/Artboard-1-1.png" alt="Dev iT" className="h-8 mb-4" />
            <p className="text-sm text-muted-foreground">
              Future-ready IT solutions for a connected world — devices, cloud, and security.
            </p>
          </div>
          <div>
            <h4 className="font-display font-semibold mb-4">Solutions</h4>
            <div className="flex flex-col gap-2 text-sm text-muted-foreground">
              <a className="hover:text-devit-orange transition-colors">Cloud Transformation</a>
              <a className="hover:text-devit-orange transition-colors">Application Modernization</a>
              <a className="hover:text-devit-orange transition-colors">IT Operations Management</a>
              <a className="hover:text-devit-orange transition-colors">Disaster Recovery (DRaaS)</a>
            </div>
          </div>
          <div>
            <h4 className="font-display font-semibold mb-4">Security</h4>
            <div className="flex flex-col gap-2 text-sm text-muted-foreground">
              <a className="hover:text-devit-orange transition-colors">XDR & SOC</a>
              <a className="hover:text-devit-orange transition-colors">Identity & Access (IAM)</a>
              <a className="hover:text-devit-orange transition-colors">Endpoint Security</a>
              <a className="hover:text-devit-orange transition-colors">Zero-Trust</a>
            </div>
          </div>
          <div>
            <h4 className="font-display font-semibold mb-4">Workplace</h4>
            <div className="flex flex-col gap-2 text-sm text-muted-foreground">
              <a className="hover:text-devit-orange transition-colors">Unified Endpoint Mgmt (UEM)</a>
              <a className="hover:text-devit-orange transition-colors">DaaS & VDI</a>
              <Link to="/category/laptops" className="hover:text-devit-orange transition-colors">Laptops</Link>
              <Link to="/category/mobiles" className="hover:text-devit-orange transition-colors">Mobiles</Link>
              <Link to="/category/accessories" className="hover:text-devit-orange transition-colors">Accessories</Link>
            </div>
          </div>
          <div>
            <h4 className="font-display font-semibold mb-4">Company</h4>
            <div className="flex flex-col gap-2 text-sm text-muted-foreground">
              <Link to="/login" className="hover:text-devit-orange transition-colors">Admin Login</Link>
              <Link to="/admin" className="hover:text-devit-orange transition-colors">Admin Dashboard</Link>
              <a className="hover:text-devit-orange transition-colors" href="https://ditserv.com/" target="_blank" rel="noreferrer">
                ditserv.com
              </a>
              <a className="hover:text-devit-orange transition-colors" href="mailto:Prashant.sikarwar@ditserv.com">
                Prashant.sikarwar@ditserv.com
              </a>
            </div>
          </div>
        </div>
        <div className="border-t border-border/20 mt-8 pt-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">© 2026 Dev iT. All rights reserved.</p>
          <div className="flex gap-4 text-sm text-muted-foreground">
            <a className="hover:text-devit-orange transition-colors">Privacy</a>
            <a className="hover:text-devit-orange transition-colors">Terms</a>
            <a className="hover:text-devit-orange transition-colors">Support</a>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
