"use client";
// RÉNOVATION — vérifier un DPE auprès de l'ADEME (29/11/2026). Formulaire de consultation : le diagnostic retrouvé n'est pas
// enregistré, la fiche du logement reste la seule saisie. L'écran dit, avant l'envoi, ce qui est transmis et à qui (règle des pages légales).
import Link from "next/link";
import { useActionState } from "react";
import { verifierDpeAdeme, type EtatVerificationDpe } from "@/app/actions/renovation";
import { SOURCE_ADEME } from "@/lib/renovation/ademe";

export type LogementAVerifier = { id: string; nom: string; bienId: string };

const champ = "mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3";
const date = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "non indiquée");

export function VerificationDpe({ orgId, base, logements }: { orgId: string; base: string; logements: LogementAVerifier[] }) {
  const [etat, action, enCours] = useActionState<EtatVerificationDpe, FormData>(verifierDpeAdeme.bind(null, orgId), {});
  const r = etat.resultat, c = r?.comparaison ?? null;
  const logement = c ? logements.find(l => l.id === c.logementId) ?? null : null;
  return <div className="space-y-3">
    {/* Après un envoi, le formulaire est vidé puis reprend ses valeurs par défaut : celles de la saisie rendue par l'action
        (essai navigateur du 29/11 : une faute de frappe obligeait à retaper les treize caractères). */}
    <form data-saisie-libre action={action} className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">Numéro du DPE (13 caractères, en haut du rapport)
        <input name="numero" required autoComplete="off" autoCapitalize="characters" maxLength={20} placeholder="2669E0081199X" defaultValue={etat.saisie?.numero ?? ""} className={champ} />
      </label>
      <label className="text-sm">Comparer avec le DPE d’un logement (facultatif)
        {/* `key` : une liste déroulante ne reprend sa valeur par défaut qu'à sa création (essai navigateur : elle revenait à « Aucun »). */}
        <select key={etat.saisie?.logement ?? ""} name="logement" defaultValue={etat.saisie?.logement ?? ""} className={champ}><option value="">Aucun</option>{logements.map(l => <option key={l.id} value={l.id}>{l.nom}</option>)}</select>
      </label>
      <p className="text-xs text-muted-foreground sm:col-span-2">Gerimmo transmet ce seul numéro à l’ADEME, service public, pour retrouver le diagnostic. Le diagnostic retrouvé n’est pas enregistré dans Gerimmo.</p>
      <div className="sm:col-span-2"><button type="submit" disabled={enCours} className="btn-secondaire inline-flex min-h-11 items-center">{enCours ? "Recherche…" : "Vérifier auprès de l’ADEME"}</button></div>
    </form>
    {etat.erreur && <p role="alert" className="err">{etat.erreur}</p>}
    {r && <div role="status" className="space-y-2 border-t border-border pt-3 text-sm">
      {/* Relecture du 29/11 : l'ADEME ne publie plus un DPE remplacé ; il était dit « introuvable ». */}
      {r.ancienNumero && <p><strong>Le DPE n° {r.ancienNumero} a été remplacé.</strong> L’ADEME ne le publie plus : le DPE n° {r.dpe.numero}, plus récent, déclare le remplacer. C’est lui qui est affiché ci-dessous.</p>}
      <h3 className="font-medium">DPE n° {r.dpe.numero} — classe {r.dpe.classe ?? "non indiquée"}</h3>
      <ul className="list-disc space-y-1 pl-5">
        <li>Établi le {date(r.dpe.etabliLe)} ; fin de validité publiée : {date(r.dpe.finValidite)}{r.valable === false ? <strong> (dépassée)</strong> : ""}.</li>
        {r.dpe.adresse && <li>Adresse du diagnostic : {r.dpe.adresse}.</li>}
        {(r.dpe.typeBatiment || r.dpe.anneeConstruction) && <li>{[r.dpe.typeBatiment, r.dpe.anneeConstruction ? `construit en ${r.dpe.anneeConstruction}` : null].filter(Boolean).join(", ")}{r.dpe.nature === "neuf" ? " (logement neuf)" : ""}.</li>}
        {r.dpe.classeGes && <li>Émissions de gaz à effet de serre : classe {r.dpe.classeGes}.</li>}
        {r.remplacePar && <li><strong>Ce DPE a été remplacé</strong> par le DPE n° {r.remplacePar} : vérifiez plutôt ce numéro.</li>}
        {r.remplacePar === undefined && <li>Le remplacement éventuel de ce DPE par un plus récent n’a pas pu être vérifié.</li>}
      </ul>
      {c && logement && <div className="rounded-lg border border-border p-3">
        <p className="font-medium">Comparaison avec {logement.nom}</p>
        {!c.enregistre ? <p>Aucun DPE n’est enregistré pour ce logement dans Gerimmo.</p>
          : !c.enregistre.classe ? <p>Le DPE enregistré dans Gerimmo pour ce logement n’indique pas de classe{r.dpe.classe ? ` ; l’ADEME publie la classe ${r.dpe.classe}` : ""}. Vérifiez que c’est bien le DPE de ce logement, puis complétez sa fiche.</p>
          : c.memeClasse === false ? <p><strong>Les classes diffèrent</strong> : Gerimmo a enregistré la classe {c.enregistre.classe}, l’ADEME publie la classe {r.dpe.classe}. Vérifiez que c’est bien le DPE de ce logement, puis corrigez sa fiche.</p>
          : c.memeClasse ? <p>La classe enregistrée dans Gerimmo ({c.enregistre.classe}) est celle que publie l’ADEME.{c.memeDate === false ? ` La date d’établissement diffère : ${date(c.enregistre.etabliLe.slice(0, 10))} dans Gerimmo.` : ""}</p>
          : <p>La classe n’a pas pu être comparée.</p>}
        <p className="mt-1"><Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/parc/${logement.bienId}/lots/${logement.id}`}>Ouvrir le logement et son DPE →</Link></p>
      </div>}
      {r.dpe.classe && <p><Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/renovation?${c && logement ? `logement=${logement.id}&` : ""}avant=${r.dpe.classe}#simulateur`}>Simuler des travaux à partir de la classe {r.dpe.classe} →</Link></p>}
      <p className="text-xs text-muted-foreground">Source : <a className="underline" href={SOURCE_ADEME.url} target="_blank" rel="noreferrer">{SOURCE_ADEME.nom}</a>, {SOURCE_ADEME.licence}{r.donneesAu ? `, données mises à jour le ${date(r.donneesAu)}` : ""}. Vérifiez que l’adresse est bien celle de votre logement.</p>
    </div>}
  </div>;
}
