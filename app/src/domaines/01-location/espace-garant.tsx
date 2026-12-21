"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CadreProjet } from "./previsualisation-bail";
import type { VueGarant } from "./caution";

type Props = {
  dossier: VueGarant | null;
  copierAction: (version: string, piece: "bail" | "acte") => Promise<Uint8Array>;
  verifierAction: (version: string, saisie: string) => Promise<boolean>;
};

export function EspaceGarant(props: Props) {
  if (!props.dossier) return <p role="status">Aucun engagement disponible.</p>;
  return <Engagement key={props.dossier.version} {...props} dossier={props.dossier} />;
}

function Engagement({ dossier, copierAction, verifierAction }: Props & { dossier: VueGarant }) {
  const [saisie, saisir] = useState("");
  const [lecture, afficher] = useState<"bail" | "acte" | null>(null);
  const [attente, patienter] = useState(false);
  const [message, informer] = useState("");
  const [erreur, signaler] = useState("");

  async function agir(piece: "bail" | "acte" | "mention") {
    if (attente) return;
    patienter(true);
    informer("");
    signaler("");
    try {
      if (piece === "mention") {
        if (await verifierAction(dossier.version, saisie)) informer("Mention conforme. Aucune signature enregistrée.");
        else signaler("La mention est absente ou différente. Vérifiez le texte complet.");
        return;
      }
      const pdf = await copierAction(dossier.version, piece);
      if (!pdf.length) throw new Error();
      const lien = document.createElement("a");
      lien.href = URL.createObjectURL(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }));
      lien.download = piece === "acte" ? "projet-cautionnement.pdf" : "copie-bail.pdf";
      lien.click();
      setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
      informer("Copie préparée.");
    } catch {
      signaler("Opération indisponible. Actualisez le dossier puis réessayez.");
    } finally { patienter(false); }
  }

  return (
    <section aria-label="Mon engagement" className="mx-auto max-w-3xl space-y-5 wrap-anywhere">
      <header className="space-y-2 rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Mon engagement</h2>
        <p>Pour {dossier.locataire} · caution {dossier.forme} à durée indéterminée</p>
        <p>Plafond de l’engagement · {dossier.plafond}</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["bail", "acte"] as const).map(piece => (
          <div key={piece} className="min-w-0 rounded-xl border p-3">
            <Button type="button" className="min-h-11 w-full" aria-expanded={lecture === piece}
              onClick={() => afficher(lecture === piece ? null : piece)}>
              {lecture === piece ? "Fermer" : "Lire"} {piece === "bail" ? "le bail" : "l’acte"}
            </Button>
            <Button type="button" className="mt-2 min-h-11 w-full whitespace-normal" variant="outline"
              disabled={attente} onClick={() => agir(piece)}>
              {piece === "bail" ? "Télécharger la copie du bail" : "Télécharger mon acte"}
            </Button>
          </div>
        ))}
      </div>
      {lecture && <CadreProjet key={lecture} titre={lecture === "bail" ? "Bail associé" : "Projet d’acte"}
        html={dossier[lecture]} />}
      <div className="space-y-3 rounded-xl border p-4">
        <h3 className="font-semibold">Recopiez vous-même la mention</h3>
        <blockquote className="border-l-2 pl-3 text-sm leading-relaxed">{dossier.mention}</blockquote>
        <label className="block font-medium" htmlFor="mention-caution">Saisir ma mention</label>
        <textarea id="mention-caution" className="min-h-44 w-full rounded-lg border p-3" autoComplete="off"
          maxLength={2048} value={saisie} disabled={attente}
          onChange={e => { saisir(e.target.value); informer(""); signaler(""); }} />
        <Button type="button" className="min-h-11" disabled={attente} onClick={() => agir("mention")}>Vérifier ma mention</Button>
        <p className="text-sm text-muted-foreground">Cette vérification ne signe aucun document.</p>
      </div>
      <p role="status">{attente ? "Vérification en cours…" : message}</p>
      {erreur && <p role="alert" className="text-destructive">{erreur}</p>}
    </section>
  );
}
