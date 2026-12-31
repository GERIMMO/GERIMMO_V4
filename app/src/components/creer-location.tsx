"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, KeyRound } from "lucide-react";
import { Modale } from "./ui/modale";
import type { LotPilotage } from "@/lib/pilotage-proprietaire";
import { correspond } from "@/lib/roles-personnes";
import styles from "@/app/agence/[orgId]/accueil-proprietaire.module.css";

/** « Créer une location » : choisir le logement libre, puis commencer le bail depuis sa fiche (accueil, Biens et locations). */
export function CreerLocation({ base, lots, className, children }: { base: string; lots: LotPilotage[] | null; className?: string; children?: ReactNode }) {
  const [ouvert, ouvrir] = useState(false);
  const [recherche, chercher] = useState("");
  const disponibles = lots?.filter(l => ["disponible", "brouillon"].includes(l.etat)) ?? [];
  const visibles = disponibles.filter(l => correspond(recherche, l.nom));
  return <>
    <button type="button" className={className} aria-haspopup="dialog" aria-expanded={ouvert} onClick={() => { chercher(""); ouvrir(true); }}>
      {children ?? <><KeyRound size={18} aria-hidden="true" />Créer une location</>}
    </button>
    {ouvert && <Modale titre="Quel logement souhaitez-vous louer ?" fermer={() => ouvrir(false)}>
      <p className="mb-4 text-sm text-muted-foreground">Retrouvez ses informations et commencez le bail depuis sa fiche.</p>
      {disponibles.length > 6 && <label className={styles.rechercheLogement}>Rechercher un logement<input type="search" value={recherche} onChange={e => chercher(e.target.value)} placeholder="Nom du logement…"/></label>}
      {lots === null ? <p role="alert" className="err">Les logements n’ont pas pu être chargés.</p> : disponibles.length ? <><ul className={styles.choixLogements}>{visibles.map(l => <li key={l.id}><Link href={`${base}/parc/${l.bien_id}/lots/${l.id}#contrats-lot`}><KeyRound size={19} aria-hidden="true"/><span>{l.nom}</span><ArrowRight size={17} aria-hidden="true"/></Link></li>)}</ul>{!visibles.length && <p role="status" className="mb-4 text-sm">Aucun logement ne correspond à cette recherche.</p>}</> : <p className="mb-4 text-sm">Aucun logement disponible pour une nouvelle location.</p>}
      <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/parc`} onClick={() => ouvrir(false)}>Voir tous mes biens et locations →</Link>
    </Modale>}
  </>;
}
