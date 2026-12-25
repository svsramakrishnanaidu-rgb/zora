import type { Metadata } from "next";
import { ResetForm } from "@/app/reset/ResetForm";

export const metadata: Metadata = {
  title: "Reset your password",
  description: "Request a password reset link or choose a new password for your zora account.",
};

export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  return <ResetForm token={token} />;
}
