"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

type Invitation = { invitationId: string; versionId: string };
type Situation = "a_signer" | "en_attente" | "refuse" | "actif";
type Props = {
  dossier: { etat: Situation; invitation?: Invitation } | null;
  lireAction: (cible: Invitation) => Promise<Uint8Array>;
  repondreAction: (cible: Invitation, decision: "signature" | "refus") => Promise<Exclude<Situation, "a_signer">>;
  exemplaireAction: () => Promise<Uint8Array>;
};

function telecharger(pdf: Uint8Array, nom: string) {
  if (!pdf.length) throw new Error("Document indisponible");
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }));
  lien.download = nom;
  lien.click();
  setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
}

export function SignatureBail(props: Props) {
  const d = props.dossier;
  if (!d) return <p role="status">Aucun bail à consulter.</p>;
  // Un changement de version invalide aussi l'accord de lecture à l'écran.
  return <Parcours key={d.etat + d.invitation?.invitationId} {...props} dossier={d} />;
}

function Parcours({ dossier, lireAction, repondreAction, exemplaireAction }: Props & { dossier: NonNullable<Props["dossier"]> }) {
  const [etat, afficher] = useState(dossier.etat);
  const [message, signaler] = useState("");
  const [attente, patienter] = useState(false);
  const [ouvert, ouvrir] = useState(false);
  const [lu, confirmer] = useState(false);

  async function agir(action: "lire" | "signature" | "refus" | "copie") {
    if (attente) return;
    patienter(true);
    signaler("");
    try {
      if (action === "copie") return telecharger(await exemplaireAction(), "bail-signe.pdf");
      if (!dossier.invitation) throw new Error();
      if (action === "lire") {
        telecharger(await lireAction(dossier.invitation), "bail-a-lire.pdf");
        ouvrir(true);
      } else {
        afficher(await repondreAction(dossier.invitation, action));
      }
    } catch {
      signaler("Opération indisponible. Actualisez le dossier pour vérifier son état avant de réessayer.");
    } finally { patienter(false); }
  }

  return (
    <section aria-label="Signature du bail" className="mx-auto max-w-xl space-y-4 rounded-xl border p-5">
      <h2 className="text-xl font-semibold">Mon bail</h2>
      {etat === "a_signer" && <>
        <p>Consultez le document. Votre signature portera sur cette version.</p>
        <Button variant="outline" disabled={attente} onClick={() => agir("lire")}>Lire le bail et ses annexes</Button>
        {ouvert && <label className="flex items-start gap-2">
          <input type="checkbox" checked={lu} disabled={attente} onChange={e => confirmer(e.target.checked)} />
          J’ai lu cette version et je souhaite la signer.
        </label>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={!lu || attente} onClick={() => agir("signature")}>Signer</Button>
          <Button variant="outline" disabled={attente} onClick={() => agir("refus")}>Refuser cette version</Button>
        </div>
      </>}
      {etat === "en_attente" && <p role="status">Signature reçue. Le bail attend les autres signatures.</p>}
      {etat === "refuse" && <p role="status">Version refusée. Le bail reste non signé.</p>}
      {etat === "actif" && <>
        <p role="status">Bail signé. Votre exemplaire est disponible.</p>
        <Button disabled={attente} onClick={() => agir("copie")}>Télécharger mon exemplaire</Button>
      </>}
      {message && <p role="alert">{message}</p>}
    </section>
  );
}
