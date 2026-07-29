
import { createClient } from '@supabase/supabase-js';

// Use the credentials from your .env file
const SUPABASE_URL = "https://euvkqvckiatxuzjxhfsz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_IHG8f6y5I1xHe6jU14N_yA_NUuhh1RY";

console.log("🔍 Testing Supabase connection...");
console.log("URL:", SUPABASE_URL);
console.log("Key:", SUPABASE_PUBLISHABLE_KEY.substring(0, 20) + "...\n");

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

async function testConnection() {
  try {
    // Try to fetch categories
    const { data: categories, error } = await supabase.from('categories').select('*');

    if (error) {
      console.error("❌ ERROR:", error.message);
      console.error("Details:", error);
      return;
    }

    console.log("✅ SUCCESS! Connected to Supabase!");
    console.log("\nCategories found:", categories.length);
    categories.forEach((cat, i) => {
      console.log(`${i + 1}. ${cat.name} (${cat.slug})`);
    });
  } catch (err) {
    console.error("❌ Unexpected error:", err);
  }
}

testConnection();
