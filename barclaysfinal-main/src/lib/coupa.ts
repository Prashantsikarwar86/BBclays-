export const sendPunchOutToCoupa = async (cxml: string): Promise<boolean> => {
  const url = import.meta.env.VITE_COUPA_RETURN_URL;
  if (!url) {
    console.error("VITE_COUPA_RETURN_URL not configured");
    return false;
  }
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/xml" },
      body: cxml,
    });
    return res.ok;
  } catch (e) {
    console.error("Coupa POST failed", e);
    return false;
  }
};

