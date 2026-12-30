// Writes public/sw.js after `next build`, listing that build's exact pages and assets.
import { readdir, readFile, writeFile } from "node:fs/promises";

const list = async (dir) =>
  (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => `${entry.parentPath}/${entry.name}`.slice(dir.length + 1));

const pages = (await list(".next/server/app"))
  .filter((file) => file.endsWith(".html") && !file.startsWith("_"))
  .map((file) => `/${file.replace(/(^index)?\.html$/, "")}`);
const assets = (await list(".next/static"))
  .filter((file) => /\.(js|css|woff2)$/.test(file))
  .map((file) => `/_next/static/${file}`);

if (!pages.includes("/") || assets.length === 0) {
  throw new Error("Unexpected build output: refusing to write an incomplete service worker");
}

const fonts = (await list("public/fonts"))
  .filter((file) => file.endsWith(".ttf"))
  .map((file) => `/fonts/${file}`);

const buildId = (await readFile(".next/BUILD_ID", "utf8")).trim();
const template = await readFile("scripts/sw.template.js", "utf8");
await writeFile(
  "public/sw.js",
  template
    .replace("__CACHE_NAME__", () => JSON.stringify(`solarops-${buildId}`))
    .replace("__PRECACHE__", () => JSON.stringify([...pages, ...assets, ...fonts])),
);
console.log(`Service worker: ${pages.length} pages and ${assets.length} assets available offline`);
