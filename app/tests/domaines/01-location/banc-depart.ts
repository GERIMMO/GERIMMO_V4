import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { session } from "./banc-signature";
import { situation } from "./banc-constat";
import { exemplaireSortie } from "@/socle/exemplaire-sortie";
import { figerSortie, signerSortie, lireSortie, type SourceSortie } from "@/socle/sortie-logement";

export async function bancDepart(
  pool: Pool, avecEntree = true, entreeSignee?: Awaited<ReturnType<typeof situation>>,
) {
  const b = entreeSignee ?? await situation(pool, 20);
  if (avecEntree && !entreeSignee) await b.signerLesDeux();
  session.compte = b.bailleur;
  const visiteId = randomUUID();
  const grille = structuredClone(b.grille);
  grille.pieces[0].elements[0].observation = "Rayure près du mur <test>";
  grille.pieces[0].elements[0].etat = "usage";
  grille.compteurs[0].index = "21";
  const dossier: Awaited<ReturnType<SourceSortie["dossier"]>> = {
    ...b.dossier, etablieLe: b.jour, restitutionLe: b.jour, absenceEntreeConfirmee: !avecEntree,
    adresses: [{ compteId: b.locataire, adresse: "5 rue du Départ" }],
    visite: { ...b.dossier.visite, visiteId, type: "sortie",
      saisie: { visiteId, grille, revision: randomUUID(), precedente: null } },
  };
  const source: SourceSortie = { dossier: async () => dossier, preuve: b.source.preuve };
  const faits = async () => (await pool.query(
    "select id,donnees,type,cle from socle.evenements where organization_id=$1", [b.c.organisationId])).rows;
  return {
    ...b, entree: b, dossier, grille, visiteId, faits, source,
    figer: () => figerSortie(pool, b.c, source),
    lire: () => lireSortie(pool, b.c),
    signer: (id: string) => signerSortie(pool, b.c, source, id),
    copie: () => exemplaireSortie(pool, b.c),
  };
}
