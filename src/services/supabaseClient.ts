import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getSupabaseConfig(): { url: string; anonKey: string } {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';
  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey };
  }
  try {
    const raw = localStorage.getItem('family_hub_supabase_cfg_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as { url?: string; anonKey?: string };
      return { url: parsed.url || '', anonKey: parsed.anonKey || '' };
    }
  } catch {
    // ignore
  }
  return { url: '', anonKey: '' };
}

export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = getSupabaseConfig();
  return Boolean(url && anonKey && url.startsWith('http'));
}

export function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return null;
  const sig = `${url}|${anonKey}`;
  if (!cachedClient || cachedKey !== sig) {
    cachedClient = createClient(url, anonKey);
    cachedKey = sig;
  }
  return cachedClient;
}
