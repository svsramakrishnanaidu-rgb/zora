import Link from "next/link";
import { CookieBanner } from "@/frontend/components/CookieBanner";
import { ZORA_ASSETS } from "@/packages/shared/assets";

/** Light shell for sign-in, sign-up and password pages. It loads no sidebar,
 *  progress store or AI widgets, so those pages paint and respond quickly. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="zora-auth min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:rounded-xl focus:border focus:border-[#BB86FC] focus:bg-[#191D30] focus:px-3 focus:py-2 focus:text-sm focus:text-ink"
      >
        Skip to content
      </a>
      <header className="relative border-b border-white/10">
        <div className="mx-auto flex h-[74px] w-full max-w-[1180px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2" aria-label="ZORA home">
            <img src={ZORA_ASSETS.logo.webp} alt="ZORA" className="h-auto w-[132px] object-contain" width={132} height={46} />
          </Link>
          <nav className="flex items-center gap-4 text-xs font-semibold text-[#B9BDD4]" aria-label="Help links">
            <Link href="/help" className="underline decoration-[#454961] underline-offset-4 hover:text-ink">
              Help
            </Link>
            <Link href="/privacy" className="underline decoration-[#454961] underline-offset-4 hover:text-ink">
              Privacy
            </Link>
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-[1180px] flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {children}
      </main>
      <footer className="mx-auto w-full max-w-[1180px] px-4 pb-8 text-[11px] font-medium text-[#8B90AA] sm:px-6">
        ZORA · learn by writing real code.
      </footer>
      <CookieBanner />
    </div>
  );
}
