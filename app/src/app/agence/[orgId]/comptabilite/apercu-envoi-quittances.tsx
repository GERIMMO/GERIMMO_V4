"use client";

import Link from "next/link";
import type { EtatEnvoiGroupe } from "@/app/actions/quittancement";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { eur } from "@/lib/ged";

export function ApercuEnvoiQuittances({ apercu, action, enCours }: {
  apercu: NonNullable<EtatEnvoiGroupe["apercu"]>;
  action: (donnees: FormData) => void;
  enCours: boolean;
}) {
  const { documents, exclus } = apercu;
  return (
    <section aria-labelledby="apercu-envoi-quittances" className="space-y-3 rounded-lg border border-border p-3 sm:p-4">
      <h3 id="apercu-envoi-quittances" className="font-semibold">Documents et destinataires</h3>
      {documents.length > 0 ? (
        <>
          <p>Vérifiez la liste avant de confirmer l’envoi.</p>
          <ul className="divide-y divide-border">
            {documents.map((d) => (
              <li key={d.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <Link href={`/quittance/${d.id}`} target="_blank" rel="noreferrer" className="lien-texte inline-flex min-h-11 items-center">
                    {d.sujet}
                  </Link>
                  <p>{d.logement} · {d.nom || "Locataire"} · {d.email}</p>
                </div>
                <span className="montant font-semibold">{eur(d.montant)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : <p>Aucun document ne peut être envoyé.</p>}
      {exclus.length > 0 && (
        <div className="space-y-1">
          <p className="font-medium">Documents non envoyés</p>
          <ul className="space-y-2">
            {exclus.map((d) => <li key={d.id}><strong>{d.sujet} · {d.logement}</strong><p>{d.motif}</p></li>)}
          </ul>
        </div>
      )}
      <form data-saisie-confirmee action={action} className="flex flex-wrap gap-2">
        <input type="hidden" name="empreinte" value={apercu.empreinte} />
        {documents.length > 0 && (
          <BoutonEnvoi enCours={enCours} enCoursTexte="Envoi…" className="min-h-11">Confirmer l’envoi</BoutonEnvoi>
        )}
        <BoutonEnvoi name="annuler" value="1" disabled={enCours} variant="outline" className="min-h-11">Annuler</BoutonEnvoi>
      </form>
    </section>
  );
}
