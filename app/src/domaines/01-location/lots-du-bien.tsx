"use client";

import { useRef, useState, type FormEvent } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { nouvelleCleEnvoi } from "@/lib/cle-envoi";
import { COULEURS_ETAT_LOT, ETATS_LOT, formaterSurface } from "@/lib/parc";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import type { RetourLot, SaisieLot, VueParc } from "./parc";

type Props = {
  initial: VueParc | null;
  ajouterAction: (saisie: SaisieLot) => Promise<RetourLot>;
};

export function LotsDuBien({ initial, ajouterAction }: Props) {
  const [vue, changerVue] = useState(initial);
  const [retour, afficher] = useState<RetourLot | null>(null);
  const [attente, patienter] = useState(false);
  const [reprise, reprendre] = useState<{ saisie: SaisieLot; champs: FormData } | null>(null);
  const verrou = useRef(false);

  async function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!vue || verrou.current) return;
    const formulaire = e.currentTarget;
    const champs = reprise?.champs ?? new FormData(formulaire);
    if (!reprise) preparerSoumission(formulaire, champs);
    const saisie = reprise?.saisie ?? {
      bienId: vue.bienId, cle: nouvelleCleEnvoi(),
      nom: String(champs.get("nom") ?? ""),
      surface: String(champs.get("surface") ?? ""),
      pieces: String(champs.get("pieces") ?? ""),
      meuble: champs.has("meuble"),
    };
    verrou.current = true;
    patienter(true);
    try {
      const resultat = await ajouterAction(saisie);
      afficher(resultat);
      reprendre(null);
      if ("vue" in resultat) {
        changerVue(resultat.vue);
        if (confirmerSoumission(champs)) formulaire.reset();
      }
    } catch {
      // La réponse peut s'être perdue après l'ajout. Conserver la même clé
      // et les mêmes champs jusqu'à la confirmation du serveur.
      reprendre({ saisie, champs });
      afficher({ erreur: "Réponse interrompue. Réessayez pour vérifier l’ajout de ce lot." });
    } finally {
      verrou.current = false;
      patienter(false);
    }
  }

  if (!vue) return <p role="alert">Bien indisponible. Rechargez la page.</p>;
  return (
    <section aria-label="Lots du bien" className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header className="space-y-1 wrap-anywhere">
        <p className="text-sm font-medium text-muted-foreground">Parc</p>
        <h1 className="text-2xl font-semibold">{vue.nom}</h1>
        <p>{vue.adresse}</p>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
        <section className="min-w-0 rounded-2xl border bg-card">
          <h2 className="border-b p-5 text-lg font-semibold">Lots du bien ({vue.lots.length})</h2>
          {!vue.lots.length && <p className="p-5 text-muted-foreground">Ajoutez le premier lot de ce bien.</p>}
          <ul className="divide-y">
            {vue.lots.map(lot => (
              <li key={lot.id} className="space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold wrap-anywhere">{lot.nom}</h3>
                  <span className={COULEURS_ETAT_LOT[lot.etat]}>{ETATS_LOT[lot.etat]}</span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {formaterSurface(lot.surface)} · {lot.pieces} {lot.pieces === 1 ? "pièce" : "pièces"} · {lot.meuble ? "Meublé" : "Non meublé"}
                </p>
              </li>
            ))}
          </ul>
        </section>
        <div className="min-w-0 space-y-4">
          {retour && "vue" in retour && (
            <p role="status" className="rounded-xl bg-muted p-4 font-medium">
              {retour.dejaPresent ? "Lot déjà enregistré. Aucun doublon." : "Lot enregistré."}
            </p>
          )}
          {vue.ajoutPossible ? (
            <form data-saisie-confirmee onSubmit={envoyer} onChange={() => afficher(null)} aria-busy={attente}
              className="space-y-4 rounded-2xl border bg-card p-5">
              <h2 className="text-lg font-semibold">Ajouter un lot</h2>
              <p className="text-sm text-muted-foreground">Le lot reprend l’adresse du bien.</p>
              <fieldset disabled={attente || !!reprise} className="grid min-w-0 gap-4">
                <label className="grid min-w-0 gap-1.5">Nom du lot
                  <Input name="nom" required placeholder="Studio sur cour" className="h-11" />
                </label>
                <label className="grid min-w-0 gap-1.5">Surface en m²
                  <Input name="surface" required inputMode="decimal" placeholder="28,50" className="h-11" />
                </label>
                <label className="grid min-w-0 gap-1.5">Nombre de pièces
                  <Input name="pieces" required inputMode="numeric" className="h-11" />
                </label>
                <label className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" name="meuble" className="size-5 accent-primary" /> Logement meublé
                </label>
              </fieldset>
              {retour && "erreur" in retour && <p role="alert" className="text-sm text-destructive">{retour.erreur}</p>}
              <BoutonEnvoi className="min-h-11 w-full" enCours={attente} enCoursTexte="Enregistrement…">
                {reprise ? "Réessayer" : "Enregistrer"}
              </BoutonEnvoi>
            </form>
          ) : <p className="text-sm text-muted-foreground">Ce bien ne peut comporter qu’un seul lot.</p>}
        </div>
      </div>
    </section>
  );
}
