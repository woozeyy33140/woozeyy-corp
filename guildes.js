// Répartition des personnages par joueur et par guilde.
const CLE = "airborn-guildes";
const LIGNE = 2;
const MAX_PERSOS = 6;
// Le tank de la chambre a droit à un personnage de plus dans la guilde principale
const maxPersos = (tank, guilde) => MAX_PERSOS + (tank && guilde === 0 ? 1 : 0);

let donnees = { joueurs: [] };

const cleDe = (date) => date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");

// Au changement de mois, garde une copie des fiches telles qu'elles étaient à la fin du mois précédent.
// Le bot Discord fait la même chose (logique.js), le premier des deux qui enregistre l'emporte.
const MAX_ARCHIVES = 24;
function cloturer(d) {
  const actuel = cleDe(new Date());
  if (d.mois >= actuel) return d;
  if (!d.mois) return { ...d, mois: actuel };
  const archives = Object.entries({ ...d.archives, [d.mois]: structuredClone(d.joueurs) }).sort(([a], [b]) => a.localeCompare(b));
  return { ...d, mois: actuel, archives: Object.fromEntries(archives.slice(-MAX_ARCHIVES)) };
}

function verifier(brut) {
  if (!brut || !Array.isArray(brut.joueurs)) throw new Error("format inconnu");
  const estMois = (cle) => /^\d{4}-(0[1-9]|1[0-2])$/.test(cle);
  return cloturer({
    joueurs: verifierJoueurs(brut.joueurs),
    ...(estMois(brut.mois) ? { mois: brut.mois } : {}),
    archives: Object.fromEntries(
      Object.entries(brut.archives || {}).filter(([cle, liste]) => estMois(cle) && Array.isArray(liste)).map(([cle, liste]) => [cle, verifierJoueurs(liste)])
    ),
  });
}

function verifierJoueurs(liste) {
  return liste.map((j) => {
      if (!j || typeof j.nom !== "string" || !j.nom.trim() || !Array.isArray(j.persos)) throw new Error("joueur invalide");
      return {
        nom: j.nom.trim().slice(0, 40),
        ...(j.tank === true ? { tank: true } : {}),
        ...(j.staff === true ? { staff: true } : {}),
        persos: GUILDES.map((_, g) => (Array.isArray(j.persos[g]) ? j.persos[g].map(String) : [])),
        // Montant payé pour chaque mois, par exemple { "2026-12": 450 }
        paiements: Object.fromEntries(
          Object.entries(j.paiements || {})
            .filter(([cle, montant]) => /^\d{4}-(0[1-9]|1[0-2])$/.test(cle) && Number(montant) > 0)
            .map(([cle, montant]) => [cle, Number(montant)])
        ),
      };
    });
}

const pieces = (valeur) => valeur.toLocaleString("fr-FR") + " p";
const contribution = (j) => GUILDES.reduce((t, g, i) => t + (j.persos[i].length ? g.tarif : 0), 0);
const simplifier = (texte) => texte.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

let vue = -1; // guilde affichée seule, ou -1 pour toutes

const debutMois = (ecart = 0, depuis = new Date()) => new Date(depuis.getFullYear(), depuis.getMonth() + ecart, 1);
let mois = debutMois(); // mois affiché
let moisActuel = cleDe(mois);
const cleMois = () => cleDe(mois);
const nomMois = (date = mois) => date.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
const estPasse = () => cleMois() < moisActuel;

// Fiches du mois affiché : l'archive la plus proche pour un mois passé, sinon les fiches actuelles
function fichesDuMois() {
  const cle = estPasse() && Object.keys(donnees.archives || {}).sort().find((c) => c >= cleMois());
  if (!cle) return donnees.joueurs;
  return donnees.archives[cle].map((a) => {
    // Un paiement en retard se coche sur la fiche actuelle du joueur, s'il est toujours là
    const actuel = donnees.joueurs.find((j) => j.nom === a.nom);
    return actuel ? { ...a, paiements: actuel.paiements } : a;
  });
}

