import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
export const userClient = () => { const c = cookies(); return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  { cookies: { getAll: () => c.getAll(), setAll: l => { try { l.forEach(({ name, value, options }) => c.set(name, value, options)); } catch {} } } }); };
export const adminClient = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
export async function me() { const u = userClient(); const { data: { user } } = await u.auth.getUser(); if (!user) return null;
  const { data } = await u.from('dealers').select('*').eq('id', user.id).single(); return data?.active ? data : null; }
