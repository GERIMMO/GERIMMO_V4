import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { avecBase, logement, session, url } from "../../socle/banc-intervention";
import { mesLogements } from "@/socle/interventions/acces";
import { executer } from "@/socle/interventions/commandes";
import { joindreAuBot } from "@/socle/interventions/bot";
import { declarerMonIncident } from "@/app/actions/incidents";

test("bot • l’ancienne action locataire refuse tout dépôt pendant le parcours intégré", async () => {
  const cible = "postgresql://postgres@127.0.0.1:55487/gerimmo_ci_socle";
  const local = {
    GERIMMO_PARCOURS_LOCAL: "1", SUPALOCAL_DB: cible, SOCLE_TEST_DB: cible,
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3100",
  };
  try {
    for (const [cle,valeur] of Object.entries(local)) vi.stubEnv(cle,valeur);
    expect(await declarerMonIncident(randomUUID(),{},new FormData())).toEqual({
      erreur: "Reprenez votre signalement avec l’assistant dans Mes demandes.",
    });
  } finally { vi.unstubAllEnvs(); }
});

test.skipIf(!url)("bot • photo privée avant confirmation, interruption, remplacement, réponse perdue et un seul événement", () =>
  avecBase(async pool => {
    const b = await logement(pool);
    const { organisationId, lotId, bailId } = b;
    const contexte = { organisationId,lotId,bailId };
    session.compte = b.locataire;
    const consulter = async () => (await mesLogements(pool,{ role: "locataire", organisationId }))[0]?.reprise;
    const fichier = new File([new Uint8Array(b.piece.contenu)],"absent-du-journal.png");
    const premier = await joindreAuBot(pool,contexte,b.saisie.cle,fichier);
    expect(premier.apercu).toMatch(/^data:image\/jpeg;base64,/);
    expect(await consulter()).toEqual(premier);
    expect((await pool.query("select id from socle.signalements where organization_id=$1",[organisationId])).rows).toEqual([]);
    session.compte = b.bailleur;
    expect((await mesLogements(pool,{ role: "bailleur",organisationId }))[0].reprise).toBeNull();
    session.compte = b.locataire;
    const photo = await joindreAuBot(pool,contexte,randomUUID(),fichier);
    const saisie = { ...b.saisie, urgent: false, cle: photo.cle, photoId: photo.photoId };
    expect(await consulter()).toEqual(photo);
    const envoyer = () => executer(pool,{ action: "signaler", saisie });
    await expect(executer(pool,{ action: "signaler", saisie: { ...b.saisie, photoId: premier.photoId } })).rejects.toThrow("Photo");
    await expect(executer(pool,{ action: "signaler", saisie: { ...saisie, cle: randomUUID() } })).rejects.toThrow("Photo");
    await expect(executer(pool,{ action: "signaler", saisie: { ...saisie, titre: "Autre entrée" } })).rejects.toThrow("refusé");
    await Promise.all([envoyer(),envoyer()]);
    expect(await consulter()).toBeNull();
    const suite = await joindreAuBot(pool,contexte,randomUUID(),fichier);
    await envoyer();
    expect(await consulter()).toEqual(suite);
    const { rows } = await pool.query(
      `select s.id,s.photo_id,s.demande->>'description' description,e.donnees
       from socle.signalements s join socle.evenements e on e.organization_id=s.organization_id and e.type='incident.signale'
       where s.organization_id=$1`,[organisationId]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ photo_id: photo.photoId, description: "", donnees: { incident_id: rows[0].id } });
    expect(JSON.stringify(rows[0].donnees)).not.toContain(photo.photoId);
  }));

test.skipIf(!url)("bot • impossible de reprendre ou confirmer à la place du locataire ou après retrait de ses droits", () =>
  avecBase(async pool => {
    const b = await logement(pool), autre = await logement(pool);
    const { organisationId, lotId, bailId } = b;
    const piece = new File([new Uint8Array(b.piece.contenu)],"avant.png");
    session.compte = b.locataire;
    const photo = await joindreAuBot(pool,{ organisationId, lotId, bailId },b.saisie.cle,piece);
    const envoyer = () => executer(pool,{ action: "signaler", saisie: { ...b.saisie, photoId: photo.photoId } });
    await pool.query("update public.memberships set status='inactive' where organization_id=$1 and account_id=$2",
      [organisationId,b.locataire]);
    for (const compte of [autre.locataire, b.bailleur, b.locataire]) {
      session.compte = compte;
      expect(await mesLogements(pool,{ role: "locataire",organisationId })).toEqual([]);
      await expect(envoyer()).rejects.toThrow("refusé");
    }
    expect((await pool.query("select id from socle.signalements where organization_id=$1",[organisationId])).rows).toEqual([]);
  }));
