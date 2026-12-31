/**
 * D46-B (lot « relais-alertes ») — place des trois migrations du lot dans le manifeste et dans la procédure de retour.
 *
 *  — le manifeste (`e2e/local/ordre-migrations.txt`) suit l'ordre de la PRODUCTION, pas celui des noms (en-tête de
 *    `e2e/local/preparer-base.sh`). Les migrations déjà appliquées en production avant ce lot (PR #189 : 820000 et
 *    821000 ; PR #190 : 830000, 720000, 730000 et 710000) y restent devant ; celles du lot (810000, 811000, 812000), qui
 *    le seront après, se suivent dans leur ordre, et seules les migrations des lots POSTÉRIEURS (16/10, lot
 *    « correctifs-base » : 850000, 851000) viennent après elles ;
 *  — la chaîne « Ordre complet si tout doit être défait » du LISEZ-MOI des retours (section « fuseau-suite », la seule
 *    qui donne la chaîne entière) donne les trois retours du lot dans l'ordre inverse du manifeste : 812000 (il modifie des
 *    fonctions des deux autres), 811000, puis 810000 ; seuls les retours des lots postérieurs les précèdent.
 *
 * Sans base.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const LOT = [
  "20261014810000_relais_alerte_quotidienne.sql",
  "20261014811000_relais_urgences_immediates.sql",
  "20261014812000_relais_urgences_passage_frequent.sql",
];
/** Lots postérieurs, qui passent en production après celui-ci (16/10, lot « correctifs-base »), dans l'ordre du manifeste. */
const POSTERIEURES = [
  // Lot invitation-artisan (décision du 15/10), puis correctifs du tour final (16/10), en ajout.
  "20261014840000_invitation_artisan_proprietaire.sql",
  "20261014841000_metiers_zones_sans_proprietaire.sql",
  "20261014842000_artisans_colonnes_internes.sql",
  "20261014843000_liste_noire_locale_relation_prealable.sql",
  "20261014844000_invitation_artisan_budget_distinct.sql",
  "20261014845000_invitation_artisan_soi_meme.sql",
  "20261014846000_invitation_artisan_annulation_suspendue.sql",
  "20261014847000_invitation_artisan_echeance_jour_paris.sql",
  "20261014848000_carnet_artisans_bien.sql",
  "20261014849000_liste_noire_levee_sans_rattachement.sql",
  "20261014850000_retention_registres_relais_ia.sql",
  "20261014851000_jour_de_paris_restitution_depot.sql",
];
/** Mission du 16/10 : ajout après la chaîne déjà publiée ; aucun réordonnancement historique. */
const MISSION_OCTOBRE = [
  "20261016110000_devis_pdf_versions_alerte.sql",
  "20261016110100_rdv_relance_accuse_agenda.sql",
  "20261016150000_confirmation_auth.sql",
  "20261016172453_traversee_lecture_seule.sql",
  "20261016180000_relais_retention_sentinelle.sql",
  "20261016190000_relance_report_reprise_sans_envoi.sql",
  "20261016200000_jour_paris_complements.sql",
  "20261016210000_retour_adresse_confirmee.sql",
  "20261017180829_supervision_finances.sql",
  "20261018061548_supervision_complete.sql",
  "20261018071556_supervision_index_relations.sql",
  "20261018085521_circuit_signature_bail.sql",
  "20261018100243_prestataire_signature_bail.sql",
  "20261018143644_certificat_commun_zoho.sql",
  "20261018185515_signatures_documents_budget.sql",
  "20261018193308_signature_devis_accord_client.sql",
  "20261018231827_abonnement_jour_paris.sql",
  // Lot M2 de l'audit du 19/10 : la table liste_attente (créée hors dépôt le 29/09) entre au dépôt et se borne.
  "20261019120000_liste_attente_bornee.sql",
  "20261019120500_relance_abonnement_periodicite.sql",
  "20261019121000_droits_anon_contact_articles_et_prospects.sql",
  // M16 (audit du 19/10) : les demandes de contact du site vitrine comptées dans l'e-mail de 5 h.
  "20261019122000_relais_point_demandes_contact.sql",
  // 19/10, lot « pages légales » : clés des prestataires dans supervision_identite.
  "20261019123000_identite_editeur_prestataires.sql",
  // Audit du 19/10, lot B5 : sort du devis signé et jour de Paris des devis.
  "20261019124000_devis_signes_sort_et_jour_de_paris.sql",
  "20261020010000_abonnement_client_service.sql",
  "20261020011000_session_origine_verifiee.sql",
  "20261020020000_stripe_reprises_durables.sql",
  "20261020030000_stockage_gabarits_roles.sql",
  "20261020011556_signature_preparation_abandon.sql",
  "20261020083058_signature_suivi_reprises_relances.sql",
  "20261020084651_depots_directs_temporaires.sql",
  // 20/10, décision du dirigeant : liste d'attente des agences de gestion (distincte de liste_attente du 29/09).
  "20261020120000_liste_attente_agences.sql",
  "20261021133650_relais_point_agences.sql",
  "20261021140836_ouverture_activite_artisan.sql",
  "20261021175930_nettoyage_initial_comptes.sql",
  "20261022210326_reglage_blocage_souscription_identite.sql",
  "20261022213731_conservation_preuves_et_invitations.sql",
  // Audit du 23/10, A03 : les deux agrégats de charges contrôlent aussi le portefeuille de l'agent restreint.
  "20261023161500_charges_agregats_portefeuille.sql",
  // 23/10, défauts A01 et A02 de la facturation : une intention de souscription par organisation, trace des hausses.
  "20261023162446_souscription_unique_et_trace_hausse.sql",
  // 23/10, décision du dirigeant : le réseau d'artisans suit la zone et les métiers choisis par l'artisan.
  "20261023180000_reseau_zone_choisie_par_artisan.sql",
  // Relecture adverse du 23/10 : le locataire lit ses annonces au jour de Paris, comme la fiche agence du bien.
  "20261023184512_annonces_locataire_jour_paris.sql",
  // 23/10, PR #242 (Codex) : inventaire global des souscriptions Stripe, appliquée en production APRÈS 184512
  // (chantier 40026422737, 21 h 23 UTC) : l'ordre du manifeste suit celui de la production, pas l'horodatage.
  "20261023164629_stripe_inventaire_global.sql",
  // 24/10, plan de conformité (lot 1A, R12) : versions archivées des conditions, document des acceptations, archive des comptes.
  "20261024090000_versions_conditions_et_archives_comptes.sql",
  // 24/10, plan de conformité (lot 1A, R10 et R19) : artisans classés par note à partir de trois évaluations ;
  // non-reconduction faute d'accord à une version substantielle des conditions.
  "20261024100000_acceptation_conditions_et_classement_artisans.sql",
  // 24/10, plan de conformité (lots 1B et 1C) : vente au consommateur (rétractation, confirmation, résiliation) et impayé.
  "20261024110000_vente_et_impaye.sql",
  // 24/10, plan de conformité (lot 1D, décision du 23/10) : la caution confirme son mobile, l'état des lieux sa visite sur place.
  "20261024120000_signature_caution_mobile_et_edl_sur_place.sql",
  // 24/10, plan de conformité (lot 1E, R14, R15, R49, R51) : fermeture des comptes, inactivité, export complet.
  "20261024130000_fermeture_comptes.sql",
  // 24/10, plan de conformité (lot 2, lot 1F, alertes et gel du lot 1E) : conservation et prospection.
  "20261024140000_conservation_et_prospection.sql",
  // 24/10, intégration des textes de la V1 : la règle d'inactivité (compte:inactif) s'active avec la V1 des conditions.
  "20261024150000_activation_inactivite_v1.sql",
  "20261024105901_reglages_conservation_superadmin.sql",
  "20261025192344_mois_offerts_superadmin.sql",
  "20261026090335_rappels_loyers_proprietaire.sql",
  "20261026110449_reception_loyer_idempotence_durable.sql",
  "20261026213652_qualifications_diagnostics_lot.sql",
  "20261026214857_qualification_diagnostic_annee_installation.sql",
  "20261026232941_pieces_attendues_bail.sql",
  // 27/10, audit de la PR #264 (LAT-01) : l'alerte d'impayé suit les encaissements.
  "20261027100000_alerte_impaye_suit_encaissements.sql",
  // Audit de la PR #264, FL-01 (27/10) : l'incident ouvert par le gérant ne se rattache qu'au bail choisi ou au seul bail en cours.
  "20261027100100_incident_gerant_bail_explicite.sql",
  // 27/10, audit de la refonte #264 (diagnostics) : validité réglementaire du DPE, rapport déjà rangé, rapports à renouveler.
  "20261027100200_diagnostics_validite_dpe_et_rapports.sql",
  // 27/10, audit #264 (création du bail) : l'assurance du locataire suit l'activation ; libellé de l'étape « Le bail ».
  "20261027100300_bail_assurance_activation_et_libelle_colocation.sql",
  // 27/10, audit #264 (CB-16) : « N baux en cours » dans le parcours de démarrage.
  "20261027100500_parcours_demarrage_pluriel_baux.sql",
  "20261028125513_historique_incidents_bail_termine.sql",
  "20261028143628_loyers_confirmation_consentements.sql",
  "20261028143633_profils_fiscaux_detenteurs.sql",
  "20261028143735_patrimoine_consommations_releves.sql",
  "20261028145948_assistant_prive_et_usages_ia.sql",
  "20261028150004_recommandes_ar24_durables.sql",
  "20261028154615_factures_fourniture_journal_atomique.sql",
  "20261028155855_regularisations_depuis_fournitures.sql",
  "20261028161204_indexes_patrimoine_consommations.sql",
  "20261028161755_gardes_abonnement_patrimoine.sql",
  "20261028161844_dependances_suppression_bail.sql",
  "20261028171201_historique_contrats_fourniture.sql",
  "20261029094312_ar24_consentements_portefeuille_agent.sql",
  "20261029094905_consommations_portefeuille_immeuble.sql",
  "20261029115616_tarifs_plancher_490.sql",
  "20261101152354_echeanciers_charges_suivi.sql",
  "20261101154004_classement_biens_incidents_simples.sql",
  "20261101161444_incidents_parties_communes.sql",
  "20261101190943_echanges_intervention_partages.sql",
  "20261101201608_interventions_parties_communes.sql",
  "20261102224000_plan_apurement.sql",
  "20261105141000_coordonnees_courriers_ouverture.sql",
  "20261105201338_fiche_lot_rattachements.sql",
  "20261105210810_avis_decompte_locataire.sql",
  "20261106090000_partage_repartition_facture.sql",
  "20261107193000_reouverture_repartition_fourniture.sql",
  "20261108090000_suivi_releves_facture.sql",
  "20261108100000_factures_automatiques.sql",
  "20261108113000_gardes_factures_publication.sql",
  // Lots V1 puis correction bornée de la supervision ; historique conservé.
  "20261109202743_file_factures_fiable.sql",
  "20261109202744_courriels_durables.sql",
  "20261109210237_reprise_courriels_ponctuels.sql",
  "20261109212416_finalisation_metier_courriels.sql",
  "20261109215935_perimetre_pilote_courriels.sql",
  "20261109222550_acces_notifications_pilote.sql",
  "20261110052302_securisation_pilote_notifications.sql",
  "20261110181422_supervision_v1_lecture_bornee.sql",
  "20261111151500_abonnement_unique_fondateurs.sql",
  "20261112120000_validite_piece_artisan.sql",
  "20261112120100_activation_bail_papier.sql",
  "20261112120200_exclusivite_document_bail.sql",
  "20261112120300_conge_ajuste_dernier_terme_et_depot_au_centime.sql",
  "20261112120400_cle_date_effet_et_tantiemes.sql",
  "20261112120500_organisation_portail_limite.sql",
  "20261112195752_relances_apres_decompte.sql",
  "20261112200752_ecritures_batiment_source.sql",
  "20261112202241_fermer_fiche_interne_apres_bascule.sql",
  "20261112203213_confirmation_proprietaire_repartition.sql",
  "20261113014836_journal_contre_ecriture_bien_source.sql",
  "20261113015540_historique_rectifications_quittances.sql",
  "20261113021755_prevenir_double_creation_bien.sql",
  "20261113022327_session_active_stockage_prive.sql",
  "20261113022742_session_active_api.sql",
  "20261113032825_siren_societe_bailleur.sql",
  "20261113041455_historique_bail_brouillon.sql",
  "20261113113325_remplacement_compteur_mesure.sql",
  "20261113141000_representation_bail_sci.sql",
  "20261113143200_index_pouvoir_bail.sql",
  "20261113200000_premiere_facture_abonnement.sql",
  "20261113200500_courriel_reconduction.sql",
  "20261114001320_ouverture_souscriptions_payantes.sql",
  "20261114090412_phase_editoriale_marketing.sql",
  "20261114210623_reprise_contrats_et_facebook.sql",
  "20261115081330_preuves_contrat_et_facebook.sql",
  "20261115094646_essai_deux_mois_permanent.sql",
  "20261115095339_revision_affiche_marketing.sql",
  "20261115130412_cloture_audit_contrats_marketing.sql",
  "20261116035047_disponibilites_et_droits_rendez_vous.sql",
  "20261116041536_numeros_factures_emises_intervention.sql",
  "20261116083100_demarrage_encaissement.sql",
  "20261116083200_gestion_collaborateurs_agence.sql",
  "20261116084000_destinataire_facture_sci.sql",
  "20261116141850_droits_incidents_apres_depart_colocataire.sql",
  "20261116141945_adhesions_ecriture_par_actions.sql",
  "20261116201034_courriers_incidents_abonnement.sql",
  "20261116201223_alertes_direction_et_reports.sql",
  "20261116201423_avis_essai_et_inactivite.sql",
  "20261117092314_import_parc_identite_bien.sql",
  "20261117094310_blocage_sessions_compte.sql",
  "20261117095320_renvoi_invitation_artisan_confirme.sql",
  "20261118093000_inscription_proprietaire_progressive.sql",
  "20261119085820_inscription_societe_et_representant.sql",
  "20261119142934_securite_provenance_fichiers.sql",
  "20261119143935_imposer_second_facteur_actif.sql",
  "20261119143952_inscription_prenom_representant.sql",
  "20261119145246_verifier_provenance_photos_artisan.sql",
  // Corrections SCI-2 et SCI-3 de l'audit du 19/11 (après la PR #347).
  "20261119200000_email_partage_societe_gerant.sql",
  "20261119200100_coordonnees_fiche_societe.sql",
  "20261119200200_quittance_representant_societe.sql",
  "20261119200300_recherche_email_par_nature.sql",
  // Décision B du dirigeant du 20/11 : un bail déjà en cours s'active par son contrat signé.
  "20261120190000_bail_deja_en_cours.sql",
  // Date de bascule (20/11) : un bail repris en cours ne réclame pas les loyers d'avant son arrivée sur Gerimmo.
  "20261120200000_loyers_suivis_depuis.sql",
  // Décisions 2B et 3A du 22/11 : DPE classé G en alerte, plus d'alerte d'état des lieux d'entrée pour un bail repris.
  "20261122090000_bail_repris_dpe_g_et_edl_entree.sql",
  // 22/11 : les inscriptions (espaces de propriétaires) dans l'e-mail de 5 h du relais.
  "20261122100000_relais_point_inscriptions.sql",
  // 22/11, audit palier 1 (P0-02) : le décompte de sortie retranche ce qui a été reçu par un échéancier de charges.
  "20261122110000_decompte_sortie_echeancier_charges.sql",
  // 22/11, mission palier 1 : l'interrupteur « IA activée / désactivée » (les deux gardes rendent « desactive »).
  "20261122120000_interrupteur_ia.sql",
  // 22/11, audit palier 1 (P1-01) : le lien de confirmation du mobile envoyé au garant est admis parmi les e-mails.
  "20261122130000_lien_garant_admis.sql",
  // 22/11, audit palier 1 (P1-04) : le gestionnaire corrige l'urgence d'un incident, motif tracé au fil du dossier.
  "20261122140000_incident_urgence_corrigee.sql",
  // 22/11, audit palier 1 (P1-07) : la supervision examine (accès tracé) et retire une évaluation d'artisan contestée.
  "20261122150000_evaluation_contestee.sql",
  // 22/11, audit palier 1 (P1-06) : le locataire lit l'état des signatures électroniques où il est signataire (lecture seule).
  "20261122160000_signatures_electroniques_locataire.sql",
  // 22/11, audit palier 1 (P1-03) : le gestionnaire refuse une facture d'artisan avec un motif, l'artisan en dépose une autre.
  "20261122170000_facture_artisan_refus.sql",
  // 22/11, audit palier 1 (P1-05) : un nouveau message de la discussion d'une intervention est signalé (marqueur de
  // lecture par compte, alerte du gestionnaire). Aucun e-mail.
  "20261122180000_echanges_intervention_non_lus.sql",
  // 22/11, audit palier 1 (P1-14) : l'avenant signé s'enregistre et modifie le loyer et les charges du bail, à partir
  // du premier loyer non encore appelé.
  "20261122190000_avenants_bail.sql",
  "20261122200000_envois_automatiques_reglage.sql",
  "20261122210000_decision_artisan_notifiee.sql",
  // 22/11, audit palier 1 (P1-19) : la déclaration d'incident depuis la fiche du bien reçoit la catégorie et l'urgence.
  "20261122220000_incident_bien_categorie_urgence.sql",
  // 22/11, audit palier 1 (P0-03) : un poste de charges « récupérable » par proposition doit être confirmé avant la validation.
  "20261122230000_charges_proposees_a_confirmer.sql",
  // 22/11, audit palier 1 (P2-02) : le locataire indique ses disponibilités dès le signalement d'un incident.
  "20261122233000_disponibilites_locataire_incident.sql",
  // 22/11, audit palier 1 (P2-01) : la photo d'un élément d'état des lieux est un document du même espace.
  "20261122234000_edl_photos_par_element.sql",
  "20261122235000_devis_garantie_annoncee.sql",
  "20261122235500_artisan_absences_semaine_type.sql",
  // 22/11, audit palier 1 (P2-04) : relance d'une facture par l'artisan, rendez-vous manqué consigné.
  "20261122235800_artisan_relance_facture_rdv_manque.sql",
  // 22/11, audit palier 1 (P2-04) : les lignes de devis que l'artisan garde pour les reprendre.
  "20261122235900_artisan_lignes_devis.sql",
  // 22/11, audit palier 1 (P2-05) : un loyer pointé à partir d'une ligne de relevé de banque.
  "20261122235950_pointage_loyer_releve.sql",
  // 22/11, audit palier 1 (P2-08) : droits de table sans politique retirés, exception de la vue du portail consignée.
  "20261122235959_menage_droits_sans_politique.sql",
  // 23/11, audit palier 1 (P2-09) : plafond et abattement du micro-foncier sortis du code (réglage du superviseur).
  "20261123090000_reperes_fiscaux_reglage.sql",
  // 23/11, phase 3 de la mission palier 1 (lot 42, C77) : la première mensualité d'une régularisation étalée tombe au moins un
  // mois après l'émission.
  "20261123150000_regularisation_premiere_mensualite.sql",
  // 23/11, phase 3 de la mission palier 1 (reprise du lot 40, C30) : le refus d'activer un contrat individuel sans plafond nomme
  // le « loyer maximal applicable au logement entier », comme l'écran et le contrat.
  "20261123170000_contrat_individuel_message_plafond.sql",
  // 24/11, décisions du dirigeant (lot D2, Q23 et Q43) : la révision du loyer d'une année est refusée passé un an après sa date
  // de révision ; le loyer révisé s'applique au premier terme qui suit la demande.
  "20261124100000_revision_loyer_delai_et_premier_terme.sql",
  // 24/11, décisions du dirigeant (lot D1, reprise) : origine d'un article du Journal (Q13, la mention « Rédigé avec l'aide de
  // l'IA » ne s'affiche que pour l'origine « ia ») ; motif du retrait d'une note lu par son seul auteur (Q20).
  "20261124110000_publications_origine.sql",
  "20261124120000_motif_retrait_reserve_a_l_auteur.sql",
  // 24/11, décisions du dirigeant (lot D2, reprise après relecture) : une révision non faite n'est plus rattrapée l'année
  // suivante (calcul sur un an, indice de l'année précédente exigé) ; terme rattrapé après un avenant ; demande antidatée ;
  // bail terminé ; le locataire lit les révisions de son bail.
  "20261124130000_revision_loyer_reprise_d2.sql",
  // 24/11, décisions du dirigeant (lot D1, seconde reprise, C1) : l'export complet d'un espace retrouve la table des notes
  // d'artisans (droit de lecture par colonne), sans le motif du retrait.
  "20261124140000_export_droits_par_colonne.sql",
  // 24/11, décisions du dirigeant (lot D2, seconde reprise après relecture) : année non faite reconnue à l'année de bail,
  // indices invraisemblables et indice de la révision suivante refusés, terme appelé en retard autour d'un avenant.
  "20261124150000_revision_loyer_seconde_reprise_d2.sql",
  // 24/11, décisions du dirigeant (lot D2, troisième reprise après relecture) : l'indice attendu est celui de l'échéance
  // (ni celui de la révision suivante, ni un plus ancien) ; bail repris révisé ailleurs l'an dernier : indice du bail en référence.
  "20261124170000_revision_loyer_troisieme_reprise_d2.sql",
  // 24/11, décisions du dirigeant (lot D3, Q46) : type de document « notice_information », la notice déposée par le bailleur.
  "20261124180000_notice_information_deposee.sql",
  // 24/11, décisions du dirigeant (lot D3, Q38) : la source du contrôle des repères fiscaux, enregistrée avec sa date.
  "20261124190000_reperes_fiscaux_source.sql",
  // 24/11, reprise du lot D3 (B1, Q49) : garde-fou sur la pièce d'une retenue (même espace, lisible par l'appelant, pas le dossier d'un autre bail).
  "20261124200000_justificatif_retenue_piece_existante.sql",
  // 24/11, reprise du lot D3 (M2, Q38) : l'ancien réglage des repères fiscaux vide la source au lieu de garder celle d'avant.
  "20261124210000_reperes_fiscaux_ancien_reglage_sans_source.sql",
  // 24/11, seconde reprise du lot D3 (Q49) : la pièce d'une retenue ne vient pas du dossier d'une autre personne, d'un autre bail ou d'un autre logement ; une pièce purgée se remplace.
  "20261124220000_justificatif_retenue_dossier_du_bail.sql",
  // 24/11, seconde reprise du lot D3 (Q38) : le journal de l'ancien réglage des repères fiscaux dit quelle source il a effacée.
  "20261124230000_reperes_fiscaux_ancien_reglage_journal_source.sql",
  // 25/11, textes officiels, lot T1 (congés) : date limite du congé du bailleur comptée jusqu'au dernier jour du bail, préavis
  // d'un mois en zone tendue seulement s'il est demandé, reprise refusée à une société non familiale (location nue).
  "20261125101500_conge_textes_officiels_t1.sql",
  // 24/11, textes officiels, lot T4 (R31-A1) : factures d'abonnement conservées dix ans (loi n° 2026-534, article 36).
  "20261125103000_factures_conservation_dix_ans.sql",
  // 24/11, textes officiels, lot T4 : le courrier d'impayé part aussi pour un contrat conclu sous la version du 24/11/2026 des conditions.
  "20261125104000_courrier_impaye_conditions_du_24_novembre.sql",
  // 24/11, lot T4, seconde reprise (T4R-01) : l'archive d'un compte fermé attend la suppression de la fiche du client chez le prestataire de paiement.
  "20261125105000_archive_compte_apres_client_stripe.sql",
  // 24/11, lot D7 et textes T4, seconde reprise (T4R-02 à T4R-04) : type de vendeur choisi ; vente aux particuliers sans médiateur décidée à part, datée.
  "20261125106000_type_vendeur_et_vente_sans_mediateur.sql",
  // 24/11, décisions du dirigeant, lot D4 (Q37, Q24) : cinquième envoi automatique (relance d'une demande de report) avec son interrupteur fermé ; relance de loyer à la main admise sous l'interrupteur de la relance.
  "20261125110000_relance_report_rdv_et_relance_a_la_main.sql",
  // 25/11, textes officiels, lot T3 : complément de charges d'un exercice de plus de trois ans plus refusé comme « prescrit »
  // (l'application avertit et fait confirmer) ; terme d'un bail commencé un 29 février (reprise T1R-2).
  "20261125111000_textes_officiels_t3.sql",
  // 24/11, décisions du dirigeant, lot D5 (Q21) : ancien parcours « télécharger, signer, redéposer » retiré ; les trois fonctions qui y écrivaient ne sont plus appelables par un compte connecté (rien n'est supprimé).
  "20261125140000_ancien_parcours_signature_manuelle_droits_retires.sql",
  // 24/11, lot D4 (reprise, relecture D4R-01 et D4R-03) : l'accord d'un compte aux conditions clients exige une version archivée ; la relance de loyer à la main n'est jamais reprise d'elle-même.
  "20261125150000_accord_conditions_version_archivee.sql",
  // 25/11, reprise du lot T3 (T3R-1) : la confirmation d'un complément de charges d'un exercice de plus de trois ans est
  // exigée par la base (`p_exercice_ancien`, seconde signature des deux fonctions et de leurs enveloppes).
  "20261125151000_textes_t3_reprise_exercice_ancien.sql",
  // 25/11, décision du dirigeant du 24/11 : case « mariés ou pacsés » au bail (colonne de `baux`) ; pas de fin de solidarité à
  // six mois au départ de l'un des époux ou partenaires de PACS (`enregistrer_depart_colocataire`).
  "20261125152000_bail_locataires_epoux_pacses.sql",
  // 25/11, relecture de la fusion (A-01) : sur un bail coché « mariés ou pacsés », la fin de solidarité vide ne vaut que pour
  // les deux personnes présentes à la signature ; troisième locataire refusé au brouillon coché, activation à deux exactement.
  "20261125153000_bail_epoux_pacses_personnes_a_la_signature.sql",
  // 25/11, reprise de la relecture de la fusion (X-01) : la marque « entrée après la signature » est remise à faux, à la sortie
  // du brouillon, pour les personnes présentes à cette signature (« Corriger » puis nouveau bail signé).
  "20261125154000_bail_epoux_pacses_marque_a_la_nouvelle_signature.sql",
];
/** Appliquées en production avant ce lot, dans cet ordre (messages des PR #189 et #190). */
const DEJA_EN_PRODUCTION = [
  "20261014820000_jour_de_paris_depot_et_journal.sql",
  "20261014821000_jour_de_paris_irl_terme_charges_rapports.sql",
  "20261014830000_relances_invitations_locataires.sql",
  "20261014720000_recherche_reference_supervision.sql",
  "20261014730000_plafond_appels_ia.sql",
  "20261014710000_artisan_avoir_facture_externe.sql",
];

