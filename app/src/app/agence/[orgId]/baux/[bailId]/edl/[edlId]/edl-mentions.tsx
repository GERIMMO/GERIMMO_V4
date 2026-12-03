"use client";

import { useId } from "react";
import { useActionStateSuivi as useActionState } from "@/lib/suivi-enregistrement";
import { enregistrerMentionsEdl, type EtatEdl } from "@/app/actions/edl";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Mentions = { date_edl?:string|null; personnes_presentes: string | null; detecteur_fumee_present: boolean | null; detecteur_fumee_etat: string | null; attestation_assurance_fournie: boolean | null; adresse_restitution_depot: string | null; observations: string | null };

export function EdlMentions({ orgId, bailId, edlId, type, signe, mentions }: { orgId:string; bailId:string; edlId:string; type:"entree"|"sortie"; signe:boolean; mentions:Mentions }) {
  const [etat, action] = useActionState<EtatEdl, FormData>(enregistrerMentionsEdl.bind(null, orgId, bailId, edlId, type), {});
  const v=(nom:keyof Mentions)=>etat.valeurs?.[nom] ?? (mentions[nom] == null ? "" : String(mentions[nom]));
  // Audit Codex du 02/12/2026 (PA-EDL-11) : après « Mentions du document enregistrées », les deux sélecteurs revenaient à
  // « Choisir ». React remet le formulaire à zéro après l'action ; un champ texte reprend alors sa valeur par défaut, qui
  // suit les données relues, mais un <select> garde l'option choisie à son premier affichage. Les sélecteurs lisent
  // désormais la même valeur que les champs texte (saisie renvoyée, sinon données relues) et sont reconstruits quand elle
  // change : le choix enregistré reste affiché, et une saisie refusée est reposée.
  const choix=(nom:"detecteur_fumee_present"|"attestation_assurance_fournie")=>{
    const renvoye=etat.valeurs?.[nom];
    if(renvoye==="oui"||renvoye==="non"||renvoye==="")return renvoye;
    return mentions[nom]==null?"":mentions[nom]?"oui":"non";
  };
  // Les deux sélecteurs sont bâtis comme les champs texte voisins (24/09) :
  // même <Label>, même hauteur (h-8) et mêmes angles (rounded-lg) — ils
  // étaient plus hauts de 4 px, plus carrés, et leur libellé décalé de 3 px.
  const base = useId();
  const classeChoix = "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm";
  return <form data-etape-enregistrement data-saisie-confirmee action={action} className="grid gap-4 sm:grid-cols-2">
    <div className="space-y-2"><Label htmlFor={`${base}-date`}>Date de l’état des lieux *</Label><Input id={`${base}-date`} name="date_edl" type="date" required disabled={signe} defaultValue={v("date_edl")} /></div>
    <div className="space-y-2 sm:col-span-2"><Label htmlFor="edl-presents">Personnes présentes *</Label><Input id="edl-presents" name="personnes_presentes" required disabled={signe} defaultValue={v("personnes_presentes")} placeholder="Bailleur, locataire, mandataire…" /></div>
    {type === "entree" ? <>
      <div className="space-y-2"><Label htmlFor={`${base}-detecteur`}>Détecteur de fumée *</Label><select key={`detecteur-${choix("detecteur_fumee_present")}`} id={`${base}-detecteur`} name="detecteur_fumee_present" required disabled={signe} defaultValue={choix("detecteur_fumee_present")} className={classeChoix}><option value="">Choisir</option><option value="oui">Présent</option><option value="non">Absent</option></select></div>
      {/* Un exemple se dit exemple : « Testé et fonctionnel » dans un champ
          obligatoire passait pour une valeur déjà saisie (24/09). */}
      <div className="space-y-2"><Label htmlFor="edl-detecteur-etat">État du détecteur *</Label><Input id="edl-detecteur-etat" name="detecteur_fumee_etat" required disabled={signe} defaultValue={v("detecteur_fumee_etat")} placeholder="ex. : testé et fonctionnel" /></div>
      <div className="space-y-2"><Label htmlFor={`${base}-assurance`}>Attestation d’assurance fournie *</Label><select key={`assurance-${choix("attestation_assurance_fournie")}`} id={`${base}-assurance`} name="attestation_assurance_fournie" required disabled={signe} defaultValue={choix("attestation_assurance_fournie")} className={classeChoix}><option value="">Choisir</option><option value="oui">Oui</option><option value="non">Non</option></select></div>
    </> : <div className="space-y-2 sm:col-span-2">{/* Lot T3 (R15-A1) : libellé du décret du 30 mars 2016 (mention de l'état des lieux de sortie) ; même champ qu'avant. */}<Label htmlFor="edl-adresse-restitution">Adresse du nouveau domicile ou du lieu d’hébergement du locataire *</Label><Input id="edl-adresse-restitution" name="adresse_restitution_depot" required disabled={signe} defaultValue={v("adresse_restitution_depot")} aria-describedby="edl-adresse-restitution-aide" /><p id="edl-adresse-restitution-aide" className="text-xs text-muted-foreground">Indiquée par le locataire à la remise des clés. Elle s’imprime sur l’état des lieux de sortie et sert à lui adresser le solde du dépôt de garantie.</p></div>}
    <div className="space-y-2 sm:col-span-2"><Label htmlFor="edl-observations">Observations des parties *</Label><textarea id="edl-observations" name="observations" required disabled={signe} rows={3} defaultValue={v("observations")} placeholder="Néant, ou observations contradictoires" className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm" /></div>
    {etat.erreur&&<p role="alert" className="text-sm text-destructive sm:col-span-2">{etat.erreur}</p>}{etat.succes&&<p role="status" className="text-sm text-success-soft-foreground sm:col-span-2">{etat.succes}</p>}
    {/* Contour et largeur du texte, comme « Enregistrer la grille » : étiré
        par la grille en bleu plein, il se lisait comme l'action principale de
        la page, qui est « Enregistrer et signer » (24/09). */}
    {!signe&&<BoutonEnvoi size="sm" variant="outline" className="justify-self-start sm:col-span-2">Enregistrer les mentions</BoutonEnvoi>}
  </form>;
}
