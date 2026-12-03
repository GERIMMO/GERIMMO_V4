// Préchargement réservé aux commandes de test. L’horloge avance au rythme normal.
// Les dates explicites et les chronomètres restent utilisables par les tests.
const jours = Number(process.env.GERIMMO_TEST_AVANCE_JOURS);
const decalage = jours * 86_400_000;
if (!Number.isSafeInteger(jours) || jours < 0 || !Number.isSafeInteger(decalage)) {
  throw new Error("GERIMMO_TEST_AVANCE_JOURS doit être un nombre entier positif ou nul.");
}

const DateReelle = globalThis.Date;
const maintenantReel = DateReelle.now.bind(DateReelle);
const maintenant = () => maintenantReel() + decalage;

const DateAvancee = function Date(...argumentsDate) {
  if (!new.target) return new DateReelle(maintenant()).toString();
  return Reflect.construct(DateReelle, argumentsDate.length ? argumentsDate : [maintenant()], new.target);
};
DateAvancee.prototype = DateReelle.prototype;
for (const methode of ["parse", "UTC"]) {
  Object.defineProperty(DateAvancee, methode, Object.getOwnPropertyDescriptor(DateReelle, methode));
}
Object.defineProperty(DateAvancee, "now", { value: maintenant, configurable: true, writable: true });
globalThis.Date = DateAvancee;
