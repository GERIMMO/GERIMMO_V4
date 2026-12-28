import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { enregistrerEncaissement } from "@/socle/encaissements";
import { livrerLoyer } from "@/socle/livraison-loyer";
import { archiverPiece } from "@/socle/archives-loyer";
import { remettrePiece, reprendreRemise } from "@/socle/remise-loyer";
import { bailDeTest, poolDeTest, url } from "./banc-paiement";

const session = vi.hoisted(() => ({ compte: "" }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({
      data: { user: session.compte ? { id: session.compte } : null },
      error: null,
    }) },
  }),
}));

test.skipIf(!url)("archivage SQL, quittance unique, consentement et panne après remise R3", async () => {
  const pool = poolDeTest();
  const compte = randomUUID();
  try {
    const { organisationId, bailId } = await bailDeTest(pool, compte);
    session.compte = compte;
    for (const role of ["anon", "authenticated", "service_role"]) {
      const acces = await pool.query(`select relrowsecurity and not
        has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE') as isole
        from pg_class where oid in ('socle.archives_loyer'::regclass, 'socle.journal_archives_loyer'::regclass)`,
        [role]);
      expect(acces.rows).toEqual([{ isole: true }, { isole: true }]);
    }
    const payer = async (montantCentimes: number) => {
      const p = await enregistrerEncaissement(pool, {
        organisationId, bailId, cle: randomUUID(), datePaiement: "2024-01-08", montantCentimes, mode: "virement",
      });
      expect(await livrerLoyer(pool, organisationId)).toBe("succes");
      return (await pool.query("select id from socle.imputations_loyer where organization_id = $1 and evenement_id = $2",
        [organisationId, p.evenementId])).rows[0].id as string;
    };
    const lire = async (id: string) => (await pool.query(
      "select * from socle.archives_loyer where organization_id = $1 and document_id = $2",
      [organisationId, id],
    )).rows[0];
    const faits = async () => (await pool.query(
      "select donnees from socle.evenements where organization_id = $1 and type = 'quittance.emise'", [organisationId],
    )).rows;
    const archiver = (id: string) => archiverPiece(pool, organisationId, id);
    const recu = await payer(30_000);
    await pool.query("update public.organizations set address_line1 = null where id = $1", [organisationId]);
    expect(await archiver(recu)).toBe("en_attente");
    expect(await lire(recu)).toBeUndefined();
    await pool.query(`update public.organizations set address_line1='1 rue de Test', postal_code='75001', city='Paris'
      where id = $1`, [organisationId]);
    expect(await archiverPiece(pool, randomUUID(), recu)).toBe("vide");
    expect(await archiver(recu)).toBe("papier");
    const papier = await lire(recu);
    expect(papier.contenu).toContain("300,00 €");
    expect(papier.contenu).toContain("600,00 €");
    expect(await faits()).toHaveLength(0);

    const email = "destinataire@test.invalid";
    const personne = (await pool.query("select locataire_principal from public.baux where id=$1", [bailId]))
      .rows[0].locataire_principal;
    await pool.query("update public.persons set email=$2 where id=$1", [personne, email]);
    await pool.query(`insert into public.consentements_documents_locataire
      (organization_id, person_id, adresse_email, quittances_electroniques, quittances_modifie_le)
      values ($1,$2,$3,true,now())`, [organisationId, personne, email]);
    const finale = await payer(60_000);
    expect((await Promise.all([archiver(finale), archiver(finale)])).sort()).toEqual(["attente", "deja_archive"]);
    const exemplaire = await lire(finale);
    expect(exemplaire.contenu).toContain("Total reçu · 900,00 €");
    expect(exemplaire.contenu).toContain("800,00 €");
    expect(exemplaire.contenu).toContain("100,00 €");
    expect(await faits()).toEqual([{ donnees: { quittance_id: exemplaire.quittance_id, bail_id: bailId } }]);
    expect(await lire(recu)).toEqual(papier);

    const livrees = new Map<string, string>();
    const remettreUneFois = vi.fn(async (id: string, destinataire: string, contenu: string) => {
      if (livrees.has(id)) return;
      livrees.set(id, contenu);
      throw new Error("Panne fictive après acceptation pour " + destinataire);
    });
    const remettre = (id: string) => remettrePiece(pool, organisationId, id, { remettreUneFois });
    expect(await remettrePiece(pool, randomUUID(), finale, { remettreUneFois })).toBe("vide");
    expect(await remettre(recu)).toBe("vide");
    expect(remettreUneFois).not.toHaveBeenCalled();
    expect(await remettre(finale)).toBe("echec");
    expect(await remettre(finale)).toBe("vide");
    await expect(reprendreRemise(pool, randomUUID(), finale, "TEST-09")).rejects.toThrow("indisponible");
    await expect(reprendreRemise(pool, organisationId, finale, email)).rejects.toThrow("invalide");
    await reprendreRemise(pool, organisationId, finale, "TEST-09");
    expect((await Promise.all([remettre(finale), remettre(finale)])).sort()).toEqual(["remis", "vide"]);
    expect(remettreUneFois.mock.calls).toEqual([[finale, email, exemplaire.contenu], [finale, email, exemplaire.contenu]]);
    expect(livrees.size).toBe(1);
    expect(await faits()).toHaveLength(1);
    expect((await lire(finale)).contenu).toBe(exemplaire.contenu);
    const journal = (await pool.query(
      "select * from socle.journal_archives_loyer where organization_id=$1 and document_id=$2 order by numero",
      [organisationId, finale],
    )).rows;
    expect(journal.map((j) => j.etat)).toEqual(["attente", "en_cours", "echec", "reprise", "en_cours", "remis"]);
    expect(journal[3].ticket).toBe("TEST-09");
    expect(JSON.stringify(journal)).not.toContain(email);
    expect(JSON.stringify(journal)).not.toContain("Panne fictive");

    await pool.query(`insert into public.appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
      values ($1,$2,'2024-02-01','2024-02-05',800,100,900)`, [organisationId, bailId]);
    const autre = await payer(90_000);
    expect(await archiver(autre)).toBe("attente");
    await pool.query("update public.consentements_documents_locataire set quittances_electroniques=false where person_id=$1",
      [personne]);
    expect(await remettre(autre)).toBe("papier");
    expect(remettreUneFois).toHaveBeenCalledTimes(2);
    await pool.query(`insert into public.appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
      values ($1,$2,'2024-03-01','2024-03-05',800,100,900)`, [organisationId, bailId]);
    const sansAccord = await payer(90_000);
    expect(await archiver(sansAccord)).toBe("papier");
    expect((await lire(sansAccord)).canal).toBe("papier");
    expect(await remettre(sansAccord)).toBe("vide");
    expect(remettreUneFois).toHaveBeenCalledTimes(2);
    expect(await faits()).toHaveLength(3);

    await pool.query(`insert into public.appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
      values ($1,$2,'2024-04-01','2024-04-05',800,100,900)`, [organisationId, bailId]);
    await pool.query(`update public.consentements_documents_locataire
      set quittances_electroniques=true, quittances_modifie_le=now() where person_id=$1`, [personne]);
    const bloquee = await payer(90_000);
    expect(await archiver(bloquee)).toBe("attente");
    // Avant que le premier appel réponde, simuler le délai puis une reprise.
    const tardive = await remettrePiece(pool, organisationId, bloquee, {
      async remettreUneFois(id, _adresse, texte) {
        livrees.set(id, texte);
        const reprendre = () => reprendreRemise(pool, organisationId, id, "TEST-10");
        await expect(reprendre()).rejects.toThrow("indisponible");
        await pool.query(`update socle.archives_loyer set tentative_le = now() - interval '16 minutes'
          where organization_id = $1 and document_id = $2`, [organisationId, id]);
        await reprendre();
        expect(await remettre(id)).toBe("remis");
        throw new Error("Ancienne tentative en retard");
      },
    });
    expect(tardive).toBe("tentative_expiree");
    expect((await lire(bloquee)).etat).toBe("remis");
    expect(livrees.size).toBe(2);
    expect(await faits()).toHaveLength(4);

    const retour = await pool.connect();
    try {
      await retour.query("begin");
      const sql = readFileSync("supabase/retours-arriere/20261220184030_socle_archives_loyer.retour.sql", "utf8");
      await expect(retour.query(sql)).rejects.toThrow("Retour refusé");
    } finally {
      await retour.query("rollback");
      retour.release();
    }
  } finally {
    session.compte = "";
    await pool.end();
  }
}, 30_000);
