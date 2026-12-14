// Craque IA — service worker mínimo.
// Só guarda a tela "sem conexão" e o ícone. Jogos, odds, análises e chamadas
// de API sempre vêm da internet, para nunca mostrar dados velhos.
const CACHE = "craque-ia-offline-v2";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, "/icon-192.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  // Só intercepta a abertura de páginas; todo o resto segue direto para a rede.
  if (req.mode !== "navigate") return;
  // Sempre a página publicada mais nova (sem cache do navegador), para os apps instalados atualizarem.
  event.respondWith(fetch(req, { cache: "no-store" }).catch(() => caches.match(OFFLINE_URL)));
});
