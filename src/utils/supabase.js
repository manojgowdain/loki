import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://iwwbtxqsifarbqbcsgma.supabase.co';
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml3d2J0eHFzaWZhcmJxYmNzZ21hIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTQ5Nzk3NjIsImV4cCI6MjA3MDU1NTc2Mn0.-CDpeFd5Xqlsunw08ExELCIrR-XuW3Bfe6KVztW18YI';

export const supabase = createClient(supabaseUrl, supabaseKey);
