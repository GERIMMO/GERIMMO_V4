"use client";

import { eur, formaterDate } from "@/lib/ged";
import { InputDateJour } from "@/components/input-date-jour";

import { useId, useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { encaisserDepot, supprimerEncaissementDepot, type EtatDepot } from "@/app/actions/depot";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Button } from "@/components/ui/button";
import { BoutonGenererDocument } from "@/components/bouton-generer-document";
import { CleEnvoi } from "@/components/cle-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MODES_PAIEMENT } from "./formulaire-loyers";
import { useBaseEspace } from "@/components/racine-espace-contexte";

export type EncaissementDepot = {
  id: string;
  montant: number;
  date_encaissement: string;
  moyen: string | null;
  versant_libelle: string | null;
  versant_person_id: string | null;
};

export function FormulaireDepot({
  orgId,
  bailId,
  depotDu,
  encaissements,
  personnes,
  locataireNom,
  // Le dépôt s'encaisse à l'entrée et se restitue à la sortie (RM-2.1.3) :
  // fermé sur un bail terminé ou après l'arrêté du décompte (RM-2.7.3).
  encaissementOuvert = true,
  // Audit des gestes du 30/11 (D1) : après le décompte de restitution finalisé, un encaissement ne se retire plus (la
  // base le refuse, 20261130140000) : le décompte remis au locataire annonce ce dépôt. Le bouton n'est plus proposé.
  retraitOuvert = true,
}: {
  orgId: string;
  bailId: string;
  depotDu: number;
  encaissements: EncaissementDepot[];
  personnes: { id: string; nom: string }[];
  locataireNom: string;
  encaissementOuvert?: boolean;
  retraitOuvert?: boolean;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const encaisse = encaissements.reduce((s, e) => s + Number(e.montant), 0);
  const reste = depotDu - encaisse;
  const nom = (id: string | null, libelle: string | null) =>
    id ? personnes.find((p) => p.id === id)?.nom ?? "Tiers" : libelle || locataireNom;

  if (depotDu <= 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Aucun dépôt de garantie prévu au bail — la garantie Visale peut s&apos;y substituer.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {/* Le même triplet que les loyers, juste au-dessus, dans les mêmes
          tuiles et avec les mêmes mots (24/09) : trois libellés gris de 12 px
          ici, des tuiles colorées là, pour dû / encaissé / reste. */}
      <div className="grille-kpi">
        <div className="kpi">
          <span className="eyebrow">Dû</span>
          <span className="chiffre block">{eur(depotDu)}</span>
          <span className="block text-xs text-muted-foreground">dépôt prévu au bail</span>
        </div>
        <div className="kpi vert">
          <span className="eyebrow">Encaissé</span>
          <span className="chiffre block">{eur(encaisse)}</span>
          <span className="block text-xs text-muted-foreground">
            {encaissements.length} encaissement{encaissements.length > 1 ? "s" : ""}
          </span>
        </div>
        <div className={`kpi ${reste > 0 ? "rouge" : "vert"}`}>
          <span className="eyebrow">Reste dû</span>
          <span className="chiffre block">{eur(Math.max(0, reste))}</span>
          <span className="block text-xs text-muted-foreground">
            {reste > 0 ? "à percevoir" : "dépôt intégralement encaissé"}
          </span>
        </div>
      </div>

      {reste > 0 && encaisse > 0 && (
        <p className="text-sm text-warning-soft-foreground">
          Encaissement partiel : reste {eur(reste)} à percevoir.
        </p>
      )}

      {encaissements.length > 0 && (
        <ul className="divide-y divide-border border border-border">
          {encaissements.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
              <span className="w-24 shrink-0 text-right font-medium">{eur(e.montant)}</span>
              <span className="text-xs text-muted-foreground">
                {formaterDate(e.date_encaissement)}
                {e.moyen ? ` · ${MODES_PAIEMENT[e.moyen] ?? e.moyen}` : ""} · versé par {nom(e.versant_person_id, e.versant_libelle)}
              </span>
              <span className="ml-auto flex flex-wrap items-center justify-end gap-2">
                {/* Documents-0 : le reçu de dépôt (20) */}
                <BoutonGenererDocument
                  orgId={orgId}
                  code="recu_depot"
                  cibleId={e.id}
                  cheminRetour={`${base}/baux/${bailId}`}
                  libelle="Reçu PDF"
                  variant="ghost"
                />
                {retraitOuvert && <BoutonSupprimer orgId={orgId} bailId={bailId} encId={e.id} />}
              </span>
            </li>
          ))}
        </ul>
      )}

      {encaissements.length > 0 && !retraitOuvert && (
        <p className="text-sm text-muted-foreground">
          Le décompte de restitution est finalisé : les encaissements du dépôt ne se retirent plus.
        </p>
      )}

      {reste > 0 &&
        (encaissementOuvert ? (
          <FormEncaisser
            orgId={orgId}
            bailId={bailId}
            reste={reste}
            personnes={personnes}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            La location est soldée : le dépôt ne s&apos;encaisse plus, il se restitue.
            Le reste dû se règle au décompte de restitution.
          </p>
        ))}
    </div>
  );
}

