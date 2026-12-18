// Enregistrement, sauvegarde et connexion.
// Chaque page (guildes.js, chambre.js) définit : CLE, LIGNE, donnees, verifier() et afficher(), puis appelle demarrer().
const el = (id) => document.getElementById(id);

// Staff (pseudos en rouge) et stratégie : gardés dans Supabase, ligne 3, pour ne pas être lisibles dans le code
let prive = {};
const estStaff = (nom) => (Array.isArray(prive.staff) ? prive.staff : []).some((s) => s.toLowerCase() === nom.toLowerCase());

function marquerStaff(cellule, nom) {
  if (!estStaff(nom)) return;
  cellule.classList.add("staff");
  const mention = document.createElement("small");
  mention.textContent = "Staff";
  cellule.append(mention);
}

// En ligne (Supabase configuré) : lecture après connexion, modification par le responsable seulement.
// Sinon : tout est enregistré dans ce navigateur.
// Ces contrôles ne servent qu'à l'affichage : les vrais droits sont dans airborn-supabase.sql.
const enLigne = Boolean(SUPABASE_URL && SUPABASE_CLE);
let session = null;
let responsable = false;
let charge = !enLigne;
let envois = Promise.resolve();
let version = null; // numéro de la version affichée, augmenté par Supabase à chaque modification
let generation = 0; // change à chaque rechargement des données
let apresChargement = () => {}; // chambre.js y ajoute le chargement des joueurs
const peutModifier = () => charge && (!enLigne || (session !== null && responsable));

async function appeler(chemin, options = {}) {
  const reponse = await fetch(SUPABASE_URL.replace(/\/+$/, "") + chemin, {
    ...options,
    headers: { apikey: SUPABASE_CLE, "Content-Type": "application/json", ...options.headers },
  });
  if (!reponse.ok) {
    const erreur = new Error("Réponse " + reponse.status);
    erreur.statut = reponse.status;
    throw erreur;
  }
  return reponse.json();
}

async function ouvrirSession(type, corps) {
  const r = await appeler("/auth/v1/token?grant_type=" + type, { method: "POST", body: JSON.stringify(corps) });
  return { acces: r.access_token, renouvellement: r.refresh_token, expire: Date.now() + (r.expires_in || 0) * 1000 };
}

// On se connecte avec un identifiant. Supabase demande une adresse : « woozeyy » devient « woozeyy@nbh.invalid ».
// « .invalid » est réservé et n'appartient à personne : aucun mail de réinitialisation ne peut être intercepté.
const adresseDe = (identifiant) => (identifiant.includes("@") ? identifiant : identifiant.toLowerCase() + "@nbh.invalid");

// La connexion est gardée dans ce navigateur (jamais le mot de passe), pour les deux pages et après un rechargement
const CLE_SESSION = "nbh-session";

function garderSession(nouvelle) {
  session = nouvelle;
  try {
    if (nouvelle) localStorage.setItem(CLE_SESSION, JSON.stringify(nouvelle));
    else localStorage.removeItem(CLE_SESSION);
  } catch (erreur) {
    // Stockage bloqué : la connexion dure jusqu'au prochain rechargement
  }
}

function lireSession() {
  try {
    const gardee = JSON.parse(localStorage.getItem(CLE_SESSION));
    return gardee && gardee.acces && gardee.renouvellement ? gardee : null;
  } catch (erreur) {
    return null;
  }
}

async function renouvelerSession() {
  // L'autre page a pu renouveler la connexion entre-temps : on part de la plus récente
  const actuelle = lireSession() || session;
  try {
    garderSession(await ouvrirSession("refresh_token", { refresh_token: actuelle.renouvellement }));
  } catch (erreur) {
    if (erreur.statut >= 400 && erreur.statut < 500 && erreur.statut !== 429) garderSession(null);
    throw erreur;
  }
}

async function reprendreSession() {
  const gardee = lireSession();
  if (!gardee) return;
  if (gardee.expire > Date.now() + 60000) {
    session = gardee;
    return;
  }
  try {
    await renouvelerSession();
  } catch (erreur) {
    // Session refusée : le formulaire de connexion s'affiche. Sinon (réseau coupé), on la garde pour plus tard.
    if (lireSession()) session = gardee;
  }
}

