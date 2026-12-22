export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Only the dashboard shows the hunter banner, so only this route preloads it. */}
      <link rel="preload" href="/assets/zora/Banners/hunter-banner.webp" as="image" type="image/webp" fetchPriority="high" />
      {children}
    </>
  );
}
