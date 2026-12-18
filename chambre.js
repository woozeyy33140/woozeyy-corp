// Organisation de la chambre de guilde : composition, présences, planning, objets et règles.
const CLE = "nbh-chambre";
const LIGNE = 1;

// Soirées : mercredi (3) et dimanche (0), à 21 h. Après 23 h, on passe à la suivante.
const JOURS = [3, 0];
const HEURE = 21;
const HEURE_FIN = 23;

const ROLES = ["Tank", "Soin", "DPS", "Buff", "Autre"];
// Postes du schéma, avec leur position sur la map en % (gauche, haut)
const POSTES = {
  A: [90, 18], B: [62, 5], C: [38, 5], D: [10, 18], E: [10, 47], F: [10, 76],
  G: [38, 91], H: [62, 91], I: [90, 76], J: [90, 47], K: [69, 48],
  1: [69, 25], 2: [69, 71], 3: [32, 71], 4: [32, 25],
};
const STATUTS = { attente: "En attente", present: "Présent", absent: "Absent" };

const donneesVides = () => ({ seances: {}, acces: [], mouvements: [], regles: "" });
let donnees = donneesVides();
let joueurs = []; // remplacée par la liste de la page NewBornHorizon
let categorie = "composition";

function verifier(brut) {
  // La ligne en ligne contenait l'ancien suivi des paiements, resté vide
  if (brut && Array.isArray(brut.membres) && !brut.membres.length) return donneesVides();
  if (!brut || typeof brut.seances !== "object" || !brut.seances || !Array.isArray(brut.mouvements)) throw new Error("format inconnu");

  const texte = (v, max) => String(v ?? "").trim().slice(0, max);
  const seances = {};
  for (const [cle, s] of Object.entries(brut.seances)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cle) || !s) continue;
    seances[cle] = {
      groupes: (Array.isArray(s.groupes) ? s.groupes : []).map((g) =>
        (Array.isArray(g) ? g : []).filter((m) => m && m.perso).map((m) => ({
          perso: texte(m.perso, 40),
          joueur: texte(m.joueur, 40),
          role: ROLES.includes(m.role) ? m.role : "Autre",
          confirme: Boolean(m.confirme),
          poste: Object.hasOwn(POSTES, m.poste) ? String(m.poste) : "",
        }))
      ),
      presences: Object.fromEntries(Object.entries(s.presences || {}).filter(([, v]) => v === "present" || v === "absent")),
    };
  }
  return {
    seances,
    acces: (Array.isArray(brut.acces) ? brut.acces : []).map(String),
    mouvements: brut.mouvements
      .filter((m) => m && m.objet && Number(m.quantite) > 0)
      .map((m) => ({
        date: texte(m.date, 10),
        type: m.type === "retrait" ? "retrait" : "depot",
        objet: texte(m.objet, 60),
        quantite: Math.floor(Number(m.quantite)),
        joueur: texte(m.joueur, 40),
      })),
    regles: texte(brut.regles, 5000),
  };
}

/* Dates */
const cleDate = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const nomDate = (d) => d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

function decaler(date, sens) {
  const d = new Date(date);
  do d.setDate(d.getDate() + sens);
  while (!JOURS.includes(d.getDay()));
  return d;
}

function prochaineSeance(maintenant = new Date()) {
  const d = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate(), HEURE);
  return JOURS.includes(d.getDay()) && maintenant.getHours() < HEURE_FIN ? d : decaler(d, 1);
}

// Compte à rebours : plus la chambre approche, plus le niveau monte (0 vert, 5 rouge clignotant)
function rebours(date, maintenant = new Date()) {
  const minutes = Math.ceil((date - maintenant) / 60000);
  if (minutes <= 0) return { niveau: 5, delai: "En cours", alerte: "🔴 La chambre a commencé ! Rejoignez la guilde." };
  const j = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  const delai = "Dans " + (j ? j + " j " + h + " h" : h ? h + " h " + String(m).padStart(2, "0") : m + " min");
  if (minutes <= 60) return { niveau: 5, delai, alerte: "🚨 La chambre commence dans " + minutes + " min ! Connectez-vous." };
  if (minutes <= 180) return { niveau: 4, delai, alerte: "⚠️ La chambre commence bientôt, à " + HEURE + " h. Préparez vos personnages." };
  if (cleDate(date) === cleDate(maintenant)) return { niveau: 3, delai, alerte: "⏰ Chambre ce soir à " + HEURE + " h !" };
  const demain = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + 1);
  if (cleDate(date) === cleDate(demain)) return { niveau: 2, delai, alerte: "📅 Chambre demain à " + HEURE + " h." };
  return { niveau: j < 2 ? 1 : 0, delai, alerte: "" };
}

let prochaine = prochaineSeance();
let seance = prochaine;

