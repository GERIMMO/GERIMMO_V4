// Préchargé par les suites Playwright locales. Aucun appel BAN de l'application
// de recette ou de production n'utilise ces données fictives.
const catalogue = [
  ["9 rue TEST Reprise", "75001", "Paris", "75101"],
  ["9 rue de l’Essai", "75011", "Paris", "75111"],
  ["12 rue du Téléphone", "69001", "Lyon", "69381"],
  ["1 rue de la République", "69003", "Lyon", "69383"],
  ["9 rue des Acacias", "69003", "Lyon", "69383"],
  ["9 rue du Test", "69003", "Lyon", "69383"],
];
const normaliser = valeur => valeur.toLocaleLowerCase("fr").replace(/[’']/g, " ").replace(/\s+/g, " ").trim();
const original = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const adresse = typeof input === "string" ? input : input.url ?? String(input);
  if (!adresse.startsWith("https://data.geopf.fr/geocodage/search?")) return original(input, init);

  const base = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321");
  if (base.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(base.hostname)) {
    throw new Error("Les adresses fictives sont réservées au banc Playwright local.");
  }
  const recherche = new URL(adresse).searchParams;
  const demande = normaliser(recherche.get("q") ?? "");
  const filtrePostal = recherche.get("postcode");
  const features = catalogue
    .filter(([name, postcode, city]) =>
      (!filtrePostal || postcode === filtrePostal) &&
      [name, `${name} ${city}`].some(valeur => normaliser(valeur) === demande),
    )
    .map(([name, postcode, city, citycode]) => ({
      type: "Feature",
      geometry: null,
      properties: { label: `${name} ${postcode} ${city}`, name, postcode, city, citycode, type: "housenumber" },
    }));
  return Response.json({ type: "FeatureCollection", features });
};
