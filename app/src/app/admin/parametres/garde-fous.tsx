"use client";

import Link from "next/link";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { reglerGardeFous } from "@/app/actions/garde-fous-reglage";
import { PLAFOND_COURRIELS_MAX, PLAFOND_COURRIELS_MIN } from "@/lib/garde-fous";
import { TAILLE_FICHIER_MAX_MO, TAILLE_FICHIER_MIN_MO } from "@/lib/taille-fichiers";
import { nombreAffiche } from "@/lib/nombre-affiche";

export type EspaceRetenu = { id: string; nom: string; retenus: number; envoyesAujourdhui: number; plusAncien: string | null };
export type EtatGardeFous = {
  plafond: number;
  tailleMo: number;
  modifieLe: string | null;
  envoyesAujourdhui: number;
  enAttente: number;
  aRenvoyer: number;
  expires: number;
  espaces: EspaceRetenu[];
};

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/**
 * Mission Thira, phase 3 (06/12/2026) : les garde-fous du lancement. Le plafond d'e-mails par espace et par jour (au-delà,
 * l'e-mail est gardé et repart seul) et la taille maximale d'un fichier déposé. `etat` null : réglage illisible, aucun
 * formulaire. Les e-mails retenus sont montrés par espace, sans adresse ni contenu.
 */
export function GardeFous({ etat }: { etat: EtatGardeFous | null }) {
  const [retour, action, pending] = useActionState(reglerGardeFous, {});
  const retenus = etat ? etat.enAttente + etat.aRenvoyer : 0;
  return (
    <section className="loc-carte space-y-4" aria-labelledby="titre-garde-fous" data-garde-fous={etat === null ? "illisible" : String(retenus)}>
      <div className="entete-carte">
        <h2 id="titre-garde-fous">Garde-fous : e-mails et fichiers</h2>
        <span className={`puce ${retenus ? "puce-prep" : "puce-loue"}`}>
          {etat === null ? "État indisponible" : retenus ? `${pluriel(retenus, "e-mail")} en attente` : "Aucun e-mail en attente"}
        </span>
      </div>
      <p className="text-sm">
        Chaque espace (propriétaire ou agence) peut envoyer un nombre limité d’e-mails par jour. Au-delà, l’e-mail n’est pas
        perdu : il est gardé et repart seul dès que possible, en général le lendemain, ou tout de suite si vous relevez le
        plafond. Vous recevez une alerte au premier dépassement du jour de chaque espace. Les e-mails de la plateforme
        (connexion, mot de passe, courriers de l’abonnement) ne sont jamais retenus. Un e-mail ne part qu’à une personne enregistrée dans l’espace : ce contrôle ne se
        règle pas.
      </p>
      {etat === null ? (
        <p role="alert" className="err">Les garde-fous ne peuvent pas être lus. Ils sont visibles par un superviseur, avec sa double vérification. Rechargez la page avant de les modifier.</p>
      ) : (
        <>
          <p className="text-sm text-[var(--texte-secondaire)]">
            Aujourd’hui : {pluriel(etat.envoyesAujourdhui, "e-mail")} compté{etat.envoyesAujourdhui > 1 ? "s" : ""} pour l’ensemble des espaces.
            {etat.expires ? ` ${pluriel(etat.expires, "e-mail")} retenu${etat.expires > 1 ? "s" : ""} plus de sept jours (gardé${etat.expires > 1 ? "s" : ""}, plus envoyé${etat.expires > 1 ? "s" : ""} automatiquement).` : ""}
          </p>
          {etat.espaces.length > 0 && (
            <div className="rounded-lg border border-[var(--bordure)] p-3" role="region" aria-label="Espaces dont des e-mails attendent">
              <p className="text-sm font-semibold">Espaces dont des e-mails attendent</p>
              <ul className="mt-2 space-y-2">
                {etat.espaces.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-2 text-sm" data-espace-retenu={e.id}>
                    <Link className="lien-discret min-w-0" href={`/admin/organisations/${e.id}`}>{e.nom}</Link>
                    <span>
                      {pluriel(e.retenus, "e-mail")} en attente · {pluriel(e.envoyesAujourdhui, "envoi")} aujourd’hui
                      {e.plusAncien ? ` · depuis le ${e.plusAncien}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
              {etat.aRenvoyer > 0 && (
                <p className="mt-2 text-sm">{pluriel(etat.aRenvoyer, "e-mail")} n’a pas pu être gardé avec son contenu : la personne qui l’a demandé a été invitée à le renvoyer le lendemain.</p>
              )}
            </div>
          )}
          <form action={action} className="grid gap-4 sm:grid-cols-2" data-saisie-confirmee>
            <label className="space-y-1 text-sm" htmlFor="plafond-courriels-jour">
              <span className="block font-semibold">E-mails par espace et par jour</span>
              <input id="plafond-courriels-jour" name="plafond_courriels_jour" type="number" inputMode="numeric" required
                min={PLAFOND_COURRIELS_MIN} max={PLAFOND_COURRIELS_MAX} step={1} defaultValue={etat.plafond}
                className="w-full rounded-md border border-[var(--bordure)] px-3 py-2" aria-describedby="aide-plafond-courriels" />
              <span id="aide-plafond-courriels" className="block text-[var(--texte-secondaire)]">De {PLAFOND_COURRIELS_MIN} à {nombreAffiche(PLAFOND_COURRIELS_MAX)}. 50 par défaut.</span>
            </label>
            <label className="space-y-1 text-sm" htmlFor="taille-max-fichier">
              <span className="block font-semibold">Taille maximale d’un fichier (Mo)</span>
              <input id="taille-max-fichier" name="taille_max_fichier_mo" type="number" inputMode="numeric" required
                min={TAILLE_FICHIER_MIN_MO} max={TAILLE_FICHIER_MAX_MO} step={1} defaultValue={etat.tailleMo}
                className="w-full rounded-md border border-[var(--bordure)] px-3 py-2" aria-describedby="aide-taille-fichier" />
              <span id="aide-taille-fichier" className="block text-[var(--texte-secondaire)]">
                De {TAILLE_FICHIER_MIN_MO} à {TAILLE_FICHIER_MAX_MO} Mo. 10 Mo par défaut, la limite actuelle du stockage.
              </span>
            </label>
            <div className="sm:col-span-2">
              <BoutonEnvoi enCours={pending} enCoursTexte="Enregistrement…">Enregistrer les garde-fous</BoutonEnvoi>
            </div>
          </form>
          {retour.erreur && <p role="alert" className="err">{retour.erreur}</p>}
          {retour.succes && <p role="status" className="text-sm">{retour.succes}</p>}
          <p className="text-sm text-[var(--texte-secondaire)]">
            Chaque changement est inscrit au journal de la supervision.{etat.modifieLe ? ` Dernier changement : ${etat.modifieLe}.` : ""}
          </p>
        </>
      )}
    </section>
  );
}
