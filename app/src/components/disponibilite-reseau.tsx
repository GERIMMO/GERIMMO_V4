"use client";

import Link from "next/link";
import { useId } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { confirmerCommuneBien, confirmerCommunesEvidentes, signalerInteretReseau, type EtatReseau } from "@/app/actions/reseau";
import { messageDisponibilite, type DisponibiliteReseau, type CommuneReseau } from "@/lib/reseau";
import { cheminCarnetInvitation } from "@/lib/invitations-artisan";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { useBaseEspace } from "@/components/racine-espace-contexte";
import { MARQUE } from "@/lib/marque";

export function RetourReseau({ etat }: { etat: EtatReseau }) {
  return <>{etat.erreur && <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>}{etat.succes && <p role="status" className="text-sm text-success-soft-foreground">{etat.succes}</p>}</>;
}

export function InteretReseau({ orgId, bienId, disponibilite: d }: { orgId: string; bienId: string; disponibilite: DisponibiliteReseau }) {
  const [etat, action] = useActionState(signalerInteretReseau.bind(null, orgId, bienId, d.metier, d.nature), {});
  if (d.etat !== "sans_artisan") return null;
  return <form data-saisie-confirmee action={action} className="mt-3 space-y-2">
    {d.interet_enregistre ? <p className="text-sm">Votre intérêt est enregistré pour ce bien et ce métier. Aucune intervention n’a été demandée.</p> : <><BoutonEnvoi variant="outline" enCoursTexte="Enregistrement…">Signaler mon intérêt</BoutonEnvoi><p className="text-xs text-muted-foreground">Ce signalement aide {MARQUE.nom} à recruter des artisans ici. Il ne déclenche aucun contact et ne promet aucune date.</p></>}
    <RetourReseau etat={etat} />
  </form>;
}

