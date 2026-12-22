import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { consultationTest } from "../../socle/banc-artisans";
import { missionTest } from "../../socle/banc-missions";
import { deposerDevis } from "@/socle/choix-artisan";
import { livrerSuivi } from "@/socle/suivi-incidents";
import { repereIncident } from "@/socle/recidives";
import { voirImputation } from "@/socle/imputations";
import { emettreFinValidee, livrerRetourArtisan } from "@/socle/receptions-incidents";
import { livrerValidation } from "@/socle/validations-missions";
import { distribuer } from "@/socle/interventions/distribution";
import { dansTransaction } from "@/socle/transaction";

test.skipIf(!url)("devis envoyé • deux dépôts identiques, une seule notification privée, sans prix ni identité", () =>
  avecBase(async pool => {
    const b = await consultationTest(pool);
    const a = await b.devis("Alpha",14000);
    session.compte = a.compte;
    expect(await deposerDevis(pool,b.dossier,a.demandeId,a.offre)).toBe(a.devisId);
    const faits = await pool.query(
      "select cle,donnees from socle.evenements where organization_id=$1 and type='devis.envoye'",[b.org]);
    const donnees = { incident_id: b.dossier.incidentId, qualification_id: b.qualification, devis_id: a.devisId };
    expect(faits.rows).toEqual([{ cle: a.devisId, donnees }]);
    const recevoir = () => livrerRetourArtisan(pool,b.org,"devis.envoye");
    expect((await Promise.all([recevoir(),recevoir()])).sort()).toEqual(["succes","vide"]);
    // Un nouvel identifiant de transport ne duplique pas le devis.
    const envoyer = (org: string, contenu: object) => pool.query(
      "select socle.emettre($1,'devis.envoye',$2,$3)",[org,randomUUID(),contenu]);
    await envoyer(b.org,donnees);
    expect(await recevoir()).toBe("succes");
    await envoyer(b.org,{ ...donnees, qualification_id: randomUUID() });
    expect(await recevoir()).toBe("echec");
    const autre = await consultationTest(pool);
    await envoyer(autre.org,donnees);
    expect(await livrerRetourArtisan(pool,autre.org,"devis.envoye")).toBe("echec");
    expect((await pool.query(
      "select organization_id,reference_id from socle.receptions_incidents where reference_id=$1",
      [a.devisId])).rows).toEqual([{ organization_id: b.org, reference_id: a.devisId }]);
  }));

test.skipIf(!url).each([true,false])("travaux • dépôt en avance, reprise et validation unique, réexamen %s", async changement =>
  avecBase(async pool => {
    const t = await missionTest(pool);
    const { b, mission, date } = t;
    const type = changement ? "compte_rendu.a_reexaminer" : "compte_rendu.depose";
    const prestation = { intervention_id: mission.interventionId, creneau_id: date };
    await t.repondre({ accepte: true });
    await t.planifier();
    await t.commencer();
    const finir = () => t.finir({ ...t.rapport, causeDifferente: changement });
    const dates = await Promise.all([finir(),finir()]);
    expect(dates[0]).toEqual(dates[1]);
    await expect(t.finir({ ...t.rapport, causeDifferente: !changement })).rejects.toThrow("différent");
    const faits = async (nom: string) => (await pool.query(
      "select id,donnees from socle.evenements where organization_id=$1 and type=$2",[b.org,nom])).rows;
    const [rapport] = await faits(type);
    expect(await faits(type)).toEqual([{ id: rapport.id, donnees: prestation }]);
    expect(await faits(changement ? "compte_rendu.depose" : "compte_rendu.a_reexaminer")).toHaveLength(0);
    const livrer = () => livrerRetourArtisan(pool,b.org,type);
    const repondre = (id = rapport.id) => dansTransaction(pool,db => emettreFinValidee(db,b.dossier,id));
    expect(await livrerSuivi(pool,b.org,"artisan.choisi")).toBe("succes");
    expect(await livrerSuivi(pool,b.org,"intervention.acceptee")).toBe("succes");
    expect(await livrer()).toBe("echec");
    await expect(repondre()).rejects.toThrow("attendu");
    expect(await livrerSuivi(pool,b.org,"intervention.planifiee")).toBe("succes");
    await pool.query("select socle.reprendre($1,$2,'07','TRAVAUX-10')",[b.org,rapport.id]);
    expect(await livrer()).toBe("succes");
    expect(await livrer()).toBe("vide");
    session.compte = b.bailleur;
    expect(await voirImputation(pool,b.dossier,"bailleur")).toMatchObject({
      causeDifferente: changement, revisable: changement, revision: null,
    });
    expect((await repereIncident(pool,b.dossier,"bailleur")).action?.geste).toBe("resolu");
    expect(await faits("intervention.terminee")).toHaveLength(0);
    await expect(repondre(randomUUID())).rejects.toThrow("attendu");
    // Simuler le signal du service de validation de 07, réservé à 11/20.
    const ids = await Promise.all([repondre(),repondre()]);
    expect(new Set(ids).size).toBe(1);
    const retour = { intervention_id: mission.interventionId, compte_rendu_id: rapport.id };
    expect(await faits("intervention.terminee")).toEqual([{ id: ids[0], donnees: retour }]);
    await distribuer(pool,b.org);
    const reception = async () => (await pool.query(
      "select evenement_id from socle.validations_missions where organization_id=$1",[b.org])).rows;
    expect(await reception()).toEqual([{ evenement_id: ids[0] }]);
    for (const id of [rapport.id,randomUUID()]) {
      await pool.query("select socle.emettre($1,'intervention.terminee',$2,$3)",
        [b.org,randomUUID(),{ ...retour, compte_rendu_id: id }]);
      expect(await livrerValidation(pool,b.org)).toBe(id === rapport.id ? "succes" : "echec");
    }
    expect(await reception()).toEqual([{ evenement_id: ids[0] }]);
    expect(await faits("facture.validee")).toHaveLength(0);
    const traces = (await pool.query(
      "select * from socle.journal where organization_id=$1 and evenement_id=$2 order by numero",[b.org,rapport.id])).rows;
    expect(traces.map(l => l.etat)).toEqual(["attente","echec","reprise","succes"]);
    for (const prive of [t.photo.photoId,t.a.compte,t.rapport.travaux,t.rapport.cause,b.locataire,b.bailleur]) {
      expect(JSON.stringify(traces)).not.toContain(prive);
    }
    await expect(pool.query(readFileSync("supabase/retours-arriere/20261222135428_socle_receptions_travaux.retour.sql","utf8")))
      .rejects.toThrow("Retour refusé");
  }));

test.skipIf(!url)("échanges de travaux • ni lecture ni mutation directe dans les deux domaines", () =>
  avecBase(async pool => {
    for (const nom of ["socle.receptions_incidents","socle.validations_missions"]) {
      const droits = await pool.query(
        `select relrowsecurity and not has_table_privilege('authenticated',oid,'select, insert, update, delete')
          and not has_table_privilege('anon',oid,'select, insert, update, delete')
          and not has_table_privilege('service_role',oid,'select, insert, update, delete') protegee
          from pg_class where oid=$1::regclass`,[nom]);
      expect(droits.rows).toEqual([{ protegee: true }]);
    }
  }));