// Premier mois pour lequel il existe des informations
const premierMois = () =>
  [moisActuel, donnees.mois, ...Object.keys(donnees.archives || {}), ...donnees.joueurs.flatMap((j) => Object.keys(j.paiements))].filter(Boolean).sort()[0];
const montantPaye = (j) => j.paiements[cleMois()] || 0;
const resteDu = (j) => Math.max(0, contribution(j) - montantPaye(j));

// Case à cocher pour le responsable, simple mention pour les visiteurs
function afficherPaiement(j, index) {
  const paye = montantPaye(j) > 0;
  const du = contribution(j) > 0;
  const texte = paye ? "Payé" : du ? "⏳ En attente" : "Rien à payer";
  const classe = paye ? "paiement paye" : du ? "paiement attente" : "paiement";
  if (!peutModifier()) return creer("span", texte, classe);

  const label = creer("label", "", classe);
  const coche = document.createElement("input");
  coche.type = "checkbox";
  coche.id = "paiement-" + index;
  coche.checked = paye;
  coche.disabled = !paye && contribution(j) === 0;
  coche.setAttribute("aria-label", j.nom + " a payé pour " + nomMois());
  coche.addEventListener("change", () => {
    if (coche.checked) j.paiements[cleMois()] = contribution(j);
    else delete j.paiements[cleMois()];
    enregistrer();
    afficher();
    const nouvelle = el(coche.id);
    if (nouvelle) nouvelle.focus();
  });
  label.append(coche, texte);
  return label;
}

const nombrePersos = (j) => j.persos.flat().length;
const TRIS = {
  nom: () => 0, // la liste est déjà classée par nom
  contribution: (a, b) => contribution(b) - contribution(a),
  persos: (a, b) => nombrePersos(b) - nombrePersos(a),
  paiement: (a, b) => (resteDu(b) > 0) - (resteDu(a) > 0),
};

