/**
 * L'adresse publique du produit — une source, deux priorités opposées.
 *
 * CE QUE CES TESTS PROTÈGENT, ET POURQUOI LES DEUX SENS SONT JUSTES.
 *
 * `adresseDuSite()` sert un e-mail parti d'une tâche planifiée : il n'y a
 * AUCUNE requête, donc rien d'autre à lire que la configuration.
 *
 * `origineDeRetour()` sert le retour d'un paiement Stripe : la requête existe,
 * et elle sait d'où vient la personne. Lire la configuration d'abord ramènerait
 * en PRODUCTION quelqu'un qui payait depuis une préproduction — exactement ce
 * que le commentaire de `origineDeLaRequete` promettait d'éviter depuis le
 * début, pendant que le code faisait le contraire (relevé du 12/09).
 *
 * Le piège est discret : il ne se déclenche que si `NEXT_PUBLIC_SITE_URL` est
 * posée sur TOUS les environnements Vercel, ce que personne ne pense à éviter.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  adresseDuSite, domaineDuSite, adresseCanonique, origineDeRetour,
  ORIGINE_DEFINITIVE_SITE, ORIGINE_PRODUCTION_HISTORIQUE, ORIGINES_PRODUCTION_ADMISES,
} from "../src/lib/site";
import * as scripts from "../scripts/origines-production.mjs";
import { MARQUE } from "../src/lib/marque";
import { paiementsInterdits } from "../src/lib/verrou-pilote";

const site = process.env.NEXT_PUBLIC_SITE_URL;
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;

afterEach(() => {
  if (site === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = site;
  if (vercel === undefined) delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  else process.env.VERCEL_PROJECT_PRODUCTION_URL = vercel;
});

function sansConfiguration() {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
}

describe("adresseDuSite — pour ce qui part sans requête", () => {
  it("la valeur choisie prime, sans barre oblique finale", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.thirahome.fr/";
    expect(adresseDuSite()).toBe("https://www.thirahome.fr");
  });

  it("à défaut, l'adresse que Vercel se donne — juste, mais laide", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "gerimmo-v4.vercel.app";
    expect(adresseDuSite()).toBe("https://gerimmo-v4.vercel.app");
  });

  it("sans rien, null — l'appelant décide, et il vaut mieux pas de lien", () => {
    sansConfiguration();
    expect(adresseDuSite()).toBeNull();
  });
});

describe("domaineDuSite — pour ce qui s'IMPRIME", () => {
  it("rend le domaine nu : « https:// » est du bruit au pied d'un bail", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.thirahome.fr";
    expect(domaineDuSite()).toBe("www.thirahome.fr");
  });

  it("un sous-domaine suit sans qu'on y repense", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://recette.exemple.fr";
    expect(domaineDuSite()).toBe("recette.exemple.fr");
  });

  it("sans configuration, la marque — un bail doit dire d'où il vient", () => {
    sansConfiguration();
    expect(domaineDuSite()).toBe("www.thirahome.fr");
  });
});

describe("origineDeRetour — l'en-tête prime, et c'est l'inverse", () => {
  it("renvoie là d'où l'on vient, MÊME si la configuration dit autre chose", () => {
    // Le cas qui coûte de l'argent : une préproduction, et la variable posée
    // sur tous les environnements.
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.thirahome.fr";
    expect(origineDeRetour("gerimmo-v4-git-recette.vercel.app", "https")).toBe(
      "https://gerimmo-v4-git-recette.vercel.app"
    );
  });

  it("en production, les deux disent la même chose", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.thirahome.fr";
    expect(origineDeRetour("www.thirahome.fr", "https")).toBe("https://www.thirahome.fr");
  });

  it("en local, http — sinon le navigateur refuse le retour", () => {
    expect(origineDeRetour("localhost:3000", null)).toBe("http://localhost:3000");
  });

  it("hors localhost et sans protocole annoncé, https", () => {
    expect(origineDeRetour("www.thirahome.fr", null)).toBe("https://www.thirahome.fr");
  });

  it("sans en-tête d'hôte, la configuration sert de filet", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.thirahome.fr";
    expect(origineDeRetour(null, null)).toBe("https://www.thirahome.fr");
  });

  it("sans en-tête NI configuration, null — l'action le dit à l'écran", () => {
    sansConfiguration();
    expect(origineDeRetour(null, null)).toBeNull();
  });
});

describe("les deux origines publiques admises pendant la transition", () => {
  it("dérive l’adresse définitive de la marque et garde les scripts identiques au code", () => {
    expect(ORIGINE_DEFINITIVE_SITE).toBe(`https://www.${MARQUE.domaine}`);
    expect(ORIGINES_PRODUCTION_ADMISES).toEqual(["https://www.gerimmo.app", "https://www.thirahome.fr"]);
    expect(scripts.ORIGINES_PRODUCTION_ADMISES).toEqual(ORIGINES_PRODUCTION_ADMISES);
    expect(scripts.ORIGINE_PRODUCTION_HISTORIQUE).toBe(ORIGINE_PRODUCTION_HISTORIQUE);
    expect(scripts.ORIGINE_DEFINITIVE_SITE).toBe(ORIGINE_DEFINITIVE_SITE);
  });

  it.each(["https://www.gerimmo.app", "https://www.thirahome.fr"])("préserve les liens configurés et les paiements sur %s", origine => {
    process.env.NEXT_PUBLIC_SITE_URL = origine;
    expect(adresseCanonique()).toBe(origine);
    const env = { GERIMMO_MODE: "commercial", VERCEL: "1", VERCEL_ENV: "production", NEXT_PUBLIC_SITE_URL: origine };
    expect(paiementsInterdits(env)).toBe(false);
    expect(paiementsInterdits({ ...env, GERIMMO_PAIEMENTS_DESACTIVES: "1" })).toBe(true);
    expect(paiementsInterdits({ ...env, GERIMMO_PILOTE_LIMITE: "true" })).toBe(true);
    expect(paiementsInterdits({ ...env, VERCEL_ENV: "preview" })).toBe(true);
  });

  it.each([
    "https://www.thirahome.fr.evil.test", "http://www.thirahome.fr", "https://www.thirahome.fr/",
    "https://thirahome.fr", "https://www.thirahome.com", "https://gerimmo-v4-gerimmo.vercel.app",
    "https://www.thirahome.fr:443", "https://www.thirahome.fr?x=1", " https://www.thirahome.fr", "",
  ])("maintient les opérations payantes fermées pour %s", origine => {
    expect(paiementsInterdits({
      GERIMMO_MODE: "commercial", VERCEL: "1", VERCEL_ENV: "production", NEXT_PUBLIC_SITE_URL: origine,
    })).toBe(true);
  });
});

it("n’introduit aucun lien figé vers l’ancien domaine dans le code applicatif", () => {
  const correspondancesAdmissibles: Record<string, readonly RegExp[]> = {
    // Une seule adresse historique pour les gardes pendant la bascule.
    "lib/site.ts": [/^export const ORIGINE_PRODUCTION_HISTORIQUE = "https:\/\/www\.gerimmo\.app";$/],
    // Expéditeur et boîte de contact réels jusqu’à la bascule Resend, séparée.
    "lib/email.ts": [/no-reply@gerimmo\.app\b/g],
    "lib/marque.ts": [/contact@gerimmo\.app\b/g],
    "lib/sante-service.ts": [/no-reply@gerimmo\.app\b/g],
    "lib/transfert-contact.ts": [/contact@gerimmo\.app\b/g],
  };
  const anomalies: string[] = [];
  function chercher(dossier: string, prefixe = "") {
    for (const entree of readdirSync(dossier, { withFileTypes: true })) {
      const chemin = join(dossier, entree.name);
      const relatif = prefixe + entree.name;
      if (entree.isDirectory()) chercher(chemin, relatif + "/");
      else if (entree.isFile() && /\.(?:[cm]?[jt]sx?|css|html|json|mdx?|svg|txt)$/i.test(entree.name)) {
        const lignes = readFileSync(chemin, "utf8").split(/\r?\n/);
        lignes.forEach((ligne, index) => {
          const texte = (correspondancesAdmissibles[relatif] ?? []).reduce((courant, motif) => courant.replace(motif, ""), ligne);
          if (/gerimmo\.app/i.test(texte)) anomalies.push(`${relatif}:${index + 1}`);
        });
      }
    }
  }
  chercher(join(__dirname, "../src"));
  expect(anomalies).toEqual([]);
});
