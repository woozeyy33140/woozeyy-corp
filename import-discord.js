// Import des listes de personnages copiées depuis Discord.
// Lit les lignes « Guilde 1 = pseudo1 / pseudo2 », montre les changements, puis applique après validation.
const NOUVEAU = "*nouveau*";
const cleNom = (nom) => simplifier(nom.trim());

function lireDiscord(texte) {
  const lignes = texte.replace(/[\u200b-\u200f\u2060\ufeff]/g, "").split(/\r?\n/);
  // « Nueve | [BUNG],  » devient « Nueve »
  const nettoyer = (nom) => nom.split("[")[0].replace(/[\s|,]+$/, "").trim().slice(0, 40);
  const messages = [];
  let courant = null;

  lignes.forEach((ligne, i) => {
    // En-tête d'un message : « Pseudo — 14/12/2026 20:47 » ou « Pseudo — Hier à 22:35 »
    const entete = ligne.match(/^(.*?)\s*—\s*[^—]*\d{1,2}:\d{2}\s*$/);
    if (entete) {
      let auteur = nettoyer(entete[1]);
      // Discord met parfois le pseudo sur la ligne au-dessus
      for (let k = i - 1; !auteur && k >= Math.max(0, i - 4); k--) auteur = nettoyer(lignes[k]);
      courant = { auteur, listes: {} };
      messages.push(courant);
      return;
    }

    const guilde = ligne.match(/^\s*guilde\s*([1-3])\s*[:=]\s*(.*)$/i);
    if (!guilde) return;
    const contenu = guilde[2].replace(/\((modifié|edited)\)/gi, "");
    // Ignore les lignes d'explication : « 6 persos = 150p / mois », « pseudo1; pseudo2 »
    if (/\d+\s*persos?\b|\bpseudo\s*\d/i.test(contenu)) return;
    if (!courant) messages.push((courant = { auteur: "", listes: {} }));
    const numero = guilde[1] - 1;
    // Une deuxième ligne pour la même guilde est l'aperçu du fil : on garde la première
    if (courant.listes[numero]) return;
    const vus = new Set();
    courant.listes[numero] = decouper(contenu).filter((p) => !vus.has(cleNom(p)) && vus.add(cleNom(p)));
  });

  // Si un joueur a plusieurs messages, le plus récent (le plus bas) l'emporte
  const parAuteur = new Map();
  messages.filter((m) => Object.keys(m.listes).length).forEach((m, i) => {
    const cle = m.auteur ? cleNom(m.auteur) : "?" + i;
    const existant = parAuteur.get(cle);
    if (existant) Object.assign(existant.listes, m.listes);
    else parAuteur.set(cle, m);
  });
  return [...parAuteur.values()];
}

// « Niwa au goulag » correspond au joueur « Niwa »
function trouverJoueur(auteur) {
  if (!auteur) return "";
  const cle = cleNom(auteur);
  const exact = donnees.joueurs.find((j) => cleNom(j.nom) === cle);
  const debut = donnees.joueurs.filter((j) => cle.startsWith(cleNom(j.nom) + " ")).sort((a, b) => b.nom.length - a.nom.length)[0];
  return (exact || debut || { nom: NOUVEAU }).nom;
}

const memesPersos = (a, b) => a.length === b.length && a.every((p) => b.some((q) => cleNom(p) === cleNom(q)));
const sansCeux = (a, b) => a.filter((p) => !b.some((q) => cleNom(p) === cleNom(q)));

let imports = [];

const cibleDe = (e) => (e.cible === NOUVEAU ? e.auteur : e.cible);
const actuelDe = (e) => donnees.joueurs.find((j) => j.nom === cibleDe(e)) || { nom: cibleDe(e), persos: GUILDES.map(() => []), paiements: {} };
const nouveauxPersos = (e) => actuelDe(e).persos.map((liste, g) => (e.listes[g] && !memesPersos(e.listes[g], liste) ? e.listes[g] : liste));
const aChange = (e) => !cibleDe(e) || e.cible === NOUVEAU || nouveauxPersos(e).some((liste, g) => !memesPersos(liste, actuelDe(e).persos[g]));

