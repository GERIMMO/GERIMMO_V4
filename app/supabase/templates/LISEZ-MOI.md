# Modèles d’e-mails d’authentification

Les parcours d’inscription, de récupération de mot de passe et d’invitation de Thira envoient leurs courriers depuis l’application avec Resend. Supabase fabrique les liens ; l’application les envoie avec son expéditeur habituel. Le changement d’adresse utilise encore le courrier de Supabase Auth.

## Parcours courant

L’inscription demande l’adresse e-mail et les informations proposées. Après ouverture du courrier, le destinataire confirme son adresse par un bouton, vérifie ses informations, accepte les conditions générales d’utilisation et de vente et choisit son mot de passe. Une invitation reprend ensuite sa page de réponse.

Les liens d’accès utilisent `/auth/confirm` avec `token_hash`, `type`, `email` et, si nécessaire, `next`. L’adresse est encodée dans le lien. L’ouverture seule affiche une page ; le bouton permet de continuer. Le lien peut être ouvert dans un autre navigateur.

Les anciens liens `token_hash` sans adresse demandent au destinataire de saisir celle qui a reçu le courrier. Les anciens retours `?code=` d’inscription ou de récupération demandent un nouveau lien depuis « Mot de passe oublié ». Le retour du changement d’adresse conserve sa compatibilité pour un compte déjà confirmé avant la demande.

## Modèles à installer dans Supabase

Même si l’application envoie ses propres courriers, conserver les trois modèles d’accès ci-dessous dans Supabase pour ses envois directs.

| Modèle Supabase | Fichier | Sujet |
|---|---|---|
| Confirm signup | `confirmation.html` | `Confirmez votre adresse — Thira` |
| Reset password | `recovery.html` | `Réinitialisation de votre mot de passe Thira` |
| Magic link | `magic_link.html` | `Votre lien de connexion — Thira` |
| Change email address | `email_change.html` | `Confirmez votre nouvelle adresse — Thira` |

Les trois premiers modèles lisent l’adresse du site dans `{{ .SiteURL }}` et utilisent `{{ .TokenHash }}` et `{{ .Email | urlquery }}` pour rejoindre le bouton de Thira. Pour la bascule de domaine, suivre l’ordre indiqué ci-dessous.

Le modèle **Change email address** conserve son lien `{{ .ConfirmationURL }}`. Supabase exige les deux confirmations quand le changement sécurisé est activé. Le premier retour affiche une indication pour ouvrir les deux courriers ; après le second, le retour PKCE ouvre « Mon compte » dans le navigateur qui a fait la demande. Le mot de passe et les informations déjà validées sont conservés. Dans un autre navigateur, la personne peut se reconnecter avec sa nouvelle adresse et son mot de passe existant.

Cette compatibilité nécessite la migration `20261016210000_retour_adresse_confirmee.sql` avant le code applicatif. Le modèle ne change pas, les courriers déjà envoyés gardent leur validité jusqu’à leur expiration. Les deux ordres de confirmation et le retour de session ont été vérifiés avec le rendu SMTP de GoTrue v2.197.0. Aucun écran de Thira ne demande actuellement de changement d’adresse.

## Réglages du projet

Dans le tableau de bord Supabase, rubrique Authentication :

- Désactiver **Allow new users to sign up**. Les créations de comptes de Thira passent par l’API d’administration et restent disponibles.
- Garder **Confirm email** activé, les utilisateurs anonymes désactivés et le changement d’adresse sécurisé activé.
- La configuration du 16/10 prévoit des codes e-mail de huit chiffres et une expiration de 3 600 secondes. Le texte des courriers dit « pour une durée limitée » afin de rester cohérent avec les réglages du projet.
- Conserver le SMTP personnalisé pour les courriers émis directement par Supabase, notamment le changement d’adresse.

## Bascule vers www.thirahome.fr

1. Attendre la publication du code de transition et vérifier que `https://www.thirahome.fr` sert le site.
2. Dans **Authentication → URL Configuration**, régler **Site URL** sur `https://www.thirahome.fr`, sans barre finale, et ajouter `https://www.thirahome.fr/**` aux **Redirect URLs**. Garder `https://www.gerimmo.app/**` pendant un mois pour les retours déjà émis. [Guide Supabase des adresses de retour](https://supabase.com/docs/guides/auth/redirect-urls)
3. Dans **Authentication → Emails**, recopier les modèles listés dans ce fichier. Préserver le réglage d’activation de chaque notification. Dans les réglages SMTP, remplacer seulement l’adresse d’expédition par `no-reply@thirahome.fr` (nom affiché : Thira) ; le domaine `thirahome.fr` est vérifié chez Resend depuis le 08/12/2026. L’application envoie ses propres courriers depuis `no-reply@thirahome.fr` depuis la publication du 08/12/2026 ; l’adresse de réponse reste celle de `RESEND_REPONDRE_A`.
4. Avec des comptes de recette, vérifier l’inscription, l’invitation, la récupération du mot de passe et les liens des notifications déjà actives. Le nouveau lien doit ouvrir le bon écran sur `www.thirahome.fr`. Tester aussi un ancien lien encore valable, en préservant son chemin et ses paramètres dans le renvoi.
5. Après un mois sans incident, retirer `https://www.gerimmo.app/**` des adresses de retour de Supabase en conservant les renvois publics.

Les courriers déjà envoyés conservent leurs liens et leur date d’expiration. Si un lien a expiré, demander un nouveau courrier. Le retour par code de confirmation d’un changement d’adresse peut demander une reconnexion après la bascule, car la session dépend du domaine. Les personnes connectées sur l’ancienne adresse se reconnectent une fois sur la nouvelle.

## Variables de l’application

- `NEXT_PUBLIC_SITE_URL` : origine des liens envoyés ; nécessaire à leur émission.
- `SUPABASE_SERVICE_ROLE_KEY` : génération administrative des liens.
- `RESEND_API_KEY` et `RESEND_EXPEDITEUR` : envoi des courriers par l’application, voir `.env.example`.

Les modèles ne chargent ni image ni style externe. Après installation, vérifier les sujets, le bouton et le retour dans l’application avec des comptes de recette.

## Notifications de sécurité préparées le 20 octobre

Les quatre modèles ci-dessous sont prêts à installer dans **Authentication → Emails → Security**.
Enregistrer les modèles dans Supabase en conservant l’état d’activation de chaque notification.
Le relevé du 20 octobre montre les quatre notifications désactivées. Aucun courrier réel n'a été envoyé pour ce contrôle.

| Notification | Fichier | Sujet |
|---|---|---|
| Password changed | `password_changed.html` | Votre mot de passe a été modifié — Thira |
| Email address changed | `email_address_changed.html` | Votre adresse de connexion a été modifiée — Thira |
| MFA method added | `mfa_method_added.html` | Une méthode de double authentification a été ajoutée — Thira |
| MFA method removed | `mfa_method_removed.html` | Une méthode de double authentification a été retirée — Thira |

Les boutons et liens de pied de page utilisent `{{ .SiteURL }}` pour ouvrir l’adresse configurée de Thira. Leurs liens ne portent ni jeton ni donnée personnelle.
Toute activation fera l’objet d’une décision distincte et d’un contrôle avec les seuls comptes d’essai autorisés.
L'identité juridique complète de l'expéditeur reste à compléter après fourniture des faits de l'éditeur.
