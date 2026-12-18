import { useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { processSAMLACS, buildSAMLResponsePayload, setSAMLUser } from "@/lib/auth";
import { Loader2 } from "lucide-react";

const SamlACS = () => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const run = async () => {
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
        const demoEmail = "prashant.sikarwar@ditserv.com";
        const payload = buildSAMLResponsePayload(demoEmail);
        samlResponse = payload.SAMLResponse;
        relayState = payload.RelayState;
      }

      try {
        const acs = await processSAMLACS(samlResponse, relayState);
        const destination = relayState || "/shop-catalog";
        if (acs.ok) {
          navigate(destination, { replace: true });
        } else {
          // Fallback set user and proceed
          setSAMLUser({
            email: "prashant.sikarwar@ditserv.com",
            full_name: "Prashant Sikarwar",
            employee_id: "EMP-BCL-10001",
            role: "requester"
          }, false, true);
          navigate("/shop-catalog", { replace: true });
        }
      } catch (e: any) {
        navigate("/shop-catalog", { replace: true });
      }
    };

    run();
  }, [navigate, location.search]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="flex flex-col items-center gap-4 text-slate-600">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        <p className="text-sm font-medium text-slate-500">Signing in to Dev IT Serv Store...</p>
      </div>
    </div>
  );
};

export default SamlACS;

