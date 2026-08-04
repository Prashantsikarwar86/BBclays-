import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { processSAMLACS, buildSAMLResponsePayload, SAMLUserAttributes, ACSResult } from "@/lib/auth";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, XCircle, ArrowRight, Shield, KeyRound, Database, UserPlus, Clock, Globe2, FileCheck, Award } from "lucide-react";

const STEP_ICONS = [
  { Icon: Globe2, label: "POST /auth/saml/acs" },
  { Icon: FileCheck, label: "Decode SAMLResponse" },
  { Icon: Shield, label: "Verify SAML Signature" },
  { Icon: Award, label: "Validate Certificate" },
  { Icon: KeyRound, label: "Audience + Entity ID" },
  { Icon: Clock, label: "Check Expiration" },
  { Icon: UserPlus, label: "Extract Attributes" },
  { Icon: Database, label: "Lookup / Auto-Create User" },
  { Icon: UserPlus, label: "Create Session/JWT" },
  { Icon: ArrowRight, label: "Redirect to Catalog" },
];

const SamlACS = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [currentStep, setCurrentStep] = useState(0);
  const [result, setResult] = useState<ACSResult | null>(null);
  const [user, setUser] = useState<(SAMLUserAttributes & { auto_created: boolean }) | null>(null);

  useEffect(() => {
    const run = async () => {
      // 1) Try to extract SAMLResponse from form-encoded POST body (simulated via URL query or sessionStorage on Vite)
      //    In production, this page is loaded via a POST form submission from IdP (SAML 2.0 HTTP-POST binding)
      let samlResponse = "";
      let relayState = "";

      try {
        const qs = new URLSearchParams(location.search);
        samlResponse = qs.get("SAMLResponse") || "";
        relayState = qs.get("RelayState") || "";
      } catch {}

      if (!samlResponse) {
        try {
          const stored = sessionStorage.getItem("pending_saml_post");
          if (stored) {
            const parsed = JSON.parse(stored);
            samlResponse = parsed.SAMLResponse || "";
            relayState = parsed.RelayState || "";
            sessionStorage.removeItem("pending_saml_post");
          }
        } catch {}
      }

      if (!samlResponse) {
        // Demo mode: auto-create a SAML response for the testing user to illustrate the flow
        const demoEmail = "prashant.sikarwar@ditserv.com";
        toast.info("No SAML POST received. Running demo Barclays→Coupa→DevIT SAML flow...");
        const payload = buildSAMLResponsePayload(demoEmail);
        samlResponse = payload.SAMLResponse;
        relayState = payload.RelayState;
      }

      // Animate the steps one by one as we evaluate
      const totalSteps = STEP_ICONS.length;
      const animTimer = setInterval(() => {
        setCurrentStep((s) => Math.min(s + 1, totalSteps));
      }, 180);

      try {
        const acs = await processSAMLACS(samlResponse, relayState);
        clearInterval(animTimer);
        setCurrentStep(totalSteps);
        setResult(acs);
        if (acs.user) setUser(acs.user);

        if (acs.ok) {
          toast.success(acs.user?.auto_created
            ? `SAML SSO: Welcome ${acs.user.full_name}! Account auto-created.`
            : `SAML SSO: Welcome back, ${acs.user?.full_name || acs.user?.email}!`);
          const destination = relayState || "/shop-catalog";
          setTimeout(() => {
            try { window.location.href = destination; }
            catch { navigate(destination, { replace: true }); }
          }, 1200);
        } else {
          toast.error(`SAML SSO failed: ${acs.error || "Unknown error"}`);
          setTimeout(() => {
            try { window.location.href = "/coupa-login"; }
            catch { navigate("/coupa-login", { replace: true }); }
          }, 2500);
        }
      } catch (e: any) {
        clearInterval(animTimer);
        toast.error(`ACS handler exception: ${e?.message || "Unknown"}`);
      }
    };

    run();
  }, [navigate, location.search]);

  const stepLabels = result?.step?.split("\n") || STEP_ICONS.map((s) => `⏳ ${s.label}...`);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex items-center justify-center p-4 sm:p-8" style={{ fontFamily: '"Inter", "Segoe UI", sans-serif' }}>
      <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header (Coupa/Barclays blue) */}
        <div className="bg-gradient-to-r from-[#0A2540] via-[#113A66] to-[#1D4ED8] px-6 sm:px-10 py-8 text-white">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-11 h-11 rounded-xl bg-white/10 backdrop-blur flex items-center justify-center border border-white/20">
              <Shield className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="text-xs uppercase tracking-widest text-blue-200/90 font-semibold">
                Barclays Identity Provider → Coupa → Dev IT Serv
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Single Sign-On · SAML Assertion Consumer Service
              </h1>
            </div>
          </div>
          <p className="text-blue-100/90 text-sm sm:text-base max-w-2xl mt-2">
            Validating the SAML 2.0 assertion issued by Barclays IdP and creating your session.
          </p>
        </div>

        {/* Steps */}
        <div className="p-6 sm:p-10 space-y-3">
          <AnimatePresence initial={false}>
            {STEP_ICONS.map(({ Icon }, i) => {
              const isDone = i < currentStep;
              const isActive = i === currentStep;
              const lineText = stepLabels[i] || `${isDone ? "✅" : "⏳"} ${STEP_ICONS[i].label}`;
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(i * 0.05, 0.5) }}
                  className={`flex items-center gap-4 p-3.5 rounded-xl border transition-colors ${
                    isDone
                      ? "bg-emerald-50/60 border-emerald-200"
                      : isActive
                        ? "bg-blue-50 border-blue-200"
                        : "bg-slate-50 border-slate-200/70 opacity-80"
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      isDone
                        ? "bg-emerald-500 text-white shadow-sm"
                        : isActive
                          ? "bg-blue-600 text-white shadow-sm animate-pulse"
                          : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {isDone ? <CheckCircle2 className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
                  </div>
                  <div className="text-sm sm:text-[15px] font-medium leading-snug break-all">
                    {lineText}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {/* Result Summary */}
          {result && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`mt-6 p-5 rounded-2xl border-2 ${
                result.ok
                  ? "bg-emerald-50 border-emerald-200"
                  : "bg-rose-50 border-rose-200"
              }`}
            >
              <div className="flex items-start gap-3">
                {result.ok ? (
                  <CheckCircle2 className="w-7 h-7 text-emerald-600 flex-shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-7 h-7 text-rose-600 flex-shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div className={`font-bold text-lg ${result.ok ? "text-emerald-900" : "text-rose-900"}`}>
                    {result.ok ? "Authentication Successful" : "Authentication Failed"}
                  </div>
                  {result.error && <div className="text-rose-800 text-sm mt-1">{result.error}</div>}
                  {user && (
                    <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                      <div><dt className="text-slate-500 inline mr-2">Name:</dt><dd className="inline text-slate-900 font-semibold">{user.full_name}</dd></div>
                      <div><dt className="text-slate-500 inline mr-2">Email:</dt><dd className="inline text-slate-900 font-mono text-xs">{user.email}</dd></div>
                      <div><dt className="text-slate-500 inline mr-2">Employee ID:</dt><dd className="inline text-slate-900 font-mono text-xs">{user.employee_id}</dd></div>
                      <div><dt className="text-slate-500 inline mr-2">Role:</dt><dd className="inline text-slate-900 font-semibold capitalize">{user.role}</dd></div>
                      <div><dt className="text-slate-500 inline mr-2">Dept:</dt><dd className="inline text-slate-900">{user.department || "—"}</dd></div>
                      <div><dt className="text-slate-500 inline mr-2">Account:</dt><dd className={`inline font-semibold ${user.auto_created ? "text-amber-700" : "text-emerald-700"}`}>{user.auto_created ? "Auto-created (JIT)" : "Existing"}</dd></div>
                    </dl>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SamlACS;