function FormEncaisser({
  orgId,
  bailId,
  reste,
  personnes,
}: {
  orgId: string;
  bailId: string;
  reste: number;
  personnes: { id: string; nom: string }[];
}) {
  const [etat, action] = useActionState<EtatDepot, FormData>(
    encaisserDepot.bind(null, orgId, bailId),
    {}
  );
  const idVersantLibelle = useId();
  return (
    <form data-saisie-confirmee action={action} className="space-y-2 border border-dashed border-border p-3">
      {/* D05 : la clé de CET envoi, rejouée telle quelle tant que le serveur n'a pas confirmé l'enregistrement. */}
      <CleEnvoi etat={etat} />
      <p className="text-sm font-medium">Enregistrer un encaissement</p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor="dep-montant" className="text-sm">Montant (€)</Label>
          {/* En erreur, la saisie est reposée via etat.valeurs (recette 22/08) */}
          <Input
            id="dep-montant"
            name="montant"
            type="text"
            inputMode="decimal"
            defaultValue={etat.valeurs?.montant ?? reste}
            className="h-9 w-28"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="dep-date" className="text-sm">Date</Label>
          <InputDateJour id="dep-date"   className="h-9" name="date" pasDansLeFutur />
        </div>
        <div className="space-y-1">
          {/* Le même sélecteur que l'encaissement du loyer (25/09) : un champ
              libre ici et une liste là-bas, pour le même objet. */}
          <Label htmlFor="dep-moyen" className="text-sm">Payé par</Label>
          <select
            id="dep-moyen"
            name="moyen"
            defaultValue={etat.valeurs?.moyen ?? "virement"}
            className="h-9 w-36 rounded-md border border-input bg-transparent px-2 text-sm"
          >
            {Object.entries(MODES_PAIEMENT).map(([valeur, libelle]) => (
              <option key={valeur} value={valeur}>
                {libelle}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {/* Audit Codex du 02/12/2026 (PA-SUIVI-12) : la liste prend la largeur de son plus long nom (toutes les fiches de
            l'espace). Avec « TEST AUDIT Mandant du premier agent… », elle élargissait le suivi déplié au-delà de l'écran
            (390 px de fenêtre, 426 px de page). Bornée à 18 rem (une borne en pourcentage ne suffit pas : la largeur
            minimale du panneau se calcule d'après celle de son contenu), elle tient dans l'écran le plus étroit : un nom
            trop long est coupé dans le champ fermé et se lit en entier dans la liste ouverte. */}
        <div className="min-w-0 max-w-full space-y-1">
          <Label htmlFor="dep-versant" className="text-sm">Versé par (si tiers)</Label>
          <select
            id="dep-versant"
            name="versant_person"
            defaultValue={etat.valeurs?.versant_person ?? ""}
            className="h-9 max-w-72 rounded-md border border-input bg-transparent px-2 text-sm"
          >
            <option value="">Le locataire</option>
            {personnes.map((p) => (
              <option key={p.id} value={p.id}>{p.nom}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={idVersantLibelle} className="text-sm">Nom du tiers versant</Label>
          <Input id={idVersantLibelle} name="versant_libelle" placeholder="ou tiers hors fiche" defaultValue={etat.valeurs?.versant_libelle} className="h-9 w-44" />
        </div>
        <BoutonEnvoi enCoursTexte="…" size="sm">
          Encaisser
        </BoutonEnvoi>
      </div>
      <p className="text-sm text-muted-foreground">
        Le montant total est plafonné au dépôt du bail ; le dépôt n&apos;est jamais
        révisé en cours de bail.
      </p>
      {etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {/* « Encaissement enregistré. » ou « … est déjà enregistré » (D05) : l'écran le dit, au lieu de se taire. */}
      {!etat.erreur && etat.succes && (
        <p role="status" className="text-sm text-success-soft-foreground">{etat.succes}</p>
      )}
    </form>
  );
}

function BoutonSupprimer({
  orgId,
  bailId,
  encId,
}: {
  orgId: string;
  bailId: string;
  encId: string;
}) {
  const [etat, action] = useActionState<EtatDepot, FormData>(
    async (_etat, formData) => supprimerEncaissementDepot(orgId, bailId, encId, formData),
    {}
  );
  // La contre-passation du dépôt est une correction comptable : elle porte le
  // motif de son auteur (RM-A6.6), saisi ici et inscrit au journal. En deux
  // temps, comme le retrait d'un encaissement de loyer (24/09) : pas de champ
  // « motif » vide sur la ligne au repos.
  const [ouvert, setOuvert] = useState(false);
  if (!ouvert && !etat.erreur)
    return (
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="text-sm text-destructive"
        onClick={() => setOuvert(true)}
      >
        Retirer l&apos;encaissement
      </Button>
    );
  return (
    <form data-saisie-confirmee action={action} className="flex flex-wrap items-center justify-end gap-1">
      <Input
        name="motif"
        placeholder="Motif du retrait"
        aria-label="Motif du retrait"
        autoFocus
        required
        className="h-7 w-40 text-xs"
      />
      <BoutonEnvoi size="sm" variant="outline" className="text-sm text-destructive">
        Confirmer
      </BoutonEnvoi>
      <Button type="button" size="sm" variant="ghost" className="text-xs" onClick={() => setOuvert(false)}>
        Renoncer
      </Button>
      {etat.erreur && <span className="block w-full text-right text-sm text-destructive">{etat.erreur}</span>}
    </form>
  );
}
