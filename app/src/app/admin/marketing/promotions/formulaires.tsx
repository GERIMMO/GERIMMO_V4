"use client";

import { useState } from "react";
import { Copy, Download, RefreshCw } from "lucide-react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { AlerteFormulaire } from "@/components/alerte-formulaire";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { GABARITS, NOMS_GABARITS, joursPromotions, texteAvecLien } from "@/lib/promotions/contenu";
import type { Promotion, ReglagesPromotions } from "@/lib/promotions/service";
import { gererPromotion, preparerCalendrierPromotions, reglerPromotions } from "@/app/actions/marketing-promotions";
import styles from "./promotions.module.css";

type Retour = { erreur?: string; succes?: string };
const vide: Retour = {};

function RetourAction({ etat }: { etat: Retour }) {
  return etat.erreur ? <AlerteFormulaire>{etat.erreur}</AlerteFormulaire> : etat.succes ? <p role="status" className={styles.succes}>{etat.succes}</p> : null;
}

export function PreparerCalendrier() {
  const [etat, action, occupe] = useActionState(preparerCalendrierPromotions, vide);
  return <form action={action} data-saisie-confirmee>
    <BoutonEnvoi variant="outline" enCours={occupe} enCoursTexte="Préparation…"><RefreshCw size={16} aria-hidden /> Préparer quatre semaines</BoutonEnvoi>
    <RetourAction etat={etat} />
  </form>;
}

export function Reglages({ r, reserve, production }: { r: ReglagesPromotions; reserve: number[]; production: boolean }) {
  const [etat, action, occupe] = useActionState(reglerPromotions, vide);
  return <form data-saisie-confirmee action={action} className={styles.formulaire}>
    <input type="hidden" name="version" value={r.version} />
    <div className={styles.creneaux}>
      {[1, 2].map(n => <fieldset key={n}>
        <legend>Créneau {n}</legend>
        <label>Jour <select name={`jour_${n}`} defaultValue={n === 1 ? r.jour_1 : r.jour_2}>
          {joursPromotions.map((jour, i) => <option key={jour} value={i + 1} disabled={reserve.includes(i + 1)}>{jour}{reserve.includes(i + 1) ? " · Journal" : ""}</option>)}
        </select></label>
        <label>Heure de Paris <input type="time" min="06:00" max="22:55" step="300" name={`heure_${n}`} defaultValue={(n === 1 ? r.heure_1 : r.heure_2).slice(0, 5)} required /></label>
      </fieldset>)}
    </div>
    <label className={styles.case}><input type="checkbox" name="actif" defaultChecked={r.actif} />Activer la préparation et la diffusion des promotions</label>
    <label className={styles.case}><input type="checkbox" name="validation" defaultChecked={r.validation} />Demander une validation avant envoi</label>
    {production ? <>
      <label className={styles.case}><input type="checkbox" name="direct" defaultChecked={r.direct} />Autoriser les envois réels sur la Page Facebook</label>
      {!r.direct && <label className={styles.case}><input type="checkbox" name="confirmer" />Je confirme l’activation des envois réels</label>}
    </> : <p className={styles.muet}>Le mode simulation est actif sur cette version.</p>}
    <BoutonEnvoi enCours={occupe} enCoursTexte="Enregistrement…">Enregistrer les réglages</BoutonEnvoi>
    <RetourAction etat={etat} />
  </form>;
}

function ChampsAction({ p, operation }: { p: Promotion; operation: string }) {
  return <><input type="hidden" name="id" value={p.id}/><input type="hidden" name="revision" value={p.revision}/><input type="hidden" name="operation" value={operation}/></>;
}

export function ActionPromotion({ p, operation, label, confirme = false }: { p: Promotion; operation: string; label: string; confirme?: boolean }) {
  const [etat, action, occupe] = useActionState(gererPromotion, vide);
  return <form action={action} data-saisie-confirmee className={styles.action}>
    <ChampsAction p={p} operation={operation}/>
    {confirme && <label className={styles.case}><input type="checkbox" name="confirmation" required />Je confirme la publication réelle immédiate.</label>}
    <BoutonEnvoi variant={confirme ? "default" : "outline"} enCours={occupe}>{label}</BoutonEnvoi>
    <RetourAction etat={etat} />
  </form>;
}

export function TexteEtVisuel({ p, gratuit }: { p: Promotion; gratuit: boolean }) {
  const [etat, texte, occupe] = useActionState(gererPromotion, vide);
  const [etatVisuel, visuel, occupeVisuel] = useActionState(gererPromotion, vide);
  return <div className={styles.formulaire}>
    <form action={texte} data-saisie-confirmee className={styles.formulaire}>
      <ChampsAction p={p} operation="texte"/>
      <label>Texte pour la Page <textarea key={`${p.revision}-page`} name="texte" defaultValue={p.texte} rows={7} maxLength={1300} required /></label>
      <label>Variante pour les groupes <textarea key={`${p.revision}-groupe`} name="texte_groupe" defaultValue={p.texte_groupe} rows={7} maxLength={1300} required /></label>
      <p className={styles.muet}>50 à 100 mots. Le lien officiel est ajouté à l’envoi. Une modification attend une nouvelle validation.</p>
      <BoutonEnvoi enCours={occupe} enCoursTexte="Enregistrement…">Enregistrer les textes</BoutonEnvoi>
      <RetourAction etat={etat} />
    </form>
    <form action={visuel} data-saisie-confirmee className={styles.formulaire}>
      <ChampsAction p={p} operation="visuel" />
      <label>Modèle graphique <select name="gabarit" defaultValue={p.gabarit}>{GABARITS.filter(g => g !== "gratuit" || gratuit).map(g => <option key={g} value={g}>{NOMS_GABARITS[g]}</option>)}</select></label>
      <BoutonEnvoi variant="outline" enCours={occupeVisuel} enCoursTexte="Régénération…">Régénérer le visuel</BoutonEnvoi>
      <RetourAction etat={etatVisuel} />
    </form>
    <ActionPromotion p={p} operation="regenerer" label="Régénérer le texte avec un autre sujet" />
  </div>;
}

export function PartageGroupe({ p }: { p: Promotion }) {
  const [message, afficher] = useState("");
  const texte = texteAvecLien(p.texte_groupe, p.id, "groupe");
  return <div className={styles.formulaire}>
    <label>Texte prêt à partager <textarea readOnly value={texte} rows={7} /></label>
    <div className={styles.boutons}>
      <button type="button" className="btn-secondaire" onClick={async () => {
        try { await navigator.clipboard.writeText(texte); afficher("Texte copié."); }
        catch { afficher("Sélectionnez le texte ci-dessus pour le copier."); }
      }}><Copy size={16} aria-hidden /> Copier le texte</button>
      <a className="btn-secondaire" href={`/admin/marketing/promotions/visuel/${p.id}?telecharger=1&v=${p.revision}`}><Download size={16} aria-hidden /> Télécharger le JPEG</a>
    </div>
    {message && <p role="status">{message}</p>}
    <p className={styles.muet}>Collez ce texte avec le visuel dans un groupe qui accepte ce type de partage.</p>
    {p.groupe_partage_le ? <p className={styles.succes}>Partage manuel noté.</p> : <ActionPromotion p={p} operation="partage" label="Marquer comme partagé à la main" />}
  </div>;
}
