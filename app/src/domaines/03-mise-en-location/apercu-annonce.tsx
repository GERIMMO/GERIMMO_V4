import { Card, CardContent } from "@/components/ui/card";
import type { Apercu } from "./annonce";
import type { Classe } from "./loyers";

// Les deux échelles restent lisibles sans couleur. La classe est aussi
// indiquée en toutes lettres et l'élément actif a un contour épais.
// https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000006074096/LEGISCTA000043818607/2026-07-19/
const couleurs = {
  Énergie:["#009b5d","#56b654","#b8d443","#f4e550","#f5ae42","#ef7739","#d82332"],
  Climat:["#a5e5f6","#7cd2ed","#50b2d8","#3890b9","#236a92","#15486e","#0c2847"],
};

function Echelle({ nom, classe }: { nom: keyof typeof couleurs; classe: Classe }) {
  return (
    <div className="space-y-2">
      <p className="font-semibold">{nom} · Classe {classe}</p>
      <ol aria-hidden="true" className="flex items-center gap-1">
        {Array.from("ABCDEFG", (lettre, index) => (
          <li key={lettre} className="flex h-10 min-w-0 flex-1 items-end overflow-hidden rounded-md"
            style={{ backgroundColor:couleurs[nom][index], outline:lettre === classe ? "3px solid currentColor" : undefined }}>
            <span className="w-full bg-white text-center font-bold text-black">{lettre}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ApercuAnnonce({ apercu }: { apercu: Apercu }) {
  const { annonce, blocages } = apercu;
  if (!annonce) return (
    <Card>
      <CardContent className="space-y-3">
        <h2 className="font-heading text-xl">Annonce à compléter</h2>
        <ul className="list-disc space-y-1 pl-5">{blocages.map(motif => <li key={motif}>{motif}</li>)}</ul>
      </CardContent>
    </Card>
  );

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardContent>
        <article className="space-y-5 text-base leading-relaxed [overflow-wrap:anywhere]">
          <header className="space-y-1">
            <h2 className="font-heading text-2xl">{annonce.titre}</h2>
            <p>{annonce.logement}</p>
          </header>
          <p className="text-xl font-semibold tabular-nums">{annonce.prix}</p>
          <ul className="space-y-1">{annonce.frais.map(ligne => <li key={ligne}>{ligne}</li>)}</ul>
          <div className="grid gap-5 border-t pt-4 sm:grid-cols-2">
            <Echelle nom="Énergie" classe={annonce.classe} />
            <Echelle nom="Climat" classe={annonce.climat} />
          </div>
          {annonce.informations.map(ligne => <p key={ligne}>{ligne}</p>)}
        </article>
      </CardContent>
    </Card>
  );
}
