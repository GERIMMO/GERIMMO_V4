/**
 * PA-EDL-02 (audit Codex du 02/12/2026) — UN ÉTAT DES LIEUX NE SE MODIFIE QUE SOUS SON PROPRE BAIL.
 *
 * Constat : `/baux/BAIL_B/edl/EDL_A` (EDL_A appartient au bail A, même espace) ouvrait EDL_A avec le locataire et le
 * logement de B, et toutes les actions de l'écran écrivaient dans EDL_A en recevant BAIL_B de l'adresse ; la photo d'un
 * élément était même rattachée, dans les documents, au bail B.
 *
 * Ce fichier joue chaque action serveur de l'écran avec un couple (bail, état des lieux) incohérent, puis relit la
 * base : refus, et rien d'écrit sur aucun des deux dossiers. Il rejoue aussi le cas légitime (photo rattachée au bon
 * bail). La page elle-même est tenue par `tests/edl-bail-coherence-page.test.ts`.
 *
 * Banc : `audit-gestes-parc-banc.test.ts` (actions serveur réelles, client simulé sous le rôle et le jeton du compte,
 * RLS et déclencheurs de la base). Nécessite SUPABASE_DB_URL. Transaction annulée à la fin de chaque essai.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { annuler, banc, creer, creerEspace, creerLocation, debuter, fermerBanc, fichier, formulaire, lire, octetsJpeg, oublierAppels, ouvrirBanc, seConnecter, urlBase, type Location } from "./audit-gestes-parc-banc.test";

vi.mock("@/lib/supabase/server", async () => (await import("./audit-gestes-parc-banc.test")).simulacreServeur());
vi.mock("next/cache", async () => (await import("./audit-gestes-parc-banc.test")).simulacreCache());
vi.mock("next/navigation", async () => (await import("./audit-gestes-parc-banc.test")).simulacreNavigation());
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => null }));

import {
  ajouterCle, ajouterCompteur, enregistrerAnnexesEdl, enregistrerMentionsEdl, joindrePhotoLigneEdl, majGrilleEdl,
  regenererGrilleEdl, retirerPhotoLigneEdl, supprimerCle, supprimerCompteur,
} from "@/app/actions/edl";

const HORS_BAIL = "Cet état des lieux n’appartient pas à ce bail. Rien n’a été enregistré : rouvrez-le depuis la fiche de son bail.";

describe.skipIf(!urlBase)("PA-EDL-02 : les actions de l'état des lieux refusent un bail qui n'est pas le sien", () => {
  let org: string, gerant: string, a: Location, b: Location;
  let edlA: string, edlB: string, ligneA: string, compteurA: string, cleA: string;

  const creerEdl = (bail: string, type: "entree" | "sortie" = "entree") =>
    creer("insert into public.etats_des_lieux(organization_id,bail_id,type,date_edl) values($1,$2,$3,current_date-100) returning id", [org, bail, type]);
  /** Tout ce qu'un geste pourrait toucher, pour les deux dossiers : la comparaison avant/après prouve qu'il n'a rien écrit. */
  const photo = async () => ({
    edl: await lire(
      `select e.id, e.bail_id, e.etat::text, e.personnes_presentes, e.observations, e.detecteur_fumee_etat, e.adresse_restitution_depot,
              (select json_agg(json_build_object('libelle',l.libelle,'etat',l.etat,'commentaire',l.commentaire,'photo',l.photo_document_id) order by l.ordre, l.libelle) from public.edl_lignes l where l.edl_id=e.id) lignes,
              (select json_agg(json_build_object('type',c.type,'releve',c.releve) order by c.type) from public.edl_compteurs c where c.edl_id=e.id) compteurs,
              (select json_agg(json_build_object('libelle',k.libelle,'nombre',k.nombre) order by k.libelle) from public.edl_cles k where k.edl_id=e.id) cles
         from public.etats_des_lieux e where e.id = any($1::uuid[]) order by e.id`,
      [[edlA, edlB]]
    ),
    documents: await lire("select count(*)::int n from public.documents where organization_id=$1", [org]),
    liensBailB: await lire("select count(*)::int n from public.document_liens where entite='bail' and entite_id=$1", [b.bail]),
  });

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuter();
    ({ org, gerant } = await creerEspace("proprietaire_direct", "Espace fictif PA-EDL-02"));
    a = await creerLocation(org);
    b = await creerLocation(org);
    edlA = await creerEdl(a.bail);
    edlB = await creerEdl(b.bail);
    ligneA = await creer("insert into public.edl_lignes(organization_id,edl_id,categorie,libelle,ordre) values($1,$2,'general','Sols',0) returning id", [org, edlA]);
    await lire("insert into public.edl_lignes(organization_id,edl_id,categorie,libelle,ordre) values($1,$2,'general','Sols',0) returning id", [org, edlB]);
    compteurA = await creer("insert into public.edl_compteurs(organization_id,edl_id,type,numero,releve) values($1,$2,'eau_froide','C-A',100) returning id", [org, edlA]);
    cleA = await creer("insert into public.edl_cles(organization_id,edl_id,libelle,nombre) values($1,$2,'Porte d''entrée',2) returning id", [org, edlA]);
    seConnecter(gerant);
    oublierAppels();
  });
  afterEach(annuler);

  it("mentions, grille, annexes, compteurs, clés et photos : refus pour (bail B, EDL A), sans rien écrire ni rafraîchir", async () => {
    const avant = await photo();
    const mentions = formulaire({
      personnes_presentes: "Personne fictive", observations: "Néant", detecteur_fumee_present: "oui",
      detecteur_fumee_etat: "Fonctionne", attestation_assurance_fournie: "oui",
    });
    const gestes: [string, () => Promise<{ erreur?: string; succes?: string }>][] = [
      ["mentions", () => enregistrerMentionsEdl(org, b.bail, edlA, "entree", {}, mentions)],
      ["régénérer la grille", () => regenererGrilleEdl(org, b.bail, edlA, {}, formulaire())],
      ["enregistrer la grille", () => majGrilleEdl(org, b.bail, edlA, {}, formulaire({ [`etat_${ligneA}`]: "bon", [`commentaire_${ligneA}`]: "Détourné" }))],
      ["relevés et clés", () => enregistrerAnnexesEdl(org, b.bail, edlA, {}, formulaire({ [`releve_${compteurA}`]: "999", [`nombre_${cleA}`]: "9" }))],
      ["ajouter un compteur", () => ajouterCompteur(org, b.bail, edlA, {}, formulaire({ type: "electricite", releve: "5" }))],
      ["retirer un compteur", () => supprimerCompteur(org, b.bail, edlA, compteurA)],
      ["ajouter une clé", () => ajouterCle(org, b.bail, edlA, {}, formulaire({ libelle: "Badge", nombre: "1" }))],
      ["retirer une clé", () => supprimerCle(org, b.bail, edlA, cleA)],
      ["joindre une photo", () => joindrePhotoLigneEdl(org, b.bail, edlA, ligneA, formulaire({ photo: fichier(octetsJpeg(7), "sol.jpg", "image/jpeg") }))],
    ];
    for (const [nom, geste] of gestes) {
      const rendu = await geste();
      expect(rendu.erreur, nom).toBe(HORS_BAIL);
      expect(rendu.succes, nom).toBeUndefined();
    }
    expect(await photo()).toEqual(avant);
    expect(banc.revalidations).toEqual([]);
    expect(banc.appels.filter((x) => !x.startsWith("select:")), "aucune écriture ni fonction appelée").toEqual([]);
  });

  it("retirer la photo d'un élément sous le bail B : refus, la photo reste sur l'état des lieux A", async () => {
    const doc = await creer("insert into public.documents(organization_id,type,storage_path,mime_type,taille_octets,empreinte) values($1,'autre',$2,'image/jpeg',16,'emp-edl-a-'||gen_random_uuid()) returning id", [org, `${org}/edl-a.jpg`]);
    await lire("update public.edl_lignes set photo_document_id=$1 where id=$2 returning id", [doc, ligneA]);
    const avant = await photo();
    expect(await retirerPhotoLigneEdl(org, b.bail, edlA, ligneA)).toEqual({ erreur: HORS_BAIL });
    expect(await photo()).toEqual(avant);
  });

  it("un compteur ou une clé d'un AUTRE état des lieux du même bail ne se retire pas depuis celui-ci", async () => {
    const sortie = await creerEdl(a.bail, "sortie");
    expect((await supprimerCompteur(org, a.bail, sortie, compteurA)).erreur).toMatch(/n'est plus dans cet état des lieux/);
    expect((await supprimerCle(org, a.bail, sortie, cleA)).erreur).toMatch(/n'est plus dans cet état des lieux/);
    expect(await lire("select (select count(*)::int from public.edl_compteurs where id=$1) c, (select count(*)::int from public.edl_cles where id=$2) k", [compteurA, cleA])).toEqual([{ c: 1, k: 1 }]);
  });

  it("cas légitime : sous son propre bail, la photo est déposée, rattachée au bail A (jamais à B) et posée sur l'élément", async () => {
    expect(await joindrePhotoLigneEdl(org, a.bail, edlA, ligneA, formulaire({ photo: fichier(octetsJpeg(8), "sol.jpg", "image/jpeg") }))).toEqual({ succes: "Photo ajoutée." });
    const [{ photo_document_id }] = await lire<{ photo_document_id: string }>("select photo_document_id from public.edl_lignes where id=$1", [ligneA]);
    expect(photo_document_id).toBeTruthy();
    expect(await lire("select entite_id from public.document_liens where document_id=$1 and entite='bail'", [photo_document_id])).toEqual([{ entite_id: a.bail }]);
    expect(banc.revalidations).toContain(`/agence/${org}/baux/${a.bail}/edl/${edlA}`);
    expect(await enregistrerMentionsEdl(org, a.bail, edlA, "entree", {}, formulaire({
      personnes_presentes: "Personne fictive", observations: "Néant", detecteur_fumee_present: "oui", detecteur_fumee_etat: "Fonctionne", attestation_assurance_fournie: "non",
    }))).toMatchObject({ succes: "Mentions du document enregistrées." }); // + `valeurs` relues (PA-EDL-11)
  });

  it("hors portefeuille : le gérant d'un autre espace est refusé avant toute lecture de l'état des lieux", async () => {
    const voisin = await creerEspace("proprietaire_direct", "Espace fictif voisin PA-EDL-02");
    seConnecter(voisin.gerant);
    const avant = await photo();
    expect(await ajouterCompteur(org, a.bail, edlA, {}, formulaire({ type: "electricite" }))).toEqual({ erreur: "Accès refusé." });
    // Sous son propre identifiant d'espace, l'état des lieux de l'autre espace est introuvable : même refus que (B, A).
    expect((await ajouterCompteur(voisin.org, a.bail, edlA, {}, formulaire({ type: "electricite" }))).erreur).toBe(HORS_BAIL);
    expect(await photo()).toEqual(avant);
  });
});
