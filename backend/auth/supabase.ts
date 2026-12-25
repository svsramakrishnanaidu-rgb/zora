import { createClient } from "@supabase/supabase-js";

export type SupabaseAuthUser = {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
};

export async function verifySupabaseAccessToken(token: string): Promise<SupabaseAuthUser | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
  if (!url || !key || !token) return null;
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user || !data.user.email) return null;
  const user = data.user;
  const email = user.email as string;
  const name =
    (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
    (typeof user.user_metadata?.name === "string" && user.user_metadata.name) ||
    email.split("@")[0];
  return {
    id: user.id,
    email,
    name: name.slice(0, 40),
    emailVerified: Boolean(user.email_confirmed_at),
  };
}
