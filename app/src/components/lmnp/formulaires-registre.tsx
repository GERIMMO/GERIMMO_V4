"use client";
// LMNP AU RÉEL — saisie d'un élément du registre et retrait (29/11/2026).
import { useState } from "react";
import { useActionStateProtegee } from "@/lib/use-action-state-protegee";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { classerDepenseLmnp, enregistrerChargeActiviteLmnp, enregistrerConventionJoursLmnp, enregistrerImmobilisationLmnp, enregistrerReportsLmnp, retirerChargeActiviteLmnp, retirerImmobilisationLmnp, type EtatRegistreLmnp } from "@/app/actions/lmnp";
import { MARQUE } from "@/lib/marque";

export type ChoixLot = { id: string; nom: string };
export type ReperesDuree = Record<"structure" | "composant" | "mobilier" | "travaux", string>;

const NATURES = [
  { valeur: "mobilier", libelle: "Mobilier et équipement" },
  { valeur: "structure", libelle: "Bâti (gros œuvre)" },
  { valeur: "composant", libelle: "Composant (toiture, menuiseries, chauffage…)" },
  { valeur: "travaux", libelle: "Travaux immobilisés" },
  { valeur: "frais_acquisition", libelle: "Frais d'acquisition incorporés" },
  { valeur: "terrain", libelle: "Terrain (non amortissable)" },
] as const;

const champ = "mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3";

export function FormulaireImmobilisation({ orgId, personne, lots, reperes, desactive }: {
  orgId: string; personne: string; lots: ChoixLot[]; reperes: ReperesDuree; desactive: boolean;
}) {
  const [id, setId] = useState(() => crypto.randomUUID());
  const [nature, setNature] = useState<string>("mobilier");
  const [etat, action, enCours] = useActionStateProtegee(async (precedent: EtatRegistreLmnp, f: FormData) => {
    const resultat = await enregistrerImmobilisationLmnp(orgId, precedent, f);
    if (resultat.succes) setId(crypto.randomUUID());
    return resultat;
  }, {});
  const repere = nature in reperes ? reperes[nature as keyof ReperesDuree] : null;
  if (!lots.length) return <p className="text-sm text-muted-foreground">Aucun logement détenu par ce propriétaire.</p>;
  return <form data-saisie-confirmee action={action} className="space-y-3" aria-label="Ajouter un élément au registre">
    <fieldset disabled={desactive || enCours} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="personne" value={personne} />
      <label className="text-sm">Logement
        <select name="lot" required className={champ} defaultValue={lots[0].id}>{lots.map(l => <option key={l.id} value={l.id}>{l.nom}</option>)}</select>
      </label>
      <label className="text-sm">Nature
        <select name="nature" required className={champ} value={nature} onChange={e => setNature(e.target.value)}>
          {NATURES.map(n => <option key={n.valeur} value={n.valeur}>{n.libelle}</option>)}
        </select>
      </label>
      <label className="text-sm sm:col-span-2">Désignation
        <input name="libelle" required minLength={2} maxLength={200} className={champ} placeholder="Ex. : canapé, lit et literie, cuisine équipée" />
      </label>
      <label className="text-sm">Prix de revient (€)
        <input name="valeur" required inputMode="decimal" className={champ} placeholder="Ex. : 4 800,00" />
      </label>
      <label className="text-sm">Date d’acquisition
        <input name="acquis_le" type="date" required className={champ} />
      </label>
      <label className="text-sm">Mise en service
        <input name="mise_en_service" type="date" required className={champ} />
      </label>
      {nature !== "terrain" && <label className="text-sm">Durée d’amortissement (années)
        <input name="duree" required inputMode="decimal" className={champ} placeholder="Ex. : 10" aria-describedby="repere-duree" />
      </label>}
      <label className="text-sm">Sortie (vente ou mise au rebut), facultatif
        <input name="sortie_le" type="date" className={champ} />
      </label>
    </fieldset>
    <p id="repere-duree" className="text-xs text-muted-foreground">
      {nature === "terrain"
        ? "Le terrain ne s'amortit pas. Sa part dans le prix d'achat se fixe d'après l'acte ou des ventes de terrains proches, sous votre responsabilité."
        : `${repere ?? ""} Aucune durée n'est imposée par l'administration : choisissez-la avec votre comptable.`}
    </p>
    {nature === "mobilier" && <p className="text-xs text-muted-foreground">L’ameublement initial d’un logement s’inscrit ici, même si chaque meuble coûte moins de 500 € HT.</p>}
    <BoutonEnvoi enCours={enCours} enCoursTexte="Enregistrement…" disabled={desactive} className="min-h-11">Ajouter au registre</BoutonEnvoi>
    {etat.erreur && <p role="alert" className="err">{etat.erreur}</p>}
    {etat.succes && <p role="status" className="text-sm">{etat.succes}</p>}
  </form>;
}