const manifeste = () => readFileSync("e2e/local/ordre-migrations.txt", "utf8").trim().split(/\r?\n/);

describe("lot relais-alertes — manifeste et procédure de retour (sans base)", () => {
  it("les trois migrations du lot se suivent dans leur ordre, une seule fois chacune ; seules celles des lots postérieurs les suivent", () => {
    const lignes = manifeste();
    for (const nom of LOT) expect(lignes.filter((l) => l === nom), nom).toHaveLength(1);
    const premiere = lignes.indexOf(LOT[0]);
    expect(lignes.slice(premiere, premiere + LOT.length)).toEqual(LOT);
    expect(lignes.slice(premiere + LOT.length)).toEqual([
      ...POSTERIEURES, ...MISSION_OCTOBRE,
      "20261127210000_reprise_essai_premier_bien.sql",
      "20261128053102_etat_des_lieux_archive_locataire.sql",
      "20261129102500_mois_versement_caf.sql",
      "20261129120000_lmnp_registre_immobilisations.sql",
      "20261129130000_identite_prestataire_ademe.sql",
      "20261129140000_diagnostic_numero_dpe.sql",
      "20261129210823_depart_locataire_par_bail.sql",
      "20261130120000_lmnp_convention_jours.sql",
      "20261130130000_quittancement_mois_baux_termines.sql",
      "20261130140000_garde_fous_audit_gestes.sql",
      "20261130150000_plan_apurement_titulaire.sql",
      "20261201195435_compteur_photos_locataire.sql",
      // 03/12, audit Codex du 02/12 (en marge de PA-EDL-02) : relevés et clés d'un état des lieux rangés sous son espace.
      "20261203100000_edl_compteurs_cles_meme_espace.sql",
      // Audit Codex du 02/12 (LA-01), « corrige tout » du 03/12 : textes du congé écrits en base.
      "20261203110000_textes_conge_modes_et_motifs.sql",
      "20261203123000_rattachements_documents_agent.sql",
      "20261203124000_decomptes_depart_locataire.sql",
      "20261203132000_revision_forfait_charges.sql",
      // Audit des écrans du 05/12 : mois en français dans l'historique du lot (n° 35), invitation acceptée après la fin
      // du bail (L-06, L-13), puis le bloc « Votre colocation » du locataire (L-01).
      "20261205120000_mois_en_francais_historique_du_lot.sql",
      "20261205160000_invitation_apres_fin_de_bail.sql",
      "20261205170000_ma_colocation_locataire.sql",
      "20261206200000_services_payants_reglage.sql",
      "20261207100000_garde_fous_courriels_fichiers.sql",
      "20261207200000_activite_console.sql",
      "20261207300000_lancement_gratuit.sql",
      "20261207400000_journal_thira.sql",
      "20261209100000_quittancement_mois_calcul_unique.sql",
      "20261210151703_rapprochements_bancaires.sql",
      "20261210152945_echeances_emprunt.sql",
      "20261210154105_associes_sci_par_exercice.sql",
      "20261210161144_livre_comptable.sql",
      "20261210162510_dossier_comptable_fiscal.sql",
      "20261210170945_compta_sorties_immobilisations.sql",
      "20261210172529_sci_droits_et_cessions.sql",
      "20261210173359_compta_fonds_mandants.sql",
      "20261210174634_compta_annexes_cvae_capital.sql",
      "20261210181246_compta_millesimes_historiques.sql",
      "20261210191027_compta_payeurs_incidents.sql",
      "20261215115515_marketing_promotions_thira.sql",
      "20261218220000_socle_evenements.sql",
      "20261219232435_socle_etats_journal.sql",
      "20261220170247_socle_imputations_loyer.sql",
      "20261220184030_socle_archives_loyer.sql",
      "20261221061722_socle_signatures_bail.sql",
      "20261221063453_socle_activation_bail.sql",
      "20261221071326_socle_suivi_plan.sql",
      "20261221103017_socle_decompte_charges.sql",
      "20261221110906_socle_entree_logement.sql",
      "20261221130637_socle_notifications_conge.sql",
      "20261221133554_socle_sortie_logement.sql",
      "20261221141352_socle_restitution_depot.sql",
      "20261221142720_socle_cycles_occupation.sql",
      "20261221150606_socle_contrat_intervention.sql",
      "20261221152003_socle_signalements.sql",
      "20261221154903_socle_suivi_incidents.sql",
      "20261221160232_socle_choix_artisan.sql",
      "20261221161629_socle_demarrage_intervention.sql",
      "20261221161647_socle_suivi_missions.sql",
      "20261221162926_socle_factures_missions.sql",
      "20261221164346_socle_reservations.sql",
      "20261221165643_socle_reports.sql",
      "20261221170924_socle_rappels_planning.sql",
      "20261222075349_socle_disponibilites_croisees.sql",
      "20261222081814_socle_arbitrages_planning.sql",
      "20261222082942_socle_agendas_interventions.sql",
      "20261222092022_socle_pieces_interventions.sql",
      "20261222122004_socle_clotures_incidents.sql",
      "20261222123146_socle_reexamen_imputation.sql",
      "20261222135405_socle_echanges_travaux.sql",
      "20261222135428_socle_receptions_travaux.sql",
      "20261222140933_socle_reponses_travaux.sql",
      "20261222142725_socle_reperes_garanties.sql",
      "20261222144429_socle_alertes_attestations.sql",
      "20261222145115_socle_continuite_missions.sql",
      "20261222151631_socle_absence_consultation.sql",
      "20261223051506_socle_seuil_delegation.sql",
      "20261223133441_socle_decisions_irl.sql",
      "20261223150840_socle_rappels_service.sql",
      "20261224112534_socle_brouillons_factures.sql",
      "20261224212507_socle_avis_missions.sql",
      "20261225101128_socle_exclusions_artisans.sql",
      "20261225165655_socle_contrat_visites.sql",
      "20261225165721_socle_reservations_visites.sql",
      "20261226124149_socle_visibilite_inscription.sql",
      "20261226145505_socle_entretiens_personnels.sql",
      "20261227174000_refus_tiers_bail_couple.sql",
      "20261228175510_socle_livre_fiscal.sql",
      "20261228235347_socle_livraison_sci.sql",
      "20261229152136_socle_projection_offres.sql",
      "20261229172050_socle_acces_visites.sql",
      "20261229191301_socle_projections_candidatures.sql",
      "20261230002608_socle_echeances_candidatures.sql",
      "20261229090437_socle_controle_siret_justificatifs.sql",
      "20261229090447_accord_devis_signature_fermee.sql",
      "20261229091955_accord_devis_prestataire_indisponible.sql",
      "20261229200325_zone_tendue_commune_bail.sql",
      "20261229200326_attestation_demandee_ferme_alerte.sql",
      "20261230164000_nature_lots_et_annexes.sql",
      "20261230165000_cles_charges_et_contrats_compteurs.sql",
      "20261231080000_bail_historique_locataire_reinvite.sql",
      "20261231084627_cle_generale_repartition_fourniture.sql",
    ]);
  });

  it("les migrations déjà appliquées en production (820000, 821000, puis celles de la PR #190) restent devant celles du lot", () => {
    const lignes = manifeste();
    const premiere = lignes.indexOf(LOT[0]);
    const positions = DEJA_EN_PRODUCTION.map((nom) => {
      const i = lignes.indexOf(nom);
      expect(i, `${nom} : absente du manifeste`).toBeGreaterThanOrEqual(0);
      expect(i, `${nom} : placée après ${LOT[0]}`).toBeLessThan(premiere);
      return i;
    });
    expect(positions, "ordre de la production").toEqual([...positions].sort((a, b) => a - b));
  });

  it("le LISEZ-MOI ne donne qu'une chaîne complète : les retours des lots postérieurs, puis 812000, 811000 et 810000", () => {
    const lisezMoi = readFileSync("supabase/retours-arriere/LISEZ-MOI.md", "utf8");
    const chaines = [...lisezMoi.matchAll(/Ordre complet si tout doit être défait :([\s\S]*?)puis `500000`/g)];
    expect(chaines, "une seule chaîne complète").toHaveLength(1);
    const codes = [...chaines[0][1].matchAll(/`(\d{6})`/g)].map((m) => m[1]);
    // Devant le lot : les seuls lots postérieurs qui citent la fonction du jour, dans l'ordre inverse du manifeste. Les
    // migrations de l'invitation d'artisan (840000 à 849000) n'entrent pas dans cette chaîne : aucune ne cite
    // aujourdhui_paris() (847000 ne la nomme que dans un commentaire et calcule le jour de Paris dans l'expression même).
    const avant = POSTERIEURES.filter((nom) => !/^2026101484\d{4}_/.test(nom)).map((nom) => nom.slice(8, 14)).reverse();
    expect(codes.slice(0, avant.length)).toEqual(avant);
    expect(codes.slice(avant.length, avant.length + 3)).toEqual(["812000", "811000", "810000"]);
    // Les retours du lot précèdent ceux des migrations appliquées avant lui en production.
    for (const code of ["710000", "730000", "830000", "821000", "820000", "610000"]) expect(codes.indexOf(code), code).toBeGreaterThan(avant.length + 2);
  });
});
