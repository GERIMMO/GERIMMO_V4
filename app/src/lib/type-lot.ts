export const TYPES_LOT = {
  logement: "Logement",
  cave: "Cave",
  parking_garage: "Parking ou garage",
  local: "Local",
  autre: "Autre local",
} as const;

export type TypeLot = keyof typeof TYPES_LOT;

export function natureLotDuBien(typeBien: string | null | undefined): TypeLot {
  if (!typeBien || ["appartement", "maison", "immeuble"].includes(typeBien)) return "logement";
  if (typeBien === "parking") return "parking_garage";
  if (typeBien === "local") return "local";
  return "autre";
}

export function estTypeLot(type: unknown): type is TypeLot {
  return typeof type === "string" && Object.hasOwn(TYPES_LOT, type);
}

export function comparerLotsParType(a: { type_lot: TypeLot; nom: string }, b: { type_lot: TypeLot; nom: string }) {
  return Object.keys(TYPES_LOT).indexOf(a.type_lot) - Object.keys(TYPES_LOT).indexOf(b.type_lot) ||
    a.nom.localeCompare(b.nom, "fr", { numeric: true, sensitivity: "base" });
}