// Lien de la guilde : « …/index.html#acces=CODE » ouvre le site en lecture seule, sans rien taper.
// Le code n'est pas dans ce fichier : c'est le mot de passe du compte « membre ». Le changer dans Supabase annule l'ancien lien.
const LIEN = "#acces=";
let lienRefuse = "";
async function ouvrirParLien() {
  if (!location.hash.startsWith(LIEN)) return;
  const code = location.hash.slice(LIEN.length);
  history.replaceState(null, "", location.pathname + location.search); // le code ne reste pas affiché dans l'adresse
  if (session) return; // déjà connecté, par exemple le responsable
  try {
    garderSession(await ouvrirSession("password", { email: adresseDe("membre"), password: code }));
  } catch (erreur) {
    lienRefuse = erreur.statut === 400 ? "Ce lien n'est plus valable. Demandez le nouveau lien à votre guilde." : "Connexion impossible pour le moment. Rouvrez le lien dans un instant.";
  }
}
// Lien ouvert alors que la page est déjà affichée
window.addEventListener("hashchange", () => { if (location.hash.startsWith(LIEN)) location.reload(); });

async function appelerConnecte(chemin, options = {}) {
  const lancer = () => {
    if (!session) throw new Error("non connecté");
    return appeler(chemin, { ...options, headers: { ...options.headers, Authorization: "Bearer " + session.acces } });
  };
  try {
    return await lancer();
  } catch (erreur) {
    if (erreur.statut !== 401) throw erreur;
    // La connexion expire au bout d'un moment : on la renouvelle une fois
    await renouvelerSession();
    return lancer();
  }
}

async function charger() {
  const recues = await appelerConnecte("/rest/v1/suivi?id=in.(" + LIGNE + ",3)&select=id,donnees,version", { cache: "no-store" });
  const lignes = recues.filter((l) => l.id === LIGNE);
  if (!lignes.length) throw new Error("données absentes");
  prive = (recues.find((l) => l.id === 3) || { donnees: {} }).donnees;
  // Supabase indique si ce compte est celui du responsable. Sans réponse, la page reste en lecture seule.
  responsable = await appelerConnecte("/rest/v1/rpc/est_responsable", { method: "POST", body: "{}" }).then((r) => r === true, () => false);
  // Une ligne encore vide ({}) garde les données de départ de la page
  if (Object.keys(lignes[0].donnees).length) donnees = verifier(lignes[0].donnees);
  version = lignes[0].version;
  generation++;
  charge = true;
}

// Les données ont changé ailleurs (bot Discord, autre appareil) : on ne les écrase pas
function conflit() {
  const erreur = new Error("données modifiées ailleurs");
  erreur.conflit = true;
  return erreur;
}

// Actualise la page quand le bot ou un autre appareil a modifié les données
async function actualiser() {
  const versions = await appelerConnecte("/rest/v1/suivi?select=id,version&order=id", { cache: "no-store" });
  const actuelles = JSON.stringify(versions);
  const change = versionsVues !== null && actuelles !== versionsVues;
  const ligne = versions.find((l) => l.id === LIGNE);
  if (change || (ligne && ligne.version !== version)) {
    await charger();
    afficher();
    apresChargement();
  }
  versionsVues = actuelles;
}

let versionsVues = null;
const enSaisie = () => {
  const regles = el("regles-texte");
  return Boolean(
    document.querySelector("dialog[open]") ||
    (document.activeElement && document.activeElement.matches("input:not([type=checkbox], #recherche), select:not(#filtre, #tri), textarea")) ||
    (regles && regles.value.trim() !== donnees.regles)
  );
};
if (enLigne) {
  setInterval(() => {
    if (!session || !charge || document.hidden || enSaisie()) return;
    envois = envois.then(() => (enSaisie() ? null : actualiser())).catch(() => {});
  }, 20000);
}

async function envoyer(corps, generationDepart) {
  if (generationDepart !== generation) throw conflit();
  const lignes = await appelerConnecte("/rest/v1/suivi?id=eq." + LIGNE + "&version=eq." + version + "&select=version", {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: corps,
  });
  // Liste vide : la version a changé entre-temps, ou le compte n'a pas le droit de modifier
  if (!lignes.length) {
    await charger();
    apresChargement();
    throw conflit();
  }
  version = lignes[0].version;
}

