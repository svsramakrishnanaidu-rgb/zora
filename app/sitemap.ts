import type { MetadataRoute } from "next";

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://127.0.0.1:3000";

/** Only public marketing and learning pages. Account, admin and match pages stay out. */
const ROUTES: { path: string; priority: number; change?: MetadataRoute.Sitemap[number]["changeFrequency"] }[] = [
  { path: "/", priority: 1, change: "weekly" },
  { path: "/dashboard", priority: 0.9 },
  { path: "/roadmap", priority: 0.9, change: "monthly" },
  { path: "/curriculum", priority: 0.8, change: "monthly" },
  { path: "/quests", priority: 0.8 },
  { path: "/studio", priority: 0.7 },
  { path: "/rpg", priority: 0.7 },
  { path: "/story", priority: 0.7 },
  { path: "/arena", priority: 0.6 },
  { path: "/lobby", priority: 0.6 },
  { path: "/community", priority: 0.6 },
  { path: "/leaderboard", priority: 0.6 },
  { path: "/internet-lab", priority: 0.6 },
  { path: "/interview", priority: 0.6 },
  { path: "/career", priority: 0.5 },
  { path: "/privacy", priority: 0.3, change: "yearly" },
  { path: "/terms", priority: 0.3, change: "yearly" },
  { path: "/help", priority: 0.4, change: "monthly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return ROUTES.map((route) => ({
    url: `${BASE}${route.path}`,
    lastModified: now,
    changeFrequency: route.change ?? "daily",
    priority: route.priority,
  }));
}
