import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  entreeActive,
  entreesBarreBasse,
  navigationEspace,
  sensDuBadge,
  type RoleEspace,
} from "@/lib/navigation-espace";

vi.mock("next/navigation", () => ({
  usePathname: () => "/locataire/0000-org",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));
import { SidebarLocataire } from "@/components/nav-locataire";

// La refonte v4 change l'ordre et les noms, JAMAIS les accès. Ces tests
// tiennent les décisions d'avant : ce qu'un rôle pouvait atteindre, il le
// peut encore ; ce qu'il ne devait pas voir, il ne le voit toujours pas.
const ORG = "0000-org";
const nav = (role: RoleEspace, badges = {}) => navigationEspace({ orgId: ORG, role, badges });
// Décision D27 : le propriétaire direct navigue sous /espace/<id>, l'agence et ses agents sous /agence/<id>.
const racineDe = (role: RoleEspace) => (role === "proprietaire_direct" ? "/espace" : "/agence");
const chemins = (role: RoleEspace) => {
  const n = nav(role);
  return [...n.principales, ...n.secondaires].map((e) => e.href.replace(`${racineDe(role)}/${ORG}`, "") || "/");
};

describe("La navigation v4 préserve les accès de chaque rôle", () => {
  it("donne onze entrées principales à l'admin d'agence, agenda et statistiques comprises (24/09)", () => {
    const n = nav("admin_agence");
    expect(n.principales).toHaveLength(11);
    expect(n.principales.map((e) => e.libelle)).toEqual([
      "Tableau de bord",
      "Parc de l’agence",
      "Personnes",
      "Loyers et charges",
      "Incidents",
      "Écritures et rapports",
      "Alertes",
      "Agenda",
      "Statistiques",
      "Messages",
      "Profil de l’agence",
    ]);
  });

  it("garde l’agenda pour tous et les statistiques pour les agences", () => {
    for (const role of ["admin_agence", "agent", "proprietaire_direct"] as RoleEspace[]) {
      const n = nav(role);
      const libelles = [...n.principales, ...n.secondaires].map((e) => e.libelle);
      expect(libelles, role).toContain("Agenda");
      if (role !== "proprietaire_direct") expect(libelles, role).toContain("Statistiques");
      else expect(libelles).not.toContain("Statistiques");
    }
  });

  it("ne retire rien à l'admin : mandats, documents, statistiques, abonnement, administration restent atteignables", () => {
    const c = chemins("admin_agence");
    for (const p of ["/loyers", "/comptabilite", "/mandats", "/documents", "/statistiques", "/abonnement", "/administration", "/agenda", "/artisans", "/profil"]) {
      expect(c, p).toContain(p);
    }
  });

  it("allège l'agent comme le 12/09 l'a décidé : ni abonnement, ni administration ; la comptabilité et les documents seulement sous « Plus »", () => {
    const c = chemins("agent");
    for (const p of ["/comptabilite/fiscal", "/abonnement", "/administration", "/mandats"]) {
      expect(c, p).not.toContain(p);
    }
    // Décision du dirigeant (10/12) : « Ajoute documents à l'agent ». Documents
    // entre dans son groupe « Plus », pas dans son menu principal.
    const plus = nav("agent");
    expect(plus.principales.map((e) => e.href)).not.toContain(`/agence/${ORG}/documents`);
    expect(plus.secondaires.find((e) => e.href === `/agence/${ORG}/documents`)?.libelle).toBe("Documents");
    // Décision du porteur (24/09) : la comptabilité reste hors du menu PRINCIPAL
    // de l'agent, mais « Écritures & rapports » entre dans son groupe « Plus » —
    // son tableau de bord et son fil d'activité l'envoient sur /comptabilite
    // pour valider un rapport de gestion, et la validation n'existe que là.
    const n = nav("agent");
    expect(n.principales.map((e) => e.href)).not.toContain(`/agence/${ORG}/comptabilite`);
    expect(n.secondaires.map((e) => e.href)).toContain(`/agence/${ORG}/comptabilite`);
    expect(entreeActive([...n.principales, ...n.secondaires], `/agence/${ORG}/comptabilite`)?.libelle).toBe(
      "Écritures et rapports"
    );
    expect(n.principales.map((e) => e.libelle)).toContain("Mon portefeuille");
    // Loyers & charges : au menu de l'agent depuis le 24/09 (décision du porteur).
    expect(nav("agent").principales.map((e) => e.libelle)).toContain("Loyers et charges");
    expect(c).toContain("/statistiques");
    // Rien de retiré : le profil de l'agence reste lisible, le carnet
    // d'artisans devient atteignable, et « Paramètres » ouvre son compte.
    expect(c).toContain("/profil");
    expect(c).toContain("/artisans");
    expect(c).toContain("/agenda");
    expect(nav("agent").principales.find((e) => e.libelle === "Mon compte")?.href).toBe("/compte");
    // Audit 27/09 : un même mot ne désigne plus deux écrans selon le rôle.
    expect(nav("agent").principales.map((e) => e.libelle)).not.toContain("Paramètres");
    expect(nav("admin_agence").secondaires.map((e) => e.libelle)).toContain("Mandats et versements");
  });

  it("garde au propriétaire son vocabulaire et sa FAQ", () => {
    const n = nav("proprietaire_direct");
    const libelles = [...n.principales, ...n.secondaires].map((e) => e.libelle);
    expect(libelles).toContain("Biens et locations");
    expect(libelles).toContain("Personnes");
    expect(libelles).toContain("Aide");
    expect(libelles).not.toContain("Paramètres");
    expect(libelles).not.toContain("Abonnement");
    expect(chemins("proprietaire_direct")).not.toContain("/administration");
    // Le carnet d'artisans a son entrée dans « Plus » (24/09) : il n'était
    // atteignable que par le lien de l'en-tête d'Incidents.
    expect(chemins("proprietaire_direct")).toContain("/artisans");
    expect(libelles).toContain("Finances");
    expect(libelles).not.toContain("Fiscalité");
    expect(libelles).not.toContain("Livre recettes-dépenses");
  });

  it("ne pose une pastille que sur ce qui attend, et rouge seulement si c'est critique", () => {
    const calme = nav("admin_agence");
    expect(calme.principales.every((e) => !(e.badge && e.badge > 0))).toBe(true);

    const agitee = nav("admin_agence", { alertes: 3, alertesCritiques: 0, incidents: 2, messages: 1 });
    const alertes = agitee.principales.find((e) => e.libelle === "Alertes")!;
    expect(alertes.badge).toBe(3);
    expect(alertes.critique).toBe(false);

    const critique = nav("admin_agence", { alertes: 3, alertesCritiques: 1 });
    expect(critique.principales.find((e) => e.libelle === "Alertes")!.critique).toBe(true);
  });

  it("ajoute À faire au menu du propriétaire en conservant Alertes pour les agences", () => {
    const n = nav("proprietaire_direct", { alertes: 3, alertesCritiques: 1 });
    expect(n.principales.filter((entree) => entree.href === `/espace/${ORG}/alertes`)).toEqual([
      expect.objectContaining({ libelle: "À faire" }),
    ]);
    for (const role of ["admin_agence", "agent"] as const) {
      expect(nav(role).principales.find((entree) => entree.href === `/agence/${ORG}/alertes`)?.libelle).toBe("Alertes");
    }
  });

  it("allume l'entrée la plus précise, et l'accueil seulement sur son chemin exact", () => {
    const n = nav("admin_agence");
    const toutes = [...n.principales, ...n.secondaires];
    expect(entreeActive(toutes, `/agence/${ORG}`)?.libelle).toBe("Tableau de bord");
    expect(entreeActive(toutes, `/agence/${ORG}/parc/abc/lots/def`)?.libelle).toBe("Parc de l’agence");
    expect(entreeActive(toutes, `/agence/${ORG}/loyers`)?.libelle).toBe("Loyers et charges");
    expect(entreeActive(toutes, `/agence/${ORG}/comptabilite`)?.libelle).toBe("Écritures et rapports");
    expect(entreeActive(toutes, `/agence/${ORG}/profil`)?.libelle).toBe("Profil de l’agence");
    expect(entreeActive(toutes, `/agence/${ORG}/inconnu`)).toBeNull();
  });

  it("met dans la barre basse du téléphone les quatre entrées les plus fréquentes, alertes comprises", () => {
    const libelles = (role: RoleEspace) => entreesBarreBasse(nav(role)).map((e) => e.libelle);
    expect(libelles("admin_agence")).toEqual(["Tableau de bord", "Parc de l’agence", "Loyers et charges", "Alertes"]);
    expect(libelles("agent")).toEqual(["Tableau de bord", "Mon portefeuille", "Incidents", "Alertes"]);
    expect(libelles("proprietaire_direct")).toEqual(["Tableau de bord", "Biens et locations", "Finances", "Incidents"]);
    // La barre basse ne montre que des entrées du menu : aucun chemin qu'elle seule ouvrirait.
    for (const role of ["admin_agence", "agent", "proprietaire_direct"] as RoleEspace[]) {
      const n = nav(role);
      const toutes = [...n.principales, ...n.secondaires];
      for (const e of entreesBarreBasse(n)) expect(toutes).toContain(e);
    }
  });

  // Décision du dirigeant du 15/12 (« je préfère "tableau de bord" ») : la barre du téléphone disait « Accueil » et le
  // menu « Tableau de bord » pour la même page. Un seul nom, celui du menu.
  it("nomme le tableau de bord de la même façon dans le menu et dans la barre du téléphone", () => {
    for (const role of ["admin_agence", "agent", "proprietaire_direct"] as RoleEspace[]) {
      const accueil = entreesBarreBasse(nav(role))[0];
      expect(accueil.libelle, role).toBe("Tableau de bord");
      expect(accueil.court ?? accueil.libelle, role).toBe("Tableau de bord");
    }
  });
});

// 20/11/2026 : « Les règles à connaître » se lit DANS l'espace (`<base>/regles`). Le menu ouvrait `/veille`, une page
// servie hors de la coquille : on perdait le menu en ouvrant une rubrique du menu. La page s'ouvre sur le public du
// profil (« agence » pour une agence), comme le faisait `?public=agence` dans l'ancien lien.
it("les règles à connaître apparaissent une seule fois, dans l'espace, et plus aucune entrée ne sort vers /veille",()=>{
 for(const role of ['admin_agence','agent','proprietaire_direct'] as RoleEspace[]){
  const tous=chemins(role);
  expect(tous.filter(p=>p.startsWith('/veille')), role).toEqual([]);
  const entrees=tous.filter(p=>p==='/regles');
  if (role === "proprietaire_direct") { expect(entrees).toHaveLength(0); continue; }
  expect(entrees).toHaveLength(1);
  const entree=[...nav(role).principales,...nav(role).secondaires].find(e=>e.libelle==='Les règles à connaître');
  expect(entree?.href).toBe(`/agence/${ORG}/regles`);
 }
});

it('retrouve une destination filtrée sans confondre sa requête avec le chemin', () => {
  const lien = {href:'/veille?public=bailleur',libelle:'Les règles à connaître',icone:'livre'};
  expect(entreeActive([lien], '/veille')).toBe(lien);
});


it("garde Finances actif dans le livre et la déclaration du propriétaire", () => {
  const n = nav("proprietaire_direct");
  for (const chemin of ["/loyers", "/comptabilite", "/comptabilite/fiscal"]) {
    expect(entreeActive(n.principales, `/agence/${ORG}${chemin}`)?.libelle).toBe("Finances");
  }
});


describe("Décision D27 : le propriétaire direct navigue sous /espace, les agences restent sous /agence", () => {
  const toutesLesEntrees = (role: RoleEspace) => {
    const n = nav(role);
    return [...n.principales, ...n.secondaires, ...n.barreBasse];
  };

  it("chaque entrée du menu du propriétaire direct (principal, « Plus », barre basse) pointe vers /espace/<id>", () => {
    for (const e of toutesLesEntrees("proprietaire_direct")) {
      expect(e.href, e.libelle).toMatch(new RegExp(`^/espace/${ORG}(/|$|\\?|#)`));
      for (const a of e.alias ?? []) expect(a, e.libelle).toMatch(new RegExp(`^/espace/${ORG}`));
    }
  });

  it("aucune entrée de l'agence ou de l'agent ne change d'adresse (hors liens vers les espaces voisins)", () => {
    for (const role of ["admin_agence", "agent"] as RoleEspace[]) {
      for (const e of toutesLesEntrees(role)) {
        if (e.href.startsWith("/compte") || e.href.startsWith("/veille")) continue;
        expect(e.href, `${role} — ${e.libelle}`).toMatch(new RegExp(`^/agence/${ORG}(/|$|\\?|#)`));
      }
      expect(toutesLesEntrees(role).some((e) => e.href.startsWith("/espace")), role).toBe(false);
    }
  });

  it("le tableau de bord du propriétaire est /espace/<id>, et ne s'allume que sur son chemin exact", () => {
    const n = nav("proprietaire_direct");
    const toutes = [...n.principales, ...n.secondaires];
    expect(n.principales[0].href).toBe(`/espace/${ORG}`);
    expect(entreeActive(toutes, `/espace/${ORG}`)?.libelle).toBe("Tableau de bord");
    expect(entreeActive(toutes, `/espace/${ORG}/parc/abc/lots/def`)?.libelle).toBe("Biens et locations");
    expect(entreeActive(toutes, `/espace/${ORG}/inconnu`)).toBeNull();
  });

  it("l'entrée s'allume quelle que soit la racine que le navigateur rapporte (alias ou route réécrite)", () => {
    const n = nav("proprietaire_direct");
    const toutes = [...n.principales, ...n.secondaires];
    for (const racine of ["/espace", "/agence"]) {
      expect(entreeActive(toutes, `${racine}/${ORG}/loyers`)?.libelle, racine).toBe("Finances");
      expect(entreeActive(toutes, `${racine}/${ORG}/comptabilite/fiscal`)?.libelle, racine).toBe("Finances");
      expect(entreeActive(toutes, `${racine}/${ORG}/messages`)?.libelle, racine).toBe("Messages");
    }
    const agence = nav("admin_agence");
    for (const racine of ["/espace", "/agence"]) {
      expect(entreeActive([...agence.principales, ...agence.secondaires], `${racine}/${ORG}/parc`)?.libelle, racine).toBe("Parc de l’agence");
    }
  });
});

// Audit visuel du 15/12/2026 (L3) : la pastille « 1 » de Mes documents (locataire) comptait les pièces à transmettre,
// à côté d'un « 1 document disponible » : son nom accessible dit désormais ce qu'elle compte.
describe("Le nom accessible d'une pastille dit ce qu'elle compte", () => {
  it("par défaut « élément(s) à traiter », sinon le sens donné par l'entrée", () => {
    expect(sensDuBadge({ badge: 1 })).toBe("1 élément à traiter");
    expect(sensDuBadge({ badge: 3 })).toBe("3 éléments à traiter");
    expect(sensDuBadge({ badge: 2, badgeSens: ["pièce à transmettre", "pièces à transmettre"] })).toBe("2 pièces à transmettre");
  });

  it("espace locataire : Mes documents annonce ses pièces à transmettre, au menu comme dans la barre du téléphone", () => {
    const html = renderToStaticMarkup(createElement(SidebarLocataire, { orgId: "0000-org", badgeDocuments: 1, badgeDemandes: 2 }));
    expect(html).toMatch(/Mes documents<\/span><span class="sr-only">: 1 pièce à transmettre<\/span>/);
    expect(html).toContain(" — Mes documents — 1 pièce à transmettre");
    expect(html).not.toMatch(/Mes documents[^<]*<\/span><span class="sr-only">[^<]*élément/);
    // Les autres entrées gardent leur mot.
    expect(html).toContain(": 2 éléments à traiter");
  });
});
