import { createHmac, timingSafeEqual } from "node:crypto";

export type Provider = "google" | "github";

export function oauthConfig(provider: Provider, requestUrl: string) {
  const origin = process.env.APP_URL || new URL(requestUrl).origin;
  if (provider === "google") {
    return {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      tokenUrl: "https://oauth2.googleapis.com/token",
      scope: "openid email profile",
      redirectUri: `${origin}/api/auth/oauth/google/callback`,
    };
  }
  return {
    clientId: process.env.GITHUB_CLIENT_ID ?? "",
    clientSecret: process.env.GITHUB_CLIENT_SECRET ?? "",
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    scope: "read:user user:email",
    redirectUri: `${origin}/api/auth/oauth/github/callback`,
  };
}

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 24) return null;
  return value;
}

export function signState(state: string) {
  const key = secret();
  if (!key) return null;
  return `${state}.${createHmac("sha256", key).update(state).digest("base64url")}`;
}

export function checkState(value: string) {
  const key = secret();
  if (!key) return false;
  const [state, signature] = value.split(".");
  if (!state || !signature) return false;
  const expected = createHmac("sha256", key).update(state).digest("base64url");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