function afficher() {
  const recherche = simplifier(el("recherche").value.trim());
  const trouve = (texte) => recherche !== "" && simplifier(texte).includes(recherche);
  const tous = fichesDuMois();
  const colonnes = GUILDES.map((_, i) => i).filter((i) => vue === -1 || vue === i);
  const visibles = tous
    .filter((j) => vue === -1 || j.persos[vue].length)
    .filter((j) => !recherche || trouve(j.nom) || colonnes.some((i) => j.persos[i].some(trouve)))
    // Le staff reste en haut, quel que soit le tri choisi
    .sort((a, b) => estStaff(b.nom) - estStaff(a.nom) || TRIS[el("tri").value](a, b));

  el("tableau").classList.toggle("une-guilde", vue !== -1);

  const entete = document.createElement("tr");
  entete.append(creer("th", "Joueur"));
  colonnes.forEach((i) => {
    const g = GUILDES[i];
    const th = creer("th", g.nom, "persos");
    th.append(creer("small", [g.note, pieces(g.tarif) + " par mois"].filter(Boolean).join(", ")));
    entete.append(th);
  });
  const titreContribution = creer("th", "Contribution", "total");
  titreContribution.append(creer("small", nomMois()));
  entete.append(titreContribution, creer("th", ""));
  entete.querySelectorAll("th").forEach((th) => (th.scope = "col"));
  el("colonnes").replaceChildren(entete);

  el("lignes").replaceChildren(
    ...visibles.map((j, index) => {
      const ligne = document.createElement("tr");
      const nom = creer("th", j.nom);
      nom.scope = "row";
      marquerStaff(nom, j.nom);
      if (nom.classList.contains("staff")) ligne.className = "ligne-staff";
      ligne.append(nom);

      colonnes.forEach((g) => {
        const liste = j.persos[g];
        const td = creer("td", liste.length ? "" : "Aucun perso", liste.length ? "persos" : "persos sans-perso");
        if (liste.length) {
          const ul = creer("ul", "");
          liste.forEach((p) => {
            const li = document.createElement("li");
            li.append(creer(trouve(p) ? "mark" : "span", p));
            ul.append(li);
          });
          const max = maxPersos(j.tank, g);
          const surplus = liste.length - max;
          const etat = creer("div", "", "remplissage");
          const jauge = creer("span", "", "jauge niveau-" + Math.min(6, Math.max(1, Math.round((liste.length * 6) / max))));
          jauge.setAttribute("aria-hidden", "true");
          for (let i = 0; i < max; i++) jauge.append(creer("i", "", i < liste.length ? "plein" : ""));
          etat.append(jauge, creer("small", liste.length + "/" + max + (surplus > 0 ? " : " + surplus + " en trop" : ""), surplus > 0 ? "alerte" : ""));
          td.append(etat, ul);
        }
        ligne.append(td);
      });

      const bouton = creer("button", "Modifier");
      bouton.type = "button";
      bouton.hidden = !peutModifier() || estPasse();
      bouton.setAttribute("aria-label", "Modifier " + j.nom);
      bouton.addEventListener("click", () => ouvrirFiche(j));
      const fin = document.createElement("td");
      fin.append(bouton);
      const utilisees = j.persos.filter((liste) => liste.length).length;
      const due = creer("td", pieces(contribution(j)), "total");
      due.append(creer("small", utilisees + (utilisees > 1 ? " guildes" : " guilde")), afficherPaiement(j, index));
      if (montantPaye(j) && resteDu(j)) due.append(creer("small", "Reste " + pieces(resteDu(j)), "alerte"));
      ligne.append(due, fin);
      return ligne;
    })
  );

  // Les totaux portent toujours sur tous les joueurs, même pendant une recherche
  const pied = document.createElement("tr");
  const titre = creer("th", "Total");
  titre.scope = "row";
  pied.append(titre);
  colonnes.forEach((i) => {
    const g = GUILDES[i];
    const inscrits = tous.filter((j) => j.persos[i].length);
    const persos = inscrits.reduce((t, j) => t + j.persos[i].length, 0);
    const td = creer("td", persos + " persos", "persos");
    td.append(creer("small", pieces(inscrits.length * g.tarif) + " par mois"));
    pied.append(td);
  });
  const total = tous.reduce((t, j) => t + contribution(j), 0);
  const recu = tous.reduce((t, j) => t + montantPaye(j), 0);
  const totalDu = creer("td", pieces(total), "total");
  totalDu.append(creer("small", pieces(recu) + " reçus"));
  pied.append(totalDu, creer("td", ""));
  el("totaux").replaceChildren(pied);

  el("total-joueurs").textContent = tous.length;
  el("total-persos").textContent = tous.reduce((t, j) => t + j.persos.flat().length, 0);
  el("total-contribution").textContent = pieces(total);
  el("total-payes").textContent = tous.filter((j) => montantPaye(j)).length + " sur " + tous.length;
  el("mois").textContent = nomMois();

  el("tableau").hidden = !charge || visibles.length === 0;
  el("resume").hidden = !charge;
  el("vide").hidden = !charge || visibles.length > 0;
  el("vide").textContent = recherche || vue !== -1 ? "Aucun joueur ni personnage ne correspond." : "Aucun joueur pour l'instant.";
  afficherAcces(["ajouter", "importer-discord"]);

  // Un mois passé se consulte : seuls ses paiements peuvent encore être cochés
  if (estPasse()) ["ajouter", "importer-discord"].forEach((id) => (el(id).hidden = true));
  const precedent = debutMois(-1);
  el("mois-moins").disabled = cleMois() <= premierMois();
  el("voir-mois").hidden = !charge || (!estPasse() && cleDe(precedent) < premierMois());
  el("voir-mois").textContent = estPasse() ? "Revenir à " + nomMois(debutMois()) : "Voir " + nomMois(precedent);
  el("note-mois").hidden = !charge || !estPasse();
  el("note-mois").textContent = "Fiches de " + nomMois() + ", telles qu'elles étaient à la fin du mois.";
}

// Le 1er du mois, une page restée ouverte passe seule au nouveau mois
function verifierMois() {
  const nouveau = cleDe(new Date());
  if (nouveau === moisActuel) return;
  const suivait = cleMois() === moisActuel;
  moisActuel = nouveau;
  if (charge) donnees = cloturer(donnees);
  if (suivait) mois = debutMois();
  afficher();
}
setInterval(verifierMois, 20000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) verifierMois(); });

