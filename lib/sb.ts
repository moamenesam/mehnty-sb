import { createClient } from '@supabase/supabase-js';

/* Public anon key - safe in the browser bundle. No other key belongs here. */
export const SUPABASE_URL = 'https://iyhspahmpvobkatquqys.supabase.co';
export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml5aHNwYWhtcHZvYmthdHF1cXlzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMzAzODMsImV4cCI6MjExMTkwNjM4M30.oRHqttdOKJfWFOa6CtCYt1ZfMDycWtq0Pli9DqfG6gI';

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

export const BUCKET = 'request-photos';
