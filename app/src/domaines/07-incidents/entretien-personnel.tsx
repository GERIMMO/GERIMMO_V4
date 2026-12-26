"use client";

import { useId, useState } from "react";
import { ChampFichier } from "@/components/champ-fichier";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import type { GesteEntretien, VueEntretien } from "./entretien";

const champ = "block min-h-11 w-full min-w-0 max-w-full rounded-md border p-2";

export function EntretienPersonnel({ vue, enregistrerAction, preuveAction }: {
  vue: VueEntretien;
  enregistrerAction: (action: GesteEntretien) => Promise<void>;
  preuveAction: () => Promise<string>;
}) {
  const piece = useId();
  const [enCours, patienter] = useState(false);
  const [erreur, alerter] = useState("");
  const [preuve, afficher] = useState("");

  async function transmettre(action: GesteEntretien, saisie?: FormData) {
    if (enCours) return;
    patienter(true);
    alerter("");
    try {
      await enregistrerAction(action);
      if (saisie) confirmerSoumission(saisie);
    } catch {
      alerter("Enregistrement non confirmé. Vérifiez votre saisie ou rechargez le dossier pour reprendre.");
    } finally { patienter(false); }
  }

  return <section aria-label="Entretien à la charge du locataire"
    className="mx-auto grid min-w-0 max-w-lg gap-3 p-4 wrap-anywhere">
    <h3 className="text-lg font-semibold">Entretien à la charge du locataire</h3>
    {vue.etape === "transmis" ? <p>Un nouveau dossier est ouvert côté propriétaire. Aucune commande ne lui est transférée.</p>
      : vue.etape === "resolu" ? <>
        <p>Le locataire a clos le dossier et partagé une {vue.preuve} comme preuve de résolution.</p>
        <button type="button" className="min-h-11 underline" disabled={enCours} onClick={async () => {
          alerter("");
          patienter(true);
          try { afficher(preuve ? "" : await preuveAction()); }
          catch { alerter("Preuve indisponible. Réessayez."); }
          finally { patienter(false); }
        }}>{preuve ? "Masquer la preuve" : "Consulter la preuve"}</button>
        {preuve && (vue.preuve === "photo"
          ? <picture><img src={preuve} className="h-auto max-w-full" width={400} alt="Résultat de l’entretien" /></picture>
          : <a className="min-h-11 py-3 underline" href={preuve} download="preuve-entretien.pdf">Télécharger la facture</a>)}
      </> : <>
        <p>Essai fictif. Vous choisissez et contactez votre artisan vous-même.
          Vous seul passez commande. Aucun message ni paiement ne part d’ici.</p>
        {"artisan" in vue && <p>Mon artisan · {vue.artisan}</p>}
        {vue.etape === "travaux" && <>
          <p>Rendez-vous convenu le {vue.rendezVous.slice(0,10).split("-").reverse().join("/")} à {vue.rendezVous.slice(11)}</p>
          {vue.diagnostic && <p>Vous avez signalé une cause différente. Le propriétaire peut revoir la prise en charge.</p>}
          {vue.signaler && <button className="min-h-11 underline" disabled={enCours} type="button"
            onClick={() => transmettre({ geste: "diagnostic" })}>Mon artisan a constaté une cause différente</button>}
        </>}
        <form key={vue.etape} method="post" className="grid min-w-0 gap-3" data-saisie-confirmee onSubmit={async e => {
          e.preventDefault();
          if (enCours) return;
          const donnees = new FormData(e.currentTarget);
          preparerSoumission(e.currentTarget,donnees);
          if (vue.etape === "choix" && donnees.has("accord")) {
            await transmettre({ geste: "choisir", artisan: String(donnees.get("artisan")), enMonNom: true },donnees);
          } else if (vue.etape === "date") {
            await transmettre({ geste: "dater", rendezVous: String(donnees.get("date")) },donnees);
          } else if (vue.etape === "travaux" && donnees.has("partager")) {
            await transmettre({ geste: "clore", partager: true, fichier: donnees.get("preuve") as File },donnees);
          }
        }}>
          {vue.etape === "choix" ? <>
            <label>Nom de mon artisan<input className={champ} name="artisan" required maxLength={100} pattern={".*\\S.*"} disabled={enCours} /></label>
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" className="size-5 shrink-0" name="accord" required disabled={enCours} />
              Je commande en mon nom, sans engager mon propriétaire.
            </label>
          </> : vue.etape === "date" ? <label>Date et heure convenues avec mon artisan
            <input className={champ} type="datetime-local" name="date" required disabled={enCours} />
          </label> : <>
            <label htmlFor={piece}>Preuve des travaux réalisés · photo JPEG ou PNG ou facture PDF, 4 Mo maximum</label>
            <ChampFichier id={piece} name="preuve" accept="image/jpeg,image/png,application/pdf"
              aria-label="Preuve des travaux réalisés" required disabled={enCours} />
            <p>Le propriétaire verra toute la pièce choisie. Préférez une photo pour garder le prix et les coordonnées privés.</p>
            <label className="flex min-h-11 items-center gap-3">
              <input name="partager" className="size-5 shrink-0" type="checkbox" required disabled={enCours} />
              Je confirme que le problème est résolu et je partage cette preuve avec mon propriétaire.
            </label>
          </>}
          <BoutonEnvoi enCours={enCours} className="min-h-11 whitespace-normal">
            {vue.etape === "choix" ? "Confirmer mon artisan" : vue.etape === "date" ? "Enregistrer le rendez-vous" : "Partager et clore le dossier"}
          </BoutonEnvoi>
        </form>
      </>}
    {erreur && <p role="alert">{erreur}</p>}
  </section>;
}
