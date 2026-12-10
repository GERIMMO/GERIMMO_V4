import { readFileSync } from "node:fs";
import { createElement } from "react";
import { describe, expect, it } from "vitest";

import { echeanceTraitement, lireSuccesTraitements, ReperesTraitement } from "../src/app/admin/sante/suivi-traitements";
import { CanauxAccueilAgence } from "../src/app/agence/[orgId]/canaux-accueil-agence";
import { AUCUN_ENVOI_PROPOSE } from "../src/lib/envois-suspendus";
import { bilanMission } from "../src/lib/missions";
import { etatTaches } from "../src/lib/sante-service";
import { rendreServeur } from "./fixtures/rendu-serveur";

const source = (path: string) => readFileSync(new URL(`../src/app/${path}`, import.meta.url), "utf8");

describe("Corrections de l’audit de la console de direction", () => {
  it("AUD-020 : l’accueil présente les canaux et le réglage des quittances au même endroit", () => {
    const accueil = source("agence/[orgId]/page.tsx");
    expect(accueil).toContain("<CanauxAccueilAgence");
    expect(accueil).not.toContain("Thira peut faire seul");
    expect(source("agence/[orgId]/layout.tsx")).toContain("<BandeauEnvoisHorsAccueil");
  });

  it("AUD-024 : Aujourd’hui et Santé partagent la lecture des quatre repères", () => {
    expect(source("admin/brief/page.tsx")).toContain("<SuiviTraitements");
    expect(source("admin/sante/page.tsx")).toContain("<ReperesTraitement");
    const suivi = source("admin/sante/suivi-traitements.tsx");
    for (const libelle of ["Dernier passage", "Dernier succès", "Preuve de livraison", "Échéance suivante"]) {
      expect(suivi).toContain(libelle);
    }
  });

  it("AUD-025 : les trois priorités sont placées avant les études repliées", () => {
    const page = source("admin/territoire/page.tsx");
    const etudes = page.indexOf("<summary");
    expect(etudes).toBeGreaterThan(0);
    for (const titre of ["Demandes à rappeler", "Échéance la plus proche", ">Suivi<"]) {
      expect(page.slice(0, etudes)).toContain(titre);
    }
    expect(page).toMatch(/<details[^>]*>\s*<summary[^>]*>Études territoriales/);
  });
});

const maintenant = new Date("2026-11-28T10:00:00.000Z");
const dernierPassage = "2026-11-28T07:00:00.000Z";
const ancienPassage = "2026-10-27T07:00:00.000Z";

describe("Lecture des derniers succès", () => {
  it("distingue mission, orchestrateur, sauvegarde, cycle, absence de succès et erreur de lecture", async () => {
    const appels = new Map<string, unknown[][]>();
    const db = { from(table: string) {
      const operations: unknown[][] = [];
      const nomLu = () => String(operations.find(([methode, colonne]) =>
        methode === "eq" && ["mission", "evenement"].includes(String(colonne)))?.[2]);
      const chaine = Object.fromEntries(["select", "eq", "is", "not", "or", "gte", "order", "limit"].map(methode => [methode, (...args: unknown[]) => {
        operations.push([methode, ...args]);
        return chaine;
      }]));
      const reponse = (plusieurs: boolean) => {
        const nom = nomLu();
        appels.set(nom, operations);
        if (nom === "tache_sauvegarde") return { data: null, error: { message: "Lecture indisponible" } };
        if (nom === "cycle_mensuel") return { data: null, error: null };
        if (plusieurs) {
          const data = nom === "signatures" ? [
            { debut: "2026-11-28T06:59:00.000Z", fin: dernierPassage },
            { debut: "2026-11-27T06:59:00.000Z", fin: "2026-11-27T07:00:00.000Z" },
          ] : nom === "tache_signatures" ? [{ created_at: "2026-11-28T06:59:30.000Z" }] : [];
          return { data, error: null };
        }
        return { data: table === "agent_passages" ? { fin: dernierPassage } : { created_at: dernierPassage }, error: null };
      };
      return Object.assign(chaine, {
        maybeSingle: async () => reponse(false),
        then: (resoudre: (r: unknown) => void) => resoudre(reponse(true)),
      });
    } } as unknown as Parameters<typeof lireSuccesTraitements>[0];

    const succes = await lireSuccesTraitements(db, maintenant);
    expect(succes).toMatchObject({ quittances: dernierPassage, signatures: "2026-11-27T07:00:00.000Z", orchestrateur: dernierPassage, sauvegarde: undefined, "cycle-mensuel": null });
    expect(appels.get("quittances")).toContainEqual(["eq", "etat", "reussi"]);
    expect(appels.get("quittances")).toContainEqual(["or", "bilan->>non_configuree.is.null,bilan->>non_configuree.eq.false"]);
    for (const nom of ["tache_orchestrateur", "tache_sauvegarde", "cycle_mensuel"]) {
      expect(appels.get(nom)).toContainEqual(["gte", "created_at", "2026-10-29T10:00:00.000Z"]);
    }
  });

  it("montre la fenêtre de 30 jours même si l’alerte du cycle utilise un passage plus ancien", async () => {
    const html = await rendreServeur(createElement(ReperesTraitement, {
      traitement: { nom: "cycle-mensuel", passage: ancienPassage, bilan: "Ancien résultat", suspendu: false },
      succes: null, maintenant,
    }));
    expect(html).toContain("30 derniers jours");
    expect(html).not.toContain("Ancien résultat");
    expect(html).toContain("Aucun passage enregistré");
  });

  it("conserve l’état non configuré sans le présenter comme un succès", async () => {
    const rapport = bilanMission({ ignores: 0, non_configuree: true }, 200);
    expect(rapport.bilan.non_configuree).toBe(true);
    const passage = etatTaches({ signatures: { le: dernierPassage, bilan: rapport.bilan } }, maintenant)
      .find(t => t.nom === "signatures")!;
    const html = await rendreServeur(createElement(ReperesTraitement, {
      traitement: { ...passage, passage: passage.le, suspendu: false }, succes: null, maintenant,
    }));
    expect(html).toContain("Service non configuré");
    expect(html).toContain("Aucun succès enregistré");
  });
});

