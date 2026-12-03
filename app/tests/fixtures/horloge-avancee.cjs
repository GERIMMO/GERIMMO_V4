// Préchargement réservé aux commandes de test. L’horloge avance au rythme normal.
// Les dates explicites et les chronomètres restent utilisables par les tests.
const jours = Number(process.env.GERIMMO_TEST_AVANCE_JOURS);
const decalage = jours * 86_400_000;
if (!Number.isSafeInteger(jours) || jours < 0 || !Number.isSafeInteger(decalage)) {
  throw new Error("GERIMMO_TEST_AVANCE_JOURS doit être un nombre entier positif ou nul.");
}

const DateReelle = globalThis.Date;
const maintenant = () => DateReelle.now() + decalage;
globalThis.Date = new Proxy(DateReelle, {
  apply: () => new DateReelle(maintenant()).toString(),
  construct: (cible, argumentsDate, constructeur) => Reflect.construct(
    cible, argumentsDate.length ? argumentsDate : [maintenant()], constructeur,
  ),
  get: (cible, propriete) => propriete === "now" ? maintenant : Reflect.get(cible, propriete),
});
