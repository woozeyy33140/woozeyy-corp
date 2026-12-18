// Permet d'installer le site comme une appli et de l'ouvrir sans réseau.
// Le réseau passe toujours en premier : la copie gardée ne sert que hors connexion.
// Les données (Supabase) ne sont jamais gardées ici.
const CACHE = "nbh-appli-1";
const FICHIERS = [
  "./", "index.html", "chambre.html", "style.css", "airborn-config.js", "commun.js", "stockage.js",
  "guildes.js", "import-discord.js", "chambre.js", "appli.js", "logo-nbh.jpg", "manifest.webmanifest", "icone-192.png",
];

self.addEventListener("install", (evenement) => {
  evenement.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (evenement) => {
  evenement.waitUntil(
    caches.keys()
      .then((noms) => Promise.all(noms.filter((n) => n.startsWith("nbh-appli-") && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evenement) => {
  const url = new URL(evenement.request.url);
  if (evenement.request.method !== "GET" || url.origin !== self.location.origin) return;
  // Sans le "?v=", chaque fichier n'est gardé qu'une fois
  const cle = url.origin + url.pathname;
  evenement.respondWith(
    fetch(evenement.request)
      .then((reponse) => {
        if (reponse.ok) {
          const copie = reponse.clone();
          evenement.waitUntil(caches.open(CACHE).then((cache) => cache.put(cle, copie)));
        }
        return reponse;
      })
      .catch(async () => (await caches.match(cle)) || Response.error())
  );
});
