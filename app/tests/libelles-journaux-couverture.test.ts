/**
 * Audit Codex du 02/12/2026 (SP-05) : le journal de supervision affichait « Action enregistrée (libellé manquant) » pour
 * des traces que l'application écrit elle-même (facture_fourniture_payee, paiement_fourniture_ventile,
 * regularisation_fourniture_emise, repartition_fourniture_rouverte…). Le dictionnaire se complétait à la main, code par
 * code, après chaque constat.
 *
 * Ce test relit les codes que les migrations et le code de l'application écrivent dans `audit_log`, et exige que chacun
 * ait son libellé propre dans le dictionnaire (lib/libelles-journaux.ts) : ni le repli « libellé manquant », ni un repli
 * générique par expression régulière (« Création d'une information protégée »). Une nouvelle trace sans libellé fait
 * échouer la suite ; une nouvelle forme d'écriture que ce test ne sait pas lire aussi (liste `FORMES_DYNAMIQUES`).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { codesConnusJournaux, libelleActionAudit } from "../src/lib/libelles-journaux";

const RACINE = join(__dirname, "..");
const MIGRATIONS = join(RACINE, "supabase/migrations");
const CODE = /^[a-z][a-z0-9_]{2,59}$/;

/**
 * Les éléments d'une liste SQL au premier niveau (hors parenthèses et chaînes), jusqu'à la parenthèse fermante — ou,
 * pour la liste d'un `select`, jusqu'au premier `from` ou `;` de premier niveau.
 */
function elementsDeListe(texte: string, liste: "values" | "select" = "values"): string[] {
  const elements: string[] = [];
  let profondeur = 0;
  let courant = "";
  let chaine = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (chaine) {
      courant += c;
      if (c === "'") {
        if (texte[i + 1] === "'") { courant += "'"; i++; } else chaine = false;
      }
      continue;
    }
    if (c === "'") { chaine = true; courant += c; continue; }
    if (liste === "select" && profondeur === 0 && (c === ";" || /^\sfrom\b/i.test(texte.slice(i, i + 6)))) break;
    if (c === "(") profondeur++;
    if (c === ")") {
      if (profondeur === 0) break;
      profondeur--;
    }
    if (c === "," && profondeur === 0) { elements.push(courant.trim()); courant = ""; continue; }
    courant += c;
  }
  elements.push(courant.trim());
  return elements;
}

/** Les littéraux « code » d'une expression SQL. */
function litteraux(expression: string): string[] {
  return [...expression.matchAll(/'{1,2}([a-z][a-z0-9_]{2,59})'{1,2}/g)].map((m) => m[1]);
}

/** Les résultats possibles d'un CASE : les littéraux qui suivent `then` ou `else`, jamais les valeurs comparées. */
function resultatsDuCase(expression: string): string[] {
  return [...expression.matchAll(/\b(?:then|else)\s+'{1,2}([a-z][a-z0-9_]{2,59})'{1,2}/gi)].map((m) => m[1]);
}

/**
 * Les écritures dont l'action est calculée, et ce qu'elles peuvent écrire. Chaque forme a été relue dans sa migration ;
 * une forme absente de cette liste fait échouer le test, pour qu'elle soit lue à son tour.
 */
const FORMES_DYNAMIQUES: Record<string, { fichiers: string[]; codes: string[] }> = {
  // `log_sa_access(org, sa_action, …)` : ses appels sont relevés plus bas (SQL et application).
  sa_action: { fichiers: ["20260727_socle_identite_isolation.sql", "20260927201000_console_journal_supervision.sql"], codes: [] },
  // `journaliser_supervision(p_action, …)` (console : codes de lib/journal-supervision.ts, déjà au dictionnaire) et
  // `abonnement_geste_consigner(…, p_action, …)`, dont la liste fermée est relevée plus bas.
  p_action: { fichiers: ["20260927201000_console_journal_supervision.sql", "20261024110000_vente_et_impaye.sql"], codes: [] },
  // Déclencheur des adhésions : les affectations `v_action := …` sont relevées plus bas.
  v_action: { fichiers: ["20260927145000_adhesions_journalisees.sql"], codes: [] },
  // p_action in ('valider', 'publier_maintenant', 'reporter', 'refuser').
  "'publication_marketing_' || p_action": {
    fichiers: ["20261007100000_marketing_fenetre_de_veto.sql"],
    codes: ["publication_marketing_valider", "publication_marketing_publier_maintenant", "publication_marketing_reporter", "publication_marketing_refuser"],
  },
  // p_action in ('accepter', 'declarer', 'confirmer').
  "'echeancier_charges_'||p_action": {
    fichiers: ["20261101152354_echeanciers_charges_suivi.sql"],
    codes: ["echeancier_charges_accepter", "echeancier_charges_declarer", "echeancier_charges_confirmer"],
  },
};

