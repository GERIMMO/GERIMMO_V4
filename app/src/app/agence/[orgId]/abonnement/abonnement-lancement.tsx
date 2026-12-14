import Link from "next/link";
import { EncadreLancement } from "@/components/encadre-lancement";
import { MARQUE } from "@/lib/marque";
import { EnteteReglages } from "../profil/famille-reglages";

/**
 * Mission Thira, phase 5 (07/12/2026) : « Mon abonnement » pendant la période de lancement gratuite, pour un espace qui
 * n'a pas d'abonnement en cours. Ni prix, ni date de fin d'essai, ni bouton de paiement : le texte du dirigeant, et ce
 * que l'espace garde. Un espace déjà abonné voit l'écran complet (résilier, se rétracter restent possibles).
 */
export function PageAbonnementLancement({ assistance }: { assistance: string }) {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 p-4 sm:p-7" data-abonnement-lancement>
      <EnteteReglages rubrique="abonnement" titre="Mon abonnement" />
      <EncadreLancement variante="espace" />
      <section className="loc-carte space-y-2" aria-labelledby="sans-abonnement">
        <h2 id="sans-abonnement" className="font-semibold">Aucun abonnement pendant le lancement</h2>
        <p className="mesure-lecture text-sm text-muted-foreground">
          Votre espace reste ouvert pendant toute la période de lancement. Aucune carte bancaire n&apos;est demandée, et
          aucun paiement ne peut être lancé depuis cet écran.
        </p>
        <p className="flex flex-wrap gap-x-4 text-sm">
          <Link href="/conditions" className="lien-discret inline-flex min-h-11 items-center">Conditions générales</Link>
          <Link href={assistance} className="lien-discret inline-flex min-h-11 items-center">Contacter {MARQUE.nom}</Link>
        </p>
      </section>
    </main>
  );
}
