import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { VueParcProprietaire, type BienDuParc, type ImmeubleChoisi, type LotDuParc } from "@/app/agence/[orgId]/parc/vue-parc-proprietaire";
import { occupationLot } from "@/lib/occupation-lot";

const params = new URLSearchParams(location.search);
const base = "/espace/fictif";
const chambres = [{ id: "ambre" }, { id: "jade" }, { id: "azur" }];
const bail = (id: string, locataire: string, ton: "bon" | "urgent" = "bon"): LotDuParc["baux"][number] => ({
  id, personneId: `personne-${id}`, locataire, depuis: "15 juin 2025", type: "Location vide", loyer: 900, depot: 860, fin: "14 juin 2028", reconduit: true,
  loyerDuMois: ton === "bon" ? { texte: "Reçu", ton } : { texte: "Attendu", ton }, revision: { texte: "Le 15 juin 2027", ton: "neutre" },
});
const lot = (id: string, nom: string, etat: string, reste: Partial<LotDuParc> = {}): LotDuParc => ({
  id, nom, etat, type: "T3, 70 m²", href: `${base}/parc/residence/lots/${id}`, loyer: 900, fin: "14 juin 2028", lecture: { texte: "À jour", ton: "bon" },
  baux: [], occupation: null, controles: null, bailEnPreparation: null, ...reste,
});
const lots: LotDuParc[] = [
  lot("duplex", "Duplex familial", "loue", { baux: [bail("b1", "Camille Martin")] }),
  lot("coloc", "Appartement partagé", "loue", { loyer: 1800, lecture: { texte: "Loyer attendu", ton: "urgent" }, baux: [bail("b2", "Ana Costa"), bail("b3", "Léo Petit", "urgent")],
    occupation: occupationLot(chambres, [{ etat: "actif", chambre_id: "ambre" }, { etat: "actif", chambre_id: "jade" }]) }),
  lot("studio", "Studio cour", "disponible", { loyer: 0, fin: null, lecture: { texte: "Libre", ton: "attente" },
    controles: [{ titre: "Adresse", ancre: "batiment", fait: true }, { titre: "Diagnostics", ancre: "diagnostics", fait: false }] }),
];
const biens: BienDuParc[] = [
  { id: "residence", nom: "Résidence des Lilas", ville: "Lyon", adresse: "12 rue des Lilas 69003 Lyon", loyers: 2700, detenteurs: ["SCI Les Tilleuls"], impaye: 90000,
    lots: lots.map(l => ({ nom: l.nom, etat: l.etat, locataires: l.baux.map(b => b.locataire) })) },
  ...["Maison des Tilleuls", "Immeuble à organiser", "Quai Sud", "Le Clos", ...(params.has("grand") ? Array.from({ length: 8 }, (_, i) => `Immeuble ${i + 1}`) : [])].map(nom => ({ id: nom.toLowerCase().replace(/\W+/g, "-"), nom, ville: "Tours", adresse: "Tours",
    loyers: 0, detenteurs: [], impaye: 0, lots: [] })),
];
const immeuble: ImmeubleChoisi = { id: "residence", nom: "Résidence des Lilas", href: `${base}/parc/residence`, lots,
  regles: [{ nom: "DPE des logements", etat: "2 à fournir", detail: "sur 3 logements", ton: "attente" }] };
createRoot(document.getElementById("racine")!).render(<StrictMode><main><h1>Biens et locations</h1><VueParcProprietaire base={base} biens={biens} immeuble={immeuble} moisNomme="de décembre" /></main></StrictMode>);