export function MessageReseau({ orgId, bienId, disponibilite: d, communeSeuleManquante = false, artisanPropose = false }: {
  orgId: string; bienId: string; disponibilite: DisponibiliteReseau;
  /** L'adresse du bien est complète, seule sa commune reste à confirmer (`seuleLaCommuneManque`). */
  communeSeuleManquante?: boolean;
  /** Une recherche dans l'incident peut aboutir grâce au carnet malgré l'absence de candidat public. */
  artisanPropose?: boolean;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  if (d.etat === "sans_artisan" && artisanPropose) return null;
  return <div className={`rounded-xl border p-4 ${d.etat === "ouverte" ? "border-success/30 bg-success-soft" : "border-warning/30 bg-warning-soft"}`}>
    <p className="text-sm font-medium">{messageDisponibilite(d, communeSeuleManquante)}</p>
    {d.etat === "adresse_incomplete" && <Link href={`${base}/reseau?bien=${bienId}`} className="mt-2 inline-flex min-h-11 items-center text-sm underline underline-offset-4">Compléter la localisation du bien</Link>}
    <p className="mt-2 text-xs text-muted-foreground">Le suivi de vos incidents et travaux et votre carnet de contacts restent disponibles.</p>
  </div>;
}

/**
 * Ce qu'un propriétaire peut faire quand aucun artisan du réseau n'intervient pour ce bien et ces travaux (audit du
 * 13/10, PRO2-01, décision D17, option A). Sans cela, l'écran de sollicitation s'arrêtait sur un bouton grisé : le
 * propriétaire ne savait pas qu'il pouvait clore l'incident ou appeler lui-même un artisan.
 *
 * Décision du dirigeant du 15/10/2026 : le propriétaire peut désormais INVITER un artisan qu'il connaît. L'artisan
 * s'inscrit lui-même et Gerimmo le valide ; une fois l'invitation acceptée, il est dans le carnet du propriétaire et peut
 * être sollicité ici, même s'il n'est pas proposé par le réseau (profil privé), pour les biens situés dans sa zone
 * d'intervention. L'ajout direct d'un artisan par SIRET reste réservé aux agences : ce texte n'en propose aucun.
 * Décision du 23/10/2026 : plus de commune « fermée » ; le réseau propose les artisans validés et publics dont la zone
 * couvre le bien.
 */
export function VoieDeSortieReseau({ orgId, interetEnregistre }: { orgId: string; interetEnregistre: boolean }) {
  return <div className="space-y-2 rounded-xl border border-[var(--filet)] bg-[var(--ivoire)] p-4 text-sm">
    <p className="font-medium">Ce que vous pouvez faire dès maintenant</p>
    <ul className="list-disc space-y-1.5 pl-5">
      <li><strong>Clôturer l’incident</strong> s’il est réglé ou s’il relève du syndic : voir <a href="#cloture" className="underline underline-offset-4">la section « Clôturer l’incident »</a>, plus bas sur cette page.</li>
      <li><strong>Inviter un artisan que vous connaissez</strong> depuis votre carnet : <Link href={cheminCarnetInvitation(orgId)} className="underline underline-offset-4">Inviter un artisan</Link>. Il crée son compte et inscrit son entreprise, puis {MARQUE.nom} vérifie son inscription. Vous pourrez ensuite le solliciter ici, même s’il n’est pas proposé par le réseau {MARQUE.nom}, pour les biens situés dans sa zone d’intervention.</li>
      <li><strong>Appeler vous-même l’artisan de votre choix</strong>, en dehors de {MARQUE.nom}. Une fois l’intervention faite, clôturez l’incident avec le motif « Résolu ».</li>
      {interetEnregistre
        ? <li><strong>Votre intérêt est déjà enregistré</strong> pour ce bien et ce métier. Aucune intervention n’a été demandée.</li>
        : <li><strong>Signaler votre intérêt</strong> avec le bouton ci-dessous : cela aide {MARQUE.nom} à recruter des artisans dans cette zone, sans déclencher aucun contact.</li>}
    </ul>
  </div>;
}

/** Confirmation groupée des communes évidentes (audit gestion du 29/09). */
export function ConfirmerCommunesEvidentes({ orgId, nbSansCommune }: { orgId: string; nbSansCommune: number }) {
  const [etat, action] = useActionState(confirmerCommunesEvidentes.bind(null, orgId), {});
  if (nbSansCommune === 0 && !etat.succes) return null;
  return <form data-saisie-confirmee action={action} className="space-y-2 rounded-xl border border-[var(--filet)] bg-[var(--ivoire)] p-4">
    <p className="text-sm font-medium">{nbSansCommune} bien{nbSansCommune > 1 ? "s" : ""} sans commune confirmée</p>
    <div>
      <p className="text-sm">Confirmez l’adresse de vos biens pour vérifier quels artisans peuvent intervenir.</p>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
        <p className="text-xs text-muted-foreground">Le réseau d’artisans se vérifie à l’adresse exacte de chaque bien. Confirmez en une fois les biens dont le code postal ne dessert qu’une commune (ou une seule au nom de la ville saisie) ; les autres restent à choisir un par un ci-dessous.</p>
      </details>
    </div>
    <BoutonEnvoi variant="outline" enCoursTexte="Confirmation…">Confirmer les communes évidentes</BoutonEnvoi>
    <RetourReseau etat={etat} />
  </form>;
}

export function ConfirmerCommuneBien({ orgId, bienId, communes, communeActuelle }: { orgId: string; bienId: string; communes: CommuneReseau[]; communeActuelle: string | null }) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const [etat, action] = useActionState(confirmerCommuneBien.bind(null, orgId, bienId), {});
  const id = useId();
  if (!communes.length) return <p className="text-sm">La commune ne peut pas être déterminée avec cette adresse. <Link href={`${base}/parc/${bienId}`} className="underline">Compléter l’adresse du bien</Link> avant de vérifier le réseau.</p>;
  return <form data-saisie-confirmee action={action} className="space-y-3 rounded-xl border border-[var(--filet)] bg-[var(--ivoire)] p-4">
    <label htmlFor={id} className="block text-sm font-medium">Commune exacte du bien</label>
    <select id={id} name="commune" required defaultValue={communeActuelle ?? ""} className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm">
      <option value="" disabled>Choisir la commune figurant dans l’adresse</option>
      {communes.map(c => <option key={c.code} value={c.code}>{c.nom} ({c.departement})</option>)}
    </select>
    <p className="text-xs text-muted-foreground">Un même code postal peut desservir plusieurs communes. Ce choix doit correspondre à la ville enregistrée sur le bien.</p>
    <BoutonEnvoi enCoursTexte="Confirmation…">Confirmer la commune</BoutonEnvoi>
    <RetourReseau etat={etat} />
  </form>;
}
