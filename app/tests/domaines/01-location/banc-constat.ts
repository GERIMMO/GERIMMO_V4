import { randomBytes, randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { nouveauCompte, session } from "./banc-signature";
import { exemplaireEntree } from "@/socle/exemplaire-entree";
import {
  demanderComplement, figerEntree, lireEntree, signerEntree, type DemandeEntree, type SourceEntree,
} from "@/socle/entree-logement";
import { bailDeTest } from "./banc-paiement";

export async function situation(pool: Pool, anciennete = 0) {
  const bailleur = randomUUID();
  session.compte = bailleur;
  const c = await bailDeTest(pool, bailleur);
  const locataire = await nouveauCompte(pool, c.organisationId, "locataire");
  const { rows: [b] } = await pool.query(
    `select lot_id,locataire_principal,(public.aujourdhui_paris()-$2::int)::text as entree,
      public.aujourdhui_paris()::text as jour,(public.aujourdhui_paris()-27)::text as debut
      from public.baux where id=$1`, [c.bailId, anciennete]);
  await pool.query("update public.persons set account_id=$1 where id=$2", [locataire, b.locataire_principal]);
  const visiteId = randomUUID();
  const elements = ["Sol", "Murs", "Plafond", "Radiateur"].map(element => ({
    id: randomUUID(), element, etat: "bon", observation: "Marque <test>", photo: null,
  }));
  const chauffage = elements[3].id;
  const grille = {
    pieces: [{ id: randomUUID(), nom: "Séjour", elements }],
    compteurs: [{ id: randomUUID(), designation: "Eau (m³)", index: "10,25" }],
    cles: [{ id: randomUUID(), designation: "Entrée", quantite: "2" }],
  };
  const dossier: Awaited<ReturnType<SourceEntree["dossier"]>> = {
    lotId: b.lot_id, domicileBailleur: "2 rue du Test", etablieLe: b.entree, remiseClesLe: b.entree,
    contradictoireSurPlace: true, releves: ["Eau (m³)"], chauffage: [chauffage],
    visite: {
      ...c, visiteId, auteurId: bailleur, type: "entree", signee: false, equipements: ["Radiateur"],
      cleCopie: randomBytes(32).toString("base64"),
      saisie: { visiteId, revision: randomUUID(), precedente: null, grille },
    },
  };
  type Preuve = NonNullable<Awaited<ReturnType<SourceEntree["preuve"]>>>;
  const preuves = new Map<string, Preuve>();
  const source: SourceEntree = {
    dossier: async () => dossier,
    preuve: async (_, id) => preuves.get(id) ?? null,
    premierMois: async (_, lot, org) => lot === b.lot_id && org === c.organisationId ? { du: b.debut, au: b.jour } : null,
  };
  const lire = () => lireEntree(pool, c);
  const figer = () => figerEntree(pool, c, source);
  const copie = () => exemplaireEntree(pool, c);
  const signer = (id: string) => signerEntree(pool, c, source, id);
  const demander = (d: DemandeEntree) => demanderComplement(pool, c, source, d);
  function attester(empreinte: string) {
    const p: Preuve = {
      ...c, preuveId: randomUUID(), compteId: session.compte, empreinte, identiteVerifiee: true,
      integriteVerifiee: true, consentement: true, horodatage: new Date().toISOString(),
      attestation: Buffer.from("Preuve fictive du banc"),
    };
    preuves.set(p.preuveId, p);
    return p;
  }
  async function signerLesDeux() {
    const sha = await figer();
    await signer(attester(sha).preuveId);
    session.compte = locataire;
    await signer(attester(sha).preuveId);
    return sha;
  }
  const demande = { id: randomUUID(), element: elements[0].id, observation: "Rayure près de la fenêtre" };
  return { c, bailleur, locataire, source, attester, figer, lire, signer, signerLesDeux, copie, grille, dossier,
    demander, demande, chauffage, jour: b.jour };
}
