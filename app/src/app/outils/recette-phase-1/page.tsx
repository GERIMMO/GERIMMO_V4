import { connection } from "next/server";
import { notFound } from "next/navigation";
import { exemplesRecette, recetteDisponible } from "@/socle/recette-exemples";
import { RecettePhaseUn } from "@/socle/recette-phase-un";

export const metadata = { title: "Essai guidé", robots: { index: false, follow: false } };

export default async function Page() {
  await connection();
  if (!recetteDisponible()) notFound();
  return <RecettePhaseUn exemples={exemplesRecette(new Date())} />;
}
