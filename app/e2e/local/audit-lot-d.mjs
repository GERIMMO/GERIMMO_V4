// Relevé en lecture seule du lot D, sur le banc fictif en boucle locale.
import { execFileSync } from "node:child_process";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { delimiter, dirname, relative, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const dossierE2e = fileURLToPath(new URL("../", import.meta.url));
const depot = fileURLToPath(new URL("../../../", import.meta.url));
const git = (...args) => execFileSync("git", ["-C", depot, ...args], { encoding: "utf8" }).trim();
const json = async (fichier) => JSON.parse(await readFile(fichier, "utf8"));
const ecrire = (fichier, valeur) => writeFile(fichier, JSON.stringify(valeur, null, 2) + "\n");
const sorties = process.argv[2];
if (!sorties) throw new Error("Indiquez un dossier de sortie hors des fichiers suivis par Git.");
const sortie = resolve(sorties);
const filtres = process.argv.slice(3);
const cible = new URL(process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100");
const api = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321");
for (const url of [cible, api]) {
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname) || url.username || url.password) {
    throw new Error("Le collecteur du lot D exige deux origines fictives en boucle locale.");
  }
}

const largeurs = [390, 768, 1440];
const etats = ["vide", "rempli", "erreur"];
const reference = "e29f517387f0a94887359a2dcadc7a286d88997a";
const commit = git("rev-parse", "--verify", `${process.env.E2E_AUDIT_COMMIT ?? "HEAD"}^{commit}`);
const fichiersPages = (commit) => git("ls-tree", "-r", "--name-only", commit, "app/src/app/").split("\n")
  .filter(fichier => fichier.endsWith("/page.tsx"));
const modele = (fichier) => "/" + fichier.split("/").slice(3, -1)
  .filter(segment => !/^(?:\(.+\)|@.+)$/.test(segment)).join("/");
const pagesReference = fichiersPages(reference);
const pagesActuelles = fichiersPages(commit);
const ajoutees = pagesActuelles.filter(fichier => !pagesReference.includes(fichier));
const retirees = pagesReference.filter(fichier => !pagesActuelles.includes(fichier));

const inventaire = await json(join(dossierE2e, "routes-inventaire.json"));
const matrice = await json(join(dossierE2e, "matrice-ecrans.json"));
const couverture = await json(join(dossierE2e, ".audit/couverture-prevue.json"));
const exclusions = Object.values(couverture.parProfil).flatMap(profil => profil.exclues);
const personaEffectif = (persona) => persona === "admin-agence" ? "admin" : persona;
const cle = (variante) => `${personaEffectif(variante.persona)}\u0000${variante.label}`;
const resolues = new Map(matrice.map(variante => [cle(variante), variante]));
const manque = new Map(exclusions.map(variante => [cle(variante), variante.raison]));
const forme = (route) => new URL(route, cible).pathname.replace(/^\/espace\/ORG(?=\/|$)/, "/agence/ORG")
  .split("/").map(segment => /^(?:[A-Z][A-Z_]*|\[.+\])$/.test(segment) ? "[]" : segment).join("/");
const variantesParRoute = Map.groupBy(inventaire, variante => forme(variante.path));
const pages = pagesActuelles.map(fichier => {
  const route = modele(fichier);
  const variantes = (variantesParRoute.get(forme(route)) ?? []).map(variante => ({
    libelle: variante.label, profil: personaEffectif(variante.persona), modele: variante.path,
    chemin: resolues.get(cle(variante))?.path ?? null, limite: manque.get(cle(variante)) ?? null,
  }));
  return { fichier, route, variantes };
});

