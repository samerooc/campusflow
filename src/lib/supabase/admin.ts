import { createClient } from "@supabase/supabase-js";
import { getPublicSupabaseEnv, getServerServiceRoleKey } from "@/lib/env";

export function createAdminClient() {
  const { url } = getPublicSupabaseEnv();
  const serviceKey = getServerServiceRoleKey();
  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}