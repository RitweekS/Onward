import { readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : join(dir, e.name),
      ),
    )
  ).flat();
}
const assets = (await walk(".next/static"))
  .filter((f) => !f.endsWith(".map"))
  .map((f) => "/_next/static/" + f.slice(".next/static/".length));
const cache = "onward-" + Date.now();
await writeFile(
  "public/sw.js",
  `const CACHE=${JSON.stringify(cache)};const ASSETS=${JSON.stringify(["/offline", "/icon.svg", "/icon-192.png", "/icon-512.png", "/manifest.webmanifest", ...assets])};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('onward-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const url=new URL(e.request.url);if(e.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.pathname.startsWith('/auth/')||url.pathname==='/login')return;
if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('/offline').then(r=>r||Response.error())));return;}
if(url.pathname.startsWith('/_next/static/')||ASSETS.includes(url.pathname))e.respondWith(caches.open(CACHE).then(async c=>await c.match(e.request)||fetch(e.request)));});`,
);
console.log(
  "Offline worker generated. Only public assets and the account-neutral offline shell are cached.",
);
