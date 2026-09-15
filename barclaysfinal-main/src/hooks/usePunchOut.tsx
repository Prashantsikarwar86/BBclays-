import { useEffect, useState } from 'react';
import { getPunchOutIdentity, PunchOutIdentity } from '@/lib/auth';

export function usePunchOut() {
  const [punchoutSessionId, setPunchoutSessionId] = useState<string | null>(null);
  const [punchoutIdentity, setPunchoutIdentity] = useState<PunchOutIdentity | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionFromUrl = params.get('punchout_session_id');

    if (sessionFromUrl) {
      localStorage.setItem('punchout_session_id', sessionFromUrl);
      setPunchoutSessionId(sessionFromUrl);
      window.history.replaceState({}, document.title, window.location.pathname);
    } else {
      const storedSession = localStorage.getItem('punchout_session_id');
      if (storedSession) {
        setPunchoutSessionId(storedSession);
      }
    }

    const identity = getPunchOutIdentity();
    if (identity) setPunchoutIdentity(identity);

    const onStorage = () => {
      const storedSession = localStorage.getItem('punchout_session_id');
      setPunchoutSessionId(storedSession);
      setPunchoutIdentity(getPunchOutIdentity());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const clearPunchOut = () => {
    localStorage.removeItem('punchout_session_id');
    setPunchoutSessionId(null);
    setPunchoutIdentity(null);
  };

  const isPunchOut = !!punchoutSessionId;

  return {
    punchoutSessionId,
    punchoutIdentity,
    isPunchOut,
    clearPunchOut,
  };
}
