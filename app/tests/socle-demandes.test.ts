import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

const lire = (fichier: string) => readFileSync(resolve("..", "docs", fichier), "utf8");
const demandes = lire("DEMANDES_SOCLE.md");

it("retrouve dans le registre chaque tâche de 01 qui dépend de 00, même après livraison", () => {
  const suivi = lire("domaines/01-gestion-locative/BACKLOG.md");
  const taches = [...suivi.matchAll(/^- \[[ x]\] (\d{2}-[a-z-]+) \*\*00\*\*/gm)];
  expect(taches.length).toBeGreaterThan(0);
  for (const [, tache] of taches) {
    expect(demandes, tache).toContain(`\`${tache}\``);
  }
});

it("rattache les événements cités pour la phase 1 au contrat publié", () => {
  const contrat = lire("EVENEMENTS.md");
  const phase1 = demandes.split(/^## Phase 3/m)[0];
  const faits = [...phase1.matchAll(/`([a-z_]+\.[a-z_]+)`/g)];
  expect(faits.length).toBeGreaterThan(0);
  for (const [, fait] of faits) {
    expect(contrat, fait).toContain(`|${fait}|`);
  }
});

it("renvoie les questions juridiques du registre à des entrées existantes", () => {
  const questions = lire("../QUESTIONS.md");
  const liens = [...demandes.matchAll(/\[(Q\d+)\]\(\.\.\/QUESTIONS\.md\)/g)];
  expect(liens.length).toBeGreaterThan(0);
  for (const [, numero] of liens) {
    expect(questions, numero).toContain(`| ${numero} |`);
  }
});

const parcours = [
  ["07-incidents", "I1 I2 I3"],
  ["08-artisans", "A1 A2 A3"],
  ["09-rendez-vous", "R1 R2 R3 R4"],
];

for (const [domaine, reperes] of parcours) {
  const dossier = "domaines/" + domaine;
  const spec = lire(dossier + "/SPEC.md");
  const backlog = lire(dossier + "/BACKLOG.md");

  it(domaine + " rattache chaque scénario à une seule tâche testable", () => {
    const scenarios = [...spec.matchAll(/^- \*\*([A-Z]\d+)\*\*/gm)].map((m) => m[1]);
    const taches = [...backlog.matchAll(/^- \[[ x]\] (\d{2}-[a-z-]+) \*\*00\*\* · (.+?) — /gm)];
    expect(scenarios).toEqual(reperes.split(" "));
    expect(taches.flatMap((m) => m[2].split(", "))).toEqual(scenarios);
    expect(new Set(taches.map((m) => m[1])).size).toBe(taches.length);
    expect(backlog).toContain("app/tests/domaines/" + domaine);
  });

  it(domaine + " respecte le périmètre et les rôles du contrat", () => {
    const ligne = lire("ARCHITECTURE.md").split(/\r?\n/).find((s) => s.startsWith("|" + domaine + "|"));
    expect(ligne).toBeDefined();
    for (const partie of ligne!.split("|").slice(2, 4)) expect(spec).toContain(partie);
    const contrat = lire("EVENEMENTS.md").split(/\r?\n/);
    const faits = [...spec.matchAll(/`([a-z_]+\.[a-z_]+)`/g)];
    expect(faits.length).toBeGreaterThan(0);
    for (const [, fait] of faits) {
      const ligne = contrat.find((s) => s.startsWith("|" + fait + "|"));
      expect(ligne, fait).toBeDefined();
      const [, , source, cibles] = ligne!.split("|");
      expect([source, ...cibles.split(",")], fait).toContain(domaine.slice(0, 2));
    }
  });

  it(domaine + " permet de retrouver les sources et les critères de recette", () => {
    for (const [, lien] of (spec + "\n" + backlog).matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(lien)) continue;
      expect(lire(dossier + "/" + decodeURIComponent(lien.split("#")[0])), lien).toBeTruthy();
    }
  });
}
