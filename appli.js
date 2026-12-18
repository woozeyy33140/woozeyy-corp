// Installation du site comme une appli, sur téléphone et ordinateur.
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => {
    // Le site fonctionne normalement même sans la partie appli
  });
}

// Le bouton n'apparaît que si le navigateur propose l'installation (Chrome, Edge, Android).
// Sur iPhone : Safari > Partager > Sur l'écran d'accueil.
let installation = null;
const boutonInstaller = document.getElementById("installer");

window.addEventListener("beforeinstallprompt", (evenement) => {
  evenement.preventDefault();
  installation = evenement;
  boutonInstaller.hidden = false;
});

boutonInstaller.addEventListener("click", () => {
  if (!installation) return;
  installation.prompt();
  installation = null;
  boutonInstaller.hidden = true;
});

window.addEventListener("appinstalled", () => {
  boutonInstaller.hidden = true;
});
