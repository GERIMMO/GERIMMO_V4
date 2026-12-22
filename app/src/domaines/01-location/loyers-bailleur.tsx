"use client";

import { useRef, useState, type FormEvent } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { nouvelleCleEnvoi } from "@/lib/cle-envoi";
import { eur } from "@/lib/ged";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import type { ReponsePaiement, Saisie, VueLoyers } from "./loyers";

const mois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const euros = (centimes: number) => eur(centimes / 100);
const periode = (jour: string) => mois.format(new Date(jour));

function Echeancier({ appels }: Pick<VueLoyers, "appels">) {
  const reste = appels.reduce((somme, a) => somme + a.du - a.couvert, 0);
  return (
    <section aria-label="Échéancier" className="min-w-0 overflow-hidden rounded-2xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/60 p-5">
        <h2 className="text-lg font-semibold">Échéancier</h2>
        <p className="text-sm">Reste dû <strong className="ml-1 text-xl tabular-nums">{euros(reste)}</strong></p>
      </div>
      <ul className="divide-y">
        {appels.map(({ periode: date, dateEcheance, du, couvert }) => (
          <li key={date} className="grid gap-3 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-semibold first-letter:uppercase">{periode(date)}</h3>
              <span className="text-sm font-medium">{du === couvert ? "Soldé" : "Reste " + euros(du - couvert)}</span>
            </div>
            <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary" style={{ width: (du ? 100 * couvert / du : 100) + "%" }} />
            </div>
            <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
              <span>Échéance du {dateEcheance.split("-").reverse().join("/")}</span>
              <span className="tabular-nums">{euros(couvert)} sur {euros(du)}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Props = {
  initial: VueLoyers | null;
  enregistrerAction: (saisie: Saisie) => Promise<ReponsePaiement>;
};

export function LoyersBailleur({ initial, enregistrerAction }: Props) {
  const [vue, changerVue] = useState(initial);
  const [retour, afficher] = useState<ReponsePaiement | null>(null);
  const [reprise, reprendre] = useState<{ saisie: Saisie; champs: FormData } | null>(null);
  const [attente, patienter] = useState(false);
  const verrou = useRef(false);
  const cle = useRef("");

  async function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Le second clic peut précéder le rendu du bouton désactivé.
    if (verrou.current) return;
    const formulaire = e.currentTarget;
    // Conserver l'empreinte d'origine à la reprise. Les champs sont alors
    // désactivés et une nouvelle FormData ne les contiendrait plus.
    const champs = reprise?.champs ?? new FormData(formulaire);
    if (!reprise) preparerSoumission(formulaire, champs);
    cle.current ||= nouvelleCleEnvoi();
    const saisie = reprise?.saisie ?? {
      cle: cle.current,
      montant: String(champs.get("montant") ?? ""),
      datePaiement: String(champs.get("date") ?? ""),
      mode: String(champs.get("mode") ?? ""),
      confirmation: retour && "confirmation" in retour ? retour.confirmation : undefined,
    };
    verrou.current = true;
    patienter(true);
    try {
      const resultat = await enregistrerAction(saisie);
      reprendre(null);
      afficher(resultat);
      if ("vue" in resultat) {
        changerVue(resultat.vue);
        cle.current = "";
        if (confirmerSoumission(champs)) formulaire.reset();
      }
    } catch {
      // La réponse peut s'être perdue après l'écriture. Figer les valeurs
      // jusqu'à ce que le serveur confirme le résultat de cette commande.
      reprendre({ saisie, champs });
      afficher({ erreur: "Réponse interrompue. Réessayez ce même paiement pour vérifier son enregistrement." });
    } finally {
      verrou.current = false;
      patienter(false);
    }
  }

  return (
    <section aria-label="Loyers du bail" className="mx-auto max-w-5xl space-y-5 px-4 py-6 text-foreground sm:p-8">
      <header>
        <h1 className="text-2xl font-semibold">Loyers</h1>
        {vue && <p className="mt-1 break-words text-muted-foreground">{vue.logement}</p>}
      </header>
      {!vue ? <p role="alert">Échéancier indisponible. Rechargez la page.</p>
        : !vue.appels.length ? <p role="status">Aucune échéance sur ce bail.</p>
        : <div className="grid items-start gap-5 lg:grid-cols-[1fr_23rem]">
          <Echeancier appels={vue.appels} />
          <form data-saisie-confirmee onSubmit={envoyer} onChange={() => afficher(null)} aria-busy={attente}
            className="min-w-0 space-y-4 rounded-2xl border bg-card p-5">
            <div>
              <h2 className="text-lg font-semibold">Enregistrer un paiement</h2>
              <p className="mt-1 text-sm text-muted-foreground">Indiquez le versement déjà reçu.</p>
            </div>
            <fieldset disabled={attente || !!reprise} className="grid min-w-0 gap-4 text-sm font-medium">
              <label className="grid min-w-0 gap-1.5">Montant reçu (€)
                <Input name="montant" inputMode="decimal" placeholder="0,00" required className="h-11" />
              </label>
              <label className="grid min-w-0 gap-1.5">Date du paiement
                <Input name="date" type="date" defaultValue={vue.aujourdhui} max={vue.aujourdhui} required className="h-11" />
              </label>
              <label className="grid min-w-0 gap-1.5">Mode de paiement
                <select name="mode" className="h-11 w-full rounded-lg border border-input bg-card px-2 text-base focus-visible:ring-2 focus-visible:ring-ring">
                  <option value="virement">Virement</option>
                  <option value="cheque">Chèque</option>
                  <option value="prelevement">Prélèvement</option>
                  <option value="especes">Espèces</option>
                  <option value="autre">Autre</option>
                </select>
              </label>
            </fieldset>
            {retour && "erreur" in retour && <p role="alert" className="text-sm text-destructive">{retour.erreur}</p>}
            {retour && "confirmation" in retour && <p role="alert" className="text-sm">{retour.message}</p>}
            <BoutonEnvoi className="min-h-11 w-full whitespace-normal" enCours={attente} enCoursTexte="Enregistrement…">
              {reprise ? "Réessayer" : retour && "confirmation" in retour
                ? "Confirmer " + euros(retour.confirmation) : "Enregistrer le paiement"}
            </BoutonEnvoi>
            {retour && "vue" in retour && (
              <div role="status" className="space-y-2 rounded-xl bg-muted p-3 text-sm">
                <p className="font-semibold">Paiement enregistré · {euros(retour.recuCentimes)}</p>
                <details>
                  <summary className="cursor-pointer py-3 font-medium text-primary">Voir la répartition</summary>
                  {retour.repartition.map((part) => (
                    <p key={part.periode ?? "credit"} className="flex flex-wrap justify-between gap-1">
                      <span className="first-letter:uppercase">{part.periode ? periode(part.periode) : "Crédit"}</span>
                      <span>{euros(part.montantCentimes)}</span>
                    </p>
                  ))}
                </details>
              </div>
            )}
          </form>
        </div>}
    </section>
  );
}
