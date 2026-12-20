"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { eur, formaterDate, formaterDateHeure } from "@/lib/ged";
import type { ChoixReception, Reception, VueLocataire } from "./mes-loyers";

type Props = {
  dossier: VueLocataire | null;
  telechargerAction: (id: string) => Promise<string>;
  modifierAction: (choix: ChoixReception) => Promise<Reception>;
};
type Terme = VueLocataire["termes"][number];
const mois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const euros = (centimes: number) => eur(centimes / 100);

function DocumentLoyer({ piece, telechargerAction }: Pick<Props, "telechargerAction"> & { piece: Terme["pieces"][number] }) {
  const [etat, indiquer] = useState<"repos" | "attente" | "erreur">("repos");
  const finale = piece.nature === "quittance";

  async function telecharger() {
    indiquer("attente");
    try {
      const texte = await telechargerAction(piece.documentId);
      if (!texte.trim()) throw new Error();
      const lien = document.createElement("a");
      lien.href = URL.createObjectURL(new Blob([texte], { type: "text/plain;charset=utf-8" }));
      lien.download = piece.nature + "-" + piece.date + ".txt";
      lien.click();
      // Laisser au navigateur le temps de prendre la copie, puis libérer l'URL.
      setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
      indiquer("repos");
    } catch {
      indiquer("erreur");
    }
  }

  return (
    <li className="space-y-2 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">{finale ? "Quittance gratuite" : "Reçu partiel"} · {euros(piece.montantCentimes)}</p>
          <p className="text-sm text-muted-foreground">{formaterDate(piece.date)}</p>
        </div>
        <Button type="button" className="min-h-11 w-full whitespace-normal sm:w-auto" disabled={etat === "attente"}
          onClick={telecharger} variant={finale ? "default" : "outline"}>
          {etat === "attente" ? "Préparation…" : finale ? "Télécharger la quittance" : "Télécharger le reçu"}
        </Button>
      </div>
      {etat === "erreur" && <p role="alert" className="text-sm text-destructive">Document indisponible. Réessayez.</p>}
    </li>
  );
}

function ModeReception({ dossier, modifierAction }: Pick<Props, "modifierAction"> & { dossier: VueLocataire }) {
  const [mode, afficher] = useState(dossier.reception);
  const [etat, indiquer] = useState<"repos" | "attente" | "confirme" | "erreur">("repos");
  const enCours = useRef(false);
  const panneau = useRef<HTMLDetailsElement>(null);

  async function modifier() {
    if (enCours.current) return;
    enCours.current = true;
    indiquer("attente");
    try {
      afficher(await modifierAction({ numerique: !mode.numerique, adresse: mode.numerique ? null : dossier.adresse }));
      if (panneau.current) {
        panneau.current.open = false;
        panneau.current.querySelector("summary")?.focus();
      }
      indiquer("confirme");
    } catch {
      indiquer("erreur");
    } finally {
      enCours.current = false;
    }
  }

  return (
    <section aria-label="Réception" className="min-w-0 space-y-3 rounded-2xl border bg-card p-5">
      <h2 className="text-lg font-semibold">Réception de mes documents</h2>
      <div role="status" className="rounded-xl bg-muted p-3 text-sm">
        <strong>{mode.numerique ? "Par e-mail" : "Sur papier"}</strong>
        {mode.modifieLe && <p>Choix du {formaterDateHeure(mode.modifieLe)}</p>}
        {etat === "confirme" && <p>Votre choix est enregistré.</p>}
      </div>
      <details ref={panneau}>
        <summary className="cursor-pointer py-3 text-sm font-medium text-primary">Modifier mon mode de réception</summary>
        <div className="space-y-3 text-sm">
          {mode.numerique || (dossier.peutAccepter && dossier.adresse) ? <>
            <p className="[overflow-wrap:anywhere]">{mode.numerique
              ? "Le retour au papier retire votre accord pour les prochains envois par e-mail."
              : "Je souhaite recevoir mes quittances et reçus par e-mail à " + dossier.adresse + ". Je peux retirer mon accord ici."}</p>
            <Button className="min-h-11 w-full whitespace-normal" type="button" onClick={modifier} disabled={etat === "attente"}>
              {etat === "attente" ? "Enregistrement…" : mode.numerique ? "Revenir au papier" : "J’accepte l’envoi par e-mail"}
            </Button>
          </> : <p>La réception par e-mail est indisponible. Vos documents restent accessibles ici.</p>}
          {etat === "erreur" && <p role="alert" className="text-destructive">Choix non confirmé. Réessayez ou rechargez la page.</p>}
        </div>
      </details>
    </section>
  );
}

export function MesLoyers({ dossier, telechargerAction, modifierAction }: Props) {
  return (
    <section aria-label="Loyers du locataire" className="mx-auto max-w-5xl space-y-5 px-4 py-6 text-foreground sm:p-8">
      <header>
        <h1 className="text-2xl font-semibold">Mes loyers</h1>
        {dossier && <p className="mt-1 break-words text-muted-foreground">{dossier.logement}</p>}
      </header>
      {!dossier ? <p role="alert">Vos loyers sont indisponibles. Rechargez la page.</p> :
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_21rem]">
          <div className="min-w-0 space-y-4">
            {!dossier.termes.length && <p role="status">Aucune échéance sur ce bail.</p>}
            {dossier.termes.map((t) => (
              <article className="rounded-2xl border bg-card px-5 pt-5" key={t.periode}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold first-letter:uppercase">{mois.format(new Date(t.periode))}</h2>
                  <span className="font-medium">{t.resteCentimes ? "Reste dû " + euros(t.resteCentimes) : "Soldé"}</span>
                </div>
                <details className="pb-2 text-sm">
                  <summary className="cursor-pointer py-3 font-medium text-primary">Voir le détail</summary>
                  <p className="flex justify-between gap-2">Loyer et charges <strong>{euros(t.montantDuCentimes)}</strong></p>
                  {t.versements.map((v, index) => (
                    <p className="flex flex-wrap justify-between gap-2 py-1" key={index}>
                      Versement du {formaterDate(v.datePaiement)} <span>{euros(v.montantCentimes)}</span>
                    </p>
                  ))}
                </details>
                {!t.resteCentimes && !t.pieces.some((p) => p.nature === "quittance") &&
                  <p className="pb-4 text-sm">Votre quittance est en préparation.</p>}
                {!!t.pieces.length && <ul className="divide-y border-t">
                  {t.pieces.map((piece) => (
                    <DocumentLoyer key={piece.documentId} piece={piece} telechargerAction={telechargerAction} />
                  ))}
                </ul>}
              </article>
            ))}
          </div>
          <ModeReception dossier={dossier} modifierAction={modifierAction} />
        </div>}
    </section>
  );
}
