import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const root = "public/assets/zora";
const jobs = [
  ["Brand/zora-logo.png", 640],
  ["Brand/zora-mark.png", 256],
  ["Avatars/hunter-avatar.png", 512],
  ["Banners/hunter-banner.png", 1600],
  ["Banners/twilight.png", 1600],
  ["Mascot/professor-zora.png", 512],
  ["Bonus/rank-a-crystal.png", 512],
  ["Badges/Level-001-009-Rank-E.png", 256],
  ["Badges/Level-010-019-Rank-D.png", 256],
  ["Badges/Level-020-034-Rank-C.png", 256],
  ["Badges/Level-035-049-Rank-B.png", 256],
  ["Badges/Level-050-064-Rank-A.png", 256],
  ["Badges/Level-065-079-Rank-S.png", 256],
  ["Badges/Level-080-089-Rank-SS.png", 256],
  ["Badges/Level-090-099-Rank-SSS.png", 256],
  ["Badges/Level-100-Rank-MAX.png", 256],
];
for (const [rel, width] of jobs) {
  const input = path.join(root, rel);
  const output = input.replace(/\.png$/i, ".webp");
  await sharp(input).resize({ width, withoutEnlargement: true }).webp({ quality: 86, effort: 5 }).toFile(output);
  const a = fs.statSync(input).size;
  const b = fs.statSync(output).size;
  console.log(`${rel}: png=${a} webp=${b}`);
}