function afficherRebours() {
  const { niveau, delai, alerte } = rebours(prochaine);
  el("prochaine").textContent = nomDate(prochaine) + ", " + HEURE + " h";
  el("delai").textContent = delai;
  el("rebours").dataset.niveau = niveau;
  el("alerte-chambre").dataset.niveau = niveau;
  el("alerte-chambre").hidden = !alerte;
  if (el("alerte-chambre").textContent !== alerte) el("alerte-chambre").textContent = alerte;
}

// Menu des dates : les 8 prochaines soirées, puis celles déjà remplies
const dateDe = (cle) => { const [a, m, j] = cle.split("-").map(Number); return new Date(a, m - 1, j, HEURE); };
function prochainesDates() {
  const dates = [prochaine];
  while (dates.length < 8) dates.push(decaler(dates[dates.length - 1], 1));
  return dates;
}
function afficherDates() {
  const debut = cleDate(prochaine);
  const passees = new Set(Object.keys(donnees.seances).filter((c) => c < debut));
  if (cleDate(seance) < debut) passees.add(cleDate(seance));
  const groupe = (nom, dates) => {
    const g = document.createElement("optgroup");
    g.label = nom;
    g.append(...dates.map((d) => new Option(nomDate(d).replace(/^./, (c) => c.toUpperCase()) + (cleDate(d) === debut ? " (prochaine)" : ""), cleDate(d))));
    return g;
  };
  const anciennes = [...passees].sort().reverse().map(dateDe);
  el("seance").replaceChildren(groupe("À venir", prochainesDates()), ...(anciennes.length ? [groupe("Passées", anciennes)] : []));
  el("seance").value = cleDate(seance);
}

/* Lecture et modification */
const seanceVide = () => ({ groupes: [], presences: {} });
const lire = (date = seance) => donnees.seances[cleDate(date)] || seanceVide();
const ouvrir = () => (donnees.seances[cleDate(seance)] ||= seanceVide());
const statut = (nom) => lire().presences[nom] || "attente";

function changer(action) {
  const focus = document.activeElement && document.activeElement.id;
  action();
  enregistrer();
  afficher();
  if (focus && el(focus)) el(focus).focus();
}

/* Éléments */
function bouton(texte, etiquette, action) {
  const b = creer("button", texte);
  b.type = "button";
  if (etiquette) b.setAttribute("aria-label", etiquette);
  b.addEventListener("click", action);
  return b;
}

function options(select, liste, choisi) {
  select.replaceChildren(...liste.map(([valeur, texte]) => new Option(texte, valeur, false, String(valeur) === String(choisi))));
  return select;
}

function selecteur(id, etiquette, liste, choisi, action) {
  const s = options(document.createElement("select"), liste, choisi);
  s.id = id;
  s.setAttribute("aria-label", etiquette);
  s.addEventListener("change", () => action(s.value));
  return s;
}

function caseACocher(id, etiquette, cochee, texte, action) {
  const label = creer("label", "", cochee ? "paiement paye" : "paiement");
  const c = document.createElement("input");
  c.type = "checkbox";
  c.id = id;
  c.checked = cochee;
  c.setAttribute("aria-label", etiquette);
  c.addEventListener("change", () => action(c.checked));
  label.append(c, texte);
  return label;
}

const pluriel = (n, mot) => n + " " + mot + (n > 1 ? "s" : "");
const listeGroupes = (n) => [...Array(n).keys()].map((i) => [i, "Groupe " + (i + 1)]).concat([[n, "Nouveau groupe"]]);

