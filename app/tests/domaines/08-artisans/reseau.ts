import { chromium } from "@playwright/test";
import { ecranDomaine } from "../../socle/navigateur";
import { lireVisibiliteInscription } from "@/domaines/08-artisans/visibilite-inscription";
import type { Pool, PoolClient } from "pg";
import { expect, test } from "vitest";
import { avecBase, session, url } from "../../socle/banc-intervention";
import { consultationTest, entreprise, travaux } from "../../socle/banc-artisans";
import { chercherArtisans } from "@/socle/interventions/acces";
import { deposerDevis } from "@/socle/choix-artisan";

test("08-05 • un choix unique et un accord explicite sont nécessaires pour publier", () => {
  const lire = (choix: string[], accords: string[]) => {
    const formulaire = new FormData();
    for (const valeur of choix) formulaire.append("diffusion_profil", valeur);
    for (const valeur of accords) formulaire.append("accord_publication", valeur);
    return lireVisibiliteInscription(formulaire);
  };
  expect(lire(["publique"], ["oui"])).toBe("publique");
  expect(lire(["privee"], [])).toBe("privee");
  for (const valeurs of [[], ["non"], ["oui","oui"]]) expect(lire(["publique"], valeurs)).toBeNull();
  for (const choix of [[], ["autre"], ["privee"], ["privee","publique"], ["publique","publique"]]) {
    expect(lire(choix, ["oui"])).toBeNull();
  }
});

test("08-05 • le réseau est proposé sans précocher l’accord, le privé reste possible", async () => {
  const afficher = await ecranDomaine("08-artisans","banc-choix.tsx","/artisan/inscription");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    for (const width of [390,1440]) {
      const page = await navigateur.newPage({ viewport: { width, height: 844 } });
      page.setDefaultTimeout(4000);
      await afficher(page);
      const publicApresControle = page.getByRole("radio", { name: /Profil public après vérification du SIRET et validation/ });
      const prive = page.getByRole("radio", { name: "Garder mon profil privé" });
      const accord = page.getByRole("checkbox", { name: /J’accepte/ });
      const valeurs = () => page.locator("form").evaluate(f =>
        f instanceof HTMLFormElement && f.checkValidity() ? Object.fromEntries(new FormData(f)) : null);
      expect(await publicApresControle.isChecked()).toBe(true);
      expect(await accord.isChecked()).toBe(false);
      expect(await valeurs()).toBeNull();
      const texte = await page.getByRole("group", { name: "Visibilité de mon entreprise" }).innerText();
      expect(texte).toContain("téléphone et votre adresse électronique restent hors des résultats");
      expect(texte).toContain("Une invitation ne rend pas votre profil public");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await accord.focus();
      await page.keyboard.press("Space");
      expect(await valeurs()).toEqual({ diffusion_profil: "publique", accord_publication: "oui" });
      await prive.check();
      expect(await accord.count()).toBe(0);
      expect(await valeurs()).toEqual({ diffusion_profil: "privee" });
      await publicApresControle.check();
      expect(await accord.isChecked()).toBe(false);
      expect(await valeurs()).toBeNull();
      await page.close();
    }
  } finally { await navigateur.close(); }
}, 30000);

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
