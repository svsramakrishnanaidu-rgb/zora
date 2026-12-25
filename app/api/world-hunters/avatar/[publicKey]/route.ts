import { NextResponse } from "next/server";
import { ZORA_ASSETS } from "@/packages/shared/assets";
import { getProfileMediaForUser } from "@/backend/profile/server";
import { getPublicHunterIdentity } from "@/backend/world-hunters/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function redirectTo(request: Request, path: string) {
  return NextResponse.redirect(new URL(path, request.url), {
    status: 302,
    headers: { "cache-control": "public, max-age=60" },
  });
}

/** Serves a hunter avatar by public key, without exposing the account UUID. */
export async function GET(request: Request, context: { params: Promise<{ publicKey: string }> }) {
  const { publicKey } = await context.params;
  try {
    const identity = await getPublicHunterIdentity(publicKey);
    if (!identity) {
      return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "cache-control": "no-store" } });
    }
    if (identity.avatarSource === "mascot") {
      return redirectTo(request, ZORA_ASSETS.professorZora.webp);
    }
    if (identity.avatarSource === "custom") {
      const media = await getProfileMediaForUser(identity.userId, "avatar");
      if (media) {
        const bytes = Buffer.from(media.data, "base64");
        return new Response(new Uint8Array(bytes), {
          status: 200,
          headers: {
            "content-type": media.mimeType,
            "cache-control": "public, max-age=60, must-revalidate",
            "x-content-type-options": "nosniff",
          },
        });
      }
    }
    return redirectTo(request, ZORA_ASSETS.hunterAvatarSmall.webp);
  } catch {
    return redirectTo(request, ZORA_ASSETS.hunterAvatarSmall.webp);
  }
}
