/**
 * Audit du 13/10/2026, PRO2-01, décision D17 (option A, texte seul) : un propriétaire dont la commune n'est pas ouverte
 * au réseau voyait un bouton grisé et un « carnet vide, sans formulaire d'ajout » : un cul-de-sac. L'écran de
 * sollicitation lui montre désormais la voie de sortie : clôturer l'incident, appeler lui-même l'artisan, signaler son
 * intérêt.
 *
 * NE PAS permettre l'ajout d'un artisan par SIRET (option B, non retenue) : la PR #170 a posé la règle « l'ajout
 * d'artisans est réservé aux agences ». Décision du dirigeant du 15/10/2026 : le propriétaire peut en revanche INVITER
 * un artisan (lien vers son carnet), qui s'inscrit lui-même et que Gerimmo valide. Un test garde les deux : le lien
 * d'invitation est là, aucun ajout par SIRET ni formulaire sur place.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/reseau", () => ({
  confirmerCommuneBien: vi.fn(),
  confirmerCommunesEvidentes: vi.fn(),
  signalerInteretReseau: vi.fn(),
}));

import { FormulaireConsultation } from "@/app/agence/[orgId]/incidents/formulaires-artisan";
import { METIERS_ARTISAN } from "@/app/agence/[orgId]/artisans/referentiel";
import { MessageReseau, VoieDeSortieReseau } from "@/components/disponibilite-reseau";
import { CATEGORIES_INCIDENT } from "@/lib/incidents";
import { RESEAU_SANS_ARTISAN, voieDeSortieAffichee, type DisponibiliteReseau } from "@/lib/reseau";

const dispo = (partiel: Partial<DisponibiliteReseau>): DisponibiliteReseau => ({
  metier: "plomberie",
  nature: "entretien_courant",
  etat: "sans_artisan",
  commune_code: "75056",
  commune_nom: "Paris",
  nb_artisans: 0,
  nb_contacts: 0,
  interet_enregistre: false,
  ...partiel,
});

describe("recherche d’un artisan pour un incident", () => {
  const formulaire = (categorie: string) => renderToStaticMarkup(createElement(FormulaireConsultation, {
    categorie, orgId: "org-1", incidentId: "incident-1", bienId: "bien-1", disponibilites: [dispo({})], estProprietaire: true,
  }));
  const bandeau = (disponibilite: DisponibiliteReseau, artisanPropose = false) => renderToStaticMarkup(createElement(MessageReseau, {
    disponibilite, artisanPropose, orgId: "org-1", bienId: "bien-1", communeSeuleManquante: true,
  }));

  it("chaque métier suggéré est proposé dans la liste des métiers", () => {
    for (const { metierSuggere } of CATEGORIES_INCIDENT) {
      if (metierSuggere) expect(Object.hasOwn(METIERS_ARTISAN, metierSuggere)).toBe(true);
    }
  });

  it("propose la plomberie, laisse les autres métiers disponibles et attend le choix des travaux", () => {
    const html = formulaire("plomberie_canalisation");
    expect(html).toContain('<option value="plomberie" selected="">Plomberie</option>');
    expect(html).toContain('<option value="electricite">Électricité</option>');
    expect(html.match(/<option value="" disabled="" selected="">Choisir<\/option>/g)).toHaveLength(1);
  });

  it.each(["humidite_infiltration", "autre", "ancien_code"])("laisse le choix du métier pour %s", categorie => {
    expect(formulaire(categorie).match(/<option value="" disabled="" selected="">Choisir<\/option>/g)).toHaveLength(2);
  });

  it("efface le bandeau d’absence d’artisan si le carnet offre un candidat, en conservant les autres états", () => {
    expect(bandeau(dispo({}))).toContain(RESEAU_SANS_ARTISAN);
    expect(bandeau(dispo({ nb_contacts: 1 }), true)).toBe("");
    expect(bandeau(dispo({ etat: "adresse_incomplete", nb_contacts: 1 }), true)).toContain("Confirmez la commune du bien");
    expect(bandeau(dispo({ etat: "ouverte", nb_artisans: 1 }), true)).toContain("1 artisan du réseau disponible");
  });
});

describe("quand la voie de sortie s'affiche", () => {
  it("pour un propriétaire sans artisan du réseau dans sa zone (décision du 23/10 : plus de commune « fermée ») et dont le carnet est vide", () => {
    expect(voieDeSortieAffichee(dispo({ etat: "sans_artisan" }), true)).toBe(true);
  });
  it("pour un propriétaire dont aucun artisan ne couvre ces travaux (décennale comprise)", () => {
    expect(voieDeSortieAffichee(dispo({ etat: "sans_artisan", nature: "gros_oeuvre" }), true)).toBe(true);
  });
  it("pas quand le réseau est ouvert", () => {
    expect(voieDeSortieAffichee(dispo({ etat: "ouverte", nb_artisans: 2 }), true)).toBe(false);
  });
  it("pas quand son carnet lui permet de continuer (« Ouvrir avec mon carnet »)", () => {
    expect(voieDeSortieAffichee(dispo({ etat: "sans_artisan", nb_contacts: 1 }), true)).toBe(false);
  });
  it("pas quand l'adresse du bien est incomplète : il doit d'abord la compléter", () => {
    expect(voieDeSortieAffichee(dispo({ etat: "adresse_incomplete" }), true)).toBe(false);
  });
  it("pas pour une agence, qui garde son carnet et peut y ajouter un artisan", () => {
    expect(voieDeSortieAffichee(dispo({ etat: "sans_artisan" }), false)).toBe(false);
  });
});

describe("le texte de la voie de sortie", () => {
  const html = renderToStaticMarkup(createElement(VoieDeSortieReseau, { orgId: "org-1", interetEnregistre: false }));
  const texte = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  it("propose les trois issues : clôturer, appeler soi-même l'artisan, signaler son intérêt", () => {
    expect(texte).toContain("Clôturer l’incident");
    expect(texte).toContain("Appeler vous-même l’artisan de votre choix");
    expect(texte).toContain("Signaler votre intérêt");
  });

  it("renvoie à la section de clôture de la même page", () => {
    expect(html).toContain('href="#cloture"');
  });

  it("dit que le signalement ne déclenche aucun contact", () => {
    expect(texte).toContain("sans déclencher aucun contact");
  });

  it("quand l'intérêt est déjà enregistré, le dit au lieu de renvoyer à un bouton absent", () => {
    const deja = renderToStaticMarkup(createElement(VoieDeSortieReseau, { orgId: "org-1", interetEnregistre: true }))
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
    expect(deja).toContain("Votre intérêt est déjà enregistré");
    expect(deja).not.toContain("bouton ci-dessous");
  });

  // Décision du dirigeant du 15/10/2026 (remplace la question D17-B) : le propriétaire peut INVITER un artisan, qui
  // s'inscrit lui-même et que Gerimmo valide. L'ajout direct par SIRET reste réservé aux agences (PR #170).
  it("propose d'inviter un artisan depuis le carnet, sans aucun ajout par SIRET ni formulaire sur place", () => {
    expect(texte).toContain("Inviter un artisan que vous connaissez");
    expect(html).toContain('href="/espace/org-1/artisans#inviter-un-artisan"');
    expect(texte).toContain("Thira vérifie son inscription");
    expect(texte).toContain("pour les biens situés dans sa zone d’intervention");
    expect(texte.toLowerCase()).not.toMatch(/siret|ajouter un artisan|réservé aux agences/);
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<input");
  });
});

describe("le branchement dans l'écran de sollicitation", () => {
  const lire = (chemin: string) => readFileSync(resolve(__dirname, "..", chemin), "utf8");

  it("le formulaire d'ouverture de la mise en concurrence affiche la voie de sortie", () => {
    const source = lire("src/app/agence/[orgId]/incidents/formulaires-artisan.tsx");
    expect(source).toContain("voieDeSortieAffichee(d, estProprietaire)");
    expect(source).toContain("<VoieDeSortieReseau");
  });

  it("le volet artisan lui dit si l'espace est celui d'un propriétaire", () => {
    const source = lire("src/app/agence/[orgId]/incidents/volet-artisan.tsx");
    expect(source).toMatch(/<FormulaireConsultation[\s\S]*?estProprietaire=\{estProprietaire\}/);
  });

  it("le bouton de sollicitation reste désactivé tant qu'aucun artisan n'est disponible (statu quo conservé)", () => {
    const source = lire("src/app/agence/[orgId]/incidents/formulaires-artisan.tsx");
    expect(source).toContain("disabled={!autorisee}");
  });
});
