import { NextResponse } from "next/server";
import { oauthConfig, signState, type Provider } from "@/lib/auth/oauth";
import { newToken } from "@/lib/auth/tokens";
import { json, route } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (request, context: { params: Promise<{ provider: string }> }) => {
  const { provider } = await context.params;
  if (provider !== "google" && provider !== "github") {
    return json(404, { error: "unknown_provider", message: "Only Google and GitHub sign-in are supported." });
  }

  const config = oauthConfig(provider as Provider, request.url);
  const state = signState(newToken(16));
  if (!config.clientId || !config.clientSecret || !state) {
    return json(503, {
      error: "oauth_not_configured",
      message: `Sign-in with ${provider} needs ${provider === "google" ? "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET" : "GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET"} plus AUTH_SECRET on the server.`,
    });
  }

  const url = new URL(config.authorizeUrl);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", config.scope);
  url.searchParams.set("state", state);

  const response = NextResponse.redirect(url.toString());
  response.cookies.set("zora_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return response;
});
