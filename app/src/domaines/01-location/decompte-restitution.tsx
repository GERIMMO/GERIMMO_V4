"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { VueRestitution } from "@/socle/restitution-depot";

type Props = {
  initiale: VueRestitution;
  constaterAction: () => Promise<VueRestitution>;
  telechargerAction: (id?: string) => Promise<string>;
};

const euros = (n: number) => (n / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const date = (le: string) => new Date(le).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });

export function DecompteRestitution({ initiale, constaterAction, telechargerAction }: Props) {
  const [vue, afficher] = useState(initiale);
  const [attente, patienter] = useState(false);
  const [erreur, signaler] = useState("");
  if (!vue) return <p>Aucun décompte disponible pour le moment.</p>;
  const { decompte, premier, second, majorationCentimes, provisionCentimes } = vue.calcul;

  async function agir(action: () => Promise<void>) {
    if (attente) return;
    patienter(true);
    signaler("");
    try { await action(); }
    catch { signaler("Action non confirmée. Vérifiez vos droits et la preuve, puis réessayez."); }
    finally { patienter(false); }
  }
  async function telecharger(id?: string) {
    const texte = await telechargerAction(id);
    const lien = document.createElement("a");
    lien.href = URL.createObjectURL(new Blob([texte], { type: "text/plain;charset=utf-8" }));
    lien.download = id ? "justificatif.txt" : "decompte-restitution.txt";
    lien.click();
    setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
  }

  return <section className="mx-auto max-w-2xl space-y-4 p-4 [overflow-wrap:anywhere]">
    <h1 className="text-xl font-semibold">Restitution du dépôt de garantie</h1>
    <p>Décompte du {date(vue.emisLe)} · Dépôt reçu {euros(decompte.depotRecuCentimes)}</p>
    {decompte.remiseLe && <p>Clés rendues le {date(decompte.remiseLe)}</p>}
    {decompte.lignes.filter(l => l.etat === "validee").map(l => <section key={l.ligneId} className="rounded-xl border p-3">
      <h2 className="font-semibold">{l.libelle}</h2>
      <p>Coût {euros(l.coutCentimes)}{l.decoteCentimes !== null && " · Vétusté " + euros(l.decoteCentimes)}</p>
      <p>Retenue validée {euros(l.retenuCentimes)}</p>
    </section>)}
    {provisionCentimes > 0 && <p>Provision sur charges {euros(provisionCentimes)}</p>}
    {decompte.solde && decompte.solde.excedentCentimes > 0 && <p>Excédent à examiner {euros(decompte.solde.excedentCentimes)}</p>}
    {[premier, second].map((t, i) => t && <section key={i}>
      <h2 className="font-semibold">{i ? "Régularisation des charges" : "Solde initial"}</h2>
      <p>{t.duCentimes === null ? "En attente des comptes" : euros(t.duCentimes)}</p>
      <p>{t.echeance ? "Échéance du " + date(t.echeance) : "Échéance à vérifier"}</p>
      {t.regleLe && <p>Règlement constaté le {date(t.regleLe)}</p>}
    </section>)}
    {majorationCentimes === null ? <p>Majoration à vérifier.</p> : <p>Majoration {euros(majorationCentimes)}</p>}
    <p role="status">{vue.paye ? "Restitution réglée." : vue.termine ? "Solde nul, aucun versement."
      : "En attente de règlement ou de régularisation."}</p>
    {vue.role === "bailleur" && !vue.termine && <div>
      <p>Enregistrez uniquement un règlement déjà effectué. Aucun virement ne sera lancé.</p>
      <Button className="min-h-11" disabled={attente} onClick={() => agir(async () =>
        afficher(await constaterAction()))}>Enregistrer le règlement</Button>
    </div>}
    <div className="flex flex-col items-start gap-2">
      <Button className="min-h-11" disabled={attente} onClick={() => agir(() => telecharger())}>Télécharger le décompte</Button>
      {vue.documents.map((id, i) => <Button key={id} className="min-h-11" disabled={attente}
        onClick={() => agir(() => telecharger(id))}>Télécharger le justificatif {i + 1}</Button>)}
    </div>
    {erreur && <p role="alert">{erreur}</p>}
  </section>;
}
