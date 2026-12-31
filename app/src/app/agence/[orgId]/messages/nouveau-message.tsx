"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { PenLine } from "lucide-react";
import { Modale } from "@/components/ui/modale";
import { initiales, correspond } from "@/lib/roles-personnes";
import styles from "./messagerie.module.css";

export type Destinataire = { id: string; nom: string; prenom: string | null; logement?: string; href: string };

/** « Nouveau message » : choisir à qui l'on écrit, puis la conversation s'ouvre. Les locataires, comme dans la liste. */
export function NouveauMessage({ destinataires }: { destinataires: Destinataire[] }) {
  const [ouvert, ouvrir] = useState(false);
  const [recherche, chercher] = useState("");
  const id = useId();
  const visibles = destinataires.filter(d => correspond(recherche, d.nom, d.prenom, d.logement));
  return <>
    <button type="button" className="btn-or" aria-haspopup="dialog" aria-expanded={ouvert} onClick={() => { chercher(""); ouvrir(true); }}>
      <PenLine size={16} aria-hidden="true" />Nouveau message
    </button>
    {ouvert && <Modale titre="À qui voulez-vous écrire ?" fermer={() => ouvrir(false)}>
      <label htmlFor={id} className="mb-3 grid gap-1.5 text-sm font-medium">Rechercher un locataire
        <input id={id} type="search" value={recherche} onChange={e => chercher(e.target.value)} placeholder="Nom ou logement…" className="min-h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-normal" />
      </label>
      {visibles.length ? <ul className={styles.destinataires}>{visibles.map(d => <li key={d.id}><Link href={d.href} prefetch={false} onClick={() => ouvrir(false)}>
        <span className={styles.avatar} aria-hidden="true">{initiales(d.nom, d.prenom)}</span>
        <span><strong>{[d.prenom, d.nom].filter(Boolean).join(" ")}</strong>{d.logement && <small>{d.logement}</small>}</span>
      </Link></li>)}</ul> : <p role="status" className="text-sm">Aucun locataire ne correspond à cette recherche.</p>}
    </Modale>}
  </>;
}
