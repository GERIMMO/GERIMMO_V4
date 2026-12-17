"use client";

import { useState, type FormEvent } from "react";
import { lignesCession, lireCessionImmobiliere } from "@/lib/plus-value-immobiliere";
import { nombreAffiche } from "@/lib/nombre-affiche";

const classe = "min-h-11 w-full rounded-lg border border-input bg-background px-3";
const euros = { format: (n: number) => nombreAffiche(n, { style: "currency", currency: "EUR" }) };

function Montant({ nom, libelle, requis = false }: { nom: string; libelle: string; requis?: boolean }) {
  return <label className="grid gap-1 text-sm">{libelle}<input name={nom} className={classe} inputMode="decimal" maxLength={14} required={requis} /></label>;
}

export function FormulaireCession({ action }: { action: string }) {
  const [retour, setRetour] = useState<ReturnType<typeof lireCessionImmobiliere> | null>(null);
  function calculer(e: FormEvent<HTMLFormElement>) {
    const resultat = lireCessionImmobiliere(new FormData(e.currentTarget));
    setRetour(resultat);
    if (resultat.erreur || (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") !== "pdf") e.preventDefault();
  }
  return <>
    <form data-saisie-libre method="post" action={action} onSubmit={calculer} onChange={() => setRetour(null)} className="space-y-5">
      <section className="loc-carte space-y-3">
        <h2 className="text-lg font-semibold">Dates et prix des actes</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Date d’acquisition<input type="date" name="achat" className={classe} required /></label>
          <label className="grid gap-1 text-sm">Date de cession<input type="date" name="vente" className={classe} min="2025-01-01" max="2026-12-31" required /></label>
          <Montant nom="prixAchat" libelle="Prix d’acquisition (€)" requis />
          <Montant nom="prixVente" libelle="Prix de cession (€)" requis />
          <Montant nom="chargesAcquereur" libelle="Charges et indemnités à ajouter au prix de cession (€)" />
          <Montant nom="fraisVente" libelle="Frais de cession déductibles et TVA acquittée (€)" />
        </div>
      </section>
      <section className="loc-carte space-y-3">
        <h2 className="text-lg font-semibold">Majoration du prix d’acquisition</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Option pour les frais d’acquisition
            <select name="modeFrais" className={classe}><option value="reels">Montant justifié</option><option value="forfait">Forfait de 7,5 %</option></select>
          </label>
          <Montant nom="fraisAchat" libelle="Frais d’acquisition justifiés (€)" />
          <label className="grid gap-1 text-sm">Option pour les travaux
            <select name="modeTravaux" className={classe}><option value="reels">Montant admissible justifié</option><option value="forfait">Forfait de 15 %</option></select>
          </label>
          <Montant nom="travaux" libelle="Travaux admissibles justifiés avant amortissements (€)" />
        </div>
        <p className="text-sm text-muted-foreground">Le forfait travaux suppose plus de cinq ans de détention. Pour les dépenses réelles, retenez les travaux admis au titre du prix d’acquisition fiscal.</p>
      </section>
      <section className="loc-carte space-y-3">
        <h2 className="text-lg font-semibold">Régime et pièces</h2>
        <label className="grid gap-1 text-sm">Situation du bien vendu
          <select name="mode" className={classe}>
            <option value="nue">Location nue sans amortissement fiscal</option>
            <option value="nue_amortie">Location nue avec amortissement fiscal de l’article 31</option>
            <option value="lmnp">LMNP, logement ordinaire</option>
            <option value="lmnp_residence_exclue">LMNP, résidence exclue de la réintégration de l’acquisition</option>
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Montant nom="amortissementsAchat" libelle="Amortissements de l’acquisition admis en déduction à réintégrer (€)" />
          <Montant nom="amortissementsTravaux" libelle="Amortissements admis en déduction sur les travaux réels saisis (€)" />
        </div>
        <p className="text-sm text-muted-foreground">Reprenez les amortissements effectivement déduits. Ventilez entre acquisition et travaux pour éviter le double compte.</p>
        <label className="grid gap-1 text-sm">Référence du bien et des justificatifs<input name="reference" className={classe} minLength={3} maxLength={200} required /></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirme" value="oui" required className="mt-1" />
          <span>Je vends seul un logement bâti situé en France, acheté à titre onéreux en une fois. Je suis résident fiscal français et affilié au régime français. J’ai vérifié le régime, les justificatifs et l’absence d’exonération ou d’abattement particulier applicable.</span>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-or min-h-11">Calculer la plus-value</button>
          <button type="submit" value="pdf" className="btn-secondaire min-h-11">Télécharger la fiche PDF</button>
        </div>
        {retour?.erreur && <p className="err" role="alert">{retour.erreur}</p>}
      </section>
    </form>
    {retour?.saisie && retour?.calcul && <section className="loc-carte space-y-3" aria-labelledby="titre-resultat-cession">
      <h2 id="titre-resultat-cession" className="text-lg font-semibold">Chiffrage de la cession</h2>
      <p role="status" className="text-sm">{retour.saisie.reference} · {retour.calcul.annees} années pleines</p>
      {retour.calcul.exonerePetitPrix && <p className="text-sm">Exonération estimée pour prix de cession au plus égal à 15 000 €.</p>}
      <dl className="divide-y divide-border">{lignesCession(retour.saisie, retour.calcul).map(([label, montant]) =>
        <div key={label} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
          <dt>{label}</dt><dd className="font-semibold">{euros.format(montant / 100)}</dd>
        </div>)}</dl>
    </section>}
  </>;
}
