import { describe, expect, it } from "vitest";
import { adressePage } from "../src/app/admin/journaux/filtres";
import { codesConnusJournaux, detailsExpurges } from "../src/lib/libelles-journaux";

describe("V03 · résumé des actions sur une fiche artisan", () => {
  it("distingue les trois états et ne donne que les tailles des listes de métiers", () => {
    const fiche = Object.freeze({
      artisan: "814728ca-d7b8-4ceb-b74c-b21b276c8f89", auteur: "a0bfb690-6b5b-416e-9f7d-2f8ee3387f03",
      apres: ["plomberie"], avant: [], ajoutes: ["plomberie"],
      siret_etat: "non_verifie", visibilite: "privee", statut_plateforme: "en_attente",
    });
    expect(detailsExpurges(fiche)).toBe(
      "nouvel état : 1 élément · état précédent : 0 élément · ajoutés : 1 élément · " +
      "SIRET : non vérifié · visibilité de la fiche : privée · inscription de l’artisan : en attente de validation",
    );
    expect(detailsExpurges({ retires: ["75001", "75002"], siret_etat: "verifie", visibilite: "publique", statut_plateforme: "valide" }))
      .toBe("retirés : 2 éléments · SIRET : vérifié · visibilité de la fiche : publique · inscription de l’artisan : validée");
    expect(detailsExpurges({ siret_etat: "invalide", statut_plateforme: "refuse" }))
      .toBe("SIRET : invalide · inscription de l’artisan : refusée");
  });

  it("ne transforme ni un état inconnu ni le code d’un autre champ en décision", () => {
    expect(detailsExpurges({ siret_etat: "valide", visibilite: "constructor", statut_plateforme: "nouveau_code" }))
      .toBe("SIRET : état inconnu · visibilité de la fiche : état inconnu · inscription de l’artisan : état inconnu");
    expect(detailsExpurges({ statut_plateforme: "en_attente", avant: "en_attente", role: "artisan" }))
      .toBe("inscription de l’artisan : en attente de validation · état précédent : en attente · rôle : artisan");
  });

  it("préserve les exclusions du journal et ne révèle aucun identifiant dans les états", () => {
    expect(detailsExpurges({
      siret_etat: 12345678901234, statut_plateforme: "5fd7c2d2-e7d4-4041-9e03-2498b81c7f5a",
      visibilite: "fictif@example.test", message: "Un texte libre", digest: "12345", action_ref: "test",
    })).toBeNull();
    expect(detailsExpurges({ siret_etat: "12345678901234" })).toBe("SIRET : état inconnu");
    const huit = Object.fromEntries(Array.from({ length: 8 }, (_, i) => ["total" + i, i]));
    expect(detailsExpurges({ ...huit, siret_etat: "verifie" })).toBe(detailsExpurges(huit));
  });

  it.each(["artisan_metiers_modifies", "artisan_zone_modifiee"])("conserve le filtre %s et les autres critères en changeant de page", type => {
    expect(codesConnusJournaux().audit).toContain(type);
    const filtres = { type, org: "essai", depuis: "2026-12-01", jusqu: "2026-12-25" };
    const lien = adressePage("audit", 2, filtres, { audit: 1, technique: 3, acces: 1 });
    expect(Object.fromEntries(new URL(lien, "https://exemple.test").searchParams)).toEqual({
      ...filtres, p_audit: "2", p_technique: "3",
    });
  });
});
