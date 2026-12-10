/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL || 'https://jokxdxtzyoiiqtidvlph.supabase.co';
const supabaseAnonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY || 'sb_publishable_r0ZgXKRVN9TqH_-ufn2jCg_Z1DCdw7k';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export default supabase;