export function BoutonRetirer({ orgId, id, libelle, desactive }: { orgId: string; id: string; libelle: string; desactive: boolean }) {
  const [confirmer, setConfirmer] = useState(false);
  const [etat, action, enCours] = useActionStateProtegee(retirerImmobilisationLmnp.bind(null, orgId, id), {});
  if (!confirmer) return <button type="button" disabled={desactive} onClick={() => setConfirmer(true)} className="min-h-11 text-sm underline" aria-label={`Retirer « ${libelle} » du calcul`}>Retirer</button>;
  return <form data-saisie-confirmee action={action} className="inline-flex flex-wrap items-center gap-2">
    <span className="text-sm">Retirer du calcul ? La ligne reste conservée.</span>
    <BoutonEnvoi variant="link" enCours={enCours} disabled={desactive} className="min-h-11 text-sm font-medium underline">Confirmer</BoutonEnvoi>
    <button type="button" onClick={() => setConfirmer(false)} className="min-h-11 text-sm underline">Annuler</button>
    {etat.erreur && <span role="alert" className="err">{etat.erreur}</span>}
  </form>;
}

export function BoutonsClassement({ orgId, piece, desactive }: { orgId: string; piece: string; desactive: boolean }) {
  const [etatCharge, compterEnCharge, enCoursCharge] = useActionStateProtegee(classerDepenseLmnp.bind(null, orgId, piece, "charge"), {});
  const [etatImmo, noterAuRegistre, enCoursImmo] = useActionStateProtegee(classerDepenseLmnp.bind(null, orgId, piece, "immobilisation"), {});
  const occupe = desactive || enCoursCharge || enCoursImmo;
  const etat = etatCharge.erreur || etatCharge.succes ? etatCharge : etatImmo;
  return <div className="mt-1 flex flex-wrap items-center gap-2">
    <form data-saisie-confirmee action={compterEnCharge}><BoutonEnvoi variant="outline" enCours={enCoursCharge} disabled={occupe} className="min-h-11 text-sm">Compter en charge</BoutonEnvoi></form>
    <form data-saisie-confirmee action={noterAuRegistre}><BoutonEnvoi variant="outline" enCours={enCoursImmo} disabled={occupe} className="min-h-11 text-sm">Inscrite au registre</BoutonEnvoi></form>
    {etat.erreur && <span role="alert" className="err">{etat.erreur}</span>}
    {etat.succes && <span role="status" className="text-sm">{etat.succes}</span>}
  </div>;
}

const euros = (cents: number) => cents ? (cents / 100).toFixed(2).replace(".", ",") : "";

export function FormulaireReports({ orgId, personne, annee, differesCents, deficits, justification, desactive }: {
  orgId: string; personne: string; annee: number; differesCents: number; deficits: { annee: number; montantCents: number }[]; justification: string; desactive: boolean;
}) {
  const [etat, action, enCours] = useActionStateProtegee(enregistrerReportsLmnp.bind(null, orgId, personne, annee), {});
  const annees = Array.from({ length: 10 }, (_, i) => annee - 10 + i);
  return <form data-saisie-confirmee action={action} className="space-y-3" aria-label={`Reports d’avant ${MARQUE.nom}`}>
    <fieldset disabled={desactive || enCours} className="space-y-3">
      <label className="block text-sm">Amortissements différés non encore déduits au 1er janvier {annee} (€)
        <input name="differes" inputMode="decimal" defaultValue={euros(differesCents)} className={champ} placeholder="0,00" />
      </label>
      <p className="text-sm">Déficits de location meublée non encore imputés, par année d’origine (€) :</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{annees.map(a => <label key={a} className="text-xs">{a}
        <input name={`deficit_${a}`} inputMode="decimal" defaultValue={euros(deficits.find(d => d.annee === a)?.montantCents ?? 0)} className={champ} />
      </label>)}</div>
      <label className="block text-sm">Source de ces montants
        <input name="justification" required minLength={3} maxLength={1000} defaultValue={justification} className={champ} placeholder="Ex. : liasse 2031 de l’an dernier, tableau de suivi du comptable" />
      </label>
    </fieldset>
    <BoutonEnvoi variant="outline" enCours={enCours} enCoursTexte="Enregistrement…" disabled={desactive} className="min-h-11">Enregistrer les reports</BoutonEnvoi>
    {etat.erreur && <p role="alert" className="err">{etat.erreur}</p>}
    {etat.succes && <p role="status" className="text-sm">{etat.succes}</p>}
  </form>;
}

