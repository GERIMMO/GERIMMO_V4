import { connection } from "next/server";
import { notFound } from "next/navigation";
import { exemplesRecette, recetteDisponible } from "@/socle/recette-exemples";
import { RecettePhaseUn } from "@/socle/recette-phase-un";
import { EssaiLocation } from "@/socle/essai-location";
import { commencerLocation } from "@/socle/essai-location-actions";

export const metadata = { title: "Essai guidé", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ parcours?: string }> }) {
  await connection();
  if (!recetteDisponible()) notFound();
  if ((await searchParams).parcours === "location") return <EssaiLocation initial={await commencerLocation()}/>;
  return <RecettePhaseUn exemples={exemplesRecette(new Date())} />;
}
