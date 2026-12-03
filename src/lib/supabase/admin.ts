import { createClient } from '@supabase/supabase-js';

/**
 * Server-only Supabase Admin Client (uses SUPABASE_SERVICE_ROLE_KEY).
 * NEVER import this file inside any 'use client' component.
 */
export function createAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error('Security violation: Admin client cannot be used in the browser.');
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey || url.includes('YOUR_PROJECT_REF') || serviceKey.includes('YOUR_SUPABASE')) {
    return null;
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
