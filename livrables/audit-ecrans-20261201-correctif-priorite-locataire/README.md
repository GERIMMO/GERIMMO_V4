# Lisibilité de la priorité sur l’accueil locataire

Sur le banc fictif, ouvrir une session locataire avec un rendez-vous à choisir. La première carte d’action s’affiche avant le premier défilement. Le titre a été mesuré à 15 px et l’explication à 14 px aux trois largeurs. Les deux textes s’affichent à 16 px après correction. Le lien d’action reste visible dans la fenêtre.

| Largeur | Avant | Après |
|---|---|---|
| 390 px | [Capture](priorite-avant-390.jpg) | [Capture](priorite-apres-390.jpg) |
| 768 px | [Capture](priorite-avant-768.jpg) | [Capture](priorite-apres-768.jpg) |
| 1440 px | [Capture](priorite-avant-1440.jpg) | [Capture](priorite-apres-1440.jpg) |

Les deux scénarios Playwright échouent sur la version auditée avec 15 px au lieu de 16 px pour l’intitulé. Ils réussissent ensuite à 390 et 1440 px, avec une assertion sur chacun des deux textes et sur la visibilité du lien d’action. Les tailles sont des dimensions de fenêtre dans Chromium.
