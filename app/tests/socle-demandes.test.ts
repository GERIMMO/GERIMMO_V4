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
