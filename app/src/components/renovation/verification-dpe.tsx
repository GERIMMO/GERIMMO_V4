"use client";
// RÉNOVATION — vérifier un DPE auprès de l'ADEME (29/11/2026). Formulaire de consultation : le diagnostic retrouvé n'est pas
// enregistré, la fiche du logement reste la seule saisie. L'écran dit, avant l'envoi, ce qui est transmis et à qui (règle des pages légales).
import Link from "next/link";
import { useActionState } from "react";
import { enregistrerNumeroDpe, verifierDpeAdeme, type EtatNumeroDpe, type EtatVerificationDpe } from "@/app/actions/renovation";
import { SOURCE_ADEME } from "@/lib/renovation/ademe";
import { MARQUE } from "@/lib/marque";

export type LogementAVerifier = { id: string; nom: string; bienId: string };

const champ = "mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3";
const date = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "non indiquée");

/**
 * `initial` : numéro et logement préremplis par le lien « Vérifier ce DPE auprès de l'ADEME » de la carte d'un logement
 * (numéro enregistré avec son diagnostic). Rien n'est envoyé tant que le propriétaire n'appuie pas sur le bouton.
 */
export function VerificationDpe({ orgId, base, logements, initial }: { orgId: string; base: string; logements: LogementAVerifier[]; initial?: { numero: string; logement: string } }) {
  const [etat, action, enCours] = useActionState<EtatVerificationDpe, FormData>(verifierDpeAdeme.bind(null, orgId), {});
  const saisie = etat.saisie ?? initial ?? { numero: "", logement: "" };
  const r = etat.resultat, c = r?.comparaison ?? null;
  const logement = c ? logements.find(l => l.id === c.logementId) ?? null : null;
  return <div className="space-y-3">
    {/* Après un envoi, le formulaire est vidé puis reprend ses valeurs par défaut : celles de la saisie rendue par l'action
        (essai navigateur du 29/11 : une faute de frappe obligeait à retaper les treize caractères). */}
    <form data-saisie-libre action={action} className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">Numéro du DPE (13 caractères, en haut du rapport)
        <input name="numero" required autoComplete="off" autoCapitalize="characters" maxLength={20} placeholder="2669E0081199X" defaultValue={saisie.numero} className={champ} />
      </label>
      <label className="text-sm">Comparer avec le DPE d’un logement (facultatif)
        {/* `key` : une liste déroulante ne reprend sa valeur par défaut qu'à sa création (essai navigateur : elle revenait à « Aucun »). */}
        <select key={saisie.logement} name="logement" defaultValue={saisie.logement} className={champ}><option value="">Aucun</option>{logements.map(l => <option key={l.id} value={l.id}>{l.nom}</option>)}</select>
      </label>
      <p className="text-xs text-muted-foreground sm:col-span-2">{MARQUE.nom} transmet ce seul numéro à l’ADEME, service public, pour retrouver le diagnostic. Le diagnostic retrouvé n’est pas enregistré dans {MARQUE.nom} ; seul son numéro peut être gardé, à votre demande.</p>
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
        {!c.enregistre ? <p>Aucun DPE n’est enregistré pour ce logement dans {MARQUE.nom}.</p>
          : !c.enregistre.classe ? <p>Le DPE enregistré dans {MARQUE.nom} pour ce logement n’indique pas de classe{r.dpe.classe ? ` ; l’ADEME publie la classe ${r.dpe.classe}` : ""}. Vérifiez que c’est bien le DPE de ce logement, puis complétez sa fiche.</p>
          : c.memeClasse === false ? <p><strong>Les classes diffèrent</strong> : {MARQUE.nom} a enregistré la classe {c.enregistre.classe}, l’ADEME publie la classe {r.dpe.classe}. Vérifiez que c’est bien le DPE de ce logement, puis corrigez sa fiche.</p>
          : c.memeClasse ? <p>La classe enregistrée dans {MARQUE.nom} ({c.enregistre.classe}) est celle que publie l’ADEME.{c.memeDate === false ? ` La date d’établissement diffère : ${date(c.enregistre.etabliLe.slice(0, 10))} dans ${MARQUE.nom}.` : ""}</p>
          : <p>La classe n’a pas pu être comparée.</p>}
        <NumeroEnregistre key={`${c.enregistre?.id ?? "aucun"}-${r.dpe.numero}-${c.enregistre?.numero ?? ""}`} orgId={orgId} r={r} />
        <p className="mt-1"><Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/parc/${logement.bienId}/lots/${logement.id}`}>Ouvrir le logement et son DPE →</Link></p>
      </div>}
      {r.dpe.classe && <p><Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/renovation?${c && logement ? `logement=${logement.id}&` : ""}${initial?.logement ? `lotDpe=${initial.logement}&` : ""}avant=${r.dpe.classe}#simulateur`}>Simuler des travaux à partir de la classe {r.dpe.classe} →</Link></p>}
      <p className="text-xs text-muted-foreground">Source : <a className="underline" href={SOURCE_ADEME.url} target="_blank" rel="noreferrer">{SOURCE_ADEME.nom}</a>, {SOURCE_ADEME.licence}{r.donneesAu ? `, données mises à jour le ${date(r.donneesAu)}` : ""}. Vérifiez que l’adresse est bien celle de votre logement.</p>
    </div>}
  </div>;
}

