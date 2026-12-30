import { afterEach, expect, test, vi } from "vitest";
import { recetteVercel } from "../fixtures/recette-vercel";
import { commencerLocation, commencerDepot, relireSuiviExemple, comparerExemple, essayerVisite, exporterExemple,
  montrerDepot, ouvrirExemple, retenirExemple } from "@/socle/essai-location-actions";
import type { EnvoiFictif } from "@/socle/exemple-location";

afterEach(() => vi.unstubAllEnvs());

function recette() {
  // Isoler le jeu fictif des connexions PostgreSQL propres à la CI.
  for (const [nom,valeur] of Object.entries({ ...recetteVercel, VERCEL_URL:"gerimmo-v4-fictif.vercel.app",
    NEXT_PUBLIC_SITE_URL:"", SUPABASE_DB_URL:"", SUPABASE_SERVICE_ROLE_KEY:"" })) vi.stubEnv(nom,valeur);
}

test("00 · chaque entrée de l’essai reste fermée en production, sur le Preview partagé et avec une autre base", async () => {
  const reference = { offreId:"", revisionOffre:1, candidatureId:"", revision:1 };
  const envoi: EnvoiFictif = { mode:"classique", visites:[], transmis:true, echu:false };
  for (const [cle,valeur] of [["VERCEL_ENV","production"],["VERCEL_TARGET_ENV","preview"],
    ["NEXT_PUBLIC_SUPABASE_URL","https://autre.example.invalid"],["GERIMMO_PREPRODUCTION_VALIDEE","0"]]) {
    recette();
    vi.stubEnv(cle,valeur);
    for (const agir of [
      () => commencerLocation(), () => exporterExemple("copier"),
      () => essayerVisite([],{ action:"reserver", version:1, destination:"" }),
      () => montrerDepot([]), () => commencerDepot([],{ mode:"classique",version:1 }),
      () => comparerExemple(envoi), () => ouvrirExemple(envoi,reference),
      () => retenirExemple(envoi,{ ...reference,confirmation:true }), () => relireSuiviExemple(envoi,2,"bail"),
    ]) await expect(agir()).rejects.toThrow("Essai indisponible");
  }
});

test("00 · une annonce corrigée, une seule publication par partenaire et un export fictif", async () => {
  recette();
  const debut = await commencerLocation();
  expect(debut.apercu.annonce).toMatchObject({ totalCentimes:82000, logement:expect.stringContaining("40 m²") });
  expect(debut.etats).toEqual(["confirmee","a_reprendre","export"]);
  const suite = await commencerLocation(true);
  expect(suite.etats).toEqual(["confirmee","confirmee","export"]);
  expect(suite.publications).toBe(2);
  expect(await commencerLocation(true)).toEqual(suite);
  const copie = await exporterExemple("copier");
  expect(copie).toMatchObject({ type:"copier", texte:expect.stringContaining("https://visites.example.invalid/") });
  expect(JSON.stringify(copie)).toMatch(/820\s€/);
});

test.each(["classique","dossierfacile"] as const)("00 · visite, accord, échéance et choix simulés avec %s", async mode => {
  recette();
  const { visites:places } = await commencerLocation();
  const reserver = { action:"reserver", destination:places.libres[0].id, version:places.version } as const;
  const visites = [reserver];
  await expect(montrerDepot([])).rejects.toThrow("Réservez");
  expect((await essayerVisite([],reserver)).succes).toBe(true);
  expect((await essayerVisite(visites,reserver)).succes).toBe(false);
  await expect(montrerDepot([...visites,{ action:"annuler", actuelle:reserver.destination, version:2 }]))
    .rejects.toThrow("Réservez");
  expect((await montrerDepot(visites))?.rubriques).toEqual(["Identité (une pièce)","Activités professionnelles","Ressources"]);
  expect(await commencerDepot(visites,{ mode,version:1 })).toBe(true);
  expect(await commencerDepot(visites,{ mode,version:2 })).toBe(false);
  const envoi = { visites, mode, transmis:true, echu:false } as const;
  await expect(comparerExemple({ ...envoi, transmis:false } as unknown as EnvoiFictif)).rejects.toThrow("indisponible");
  const vue = await comparerExemple(envoi);
  expect(vue?.lignes.map(l => l.rang)).toEqual([1,1]);
  const [un,deux] = vue!.lignes.map(l => l.reference);
  expect(await ouvrirExemple(envoi,un)).toBe(true);
  expect(await retenirExemple(envoi,{ ...un, revision:0, confirmation:true })).toBeNull();
  const apres = { ...envoi, echu:true };
  expect(await ouvrirExemple(apres,un)).toBe(false);
  expect(await retenirExemple(apres,{ ...un, confirmation:true })).toBeNull();
  expect(await ouvrirExemple(apres,deux)).toBe(true);
  const choisir = () => retenirExemple(apres,{ ...deux, confirmation:true });
  const bilan = await choisir();
  expect(bilan).toEqual({ numero:2, retraits:2, aConfirmer:1, annulations:1, enAttente:true, cloture:false });
  expect(await choisir()).toEqual(bilan);
  expect(await relireSuiviExemple(apres,1,"reprise")).toBeNull();
  const reprise = await relireSuiviExemple(apres,2,"reprise");
  expect(reprise).toEqual({ ...bilan, aConfirmer:0, cloture:false });
  expect(await relireSuiviExemple(apres,2,"reprise")).toEqual(reprise);
  expect(await relireSuiviExemple(apres,2,"bail")).toEqual({ ...reprise, cloture:true });
  expect((await commencerLocation()).visites).toEqual(places);
});