function codesDesMigrations(): { codes: Set<string>; formesInconnues: string[] } {
  const codes = new Set<string>();
  const formesInconnues: string[] = [];
  for (const fichier of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    const sql = readFileSync(join(MIGRATIONS, fichier), "utf8");
    const insertion = /insert\s+into\s+(?:public\.)?audit_log\s*\(([^)]*)\)\s*(values|select)/gi;
    for (const m of sql.matchAll(insertion)) {
      const colonnes = m[1].split(",").map((c) => c.trim());
      const rang = colonnes.indexOf("action");
      const suite = sql.slice(m.index + m[0].length);
      const valeurs = m[2].toLowerCase() === "values"
        ? elementsDeListe(suite.slice(suite.indexOf("(") + 1))
        : elementsDeListe(suite, "select");
      const expression = (valeurs[rang] ?? "").replace(/\s+/g, " ").trim();
      if (/^'{1,2}[a-z0-9_]+'{1,2}$/.test(expression)) litteraux(expression).forEach((c) => codes.add(c));
      else if (/^case\b/i.test(expression)) resultatsDuCase(expression).forEach((c) => codes.add(c));
      else if (Object.hasOwn(FORMES_DYNAMIQUES, expression) && FORMES_DYNAMIQUES[expression].fichiers.includes(fichier)) {
        FORMES_DYNAMIQUES[expression].codes.forEach((c) => codes.add(c));
      } else formesInconnues.push(`${fichier} : ${expression.slice(0, 120)}`);
    }
    // Les traces écrites par `log_sa_access(org, 'code', …)` et `journaliser_supervision('code', …)`.
    for (const m of sql.matchAll(/log_sa_access\s*\(\s*[^,()]*(?:\([^()]*\))?[^,()]*,\s*'([a-z][a-z0-9_]+)'/g)) codes.add(m[1]);
    for (const m of sql.matchAll(/journaliser_supervision\s*\(\s*'([a-z][a-z0-9_]+)'/g)) codes.add(m[1]);
    // Le déclencheur des adhésions choisit son code par affectation.
    for (const m of sql.matchAll(/v_action\s*:=\s*([^;]+);/g)) {
      (/^\s*case\b/i.test(m[1]) ? resultatsDuCase(m[1]) : litteraux(m[1])).forEach((c) => codes.add(c));
    }
    // `abonnement_geste_consigner(…, p_action, …)` n'accepte que la liste qu'il énumère.
    for (const m of sql.matchAll(/p_action not in \(([^)]*)\) then\s*raise exception 'Geste d''abonnement invalide'/g)) litteraux(m[1]).forEach((c) => codes.add(c));
  }
  return { codes, formesInconnues };
}

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? fichiers(join(dossier, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dossier, e.name)] : []
  );
}

/** Les traces que le code de l'application demande à la base (`log_sa_access`, `abonnement_geste_consigner`). */
function codesDeLApplication(): Set<string> {
  const codes = new Set<string>();
  for (const f of fichiers(join(RACINE, "src"))) {
    const source = readFileSync(f, "utf8");
    for (const m of source.matchAll(/sa_action:\s*["']([a-z][a-z0-9_]+)["']/g)) codes.add(m[1]);
    for (const m of source.matchAll(/abonnement_geste_consigner["'][^)]*?p_action:\s*["']([a-z][a-z0-9_]+)["']/g)) codes.add(m[1]);
  }
  return codes;
}

describe("chaque action écrite au journal a son libellé (SP-05)", () => {
  const { codes, formesInconnues } = codesDesMigrations();
  const application = codesDeLApplication();

  it("toutes les écritures du journal sont lues par ce test", () => {
    expect(formesInconnues).toEqual([]);
    // Garde du relevé lui-même : sans ces codes, l'extraction aurait cessé de fonctionner.
    for (const code of ["facture_fourniture_payee", "paiement_fourniture_ventile", "regularisation_fourniture_emise", "repartition_fourniture_rouverte", "adhesion_creee", "decision_retour", "echeancier_charges_confirmer", "suppression_encaissement_depot", "abonnement_commande_confirmee", "publication_marketing_refuser"]) {
      expect(codes, code).toContain(code);
    }
    expect(application.size).toBeGreaterThan(0);
  });

  it("chaque code relevé a une entrée dans le dictionnaire, pas un libellé de repli", () => {
    const connus = new Set(codesConnusJournaux().audit);
    const sansLibelle = [...new Set([...codes, ...application])].filter((c) => CODE.test(c) && !connus.has(c)).sort();
    expect(sansLibelle).toEqual([]);
  });

  it("les quatre traces des fournitures relevées par l'audit se lisent en français", () => {
    for (const code of ["facture_fourniture_payee", "paiement_fourniture_ventile", "regularisation_fourniture_emise", "repartition_fourniture_rouverte"]) {
      expect(libelleActionAudit(code)).not.toMatch(/libellé manquant|protégée|_/);
    }
  });

  it("deux codes distincts ne partagent pas le même libellé", () => {
    const parLibelle = new Map<string, string[]>();
    for (const code of codesConnusJournaux().audit) parLibelle.set(libelleActionAudit(code), [...(parLibelle.get(libelleActionAudit(code)) ?? []), code]);
    expect([...parLibelle].filter(([, liste]) => liste.length > 1)).toEqual([]);
  });
});