// Les bandeaux de listes et les contenus statiques ne suffisent pas à établir
// une recette de tous les états métier. Ces preuves qualifient le rendu observé.
function relever() {
  const visible = (el) => {
    if (el.closest('[hidden], [aria-hidden="true"], .sr-only, [inert]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility === "visible";
  };
  const zone = document.querySelector("main") ?? document.body;
  const texte = zone.innerText.trim();
  const titre = Array.from(zone.querySelectorAll("h1, [role=heading][aria-level='1']")).find(visible)?.textContent?.trim() ?? null;
  const blocVide = [...zone.querySelectorAll(".vide-guide")].filter(visible);
  const titresVides = blocVide.map(el => (el.querySelector("h2, h3, .titre") ?? el).innerText.trim());
  const tableaux = [...zone.querySelectorAll("tbody tr")].filter(el => visible(el) && !el.querySelector("td[colspan]")).length;
  const controles = [...document.querySelectorAll("a[href], button, summary, [role=button], [role=tab], [role=link], input[type=submit]")]
    .filter(visible).map(el => {
      const nom = (el.getAttribute("aria-label") || el.getAttribute("title") || el.innerText || el.value || "").trim();
      const desactive = el.matches(":disabled, [aria-disabled=true]");
      const lien = el.getAttribute("href");
      const role = el.getAttribute("role") || ({ A: "lien", SUMMARY: "détails" }[el.tagName] ?? "bouton");
      const cible = el.getAttribute("aria-controls");
      const menu = el.getAttribute("aria-haspopup");
      const type = el.getAttribute("type") ?? (el.tagName === "BUTTON" ? "submit" : null);
      let effet = "Effet applicatif à vérifier";
      if (desactive) effet = "Désactivé";
      else if (lien) {
        const url = new URL(lien, location.href);
        // Ne pas persister les valeurs de jetons, d’adresses ou de liens signés.
        const chemin = url.pathname.replace(/(\/signature\/caution\/)[^/]+/, "$1…");
        const cles = [...url.searchParams.keys()].filter(cle => cle !== "_rsc");
        const destination = ["https:", "http:"].includes(url.protocol)
          ? (url.origin === location.origin ? "" : url.origin) + chemin + (cles.length ? ` [${cles.join(", ")}]` : "")
          : url.protocol;
        effet = el.hasAttribute("download") ? `Téléchargement de ${destination}` : `Navigation vers ${destination}`;
        if (el.getAttribute("target") === "_blank") effet += " (nouvel onglet)";
        if (lien.startsWith("#")) effet = `Ancre ${lien}`;
      } else if (role === "détails") effet = "Ouvre ou replie les détails";
      else if (role === "tab") effet = `Affiche le panneau ${nom || cible || "associé"}`;
      else if (menu) effet = `Ouvre ${menu === "dialog" ? "une boîte de dialogue" : "un menu"}`;
      else if (type === "submit" && el.closest("form")) effet = "Soumet le formulaire associé";
      else if (cible) effet = `Commande la région ${cible}`;
      else if (el.hasAttribute("aria-expanded")) effet = "Ouvre ou replie le contenu associé";
      return { role, nom: nom || null, effet, preuveEffet: "attributs visibles ou natifs, action non exécutée", desactive };
    });
  const alertes = [...zone.querySelectorAll("[role=alert]")].filter(visible).map(el => el.innerText.trim()).filter(Boolean);
  return { titre, texte, commandes: controles, titresVides, tableaux, alertes,
    debordementPx: Math.max(document.documentElement.scrollWidth - window.innerWidth, 0) };
}

async function verifierDetails(page) {
  const commandes = page.locator("main details > summary:visible");
  const preuves = [];
  const nombre = Math.min(await commandes.count(), 6);
  for (let indice = 0; indice < nombre; indice++) {
    const commande = commandes.nth(indice);
    const depart = await commande.evaluate(el => ({ nom: el.innerText.trim(), ouvert: el.parentElement.open }));
    try {
      await commande.click({ timeout: 1_500 });
      const ouverture = await commande.evaluate(el => el.parentElement.open);
      await commande.click({ timeout: 1_500 });
      const retour = await commande.evaluate(el => el.parentElement.open);
      preuves.push({ nom: depart.nom, effet: depart.ouvert ? "Replie les détails" : "Déplie les détails",
        resultat: ouverture !== depart.ouvert && retour === depart.ouvert ? "vérifié, état restauré" : "changement non vérifié" });
    } catch { preuves.push({ nom: depart.nom, resultat: "interaction interrompue" }); }
  }
  return preuves;
}

const toutesLesVariantes = process.env.E2E_AUDIT_VARIANTES === "1";
const fichierScenarios = process.env.E2E_AUDIT_SCENARIOS;
const supplements = fichierScenarios ? await json(fichierScenarios) : [];
const variantesIgnorees = new Map([
  ["/securite", "Le parcours d’enrôlement peut afficher une clé. Relevé sans cette donnée à préparer séparément."],
  ["/relais", "Cette page attend le rôle de relais délégué, distinct du compte de supervision dans le catalogue."],
  ["/outils/recette-phase-1", "Le build de banc ordinaire ferme ce guide. Le test socle-navigation lance son propre serveur de recette fictif."],
]);
const renvois = new Map([
  ["/agence/[orgId]/diagnostics/[diagnosticId]", (url) => /\/(?:agence|espace)\/[^/]+\/parc\//.test(url.pathname)],
  ["/agence/[orgId]/incidents/[incidentId]", (url) => /\/incidents$/.test(url.pathname) && url.searchParams.has("sel")],
  ["/agence/[orgId]/lots/[lotId]", (url) => /\/parc\/[^/]+\/lots\/[^/]+$/.test(url.pathname)],
  ["/artisan/panne", (url) => url.pathname === "/artisan"],
  ["/espaces", (url) => /^\/(?:agence|espace|locataire)\/[^/]+$/.test(url.pathname) || ["/artisan", "/admin/brief"].includes(url.pathname)],
  ["/nouveau-mot-de-passe", (url) => url.pathname === "/connexion" && url.searchParams.get("raison") === "lien-invalide"],
]);
const renvoisObligatoires = new Set([
  "/agence/[orgId]/diagnostics/[diagnosticId]", "/agence/[orgId]/incidents/[incidentId]", "/agence/[orgId]/lots/[lotId]",
]);
const rapportsAnterieurs = (process.env.E2E_AUDIT_SOURCES ?? "").split(delimiter).filter(Boolean);
const cas = pages.filter(page => !rapportsAnterieurs.length && (!filtres.length || filtres.some(filtre => page.route.includes(filtre)))).flatMap((page) => {
  const ordonnees = page.variantes.filter(v => v.chemin).sort((a, b) => {
    const priorite = ["proprietaire", "admin", "agent", "public", "locataire", "artisan", "superadmin"];
    return priorite.indexOf(a.profil) - priorite.indexOf(b.profil);
  });
  const scenarios = (toutesLesVariantes ? ordonnees : ordonnees.slice(0, 1)).map(variante => ({ variante, type: "référence" }));
  if (variantesIgnorees.has(page.route)) scenarios.length = 0;
  // Pour une fiche identifiée, la dernière ressource inexistante est recherchée
  // avec le vrai rôle et la vraie organisation, sans modifier la base.
  const nom = [...page.route.matchAll(/\[([a-zA-Z]+)\]/g)].at(-1)?.[1];
  const fiche = ordonnees.find(v => !v.chemin.includes("?") && v.chemin.includes("/"));
  const rdv = fiche ? new URL(fiche.chemin, cible) : null;
  if (rdv && nom && /^(?:bienId|lotId|bailId|personId|incidentId|edlId|artisanId|quittanceId|interventionId|diagnosticId|publicationId|exerciceId)$/.test(nom)) {
    const segments = rdv.pathname.split("/");
    const position = page.route.split("/").indexOf(`[${nom}]`);
    if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(segments[position])) {
      segments[position] = "00000000-0000-4000-8000-000000000001";
      scenarios.push({ variante: { ...fiche, chemin: segments.join("/") }, type: "fiche absente" });
    }
  }
  if (process.env.E2E_AUDIT_COMPLEMENTS_SEULS === "1") scenarios.length = 0;
  for (const supplement of supplements.filter(s => s.route === page.route)) {
    if (new URL(supplement.chemin, cible).origin !== cible.origin) throw new Error("Un scénario doit viser le site fictif.");
    scenarios.push({ variante: supplement, type: supplement.libelle, attendu: supplement.attendu, etatAttendu: supplement.etat });
  }
  return scenarios.flatMap(({ variante, type, attendu, etatAttendu }, indice) => largeurs.map(largeur => ({
    route: page.route, variante, largeur, type, attendu, etatAttendu,
    id: `${pages.indexOf(page) + 1}-${indice + 1}-${largeur}`,
  })));
});

await mkdir(join(sortie, "captures"), { recursive: true });
await mkdir(join(sortie, "releves"), { recursive: true });
const navigateur = cas.length ? await chromium.launch() : null;
let version = navigateur ? `Chromium ${navigateur.version()}` : "Chromium";
const resultats = [];
for (const fichier of rapportsAnterieurs) {
  const rapport = await json(fichier);
  if (rapport.commit !== commit) throw new Error("Les relevés à réunir doivent provenir du même commit.");
  version = rapport.navigateur;
  for (const page of rapport.pages) {
    for (const relevé of page.observations) {
      const { route, largeur, type, profil } = relevé;
      const precedent = resultats.findIndex(r => r.route === route && r.largeur === largeur && r.type === type && r.profil === profil);
      const rebased = { ...relevé };
      if (route === "/outils/recette-phase-1" && relevé.statut === "défaut constaté") {
        rebased.statut = "bloqué";
        rebased.limite = variantesIgnorees.get(route);
      }
      for (const cle of ["capture", "releve"]) {
        if (relevé[cle]) rebased[cle] = relative(sortie, resolve(dirname(fichier), relevé[cle]));
      }
      if (precedent === -1) resultats.push(rebased);
      else resultats[precedent] = rebased;
    }
  }
}
async function observer(page, essai) {
  const { variante, largeur, type, id } = essai;
  const chemin = new URL(variante.chemin, cible);
  const erreursJS = [];
  const noterErreur = (erreur) => erreursJS.push(erreur.message.slice(0, 250));
  page.on("pageerror", noterErreur);
  let releve;
  let resultat;
  try {
    const reponse = await page.goto(chemin.href, { waitUntil: "domcontentloaded", timeout: 30_000 });
    const attendreRenvoi = type === "référence" ? renvois.get(essai.route)
      : type === "fiche absente" && essai.route === "/agence/[orgId]/diagnostics/[diagnosticId]"
        ? url => url.searchParams.get("source_introuvable") === "diagnostic" : null;
    if (attendreRenvoi) {
      await page.waitForURL(attendreRenvoi, { waitUntil: "domcontentloaded", timeout: 10_000 }).catch(() => undefined);
    }
    await page.locator("body").waitFor({ state: "visible", timeout: 10_000 });
    await page.getByText("Chargement de la page…", { exact: true }).filter({ visible: true }).first()
      .waitFor({ state: "hidden", timeout: 12_000 });
    const panneau = page.locator('.fixed.z-50 button[aria-label="Fermer"]').first();
    if (await panneau.isVisible()) await panneau.click({ timeout: 3_000 }).catch(() => undefined);
    await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 3_000))]));
    releve = await page.evaluate(relever);
    const urlFinale = new URL(page.url());
    const destination = urlFinale.pathname;
    const introuvable = reponse?.status() === 404 || /^(404|Cette page est introuvable)$/i.test(releve.titre ?? "");
    const diagnosticAbsent = type === "fiche absente" && urlFinale.searchParams.get("source_introuvable") === "diagnostic"
      && releve.texte.includes("Le diagnostic lié à cette alerte n’est plus disponible");
    const memePage = destination === chemin.pathname;
    const incident = Boolean((reponse?.status() ?? 0) >= 500 || erreursJS.length || releve.debordementPx > 8);
    const attenduObserve = !essai.attendu || releve.texte.includes(essai.attendu);
    const renvoiAttendu = type === "référence" && renvois.get(essai.route)?.(urlFinale);
    const bonneDestination = renvoiAttendu || (memePage && !renvoisObligatoires.has(essai.route));
    const attenteSatisfaite = type === "fiche absente" ? introuvable || diagnosticAbsent
      : bonneDestination && !introuvable && Boolean(releve.texte) && attenduObserve;
    const etat = introuvable || incident || diagnosticAbsent ? "erreur" : !memePage ? "redirection" :
      essai.etatAttendu && essai.attendu && attenduObserve ? `${essai.etatAttendu} · scénario observé` :
        releve.titresVides.length && !releve.tableaux ? "vide visible" :
      releve.tableaux ? "rempli visible" : "rendu de référence";
    resultat = { largeur, type, etat, renvoiAttendu: Boolean(renvoiAttendu), statut: incident || (introuvable && type === "référence") ? "défaut constaté" :
      attenteSatisfaite ? "vérifié" : "bloqué", http: reponse?.status(), destination, titre: releve.titre,
      debordementPx: releve.debordementPx, profil: variante.profil, erreursJS,
      capture: `captures/${id}.jpg`, releve: `releves/${id}.json` };
    if (!attenduObserve) resultat.limite = `Texte recherché : ${essai.attendu}`;
    await page.screenshot({ path: join(sortie, resultat.capture), fullPage: true, animations: "disabled", quality: 81, timeout: 8_000 });
    const interactions = process.env.E2E_AUDIT_GESTES === "1" && !["/securite", "/signature/caution/[jeton]"].includes(essai.route)
      && resultat.statut === "vérifié" ? await verifierDetails(page) : [];
    await ecrire(join(sortie, resultat.releve), { ...resultat, ...releve, interactions });
  } catch (cause) {
    resultat = { largeur, type, profil: variante.profil, statut: "bloqué", limite: cause.message.split("\n")[0] };
  } finally {
    page.off("pageerror", noterErreur);
  }
  resultats.push({ route: essai.route, ...resultat });
}

