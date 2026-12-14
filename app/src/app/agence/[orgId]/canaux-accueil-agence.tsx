import Link from "next/link";
import type { ReglagesEnvoi } from "@/lib/envois-automatiques";
import type { EnvoisProposes } from "@/lib/envois-suspendus";

export function CanauxAccueilAgence({ base, reglages, envois, peutRegler }: {
  base: string;
  reglages: ReglagesEnvoi | null;
  envois: EnvoisProposes;
  peutRegler: boolean;
}) {
  const quittances = reglages?.quittances_envoi_auto;
  const appels = reglages?.appels_envoi_auto;
  const relances = reglages?.relances_envoi_auto;
  const automatique = (actif: boolean | null | undefined) =>
    actif == null ? "Réglage de l’envoi automatique à vérifier." :
      actif ? "Envoi automatique par courriel activé." : "Envoi automatique par courriel désactivé.";

  // Audit du 10/12 (ECR-10) : un encadré repliable sous « À traiter aujourd'hui », et non plus le haut de cette carte.
  return <details className="loc-carte mt-4 text-sm">
    <summary className="min-h-11 cursor-pointer content-center font-semibold">À savoir sur vos envois</summary>
    <section aria-label="Canaux d’envoi des loyers" className="grid gap-3 pt-3 lg:grid-cols-3">
    <div>
      <h3 className="font-semibold">Quittances</h3>
      <p>{automatique(quittances)} Après règlement intégral du loyer, la quittance est disponible en PDF.</p>
      {peutRegler && <p>Envoi manuel groupé depuis <Link href={`${base}/loyers`} className="lien-discret">Loyers</Link>.</p>}
      {peutRegler ? <Link href={`${base}/profil#quittances`} className="lien-discret">Régler l’envoi des quittances</Link> :
        <p>Réglage réservé au responsable de l’agence.</p>}
    </div>
    <div>
      <h3 className="font-semibold">Avis d’échéance</h3>
      <p>{envois.avis_echeance ? automatique(appels) : "Envoi par courriel indisponible."}</p>
      {peutRegler && envois.avis_echeance && appels === false && <Link href={`${base}/profil#quittances`} className="lien-discret">Régler l’envoi des avis d’échéance</Link>}
    </div>
    <div>
      <h3 className="font-semibold">Relances d’impayé</h3>
      <p>Préparation en PDF depuis les impayés. {envois.relance_loyer ? automatique(relances) : "Envoi par courriel indisponible."}</p>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        <Link href={`${base}/loyers`} className="lien-discret">Consulter les impayés</Link>
        {peutRegler && envois.relance_loyer && relances === false && <Link href={`${base}/profil#quittances`} className="lien-discret">Régler l’envoi des relances d’impayé</Link>}
      </div>
    </div>
    </section>
  </details>;
}
