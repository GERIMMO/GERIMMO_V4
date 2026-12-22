"use client";

import { useId, useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";

export type EtatDepot = { statut: string; revision: number; motif: string | null };

export function DepotFacture({ etat, pieceAction, deposerAction }: {
  etat: EtatDepot;
  pieceAction: (fichier: File) => Promise<string>;
  deposerAction: (documentId: string) => Promise<void>;
}) {
  const id = useId();
  const fichier = useRef<File | null>(null);
  const piece = useRef<{ fichier: File; id: string } | null>(null);
  const [nom, afficher] = useState("");
  const verrou = useRef(false);
  const [phase, changer] = useState<"repos" | "envoi" | "fini" | "erreur">("repos");
  if (etat.statut === "validee") return <p role="status">Facture validée par le bailleur.</p>;
  if (phase === "fini" || etat.statut === "deposee") return <p role="status">Facture déposée. En attente du bailleur.</p>;
  return <form className="mx-auto grid max-w-xl gap-4 p-4" method="post" data-saisie-confirmee onSubmit={async e => {
    e.preventDefault();
    const pdf = fichier.current;
    if (!pdf || verrou.current) return;
    const donnees = new FormData(e.currentTarget);
    preparerSoumission(e.currentTarget, donnees);
    verrou.current = true;
    changer("envoi");
    try {
      // Si la réponse se perd, reprendre le dépôt privé du même fichier.
      if (piece.current?.fichier !== pdf) piece.current = { fichier: pdf, id: await pieceAction(pdf) };
      await deposerAction(piece.current.id);
      confirmerSoumission(donnees);
      changer("fini");
    } catch { changer("erreur"); }
    finally { verrou.current = false; }
  }}>
    <h1 className="text-xl font-semibold">Votre facture · version {etat.revision + 1}</h1>
    {etat.motif && <p className="break-words">Motif du refus précédent — {etat.motif}</p>}
    <input className="peer sr-only" type="file" id={id} name="facture" required accept="application/pdf"
      disabled={phase === "envoi"} onChange={e => {
        fichier.current = e.currentTarget.files?.[0] ?? null;
        afficher(fichier.current?.name ?? "");
        changer("repos");
      }} />
    <label className="min-h-11 cursor-pointer rounded-md border p-3 peer-focus-visible:ring-2" htmlFor={id}>Choisir le PDF</label>
    {nom && <p className="break-all">{nom}</p>}
    {phase === "erreur" && <p role="alert">Dépôt non confirmé. Vérifiez le PDF et réessayez.</p>}
    <BoutonEnvoi className="min-h-11" enCours={phase === "envoi"} disabled={!nom}>Déposer la facture</BoutonEnvoi>
  </form>;
}
