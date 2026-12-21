"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ETATS_ELEMENT } from "@/lib/etats-elements-edl";
import type { DemandeEntree, VueEntree } from "@/socle/entree-logement";

type Props = {
  initiale: VueEntree;
  signerAction: (empreinte: string) => Promise<VueEntree>;
  telechargerAction: () => Promise<string>;
  completerAction: (demande: DemandeEntree) => Promise<VueEntree>;
};

function date(iso: string) {
  return new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
}

export function ConstatEntree({ initiale, signerAction, telechargerAction, completerAction }: Props) {
  const [vue, afficher] = useState(initiale);
  const [accord, accepter] = useState(false);
  const [attente, patienter] = useState(false);
  const [erreur, signaler] = useState("");
  const [element, choisir] = useState("");
  const [observation, renseigner] = useState("");
  const [reprise, conserver] = useState<DemandeEntree | null>(null);
  const elements = [
    { id: "ensemble", titre: "Autre observation sur le logement" },
    ...vue.grille.pieces.flatMap(p => p.elements.map(e => ({ id: e.id, titre: p.nom + " · " + e.element }))),
    ...vue.grille.compteurs.map(c => ({ id: c.id, titre: "Compteur · " + c.designation })),
    ...vue.grille.cles.map(c => ({ id: c.id, titre: "Clés · " + c.designation })),
  ];

  async function agir(action: () => Promise<void>) {
    if (attente) return;
    patienter(true);
    signaler("");
    try { await action(); }
    catch { signaler("Action non confirmée. Vérifiez vos droits et les délais, puis réessayez."); }
    finally { patienter(false); }
  }

  async function telecharger() {
    const contenu = await telechargerAction();
    const lien = document.createElement("a");
    lien.href = URL.createObjectURL(new Blob([contenu], { type: "text/html;charset=utf-8" }));
    lien.download = "etat-des-lieux-entree.html";
    lien.click();
    setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
  }

  async function demander() {
    const d = reprise ?? { id: crypto.randomUUID(), element, observation };
    conserver(d);
    afficher(await completerAction(d));
    conserver(null);
    renseigner("");
    choisir("");
  }

  return <section className="mx-auto max-w-2xl space-y-4 p-4 [overflow-wrap:anywhere]">
    <h1 className="text-xl font-semibold">État des lieux d’entrée</h1>
    <p>{vue.adresse} · Établi sur place le {date(vue.etablieLe)} à la remise des clés</p>
    <p>Domicile du bailleur · {vue.domicile}</p>
    {vue.parties.map((p, i) => <p key={i}>{p.nom} ({p.role}) · {p.signeLe ? "Signature du " + date(p.signeLe) : "À signer"}</p>)}
    {vue.grille.pieces.map(p => <section key={p.id} className="space-y-2 rounded-xl border p-3">
      <h2 className="font-semibold">{p.nom}</h2>
      {p.elements.map(e => <div key={e.id}>
        <p>{e.element} · {ETATS_ELEMENT[e.etat]}</p>
        <p className="whitespace-pre-wrap">{e.observation}</p>
        {e.photo && <picture><img src={e.photo} alt={"Photo privée · " + e.element} width={280} className="max-w-full" /></picture>}
      </div>)}
    </section>)}
    {vue.grille.compteurs.map(c => <p key={c.id}>{c.designation} · {c.index}</p>)}
    {vue.grille.cles.map(c => <p key={c.id}>{c.designation} · {c.quantite} clé(s)</p>)}
    {vue.remisLe ? <>
      <p role="status">Exemplaire remis le {date(vue.remisLe)}</p>
      <Button className="min-h-11" disabled={attente} onClick={() => agir(telecharger)}>Télécharger mon exemplaire</Button>
      <h2 className="font-semibold">Demandes de complément</h2>
      {!vue.demandes.length && <p>Aucune demande pour le moment.</p>}
      {vue.demandes.map((d, i) => <p key={i}>{date(d.date)} · {elements.find(e => e.id === d.element)?.titre} · {d.observation}</p>)}
      {vue.role === "locataire" && <div className="space-y-3">
        <label className="block">Élément concerné
          <select className="min-h-11 w-full rounded-lg border px-2" value={element} disabled={attente}
            onChange={e => { choisir(e.target.value); conserver(null); }}>
            <option value="">Choisir</option>
            {elements.map(e => <option key={e.id} value={e.id}>{e.titre}</option>)}
          </select>
        </label>
        <label className="block">Nouvelle observation
          <textarea className="block w-full rounded-lg border p-2" maxLength={2000}
            value={observation} disabled={attente} onChange={e => { renseigner(e.target.value); conserver(null); }} />
        </label>
        <Button className="min-h-11" disabled={attente || !element || !observation.trim()}
          onClick={() => agir(demander)}>Demander un complément</Button>
      </div>}
    </> : vue.signe ? <p role="status">En attente des autres signatures.</p> : <>
      <label className="block"><input type="checkbox" checked={accord} disabled={attente}
        onChange={e => accepter(e.target.checked)} /> Je confirme ce constat établi ensemble sur place.</label>
      <Button className="min-h-11" disabled={!accord || attente}
        onClick={() => agir(async () => afficher(await signerAction(vue.empreinte)))}>Signer</Button>
    </>}
    {erreur && <p role="alert">{erreur}</p>}
  </section>;
}
