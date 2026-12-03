/**
 * Continuité de navigation (audit du 20/11/2026) : une page servie hors de la coquille d'un espace (conditions,
 * confidentialité, aide, compte, quittance, outils…) propose de revenir à la page d'où l'on vient. Logique pure de
 * `src/lib/continuite-espace.ts` : quels chemins appartiennent à un espace, ce qui est retenu, ce qui est refusé.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RETOUR_ESPACES, accueilEspaceDuChemin, cheminEntreeSession, espaceAMemoriser, espaceDepuisRecherche, espaceDuChemin, lienAvecOrigine, lireEspaceMemorise, retourParSession, temoinDeSessionPresent } from "../src/lib/continuite-espace";

const ID = "c14c3187-1258-4e58-8822-368c6007e3fa";

describe("continuité entre un espace et les pages hors coquille", () => {
  it("reconnaît les cinq espaces, et eux seuls", () => {
    expect(espaceDuChemin(`/espace/${ID}`)).toBe("mon espace propriétaire");
    expect(espaceDuChemin(`/agence/${ID}/loyers`)).toBe("mon espace de gestion");
    expect(espaceDuChemin(`/locataire/${ID}/documents`)).toBe("mon espace locataire");
    expect(espaceDuChemin("/artisan")).toBe("mon espace artisan");
    expect(espaceDuChemin("/artisan/devis")).toBe("mon espace artisan");
    expect(espaceDuChemin("/admin/brief")).toBe("la supervision");
    for (const hors of ["/", "/conditions", "/confidentialite", "/compte", "/compte/donnees", "/assistance", "/espaces", "/securite", `/quittance/${ID}`, "/outils/calcul-irl", "/journal", "/agences", "/artisans", "/administration", "/locataire/pas-un-identifiant"]) {
      expect(espaceDuChemin(hors), hors).toBeNull();
    }
  });

  it("les pages publiques rangées sous /artisan ne prouvent aucune session", () => {
    expect(espaceDuChemin("/artisan/inscription")).toBeNull();
    expect(espaceDuChemin("/artisan/panne")).toBeNull();
  });

  it("retient la page courante d'un espace, recherche comprise, et rien hors d'un espace", () => {
    expect(espaceAMemoriser(`/locataire/${ID}/loyers`, "?mois=2026-11")).toEqual({ href: `/locataire/${ID}/loyers?mois=2026-11`, libelle: "mon espace locataire" });
    expect(espaceAMemoriser("/conditions")).toBeNull();
  });

  it("les écrans d'entrée et de sortie de session effacent la mémoire", () => {
    for (const c of ["/connexion", "/inscription", "/mot-de-passe-oublie", "/nouveau-mot-de-passe", "/auth/confirm", `/invitations/${ID}`, "/signature/caution/abc"]) expect(cheminEntreeSession(c), c).toBe(true);
    for (const c of ["/conditions", "/compte", "/assistance", "/", `/quittance/${ID}`]) expect(cheminEntreeSession(c), c).toBe(false);
  });

  it("ne suit jamais une valeur du stockage qui ne désigne pas un chemin interne d'espace", () => {
    const bon = JSON.stringify({ href: `/espace/${ID}/parc?vue=liste`, libelle: "n'importe quoi" });
    expect(lireEspaceMemorise(bon)).toEqual({ href: `/espace/${ID}/parc?vue=liste`, libelle: "mon espace propriétaire" });
    for (const mauvais of [
      null,
      "",
      "pas du json",
      "null",
      JSON.stringify({ href: "https://exemple.invalid/espace/" + ID }),
      JSON.stringify({ href: `//exemple.invalid/espace/${ID}` }),
      JSON.stringify({ href: `/\\exemple.invalid/espace/${ID}` }),
      JSON.stringify({ href: "/conditions" }),
      JSON.stringify({ href: "javascript:alert(1)" }),
      JSON.stringify({ href: 42 }),
      JSON.stringify({ libelle: "mon espace locataire" }),
    ]) {
      expect(lireEspaceMemorise(mauvais), String(mauvais)).toBeNull();
    }
  });

  it("le libellé affiché vient du chemin, jamais du stockage", () => {
    const valeur = lireEspaceMemorise(JSON.stringify({ href: "/admin/sante", libelle: "<b>piège</b>" }));
    expect(valeur?.libelle).toBe("la supervision");
  });
  it("ramène à l'accueil de l'espace depuis un écran d'erreur ou une page introuvable", () => {
    expect(accueilEspaceDuChemin(`/agence/${ID}/baux/inconnu`)).toEqual({ href: `/agence/${ID}`, libelle: "mon espace de gestion" });
    expect(accueilEspaceDuChemin(`/espace/${ID}/parc`)).toEqual({ href: `/espace/${ID}`, libelle: "mon espace propriétaire" });
    expect(accueilEspaceDuChemin(`/locataire/${ID}/loyers`)).toEqual({ href: `/locataire/${ID}`, libelle: "mon espace locataire" });
    expect(accueilEspaceDuChemin("/artisan/missions/abc")).toEqual({ href: "/artisan", libelle: "mon espace artisan" });
    expect(accueilEspaceDuChemin("/admin/clients")).toEqual({ href: "/admin", libelle: "la supervision" });
    // Hors d'un espace, et sur les pages publiques rangées sous /artisan : aucun accueil à proposer.
    expect(accueilEspaceDuChemin("/compte")).toBeNull();
    expect(accueilEspaceDuChemin("/artisan/inscription")).toBeNull();
    expect(accueilEspaceDuChemin("/")).toBeNull();
  });
});

/**
 * Audit Codex du 02/12/2026 (SP-03) : les conditions générales ouvertes dans un nouvel onglet depuis l'encart
 * « Nos conditions générales évoluent » affichaient « Se connecter » à une personne connectée : l'onglet naît sans le
 * stockage de session qui retenait l'espace.
 */
