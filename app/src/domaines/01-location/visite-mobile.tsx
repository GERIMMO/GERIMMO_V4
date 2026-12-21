"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ETATS_ELEMENT } from "@/lib/etats-elements-edl";
import { photoVisite, reprendreCopie } from "./copie-visite";
import type { ElementVisite, GrilleVisite, OuvertureVisite, SaisieVisite } from "./visite";

type Props = {
  ouverture: OuvertureVisite;
  enregistrerAction: (saisie: SaisieVisite) => Promise<void>;
};
type Copie = Awaited<ReturnType<typeof reprendreCopie>>;

export function VisiteMobile(props: Props) {
  return <Reprise key={props.ouverture.cle + props.ouverture.saisie.revision} {...props} />;
}

function Reprise({ ouverture, enregistrerAction }: Props) {
  const [copie, charger] = useState<Copie | null>(null);
  const [erreur, signaler] = useState(false);
  useEffect(() => {
    let actif = true;
    reprendreCopie(ouverture).then(c => { if (actif) charger(c); }, () => { if (actif) signaler(true); });
    return () => { actif = false; };
  }, [ouverture]);
  if (erreur) return <p role="alert">Reprise impossible. Vérifiez la version et le stockage de cet appareil.</p>;
  if (!copie) return <p role="status">Recherche du brouillon…</p>;
  return <Grille ouverture={ouverture} copie={copie} enregistrerAction={enregistrerAction} />;
}

const id = () => crypto.randomUUID();
const creer = (element: string): ElementVisite => ({ id: id(), element, etat: "", observation: "", photo: null });
const champ = "min-h-11 w-full rounded-lg border border-input bg-background px-3 text-base";