/**
 * Le numéro gardé avec le DPE du logement comparé (décision du dirigeant du 29/11/2026 ; relecture indépendante du même jour).
 *  · Gerimmo ne propose de garder le numéro que si la vérification concorde : même classe et même date d'établissement. Ce
 *    n'est pas une preuve d'identité (deux logements diagnostiqués le même jour) : l'écran demande de vérifier l'adresse.
 *  · Un autre numéro déjà gardé se remplace (vérification concordante) ou se retire : jamais une impasse.
 *  · DPE remplacé : le résultat affiché est le NOUVEAU DPE ; son numéro se garde s'il concorde avec le DPE enregistré.
 */
export function NumeroEnregistre({ orgId, r }: { orgId: string; r: NonNullable<EtatVerificationDpe["resultat"]> }) {
  const [etat, action, enCours] = useActionState<EtatNumeroDpe, FormData>(enregistrerNumeroDpe.bind(null, orgId), {});
  const c = r.comparaison, e = c?.enregistre;
  if (!c || !e) return null;
  if (etat.succes) return <p role="status" className="mt-1">{etat.succes}</p>;
  if (e.numero === r.dpe.numero) return <p className="mt-1">Ce numéro est enregistré avec le DPE de ce logement.</p>;
  const concorde = c.memeClasse === true && c.memeDate === true;
  const ancienDpe = r.ancienNumero && !concorde ? " S’il s’agit de l’ancien DPE, enregistrez le nouveau sur la fiche du logement." : "";
  const cibles = <><input type="hidden" name="diagnostic" value={e.id} /><input type="hidden" name="logement" value={c.logementId} /><input type="hidden" name="numero" value={r.dpe.numero} /></>;
  const bouton = "btn-secondaire inline-flex min-h-11 items-center";
  if (e.numero) return <form data-saisie-libre action={action} className="mt-1 space-y-2">
    {cibles}<input type="hidden" name="ancien" value={e.numero} />
    <p>Le DPE enregistré dans {MARQUE.nom} porte un autre numéro ({e.numero}){r.ancienNumero === e.numero ? ", celui du DPE remplacé" : ""}.{concorde ? " La classe et la date sont pourtant les mêmes : vérifiez l’adresse ci-dessus avant de le remplacer." : ancienDpe || " Vérifiez lequel est celui de ce logement."}</p>
    <div className="flex flex-wrap gap-2">
      {concorde && <button type="submit" name="geste" value="remplacer" disabled={enCours} className={bouton}>Remplacer par le numéro {r.dpe.numero}</button>}
      <button type="submit" name="geste" value="retirer" disabled={enCours} className={bouton}>Retirer le numéro enregistré</button>
    </div>
    {etat.erreur && <p role="alert" className="err">{etat.erreur}</p>}
  </form>;
  if (!concorde) return ancienDpe ? <p className="mt-1">Le DPE enregistré dans {MARQUE.nom} n’a pas la classe et la date du nouveau DPE.{ancienDpe}</p> : null;
  return <form data-saisie-libre action={action} className="mt-1 space-y-1">
    {cibles}
    <p>Même classe et même date que le DPE enregistré pour ce logement. Vérifiez l’adresse ci-dessus avant de garder ce numéro.</p>
    <button type="submit" name="geste" value="garder" disabled={enCours} className={bouton}>{enCours ? "Enregistrement…" : "Garder ce numéro avec le DPE du logement"}</button>
    {etat.erreur && <p role="alert" className="err">{etat.erreur}</p>}
  </form>;
}
