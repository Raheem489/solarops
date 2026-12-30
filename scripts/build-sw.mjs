// Writes public/sw.js, listing this build's exact pages and assets. next.config.ts runs it once
// the code is compiled and before `next build` ends, because Vercel copies public/ during the build.
import { randomUUID } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";

const list = async (dir) =>
  (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => `${entry.parentPath}/${entry.name}`.slice(dir.length + 1));

/** @param {{ projectDir: string, distDir: string }} dirs */
export async function writeServiceWorker({ projectDir, distDir }) {
  const pages = (await list(`${projectDir}/app`))
    .filter((file) => /(^|\/)page\.tsx$/.test(file))
    .map((file) => `/${file.replace(/\/?page\.tsx$/, "")}`);
  const assets = (await list(`${distDir}/static`))
    .filter((file) => /\.(js|css|woff2)$/.test(file))
    .map((file) => `/_next/static/${file}`);

  if (!pages.includes("/") || assets.length === 0) {
    throw new Error("Unexpected build output: refusing to write an incomplete service worker");
  }

  const fonts = (await list(`${projectDir}/public/fonts`))
    .filter((file) => file.endsWith(".ttf"))
    .map((file) => `/fonts/${file}`);

  const template = await readFile(`${projectDir}/scripts/sw.template.js`, "utf8");
  await writeFile(
    `${projectDir}/public/sw.js`,
    template
      // Not Next.js's build ID, which is the same for every build on Vercel.
      .replace("__CACHE_NAME__", () => JSON.stringify(`solarops-${randomUUID()}`))
      .replace("__PRECACHE__", () => JSON.stringify([...pages, ...assets, ...fonts])),
  );
  console.log(`Service worker: ${pages.length} pages and ${assets.length} assets available offline`);
}