function Grille({ ouverture, enregistrerAction, copie }: Props & { copie: Copie }) {
  const [saisie, afficher] = useState(copie.locale ?? ouverture.saisie);
  const [reference, confirmer] = useState(ouverture.saisie.revision);
  const [enCours, patienter] = useState(false);
  const [message, informer] = useState(copie.locale ? "Brouillon retrouvé sur cet appareil." : "");
  const [alerte, signaler] = useState("");
  const verrou = useRef(false);
  const ecriture = useRef(Promise.resolve());
  const attente = saisie.revision !== reference;
  const { pieces, cles, compteurs } = saisie.grille;
  const indexInvalide = compteurs.findIndex(c => c.index && !/^\d+([.,]\d+)?$/.test(c.index));
  const clesInvalides = cles.findIndex(c => c.quantite && !/^\d+$/.test(c.quantite));
  const correction = indexInvalide >= 0 ? "Compteur " + (indexInvalide + 1) + " · Saisissez un index positif ou nul."
    : clesInvalides >= 0 ? "Clés " + (clesInvalides + 1) + " · Saisissez un nombre entier positif ou nul." : "";

  function changer(appliquer: (grille: GrilleVisite) => void) {
    const grille = structuredClone(saisie.grille);
    appliquer(grille);
    const suite = { ...saisie, grille, precedente: reference, revision: id() };
    afficher(suite);
    signaler("");
    informer("Copie sur cet appareil en cours…");
    const operation = copie.conserver(suite);
    ecriture.current = operation;
    operation.then(() => {
      if (ecriture.current === operation) informer("Brouillon conservé sur cet appareil.");
    }, () => {
      if (ecriture.current === operation) signaler("Copie impossible. Gardez cette page ouverte et vérifiez les autres onglets.");
    });
  }

  const enregistrer = useCallback(async () => {
    if (!attente || verrou.current || correction) return;
    if (!navigator.onLine) { informer("Hors ligne. Envoi au retour du réseau."); return; }
    verrou.current = true;
    patienter(true);
    signaler("");
    try {
      await ecriture.current;
      await enregistrerAction(saisie);
      confirmer(saisie.revision);
      informer("Visite enregistrée. Vous pouvez la reprendre plus tard.");
      try { await copie.conserver(null); }
      catch { signaler("Visite enregistrée. Vérifiez la copie locale avant de quitter."); }
    } catch {
      signaler("Enregistrement non confirmé. Gardez cette page ouverte et réessayez.");
    } finally { verrou.current = false; patienter(false); }
  }, [attente, copie, correction, enregistrerAction, saisie]);

  useEffect(() => {
    if (!attente && !enCours) return;
    function avertir(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = true; }
    window.addEventListener("beforeunload", avertir);
    window.addEventListener("online", enregistrer);
    return () => {
      window.removeEventListener("beforeunload", avertir);
      window.removeEventListener("online", enregistrer);
    };
  }, [attente, enCours, enregistrer]);

  async function joindre(fichier: File, p: number, l: number) {
    if (verrou.current) return;
    verrou.current = true;
    patienter(true);
    try {
      const photo = await photoVisite(fichier);
      changer(g => { g.pieces[p].elements[l].photo = photo; });
    } catch { signaler("Photo illisible. Choisissez une image JPEG ou PNG de 20 Mo maximum."); }
    finally { verrou.current = false; patienter(false); }
  }

  return <section className="mx-auto max-w-2xl space-y-4 p-4">
    <h1 className="text-xl font-semibold">État des lieux {ouverture.type === "entree" ? "d’entrée" : "de sortie"}</h1>
    <div className="sticky top-0 z-10 space-y-1 rounded-xl border bg-background p-3 shadow-sm">
      <div role="status">
        <strong>{attente ? "1 visite à synchroniser" : "Visite à jour"}</strong>
        <p className="text-sm">{message}</p>
      </div>
      {alerte && <p role="alert" className="text-sm text-destructive">{alerte}</p>}
      {correction && <p role="alert" className="text-sm text-destructive">{correction}</p>}
      <Button className="min-h-11 w-full" disabled={enCours || !attente || !!correction} onClick={enregistrer}>
        {enCours ? "En cours…" : "Enregistrer et reprendre"}
      </Button>
    </div>

    <fieldset disabled={enCours} className="min-w-0 space-y-4">
      <legend className="mb-2 font-semibold">Pièces et équipements</legend>
      {pieces.map((piece, p) => <fieldset key={piece.id} className="min-w-0 space-y-3 rounded-xl border p-3">
        <legend className="px-1">Pièce {p + 1} · Éléments renseignés {piece.elements.filter(e => e.etat).length}/{piece.elements.length}</legend>
        <label className="block">Nom de la pièce
          <Input className={champ} maxLength={100} value={piece.nom}
            onChange={e => changer(g => { g.pieces[p].nom = e.target.value; })} />
        </label>
        {piece.elements.map((ligne, l) => {
          function modifier(changement: Partial<ElementVisite>) {
            changer(g => { Object.assign(g.pieces[p].elements[l], changement); });
          }
          return <details key={ligne.id} className="border-t">
            <summary className="cursor-pointer py-3 font-medium">{ligne.element} · {ETATS_ELEMENT[ligne.etat] || "À décrire"}</summary>
            <label className="block">État
              <select className={champ} value={ligne.etat} onChange={e => modifier({ etat: e.target.value })}>
                <option value="">Choisir</option>
                {Object.entries(ETATS_ELEMENT).map(([v, libelle]) => <option key={v} value={v}>{libelle}</option>)}
              </select>
            </label>
            <label className="mt-2 block">Observation
              <textarea rows={2} className={champ} maxLength={2000} value={ligne.observation}
                onChange={e => modifier({ observation: e.target.value })} />
            </label>
            {/* La photo privée reste en mémoire, sans requête vers un optimiseur. */}
            {ligne.photo && <picture>
              <img alt={"Photo privée · " + ligne.element} src={ligne.photo} width={240} className="h-auto max-w-full rounded-lg" />
            </picture>}
            <label className="relative mt-2 block cursor-pointer rounded-lg border p-3 text-center focus-within:ring-2">
              {ligne.photo ? "Remplacer la photo" : "Ajouter une photo"}
              <input className="absolute inset-0 w-full cursor-pointer opacity-0" type="file" accept="image/jpeg,image/png"
                onChange={e => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void joindre(f, p, l);
                }} />
            </label>
          </details>;
        })}
        <label className="block">Ajouter un équipement
          <select value="" className={champ} onChange={e => changer(g => {
            if (e.target.value) g.pieces[p].elements.push(creer(e.target.value));
          })}>
            <option value="">Choisir</option>
            {ouverture.equipements.map(n => <option key={n}>{n}</option>)}
          </select>
        </label>
      </fieldset>)}
      <Button variant="outline" className="min-h-11" onClick={() => changer(g => {
        g.pieces.push({ id: id(), nom: "", elements: ["Sol", "Murs", "Plafond", "Fenêtres", "Porte"].map(creer) });
      })}>Ajouter une pièce</Button>

      <h2 className="font-semibold">Compteurs</h2>
      {compteurs.map((c, i) => <div key={c.id} className="grid gap-2 sm:grid-cols-2">
        <label>Compteur et unité
          <Input className={champ} value={c.designation} maxLength={100}
            onChange={e => changer(g => { g.compteurs[i].designation = e.target.value; })} />
        </label>
        <label>Index
          <Input className={champ} value={c.index} maxLength={20} inputMode="decimal" aria-invalid={i === indexInvalide}
            onChange={e => changer(g => { g.compteurs[i].index = e.target.value; })} />
        </label>
      </div>)}
      <Button variant="outline" className="min-h-11" onClick={() => changer(g => {
        g.compteurs.push({ id: id(), designation: "", index: "" });
      })}>Ajouter un compteur</Button>

      <h2 className="font-semibold">Clés remises</h2>
      {cles.map((c, i) => <div key={c.id} className="grid gap-2 sm:grid-cols-2">
        <label>Type de clé
          <Input className={champ} value={c.designation} maxLength={100}
            onChange={e => changer(g => { g.cles[i].designation = e.target.value; })} />
        </label>
        <label>Quantité
          <Input className={champ} value={c.quantite} maxLength={4} inputMode="numeric" aria-invalid={i === clesInvalides}
            onChange={e => changer(g => { g.cles[i].quantite = e.target.value; })} />
        </label>
      </div>)}
      <Button variant="outline" className="min-h-11" onClick={() => changer(g => {
        g.cles.push({ id: id(), designation: "", quantite: "" });
      })}>Ajouter une clé</Button>
    </fieldset>
  </section>;
}