function resultatImport() {
  const resultat = donnees.joueurs.map((j) => ({ ...j }));
  for (const e of imports.filter((x) => x.inclus && cibleDe(x) && aChange(x))) {
    const nom = cibleDe(e);
    const persos = nouveauxPersos(e);
    const existant = resultat.find((j) => j.nom === nom);
    if (existant) existant.persos = persos;
    else resultat.push({ nom, persos, paiements: {} });
  }
  return resultat.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

// Un personnage ne peut être inscrit qu'une fois
function doublons(joueurs) {
  const pris = new Map();
  const erreurs = [];
  for (const j of joueurs) {
    for (const p of j.persos.flat()) {
      const cle = cleNom(p);
      if (pris.has(cle)) erreurs.push(p + " est inscrit deux fois : chez " + pris.get(cle) + " et chez " + j.nom + ".");
      else pris.set(cle, j.nom);
    }
  }
  return erreurs;
}

function afficherImport() {
  const modifies = imports.filter((e) => aChange(e) || e.choisi);
  const inchanges = imports.filter((e) => !modifies.includes(e));
  const zone = el("import-apercu");
  zone.replaceChildren();

  modifies.forEach((e, i) => {
    const bloc = creer("div", "", "import-joueur");
    const ligne = creer("div", "", "import-entete");

    const label = creer("label", "", "paiement");
    const coche = document.createElement("input");
    coche.type = "checkbox";
    coche.checked = e.inclus;
    coche.id = "import-inclus-" + i;
    coche.addEventListener("change", () => { e.inclus = coche.checked; afficherImport(); el(coche.id).focus(); });
    label.append(coche, e.auteur || "Message sans pseudo");

    const choix = document.createElement("select");
    choix.id = "import-cible-" + i;
    choix.setAttribute("aria-label", "Joueur du site pour " + (e.auteur || "ce message"));
    choix.append(new Option("Choisir le joueur…", ""));
    if (e.auteur) choix.append(new Option("Nouveau joueur : " + e.auteur, NOUVEAU));
    choix.append(...donnees.joueurs.map((j) => new Option(j.nom, j.nom)));
    choix.value = e.cible;
    choix.addEventListener("change", () => { e.cible = choix.value; e.choisi = true; afficherImport(); el(choix.id).focus(); });
    ligne.append(label, choix);
    bloc.append(ligne);

    if (cibleDe(e)) {
      const avant = actuelDe(e).persos;
      nouveauxPersos(e).forEach((liste, g) => {
        const ajouts = sansCeux(liste, avant[g]);
        const retraits = sansCeux(avant[g], liste);
        if (!ajouts.length && !retraits.length) return;
        const p = creer("p", GUILDES[g].nom + " : ");
        if (ajouts.length) p.append(creer("span", "ajout de " + ajouts.join(", "), "ajout"));
        if (ajouts.length && retraits.length) p.append(" ; ");
        if (retraits.length) p.append(creer("span", "retrait de " + retraits.join(", "), "alerte"));
        bloc.append(p);
        const max = maxPersos(actuelDe(e).tank, g);
        if (liste.length > max) bloc.append(creer("p", liste.length + " personnages au lieu de " + max + " au maximum.", "alerte"));
      });
      if (!aChange(e)) bloc.append(creer("p", "Aucun changement pour ce joueur."));
    } else {
      bloc.append(creer("p", "Choisissez à quel joueur correspond ce message."));
    }
    zone.append(bloc);
  });

  if (inchanges.length) zone.append(creer("p", "Déjà à jour : " + inchanges.map((e) => cibleDe(e)).join(", ") + ".", "import-note"));

  const actifs = modifies.filter((e) => e.inclus);
  const erreurs = doublons(resultatImport());
  if (actifs.some((e) => !cibleDe(e))) erreurs.push("Un message n'a pas de joueur : choisissez-le ou décochez le message.");
  el("import-erreur").textContent = erreurs.join(" ");
  el("import-appliquer").hidden = !modifies.length;
  el("import-appliquer").disabled = erreurs.length > 0 || !actifs.some((e) => cibleDe(e) && aChange(e));
}

el("importer-discord").addEventListener("click", () => {
  imports = [];
  el("import-texte").value = "";
  el("import-apercu").replaceChildren();
  el("import-erreur").textContent = "";
  el("import-appliquer").hidden = true;
  el("import-fenetre").showModal();
});

el("import-fermer").addEventListener("click", () => el("import-fenetre").close());

// Modifier le texte annule l'aperçu précédent
el("import-texte").addEventListener("input", () => {
  imports = [];
  el("import-apercu").replaceChildren();
  el("import-erreur").textContent = "";
  el("import-appliquer").hidden = true;
});

el("import-formulaire").addEventListener("submit", (evenement) => {
  evenement.preventDefault();
  imports = lireDiscord(el("import-texte").value).map((m) => ({ ...m, cible: trouverJoueur(m.auteur), inclus: true }));
  if (!imports.length) {
    el("import-apercu").replaceChildren();
    el("import-appliquer").hidden = true;
    el("import-erreur").textContent = "Aucune liste trouvée. Chaque ligne doit ressembler à « Guilde 1 = pseudo1 / pseudo2 ».";
    return;
  }
  afficherImport();
});

el("import-appliquer").addEventListener("click", () => {
  const nombre = new Set(imports.filter((e) => e.inclus && cibleDe(e) && aChange(e)).map(cibleDe)).size;
  donnees.joueurs = resultatImport();
  el("import-fenetre").close();
  el("message").textContent = nombre + (nombre > 1 ? " joueurs mis à jour." : " joueur mis à jour.");
  enregistrer();
  afficher();
});
