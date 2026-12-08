// Offline: guarda os arquivos do jogo. Com internet busca sempre a versão nova; sem internet usa a cópia guardada.
// Mude CACHE ao publicar mudanças.
const CACHE = "travessia-v6";
const RACAS = ["caramelo", "preto", "siames", "persa", "mainecoon", "sphynx", "tuxedo", "azul", "tricolor", "rajado", "bengal", "branco"];
const FILES = ["./", "index.html", "cats.js", "game.js", "render3d.js", "vendor/three.js", "manifest.webmanifest",
               "icon-192.png", "icon-512.png", "apple-touch-icon.png",
               "models/gatos.glb", "models/veiculos.glb", "models/cenario.glb",
               "models/low/gatos.glb", "models/low/veiculos.glb", "models/low/cenario.glb", ...RACAS.map((r) => `models/racas/${r}.png`)];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await Promise.race([
        fetch(e.request, { cache: "no-cache" }),
        new Promise((_, no) => setTimeout(() => no(new Error("lento")), 4000)),
      ]);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch {
      return (await c.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  })());
});