describe("onglet ouvert depuis un espace (SP-03)", () => {
  const COOKIE = "sb-rddlxunppddzpsaatdaz-auth-token=base64-abc; autre=1";

  it("le lien emporte la page d'origine, et seulement une page d'espace", () => {
    expect(lienAvecOrigine("/conditions", `/espace/${ID}`)).toBe(`/conditions?depuis=${encodeURIComponent(`/espace/${ID}`)}`);
    expect(lienAvecOrigine("/conditions/versions", `/agence/${ID}/baux`)).toBe(`/conditions/versions?depuis=${encodeURIComponent(`/agence/${ID}/baux`)}`);
    expect(lienAvecOrigine("/conditions?x=1", "/artisan")).toBe("/conditions?x=1&depuis=%2Fartisan");
    for (const hors of [null, undefined, "", "/conditions", "https://exemple.invalid/espace/" + ID, "//exemple.invalid"]) {
      expect(lienAvecOrigine("/conditions", hors), String(hors)).toBe("/conditions");
    }
  });

  it("la page d'origine lue dans l'adresse est validée comme celle du stockage", () => {
    expect(espaceDepuisRecherche(`?depuis=${encodeURIComponent(`/espace/${ID}/parc`)}`)).toEqual({ href: `/espace/${ID}/parc`, libelle: "mon espace propriétaire" });
    expect(espaceDepuisRecherche("?depuis=%2Fadmin%2Fbrief")).toEqual({ href: "/admin/brief", libelle: "la supervision" });
    for (const mauvais of ["", "?depuis=", "?depuis=%2F%2Fexemple.invalid", "?depuis=https%3A%2F%2Fexemple.invalid%2Fespace%2F" + ID, "?depuis=%2Fconditions", "?depuis=javascript%3Aalert(1)", "?autre=1"]) {
      expect(espaceDepuisRecherche(mauvais), mauvais).toBeNull();
    }
  });

  it("reconnaît le témoin de session Supabase, entier ou découpé, et lui seul", () => {
    expect(temoinDeSessionPresent(COOKIE)).toBe(true);
    expect(temoinDeSessionPresent("a=1; sb-127-auth-token.0=base64-abc; sb-127-auth-token.1=def")).toBe(true);
    expect(temoinDeSessionPresent("")).toBe(false);
    expect(temoinDeSessionPresent("sb-127-auth-token-code-verifier=xyz")).toBe(false);
    expect(temoinDeSessionPresent("sb-127-auth-token=")).toBe(false);
    expect(temoinDeSessionPresent("autre-sb-127-auth-token=x")).toBe(false);
  });

  it("avec une session et sans page d'origine, propose « mes espaces » (le serveur choisit l'espace), jamais sans session", () => {
    expect(retourParSession("/conditions", COOKIE)).toEqual(RETOUR_ESPACES);
    expect(RETOUR_ESPACES).toEqual({ href: "/espaces", libelle: "mes espaces" });
    expect(retourParSession("/", COOKIE)).toEqual(RETOUR_ESPACES);
    expect(retourParSession("/conditions", "autre=1")).toBeNull();
    // Ni sur le choix des espaces lui-même, ni sur le sas du second facteur.
    expect(retourParSession("/espaces", COOKIE)).toBeNull();
    expect(retourParSession("/securite", COOKIE)).toBeNull();
  });

  it("le composant n'utilise la page portée par l'adresse qu'avec un témoin de session", () => {
    const composant = readFileSync(new URL("../src/components/continuite-espace.tsx", import.meta.url), "utf8");
    expect(composant).toContain("temoinDeSessionPresent(document.cookie) ? espaceDepuisRecherche(window.location.search) : null");
    const encart = readFileSync(new URL("../src/components/ecran-nouvelle-version-conditions.tsx", import.meta.url), "utf8");
    expect(encart).not.toMatch(/href="\/conditions/);
    expect(encart.match(/target="_blank" rel="noopener"/g)).toHaveLength(3);
  });
});
