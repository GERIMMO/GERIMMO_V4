import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { entreeActive, navigationEspace, type RoleEspace } from "@/lib/navigation-espace";

// Audit visuel du 15/12/2026, lot B : sur la fiche bail, l'état des lieux, le journal, la recherche d'artisans ou
// l'abonnement, aucune rubrique ne s'allumait, ni dans le menu ni dans la barre du téléphone. On ne savait plus où l'on
// était. Ces tests tiennent la règle : chaque page de l'espace allume une rubrique.

const chemin = vi.hoisted(() => ({ courant: "/" }));
vi.mock("next/navigation", () => ({
  usePathname: () => chemin.courant,
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));
import { BarreBasse } from "@/components/barre-laterale";
import { SidebarLocataire } from "@/components/nav-locataire";

const ORG = "00000000-0000-4000-8000-000000000001";
const ROLES: RoleEspace[] = ["admin_agence", "agent", "proprietaire_direct"];
const racine = (role: RoleEspace) => (role === "proprietaire_direct" ? "/espace" : "/agence");
const nav = (role: RoleEspace) => navigationEspace({ orgId: ORG, role });
const active = (role: RoleEspace, suite: string) => {
  const n = nav(role);
  return entreeActive([...n.principales, ...n.secondaires], `${racine(role)}/${ORG}${suite}`)?.libelle ?? null;
};

/** Les pages de l'espace, lues dans le dossier des routes : une page ajoutée demain tombe sous la même règle. */
function pagesDeLEspace(): string[] {
  const dossier = join(__dirname, "../src/app/agence/[orgId]");
  const pages: string[] = [];
  const parcourir = (rel: string) => {
    for (const nom of readdirSync(join(dossier, rel))) {
      const sousChemin = join(rel, nom);
      if (statSync(join(dossier, sousChemin)).isDirectory()) parcourir(sousChemin);
      else if (nom === "page.tsx") pages.push(`/${rel}`.replace(/\\/g, "/").replace(/\[[^\]]+\]/g, "x").replace(/\/$/, ""));
    }
  };
  parcourir("");
  return pages;
}

// Ce qu'un rôle n'ouvre pas, ou ouvre par le menu de son compte (en haut à droite) et non par le menu de l'espace.
const SANS_RUBRIQUE: Record<RoleEspace, RegExp> = {
  admin_agence: /^\/(faq|renovation)(\/|$)/,
  agent: /^\/(faq|renovation|abonnement|administration|mandats)(\/|$)/,
  proprietaire_direct: /^\/(abonnement|profil|administration|mandats)(\/|$)/,
};

describe("Chaque page de l'espace allume une rubrique du menu", () => {
  it("aucune page ouverte à un rôle ne laisse son menu sans entrée allumée", () => {
    const pages = pagesDeLEspace();
    expect(pages.length).toBeGreaterThan(40);
    for (const role of ROLES) {
      const orphelines = pages.filter((p) => p !== "" && !SANS_RUBRIQUE[role].test(p) && active(role, p) === null);
      expect(orphelines, role).toEqual([]);
    }
  });

  it("le bail, l'état des lieux, un diagnostic et l'ancienne adresse d'un lot allument le parc", () => {
    const parc: Record<RoleEspace, string> = {
      admin_agence: "Parc de l’agence",
      agent: "Mon portefeuille",
      proprietaire_direct: "Biens et locations",
    };
    for (const role of ROLES) {
      for (const suite of ["/baux/b1", "/baux/b1/edl/e1", "/diagnostics/d1", "/lots/l1"]) {
        expect(active(role, suite), `${role} ${suite}`).toBe(parc[role]);
      }
    }
  });

  it("la recherche d'artisans allume le carnet, le journal allume le tableau de bord", () => {
    for (const role of ROLES) {
      expect(active(role, "/reseau"), role).toBe("Carnet d’artisans");
      expect(active(role, "/journal/un-article"), role).toBe("Tableau de bord");
      // Le tableau de bord ne s'allume pas pour autant sur une page inconnue.
      expect(active(role, "/inconnu"), role).toBeNull();
    }
  });

  it("propriétaire : ses alertes allument À faire, ses statistiques le tableau de bord, ses règles l'aide, la rénovation Finances", () => {
    expect(active("proprietaire_direct", "/alertes")).toBe("À faire");
    expect(active("proprietaire_direct", "/statistiques")).toBe("Tableau de bord");
    expect(active("proprietaire_direct", "/regles")).toBe("Aide");
    expect(active("proprietaire_direct", "/renovation")).toBe("Finances");
    // Les agences gardent leurs propres entrées.
    expect(active("admin_agence", "/alertes")).toBe("Alertes");
    expect(active("agent", "/statistiques")).toBe("Statistiques");
    expect(active("admin_agence", "/regles")).toBe("Les règles à connaître");
  });
});

