import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { CONDITION_GEL_DPE, expliquerRefusHausseDpe, expliquerRefusRevisionDpe, limiteGerimmoBailAncien } from "../src/lib/refus-revision-dpe";
import { MESSAGE_GEL_DPE, RAPPEL_GEL_DPE } from "../src/lib/outils/irl-logement";
import { sansJargon } from "../src/lib/erreurs";

/**
 * Loyer d'un logement classé F ou G (30/11/2026) : la base refuse la révision et la hausse quel que soit l'âge du bail ; ce
 * que Gerimmo dit au bailleur donne la condition de date de la loi (métropole ET outre-mer) et, pour un bail jamais renouvelé
 * ni reconduit depuis, dit que le refus vient de Gerimmo — sans laisser croire que la loi autorise la révision.
 */
const source = (chemin: string) => readFileSync(path.resolve(__dirname, "..", chemin), "utf8");
const MIGRATIONS = path.resolve(__dirname, "../supabase/migrations");

describe("loyer d'un logement F ou G : la loi, sa condition de date, et la limite de Thira", () => {
  const REVISION = (classe: string) => `Révision interdite : logement classé DPE ${classe} (passoire thermique, depuis 2022)`;
  const HAUSSE = (classe: string) => `Hausse du loyer refusée : le dernier diagnostic classe ce logement ${classe} (même règle que pour la révision annuelle). Si votre situation relève d'une exception, faites-la confirmer par un juriste`;

  it("la condition de date cite la métropole et les cinq territoires d'outre-mer", () => {
    expect(CONDITION_GEL_DPE).toContain("signé, renouvelé ou reconduit tacitement depuis le 24 août 2022");
    expect(CONDITION_GEL_DPE).toContain("depuis le 1er juillet 2024 en Guadeloupe, en Guyane, en Martinique, à La Réunion et à Mayotte");
  });

  it("bail jamais renouvelé ni reconduit : le refus vient de Thira, les autres conditions restent à vérifier, et on dit par qui", () => {
    const m = limiteGerimmoBailAncien("de la révision");
    expect(m).toContain("Si le bail est plus ancien et n'a été ni renouvelé ni reconduit tacitement depuis");
    expect(m).toContain("ce refus vient de Thira, pas du gel des loyers prévu par la loi");
    expect(m).toContain("les autres conditions de la révision restent à vérifier");
    expect(m).toContain("Faites vérifier par un professionnel du droit la date de son dernier renouvellement ou de sa dernière reconduction.");
    // Relecture du 30/11 : « non une interdiction de la loi » pouvait se lire « la loi l'autorise ».
    expect(m).not.toMatch(/non une interdiction|autoris/);
  });

  it("révision annuelle refusée par la base, F et G : message complété ; plus de « interdite » sans condition", () => {
    for (const classe of ["F", "G"]) {
      const m = expliquerRefusRevisionDpe(sansJargon(REVISION(classe)));
      expect(m).toBe(`Révision refusée : le dernier DPE classe ce logement ${classe}. La loi interdit la révision ${CONDITION_GEL_DPE}. ${limiteGerimmoBailAncien("de la révision")}`);
      expect(m).not.toMatch(/Révision interdite|passoire/);
    }
  });

  it("hausse par avenant refusée par la base, F et G : même traitement ; plus d'« exception » qui suppose une interdiction générale", () => {
    for (const classe of ["F", "G"]) {
      const m = expliquerRefusHausseDpe(sansJargon(HAUSSE(classe)));
      expect(m).toBe(`Hausse du loyer refusée : le dernier DPE classe ce logement ${classe}. La loi interdit d'augmenter le loyer d'un logement classé F ou G ${CONDITION_GEL_DPE}. ${limiteGerimmoBailAncien("d'une hausse")}`);
      expect(m).not.toContain("exception");
    }
  });

  it("tout autre message est rendu tel quel", () => {
    for (const autre of ["Révision refusée : ce bail est terminé, son loyer ne se révise plus", "Révision interdite : logement classé DPE E", "Hausse du loyer refusée : le dernier diagnostic classe ce logement E", "", "Accès refusé."]) {
      expect(expliquerRefusRevisionDpe(autre)).toBe(autre);
      expect(expliquerRefusHausseDpe(autre)).toBe(autre);
    }
  });

  it("TOUTES les migrations : chaque refus « classe F ou G » levé par la base est reconnu (une migration qui changerait le texte ferait échouer ce test)", () => {
    const refus: string[] = [];
    for (const fichier of readdirSync(MIGRATIONS).filter(f => f.endsWith(".sql"))) {
      const sql = readFileSync(path.join(MIGRATIONS, fichier), "utf8");
      for (const m of sql.matchAll(/raise exception '((?:[^']|'')*)'\s*,\s*v_dpe\s*;/g)) refus.push(m[1].replace(/''/g, "'"));
    }
    // Au moins la révision annuelle (quatre définitions successives) et l'avenant.
    expect(refus.length).toBeGreaterThanOrEqual(5);
    for (const modele of new Set(refus)) {
      for (const classe of ["F", "G"]) {
        const message = sansJargon(modele.replace("%", classe));
        const explique = expliquerRefusHausseDpe(expliquerRefusRevisionDpe(message));
        expect(explique, `message de la base non reconnu : ${modele}`).not.toBe(message);
        expect(explique).toContain(CONDITION_GEL_DPE);
      }
    }
  });

  it("outil public « Calcul IRL » : l'alerte et le rappel portent les deux dates ; plus de « Révision interdite » ni de « Inchangé »", () => {
    expect(MESSAGE_GEL_DPE).toContain("Révision non calculée : le logement est classé F ou G.");
    expect(MESSAGE_GEL_DPE).toContain(CONDITION_GEL_DPE);
    expect(MESSAGE_GEL_DPE).toContain("Si le bail est plus ancien et n'a été ni renouvelé ni reconduit tacitement depuis, cet outil ne fait pas le calcul.");
    expect(RAPPEL_GEL_DPE).toBe(`Logement classé F ou G : la loi interdit de réviser le loyer ${CONDITION_GEL_DPE}.`);
    const ecran = source("src/app/outils/calcul-irl/calculateur-irl.tsx"), page = source("src/app/outils/calcul-irl/page.tsx");
    // Audit visuel du 15/12/2026 (P8) : plus sous le choix de la classe, seulement dans le résultat.
    expect(ecran).not.toContain("aide={RAPPEL_GEL_DPE}");
    expect(ecran).toContain("Vérifiez la classe du diagnostic de performance énergétique. {RAPPEL_GEL_DPE}");
    expect(ecran).toContain("Révision non calculée\n");
    expect(ecran).not.toMatch(/Révision interdite|Inchangé|ne peut (?:plus|pas) voir son/);
    expect(page).toContain("{RAPPEL_GEL_DPE}");
    // Aucune date du gel écrite à la main dans ces deux écrans : elle vient de la constante, avec l'outre-mer.
    expect(ecran).not.toContain("24 août 2022");
    expect(page).not.toContain("24 août 2022");
  });

  it("dans l'application : la révision, l'avenant, le formulaire du bail et la carte « Rénovation et aides » passent par ces textes", () => {
    expect(source("src/app/actions/loyers.ts")).toContain("expliquerRefusRevisionDpe(sansJargon(error.message))");
    expect(source("src/app/actions/avenant-bail.ts")).toContain("expliquerRefusHausseDpe(sansJargon(error.message))");
    const formulaire = source("src/app/agence/[orgId]/baux/[bailId]/formulaire-loyers.tsx");
    expect(formulaire).toContain("la loi l&apos;interdit {CONDITION_GEL_DPE}. {limiteGerimmoBailAncien(\"de la révision\")}");
    expect(formulaire).not.toMatch(/interdite si DPE F\/G|24 août 2022/);
    expect(source("src/app/agence/[orgId]/renovation/page.tsx")).toContain("{limiteGerimmoBailAncien(\"de la révision\").replaceAll(\"'\", \"’\")} <Reference s={SOURCES.gel} />");
  });
});
