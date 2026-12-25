import { NextResponse } from "next/server";
import { route } from "@/backend/platform/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async () => {
  return NextResponse.redirect(new URL("/login", process.env.APP_URL || "http://127.0.0.1:3000"));
});