describe("La barre du téléphone allume toujours un onglet", () => {
  const barre = (role: RoleEspace, suite: string) => {
    chemin.courant = `${racine(role)}/${ORG}${suite}`;
    return renderToStaticMarkup(createElement(BarreBasse, { espace: "Mon espace", navigation: nav(role) }));
  };
  const menuAllume = (html: string) => /<button[^>]*class="actif"[^>]*>(?:(?!<\/button>).)*Menu/.test(html);

  it("hors des quatre onglets, c'est « Menu », même pour une page sans entrée à son nom", () => {
    expect(menuAllume(barre("proprietaire_direct", "/abonnement"))).toBe(true);
    expect(menuAllume(barre("proprietaire_direct", "/agenda"))).toBe(true);
    expect(menuAllume(barre("proprietaire_direct", "/alertes"))).toBe(true);
    expect(menuAllume(barre("agent", "/regles"))).toBe(true);
  });

  it("sur un onglet, c'est lui, et « Menu » reste éteint", () => {
    const fiche = barre("proprietaire_direct", "/baux/b1");
    expect(fiche).toMatch(/<a[^>]*class="actif"[^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*Biens/);
    expect(menuAllume(fiche)).toBe(false);
  });

  it("locataire : le signalement allume « Demandes », les relevés « Mon logement »", () => {
    chemin.courant = `/locataire/${ORG}/incident`;
    const html = renderToStaticMarkup(createElement(SidebarLocataire, { orgId: ORG }));
    expect(html).toMatch(/<a[^>]*class="actif"[^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*Demandes/);
    chemin.courant = `/locataire/${ORG}/releves`;
    const releves = renderToStaticMarkup(createElement(SidebarLocataire, { orgId: ORG }));
    expect(releves).toMatch(/class="[^"]*actif[^"]*"[^>]*>(?:(?!<\/a>).)*Mon logement/);
  });
});

// Audit visuel du 15/12/2026, lot B : la même clé à molette servait aux incidents et au carnet d'artisans, le même livre
// à la comptabilité et aux règles. Une icône par rubrique dans chaque menu.
describe("Une icône par rubrique", () => {
  it("aucun menu de l'espace ne donne la même icône à deux entrées", () => {
    for (const role of ROLES) {
      const n = nav(role);
      const icones = [...n.principales, ...n.secondaires].map((e) => e.icone);
      expect(icones.filter((x, i) => icones.indexOf(x) !== i), role).toEqual([]);
    }
  });

  it("le menu du locataire non plus", () => {
    chemin.courant = `/locataire/${ORG}`;
    const html = renderToStaticMarkup(createElement(SidebarLocataire, { orgId: ORG }));
    const menu = html.slice(html.indexOf('class="loc-menu"'));
    const dessins = [...menu.matchAll(/<svg[^>]*>(.*?)<\/svg>/g)].map((m) => m[1]).slice(0, 8);
    expect(dessins).toHaveLength(8);
    for (const d of dessins) expect(d.length).toBeGreaterThan(10);
    expect(new Set(dessins).size).toBe(8);
  });
});
