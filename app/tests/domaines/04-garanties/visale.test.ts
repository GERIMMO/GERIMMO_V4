import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { examinerVisale, type BaremeVisale, type ProfilVisale } from "@/domaines/04-garanties/visale";

const portee = { organisationId:randomUUID(), candidatureId:randomUUID(), revision:2 };
const cible = { ...portee, usage:"essai", jourParis:"2026-12-15" } as const;
const profil: ProfilVisale = { ...portee, ageRevolu:30, situationVerifiee:null, logementVerifie:true,
  zone:"reste", etudiant:false, ressourcesVerifiees:true, calendrierVerifie:true, loyerChargesComprisesCentimes:85637 };
// Plafond volontairement fictif, fourni par le banc, sans valeur réglementaire.
const regle: BaremeVisale = { ...portee, debut:"2026-12-01", finIncluse:"2026-12-31",
  version:"Essai de décembre", verifieLe:"2026-12-01", plafondCentimes:85637 };

test("C2 · la situation professionnelle seule ne bloque ni à 29 ni à 30 ans, elle est à vérifier à 31 ans", () => {
  for (const ageRevolu of [29,30]) {
    expect(examinerVisale(cible,{ ...profil, ageRevolu },regle)).toMatchObject({
      resultat:"indicatif", situation:"non_requise", controleLoyer:"respecte", aVerifier:[],
    });
  }
  const autre = { ...profil, ageRevolu:31 };
  expect(examinerVisale(cible,autre,regle)).toMatchObject({
    resultat:"indetermine", situation:"a_verifier", aVerifier:["Situation professionnelle"],
  });
  expect(examinerVisale(cible,{ ...autre, situationVerifiee:false },regle)?.resultat).toBe("indetermine");
  expect(examinerVisale(cible,{ ...autre, situationVerifiee:true },regle)?.resultat).toBe("indicatif");
  for (const ageRevolu of [null,17,29.5,NaN]) {
    expect(examinerVisale(cible,{ ...profil, ageRevolu },regle)?.resultat).toBe("indetermine");
  }
});

test("C2 · un centime sous le plafond, au plafond et un centime au-dessus sans arrondi", () => {
  for (const loyer of [85636,85637,85638]) {
    const avis = examinerVisale(cible,{ ...profil, loyerChargesComprisesCentimes:loyer },regle);
    expect(avis?.controleLoyer).toBe(loyer === 85638 ? "depasse" : "respecte");
    expect(avis?.resultat).toBe(loyer === 85638 ? "plafond_depasse" : "indicatif");
  }
  expect(examinerVisale(cible,profil,{ ...regle, plafondCentimes:85636 })?.controleLoyer).toBe("depasse");
  for (const invalide of [null,0,-1,85637.1,Number.MAX_SAFE_INTEGER+1]) {
    expect(examinerVisale(cible,{ ...profil, loyerChargesComprisesCentimes:invalide },regle)?.controleLoyer)
      .toBe("indetermine");
    expect(examinerVisale(cible,profil,{ ...regle, plafondCentimes:invalide })?.resultat).toBe("indetermine");
  }
});

test("C2 · aucune valeur de substitution si le barème est absent, non vérifié ou hors date", () => {
  for (const jourParis of ["2026-12-01","2026-12-31"]) {
    expect(examinerVisale({ ...cible, jourParis },profil,regle)?.regle).toEqual({
      version:regle.version, verifieLe:regle.verifieLe, plafondCentimes:85637,
    });
  }
  for (const erreur of [null,{ ...regle, version:" " },{ ...regle, verifieLe:"2026-12-16" },
    { ...regle, debut:"2026-11-31" },{ ...regle, debut:"2026-12-16" },{ ...regle, finIncluse:"2026-12-14" }]) {
    expect(examinerVisale(cible,profil,erreur)).toMatchObject({
      resultat:"indetermine", controleLoyer:"indetermine", regle:null, aVerifier:["Barème applicable"],
    });
  }
  for (const jourParis of ["2026-12-00","2026-12-15T00:00:00Z","2027-01-01"]) {
    expect(examinerVisale({ ...cible, jourParis },profil,regle)?.resultat).toBe("indetermine");
  }
});

test("C2 · chaque point manquant est nommé, aucune donnée du profil ne ressort", () => {
  const partiel = { ...profil, zone:null, etudiant:null, logementVerifie:null, ressourcesVerifiees:null,
    calendrierVerifie:null, loyerChargesComprisesCentimes:null };
  const avis = examinerVisale(cible,partiel,regle);
  expect(avis?.resultat).toBe("indetermine");
  expect(avis?.aVerifier).toEqual(["Logement","Zone du logement","Statut étudiant","Ressources",
    "Calendrier du bail","Loyer charges comprises"]);
  expect(Object.keys(avis!).sort()).toEqual(["aVerifier","controleLoyer","regle","resultat","situation","source"]);
  expect(avis?.source).toBe("https://www.service-public.gouv.fr/particuliers/vosdroits/F33453");
  expect(JSON.stringify(avis)).not.toContain(portee.candidatureId);
});

test("C2 · accès réel fermé, aucune confusion de dossiers et même résultat à la reprise", () => {
  const avant = examinerVisale(cible,profil,regle);
  expect(examinerVisale({ ...cible, usage:"reel" },profil,regle)).toBeNull();
  for (const erreur of [{ organisationId:randomUUID() },{ candidatureId:randomUUID() },{ revision:1 }]) {
    expect(examinerVisale(cible,{ ...profil, ...erreur },regle)).toBeNull();
    expect(examinerVisale(cible,profil,{ ...regle, ...erreur })).toBeNull();
  }
  expect(examinerVisale(cible,profil,null)?.resultat).toBe("indetermine");
  expect(examinerVisale(cible,profil,regle)).toEqual(avant);
});
