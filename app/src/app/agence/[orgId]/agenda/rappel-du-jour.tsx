"use client";

import { useEffect, useId, useRef } from "react";
import { Plus } from "lucide-react";
import { creerAlerte, type EtatAlerte } from "@/app/actions/alertes";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import styles from "./agenda-proprietaire.module.css";

/**
 * « Ajouter un rappel ce jour » (maquette du 30/12/2026) : le même rappel que dans « À faire », daté du jour choisi. Un
 * rendez-vous d'intervention, lui, se convient avec l'artisan et le locataire dans le dossier d'incident.
 */
export function RappelDuJour({ orgId, compteId, jour }: { orgId: string; compteId: string; jour: string }) {
  const [etat, action] = useActionState<EtatAlerte, FormData>(creerAlerte.bind(null, orgId), {});
  const formulaire = useRef<HTMLFormElement>(null);
  const id = useId();
  useEffect(() => { if (etat.succes) formulaire.current?.reset(); }, [etat]);
  return <form data-saisie-confirmee ref={formulaire} action={action} className={styles.rappelDuJour}>
    <label htmlFor={id}>Ajouter un rappel ce jour</label>
    <div>
      <Input id={id} name="titre" required maxLength={200} defaultValue={etat.valeurs?.titre} placeholder="Ex. : 14 h, visite de l’appartement 5" />
      <BoutonEnvoi enCoursTexte="Ajout…"><Plus size={16} aria-hidden="true" />Ajouter</BoutonEnvoi>
    </div>
    <input type="hidden" name="echeance" value={jour} /><input type="hidden" name="criticite" value="normale" /><input type="hidden" name="assignee" value={compteId} />
    {etat.erreur && <p role="alert" className="err">{etat.erreur}</p>}
    {etat.succes && <p role="status">Rappel ajouté. Il figure aussi dans « À faire ».</p>}
  </form>;
}