const groupes = Map.groupBy(cas, essai => `${essai.variante.profil}-${essai.largeur}`);
async function groupe(essais) {
  const { largeur, variante } = essais[0];
  const context = await navigateur.newContext({
    ...(variante.profil === "public" ? {} : { storageState: join(dossierE2e, ".auth", `${variante.profil}.json`) }),
    viewport: { width: largeur, height: largeur > 800 ? 1000 : 844 }, isMobile: largeur === 390,
    hasTouch: largeur === 390, locale: "fr-FR", timezoneId: "Europe/Paris", reducedMotion: "reduce", serviceWorkers: "block",
  });
  try {
    await context.route("**/*", route => [cible.origin, api.origin].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
    for (const essai of essais) {
      // Une redirection App Router peut être résolue après l’événement DOMContentLoaded.
      // Un nouvel onglet évite qu’elle interrompe la navigation de l’essai suivant.
      const page = await context.newPage();
      try { await observer(page, essai); } finally { await page.close(); }
    }
    console.log(`${variante.profil} · ${largeur} px · ${essais.length} relevés enregistrés`);
  } finally { await context.close(); }
}
try {
  const file = [...groupes.values()];
  const maximum = Number(process.env.E2E_AUDIT_WORKERS ?? 4);
  if (!Number.isInteger(maximum) || maximum < 1 || maximum > 6) throw new Error("Choisissez un à six contextes simultanés.");
  await Promise.all(Array.from({ length: maximum }, async () => {
    while (file.length) await groupe(file.shift());
  }));
} finally { await navigateur?.close(); }

const rendu = Map.groupBy(resultats, resultat => resultat.route);
for (const page of pages) {
  page.observations = rendu.get(page.route) ?? [];
  page.note = variantesIgnorees.get(page.route) ?? (page.variantes.length ? null : "Aucune variante dans le catalogue E2E.");
  page.matrice = Object.fromEntries(largeurs.map(largeur => [largeur, Object.fromEntries(etats.map(etat => {
    const preuves = page.observations.filter(r => r.largeur === largeur && r.statut === "vérifié" && r.etat?.startsWith(etat));
    const observe = preuves.find(r => r.etat.includes("scénario observé")) ?? preuves[0];
    return [etat, observe ? { statut: "vérifié", capture: observe.capture, releve: observe.releve } : { statut: "non testé" }];
  }))]));
}
const rapport = {
  reference: { commit: reference, pages: pagesReference.length }, commit, ajoutees, retirees,
  banc: cible.origin, navigateur: version, date: new Date().toISOString(), largeurs, etats, pages,
};
await ecrire(join(sortie, "audit.json"), rapport);
const echappe = (texte) => String(texte).replace(/[&<>"']/g,
  signe => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[signe]));
const statutPage = (page) => {
  if (page.observations.some(r => r.statut === "défaut constaté")) return "défaut constaté";
  const largeursVerifiees = new Set(page.observations.filter(r => r.statut === "vérifié" && r.type !== "fiche absente").map(r => r.largeur));
  if (largeurs.every(largeur => largeursVerifiees.has(largeur))) return "rendu vérifié";
  if (largeursVerifiees.size) return "couverture partielle";
  return page.observations.length || page.note || page.variantes.some(v => v.limite) ? "bloqué" : "non testé";
};
const lignes = pages.map(page => {
  const observations = page.observations.map(r => `<tr><td>${r.largeur}</td><td>${echappe(r.type)}</td><td>${echappe(r.etat ?? "—")}</td><td>${echappe(r.statut)}</td><td>${echappe(r.titre ?? r.limite ?? "—")}</td><td>${r.capture ? `<a href="${echappe(r.capture)}">Image</a> · <a href="${echappe(r.releve)}">Textes et commandes</a>` : "—"}</td></tr>`).join("");
  const cellules = largeurs.map(largeur => `<tr><th>${largeur} px</th>${etats.map(etat => {
    const cellule = page.matrice[largeur][etat];
    return `<td>${cellule.capture ? `<a href="${echappe(cellule.capture)}">${cellule.statut}</a>` : cellule.statut}</td>`;
  }).join("")}</tr>`).join("");
  const limites = [page.note, ...page.variantes.map(v => v.limite)].filter(Boolean);
  return `<details><summary><code>${echappe(page.route)}</code> · ${statutPage(page)}</summary>
    ${limites.length ? `<ul>${limites.map(note => `<li>${echappe(note)}</li>`).join("")}</ul>` : ""}
    <table><thead><tr><th>Largeur</th><th>Vide</th><th>Rempli</th><th>Erreur</th></tr></thead><tbody>${cellules}</tbody></table>
    ${observations ? `<table><thead><tr><th>Largeur</th><th>Scénario</th><th>État</th><th>Résultat</th><th>Écran</th><th>Preuves</th></tr></thead><tbody>${observations}</tbody></table>` : ""}</details>`;
}).join("\n");
const totaux = [...Map.groupBy(pages, statutPage)].map(([statut, liste]) => `${liste.length} ${statut}`).join(" · ");
await writeFile(join(sortie, "index.html"), `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lot D · rapport du banc fictif</title><style>
body{font:16px/1.5 system-ui,sans-serif;max-width:76rem;margin:auto;padding:1.5rem;color:#17233a;background:#f8fafc}
details{padding:.75rem 1rem;margin:.5rem 0;border:1px solid #cbd5e1;border-radius:.375rem;background:white}summary{cursor:pointer;overflow-wrap:anywhere}
table{width:100%;border-collapse:collapse;font-size:.9rem;margin:.8rem 0}th,td{text-align:left;padding:.4rem;border-bottom:1px solid #cbd5e1}a{color:#174a9d}
</style><main><h1>Lot D · Inventaire et rendu</h1><p>${pages.length} pages physiques · ${totaux}.</p>
<p>Commit <code>${commit}</code> · ${rapport.navigateur} · Banc local · ${rapport.date}.</p>
<p>Les états vide et rempli sont attestés par un guide vide, des lignes visibles ou un scénario qui vérifie son résultat. Les erreurs sont vérifiées par une fiche absente ou par un scénario fonctionnel qui observe un refus. Le détail indique les gestes éprouvés et les commandes simplement relevées.</p>
<p><a href="audit.json">Données du rapport</a></p>${lignes}</main></html>`, "utf8");
console.log(`${pages.length} pages physiques · ${rendu.size} parcourues · ${resultats.length} relevés.`);