/**
 * Décompte des jours du plan d'amortissement (30/11/2026) : enregistré par détenteur, il ne se choisit plus à l'affichage.
 * `enregistree` : faux tant que rien n'est enregistré — l'écran calcule alors avec l'année de 360 jours et le dit.
 * `version` : change à chaque enregistrement. Elle remonte le SEUL sélecteur, pour qu'il reprenne le décompte en vigueur ;
 * le formulaire, lui, reste monté (l'écran le garde par personne), sans quoi le message de confirmation disparaissait
 * avant d'être vu (relecture indépendante du 30/11 : aucune confirmation après un enregistrement réel).
 */
export function FormulaireConventionJours({ orgId, personne, convention, enregistree, version, desactive }: {
  orgId: string; personne: string; convention: "jours_exacts" | "annee_360"; enregistree: boolean; version: string; desactive: boolean;
}) {
  const [etat, action, enCours] = useActionStateProtegee(enregistrerConventionJoursLmnp.bind(null, orgId, personne), {});
  return <form data-saisie-confirmee action={action} className="space-y-2" aria-label="Décompte des jours">
    <fieldset disabled={desactive || enCours} className="flex flex-wrap items-end gap-3">
      <label className="text-sm">Décompte des jours
        <select key={version} name="jours" defaultValue={convention === "annee_360" ? "360" : "exacts"} className={`${champ} sm:w-auto`}>
          <option value="360">Année de 360 jours</option>
          <option value="exacts">Jours exacts</option>
        </select>
      </label>
      <BoutonEnvoi variant="outline" enCours={enCours} enCoursTexte="Enregistrement…" disabled={desactive} className="min-h-11">{enregistree ? "Changer le décompte" : "Enregistrer ce décompte"}</BoutonEnvoi>
    </fieldset>
    {etat.erreur && <p role="alert" className="err">{etat.erreur}</p>}
    {etat.succes && <p role="status" className="text-sm">{etat.succes}</p>}
  </form>;
}

export function FormulaireChargeActivite({ orgId, personne, annee, desactive }: { orgId: string; personne: string; annee: number; desactive: boolean }) {
  const [id, setId] = useState(() => crypto.randomUUID());
  const [etat, action, enCours] = useActionStateProtegee(async (precedent: EtatRegistreLmnp, f: FormData) => {
    const resultat = await enregistrerChargeActiviteLmnp(orgId, precedent, f);
    if (resultat.succes) setId(crypto.randomUUID());
    return resultat;
  }, {});
  return <form data-saisie-confirmee action={action} className="flex flex-wrap items-end gap-3" aria-label="Ajouter un frais de l’activité">
    <input type="hidden" name="id" value={id} /><input type="hidden" name="personne" value={personne} /><input type="hidden" name="annee" value={annee} />
    {/* Audit Codex du 02/12/2026 (PA-LMNP-01) : en `flex-1` sans largeur de base, la désignation cédait toute la ligne
        au montant et au bouton (26 px à 390 px, libellés superposés). Elle garde au moins 16 rem : faute de place, le
        montant et « Ajouter » passent à la ligne suivante. */}
    <label className="min-w-[min(100%,16rem)] flex-1 text-sm">Désignation
      <input name="libelle" required minLength={2} maxLength={200} disabled={desactive || enCours} className={champ} placeholder="Ex. : honoraires du comptable, CFE" />
    </label>
    <label className="text-sm">Montant (€)
      <input name="montant" required inputMode="decimal" disabled={desactive || enCours} className={`${champ} w-32`} />
    </label>
    <BoutonEnvoi variant="outline" enCours={enCours} enCoursTexte="Enregistrement…" disabled={desactive} className="min-h-11">Ajouter</BoutonEnvoi>
    {etat.erreur && <p role="alert" className="err w-full">{etat.erreur}</p>}
    {etat.succes && <p role="status" className="w-full text-sm">{etat.succes}</p>}
  </form>;
}

export function BoutonRetirerCharge({ orgId, id, libelle, desactive }: { orgId: string; id: string; libelle: string; desactive: boolean }) {
  const [confirmer, setConfirmer] = useState(false);
  const [etat, action, enCours] = useActionStateProtegee(retirerChargeActiviteLmnp.bind(null, orgId, id), {});
  if (!confirmer) return <button type="button" disabled={desactive} onClick={() => setConfirmer(true)} className="min-h-11 text-sm underline" aria-label={`Retirer « ${libelle} »`}>Retirer</button>;
  return <form data-saisie-confirmee action={action} className="inline-flex flex-wrap items-center gap-2">
    <span className="text-sm">Retirer ce frais du calcul ?</span>
    <BoutonEnvoi variant="link" enCours={enCours} disabled={desactive} className="min-h-11 text-sm font-medium underline">Confirmer</BoutonEnvoi>
    <button type="button" onClick={() => setConfirmer(false)} className="min-h-11 text-sm underline">Annuler</button>
    {etat.erreur && <span role="alert" className="err">{etat.erreur}</span>}
  </form>;
}