function enregistrer() {
  if (enLigne) {
    // Les envois se suivent dans l'ordre, pour que le dernier état gagne toujours
    const corps = JSON.stringify({ donnees });
    const generationDepart = generation;
    el("message").textContent = "Enregistrement…";
    envois = envois
      .then(() => envoyer(corps, generationDepart))
      .then(() => { el("message").textContent = "Modifications enregistrées en ligne."; })
      .catch((erreur) => { el("message").textContent = erreur.conflit
        ? "Les données ont été modifiées ailleurs entre-temps. La page est maintenant à jour : refaites votre dernière modification."
        : "La dernière modification n'a pas été enregistrée en ligne. Vérifiez votre connexion et votre compte, puis recommencez."; afficher(); });
    return;
  }
  try {
    localStorage.setItem(CLE, JSON.stringify(donnees));
  } catch (erreur) {
    el("message").textContent = "Enregistrement impossible dans ce navigateur. Téléchargez une sauvegarde avant de fermer la page.";
  }
}

// Masque les commandes de modification pour les visiteurs
function afficherAcces(ids) {
  // Avant la connexion, seul le formulaire est affiché
  document.body.classList.toggle("verrouille", enLigne && session === null);
  [...ids, "sauvegarde"].forEach((id) => (el(id).hidden = !peutModifier()));
  el("connexion").hidden = !enLigne || session !== null;
  el("deconnexion").hidden = session === null || !charge;
  // Les membres entrés par le lien n'ont pas à se déconnecter : le bouton sert au responsable pour prendre la main
  el("deconnexion").textContent = responsable ? "Se déconnecter" : "Accès responsable";
}

el("exporter").addEventListener("click", () => {
  const lien = document.createElement("a");
  const url = URL.createObjectURL(new Blob([JSON.stringify(donnees, null, 2)], { type: "application/json" }));
  lien.href = url;
  lien.download = CLE + ".json";
  lien.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

el("importer").addEventListener("click", () => el("fichier").click());
el("fichier").addEventListener("change", async () => {
  const fichier = el("fichier").files[0];
  el("fichier").value = "";
  if (!fichier) return;
  try {
    const nouvelles = verifier(JSON.parse(await fichier.text()));
    if (!confirm("Remplacer les données actuelles par cette sauvegarde ?")) return;
    donnees = nouvelles;
    el("message").textContent = "Sauvegarde restaurée.";
    enregistrer();
    afficher();
  } catch (erreur) {
    el("message").textContent = "Ce fichier n'est pas une sauvegarde valide pour cette page. Rien n'a changé.";
  }
});

el("connexion").addEventListener("submit", async (evenement) => {
  evenement.preventDefault();
  el("message").textContent = "Connexion…";
  try {
    garderSession(await ouvrirSession("password", { email: adresseDe(el("identifiant").value.trim()), password: el("mot-de-passe").value }));
    await charger(); // repart de la version en ligne la plus récente
    el("message").textContent = responsable ? "Vous êtes connecté. Vous pouvez modifier la page." : "Vous êtes connecté en lecture seule.";
    apresChargement();
  } catch (erreur) {
    garderSession(null);
    el("message").textContent = erreur.statut === 400 ? "Identifiant ou mot de passe incorrect." : "Connexion impossible pour le moment. Réessayez.";
  }
  el("mot-de-passe").value = "";
  afficher();
});

el("deconnexion").addEventListener("click", async () => {
  if (!responsable && !confirm("Réservé au responsable de la guilde. Si vous continuez, il faudra rouvrir le lien de la guilde pour revoir les données. Continuer ?")) return;
  await envois;
  if (session) {
    // keepalive : la demande part même si la page se recharge
    appeler("/auth/v1/logout?scope=local", { method: "POST", keepalive: true, headers: { Authorization: "Bearer " + session.acces } }).catch(() => {});
  }
  garderSession(null);
  location.reload(); // retire les données de la page
});

function demarrer() {
  if (enLigne) {
    el("texte-sauvegarde").textContent = "Les données sont enregistrées en ligne et visibles par les membres connectés. Une sauvegarde reste utile en cas d'erreur.";
    const connexionRequise = "Ouvrez le lien de la guilde pour voir les données. Le formulaire est réservé au responsable.";
    el("message").textContent = "Chargement…";
    reprendreSession()
      .then(ouvrirParLien)
      .then(async () => {
        if (session) await charger();
        el("message").textContent = session ? "" : lienRefuse || connexionRequise;
        if (session) apresChargement();
      })
      .catch(() => { el("message").textContent = session ? "Les données n'ont pas pu être chargées. Réessayez dans un moment." : connexionRequise; })
      .then(afficher);
    return;
  }
  try {
    const enregistre = localStorage.getItem(CLE);
    if (enregistre) donnees = verifier(JSON.parse(enregistre));
  } catch (erreur) {
    el("message").textContent = "Les données enregistrées n'ont pas pu être lues. Restaurez une sauvegarde si vous en avez une.";
  }
  afficher();
  apresChargement();
}
