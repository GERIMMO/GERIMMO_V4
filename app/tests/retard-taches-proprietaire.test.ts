/**
 * UN RETARD SE LIT DANS LES MOTS — audit des écrans du 05/12/2026, P-30 et PRO-05 (n° 6 des points à décider, accord du
 * dirigeant le 05/12 : « Ok pour le plan »).
 *
 * Dans « À faire », chez le propriétaire, « Dépassée de 39 j » et « 31/12/2026 » avaient la même couleur brune, le retard
 * de 39 jours venait sous un retard de 3 jours, et le mot « CRITIQUE » de la fenêtre d'alerte n'atteignait que 3,99:1.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { echeanceDeTache, trierTachesParRetard } from "@/lib/echeances";
import { contraste } from "@/lib/marque-organisation";

const AUJOURDHUI = new Date("2026-12-05T12:00:00");

describe("echeanceDeTache : l'échéance d'une tâche, en mots", () => {
  it("un retard dit « En retard de N jours »", () => {
    expect(echeanceDeTache("2026-10-27", AUJOURDHUI)).toEqual({ texte: "En retard de 39 jours", enRetard: true, jours: -39 });
    expect(echeanceDeTache("2026-12-04", AUJOURDHUI)).toEqual({ texte: "En retard de 1 jour", enRetard: true, jours: -1 });
  });
  it("une date à venir dit ce qu'il reste à faire, et quand", () => {
    expect(echeanceDeTache("2026-12-05", AUJOURDHUI)?.texte).toBe("À faire aujourd’hui");
    expect(echeanceDeTache("2026-12-06", AUJOURDHUI)?.texte).toBe("À faire demain");
    expect(echeanceDeTache("2026-12-12", AUJOURDHUI)?.texte).toBe("À faire dans 7 jours");
    expect(echeanceDeTache("2026-12-31", AUJOURDHUI)).toEqual({ texte: "À faire avant le 31/12/2026", enRetard: false, jours: 26 });
  });
  it("sans date, rien", () => {
    expect(echeanceDeTache(null, AUJOURDHUI)).toBeNull();
  });
});

describe("trierTachesParRetard : les retards d'abord, du plus ancien au plus récent", () => {
  // L'ordre du banc du 05/12, tel que le serveur le rend (niveau, puis échéance).
  const banc = [
    { id: "syndic", criticite: "critique", echeance: "2026-12-01" },
    { id: "assurance", criticite: "normale", echeance: "2026-10-27" },
    { id: "solde", criticite: "normale", echeance: "2026-12-31" },
    { id: "compteurs", criticite: "normale", echeance: "2026-12-31" },
    { id: "incident", criticite: "normale", echeance: null },
    { id: "regularisation", criticite: "informative", echeance: "2027-02-02" },
  ];
  it("le retard de 39 jours passe devant le retard de 4 jours ; le reste suit par niveau puis par date", () => {
    expect(trierTachesParRetard(banc, AUJOURDHUI).map((t) => t.id)).toEqual([
      "assurance", "syndic", "solde", "compteurs", "incident", "regularisation",
    ]);
  });
  it("une tâche critique sans date reste en tête des tâches à venir", () => {
    const liste = [
      { id: "a-venir", criticite: "normale", echeance: "2026-12-10" },
      { id: "critique-sans-date", criticite: "critique", echeance: null },
    ];
    expect(trierTachesParRetard(liste, AUJOURDHUI).map((t) => t.id)).toEqual(["critique-sans-date", "a-venir"]);
  });
  it("à égalité, l'ordre reçu est gardé, et la liste reçue n'est pas modifiée", () => {
    const copie = banc.map((t) => ({ ...t }));
    trierTachesParRetard(banc, AUJOURDHUI);
    expect(banc).toEqual(copie);
  });
});

const css = ["globals.css", "jetons.css"].map((nom) => readFileSync(`src/app/${nom}`, "utf8")).join("\n");
/** La couleur d'un jeton, en suivant les renvois `var(--…)` jusqu'à la palette. */
const jeton = (nom: string): string => {
  const valeur = css.match(new RegExp(`--${nom}:\\s*(#[0-9a-f]{6}|var\\(--([\\w-]+)\\))`, "i"));
  return valeur?.[2] ? jeton(valeur[2]) : valeur?.[1] ?? "";
};

describe("le rouge du texte se lit (au moins 4,5:1)", () => {
  it("le rouge foncé du texte passe sur le blanc et sur le fond rosé d'un rang critique", () => {
    const rougeTexte = jeton("destructive-soft-foreground");
    expect(contraste(rougeTexte, jeton("ivoire"))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(rougeTexte, jeton("destructive-soft"))).toBeGreaterThanOrEqual(4.5);
    // Depuis la charte ThiraHome, le rouge vif passe lui aussi sur le fond rosé (il ne passait pas auparavant).
    expect(contraste(jeton("destructive"), jeton("destructive-soft"))).toBeGreaterThanOrEqual(4.5);
  });

  it("la liste, la fenêtre et le surtitre « Critique » prennent le rouge foncé", () => {
    expect(css).toContain(".rang-alerte .consequence-alerte.en-retard { color: var(--destructive-soft-foreground); font-weight: 600; }");
    expect(css).toContain(".rang-alerte.critique .consequence-alerte { color: var(--destructive-soft-foreground); }");
    const modale = readFileSync("src/components/ui/modale.tsx", "utf8");
    expect(modale).toContain('variante === "critique" ? "text-[var(--destructive-soft-foreground)]"');
    expect(modale).not.toContain('"text-[var(--destructive)]"');
  });

  it("la liste du propriétaire trie par retard et marque le retard ; la fenêtre dit la même chose", () => {
    const liste = readFileSync("src/app/agence/[orgId]/alertes/liste-alertes.tsx", "utf8");
    expect(liste).toContain("trierTachesParRetard(alertes.map(");
    expect(liste).toContain("echeance: relances.get(alerte.id)?.echeance ?? alerte.echeance");
    expect(liste).toContain("estProprietaire ? echeanceDeTache(a.echeance, reference) : null");
    expect(liste).toContain('className={`consequence-alerte${enRetard ? " en-retard" : ""}`}');
    const fenetre = readFileSync("src/app/agence/[orgId]/alertes/modale-alerte.tsx", "utf8");
    expect(fenetre).toContain("echeanceDeTache(alerte.echeance, dateDeReference(aujourdhui))");
    expect(fenetre).not.toContain("Échéance : <span");
  });
});
