"use client";
import { useId, useState } from "react";
import { modifierConsentementDocument, type EtatConsentement } from "@/app/actions/consentements-documents";
import { useActionFormulaire } from "@/lib/use-action-formulaire";
import { InfoContextuelle } from "@/components/info-contextuelle";
import type { InterlocuteurLocataire } from "@/lib/interlocuteur-locataire";
import { AdresseEmail } from "@/components/adresse-email";
// Audit palier 1 (P1-18) : l'accord pour les recommandés électroniques n'est demandé que si le service est relié
// (`recommandesProposes`). Un accord déjà donné reste visible pour être retiré ; le bloc ne disparaît pas sous les
// yeux du locataire après un retrait (choix figé à l'ouverture de la page).
// Lot 47 : `interlocuteur` — « gestionnaire » dans un espace d'agence, « bailleur » chez un propriétaire.
export function ConsentementsDocuments({ orgId, quittances, recommandes, email, retraitSeulement = false, recommandesProposes = false, interlocuteur }: { retraitSeulement?: boolean; recommandesProposes?: boolean; orgId: string; quittances: boolean; recommandes: boolean; email: string; interlocuteur: InterlocuteurLocataire }) {
  const [afficherRecommandes] = useState(recommandesProposes || recommandes);
  return <section aria-label="Réception de mes documents" className="loc-carte divide-y divide-[var(--filet)] py-1!">
    <Choix retraitSeulement={retraitSeulement} orgId={orgId} email={email} nature="quittances" accepte={quittances} titre="Recevoir mes quittances et reçus par e-mail" texte={`J’accepte de recevoir mes quittances et reçus par voie électronique, à l’adresse e-mail indiquée ci-dessous. Sans cet accord, je peux demander un exemplaire papier à mon ${interlocuteur}.`} interlocuteur={interlocuteur} />
    {afficherRecommandes && <Choix retraitSeulement={retraitSeulement || !recommandesProposes} orgId={orgId} email={email} nature="recommandes" accepte={recommandes} titre="Recevoir mes recommandés par voie électronique" texte="J’accepte que mon bailleur m’adresse ses lettres recommandées par voie électronique à l’adresse e-mail indiquée ci-dessous. Cet accord est distinct de celui des quittances. Je peux le retirer pour les futurs envois." interlocuteur={interlocuteur} />}
  </section>;
}
// Demande du propriétaire (02/01/2027) : un interrupteur par accord, les explications derrière le « i ». Le titre dit à lui
// seul ce qui est accepté ; ce qui empêche d'activer (adresse absente, accord fermé) reste écrit sur la carte.
function Choix({ orgId, nature, accepte, titre, texte, email, retraitSeulement, interlocuteur }: { retraitSeulement: boolean; orgId: string; nature: "quittances" | "recommandes"; accepte: boolean; titre: string; texte: string; email: string; interlocuteur: InterlocuteurLocataire }) {
  const id = useId();
  const [courant, setCourant] = useState(accepte);
  // L'interrupteur suit le doigt ; il revient à sa place si l'enregistrement n'est pas confirmé.
  const [vise, setVise] = useState<boolean | null>(null);
  const { etat, enCours, soumettre } = useActionFormulaire<EtatConsentement>(async (precedent, form) => {
    setVise(form.get("accepte") === "oui");
    try {
      const resultat = await modifierConsentementDocument(orgId, nature, precedent, form);
      if (typeof resultat.accepte === "boolean") setCourant(resultat.accepte);
      return resultat;
    } finally { setVise(null); }
  });
  const active = vise ?? courant;
  const empechement = courant ? null : retraitSeulement ? "Cet accord ne peut pas être donné actuellement." : !email ? `Adresse e-mail à renseigner auprès de votre ${interlocuteur}.` : null;
  return <form data-saisie-confirmee onSubmit={soumettre} aria-labelledby={`${id}-titre`} className="py-1">
    <div className="flex items-center gap-1">
      <h2 id={`${id}-titre`} className="titre-carte min-w-0 text-base font-medium">{titre}</h2>
      <InfoContextuelle libelle="À propos de cet accord"><span className="block">{texte}</span>{email && <span className="mt-2 block">Adresse : <AdresseEmail adresse={email} /></span>}<span className="mt-2 block">Vous pouvez désactiver cet accord à tout moment.</span></InfoContextuelle>
      <button type="submit" role="switch" aria-checked={active} aria-labelledby={`${id}-titre`} aria-describedby={empechement ? `${id}-empechement` : undefined} aria-busy={enCours} disabled={enCours || empechement !== null}
        className="ml-auto inline-flex min-h-11 shrink-0 items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed">
        <span aria-hidden="true" className={`inline-flex h-7 w-12 items-center rounded-full p-0.5 transition-colors motion-reduce:transition-none ${active ? "bg-[var(--bleu)]" : "bg-[#7d8794]"} ${empechement ? "opacity-50" : ""}`}>
          <span className={`size-6 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${active ? "translate-x-5" : ""}`} />
        </span>
      </button>
    </div>
    <input type="hidden" name="email" value={email} /><input type="hidden" name="accepte" value={courant ? "non" : "oui"} />
    {empechement && <p id={`${id}-empechement`} className="pb-2 text-sm text-muted-foreground">{empechement}</p>}
    {etat.erreur && <p role="alert" className="err">{etat.erreur}</p>}
    <p role="status" className="sr-only">{etat.succes}</p>
  </form>;
}
