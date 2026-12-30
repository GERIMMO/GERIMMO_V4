import { describe, expect, it } from "vitest";
import { lireZonageCommunesCsv } from "@/lib/sources-territoire";
import { retrouverCommuneDuBien, zoneTendueLocative } from "@/lib/zone-tendue-commune";

const paris = { code: "75056", nom: "Paris", codes_postaux: ["75004", "75011"], departement: "75" };
const lyon = { code: "69123", nom: "Lyon", codes_postaux: ["69001", "69003"], departement: "69" };
const liste = [paris, lyon];

describe("Zonage locatif du bien", () => {
  it("confirme le couple ville-code postal sans accepter un code INSEE d’une autre commune", () => {
    expect(retrouverCommuneDuBien(liste, "75004", "Paris 4e", lyon.code)).toEqual(paris);
    expect(retrouverCommuneDuBien(liste, "69001", "Paris", lyon.code)).toBeNull();
    expect(retrouverCommuneDuBien(liste, "69001", "Lyon")).toEqual(lyon);
    expect(retrouverCommuneDuBien(liste, "69001", "")).toBeNull();
  });

  it("distingue la première liste locative, la liste touristique et une commune absente", () => {
    const csv = `CODGEO25;DEP;Zonage TLV post décret 22/12/2025\n75056;75;1. Zone tendue\n74056;74;2. Zone touristique et tendue\n23096;23;3. Non tendue\n`;
    const zonage = lireZonageCommunesCsv(csv);
    expect(zoneTendueLocative("75056", zonage)).toBe(true);
    expect(zoneTendueLocative("74056", zonage)).toBe(false);
    expect(zoneTendueLocative("23096", zonage)).toBe(false);
    expect(zoneTendueLocative("00000", zonage)).toBeNull();
  });
});
