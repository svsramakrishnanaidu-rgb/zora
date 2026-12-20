import { redirect } from "next/navigation";

/** The first visit starts at the Dashboard. */
export default function HomePage() {
  redirect("/dashboard");
}
