"use client";

import { useState } from "react";
import type { Associe } from "@/lib/fiscal-2072/fiche";
import type { CessionSci, DemembrementSci, VersionDroitsSci } from "@/lib/fiscal-2072/droits";

const CHAMP = "block min-h-11 w-full rounded-lg border border-border bg-background px-3";

export function DroitsSci({ action, annee, entite, simple, initial, erreurLecture }: {
  action: string; annee: number; entite: string;
  simple?: { total_parts: number; associes: Associe[] } | null;
  initial?: VersionDroitsSci | null;
  erreurLecture?: boolean;
}) {
  const [noms, modifierNoms] = useState(() => {
    const participants = initial?.associes ?? simple?.associes.map((a, i) => ({ code: i + 1, nom: a.nom, pleine: a.parts })) ?? [];
    return Array.from({ length: Math.max(2, ...participants.map(a => a.code)) }, (_, i) => participants.find(a => a.code === i + 1)?.nom ?? "");
  });
  const [paires, ajouterPaire] = useState<(DemembrementSci | null)[]>(initial?.demembrements ?? []);
  const [cessions, ajouterCession] = useState<(CessionSci | null)[]>(initial?.cessions ?? []);
  function choix(nom: string, titre: string, valeur?: number) {
    return <label className="space-y-1 text-sm">{titre}<select className={CHAMP} name={nom} defaultValue={valeur ?? ""}>
      <option value="">Choisir la personne</option>
      {noms.map((n, i) => <option key={i} value={i + 1} hidden={!n.trim()}>{i + 1} · {n || "Sans nom"}</option>)}
    </select></label>;
  }
  const quantite = (nom: string, titre: string, valeur?: number, obligatoire = false) => <label className="space-y-1 text-sm">{titre}
    <input className={CHAMP} name={nom} type="text" inputMode="numeric" pattern="[0-9 ]*" maxLength={14}
      defaultValue={valeur} required={obligatoire} />
  </label>;
  return <details className="rounded-lg border border-border p-3" open={initial ? true : undefined}>
    <summary className="min-h-11 cursor-pointer content-center font-semibold">Cessions de parts et démembrement</summary>
    <form data-saisie-libre method="post" action={action} className="space-y-4">
      <input type="hidden" name="mode_droits" value="oui" />
      <input type="hidden" name="annee" value={annee} />
      <input type="hidden" name="entite" value={entite} />
      <input type="hidden" name="version_repartition" value={initial?.version ?? 0} />
      {initial && <p className="text-sm" role="status">Droits enregistrés pour {annee} · version {initial.version}.</p>}
      {erreurLecture && <p className="err" role="alert">La dernière version n’a pas pu être lue. Rechargez la page.</p>}
      <p className="text-sm">Indiquez les personnes présentes dans l’année, y compris les cédants sortis. Saisissez les parts détenues au 31 décembre. Pour reconstituer des opérations intervenues le même jour, saisissez-les dans l’ordre des actes.</p>
      <fieldset className="min-w-0 space-y-3">
        <legend className="font-medium">Personnes et parts en pleine propriété</legend>
        {noms.map((nom, i) => <div className="grid gap-2 sm:grid-cols-[2fr_1fr]" key={i}>
          <label className="space-y-1 text-sm">Personne n° {i + 1}<input className={CHAMP} name="nom_droits" maxLength={120} value={nom}
            autoComplete="off" onChange={event => modifierNoms(n => n.map((s, j) => i === j ? event.target.value : s))} /></label>
          {quantite("pleine", "Parts en pleine propriété", initial?.associes.find(a => a.code === i + 1)?.pleine ?? simple?.associes[i]?.parts)}
        </div>)}
        {noms.length < 40 && <button className="lien-discret min-h-11" type="button" onClick={() => modifierNoms(n => [...n, ""])}>Ajouter une personne</button>}
        {quantite("total_parts", "Nombre total de parts de la société", initial?.total_parts ?? simple?.total_parts, true)}
      </fieldset>
      <fieldset className="min-w-0 space-y-3">
        <legend className="font-medium">Parts démembrées au 31 décembre</legend>
        <p className="text-sm text-muted-foreground">Indiquez une ligne par paire. Les parts comptent une seule fois dans le capital.</p>
        {paires.map((p, i) => <div key={i} className="grid gap-2 sm:grid-cols-3">
          {choix("nu", "Nu-propriétaire", p?.nu)}
          {choix("usufruitier", "Usufruitier", p?.usufruitier)}
          {quantite("parts_demembrees", "Parts démembrées", p?.parts)}
        </div>)}
        {paires.length < 80 && <button className="lien-discret min-h-11" type="button" onClick={() => ajouterPaire(p => [...p, null])}>Ajouter un démembrement</button>}
      </fieldset>
      <fieldset className="min-w-0 space-y-3">
        <legend className="font-medium">Cessions pendant l’année</legend>
        {cessions.map((c, i) => <div key={i} className="grid gap-2 rounded-lg border border-border p-2 sm:grid-cols-3">
          <label className="space-y-1 text-sm">Date de cession<input className={CHAMP} name="jour_cession" type="date"
            min={`${annee}-01-01`} max={`${annee}-12-31`} defaultValue={c?.jour} /></label>
          {choix("cedant", "Cédant", c?.cedant)}
          {choix("acheteur", "Acquéreur", c?.acheteur)}
          <label className="space-y-1 text-sm">Droit cédé<select className={CHAMP} name="droit" defaultValue={c?.droit ?? "pleine"}>
            <option value="pleine">Pleine propriété</option><option value="nue">Nue-propriété</option><option value="usufruit">Usufruit</option>
          </select></label>
          {quantite("parts_cedees", "Parts cédées", c?.parts)}
          <label className="space-y-1 text-sm">Référence de l’acte<input className={CHAMP} name="acte" defaultValue={c?.acte} maxLength={120} /></label>
        </div>)}
        {cessions.length < 100 && <button className="lien-discret min-h-11" type="button" onClick={() => ajouterCession(c => [...c, null])}>Ajouter une cession</button>}
      </fieldset>
      <label className="grid gap-1 text-sm">Références des statuts et des actes<textarea className={`${CHAMP} py-2`} name="justification"
        required minLength={6} maxLength={1800} defaultValue={initial?.justification} /></label>
      <label className="flex items-start gap-2 text-sm"><input required type="checkbox" className="mt-1" name="confirme_droits" value="oui" />
        <span>J’ai vérifié que la SCI relève de la 2072-S. Les droits au revenu foncier courant suivent les parts en pleine propriété et en usufruit au 31 décembre. Les autres résultats ou conventions particulières se traitent séparément.</span></label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-secondaire min-h-11" disabled={erreurLecture}>Télécharger la fiche avec les cessions et droits</button>
        <button type="submit" className="btn-secondaire min-h-11" name="enregistrer_repartition" value="oui" disabled={erreurLecture}>Enregistrer les cessions et droits</button>
      </div>
    </form>
  </details>;
}
