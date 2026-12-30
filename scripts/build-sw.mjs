// Writes public/sw.js after `next build`, listing that build's exact pages and assets.
import { createHash } from "node:crypto";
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

// Named by content: hosts that set a deployment ID, such as Vercel, get the same BUILD_ID every time.
const hash = createHash("sha256").update(JSON.stringify([pages, assets, fonts].map((l) => l.sort())));
for (const page of pages) {
  hash.update(await readFile(`.next/server/app${page === "/" ? "/index" : page}.html`));
}
for (const asset of assets) hash.update(await readFile(asset.replace("/_next", ".next")));
for (const font of fonts) hash.update(await readFile(`public${font}`));
const version = hash.digest("hex").slice(0, 16);

const template = await readFile("scripts/sw.template.js", "utf8");
await writeFile(
  "public/sw.js",
  template
    .replace("__CACHE_NAME__", () => JSON.stringify(`solarops-${version}`))
    .replace("__PRECACHE__", () => JSON.stringify([...pages, ...assets, ...fonts])),
);
console.log(`Service worker: ${pages.length} pages and ${assets.length} assets available offline`);
