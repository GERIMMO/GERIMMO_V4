import type { Pool, PoolClient } from "pg";
import { expect, test } from "vitest";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { consultationTest, entreprise, travaux } from "../../socle/banc-artisans";
import { chercherArtisans } from "@/socle/interventions/acces";
import { deposerDevis } from "@/socle/choix-artisan";

// Les décisions passent par les fonctions historiques et une identité fictive
// du banc, sans envoi du message d’invitation.
async function agir(
  pool: Pool, compte: string, sql: string, params: unknown[] = [],
  avantValidation?: (db: PoolClient) => Promise<void>,
) {
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query(`select set_config('request.jwt.claims',json_build_object(
      'sub',$1::text,'role','authenticated','aal','aal2')::text,true)`,[compte]);
    await db.query("set local role authenticated");
    const resultat = await db.query(sql,params);
    await avantValidation?.(db);
    await db.query("commit");
    return resultat.rows[0];
  } catch (e) {
    await db.query("rollback");
    throw e;
  } finally { db.release(); }
}

type Dossier = Awaited<ReturnType<typeof consultationTest>>;
async function trouver(pool: Pool, b: Dossier, id: string, critere = travaux) {
  session.compte = b.bailleur;
  return (await chercherArtisans(pool,b.dossier,critere)).find(a => a.id === id);
}

test.skipIf(!url)("réseau • invitation privée acceptée, visibilité limitée au propriétaire puis publication volontaire", () =>
  avecBase(async pool => {
    const b = await consultationTest(pool);
    const voisin = await consultationTest(pool);
    const { artisanId: id, compte } = await entreprise(pool);
    const visibilite = "select public.definir_ma_visibilite($1)";
    await agir(pool,compte,visibilite,["privee"]);
    await expect(agir(pool,b.bailleur,visibilite,["publique"])).rejects.toThrow("Accès refusé");
    const { invitation } = await agir(pool,b.bailleur,
      "select public.preparer_invitation_artisan($1,$2,'Plomberie','plomberie') invitation",
      [b.org,compte+"@test.invalid"]);
    expect(invitation.id).toBeTruthy();
    expect(await trouver(pool,b,id)).toBeUndefined();
    await expect(b.demander(id)).rejects.toThrow("indisponible");
    const { reponse } = await agir(pool,compte,
      "select public.repondre_invitation_artisan($1,true) reponse",[invitation.id]);
    expect(reponse.etat).toBe("acceptee");
    const attendu = { id,nom:"Plomberie de test",absentJusquAu:null };
    expect(await trouver(pool,b,id)).toEqual(attendu);
    expect(await trouver(pool,voisin,id)).toBeUndefined();
    await expect(voisin.demander(id)).rejects.toThrow("indisponible");
    await expect(chercherArtisans(pool,b.dossier,travaux)).rejects.toThrow("refusé");
    await agir(pool,compte,visibilite,["publique"]);
    expect(await trouver(pool,voisin,id)).toEqual(attendu);
    await agir(pool,compte,visibilite,["privee"]);
    expect(await trouver(pool,voisin,id)).toBeUndefined();
    expect(await trouver(pool,b,id)).toEqual(attendu);
    expect(await b.demander(id)).toBeTruthy();
  }));

test.skipIf(!url)("réseau • un profil public ne dispense ni de validation ni du métier ni de la zone", () =>
  avecBase(async pool => {
    const b = await consultationTest(pool);
    const { artisanId:id } = await entreprise(pool);
    const chauffage = { ...travaux, metier:"chauffage" as const };
    expect(await trouver(pool,b,id,chauffage)).toBeUndefined();
    await expect(b.demander(id,chauffage)).rejects.toThrow("indisponible");
    expect(await trouver(pool,b,id)).toBeTruthy();
    await pool.query("update public.artisan_zones set code_postal='33' where artisan_id=$1",[id]);
    await expect(b.demander(id)).rejects.toThrow("indisponible");
    expect(await trouver(pool,b,id)).toBeUndefined();
    await pool.query("update public.artisan_zones set code_postal='75001' where artisan_id=$1",[id]);
    await pool.query("update public.artisans set statut_plateforme='en_attente' where id=$1",[id]);
    expect(await trouver(pool,b,id)).toBeUndefined();
    await expect(b.demander(id)).rejects.toThrow("indisponible");
  }));

