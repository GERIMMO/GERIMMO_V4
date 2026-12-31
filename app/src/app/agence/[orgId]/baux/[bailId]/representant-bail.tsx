"use client";

import { useActionState } from "react";
import { PenLine } from "lucide-react";
import { completerPrenomRepresentantBail, designerRepresentantBail } from "@/app/actions/personnes-bail";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { LONGUEUR_MAX } from "@/lib/limites-saisie";

const CHAMP = "grid content-start gap-1.5 text-sm font-medium";
const LISTE = "min-h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-sm font-normal";

type Choix = { id: string; libelle: string };

function PrenomManquant({ org, bail, personne }: { org: string; bail: string; personne: Choix }) {
  const [etat, action, pending] = useActionState(completerPrenomRepresentantBail.bind(null, org, bail, personne.id), {});
  return <form data-saisie-confirmee action={action} className="space-y-2 rounded-md border p-3">
    <label className="block space-y-1">
      <span>Prénom de {personne.libelle}</span>
      <Input name="prenom" required maxLength={LONGUEUR_MAX.prenom} />
    </label>
    <BoutonEnvoi disabled={pending} variant="outline">Enregistrer le prénom</BoutonEnvoi>
    {etat.erreur && <p role="alert">{etat.erreur}</p>}
  </form>;
}

export function RepresentantBail({ org, bail, societe, personnes, personnesSansPrenom, pieces, actuel, fiche }: {
  org: string;
  bail: string;
  societe: Choix;
  personnes: Choix[];
  personnesSansPrenom: Choix[];
  pieces: Choix[];
  actuel?: { personne_id: string; justificatif_id: string; fin_validite: string | null };
  fiche: string;
}) {
  const [etat, action, pending] = useActionState(designerRepresentantBail.bind(null, org, bail, societe.id), {});
  const representantEnregistre = personnes.find(p => p.id === actuel?.personne_id);
  return <section className="bail-personnes-section bail-personnes-garants" aria-labelledby={`signataire-${societe.id}`}>
    <div className="bail-personnes-entete"><span className="bail-personnes-icone"><PenLine size={19} aria-hidden="true" /></span><div>
      <h3 id={`signataire-${societe.id}`}>Qui signe pour {societe.libelle} ?</h3>
      <p>Le représentant légal ou une personne habilitée, avec le justificatif de son pouvoir.</p>
    </div></div>
    <form data-saisie-confirmee action={action} className="grid gap-4">
      {representantEnregistre && <p className="text-sm">Représentant enregistré pour ce bail : {representantEnregistre.libelle}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
      <label className={CHAMP}>Représentant habilité *<select className={LISTE} name="personne" defaultValue={actuel?.personne_id ?? ""} required>
        <option value="">Choisir une personne</option>
        {personnes.map(p => <option key={p.id} value={p.id}>{p.libelle}</option>)}
      </select></label>
      <label className={CHAMP}>Justificatif du pouvoir *<select className={LISTE} name="justificatif" defaultValue={actuel?.justificatif_id ?? ""} required>
        <option value="">Choisir un PDF</option>
        {pieces.map(p => <option key={p.id} value={p.id}>{p.libelle}</option>)}
      </select></label>
      <label className={CHAMP}>Fin du pouvoir, si prévue<Input type="date" name="fin" defaultValue={actuel?.fin_validite ?? ""} /></label>
      </div>
      <p className="text-sm">{!pieces.length && "Aucun justificatif en PDF sur la fiche de la société. "}<a className="underline underline-offset-2" href={fiche}>Ajouter un justificatif sur la fiche de la société</a></p>
      <label className="flex min-h-[var(--cible-tactile)] items-center gap-2.5 text-sm"><input type="checkbox" required name="verifie" className="size-5 shrink-0" /> J’ai vérifié que cette personne peut signer ce bail pour la société. *</label>
      <div className="flex flex-wrap gap-2"><BoutonEnvoi disabled={pending || !pieces.length || !personnes.length}>Confirmer le représentant</BoutonEnvoi>
      {actuel && <BoutonEnvoi name="operation" value="retirer" formNoValidate disabled={pending} variant="outline" className="btn-retirer">Retirer le pouvoir</BoutonEnvoi>}</div>
      {etat.erreur && <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && <p role="status" className="text-sm text-success-soft-foreground">{etat.succes}</p>}
    </form>
    {personnesSansPrenom.length > 0 && <div className="space-y-2 text-sm">
      <p>Pour choisir une personne ci-dessous comme représentante, ajoutez d’abord son prénom. Vous pourrez ensuite confirmer son pouvoir avec le justificatif.</p>
      {personnesSansPrenom.map(personne => <PrenomManquant key={personne.id} org={org} bail={bail} personne={personne} />)}
    </div>}
    {!personnes.length && !personnesSansPrenom.length && <p className="text-sm">Ajoutez une personne dans l’annuaire pour pouvoir la choisir comme représentante.</p>}
  </section>;
}
