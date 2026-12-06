"use client";

import { useActionState, useState } from "react";
import {
  definirNouveauMotDePasse,
  type ChampNouveauMotDePasse,
  type EtatNouveauMotDePasse,
} from "@/app/actions/auth";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { AlerteFormulaire } from "@/components/alerte-formulaire";
import Link from "next/link";
import { LONGUEUR_MAX } from "@/lib/limites-saisie";
import { estBailleurSociete, QUALITES_BAILLEUR } from "@/lib/qualite-bailleur";
import { CHAMP_DOCUMENT_AFFICHE, caseConditions, documentAffiche } from "@/lib/conditions-acceptation";
import { MARQUE } from "@/lib/marque";

const CHAMPS_TEXTE_PROFIL = [
  ["prenom", "Prénom"],
  ["nom", "Nom"],
  ["raison_sociale", "Nom de la société (si concerné)"],
  ["telephone", "Téléphone"],
  ["adresse", "Adresse"],
  ["code_postal", "Code postal"],
  ["ville", "Ville"],
  ["code_parrainage", "Code de parrainage, si concerné"],
] as const;
/** Les champs du bloc « Vérifiez vos informations » auxquels un refus peut s'adresser. */
const CHAMPS_DU_PROFIL: ChampNouveauMotDePasse[] = ["espace", "cgu", ...CHAMPS_TEXTE_PROFIL.map(([champ]) => champ)];
const ID_ERREUR = "erreur-nouveau-mot-de-passe";
const ID_AIDE_MOT_DE_PASSE = "aide-mot-de-passe";