describe("Réglages des envois sur l’accueil d’agence", () => {
  const props = {
    base: "/agence/espace-test",
    reglages: { quittances_envoi_auto: true, appels_envoi_auto: false, relances_envoi_auto: false },
    envois: { ...AUCUN_ENVOI_PROPOSE, avis_echeance: true, relance_loyer: true },
  };

  it("indique au responsable où régler chacun des envois ouverts par la supervision", async () => {
    const html = await rendreServeur(createElement(CanauxAccueilAgence, { ...props, peutRegler: true }));
    expect(html).toContain("Régler l’envoi des avis d’échéance");
    expect(html).toContain("Régler l’envoi des relances d’impayé");
    expect(html.match(/href="\/agence\/espace-test\/profil#quittances"/g)).toHaveLength(3);
  });

  it("n’accorde à un agent ni le réglage ni l’envoi manuel groupé", async () => {
    const html = await rendreServeur(createElement(CanauxAccueilAgence, { ...props, peutRegler: false }));
    expect(html).toContain("Consulter les impayés");
    expect(html).not.toContain("/profil#quittances");
    expect(html).not.toContain("Envoi manuel groupé");
  });
});

describe("Créneaux suivants des traitements", () => {
  it("prend le prochain créneau UTC sans le déduire du dernier passage", () => {
    expect(echeanceTraitement("quittances", new Date("2026-11-27T06:59:59Z"))).toBe("2026-11-27T07:00:00.000Z");
    expect(echeanceTraitement("quittances", new Date("2026-11-27T07:00:00Z"))).toBe("2026-11-28T07:00:00.000Z");
  });

  it("passe au mois suivant pour le cycle des loyers et distingue la sauvegarde", () => {
    const maintenant = new Date("2026-12-31T23:59:59Z");
    expect(echeanceTraitement("cycle-mensuel", maintenant)).toBe("2027-01-01T05:00:00.000Z");
    expect(echeanceTraitement("sauvegarde", maintenant)).toBe("2027-01-01T01:20:00.000Z");
    expect(echeanceTraitement("inconnu", maintenant)).toBeNull();
  });

  // Audit du 10/12 (CON-08) : la tâche des factures, suivie par Santé, tourne chaque minute.
  it("donne la minute qui vient pour la tâche des factures de chaque minute", () => {
    expect(echeanceTraitement("factures", new Date("2026-12-31T23:59:59Z"))).toBe("2027-01-01T00:00:00.000Z");
    expect(echeanceTraitement("factures", new Date("2026-12-10T10:07:00Z"))).toBe("2026-12-10T10:08:00.000Z");
  });
});
