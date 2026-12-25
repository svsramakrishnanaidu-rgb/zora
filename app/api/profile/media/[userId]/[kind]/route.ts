import { NextResponse } from "next/server";
import { getProfileMediaForUser } from "@/backend/profile/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ userId: string; kind: string }> },
) {
  const { userId, kind } = await context.params;
  if (!UUID.test(userId) || (kind !== "avatar" && kind !== "banner")) {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "cache-control": "no-store" } });
  }
  try {
    const media = await getProfileMediaForUser(userId, kind);
    if (!media) return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "cache-control": "no-store" } });
    const bytes = Buffer.from(media.data, "base64");
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "content-type": media.mimeType,
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "cache-control": "no-store" } });
  }
}