let enCours = null; // joueur ouvert dans la fiche, ou null pour un nouveau

function ouvrirFiche(j) {
  enCours = j;
  el("fiche-titre").textContent = j ? "Modifier " + j.nom : "Ajouter un joueur";
  el("fiche-nom").value = j ? j.nom : "";
  GUILDES.forEach((_, i) => (el("fiche-guilde-" + i).value = j ? j.persos[i].join(" / ") : ""));
  el("fiche-tank").checked = Boolean(j && j.tank);
  el("fiche-staff").checked = Boolean(j && j.staff);
  el("fiche-erreur").textContent = "";
  el("fiche-retirer").hidden = !j;
  el("fiche").showModal();
}

GUILDES.forEach((g, i) => {
  const label = creer("label", "Guilde " + (i + 1) + " : " + g.nom);
  label.htmlFor = "fiche-guilde-" + i;
  const zone = document.createElement("textarea");
  zone.id = label.htmlFor;
  zone.rows = 2;
  zone.setAttribute("aria-describedby", "fiche-aide");
  el("fiche-guildes").append(label, zone);
});

el("filtre").append(new Option("Toutes les guildes", -1), ...GUILDES.map((g, i) => new Option(g.nom, i)));
el("filtre").addEventListener("change", () => { vue = Number(el("filtre").value); afficher(); });

const changerMois = (ecart) => {
  mois = new Date(mois.getFullYear(), mois.getMonth() + ecart, 1);
  afficher();
};
el("voir-mois").addEventListener("click", () => { mois = debutMois(estPasse() ? 0 : -1); afficher(); });
el("mois-moins").addEventListener("click", () => changerMois(-1));
el("mois-plus").addEventListener("click", () => changerMois(1));
el("tri").addEventListener("change", afficher);
el("ajouter").addEventListener("click", () => ouvrirFiche(null));
el("recherche").addEventListener("input", afficher);
el("fiche-annuler").addEventListener("click", () => el("fiche").close());

el("fiche-formulaire").addEventListener("submit", (evenement) => {
  evenement.preventDefault();
  const nom = el("fiche-nom").value.trim();
  const persos = GUILDES.map((_, i) => decouper(el("fiche-guilde-" + i).value));
  const autres = donnees.joueurs.filter((j) => j !== enCours);
  const refuser = (texte) => (el("fiche-erreur").textContent = texte);

  if (!nom) return refuser("Indiquez le nom du joueur.");
  if (autres.some((j) => j.nom.toLowerCase() === nom.toLowerCase())) return refuser(nom + " est déjà dans la liste.");

  // Un personnage ne peut être que dans une seule guilde
  const pris = new Map(autres.flatMap((j) => j.persos.flat().map((p) => [p.toLowerCase(), j.nom])));
  for (const p of persos.flat()) {
    if (pris.has(p.toLowerCase())) return refuser(p + " est déjà inscrit chez " + pris.get(p.toLowerCase()) + ".");
    pris.set(p.toLowerCase(), nom);
  }
  const tank = el("fiche-tank").checked;
  const pleine = persos.findIndex((liste, g) => liste.length > maxPersos(tank, g));
  if (pleine !== -1) return refuser(GUILDES[pleine].nom + " : " + persos[pleine].length + " personnages, le maximum est " + maxPersos(tank, pleine) + ".");

  donnees.joueurs = [...autres, { nom, ...(tank ? { tank } : {}), ...(el("fiche-staff").checked ? { staff: true } : {}), persos, paiements: enCours ? enCours.paiements : {} }].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  el("fiche").close();
  el("message").textContent = nom + " a été enregistré.";
  enregistrer();
  afficher();
});

el("fiche-retirer").addEventListener("click", () => {
  if (!confirm("Retirer " + enCours.nom + ", ses personnages et ses paiements ?")) return;
  donnees.joueurs = donnees.joueurs.filter((j) => j !== enCours);
  el("fiche").close();
  el("message").textContent = enCours.nom + " a été retiré.";
  enregistrer();
  afficher();
});

listeJoueurs = () => donnees.joueurs;
demarrer();
