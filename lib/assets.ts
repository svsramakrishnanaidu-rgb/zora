/** Central registry for the uploaded ZORA artwork. Original PNG stays in public/assets/zora. */
export type ZoraAsset = { png: string; webp: string; width: number; height: number; alt: string };

const base = "/assets/zora";

export const ZORA_ASSETS = {
  logo: { png: `${base}/Brand/zora-logo.png`, webp: `${base}/Brand/zora-logo.webp`, width: 1720, height: 600, alt: "ZORA" },
  mark: { png: `${base}/Brand/zora-mark.png`, webp: `${base}/Brand/zora-mark.webp`, width: 1024, height: 1182, alt: "ZORA mark" },
  hunterAvatar: { png: `${base}/Avatars/hunter-avatar.png`, webp: `${base}/Avatars/hunter-avatar.webp`, width: 1254, height: 1254, alt: "Hunter portrait" },
  hunterAvatarSmall: { png: `${base}/Avatars/hunter-avatar.png`, webp: `${base}/Avatars/hunter-avatar-128.webp`, width: 128, height: 128, alt: "Hunter portrait" },
  hunterBanner: { png: `${base}/Banners/hunter-banner.png`, webp: `${base}/Banners/hunter-banner.webp`, width: 2172, height: 724, alt: "A Hunter overlooking a fantasy citadel" },
  hunterBannerSmall: { png: `${base}/Banners/hunter-banner.png`, webp: `${base}/Banners/hunter-banner-960.webp`, width: 960, height: 320, alt: "A Hunter overlooking a fantasy citadel" },
  twilightBanner: { png: `${base}/Banners/twilight.png`, webp: `${base}/Banners/twilight.webp`, width: 2400, height: 800, alt: "Twilight fantasy landscape banner" },
  professorZora: { png: `${base}/Mascot/professor-zora.png`, webp: `${base}/Mascot/professor-zora.webp`, width: 1254, height: 1254, alt: "Professor Zora, the ZORA AI mentor" },
  professorZoraSmall: { png: `${base}/Mascot/professor-zora.png`, webp: `${base}/Mascot/professor-zora-224.webp`, width: 224, height: 224, alt: "Professor Zora, the ZORA AI mentor" },
  rankACrystal: { png: `${base}/Bonus/rank-a-crystal.png`, webp: `${base}/Bonus/rank-a-crystal.webp`, width: 1254, height: 1254, alt: "Rank A crystal celebration artwork" },
} satisfies Record<string, ZoraAsset>;

export const RANK_BADGES: Record<string, { png: string; webp: string; file: string; alt: string }> = {
  E: { file: "Level-001-009-Rank-E.png", png: `${base}/Badges/Level-001-009-Rank-E.png`, webp: `${base}/Badges/Level-001-009-Rank-E.webp`, alt: "Rank E badge: Beginner Hunter" },
  D: { file: "Level-010-019-Rank-D.png", png: `${base}/Badges/Level-010-019-Rank-D.png`, webp: `${base}/Badges/Level-010-019-Rank-D.webp`, alt: "Rank D badge: Rising Hunter" },
  C: { file: "Level-020-034-Rank-C.png", png: `${base}/Badges/Level-020-034-Rank-C.png`, webp: `${base}/Badges/Level-020-034-Rank-C.webp`, alt: "Rank C badge: Skilled Hunter" },
  B: { file: "Level-035-049-Rank-B.png", png: `${base}/Badges/Level-035-049-Rank-B.png`, webp: `${base}/Badges/Level-035-049-Rank-B.webp`, alt: "Rank B badge: Elite Hunter" },
  A: { file: "Level-050-064-Rank-A.png", png: `${base}/Badges/Level-050-064-Rank-A.png`, webp: `${base}/Badges/Level-050-064-Rank-A.webp`, alt: "Rank A badge: Master Hunter" },
  S: { file: "Level-065-079-Rank-S.png", png: `${base}/Badges/Level-065-079-Rank-S.png`, webp: `${base}/Badges/Level-065-079-Rank-S.webp`, alt: "Rank S badge: Legendary Hunter" },
  SS: { file: "Level-080-089-Rank-SS.png", png: `${base}/Badges/Level-080-089-Rank-SS.png`, webp: `${base}/Badges/Level-080-089-Rank-SS.webp`, alt: "Rank SS badge: Supreme Hunter" },
  SSS: { file: "Level-090-099-Rank-SSS.png", png: `${base}/Badges/Level-090-099-Rank-SSS.png`, webp: `${base}/Badges/Level-090-099-Rank-SSS.webp`, alt: "Rank SSS badge: Mythic Hunter" },
  MAX: { file: "Level-100-Rank-MAX.png", png: `${base}/Badges/Level-100-Rank-MAX.png`, webp: `${base}/Badges/Level-100-Rank-MAX.webp`, alt: "Rank MAX badge: Shadow Monarch" },
};

export const ALL_ZORA_ASSETS: ZoraAsset[] = [...Object.values(ZORA_ASSETS)];

export function assetSrc(asset: ZoraAsset, fallback = false): string {
  return fallback ? asset.png : asset.webp;
}
