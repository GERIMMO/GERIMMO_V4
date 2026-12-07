/**
 * Thira, phase 5 (07/12/2026) : pendant la période de lancement gratuite, l'essai d'un espace ne se ferme plus
 * (migration 20261207300000, `org_ecriture_ouverte`). La règle de fin d'essai (lecture seule au lendemain de l'essai,
 * gel de la grille historique, réouverture du premier bien…) reste en place pour l'après-lancement : les tests qui la
 * prouvent se placent donc, DANS LEUR TRANSACTION ANNULÉE, dans l'après-lancement. La base de test n'est pas touchée
 * au-delà de la transaction ; le comportement pendant le lancement est prouvé par `tests/lancement-gratuit-base.test.ts`.
 *
 * À jouer avec un rôle qui a le droit d'écrire la table (superutilisateur de la base de test), avant de changer de rôle.
 */
export const SQL_LANCEMENT_TERMINE = "update public.lancement_gratuit set actif = false where singleton";
