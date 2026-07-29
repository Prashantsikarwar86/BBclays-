
// Test Supabase Connection
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = "https://euvkqvckiatxuzjxhfsz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_IHG8f6y5I1xHe6jU14N_yA_NUuhh1RY";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

async function test() {
  console.log('🔍 Testing Supabase Connection...\n');

  // Try to get categories (from our schema)
  console.log('1. Fetching categories...');
  const { data: categories, error: catError } = await supabase.from('categories').select('*');
  if (catError) {
    console.error('❌ Error fetching categories:', catError.message);
    console.error('Make sure you ran the SQL schema in your Supabase SQL Editor!');
  } else {
    console.log('✅ Categories found:', categories.length);
    console.log('Categories:', categories);
  }

  // Check auth status
  console.log('\n2. Checking authentication status...');
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    console.log('✅ Current user:', user.email);
  } else {
    console.log('ℹ️  No user logged in');
  }

  console.log('\n✅ Connection test complete!');
}

test().catch(console.error);
