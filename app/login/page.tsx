import type { Metadata } from "next";
import { LoginForm } from "@/app/login/LoginForm";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your zora account to sync progress, restore your Hunter profile and continue learning.",
};

export default function LoginPage() {
  return <LoginForm />;
}
