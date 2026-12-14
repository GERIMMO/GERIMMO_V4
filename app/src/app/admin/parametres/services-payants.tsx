"use client";

import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { reglerServicePayant } from "@/app/actions/services-payants-reglage";
import { BADGE_BIENTOT, LIBELLES_SERVICES_PAYANTS, SERVICES_PAYANTS, type EtatServicesPayants, type ServicePayant } from "@/lib/services-payants";

/**
 * Mission Thira, phase 2 (06/12/2026) : les trois services payants à l'acte, chacun avec son interrupteur.
 * `etat` : le réglage enregistré (null = illisible). Tout est fermé à la livraison ; seul le superviseur permanent ouvre,
 * service par service, après une confirmation explicite. Les e-mails ne sont pas concernés.
 */
export function ServicesPayants({ etat, modifieLe }: { etat: EtatServicesPayants | null; modifieLe: string | null }) {
  const ouverts = etat === null ? null : SERVICES_PAYANTS.filter((s) => etat[s]).length;
  return (
    <section className="loc-carte space-y-4" aria-labelledby="titre-services-payants" data-services-payants={ouverts === null ? "illisible" : String(ouverts)}>
      <div className="entete-carte">
        <h2 id="titre-services-payants">Services payants à l’acte</h2>
        <span className={`puce ${ouverts ? "puce-loue" : "puce-prep"}`}>
          {ouverts === null ? "État indisponible" : ouverts === 0 ? "Tous fermés" : `${ouverts} ouvert${ouverts > 1 ? "s" : ""} sur ${SERVICES_PAYANTS.length}`}
        </span>
      </div>
      <p className="text-sm">
        Ces services coûtent à chaque usage. Pendant le lancement gratuit, ils restent fermés tant que vous ne les ouvrez
        pas, un par un. Fermé, l’écran affiche « {BADGE_BIENTOT} » et le serveur refuse tout nouvel usage ; rien n’est
        perdu, et l’équivalent manuel reste offert. Le changement vaut tout de suite, sans nouvelle mise en ligne.
      </p>
      {etat === null ? (
        <p role="alert" className="err">Le réglage des services payants ne peut pas être lu. Il est visible par un superviseur, avec sa double vérification. Rechargez la page avant de le modifier.</p>
      ) : (
        <ul className="space-y-3">
          {SERVICES_PAYANTS.map((service) => <ServicePayantLigne key={service} service={service} ouvert={etat[service] === true} />)}
        </ul>
      )}
      <p className="text-sm text-[var(--texte-secondaire)]">
        Les e-mails ne dépendent pas de ce réglage. Chaque ouverture ou fermeture est inscrite au journal de la supervision.
        {modifieLe ? ` Dernier changement : ${modifieLe}.` : ""}
      </p>
    </section>
  );
}

function ServicePayantLigne({ service, ouvert }: { service: ServicePayant; ouvert: boolean }) {
  const [retour, action, pending] = useActionState(reglerServicePayant, {});
  const { titre, detail, ferme } = LIBELLES_SERVICES_PAYANTS[service];
  const confirmation = `confirmation-${service}`;
  return (
    <li className="rounded-lg border border-[var(--bordure)] p-4" data-service-payant={service} data-ouvert={ouvert ? "oui" : "non"}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 font-semibold">{titre}</p>
        <span className={`puce ${ouvert ? "puce-loue" : "puce-prep"}`}>{ouvert ? "Ouvert" : "Fermé"}</span>
      </div>
      <p className="mt-1 text-sm text-[var(--texte-secondaire)]">{detail}</p>
      {!ouvert && <p className="mt-1 text-sm">{ferme}</p>}
      <form action={action} className="mt-3 space-y-3" data-saisie-confirmee>
        <input type="hidden" name="service" value={service} />
        <input type="hidden" name="choix" value={ouvert ? "fermer" : "ouvrir"} />
        {!ouvert && (
          <label htmlFor={confirmation} className="flex items-start gap-2 text-sm">
            <input id={confirmation} type="checkbox" name="confirmation" value="oui" required className="mt-1" />
            <span>Je confirme : chaque usage de ce service par un compte sera facturé par le prestataire.</span>
          </label>
        )}
        <BoutonEnvoi variant={ouvert ? "outline" : "default"} enCours={pending} enCoursTexte="Enregistrement…">
          {ouvert ? "Fermer ce service" : "Ouvrir ce service"}
        </BoutonEnvoi>
      </form>
      {retour.erreur && <p role="alert" className="err mt-2">{retour.erreur}</p>}
      {retour.succes && <p role="status" className="mt-2 text-sm">{retour.succes}</p>}
    </li>
  );
}
