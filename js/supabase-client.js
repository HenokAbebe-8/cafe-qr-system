// Cafe QR Ordering System - Supabase connection
// Use the PUBLISHABLE key only. Never put the secret key in browser code.

const SUPABASE_URL = "https://bzlmfgoivsyncppmwfzm.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_eFzEPwGNMFBCkze4CDbXXw_Dl5PLFAP";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);
