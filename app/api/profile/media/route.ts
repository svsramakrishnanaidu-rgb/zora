import { NextResponse } from "next/server";
import sharp from "sharp";
import { currentSession } from "@/backend/auth/session";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";
import { ACCEPTED_IMAGE_TYPES, MAX_DECODED_PIXELS, MAX_IMAGE_BYTES, type CropSettings } from "@/packages/shared/profile-config";
import { dbConfigured } from "@/backend/db/index";
import { saveProfileMediaForUser } from "@/backend/profile/server";
import { after } from "next/server";
import { syncHunterToDirectory } from "@/backend/world-hunters/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}

const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

function parseCrop(raw: FormDataEntryValue | null): CropSettings {
  let value: Partial<CropSettings> = {};
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw) as Partial<CropSettings>;
    } catch {
      value = {};
    }
  }
  return {
    x: clamp(value.x, 0, 100, 50),
    y: clamp(value.y, 0, 100, 50),
    zoom: clamp(value.zoom, 1, 3, 1),
  };
}

function cropRegion(width: number, height: number, crop: CropSettings, aspect: number) {
  let baseW = width;
  let baseH = height;
  if (width / height > aspect) baseW = height * aspect;
  else baseH = width / aspect;
  const cropW = Math.max(1, Math.min(width, Math.round(baseW / crop.zoom)));
  const cropH = Math.max(1, Math.min(height, Math.round(baseH / crop.zoom)));
  const maxLeft = Math.max(0, width - cropW);
  const maxTop = Math.max(0, height - cropH);
  return {
    left: Math.min(maxLeft, Math.round((crop.x / 100) * maxLeft)),
    top: Math.min(maxTop, Math.round((crop.y / 100) * maxTop)),
    width: cropW,
    height: cropH,
  };
}

export async function POST(request: Request) {
  const limit = await rateLimit(clientKey(request, "profile-upload"), 30, 60_000);
  if (!limit.ok) return reply({ ok: false, message: "Too many uploads. Try again in a moment." }, 429);
  const user = await currentSession();
  if (!user) return reply({ ok: false, message: "Sign in to upload a custom profile picture or banner." }, 401);
  if (!dbConfigured()) return reply({ ok: false, message: "Image uploads need the account database." }, 503);

  // Reject a declared oversized upload before buffering the multipart body.
  const declaredLength = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES + 64 * 1024) {
    return reply({ ok: false, message: "The image is larger than 8 MB." }, 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply({ ok: false, message: "Send a PNG, JPEG or WebP image." }, 400);
  }
  const kindValue = form.get("kind");
  const kind = kindValue === "banner" ? "banner" : kindValue === "avatar" ? "avatar" : null;
  const file = form.get("file");
  if (!kind) return reply({ ok: false, message: "Choose avatar or banner." }, 400);
  if (!(file instanceof Blob)) return reply({ ok: false, message: "Choose an image file." }, 400);
  if (file.size <= 0) return reply({ ok: false, message: "The file is empty." }, 400);
  if (file.size > MAX_IMAGE_BYTES) return reply({ ok: false, message: "The image is larger than 8 MB." }, 413);
  if (file.type && !ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return reply({ ok: false, message: "Use a PNG, JPEG or WebP image." }, 415);
  }

  const input = Buffer.from(await file.arrayBuffer());
  try {
    const image = sharp(input, { limitInputPixels: MAX_DECODED_PIXELS, failOn: "error" });
    const meta = await image.metadata();
    if (!meta.format || !["png", "jpeg", "webp"].includes(meta.format)) {
      return reply({ ok: false, message: "The file contents are not a supported image." }, 415);
    }
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (width <= 0 || height <= 0 || width * height > MAX_DECODED_PIXELS) {
      return reply({ ok: false, message: "The image is too large to decode." }, 413);
    }
    const crop = parseCrop(form.get("crop"));
    const targetWidth = kind === "avatar" ? 512 : 2160;
    const targetHeight = kind === "avatar" ? 512 : 600;
    const region = cropRegion(width, height, crop, targetWidth / targetHeight);
    const output = await sharp(input, { limitInputPixels: MAX_DECODED_PIXELS, failOn: "error" })
      .rotate()
      .extract(region)
      .resize(targetWidth, targetHeight, { fit: "fill" })
      .webp({ quality: 84, effort: 4 })
      .toBuffer();
    await saveProfileMediaForUser(user.id, kind, "image/webp", output.toString("base64"));
    after(async () => {
      try {
        await syncHunterToDirectory(user.id);
      } catch {
        /* background sync is best effort */
      }
    });
    const version = Date.now().toString(36);
    return reply({ ok: true, kind, version, url: `/api/profile/media/${user.id}/${kind}?v=${version}` });
  } catch {
    return reply({ ok: false, message: "The image could not be processed. Use a valid PNG, JPEG or WebP image." }, 415);
  }
}
