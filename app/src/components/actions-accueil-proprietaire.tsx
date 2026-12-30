import Link from "next/link";
import { Euro, FilePlus2, KeyRound, Plus, TriangleAlert } from "lucide-react";
import { CreerLocation } from "./creer-location";
import type { LotPilotage } from "@/lib/pilotage-proprietaire";
import styles from "@/app/agence/[orgId]/accueil-proprietaire.module.css";

export function ActionsAccueilProprietaire({ base, lots, lectureSeule }: { base: string; lots: LotPilotage[] | null; lectureSeule: boolean }) {
  if (lectureSeule) return null;
  return <section aria-labelledby="actions-accueil-titre">
    <h2 id="actions-accueil-titre" className="sr-only">Actions rapides</h2>
    <nav className={styles.actionsRapides} aria-label="Actions rapides">
      <Link href={`${base}/parc/nouveau`}><Plus aria-hidden="true"/><b>Ajouter un bien</b></Link>
      <CreerLocation base={base} lots={lots}><KeyRound aria-hidden="true"/><b>Créer une location</b></CreerLocation>
      <Link href={`${base}/comptabilite?vue=saisie`}><Euro aria-hidden="true"/><b>Ajouter une opération</b></Link>
      <Link href={`${base}/incidents/nouveau`}><TriangleAlert aria-hidden="true"/><b>Déclarer un incident</b></Link>
      <Link href={`${base}/documents?sel=depot`}><FilePlus2 aria-hidden="true"/><b>Ajouter un document</b></Link>
    </nav>
  </section>;
}
