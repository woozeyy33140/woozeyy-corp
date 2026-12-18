// Guildes et petites fonctions, communes aux deux pages.
// Ne mettez pas de liste de joueurs ici : ce fichier est visible par tous.

// Contribution mensuelle due par joueur pour chaque guilde où il a au moins un personnage
const GUILDES = [
  { nom: "NewBornHorizon", note: "Principale, pour la chambre", tarif: 150 },
  { nom: "NBH", note: "", tarif: 150 },
  { nom: "SPETSNAZ", note: "", tarif: 150 },
];

const decouper = (texte) => texte.split(/[\/,;\n]+/).map((p) => p.trim()).filter(Boolean);

function creer(type, texte, classe) {
  const e = document.createElement(type);
  e.textContent = texte;
  if (classe) e.className = classe;
  return e;
}