/* Catégories */
function afficherComposition() {
  const { groupes } = lire();
  const membres = groupes.flat();
  const parRole = ROLES.map((r) => [r, membres.filter((m) => m.role === r).length]).filter(([, n]) => n);
  el("bilan-composition").textContent = membres.length
    ? pluriel(membres.length, "personnage") + ", " + pluriel(membres.filter((m) => m.confirme).length, "confirmé") + ". " + parRole.map(([r, n]) => r + " : " + n).join(", ") + "."
    : "Aucun personnage dans la composition de cette soirée.";

  // Choix : personnages de NewBornHorizon pas encore placés
  const pris = new Set(membres.map((m) => m.perso.toLowerCase()));
  const garde = el("choix-perso").value;
  el("choix-perso").replaceChildren(
    new Option("Choisir…", ""),
    ...joueurs.map((j) => {
      const groupe = document.createElement("optgroup");
      groupe.label = j.nom;
      groupe.append(...j.persos[0].filter((p) => !pris.has(p.toLowerCase())).map((p) => new Option(p, p)));
      return groupe;
    }).filter((g) => g.children.length)
  );
  el("choix-perso").value = garde;
  if (el("choix-perso").selectedIndex < 0) el("choix-perso").value = "";
  const groupeGarde = el("choix-groupe").value;
  options(el("choix-groupe"), listeGroupes(groupes.length), groupeGarde !== "" && groupeGarde < groupes.length ? groupeGarde : Math.max(0, groupes.length - 1));
  el("copier").hidden = membres.length > 0 || !dernierePrecedente();

  el("groupes").replaceChildren(
    ...groupes.map((groupe, g) => {
      const bloc = creer("div", "", "groupe");
      bloc.append(creer("h3", "Groupe " + (g + 1)));
      const ul = document.createElement("ul");
      groupe.forEach((m, i) => {
        const li = document.createElement("li");
        const nom = creer("div", m.perso, "membre");
        const proprio = creer("small", m.joueur, estStaff(m.joueur) ? "nom-staff" : "");
        nom.append(proprio);
        li.append(nom);
        if (statut(m.joueur) === "absent") li.append(creer("span", "Absent", "etat absent"));
        if (peutModifier()) {
          const id = "g" + g + "-" + i;
          li.append(
            selecteur(id + "-role", "Rôle de " + m.perso, ROLES.map((r) => [r, r]), m.role, (v) => changer(() => (m.role = v))),
            selecteur(id + "-groupe", "Groupe de " + m.perso, listeGroupes(groupes.length), g, (v) =>
              changer(() => {
                groupe.splice(i, 1);
                (groupes[v] ||= []).push(m);
                ouvrir().groupes = groupes.filter((x) => x.length);
              })
            ),
            caseACocher(id + "-ok", m.perso + " est confirmé", m.confirme, "Confirmé", (v) => changer(() => (m.confirme = v))),
            bouton("Retirer", "Retirer " + m.perso + " de la composition", () =>
              changer(() => {
                groupe.splice(i, 1);
                ouvrir().groupes = groupes.filter((x) => x.length);
              })
            )
          );
        } else {
          li.append(creer("span", m.role, "role"), creer("span", m.confirme ? "Confirmé" : "À confirmer", m.confirme ? "etat present" : "etat"));
        }
        ul.append(li);
      });
      bloc.append(ul);
      return bloc;
    })
  );
}

function afficherMap() {
  const { groupes } = lire();
  const membres = groupes.flat();
  const places = membres.filter((m) => m.poste).length;
  el("bilan-map").textContent = membres.length
    ? pluriel(places, "personnage") + " sur " + membres.length + (places > 1 ? " placés" : " placé") + " pour le " + nomDate(seance) + "."
    : "Remplissez d'abord la composition de cette soirée pour placer les personnages.";

  el("plan").replaceChildren(
    creer("div", "", "salle"),
    ...Object.entries(POSTES).map(([poste, [x, y]]) => {
      const point = creer("div", "", "poste" + (/\d/.test(poste) ? " poste-coin" : " poste-" + poste));
      point.style.left = x + "%";
      point.style.top = y + "%";
      point.append(creer("strong", poste), ...membres.filter((m) => m.poste === poste).map((m) => creer("span", m.perso)));
      return point;
    })
  );

  const choix = [["", "Aucun poste"], ...Object.keys(POSTES).sort().map((p) => [p, "Poste " + p])];
  el("postes").replaceChildren(
    ...groupes.flatMap((groupe, g) =>
      groupe.map((m, i) => {
        const li = document.createElement("li");
        const nom = creer("div", m.perso, "membre");
        nom.append(creer("small", "Groupe " + (g + 1) + ", " + m.role));
        li.append(
          nom,
          peutModifier()
            ? selecteur("poste-" + g + "-" + i, "Poste de " + m.perso, choix, m.poste || "", (v) => changer(() => (m.poste = v)))
            : creer("span", m.poste ? "Poste " + m.poste : "Aucun poste", m.poste ? "role" : "etat")
        );
        return li;
      })
    )
  );
}

function dernierePrecedente() {
  const actuelle = cleDate(seance);
  return Object.keys(donnees.seances).filter((c) => c < actuelle && donnees.seances[c].groupes.length).sort().pop();
}

