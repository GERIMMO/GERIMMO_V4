import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { avecBase, logement, session, url } from "../../socle/banc-intervention";
import { localisationIncident } from "@/domaines/07-incidents/signalement";
import { gestePossible } from "@/domaines/07-incidents/recidive";
import { declarerIncident, qualifierIncident } from "@/socle/signalements";
import { changerCloture, repereIncident } from "@/socle/recidives";
import { dansTransaction } from "@/socle/transaction";

const position = { piece: "salle de bains", element: "robinet" };
const classer = { geste: "sans_suite", numero: 1 } as const;

test("localisation • les deux précisions vont ensemble et ne remplacent pas le lot du bail", () => {
  expect(localisationIncident()).toBeUndefined();
  expect(localisationIncident({ piece: "", element: " " })).toBeUndefined();
  expect(localisationIncident({ piece: "  Salle   de  bains ", element: " ROBINET " })).toEqual(position);
  for (const valeur of [{ ...position, piece: "" },{ ...position, element: " " },
    { ...position, element: "a".repeat(81) },{ ...position, lotId: randomUUID() }]) {
    expect(() => localisationIncident(valeur)).toThrow();
  }
  expect(gestePossible(0,false,true,false)).toBeNull();
  expect(gestePossible(0,false,true,true)).toEqual({ numero: 1, geste: "resolu" });
  expect(gestePossible(1,true,true,true)).toEqual({ numero: 1, geste: "rouvrir" });
});

test.skipIf(!url)("récidive • distinguer le rejeu, la panne encore ouverte, une autre pièce et la récidive après clôture", () =>
  avecBase(async pool => {
    const b = await logement(pool);
    const creer = (localisation = position, cle = randomUUID()) =>
      declarerIncident(pool,{ ...b.proprietaire, localisation, cle },b.depot);
    const cle = randomUUID();
    session.compte = b.bailleur;
    const initial = await creer(position,cle);
    expect(await creer({ piece: " Salle de bains", element: "ROBINET" },cle)).toEqual(initial);
    await expect(creer({ ...position, element: "miroir" },cle)).rejects.toThrow("différent");
    const voir = (d: typeof initial) => repereIncident(pool,d,"bailleur");
    expect(await voir(initial)).toEqual({ localisation: position, precedent: null, clos: false, action: classer });
    const second = await creer();
    expect((await voir(second)).precedent).toEqual({ dossier: initial.incidentId, recidive: false });
    await changerCloture(pool,initial,classer);
    expect((await voir(second)).precedent?.recidive).toBe(false);
    await Promise.all([changerCloture(pool,second,classer),changerCloture(pool,second,classer)]);
    await expect(qualifierIncident(pool,second,{ imputation: "bailleur", justification: "Essai" })).rejects.toThrow("clos");
    for (const autre of [{ ...position,piece: "cuisine" },{ ...position,element: "douche" }]) {
      expect((await voir(await creer(autre))).precedent).toBeNull();
    }
    const suivant = await creer();
    const lien = { dossier: second.incidentId, recidive: true };
    expect((await voir(suivant)).precedent).toEqual(lien);
    await changerCloture(pool,second,{ numero: 1, geste: "rouvrir" });
    await changerCloture(pool,second,classer);
    expect((await voir(second)).clos).toBe(false);
    expect((await voir(suivant)).precedent).toEqual(lien);
    await changerCloture(pool,second,{ numero: 2, geste: "sans_suite" });
    await expect(changerCloture(pool,second,{ numero: 1, geste: "rouvrir" })).rejects.toThrow("Actualisez");
    const { rows } = await pool.query(
      "select donnees from socle.evenements where organization_id=$1 and type='incident.signale'",[b.organisationId]);
    expect(rows).toHaveLength(5);
    expect(JSON.stringify(rows)).not.toContain("robinet");
    session.compte = b.locataire;
    expect(await repereIncident(pool,suivant,"locataire")).toMatchObject({ precedent: lien, action: null });
    await expect(changerCloture(pool,suivant,classer)).rejects.toThrow("refusé");
    await expect(pool.query(readFileSync("supabase/retours-arriere/20261222122004_socle_clotures_incidents.retour.sql","utf8")))
      .rejects.toThrow("Retour refusé");
  }));

test.skipIf(!url)("récidive • même robinet dans un autre lot ou un bail suivant, aucun rapprochement ni accès étranger", () =>
  avecBase(async pool => {
    const b = await logement(pool), autre = await logement(pool);
    const { organisationId, lotId } = b;
    session.compte = b.bailleur;
    const creer = (lot: string) => declarerIncident(pool,{ ...b.proprietaire, lotId: lot,
      cle: randomUUID(), localisation: position },b.depot);
    const initial = await creer(lotId);
    await changerCloture(pool,initial,classer);
    const voisin = randomUUID();
    await dansTransaction(pool,async db => {
      await db.query(`insert into public.lots(id,organization_id,bien_id,nom,etat)
        select $1,organization_id,bien_id,'Autre','disponible' from public.lots where id=$2`,[voisin,lotId]);
      await db.query(`insert into public.detentions(organization_id,lot_id,person_id,quote_part,date_debut)
        select organization_id,$1,person_id,100,'2024-01-01' from public.detentions where lot_id=$2`,[voisin,lotId]);
    });
    const premier = await creer(voisin);
    await changerCloture(pool,premier,classer);
    expect((await repereIncident(pool,await creer(voisin),"bailleur")).precedent?.dossier).toBe(premier.incidentId);
    await dansTransaction(pool,async db => {
      await db.query("update public.baux set etat='termine',date_sortie_reelle='2025-12-01' where id=$1",[b.bailId]);
      await db.query(`insert into public.baux(id,organization_id,lot_id,type,etat,loyer_hc,charges,date_debut,locataire_principal)
        select $1,organization_id,lot_id,type,'actif',800,100,'2026-01-01',locataire_principal
          from public.baux where id=$2`,[randomUUID(),b.bailId]);
    });
    const second = await creer(lotId);
    expect((await repereIncident(pool,second,"bailleur")).precedent).toBeNull();
    session.compte = b.locataire;
    await expect(repereIncident(pool,initial,"locataire")).rejects.toThrow("refusé");
    expect((await repereIncident(pool,second,"locataire")).precedent).toBeNull();
    session.compte = autre.bailleur;
    await expect(repereIncident(pool,initial,"bailleur")).rejects.toThrow("refusé");
    await expect(changerCloture(pool,second,classer)).rejects.toThrow("refusé");
    await expect(pool.query("update socle.clotures_incidents set organization_id=$1 where organization_id=$2",
      [autre.organisationId,organisationId])).rejects.toMatchObject({ code: "23503" });
    const securite = await pool.query(
      `select relrowsecurity and not has_table_privilege('authenticated',oid,'select, insert, update, delete')
         and not has_table_privilege('anon',oid,'select, insert, update, delete')
         and not has_table_privilege('service_role',oid,'select, insert, update, delete') protegee
       from pg_class where oid='socle.clotures_incidents'::regclass`);
    expect(securite.rows).toEqual([{ protegee: true }]);
  }));
