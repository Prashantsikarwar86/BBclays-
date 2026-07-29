
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = "https://euvkqvckiatxuzjxhfsz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_IHG8f6y5I1xHe6jU14N_yA_NUuhh1RY";

console.log("🔍 Testing Supabase connection...");
console.log("URL:", SUPABASE_URL);
console.log("Key:", SUPABASE_PUBLISHABLE_KEY.substring(0, 20) + "...\n");

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

async function testConnection() {
  try {
    const { data: categories, error } = await supabase.from('categories').select('*').limit(5);
    if (error) {
      console.error("❌ ERROR:", error.message);
      console.error("Details:", JSON.stringify(error, null, 2));
      return;
    }
    console.log("✅ SUCCESS! Connected to Supabase!");
    console.log("\nCategories found:", categories.length);
    categories.forEach((cat, i) => {
      console.log(`${i + 1}. ${cat.name} (${cat.slug})`);
    });

    const { data: products, error: pErr } = await supabase.from('products').select('id, name').limit(3);
    if (pErr) {
      console.error("\n❌ Products ERROR:", pErr.message);
    } else {
      console.log("\n✅ Products found:", products.length);
      products.forEach((p, i) => console.log(`${i + 1}. ${p.name}`));
    }
  } catch (err) {
    console.error("❌ Unexpected error:", err);
  }
}

testConnection();