test.skipIf(!url)("Q30 • date de fin courante uniquement, refus en base après affichage puis nouvel envoi possible", () =>
  avecBase(async pool => {
    const b = await consultationTest(pool);
    const { artisanId: id, compte } = await entreprise(pool);
    const absence = (du: number,au: number) => agir(pool,compte,
      "select public.declarer_mon_absence(public.aujourdhui_paris()+$1::int,public.aujourdhui_paris()+$2::int) id",
      [du,au]);
    await absence(2,5);
    expect(await trouver(pool,b,id)).toEqual({id,nom:"Plomberie de test",absentJusquAu:null});
    const {id:jour} = await absence(0,0);
    await expect(b.demander(id)).rejects.toThrow("Artisan absent");
    expect(await trouver(pool,b,id)).toEqual({id,nom:"Plomberie de test",absentJusquAu:b.jour.split("-").reverse().join("/")});
    await expect(pool.query(`insert into socle.devis_artisans
      (organization_id,incident_id,artisan_id,demande_par,demande_le) values($1,$2,$3,$4,public.aujourdhui_paris()-1)`,
      [b.org,b.dossier.incidentId,id,b.bailleur])).rejects.toThrow("Artisan absent");
    expect((await pool.query("select * from socle.devis_artisans where organization_id=$1",[b.org])).rowCount).toBe(0);
    await agir(pool,compte,"select public.retirer_mon_absence($1)",[jour]);
    expect((await trouver(pool,b,id))?.absentJusquAu).toBeNull();
    expect(await b.demander(id)).toBeTruthy();
  }));

test.skipIf(!url)("Q30 • un rejeu, la réponse et le choix d’un devis déjà demandé restent possibles", () =>
  avecBase(async pool => {
    const b = await consultationTest(pool);
    const { artisanId, compte } = await entreprise(pool);
    const demande = await b.demander(artisanId);
    await agir(pool,compte,"select public.declarer_mon_absence(public.aujourdhui_paris()-1,public.aujourdhui_paris()+1)");
    expect(await b.demander(artisanId)).toBe(demande);
    session.compte = compte;
    const devisId = await deposerDevis(pool,b.dossier,demande,{centimes:9800,emisLe:b.jour,valableJusquAu:b.jour});
    session.compte = b.bailleur;
    await b.choisir({ artisanId,devisId,centimes:9800,confirme:true });
    expect(await b.missions()).toHaveLength(1);
    expect(await b.faits()).toHaveLength(1);
  }));

test.skipIf(!url)("Q30 • l’envoi attend la déclaration concurrente puis relit la nouvelle absence", () =>
  avecBase(async pool => {
    const b = await consultationTest(pool);
    const { artisanId, compte } = await entreprise(pool);
    expect((await trouver(pool,b,artisanId))?.absentJusquAu).toBeNull();
    let envoi: Promise<PromiseSettledResult<string>[]> | undefined;
    await agir(pool,compte,
      "select public.declarer_mon_absence(public.aujourdhui_paris(),public.aujourdhui_paris())",[],
      async db => {
        // La déclaration n’est pas encore visible dans la seconde connexion.
        // Observer l’attente réelle évite de supposer un ordre avec une minuterie.
        envoi = Promise.allSettled([b.demander(artisanId)]);
        await expect.poll(async () => (await db.query(
          `select exists(select 1 from pg_locks
             where locktype='advisory' and not granted and pg_backend_pid()=any(pg_blocking_pids(pid))) as attente`
        )).rows[0].attente).toBe(true);
      });
    expect(await envoi).toMatchObject([{status:"rejected",reason:{message:"Artisan absent. Actualisez la recherche."}}]);
    expect((await pool.query("select * from socle.devis_artisans where organization_id=$1",[b.org])).rowCount).toBe(0);
  }));
