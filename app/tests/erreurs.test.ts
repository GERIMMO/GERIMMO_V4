/**
 * Les messages d'exception de la base portent une référence interne au
 * référentiel : elle doit disparaître de l'écran sans abîmer la phrase.
 */
import { describe, expect, it } from "vitest";
import { sansJargon } from "../src/lib/erreurs";

describe("sansJargon", () => {
  it("retire la référence interne en fin de phrase", () => {
    expect(sansJargon("Mois clôturé : imputez au mois ouvert (RM-4.4.1)")).toBe(
      "Mois clôturé : imputez au mois ouvert"
    );
  });

  it("retire aussi la référence suivie d'un point", () => {
    expect(sansJargon("Le fonds ALUR n'est jamais récupérable (RM-0c.3.4).")).toBe(
      "Le fonds ALUR n'est jamais récupérable"
    );
  });

  it("retire aussi les références d'annexe, qui commencent par une lettre (audit des gestes du 30/11, P-4)", () => {
    expect(sansJargon("Un profil ne se publie qu'avec un SIRET vérifié (RM-A1.9)")).toBe("Un profil ne se publie qu'avec un SIRET vérifié");
    expect(sansJargon("Motif obligatoire (RM-A6.6).")).toBe("Motif obligatoire");
    expect(sansJargon("Qualification impossible [RM-A5.1]")).toBe("Qualification impossible");
    expect(sansJargon("Annexe en minuscules (rm-a1.11)")).toBe("Annexe en minuscules");
    expect(sansJargon("(RM-A2.6)")).toBe("Une erreur est survenue.");
  });

  it("ne retire que la référence entre parenthèses ou crochets, pas un mot qui lui ressemble", () => {
    // Hors parenthèses, « RM-… » n'est pas une référence posée par la base : la phrase reste entière.
    expect(sansJargon("Le formulaire RM-A est attendu")).toBe("Le formulaire RM-A est attendu");
    expect(sansJargon("Voir la règle (annexe A1.9)")).toBe("Voir la règle (annexe A1.9)");
  });

  it("laisse intact un message sans référence", () => {
    const m = "La somme des quote-parts dépasserait 100 %";
    expect(sansJargon(m)).toBe(m);
  });

  it("ne laisse pas la phrase se terminer sur un tiret orphelin", () => {
    expect(sansJargon("Détention historique — (RM-0.2.4)")).toBe("Détention historique");
  });

  it("rend un message par défaut plutôt que rien", () => {
    expect(sansJargon(null)).toBe("Une erreur est survenue.");
    expect(sansJargon("(RM-1.2.3)")).toBe("Une erreur est survenue.");
  });

  it("cache les détails techniques de la base", () => {
    expect(sansJargon('duplicate key value violates unique constraint "documents_pkey"'))
      .toContain("Gerimmo n’a pas pu terminer");
  });

  it("cache une valeur mal formée ou absente refusée par la base (audit des gestes du 30/11 : D5, C-6, C-13)", () => {
    const attendu = "Gerimmo n’a pas pu terminer cette action. Réessayez dans un instant ; si le problème continue, signalez-le depuis Aide et retours.";
    for (const brut of [
      'invalid input syntax for type uuid: ""',
      'invalid input syntax for type date: "10/2026-01"',
      'null value in column "budget_total" of relation "supervision_consignes_versions" violates not-null constraint',
    ]) expect(sansJargon(brut), brut).toBe(attendu);
  });

  it("cache une référence brute", () => {
    expect(sansJargon("PGRST204")).toBe(
      "Gerimmo n’a pas pu terminer cette action. Réessayez dans un instant ; si le problème continue, signalez-le depuis Aide et retours."
    );
  });
  it("traduit un conflit entre deux décisions simultanées (40P01, interblocage) en consigne claire", () => {
    const attendu = "Une autre action vient d’être enregistrée en même temps : rechargez la page pour voir l’état à jour.";
    expect(sansJargon("deadlock detected")).toBe(attendu);
    expect(sansJargon("could not serialize access due to concurrent update")).toBe(attendu);
  });
  it("droit retiré sur une fonction ou une table, requête interrompue : jamais le message brut de la base", () => {
    for (const brut of ["permission denied for function enregistrer_convention_jours_lmnp", "permission denied for table lmnp_conventions_jours", "canceling statement due to statement timeout"]) {
      expect(sansJargon(brut), brut).toBe("Gerimmo n’a pas pu terminer cette action. Réessayez dans un instant ; si le problème continue, signalez-le depuis Aide et retours.");
    }
    // Un refus métier rédigé pour l'utilisateur passe toujours tel quel.
    expect(sansJargon("Accès refusé")).toBe("Accès refusé");
  });
});
