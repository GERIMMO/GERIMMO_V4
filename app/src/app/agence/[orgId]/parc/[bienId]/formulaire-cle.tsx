"use client";

import { useId, useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { validerCle, type EtatParc } from "@/app/actions/parc";
import { MODES_CLE, proposerCle } from "@/lib/parc";
import { lireDecimal } from "@/lib/saisie-montant";
import { nombreAffiche } from "@/lib/nombre-affiche";
import { CATEGORIES_FOURNITURE } from "@/lib/consommations";
import { Button } from "@/components/ui/button";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type LotCle = {
  id: string;
  nom: string;
  surface_m2: number | null;
  tantieme: number | null;
};

// Formulations courtes pour le bouton de validation (MODES_CLE porte « (défaut) »)
const LIBELLE_BOUTON: Record<string, string> = {
  surface: "Valider la clé par surface",
  tantiemes: "Valider la clé par tantièmes",
  parts_egales: "Valider la clé en parts égales",
};

// Validation d'une nouvelle clé (l'ancienne est invalidée, jamais éditée —
// RM-0.4.4). La surface est le mode par défaut (RM-0.4.3) : la proposition est
// affichée telle quelle et se valide en un clic. RM-0.3.3 impose qu'un humain
// valide — d'où le clic, mais pas la saisie. « Modifier » ouvre l'ajustement
// (autre mode, ou pourcentages libres) ; la base valide le 100,00 exact.
export function FormulaireCle({
  orgId,
  bienId,
  lots,
  aujourdHui,
  proposerDate,
  categoriesExistantes = [],
}: {
  orgId: string;
  bienId: string;
  lots: LotCle[];
  aujourdHui?: string;
  proposerDate?: boolean;
  categoriesExistantes?: (string | null)[];
}) {
  const actionLiee = validerCle.bind(null, orgId, bienId);
  const [etat, action] = useActionState<EtatParc, FormData>(actionLiee, {});
  const [mode, setMode] = useState<"surface" | "tantiemes" | "parts_egales">("surface");
  const [modifier, setModifier] = useState(false);
  const [nouvelleCle, setNouvelleCle] = useState(false);
  // Rangée compacte (nom du lot · champ · « % ») : un libellé visible la
  // casserait, il n'existe donc que pour la synthèse vocale. Identifiants
  // tirés de useId(), un par lot — jamais de chaîne en dur.
  const idPart = useId();
  const [saisieModifiee, setSaisieModifiee] = useState(false);
  const [categorie, setCategorie] = useState("");
  const [exclus, setExclus] = useState<string[]>([]);
  const inclus = (ids: string[]) => lots.filter(lot => !ids.includes(lot.id));
  const lotsInclus = inclus(exclus);
  const tantiemesManquants = mode === "tantiemes" && lotsInclus.some(l => !l.tantieme || l.tantieme <= 0);
  const calculerParts = (methode: typeof mode, lotsInclus: LotCle[]) => ({
    ...Object.fromEntries(lots.map(lot => [lot.id, "0"])),
    ...Object.fromEntries(proposerCle(methode, lotsInclus).map(ligne => [ligne.lot_id, nombreAffiche(ligne.pourcentage, { useGrouping: false })])),
  });
  const [parts, setParts] = useState(() => calculerParts("surface", lots));

  const proposer = (methode: typeof mode) => {
    setMode(methode);
    setSaisieModifiee(true);
    setParts(calculerParts(methode, lotsInclus));
  };
  const choisirCategorie = (valeur: string) => {
    setCategorie(valeur);
    setExclus([]);
    setParts(calculerParts(mode, lots));
    setSaisieModifiee(true);
  };
  const inclureLot = (id: string, selectionne: boolean) => {
    const prochainsExclus = selectionne ? exclus.filter(lotId => lotId !== id) : [...exclus, id];
    setExclus(prochainsExclus);
    setParts(calculerParts(mode, inclus(prochainsExclus)));
    setSaisieModifiee(true);
  };

  const total = Object.values(parts).reduce((s, p) => {
    const lu = lireDecimal(p);
    return s + ("valeur" in lu ? lu.valeur : 0);
  }, 0);
  const totalArrondi = Math.round(total * 100) / 100;
  const surfacesConnues = lotsInclus.every(lot => lot.surface_m2 !== null && lot.surface_m2 > 0);
  const dater = categorie ? !categoriesExistantes.includes(categorie) : proposerDate;

  if (etat.succes && !nouvelleCle) return <div role="status" className="space-y-2"><p>Clé de répartition validée.</p><Button type="button" variant="outline" onClick={() => {setNouvelleCle(true); setModifier(true);}}>Préparer une nouvelle répartition</Button></div>;
  return (
    <form data-saisie-confirmee action={async (data) => {setNouvelleCle(false); setSaisieModifiee(false); action(data);}} className="space-y-3 border-t border-border pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium">
          {modifier ? "Ajuster la clé" : "Clé proposée"}
          <span className="ml-1.5 font-normal text-muted-foreground">
            {modifier ? "" : `— ${MODES_CLE[mode]}`}
          </span>
        </p>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => { if (modifier) proposer("surface"); setModifier(!modifier); }}
        >
          {modifier ? "Revenir à la proposition" : "Modifier"}
        </Button>
      </div>

      <div className="space-y-1">
        <Label htmlFor={`${idPart}-categorie`}>Type de charge</Label>
        <select id={`${idPart}-categorie`} name="categorie_fourniture" value={categorie} onChange={event => choisirCategorie(event.target.value)} className="h-9 w-full max-w-xs rounded-md border border-input bg-transparent px-2 text-sm">
          <option value="">Clé générale du bâtiment</option>
          {Object.entries(CATEGORIES_FOURNITURE).map(([code, libelle]) => <option key={code} value={code}>{libelle}</option>)}
        </select>
      </div>
      {dater && (
        <div className="space-y-1">
          <Label htmlFor={idPart + "-effet"}>Clé applicable à partir du</Label>
          <Input className="max-w-xs" id={idPart + "-effet"} type="date" name="date_effet" max={aujourdHui} defaultValue={aujourdHui} required onChange={() => setSaisieModifiee(true)} />
          <p className="text-xs text-muted-foreground">Pour répartir une facture passée, indiquez depuis quand cette clé s’applique au bien.</p>
        </div>
      )}
      {tantiemesManquants && <p role="status" className="text-sm">Renseignez les tantièmes de chaque lot pour utiliser cette méthode.</p>}
      {mode === "surface" && !surfacesConnues && !modifier && (
        <p className="text-sm text-warning-soft-foreground">
          Certains lots n’ont pas de surface : la répartition par surface est
          incomplète. Renseignez les surfaces, ou ajustez la clé à la main.
        </p>
      )}

      {modifier && (
        <div className="space-y-1.5">
          <Label htmlFor="cle-mode">Mode de calcul</Label>
          <select
            id="cle-mode"
            name="mode"
            value={mode}
            onChange={(e) => proposer(e.target.value as typeof mode)}
            className="h-9 w-full max-w-xs rounded-md border border-input bg-transparent px-2 text-sm"
          >
            {Object.entries(MODES_CLE).map(([valeur, libelle]) => (
              <option key={valeur} value={valeur}>
                {libelle}
              </option>
            ))}
          </select>
        </div>
      )}
      {!modifier && <input type="hidden" name="mode" value={mode} />}

      <div className="space-y-2">
        {lots.map((lot) => (
          <div key={lot.id} className="flex items-center gap-2">
            <input type="hidden" name="ligne_lot_id" value={lot.id} />
            <span className="min-w-0 flex-1 truncate text-sm">
              {lot.nom}
              {lot.surface_m2 !== null && (
                <span className="text-muted-foreground"> — {nombreAffiche(lot.surface_m2)} m²</span>
              )}
            </span>
            {categorie && <label className="flex shrink-0 items-center gap-1 text-sm">
              <input type="checkbox" aria-label={`Inclure ${lot.nom}`} checked={!exclus.includes(lot.id)} onChange={event => inclureLot(lot.id, event.target.checked)} /> Inclure
            </label>}
            {modifier && !exclus.includes(lot.id) ? (
              <>
                <Label htmlFor={`${idPart}-${lot.id}`} className="sr-only">
                  Pourcentage attribué à {lot.nom}
                </Label>
                <Input
                  id={`${idPart}-${lot.id}`}
                  name="ligne_pourcentage"
                  type="text"
                  inputMode="decimal"
                  required
                  value={parts[lot.id] ?? ""}
                  onChange={(e) => { setSaisieModifiee(true); setParts((p) => ({ ...p, [lot.id]: e.target.value })); }}
                  className="w-28"
                />
                <span className="text-sm text-muted-foreground">%</span>
              </>
            ) : (
              <>
                <input type="hidden" name="ligne_pourcentage" value={parts[lot.id] ?? ""} />
                <span className="w-20 text-right text-sm font-medium">
                  {parts[lot.id] ?? "—"} %
                </span>
              </>
            )}
          </div>
        ))}
      </div>

      <p
        className={`text-sm ${totalArrondi === 100 ? "text-muted-foreground" : "text-destructive"}`}
      >
        Total : {nombreAffiche(totalArrondi)} % {totalArrondi !== 100 && "— il faut exactement 100 %"}
      </p>
      {!saisieModifiee && etat.erreur && <p className="text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && (
        <p className="text-sm text-success-soft-foreground">{etat.succes}</p>
      )}
      <BoutonEnvoi size="sm" disabled={totalArrondi !== 100 || tantiemesManquants} enCoursTexte="Validation…">
        {modifier ? "Valider la clé ajustée" : LIBELLE_BOUTON[mode]}
      </BoutonEnvoi>
    </form>
  );
}