export function FormulaireNouveauMotDePasse({ suite = "/espaces", profilAConfirmer, premiereActivation = !!profilAConfirmer }: { suite?: string; profilAConfirmer?: Record<string, string>; premiereActivation?: boolean }) {
  const [etat, action] = useActionState<EtatNouveauMotDePasse, FormData>(
    definirNouveauMotDePasse,
    {}
  );
  // Seule la LONGUEUR du mot de passe est suivie, pour l'aide sous le champ. Le champ n'est pas contrôlé : le mot de
  // passe n'est jamais recopié dans le HTML, et React le vide avec la confirmation après chaque envoi — un refus ne
  // repose jamais un mot de passe, comme sur /inscription et « Mon compte ». L'aide repart de zéro avec lui (onReset).
  const [longueur, setLongueur] = useState(0);
  const tropCourt = longueur > 0 && longueur < 12;

  // Relevé du 23/10 (PRO-4) : un refus vidait le profil corrigé et décochait la case des conditions. La saisie revient
  // par etat.valeurs (lib/formulaires.ts) et l'alerte se place sous le champ fautif, qui est marqué invalide.
  const saisie = etat.valeurs ?? {};
  const valeur = (champ: string) => saisie[champ] ?? profilAConfirmer?.[champ] ?? "";
  const champsAffiches = new Set<ChampNouveauMotDePasse>(["mot_de_passe", "confirmation", ...(profilAConfirmer ? CHAMPS_DU_PROFIL : [])]);
  const champErreur = etat.erreur && etat.champ && champsAffiches.has(etat.champ) ? etat.champ : undefined;
  const alerte = etat.erreur ? (
    <div id={ID_ERREUR}>
      <AlerteFormulaire signal={etat}>{etat.erreur}</AlerteFormulaire>
    </div>
  ) : null;
  const sous = (champ: ChampNouveauMotDePasse) => (champErreur === champ ? alerte : null);
  const marque = (champ: ChampNouveauMotDePasse, aide?: string) => {
    const decrit = [aide, champErreur === champ ? ID_ERREUR : undefined].filter(Boolean).join(" ");
    return { "aria-invalid": champErreur === champ ? true : undefined, "aria-describedby": decrit || undefined };
  };
  // Les deux listes déroulantes sont REMONTÉES quand la valeur à reposer change (clé = valeur). React remet le formulaire
  // à zéro après chaque action (`form.reset()`, refus compris) : un champ de saisie a reçu entre-temps sa nouvelle valeur
  // par défaut, mais un <select> déjà monté garde l'option par défaut de son PREMIER affichage — React ne réapplique pas
  // `defaultValue` à une mise à jour. La liste reprenait donc l'usage et la qualité d'origine, et un second envoi les
  // enregistrait en silence (relecture du 23/10, PRO-4 incomplet). Remontée, la liste part de la valeur envoyée. Sans
  // script, la page est rendue par le serveur avec cette valeur : la clé n'y change rien.
  const espace = ["artisan", "proprietaire_direct"].includes(valeur("espace")) ? valeur("espace") : "invite";
  const [choixQualite, setChoixQualite] = useState<{ pour: typeof etat; valeur: string } | null>(null);
  const qualite = choixQualite?.pour === etat ? choixQualite.valeur : valeur("qualite");
  const societe = estBailleurSociete(qualite);
  // Plan de conformité du 23/10 (R10, R60) : la case suit l'usage choisi dans la liste — conditions générales pour le
  // propriétaire, conditions de l'espace artisan dès leur publication, règles des espaces invités pour la personne
  // invitée. Le choix fait dans la liste vaut pour la réponse en cours (`pour`) ; une nouvelle réponse du serveur repart
  // de l'usage qu'il renvoie. Le champ caché dit au serveur quelle case était affichée : sans script, le libellé ne
  // suit pas la liste, et le serveur refuse alors plutôt que d'enregistrer un accord sur un autre texte.
  const [choix, setChoix] = useState<{ pour: EtatNouveauMotDePasse; espace: string } | null>(null);
  const espaceAffiche = choix && choix.pour === etat ? choix.espace : espace;
  const caseCgu = caseConditions(espaceAffiche);
  // Relecture adverse du 24/10 (défaut 1) : une coche ne vaut que pour le texte sous lequel elle a été donnée. La case est
  // REMONTÉE quand son document change (clé = document) : avec le script, cochée sous « J'ai pris connaissance des règles
  // d'utilisation des espaces invités… », elle gardait sa coche sous « J'accepte les conditions générales d'utilisation et
  // de vente » une fois l'usage changé, et le serveur enregistrait les conditions de vente sur une coche donnée pour une
  // autre phrase. Une coche revenue d'un refus n'est reposée que sous le texte qu'elle portait à l'envoi (`cgu_document`
  // de la saisie, lib/revalidation-inscription.ts), avec ou sans script. Un usage qui garde le même texte (artisan et
  // propriétaire tant que les conditions artisans ne sont pas publiées) garde la coche.
  const documentCoche = saisie.cgu === "on" ? documentAffiche(saisie[CHAMP_DOCUMENT_AFFICHE] ?? null) : null;
  const prenomRequis = espaceAffiche === "proprietaire_direct" && societe;
  const champsPrincipaux = prenomRequis ? ["nom", "prenom", "raison_sociale"] : ["nom"];

  const champsProfil = (champs: readonly (typeof CHAMPS_TEXTE_PROFIL)[number][]) => champs.map(([champ, libelle]) => (
                <div key={champ} className="space-y-1">
                  <Label htmlFor={`confirmation-${champ}`}>{libelle}</Label>
                  <Input id={`confirmation-${champ}`} name={champ} required={espaceAffiche === "proprietaire_direct" && champsPrincipaux.includes(champ)} defaultValue={valeur(champ)} maxLength={champ === "code_parrainage" ? 8 : LONGUEUR_MAX[champ]} {...marque(champ)} />
                  {sous(champ)}
                </div>
              ));

  return (
    <Card>
      <CardContent className="pt-6">
        <form data-saisie-libre action={action} onReset={() => setLongueur(0)} className="space-y-4">
          <input type="hidden" name="suite" value={suite} />
          {profilAConfirmer && (
            <fieldset className="space-y-3 rounded-[var(--rayon-bouton)] border border-[var(--filet)] p-4">
              <legend className="px-1 font-medium">Vérifiez vos informations</legend>
              <p className="text-sm text-muted-foreground">{espaceAffiche === "proprietaire_direct" ? "Vérifiez votre nom et l’usage de votre compte, puis choisissez votre mot de passe." : "Ces informations ont été saisies avant la confirmation de votre adresse. Corrigez-les et confirmez votre choix pour terminer l’inscription."}</p>
              <label className="block space-y-1 text-sm">
                <span>Vous utilisez {MARQUE.nom} pour</span>
                <select key={`espace-${espace}`} name="espace" required defaultValue={espace} onChange={(e) => setChoix({ pour: etat, espace: e.target.value })} {...marque("espace")} className="w-full rounded-md border bg-background px-3 py-2">
                  <option value="proprietaire_direct">Gérer mes propres biens</option>
                  <option value="artisan">Mon activité d’artisan</option>
                  <option value="invite">Accéder à un espace auquel je suis invité</option>
                </select>
              </label>
              {sous("espace")}
              {espaceAffiche === "proprietaire_direct" ? <>
                {champsProfil(CHAMPS_TEXTE_PROFIL.filter(([champ]) => champsPrincipaux.includes(champ)))}
                {prenomRequis && <p className="text-xs text-muted-foreground">Votre nom et votre prénom servent à créer votre fiche personnelle. Vous confirmerez votre pouvoir de signature dans chaque bail concerné.</p>}
                <details open={!!champErreur && ![...champsPrincipaux, "cgu", "espace", "mot_de_passe", "confirmation"].includes(champErreur)} className="rounded-[var(--rayon-bouton)] border border-[var(--filet)] px-3">
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm text-muted-foreground">Coordonnées et parrainage (facultatif)</summary>
                  <p className="mb-3 text-xs text-muted-foreground">Vous pourrez compléter vos coordonnées dans votre espace avant de préparer vos documents.</p>
                  <div className="space-y-3 pb-3">{champsProfil(CHAMPS_TEXTE_PROFIL.filter(([champ]) => champ !== "raison_sociale" && !champsPrincipaux.includes(champ)))}</div>
                </details>
              </> : champsProfil(CHAMPS_TEXTE_PROFIL.filter(([champ]) => champ !== "raison_sociale"))}
              <label className="block space-y-1 text-sm">
                <span>Qualité du bailleur, si concerné</span>
                <select key={`qualite-${valeur("qualite")}`} name="qualite" defaultValue={valeur("qualite")} onChange={e => setChoixQualite({ pour: etat, valeur: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2">
                  <option value="">Non renseignée</option>
                  {QUALITES_BAILLEUR.map((qualite) => <option key={qualite} value={qualite}>{qualite}</option>)}
                </select>
              </label>
              <input type="hidden" name={CHAMP_DOCUMENT_AFFICHE} value={caseCgu.document} />
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" name="cgu" key={caseCgu.document} required className="size-6 shrink-0" defaultChecked={documentCoche === caseCgu.document} {...marque("cgu")} />
                <span>{caseCgu.avant}<Link className="underline" href={caseCgu.href} target="_blank" rel="noopener">{caseCgu.lien}</Link>{caseCgu.apres}</span>
              </label>
              {sous("cgu")}
            </fieldset>
          )}
          <div className="space-y-2">
            <Label htmlFor="mot_de_passe">Nouveau mot de passe</Label>
            <Input
              id="mot_de_passe"
              name="mot_de_passe"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              onChange={(e) => setLongueur(e.target.value.length)}
              {...marque("mot_de_passe", ID_AIDE_MOT_DE_PASSE)}
            />
            <p
              id={ID_AIDE_MOT_DE_PASSE}
              className={`text-xs ${tropCourt ? "text-destructive" : "text-muted-foreground"}`}
            >
              {tropCourt
                ? `Encore ${12 - longueur} caractère(s) : 12 minimum.`
                : "12 caractères minimum."}
            </p>
            {sous("mot_de_passe")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmation">Confirmation</Label>
            <Input
              id="confirmation"
              name="confirmation"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              {...marque("confirmation")}
            />
            {sous("confirmation")}
          </div>
          {!champErreur && alerte}
          <BoutonEnvoi envoiNatif enCoursTexte="Enregistrement…" className="w-full">
            {profilAConfirmer && espaceAffiche === "proprietaire_direct" ? "Créer mon espace" : premiereActivation ? "Choisir mon mot de passe" : "Changer le mot de passe"}
          </BoutonEnvoi>
        </form>
      </CardContent>
    </Card>
  );
}
