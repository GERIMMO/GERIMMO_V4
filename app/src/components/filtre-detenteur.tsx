import Link from "next/link";
import type { PerimetreDetenteur } from "@/lib/perimetre-detenteur";
import styles from "./filtre-detenteur.module.css";

/** Les pastilles « Tout le patrimoine, nom propre, SCI ». Avec un seul détenteur, il n'y a rien à choisir : elles se taisent. */
export function FiltreDetenteur({ perimetre, lien }: {
  perimetre: Pick<PerimetreDetenteur, "detenteurs" | "illisible"> & { choisi: { id: string } | null }; lien: (id: string | null) => string;
}) {
  const { detenteurs, choisi, illisible } = perimetre;
  if (illisible) return <p className="err" role="alert">Le choix par propriétaire est indisponible. Tout le patrimoine est affiché.</p>;
  if (detenteurs.length < 2) return null;
  return <nav className={styles.detenteurs} aria-label="Filtrer par détenteur">
    <Link href={lien(null)} className="patrimoine-pastille" aria-current={choisi ? undefined : "true"}>Tout le patrimoine</Link>
    {detenteurs.map(d => <Link key={d.id} href={lien(d.id)} className="patrimoine-pastille" aria-current={d.id === choisi?.id ? "true" : undefined}>{d.nom}</Link>)}
  </nav>;
}