function afficherJoueurs() {
  const compte = (s) => joueurs.filter((j) => statut(j.nom) === s).length;
  el("bilan-presences").textContent =
    pluriel(compte("present"), "présent") + ", " + pluriel(compte("absent"), "absent") + ", " + compte("attente") + " en attente de réponse pour le " + nomDate(seance) + ".";
  const tries = [...joueurs].sort((a, b) => estStaff(b.nom) - estStaff(a.nom));
  el("lignes-joueurs").replaceChildren(
    ...tries.map((j, i) => {
      const ligne = document.createElement("tr");
      const nom = creer("th", j.nom);
      nom.scope = "row";
      marquerStaff(nom, j.nom);
      const acces = document.createElement("td");
      const presence = document.createElement("td");
      const aAcces = donnees.acces.includes(j.nom);
      const s = statut(j.nom);
      if (peutModifier()) {
        acces.append(
          caseACocher("acces-" + i, j.nom + " a accès à la chambre", aAcces, aAcces ? "Oui" : "Non", (v) =>
            changer(() => (donnees.acces = v ? [...donnees.acces, j.nom] : donnees.acces.filter((n) => n !== j.nom)))
          )
        );
        presence.append(
          selecteur("presence-" + i, "Présence de " + j.nom, Object.entries(STATUTS), s, (v) =>
            changer(() => {
              if (v === "attente") delete ouvrir().presences[j.nom];
              else ouvrir().presences[j.nom] = v;
            })
          )
        );
      } else {
        acces.append(creer("span", aAcces ? "Oui" : "Non", aAcces ? "etat present" : "etat"));
        presence.append(creer("span", STATUTS[s], "etat " + s));
      }
      const persos = lire().groupes.flat().filter((m) => m.joueur === j.nom).map((m) => m.perso);
      ligne.append(nom, acces, presence, creer("td", persos.join(", ") || "Aucun", "liste-persos"));
      return ligne;
    })
  );
}

function afficherPlanning() {
  el("dates").replaceChildren(
    ...prochainesDates().map((d) => {
      const s = lire(d);
      const presents = Object.values(s.presences).filter((v) => v === "present").length;
      const b = bouton("", "", () => {
        seance = d;
        choisirCategorie("composition");
      });
      b.append(creer("strong", nomDate(d) + ", 21 h"), creer("span", pluriel(s.groupes.flat().length, "personnage") + " dans la composition, " + pluriel(presents, "présent")));
      if (cleDate(d) === cleDate(seance)) b.setAttribute("aria-current", "date");
      const li = document.createElement("li");
      li.append(b);
      return li;
    })
  );
}

function afficher() {
  afficherRebours();
  afficherDates();

  afficherComposition();
  afficherMap();
  afficherJoueurs();
  afficherPlanning();
  el("regles").textContent = donnees.regles || "Aucune règle n'est encore écrite.";
  if (document.activeElement !== el("regles-texte")) el("regles-texte").value = donnees.regles;

  el("categories").querySelectorAll("button").forEach((b) => {
    const active = b.dataset.categorie === categorie;
    b.setAttribute("aria-pressed", String(active));
    el(b.dataset.categorie).hidden = !active || !charge;
  });
  afficherAcces(["ajout-perso", "modif-regles"]);
}

function choisirCategorie(nom) {
  categorie = nom;
  afficher();
}

// Le compte à rebours avance seul. Une fois la soirée finie, la page passe à la suivante.
function actualiserRebours() {
  const suivante = prochaineSeance();
  if (cleDate(suivante) === cleDate(prochaine)) return afficherRebours();
  if (cleDate(seance) === cleDate(prochaine)) seance = suivante;
  prochaine = suivante;
  afficher();
}
setInterval(actualiserRebours, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) actualiserRebours(); });

/* Commandes */
el("seance").addEventListener("change", () => { seance = dateDe(el("seance").value); afficher(); });
el("categories").addEventListener("click", (e) => {
  if (e.target.dataset.categorie) choisirCategorie(e.target.dataset.categorie);
});
options(el("choix-role"), ROLES.map((r) => [r, r]), "DPS");

el("ajout-perso").addEventListener("submit", (e) => {
  e.preventDefault();
  const perso = el("choix-perso").value;
  const proprietaire = joueurs.find((j) => j.persos[0].includes(perso));
  if (!proprietaire) return;
  changer(() => {
    const { groupes } = ouvrir();
    (groupes[el("choix-groupe").value] ||= []).push({ perso, joueur: proprietaire.nom, role: el("choix-role").value, confirme: false, poste: "" });
  });
});

el("copier").addEventListener("click", () => {
  const source = donnees.seances[dernierePrecedente()];
  changer(() => (ouvrir().groupes = source.groupes.map((g) => g.map((m) => ({ ...m, confirme: false })))));
});

el("modif-regles").addEventListener("submit", (e) => {
  e.preventDefault();
  changer(() => (donnees.regles = el("regles-texte").value.trim()));
});

// Les joueurs viennent de la page NewBornHorizon
async function chargerJoueurs() {
  try {
    const brut = enLigne
      ? (await appelerConnecte("/rest/v1/suivi?id=eq.2&select=donnees", { cache: "no-store" }))[0].donnees
      : JSON.parse(localStorage.getItem("airborn-guildes") || "{}");
    if (Array.isArray(brut.joueurs)) joueurs = brut.joueurs;
    afficher();
  } catch (erreur) {
    el("message").textContent = "La liste des joueurs n'a pas pu être actualisée. Rechargez la page.";
  }
}

listeJoueurs = () => joueurs;
apresChargement = chargerJoueurs;
demarrer();
