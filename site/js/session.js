// Règles d'une session ESVP, communes à la page et au serveur. Module pur, sans accès au navigateur.

export const PROFILS = ["EXPLORER", "SHOPPER", "VACATIONER", "PRISONER"];
export const NOM_MAX = 60;

// Sans 0/O, 1/I/L : un code se dicte et se tape sans ambiguïté.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LONGUEUR_CODE = 6;

const auHasard = (tableau) => globalThis.crypto.getRandomValues(tableau);

/** Nouveau code de session. Les octets qui favoriseraient les premières lettres sont écartés. */
export function nouveauCode(aleatoire = auHasard) {
  const limite = 256 - (256 % ALPHABET.length);
  let code = "";
  while (code.length < LONGUEUR_CODE) {
    for (const octet of aleatoire(new Uint8Array(LONGUEUR_CODE))) {
      if (octet < limite && code.length < LONGUEUR_CODE) code += ALPHABET[octet % ALPHABET.length];
    }
  }
  return code;
}

/** Code saisi par un participant, remis en forme ; null s'il n'est pas valide. */
export function lireCode(saisie) {
  const code = String(saisie ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === LONGUEUR_CODE && [...code].every((c) => ALPHABET.includes(c)) ? code : null;
}

/** Jeton aléatoire (24 caractères hexadécimaux) : appareil d'un participant, salle ou clé d'animateur. */
export function nouveauJeton(aleatoire = auHasard) {
  return Array.from(aleatoire(new Uint8Array(12)), (o) => o.toString(16).padStart(2, "0")).join("");
}

export const jetonValide = (jeton) => typeof jeton === "string" && /^[0-9a-f]{24}$/.test(jeton);

/** Nom de session nettoyé (espaces, longueur) ; chaîne vide s'il n'en reste rien. */
export function nettoyerNom(saisie) {
  return typeof saisie === "string" ? saisie.replace(/\s+/g, " ").trim().slice(0, NOM_MAX).trim() : "";
}

export const profilValide = (profil) => PROFILS.includes(profil);

/** Note le vote à envoyer dans ce que garde le téléphone ; son numéro sert à reconnaître l'accusé. */
export function noterVote(profil, choix) {
  profil.envoye = { choix, n: (profil.envoye?.n ?? 0) + 1 };
}

/** Nombre de votes par profil ; les valeurs inconnues sont ignorées. */
export function compter(votes) {
  const totaux = Object.fromEntries(PROFILS.map((p) => [p, 0]));
  for (const vote of votes) if (profilValide(vote)) totaux[vote] += 1;
  return totaux;
}

export const total = (totaux) => PROFILS.reduce((somme, p) => somme + (totaux[p] ?? 0), 0);

const deux = (n) => String(n).padStart(2, "0");

/** Champ CSV : entre guillemets si besoin, et jamais lu comme une formule par un tableur. */
function champ(valeur) {
  let texte = String(valeur);
  if (typeof valeur === "string" && /^[=+\-@\t\r]/.test(texte)) texte = `'${texte}`;
  return /[",\n\r]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte;
}

export const ENTETES_CSV = { nom: "Session Title", date: "Date", heure: "Time", participants: "Total Participants", profil: "Profile", votes: "Count" };

/** Résultats au format CSV. entetes et nomProfil permettent de les traduire. */
export function exporterCsv({ nom, totaux, date = new Date() }, entetes = ENTETES_CSV, nomProfil = (p) => p) {
  const jour = `${deux(date.getDate())}/${deux(date.getMonth() + 1)}/${date.getFullYear()}`;
  const lignes = [
    [entetes.nom, entetes.date, entetes.heure, entetes.participants],
    [nom, jour, `${deux(date.getHours())}:${deux(date.getMinutes())}`, total(totaux)],
    [],
    [entetes.profil, entetes.votes],
    ...PROFILS.map((p) => [nomProfil(p), totaux[p] ?? 0]),
  ];
  // Marque d'encodage en tête : sans elle, Excel lit mal les accents.
  return `\ufeff${lignes.map((l) => l.map(champ).join(",")).join("\n")}\n`;
}

export function nomFichierCsv(nom, date = new Date()) {
  const base = nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "");
  return `esvp_${base || "session"}_${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}.csv`;
}
