"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { BotIncident } from "@/domaines/07-incidents/bot";
import { preparerSignalement, type Localisation } from "@/domaines/07-incidents/signalement";
import { AvisTravaux } from "@/domaines/07-incidents/avis-travaux";
import { delaiAtteint, verifierReponse, type EtatTravaux } from "@/domaines/07-incidents/reponse-travaux";

// Le dessin remplace la photo dans le dossier fictif. Il ne contient aucun lien externe.
const dessin = `<svg xmlns="http://www.w3.org/2000/svg" width="270" height="160" viewBox="0 0 270 160">
  <rect width="270" height="160" fill="#f3efe3"/>
  <g stroke="#203342" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M58 93V56Q58 39 75 39H141Q156 39 156 57V63H135V59H78V93M83 39V24H105M40 94H230L213 125Q209 133 198 133H72Q61 133 57 125Z"/>
    <path d="M125 135V151M145 135V151"/>
  </g>
  <path d="M145 70Q127 91 145 94Q163 91 145 70" fill="#28718b"/>
</svg>`;
const contexte = {
  organisationId: "00000000-0000-4000-8000-000000000011", lotId: "00000000-0000-4000-8000-000000000012",
  bailId: "00000000-0000-4000-8000-000000000013", cle: "00000000-0000-4000-8000-000000000014",
};
const exemple = {
  cle: contexte.cle, photoId: "00000000-0000-4000-8000-000000000015",
  apercu: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(dessin),
};

export function FuiteFictive({ ouvrir }: {
  ouvrir: (complet: boolean, localisation?: Localisation) => void;
}) {
  const [dialogue, commencer] = useState(false);
  const image = useRef<string | null>(null);
  useEffect(() => () => { if (image.current) URL.revokeObjectURL(image.current); }, []);
  return <>
    <h2 className="text-2xl font-semibold">Fuite au lavabo</h2>
    {dialogue ? <>
      <p>Lou a déjà joint le dessin d’essai. Indiquez « Salle d’eau » et « Lavabo » ou gardez seulement l’image.
        Rien ne quitte cet onglet. Actualiser efface aussi l’image.</p>
      <BotIncident contexte={contexte} nom="le logement de Lou" reprise={exemple}
        deposerAction={async (fichier, cle) => {
          if (!["image/jpeg","image/png"].includes(fichier.type)) throw new Error("Image attendue.");
          if (image.current) URL.revokeObjectURL(image.current);
          image.current = URL.createObjectURL(fichier);
          return { cle, photoId: crypto.randomUUID(), apercu: image.current };
        }}
        declarerAction={async s => ouvrir(true,preparerSignalement(s).localisation)} />
    </> : <>
      <p>Suivez Lou depuis la photo de la fuite jusqu’au contrôle de la facture. Vous jouerez aussi le bailleur et l’artisan.</p>
      <Button className="min-h-12" onClick={() => commencer(true)}>Démarrer avec l’assistant</Button>
      <div className="grid gap-3 rounded-xl border bg-card p-4">
        <h3 className="font-semibold">Essai rapide</h3>
        <p>Pour aller directement aux devis, simulez la réponse de Lou à l’assistant. Les horaires de l’artisan sont déjà fournis.</p>
        <Button variant="outline" className="min-h-12" onClick={() => {
          const s = preparerSignalement({ ...contexte, photoId: exemple.photoId, auteur: "locataire",
            titre: "", urgent: false, description: "", localisation: { piece: "Salle d’eau", element: "Lavabo" } });
          ouvrir(false,s.localisation);
        }}>Signaler la fuite fictive</Button>
      </div>
    </>}
  </>;
}

// Q143. Le compte rendu devient visible à la fin du rendez-vous simulé.
// L’horloge avance sur demande, sans minuterie ni effet sur la facture.
const delai = 168;
export function RetourFictif({ fin, examiner }: { fin: string; examiner: (etat: EtatTravaux["etat"]) => void }) {
  const [heures, avancer] = useState(0);
  const [reponse, repondre] = useState<{ motif: string | null } | null>(null);
  const echeance = new Date(Date.parse(fin) + delai * 3600000).toISOString();
  const etat = reponse ? (reponse.motif ? "reserves" : "accord")
    : delaiAtteint((delai-heures)*3600) ? "tacite" : "attente";
  return <>
    <AvisTravaux avis={{ etat, echeance, motifs: reponse?.motif ? [reponse.motif] : [], peutRepondre: etat === "attente" }}
      repondreAction={async choix => repondre({ motif: verifierReponse(choix) })} />
    {heures < delai && etat !== "accord" && <div className="grid gap-3 rounded-xl border bg-card p-4">
      <h3 className="font-semibold">Faire avancer l’essai</h3>
      <p>{heures ? "Il reste une heure avant la fin des sept jours."
        : "Pour essayer le cas sans réponse, ne remplissez pas le constat."}</p>
      <Button variant="outline" className="min-h-12" onClick={() => avancer(heures ? delai : delai-1)}>
        {heures ? "Avancer d’une heure" : "Avancer de 6 jours et 23 h"}
      </Button>
    </div>}
    {heures === delai && <p>Sept jours se sont écoulés dans l’essai. Aucun paiement effectué.</p>}
    <p>Le bailleur examine la facture séparément, même si le locataire n’a pas encore répondu.</p>
    <Button className="min-h-12" onClick={() => examiner(etat)}>Examiner la facture</Button>
  </>;
}
