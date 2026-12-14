# JOURNAL — mission palier 1

Cinq lignes par lot, en français simple : ce qui a été fait, ce qui a été vérifié, ce qui reste.

## 22/11/2026 — Mise en place et phase 1 (audit), première version

- **Fait** : production gelée (la publication du lot #357 est arrêtée, rien n'a changé en ligne) ; point de départ marqué par deux branches repères ; branche de travail créée ; audit en huit volets, sans rien modifier.
- **Vérifié** : contrôle automatique complet vert sur la version de départ ; cloisonnement des 227 tables prouvé par requête ; avis de sécurité de la base de production lus ; chaque constat de l'audit porte son niveau de preuve.
- **Résultat** : `AUDIT.md` (état des modules, écarts juridiques, écart avec les références, dépendance à l'IA, plan fermé P0/P1/P2), `QUESTIONS.md` (14 points), `JURISTE.md`, huit relevés détaillés dans `audit-palier-1/`.
- **Limite** : les sites officiels sont refusés par mon réseau ; aucun point juridique n'est noté « conforme » ; une seconde lecture, textes ouverts, est nécessaire.
- **Reste** : votre accord pour ouvrir les sites officiels (Q5) et pour la copie de base de la préproduction (Q1) ; puis la phase 2, dans l'ordre P0, interrupteur IA, P1, P2.

## 22/11/2026 — Lot 1 : décompte de sortie et échéancier de charges (P0-02)

- **Fait** : quand un complément de charges est réglé en plusieurs fois (échéancier), les versements confirmés sont maintenant déduits du solde du bail ; avant, ils restaient comptés « impayés » et pouvaient être retenus une seconde fois sur le dépôt de garantie.
- **Vérifié** : le défaut a d'abord été reproduit, puis 8 tests nouveaux rejouent la vraie chaîne (régularisation, échéancier publié, accepté par le locataire, versement confirmé, décompte de sortie) ; tests complets (seuls 4 échecs connus, propres à mon banc d'essai et sans rapport), compilation, puis les 285 parcours navigateur : 282 réussis, 3 ignorés comme d'habitude, 0 échec.
- **Où** : sur mon banc d'essai local (copie du schéma, données fictives). La préproduction n'a pas encore sa copie de base (Q1) : rien n'a été vérifié sur un aperçu en ligne.
- **Retour en arrière** : script d'annulation écrit et testé (la fonction retrouve exactement son état d'avant).
- **Reste** : rien sur ce point. Branche `claude/palier-1-preproduction` poussée (aucune publication).

## 22/11/2026 — Lot 2 : interrupteur « IA activée / désactivée »

- **Fait** : un réglage dans la console (Paramètres généraux, « Fonctions assistées par l'IA ») coupe toute l'IA d'un clic. La base refuse alors chaque appel, sans rien compter. Chaque fonction a son équivalent manuel : liens d'aide à la place de l'assistant, saisie directe à la place de la lecture d'une facture ou d'un compteur, devis vierge pour l'artisan, brouillon d'article vierge, veille rédigée à la main. Les tâches de fond se suspendent sans se signaler en panne ; la page Santé et l'e-mail du matin ne comptent plus l'IA coupée comme un défaut. Les boutons qui envoient un message ou un fichier nomment désormais OpenAI et les États-Unis.
- **Vérifié** : 39 tests nouveaux (base sous les vrais rôles, écrans dans les deux modes, tâches de fond) et un parcours navigateur de bout en bout : le super admin coupe l'IA, puis propriétaire, locataire et artisan gardent chacun leur équivalent manuel, puis l'IA est réactivée. Base du banc remise à neuf, toutes les migrations rejouées depuis zéro, compilation, 13 306 tests réussis sans échec, 283 parcours navigateur réussis sur 286 (3 ignorés comme d'habitude).
- **Limites, dites franchement** : (1) sur mon banc et en préproduction, aucun appel à l'IA ne peut partir (verrou « mode pilote » déjà présent) : le mode « IA activée » y est vérifié par des tests où le fournisseur est simulé, pas par un vrai appel. (2) Deux fichiers de tests exigent des services que seul le contrôle automatique de GitHub installe : ils n'ont pas tourné sur mon banc. (3) Un premier passage navigateur avait deux échecs : ils venaient de données laissées par le passage précédent, ce que le passage sur base neuve a confirmé.
- **Retour en arrière** : script écrit et testé (les deux gardes retrouvent exactement leur forme d'avant).
- **Reste** : vos réponses aux questions Q12, Q16 et Q17 de QUESTIONS.md (position par défaut, mode pilote, posts sans IA).

## 22/11/2026 — Lot 3 : ce qui part chez OpenAI est déclaré (P0-10)

- **Fait** : la page de confidentialité et la liste publique des prestataires disent maintenant que l'assistant transmet vos messages, et que la lecture assistée transmet le fichier choisi. Rien n'est promis au-delà de ce que le code fait.
- **Vérifié** : un test relit le code et les pages et échoue si l'un des deux envois n'est plus déclaré ou si un bouton ne prévient plus ; mêmes passages complets que le lot 2.
- **Non fait, volontairement** : l'annexe « prestataires » des conditions générales. La corriger crée une nouvelle version des conditions, que chaque client voit à sa connexion : c'est votre décision (Q15).
- **Juriste** : deux questions ajoutées (JURISTE.md, A19bis et A19ter). Ce point n'est pas présenté comme conforme.
- **Reste** : préparer la nouvelle version des conditions pour le jour de la publication, selon votre réponse à Q15.

## 22/11/2026 — Lot 4 : route planifiée et page des règles (P1-17, P1-19)

- **Fait** : un appel sans jeton à la route des tâches planifiées est refusé avant toute lecture en base ; « Les règles à connaître » est liée depuis la page d'aide du propriétaire.
- **Vérifié** : tests nouveaux (la base ne reçoit aucun appel sans jeton ; le déclencheur légitime passe toujours) ; mêmes passages complets que le lot 2.
- **Décision respectée** : le menu du propriétaire n'a pas été modifié (vos décisions du 24/09 et du 20/11 le tiennent court). Statistiques et Journal restent hors menu (Q18).
- **Non fait** : vérifier l'absence des comptes de démonstration en production (il faut une lecture de la base de production, que l'outil me fait approuver par vous) ; planifier l'exercice de restauration (à décider avec vous).
- **Reste** : ces deux points de P1-17.

## 22/11/2026 — Lot 5 : le lien de confirmation part au garant (P1-01)

- **Fait** : pour signer électroniquement un bail qui a un garant (ou un acte de cautionnement), Gerimmo envoie au garant un lien où il confirme lui-même son numéro de mobile. Cet e-mail était bloqué par la « liste fermée » des e-mails : la signature ne pouvait pas avancer. Il part maintenant, sous conditions strictes revérifiées en base juste avant l'envoi (lien encore valable, même garant, même adresse, aucun arrêt d'urgence). Rien d'autre n'est rouvert.
- **Vérifié** : 32 tests nouveaux, dont la vraie chaîne d'envoi avec un fournisseur d'e-mail simulé (l'e-mail part une seule fois, au garant ; un lien remplacé, utilisé ou annulé ne repart jamais) ; base du banc remise à neuf, migrations rejouées depuis zéro, compilation, 13 338 tests réussis sans échec, 283 parcours navigateur réussis sur 286 (3 ignorés comme d'habitude).
- **Non vérifié** : aucun e-mail réel n'a été envoyé, et la signature de bout en bout chez le prestataire (Zoho Sign) n'a pas été jouée : c'est un service payant, hors de mon banc. Mêmes deux fichiers de tests non exécutés sur mon banc qu'au lot 2.
- **Retour en arrière** : script écrit et testé (les e-mails de ce type encore en attente sont mis de côté, rien n'est perdu).
- **Reste** : votre avis sur Q19 (garder ou non ce lien admis). À la recette finale : un essai réel de signature avec garant, si vous le souhaitez.

## 22/11/2026 — Lot 6 : le bailleur corrige l'urgence d'un incident (P1-04)

- **Fait** : sur la fiche d'un incident ouvert, le gestionnaire peut repasser un dossier « urgent » en « normal », ou l'inverse, en écrivant pourquoi (5 à 500 caractères). Avant, l'urgence choisie à la déclaration ne se corrigeait plus. La correction s'écrit au fil du dossier : « ancien niveau → nouveau niveau — motif ». Un dossier clos ne se corrige pas.
- **Vérifié** : 20 tests nouveaux (base sous les vrais rôles : locataire, artisan, autre espace et visiteur sont refusés ; action et formulaire) et un parcours navigateur. Passage complet commun aux lots 6 à 10 : base du banc remise à neuf, migrations rejouées depuis zéro, compilation, 13 443 tests réussis, 287 parcours navigateur réussis sur 290 (3 ignorés comme d'habitude), aucun échec ni parcours instable.
- **Ce que l'écran dit franchement** : le locataire n'est pas prévenu de cette correction (aucun e-mail n'est ajouté).
- **Retour en arrière** : script écrit et testé. Le passage complet a relevé un défaut de ce script (il ne retirait le nouveau type d'événement que s'il était le dernier de la liste) : corrigé et retesté.
- **Reste** : rien sur ce point.

## 22/11/2026 — Lot 7 : le super admin examine et retire une évaluation d'artisan contestée (P1-07)

- **Fait** : quand un artisan conteste sa note, le super admin ouvre depuis la demande les évaluations de cet artisan (consultation enregistrée au journal), et peut en retirer une avec un motif et une case de confirmation. L'ancien bouton ne pouvait pas fonctionner : la console n'a qu'un droit de lecture dans les espaces des clients. Le retrait passe maintenant par le mécanisme de maintenance prévu pour cela, ligne par ligne. L'espace qui avait noté reçoit une information dans ses alertes, sans le motif ; l'artisan ne voit pas le motif non plus.
- **Vérifié** : 24 tests nouveaux (seul le super admin lit et retire ; une évaluation d'un autre artisan, déjà retirée ou sans contestation est refusée ; rien d'autre n'est modifié dans l'espace du client) et un parcours navigateur dans un espace fictif, supprimé à la fin. Même passage complet que le lot 6.
- **Limites, dites franchement** : la photo du travail jointe à une évaluation n'est pas montrée au super admin ; le motif du retrait est enregistré avec l'évaluation et n'est affiché nulle part à l'espace du client (question Q20).
- **Retour en arrière** : script écrit et testé.
- **Reste** : votre avis sur Q20.

## 22/11/2026 — Lot 8 : le recommandé électronique est masqué tant qu'aucun service n'est relié (P1-18)

- **Fait** : l'envoi d'une mise en demeure par recommandé électronique (AR24) n'est plus proposé au bailleur tant qu'aucun compte AR24 n'est relié à son espace ; le courrier en PDF reste disponible. Côté locataire, l'accord « recevoir des recommandés électroniques » n'est plus demandé dans ce cas ; un accord déjà donné reste visible et peut toujours être retiré. Le serveur refuse lui aussi un nouvel accord.
- **Vérifié** : 20 tests nouveaux et le parcours navigateur des accords du locataire adapté. Même passage complet que le lot 6.
- **Non vérifié** : aucun envoi réel par AR24 (service payant, aucun compte relié).
- **Retour en arrière** : aucun changement en base ; revenir à la version précédente du code suffit.
- **Reste** : votre décision Q10 (ouvrir ou non un compte AR24).

## 22/11/2026 — Lot 9 : la reprise des comptes ne se bloque plus après un rechargement (P1-02)

- **Fait** : en reprenant ses comptes depuis un autre logiciel, recharger la page après un premier contrôle bloquait l'écran (« une reprise est déjà en cours »), sans issue. L'écran retrouve maintenant la reprise ouverte, l'annonce avec sa date et sa trésorerie, la poursuit si les valeurs sont les mêmes, en ouvre une neuve si elles ont changé, et offre un bouton « Abandonner cette reprise ». La bascule est refusée si les valeurs ont changé depuis le dernier contrôle.
- **Vérifié** : 19 tests nouveaux et un parcours navigateur (contrôle, rechargement, poursuite, changement de trésorerie, abandon). Ce parcours a d'abord été instable une fois : il attendait un texte déjà affiché ; il attend maintenant le fait lui-même en base, et il est passé trois fois de suite puis dans le passage complet. Même passage complet que le lot 6.
- **Non vérifié** : aucune bascule réelle n'est jouée dans ce parcours (un contrôle n'écrit rien dans les comptes) ; la bascule garde ses propres tests, inchangés.
- **Retour en arrière** : aucun changement en base ; revenir à la version précédente du code suffit.
- **Reste** : rien sur ce point.

## 22/11/2026 — Lot 10 : le locataire voit où en est la signature électronique (P1-06)

- **Fait** : dans « Mes documents », le locataire lit l'état d'une signature électronique qui le concerne : « à signer », « vous avez signé », « signé par tous », « refusé » ou « expiré », avec le nombre de signatures reçues. Il ne voit ni le nom, ni l'adresse, ni le téléphone des autres signataires. Rien n'est à déposer : la signature se fait par le lien reçu par e-mail.
- **Vérifié** : 22 tests nouveaux (la lecture ne rend que les signatures où ce locataire est signataire ; un autre locataire, un autre espace, un visiteur ne lisent rien) et un parcours navigateur avec un locataire fictif. Même passage complet que le lot 6 ; il a relevé un compteur de titres à mettre à jour (43 au lieu de 42), corrigé et retesté.
- **Non vérifié** : la signature de bout en bout chez le prestataire (Zoho Sign, service payant) ; les états sont posés à la main dans le test.
- **Décision respectée** : l'ancien parcours « télécharger, signer, redéposer » est conservé pour les demandes déjà en cours (une décision antérieure, tenue par un test, a seulement fermé les nouveaux envois) : question Q21.
- **Retour en arrière** : script écrit et testé (une fonction de lecture seule à retirer).

## 22/11/2026 — Lot 11 : une facture d'artisan fausse se refuse, l'artisan en dépose une autre (P1-03)

- **Fait** : devant une facture d'artisan erronée, le gestionnaire n'avait qu'un bouton : « valider ». Il peut maintenant la refuser en écrivant ce qui est à corriger. La facture refusée n'est ni effacée ni modifiée : elle reste au dossier avec sa pièce, son numéro et le motif. L'artisan lit ce motif sur sa mission, dans sa facturation et au moment de corriger, puis dépose une facture corrigée. Il n'y a jamais qu'une seule facture « en vigueur » par intervention. Dans les documents du propriétaire, la facture refusée est dite « Refusée », plus « À valider ». Aucun e-mail n'est ajouté : tout se lit dans les espaces.
- **Vérifié** : 37 tests nouveaux (base sous les vrais rôles : locataire, artisan, autre espace et visiteur ne peuvent pas refuser ; refus et validation s'excluent ; une facture refusée ne se règle pas) et un parcours navigateur complet à trois temps (dépôt, refus, facture corrigée puis validée), captures relues. Passage complet : base du banc remise à neuf, migrations rejouées depuis zéro, compilation, 13 483 tests réussis sans échec, 287 parcours navigateur réussis sur 291 (3 ignorés comme d'habitude).
- **Un parcours en échec, expliqué** : celui de l'outil public de quittance, sans rapport avec ce lot. Je ne l'ai pas écarté sans preuve : rejoué seul, il échouait 2 fois sur 5 ; rejoué sur la version d'avant ce lot, 2 fois sur 10. Sa saisie arrivait avant que la page ait fini de se charger. Il attend maintenant que la page soit prête (rien n'est retiré de ce qu'il vérifie) : 30 passages sur 30. À savoir : un visiteur qui tape dans la toute première demi-seconde peut voir son champ revenir à la valeur de départ ; ce défaut mineur existait déjà, il n'est pas dans le plan.
- **Juriste / expert-comptable** : une question ajoutée (JURISTE.md, partie 4, point 6) : faut-il un avoir avant d'émettre la facture corrigée, et peut-on accepter le même numéro sur une pièce redéposée ? Ce parcours n'est pas présenté comme conforme.
- **Retour en arrière** : script écrit et testé (rien n'est effacé ; les factures refusées restent refusées). **Reste** : l'export du registre privé de l'artisan ne mentionne pas le refus (l'écran, lui, le dit).

## 22/11/2026 — Lot 12 : un nouveau message sur une intervention se voit sans ouvrir la fiche (P1-05)

- **Fait** : la discussion partagée entre le gestionnaire, le locataire et l'artisan n'avertissait personne : un message n'était lu que si quelqu'un rouvrait la fiche par hasard. Désormais chacun voit qu'un message l'attend : le gestionnaire dans ses alertes et sur la ligne de l'incident, le locataire en tête de « Mes demandes », l'artisan en tête de son écran d'arrivée (« Messages à lire »). Le signal s'éteint tout seul quand la personne a la discussion sous les yeux, et pour elle seule. Aucun e-mail n'est ajouté : tout se lit dans les espaces.
- **Vérifié** : 28 tests nouveaux (base sous les vrais rôles : on ne compte jamais ses propres messages ni ceux d'une discussion qu'on n'a pas le droit de lire ; l'alerte du gestionnaire ne contient jamais le texte du message et ne peut pas empêcher un message de partir) et un parcours navigateur à trois personnes, captures relues. Passage complet : base du banc remise à neuf, migrations rejouées depuis zéro, compilation, 13 511 tests réussis sans échec, 289 parcours navigateur réussis sur 292 (3 ignorés comme d'habitude), aucun échec.
- **Deux défauts trouvés en relisant mon propre travail, corrigés avant de pousser** : (1) « marquer lu » passait une heure, que le banc arrondit au millième de seconde : le message restait « non lu » pour toujours ; il désigne maintenant le dernier message affiché par son identifiant. (2) Un message resté non lu sur une mission remplacée n'aurait jamais pu s'éteindre : seule la mission en cours compte.
- **Non vérifié ici** : deux fichiers de tests ne se chargent que sur l'intégration continue (comme aux lots précédents) ; ils ne sont pas comptés comme réussis.
- **Retour en arrière** : script écrit et testé (les messages ne sont pas touchés ; les alertes ouvertes sont fermées avec leur raison). **Limite connue** : pas de notification hors de Gerimmo (e-mail, téléphone) ; cela relève des envois suspendus (P1-08), qui attendent votre décision (Q6).

## 22/11/2026 — Lot 13 : l'avenant signé s'enregistre et modifie le loyer (P1-14)

- **Fait** : Gerimmo savait préparer un avenant au bail, mais rien ne permettait d'enregistrer l'avenant signé : le loyer et la provision restaient ceux d'avant. Depuis la fiche du bail, on dépose maintenant l'avenant signé avec sa date de signature et sa date d'effet (toujours un 1er du mois), le nouveau loyer et la nouvelle provision. La pièce est classée dans les documents du bail. Les montants ne changent qu'à la date d'effet ; un avenant pas encore appliqué s'annule, avec un motif. Un loyer déjà appelé n'est jamais modifié.
- **Vérifié** : 63 tests nouveaux (base sous les vrais rôles : locataire, autre espace et visiteur ne peuvent ni enregistrer ni annuler ; dates refusées avec la première date possible écrite en clair) et un parcours navigateur complet (préparer, déposer, voir « en attente », annuler, puis effet immédiat et nouveau loyer affiché). Passage complet commun aux lots 13 et 14 : base du banc remise à neuf, compilation, types, 13 618 tests réussis ; parcours navigateur : 290 réussis, 3 non joués (prévus ainsi), 1 en échec — celui du lot 14, expliqué plus bas.
- **Trois défauts trouvés par la vérification, corrigés avant de pousser** : (1) la migration reposait par mégarde une protection sur cinq tables qui n'en ont volontairement pas, ce qui cassait deux parcours d'abonnement : elle ne touche plus que sa propre table, et un test compare désormais toutes les autres avant et après ; (2) l'écran du bail ne s'affichait plus dans une famille de tests (chargement mal placé) ; (3) le retour arrière n'était pas inscrit dans l'ordre complet des retours.
- **Non vérifié / à trancher** : la règle « date d'effet au 1er du mois, jamais sur un loyer déjà appelé » est une prudence de ma part, pas une règle lue dans un texte : questions Q22 et JURISTE.md (points 26 à 34). Le locataire ne voit pas encore la pièce dans son espace (Q22).
- **Retour en arrière** : script écrit et testé (les avenants enregistrés et leurs pièces restent ; un avenant déjà appliqué reste appliqué).

## 22/11/2026 — Lot 14 : la révision annuelle est rappelée, l'indice se cherche chez l'Insee (P1-13)

- **Fait** : rien ne rappelait la révision annuelle du loyer, et l'indice se recopiait à la main. Un rappel « Révision annuelle du loyer possible » apparaît maintenant dans la liste « à faire » dès la date anniversaire du bail (et pendant 60 jours), et mène droit au formulaire. Un bouton « Chercher l'indice publié par l'Insee » remplit le formulaire avec l'indice de la série officielle, en affichant la source et le jour de la lecture. Si l'Insee ne répond pas, une phrase le dit et la saisie à la main reste possible. Aucun indice n'est écrit dans le code.
- **Vérifié** : 33 tests nouveaux (choix de l'indice sur des séries fictives, bail sans référence, indice pas encore publié, série illisible ; rappel absent si le loyer est déjà révisé ou si le dernier DPE classe le logement F ou G) et un parcours navigateur (rappel, formulaire, recherche, saisie, révision enregistrée, rappel effacé). Même passage complet que le lot 13.
- **Un parcours en échec dans le passage complet, expliqué** : celui de ce lot, sur téléphone. La liste « à faire » arrive en deux temps et le parcours ne regardait le rappel qu'une fois, trop tôt. Je n'ai rien retiré de ce qu'il vérifie : il attend maintenant que le rappel soit affiché. Rejoué trois fois de suite sur un banc remis à neuf : trois réussites. Aucun écran n'a été modifié pour cela.
- **Non vérifié** : la lecture réelle chez l'Insee. Depuis mon environnement, le site de l'Insee n'est pas joignable : le parcours accepte donc les deux réponses (« indice proposé » ou « l'Insee ne répond pas ») et seule la seconde a été vue ici. À contrôler en préproduction avec un vrai bail d'essai. Question au juriste : JURISTE.md, point 35 ; durée du rappel (60 jours) : Q23.
- **Retour en arrière** : aucun changement en base ; revenir à la version précédente du code suffit. **Non vérifié ici** : deux fichiers de tests ne se chargent que sur l'intégration continue, comme aux lots précédents.

## 22/11/2026 — Lot 15 : les quatre e-mails automatiques sont prêts, fermés, et s'ouvrent un par un (P1-08)

- **Fait** : avis d'échéance, relance amiable d'un loyer impayé, rappel d'un rendez-vous d'intervention, relance d'une invitation de locataire : ces quatre e-mails étaient écrits mais bloqués, sans moyen de les ouvrir. Chacun a maintenant son interrupteur dans la console (Paramètres généraux, « Envois automatiques d'e-mails »), **fermé à la livraison**. Vous ouvrez envoi par envoi, avec une case de confirmation ; vous refermez d'un geste ; chaque geste est au journal de la supervision. Pour l'avis d'échéance et la relance, chaque espace doit en plus donner son accord dans son profil : la case n'y paraît que si vous avez ouvert l'envoi. Fermé, rien ne change : les écrans disent « envoi suspendu », comme avant.
- **Ce qui protège l'envoi** : même ouvert, un e-mail ne part que si la base redit, juste avant, qu'il est toujours dû à cette adresse (loyer encore impayé, rendez-vous toujours prévu, invitation toujours en attente). Un loyer payé entre-temps, un arrêt d'urgence ou un interrupteur refermé : l'e-mail déjà en attente ne part pas.
- **Vérifié** : 110 tests nouveaux (base sous les vrais rôles : seul le super admin permanent ouvre ou ferme ; visiteur et comptes ordinaires ne lisent ni n'écrivent le réglage ; les trois tâches dans les deux positions de l'interrupteur) et deux parcours navigateur (le super admin ouvre puis referme un envoi ; le propriétaire ne voit la case d'accord qu'après l'ouverture), captures relues. Passage complet commun aux lots 15 et 16 : 13 765 tests réussis (147 de plus qu'au lot 14 ; deux fichiers ne se chargent que dans le contrôle automatique de GitHub, comme à chaque passage) et 294 parcours navigateur réussis sur 297, 3 mis de côté par conception, aucun échec.
- **Défauts trouvés par la vérification, corrigés avant de pousser** : (1) la page des paramètres du super admin tombait en erreur dans le navigateur — corrigé, et un contrôle interdit désormais cette erreur dans toute l'application ; (2) rejouer la migration du lot 5 aurait écrasé celle du lot 15 : les deux sont reconstruites, et un retour arrière joué dans le mauvais ordre se refuse sans rien modifier ; (3) la nouvelle lecture ouverte aux espaces n'était pas inscrite au contrôle de sécurité ; (4) j'avais modifié une ligne d'écran qu'un test tient mot pour mot : je l'ai rendue telle quelle.
- **Non vérifié** : aucun e-mail réel n'est parti (le service d'envoi est simulé dans les tests, et le banc ne lance pas les tâches planifiées). À essayer en préproduction avec une vraie boîte de réception avant d'ouvrir en production : cela demande la copie de base (Q1). Vos décisions : Q6 et Q24 ; questions au juriste : B10ter. **Retour en arrière** : script écrit et testé (les quatre envois redeviennent suspendus, aucune trace effacée).

## 22/11/2026 — Lot 16 : l'artisan refusé ou suspendu reçoit les motifs par e-mail (P1-16)

- **Fait** : les conditions de l'espace artisan disent que les motifs d'un refus ou d'une suspension lui sont communiqués par courriel. Jusqu'ici, il ne les lisait que dans son espace. Désormais, dès que vous refusez ou suspendez une inscription, l'e-mail part à l'adresse de sa fiche, avec votre motif mot pour mot, la date, et la marche à suivre pour demander un réexamen. La fiche de l'artisan, côté console, dit si les motifs sont partis et quand.
- **Si l'e-mail ne part pas** : la décision reste enregistrée, l'écran le dit dans la même phrase (il n'annonce jamais un envoi qui n'a pas eu lieu), et la fiche offre un bouton « Renvoyer l'e-mail des motifs ». Une décision remplacée par un nouvel examen, ou déjà notifiée, ne repart jamais. Aucun e-mail n'est envoyé pour les décisions passées sans ce geste. Défaut trouvé par la vérification et corrigé avant de pousser : après un refus définitif du service d'envoi, ce bouton ne pouvait jamais réussir ; il refait maintenant un essai (cinq au plus), et jamais tant que le sort du premier envoi est incertain.
- **Vérifié** : 37 tests nouveaux (la preuve refaite en base avant l'envoi : dernière décision, pas encore notifiée, adresse de la fiche, aucun arrêt d'urgence général ; le motif n'est jamais interprété comme du code ; l'artisan lit la date d'envoi sans pouvoir l'écrire) et un parcours navigateur (le super admin refuse une inscription fictive). Même passage complet que le lot 15. Les tests des lots 5 et 15 ont repassé avec ce troisième type d'e-mail posé par-dessus.
- **Non vérifié** : aucun e-mail réel n'est parti. Le banc n'a pas de service d'envoi : dans le navigateur, seul le cas « l'e-mail n'est pas parti » a été vu ; l'envoi réussi est tenu par les tests, avec le vrai code d'envoi et un service simulé. À contrôler en préproduction.
- **À savoir** : l'exclusion du réseau (« liste noire ») n'a ni écran ni e-mail ; elle n'était pas dans le plan (Q25). Question au juriste : A3, mise à jour. **Retour en arrière** : script écrit et testé (décisions, motifs et dates d'envoi restent).

## 22/11/2026 — Lot 17 : l'incident déclaré depuis la fiche du bien a sa catégorie et son urgence (P1-19, fin)

- **Fait** : vous déclarez un incident par deux portes — l'écran « Incidents » et la fiche du bien. La seconde écrivait toujours « Autre problème » et « Normal » : un dégât des eaux déclaré depuis la fiche du bien n'était ni trié en tête, ni marqué « Urgent ». Elle pose maintenant les deux mêmes questions que l'autre (mêmes catégories, mêmes niveaux d'urgence), sur un logement comme sur les parties communes. Une urgence remonte en alerte critique ; le repère « doublon possible » compare enfin de vraies catégories.
- **Rien d'autre ne change** : titre, date, note, droits, et la protection contre le double envoi du même formulaire. Les incidents déjà déclarés ne sont pas modifiés.
- **Vérifié** : 38 tests nouveaux (base sous les vrais rôles : logement et parties communes, catégorie vide ou inconnue refusée sans rien créer, locataire, compte étranger et visiteur refusés ; l'appel de la version précédente de l'application marche encore et écrit ce qu'il écrivait) et un parcours navigateur du propriétaire sur un immeuble fictif (formulaire, refus sans catégorie, dégât urgent sur un logement, incident des parties communes, puce « Urgent » au dossier), captures relues. Passage complet commun aux lots 17 à 23 : 13 951 tests réussis (186 de plus qu'au lot 16 ; deux fichiers ne se chargent que dans le contrôle automatique de GitHub, comme à chaque passage) et 299 parcours navigateur réussis du premier coup, 1 réussi au second essai (celui du lot 19, expliqué à son entrée), 3 mis de côté par conception, aucun échec.
- **Lu, non exécuté** : que l'ancien appel passe aussi par la couche d'accès à la base utilisée en production, je l'ai établi en lisant le code de cette couche, pas en l'exécutant (le banc en utilise une imitation).
- **Votre décision** : j'ai gardé les deux portes, alignées, plutôt que d'en supprimer une (Q26). **Retour en arrière** : script écrit et testé (la fonction d'avant revient à l'identique, aucun incident modifié).

## 22/11/2026 — Lot 18 : l'état des lieux de sortie rappelle la date de celui d'entrée (P0-06)

- **Fait** : le document de l'état des lieux de sortie n'imprimait pas la date de l'état des lieux d'entrée, que l'écran connaît. Il porte maintenant « État des lieux d'entrée établi le … », avec la date de l'entrée signée du même bail.
- **Quand l'entrée n'est pas dans Gerimmo** (établie ailleurs, bail repris en cours) : la mention reste, avec un blanc à compléter à la main. Ce blanc n'empêche pas de générer le document : aucun écran ne permettrait de le remplir.
- **Vérifié** : 11 tests nouveaux (le modèle, la lecture de l'entrée signée du bon bail) et un parcours navigateur où le PDF est réellement généré puis relu, dans les deux cas. Même passage complet que le lot 17.
- **Ce que je n'affirme pas** : le texte officiel sur l'état des lieux n'a pas pu être ouvert (Q5). La mention est ajoutée par prudence ; je ne dis pas que le document est conforme. Question au juriste : partie 2, point 16.
- **Dépôt de garantie (P0-05), constaté sans rien changer** : l'écran avertit déjà, deux fois, quand une retenue n'a pas de justificatif avant de figer le décompte. Le refus pur et simple attend le texte officiel (règle du plan : avertir plutôt que bloquer sans base). **Retour en arrière du lot 18** : revenir à la version précédente de l'application suffit (aucune modification de la base).

## 22/11/2026 — Lot 19 : charges de copropriété, plus rien de « récupérable » sans votre confirmation (P0-03)

- **Fait** : quand vous saisissiez un poste d'un appel du syndic, Gerimmo devinait sa nature d'après des mots de son intitulé et l'écrivait d'office. « Travaux ascenseur » ou « Création jardin » devenaient « récupérable » ; pire, le mot « eau » était trouvé dans « nouveau » ou « panneau ». Ces postes entraient ensuite dans la régularisation du locataire sans que personne ne les confirme. Désormais chaque poste naît « à qualifier » : la suggestion s'affiche à côté, et rien n'est mis à la charge du locataire sans votre choix, poste par poste.
- **La suggestion elle-même est plus prudente** : les mots sont cherchés entiers ; un intitulé qui parle de travaux, de création, de réparation, d'un gardien ou de désinsectisation ne reçoit aucune suggestion. Le fonds travaux reste non récupérable d'office, comme avant. **Les postes saisis avant ce lot** : un poste encore « récupérable (proposé) » bloque la validation de son appel tant que vous ne l'avez pas confirmé ou corrigé ; l'écran dit quoi faire. Aucune donnée n'a été modifiée, aucun appel déjà validé n'a été rouvert (Q27).
- **Vérifié** : 82 tests nouveaux (les intitulés relevés par l'audit, un par un ; la base sous les vrais rôles ; migration rejouée, retour arrière rejoué) et un parcours navigateur du propriétaire sur un logement fictif en copropriété, captures relues. Même passage complet que le lot 17.
- **Un parcours rejoué une fois dans le passage complet, expliqué** : celui de ce lot. Après l'ajout d'un poste, la section « Charges de copropriété » était repliée. J'ai sondé l'écran neuf fois, par trois chemins d'accès : sur une page prête, la section reste ouverte après chaque ajout. La cause était dans mon parcours : il appuyait sur la rangée de la section avant que la page soit prête, et cet appui, rejoué plus tard par le navigateur, la refermait. Le parcours attend maintenant que le lien ouvre la section, comme pour un utilisateur ; aucun écran n'a été modifié. Même correction, par précaution, sur le parcours du lot 20.
- **Non fait, et pourquoi** : la part récupérable en pourcentage (gardien, contrat d'ascenseur « complet ») demande le texte du décret, que je n'ai pas pu ouvrir : un poste reste tout ou rien (juriste, partie 2, points 9 et 10). **Retour en arrière** : script écrit et testé.

## 22/11/2026 — Lot 20 : l'écran de restitution du dépôt de garantie dit ce qui est (P1-09 et P1-12, parties sans texte officiel)

- **Fait** : au moment de finaliser le décompte de sortie, l'écran prévient maintenant en toutes lettres : une fois finalisé, le décompte est figé, Gerimmo ne produit pas de décompte rectificatif, et une correction se ferait par un écrit au locataire, hors de Gerimmo. Sous la liste des durées de vie (vétusté), une phrase dit qu'elles sont indicatives, que c'est vous qui les retenez, et qu'elles ne viennent d'aucune grille convenue avec le locataire.
- **Pourquoi seulement cela** : l'audit demandait de vérifier ces deux points contre les textes. Je n'ai pas pu les ouvrir (Q5). J'ai donc corrigé ce qui ne dépend d'aucun texte : l'écran ne laisse plus croire qu'un rectificatif existe, ni que le barème a une valeur officielle.
- **Vérifié** : 4 tests nouveaux et un parcours navigateur (les deux phrases sont à l'écran au bon moment), capture relue. Même passage complet que le lot 17.
- **Non fait** : le décompte rectificatif lui-même et une grille de vétusté annexée au bail restent des questions pour le juriste (JURISTE.md, partie 2), pas des fonctions livrées.
- **Retour en arrière** : aucun changement en base ; revenir à la version précédente de l'application suffit.

## 22/11/2026 — Lot 21 : un numéro d'article douteux retiré de l'écran des loyers ; un point de l'audit vérifié et écarté (P1-10, P1-11)

- **Fait** : l'écran des loyers citait un numéro d'article de loi à propos des charges au forfait. Je ne peux pas vérifier ce numéro (Q5) : il est retiré. La phrase reste, sans référence : « Charges au forfait : aucune régularisation n'est possible, le forfait est définitif. »
- **Un point de l'audit était faux, je le corrige ici** : l'audit (relevé 14 a) disait qu'un ancien diagnostic de performance énergétique classé F ou G continuait de bloquer la location après l'enregistrement d'un nouveau diagnostic. En l'exécutant sur la base, c'est inexact : enregistrer un nouveau diagnostic archive l'ancien, qui ne bloque plus rien. J'avais commencé une correction ; je l'ai retirée entièrement, et AUDIT.md porte un erratum.
- **Ce que l'exécution a montré à la place** : c'est le DERNIER diagnostic ENREGISTRÉ qui compte, pas le plus récent par sa date. Si l'on saisit après coup un diagnostic plus ancien, c'est lui qui décide. Je l'ai noté sans le changer : c'est un choix qui vous appartient (Q28).
- **Vérifié** : 7 tests nouveaux, dont un qui tient le comportement réel du diagnostic remplacé. Même passage complet que le lot 20.
- **Retour en arrière** : aucun changement en base ; revenir à la version précédente de l'application suffit.

## 22/11/2026 — Lot 22 : le locataire dit quand il est disponible dès qu'il signale un incident (P2-02, première partie)

- **Fait** : le formulaire de signalement du locataire a un champ facultatif « Vos disponibilités » (300 caractères au plus, par exemple « en semaine après 18 h »). Le gestionnaire les lit dans le dossier de l'incident, avant de proposer un créneau. Cela évite un aller-retour de messages.
- **Qui peut écrire** : seulement le locataire titulaire du signalement, tant que le dossier n'est pas clos. Un autre locataire, un gestionnaire, un compte étranger ou un visiteur reçoivent le même refus que si le dossier n'existait pas. Si l'enregistrement des disponibilités échoue, l'incident est quand même déclaré et l'écran le dit.
- **Vérifié** : 17 tests nouveaux (base sous les vrais rôles, migration rejouée, retour arrière rejoué) et un parcours navigateur du locataire puis du propriétaire, captures relues. Même passage complet que le lot 20.
- **Défaut trouvé par ce parcours, corrigé avant de pousser** : dans ma première version, seule l'agence voyait les disponibilités ; le propriétaire en gestion directe, lui, ne les voyait pas (la ligne était écrite dans une partie de l'écran qui ne lui est jamais montrée). Elles sont maintenant dans l'en-tête de son dossier, sans rien avoir à déplier, et un test tient les deux vues.
- **Non fait** : la seconde partie du point P2-02 (la garantie annoncée par l'artisan sur son devis) touche la chaîne des devis ; elle est reportée à un lot à part. **Retour en arrière** : script écrit et testé (la fonction est retirée, les disponibilités déjà écrites restent).

## 22/11/2026 — Lot 23 : une photo par élément de l'état des lieux, imprimée dans le document (P2-01)

- **Fait** : la grille de l'état des lieux ne portait aucune photo. Sous chaque élément (sols du séjour, évier…), un bouton « Ajouter une photo » : sur téléphone, on prend la photo ou on en choisit une déjà prise ; elle est réduite sur l'appareil puis envoyée seule, sans toucher à la saisie en cours. On peut ensuite la voir, la remplacer, la retirer. La photo est rangée dans les documents du bail.
- **Dans le document** : une section « Photos » imprime chaque image avec son numéro et sa légende (« Photo n° 1 — Séjour — Sols »), et la ligne de l'élément renvoie au numéro. Si une image ne peut pas être lue au moment de l'édition, sa légende reste et le dit : une photo ne disparaît jamais du document sans que cela se voie.
- **Après signature** : les photos se consultent, elles ne se modifient plus (pas plus que le reste de l'état des lieux). Pendant un circuit de signature en cours, la base refuse l'ajout et aucun fichier n'est déposé pour rien.
- **Vérifié** : 27 tests nouveaux (base sous les vrais rôles : la photo d'un autre espace est refusée ; locataire, compte étranger et visiteur n'écrivent rien ; seules de vraies images JPEG ou PNG sont acceptées et imprimées) et un parcours navigateur où le PDF est réellement généré puis relu, image comprise, captures relues. Défauts trouvés par mes propres contrôles et corrigés avant de pousser : (1) la base aurait pu refuser l'ajout après le dépôt du fichier (signature en cours) : elle est maintenant interrogée avant, et rien n'est déposé pour rien ; (2) l'état des lieux signé ne s'affichait plus dans un de mes contrôles, parce que le bloc photo dépendait de la navigation : la vue signée n'en dépend plus ; (3) le lien posé en base n'avait pas l'index que la règle du schéma exige : ajouté. Même passage complet que le lot 20.
- **Non vérifié** : la prise de photo sur un vrai téléphone (le parcours utilise une image fabriquée, sur un écran de téléphone simulé). **Ce que je n'affirme pas** : aucune valeur juridique particulière des photos. **Retour en arrière** : script écrit et testé (les liens et les fichiers restent).

## 22/11/2026 — Entre deux lots : trois instabilités de mes propres contrôles, corrigées sans toucher aux écrans

- **Un test** (rendez-vous du locataire) a échoué une fois sur un passage intermédiaire : il classait des événements par leur heure, or tous portaient la même. Il les classe maintenant dans leur ordre réel d'écriture. Il a réussi dans le passage complet suivant.
- **Deux parcours navigateur** (lots 19 et 20) appuyaient eux-mêmes sur une section pour l'ouvrir : expliqué à l'entrée du lot 19. Ils attendent maintenant que le lien l'ouvre. À confirmer au prochain passage complet.
- **Un parcours public, antérieur à mes lots** (les tarifs de la page d'accueil, sur téléphone) a demandé un second essai dans un passage intermédiaire, puis a réussi du premier coup dans le passage complet. Je ne l'ai pas analysé : je le note pour la phase 3.
- **Ce que cela ne change pas** : aucun test, aucun parcours n'a été désactivé ni allégé ; ce qu'ils vérifient est inchangé.
- **Règle que j'en tire** : un parcours qui réussit « au second essai » n'est pas compté comme propre tant que la cause n'est pas trouvée.

## 22/11/2026 — Lot 24 : la garantie annoncée par l'artisan figure sur son devis et au dossier (P2-02, seconde partie)

- **Fait** : rien ne disait quelle garantie l'artisan annonce sur son intervention. Dans son devis, l'artisan a maintenant un champ facultatif « Garantie que vous annoncez » (par exemple « un an, pièces et main-d'œuvre », 300 caractères au plus). Elle est imprimée sur son devis et vous la lisez partout où vous lisez un devis : quand vous comparez, sur le devis retenu, et sur la fiche de l'intervention — utile le jour où un problème revient.
- **Ce que Gerimmo ne fait pas** : il ne garantit rien et ne vérifie pas ce texte. L'écran de l'artisan lui dit que c'est son engagement ; le vôtre affiche « Engagement de l'artisan, pas de Gerimmo ». Aucun texte de loi n'est cité (question au juriste : partie 4, point 7).
- **Vérifié** : 26 tests nouveaux (base sous les vrais rôles : la garantie est recopiée sur le devis déposé, sans créer de notification en plus ; un devis sans garantie suit exactement le chemin d'avant ; migration rejouée, retour arrière rejoué) et un parcours navigateur où l'artisan saisit, valide et envoie, puis le propriétaire lit la garantie au dossier et sur le PDF réellement généré. Passage complet commun aux lots 24 à 26, sur une base d'essai remise à neuf : 14 032 tests réussis ; 303 parcours navigateur réussis du premier coup, 3 mis de côté par conception, aucun échec, aucun second essai.
- **Défaut trouvé par mes propres tests, corrigé avant de pousser** : la base ne retirait que les espaces autour du texte, pas les retours à la ligne ; une garantie faite d'un seul retour à la ligne aurait été enregistrée comme une vraie garantie. Elle les retire maintenant tous.
- **Votre décision** : le locataire ne voit pas cette garantie, parce qu'il ne lit aucun devis (Q29). **Retour en arrière** : script écrit et testé (la fonction d'envoi redevient mot pour mot celle d'avant ; les garanties déjà écrites restent).

## 22/11/2026 — Lot 25 : l'artisan déclare ses absences et sa semaine type (P2-03)

- **Fait** : un artisan en congé restait sollicité comme les autres, et la demande restait sans réponse. Il déclare maintenant ses absences dans « Mon entreprise », onglet « Disponibilités ». Pendant une absence, personne ne peut lui envoyer de nouvelle demande : à la place du bouton « Demander un devis », vous lisez « Absent jusqu'au … ». Ce qui est déjà en cours ne change pas : ses devis peuvent être retenus, ses interventions continuent.
- **Semaine type** : il règle une fois ses jours et horaires habituels. Quand il propose des créneaux pour une intervention, un bouton les préremplit pour lui, en sautant ses absences. Rien ne part sans qu'il relise et envoie ; le préremplissage ne tient pas compte de ses autres rendez-vous, et l'écran le lui dit.
- **Qui lit quoi** : l'artisan seul écrit ses absences et sa semaine type. Le gestionnaire ne lit qu'une chose : « absent aujourd'hui, jusqu'à telle date », et seulement pour un artisan qu'on peut lui proposer. Personne d'autre ne lit la semaine type.
- **Vérifié** : 25 tests nouveaux (base sous les vrais rôles : chevauchements, périodes passées, gestionnaire, autre artisan et visiteur refusés ; la demande refusée pendant l'absence puis acceptée une fois l'absence retirée ; migration rejouée, retour arrière rejoué) et un parcours navigateur à deux écrans (l'artisan règle, ses créneaux se préremplissent, le propriétaire le voit absent puis de nouveau joignable). Même passage complet que le lot 24.
- **Votre décision** : j'ai choisi de refuser la demande plutôt que de seulement prévenir (Q30). **Retour en arrière** : script écrit et testé (un artisan absent redevient sollicitable ; ce que les artisans ont saisi reste en base).

## 22/11/2026 — Entre deux lots : deux parcours « réussis au second essai » expliqués, et trois défauts trouvés par mes contrôles

- **Parcours « abonnement »** (antérieur à mes lots) : le lien « Contacter Gerimmo » mène à une adresse de passage, qui renvoie aussitôt le propriétaire vers l'aide de son espace. Le parcours attendait l'adresse de passage, qu'on ne voit pas toujours. Il attend maintenant la destination voulue et le formulaire de contact. Aucun écran modifié.
- **Parcours « interrupteur IA »** : pendant le chargement d'une page de la console, la page contient un très court instant une seconde copie **cachée** du panneau (un reste du chargement progressif, retiré ensuite ; je l'ai reproduit et mesuré sur le banc). Le parcours en comptait deux et échouait. Il vise maintenant le panneau affiché. Cette copie n'est ni visible ni cliquable : ce n'est pas un défaut pour l'utilisateur.
- **Défaut réel trouvé en relisant une capture (lot 25)** : sur téléphone, la mention « Absent jusqu'au… » sortait de sa carte. Cause : dans toute l'application, le libellé d'une rangée d'information ne passait jamais à la ligne sur téléphone. Un long nom d'entreprise aurait eu le même défaut. Corrigé à la source ; le parcours vérifie maintenant que la phrase tient dans l'écran, contrôle qui échoue bien sur l'ancien affichage.
- **Défaut réel trouvé par le passage complet (lot 25)** : mon écran des absences utilisait un bouton écrit à la main, alors que la règle du projet impose le bouton commun (inerte tant que la page n'est pas prête). Remplacé.
- **Leçon de méthode** : le contrôle de largeur que font tous les parcours ne voit pas un contenu coupé par sa carte. À reprendre en phase 3 sur l'ensemble des écrans. Et je lance désormais toute la suite de tests sur ma machine avant d'occuper le banc.

## 22/11/2026 — Lot 26 : rendez-vous manqué consigné, et relance d'une facture par l'artisan (P2-04, deux parties sur trois)

- **Rendez-vous manqué** : quand un rendez-vous confirmé n'a pas lieu, rien ne le consignait ; la mission restait « planifiée » à une date passée. Une fois l'heure passée, l'artisan peut maintenant consigner « le locataire était absent » (il coche qu'il était sur place) ; vous pouvez, vous, consigner que le locataire **ou** l'artisan était absent. Le rendez-vous tombe et un nouveau est à convenir. Le fait s'écrit à la chronologie du dossier ; quand c'est l'artisan qui le dit, une alerte vous prévient et se ferme d'elle-même au rendez-vous suivant.
- **Qui lit quoi** : le locataire lit dans « Mes demandes » la date manquée et qui est dit absent, avec la marche à suivre s'il n'est pas d'accord. L'artisan lit dans sa mission ce qui a été consigné, et dans « Mes évaluations » le nombre de rendez-vous où ses clients l'ont dit absent sur douze mois (l'écran disait jusqu'ici « pas encore mesuré »). La précision libre n'est lue que par vous et par son auteur. **Ce compte n'entre pas dans la note de l'artisan** : le calcul de la note n'est pas modifié (Q32).
- **Relance d'une facture** : pour une facture déposée depuis 30 jours au moins et pas réglée en totalité, l'artisan a un bouton « Relancer mon client », puis une fois tous les 15 jours. Vous lisez la relance sur la facture, à la chronologie, et dans une alerte qui se ferme d'elle-même quand la facture est réglée en totalité ou refusée. **Aucun e-mail ne part.** Les deux délais sont des choix de ma part, pas une règle de droit (Q31).
- **Vérifié** : 30 tests nouveaux (base sous les vrais rôles : avant l'heure, rien ne se consigne ; chacun ne peut dire que ce qui lui revient ; locataire, autre artisan, autre espace et visiteur refusés ; délais de relance au jour près ; migration rejouée, retour arrière rejoué sans rien effacer) et un parcours navigateur à trois écrans (artisan, propriétaire, locataire), captures relues. Même passage complet que le lot 24.
- **Trouvé par mes contrôles avant le banc, et corrigé** : la nouvelle table n'avait pas deux des trois gardes que portent toutes les tables d'un espace (espace fermé, lecture seule du support) ; et ma fonction de relance appelait une fonction d'un lot plus ancien, ce qui aurait empêché de défaire ce lot ancien. Les deux gardes sont posées ; la fonction fait son propre calcul.
- **Reste** : les lignes de devis réutilisables (troisième partie de P2-04), au lot suivant. **Retour en arrière** : script écrit et testé (plus aucune relance ni consignation possible ; tout ce qui a été consigné reste).

## 22/11/2026 — Lot 27 : l'artisan garde ses lignes de devis et les reprend d'un geste (P2-04, troisième partie)

- **Fait** : l'artisan ressaisissait à chaque devis les mêmes prestations. Sous chaque ligne de son devis, un geste « Garder cette ligne pour mes prochains devis » la met de côté avec son prix et sa TVA. Dans ses devis suivants, « Mes lignes gardées » les liste ; « Ajouter au devis » recopie la ligne (quantité 1), qu'il relit et modifie librement. Il peut la retirer de sa liste à tout moment. Aucune IA n'intervient.
- **Ce qui ne change jamais** : garder, modifier ou retirer une ligne ne touche aucun devis déjà préparé ou déposé. Une ligne gardée sans prix ou sans TVA reste « à saisir » : rien n'est deviné.
- **Qui lit quoi** : l'artisan seul. Ni agence, ni propriétaire, ni super admin ne lisent ses lignes ; la table est fermée et ne se lit que par ses trois fonctions. 200 lignes au plus ; deux lignes du même libellé n'en font qu'une.
- **Vérifié** : 25 tests nouveaux (base sous les vrais rôles : autre artisan, gestionnaire, locataire et visiteur refusés ; bornes au caractère et au centime près ; migration rejouée, retour arrière rejoué) et un parcours navigateur (garder, repartir d'un devis vierge, reprendre, enregistrer le brouillon, recharger, retirer). Passage complet commun aux lots 27 et 28, sur une base d'essai remise à neuf : 14 110 tests réussis ; 305 parcours navigateur réussis du premier coup, 3 mis de côté par conception, aucun échec, aucun second essai.
- **Défaut trouvé en écrivant le parcours, corrigé avant le banc** : une ligne gardée disparaissait de la liste dès qu'on repartait d'un devis vierge (elle revenait au rechargement). La liste est maintenant tenue par le formulaire lui-même. Mes contrôles ont aussi refusé une lecture de saisie contraire à la règle du projet ; elle passe par une table fermée de taux.
- **Trouvé en relisant la capture du parcours, corrigé** : sur téléphone, « Garder cette ligne » et « Retirer de ma liste » se lisaient comme du simple texte (ils ne se soulignaient qu'au survol de la souris, qui n'existe pas sur un téléphone). Ils sont maintenant soulignés.
- **Non fait** : ces lignes ne sont proposées que dans le devis d'une demande reçue par Gerimmo, pas dans les devis que l'artisan prépare pour ses propres clients, ni dans la facture. **Retour en arrière** : script écrit et testé (les lignes gardées restent en base).

## 22/11/2026 — Lot 28 : pointer ses loyers à partir du relevé exporté par la banque (P2-05)

- **Fait** : jusqu'ici, vous confirmiez vos loyers un par un en recopiant la date et le montant lus sur votre relevé. Dans « Finances », un bouton « Pointer mes loyers avec un relevé de banque » ouvre un nouvel écran : vous y donnez le fichier que votre banque vous laisse télécharger (format CSV, ou OFX). Gerimmo rapproche chaque somme reçue des loyers qui restent à recevoir et vous montre ses propositions ; vous cochez, vous appuyez sur « Enregistrer », et chaque loyer est enregistré à la date et au montant du relevé.
- **Ce que Gerimmo fait du fichier** : il est lu sur votre appareil ; il n'est ni envoyé à Gerimmo ni conservé (le parcours le vérifie : aucune ligne non cochée ne part). Seules les lignes que vous confirmez sont enregistrées, avec leur date, leur montant et leur libellé. Il n'y a aucune connexion à votre banque.
- **Prudences** : une ligne n'est cochée d'avance que si le montant est exactement le reste dû **et** que le nom du locataire figure au libellé. Tout le reste est proposé décoché, avec sa raison (nom absent, règlement partiel, plusieurs loyers possibles), ou écarté et expliqué (montant trop élevé, loyer pas encore échu, rien ne correspond). Les loyers d'un bail se pointent du plus ancien au plus récent. Le même relevé donné deux fois n'enregistre rien deux fois. Aucun e-mail ne part de cet écran : les quittances sont créées comme après tout encaissement et s'envoient selon vos réglages habituels.
- **Vérifié** : 53 tests nouveaux (lecture des formats courants des banques françaises ; ce qui ne se lit pas sans deviner est compté « illisible », jamais interprété ; base sous les vrais rôles : autre propriétaire, locataire et visiteur refusés ; migration rejouée, retour arrière rejoué) et un parcours navigateur complet sur téléphone avec un relevé fabriqué, captures relues. Même passage complet que le lot 27.
- **Trouvé par ma suite complète avant le banc, corrigé** : quatre règles du projet que ma première version ne respectait pas. La plus importante : la fonction de base s'en remettait, pour vérifier qui l'appelle, à la fonction qu'elle utilise ; elle porte maintenant sa propre vérification (propriétaire de cet espace seulement), avant toute écriture. Les trois autres : le formulaire n'annonçait pas qu'il n'est pas une saisie à protéger, « de/d' » devant un mois était écrit à la main, et l'écran manquait à l'inventaire des écrans contrôlés sur téléphone. Mon parcours cherchait aussi le lien au mauvais endroit de la page : corrigé, sans toucher à l'écran.
- **Non vérifié** : aucun vrai relevé de banque n'a été essayé (je n'en ai pas, et je n'en demande pas) : les formats sont ceux que je connais des exports courants. Un export inhabituel sera refusé avec un message, pas mal lu. Un relevé en PDF n'est pas lisible : l'écran le dit. **Vos décisions** : Q33. **Retour en arrière** : script écrit et testé (les règlements déjà pointés restent des encaissements ordinaires).

## 22/11/2026 — Lot 29 : l'agenda du propriétaire montre aussi ses échéances (P2-06)

- **Fait** : votre agenda ne montrait que les rendez-vous d'artisans. Dans le calendrier du mois, chaque jour porte maintenant un repère quand une échéance y tombe, et le panneau du jour les détaille : les loyers appelés, à leur jour d'échéance (« Reçu », « Reçu en partie », « À recevoir », « Pas encore reçu — échéance passée ») ; les états des lieux datés (signé ou non) ; le départ annoncé par un congé ; la date de fin inscrite au bail. Chaque ligne mène à l'écran concerné (les loyers du bail, l'état des lieux, le bail).
- **Lecture seule** : l'agenda ne crée ni ne modifie rien (le parcours le vérifie en comptant avant et après). Aucune modification de la base. L'état d'un loyer vient de la même source que votre écran des loyers ; s'il ne peut pas être lu, le loyer s'affiche sans état, jamais « reçu ».
- **Ce que l'agenda ne dit pas** : aucune règle de droit. « Date de fin inscrite au bail » est la date écrite au contrat, rien de plus : Gerimmo n'affirme ni reconduction, ni préavis, ni délai pour donner congé. Si les échéances ne peuvent pas être lues, l'écran le dit et garde vos rendez-vous ; il n'affiche pas « aucune échéance ».
- **Vérifié** : 13 tests nouveaux (chaque nature d'échéance, les états d'un loyer, la lecture bornée au mois et à votre espace, l'échec dit et non caché, le rendu du calendrier) et un parcours navigateur sur téléphone puis ordinateur, captures relues. Passage complet commun aux lots 29 à 31, sur une base d'essai remise à neuf : 14 140 tests réussis ; 306 parcours navigateur réussis du premier coup, 3 mis de côté par conception, aucun échec, aucun second essai.
- **Limites** : réservé au propriétaire bailleur (l'écran des agences est inchangé, palier 2) ; pas de rappel par e-mail ni d'export vers un agenda externe (hors plan) ; un mois de plus de 500 échéances d'une même nature n'est pas affiché à moitié, l'écran dit que la lecture est incomplète. **Retour en arrière** : aucun changement en base ; revenir à la version précédente de l'application suffit.

## 22/11/2026 — Lot 30 : un repère de prix avant de solliciter un artisan (P2-07)

- **Fait** : avant de demander un devis, rien ne vous donnait un ordre de grandeur. Au-dessus de la liste des artisans proposables, vous lisez maintenant un « Repère de prix » pour le métier concerné, par exemple « Main-d'œuvre de plomberie : 40 à 90 € HT par heure », avec un lien vers sa source et la date du relevé.
- **Aucun chiffre nouveau** : ce sont exactement les repères déjà utilisés depuis octobre pour aider l'artisan à préparer son devis (plomberie, électricité, peinture). Pour les autres métiers, il n'y a pas de repère sourcé : rien ne s'affiche, et je n'en ai inventé aucun.
- **Ce que le repère n'est pas, écrit sous le chiffre** : « Ce n'est ni un tarif, ni un prix maximum, ni un engagement de Gerimmo ou de l'artisan : seul le devis de l'artisan fixe le prix. » La fourchette est donnée entière, sans « prix moyen » ni « prix conseillé ».
- **Vérifié** : 7 tests nouveaux (les fourchettes viennent du catalogue inchangé ; un métier sans repère n'affiche rien ; l'écran des agences est inchangé) et le parcours navigateur du propriétaire devant ses artisans proposables, sur téléphone, capture relue. Même passage complet que le lot 29.
- **À faire relire** : la formulation (question au juriste, partie 4, point 9) ; je ne la présente pas comme validée. **Vos décisions** : Q35. **Retour en arrière** : aucun changement en base ; revenir à la version précédente de l'application suffit.

## 22/11/2026 — Lot 31 : ménage de la base, sans rien supprimer (P2-08, première partie)

- **Fait** : sur 21 tables, les comptes connectés gardaient un droit d'écrire (ajouter, modifier ou supprimer) que la base leur refusait de toute façon, faute de règle qui l'autorise. Ces 46 droits inutiles sont retirés : ils auraient pu devenir une porte ouverte le jour où une règle trop large aurait été ajoutée par erreur. Rien ne change pour vos écrans.
- **Prudence** : la modification se revérifie elle-même au moment de s'appliquer. Si, dans la base où elle tourne, une règle autorise l'écriture, ou si le cloisonnement d'une table n'est pas actif, le droit est laissé et elle le dit. Elle ne peut donc retirer que ce qui est déjà sans effet. Aucune table, aucune fonction, aucune donnée n'est supprimée.
- **Un point de l'audit était faux, je le corrige** : l'audit demandait de modifier la tâche de nuit qui ferme les comptes (lui « fixer son chemin de recherche », comme le suggère l'outil de Supabase). Essayé sur une copie jetable : cette modification l'aurait empêchée de fonctionner. Je ne l'ai pas appliquée ; un test explique pourquoi et tient ce qui la protège. Erratum ajouté à AUDIT.md.
- **Exception écrite** : une vue (le nom et les couleurs de l'espace, montrés au locataire) est signalée par l'outil de Supabase. C'est voulu ; la base porte maintenant un commentaire qui dit pourquoi. L'avis de Supabase restera affiché.
- **Vérifié** : 10 tests nouveaux (plus aucun droit d'écriture sans règle ; un droit qu'une règle autorise est laissé ; migration rejouée, retour arrière rejoué : il rend exactement les mêmes droits). Même passage complet que le lot 29.
- **Non fait, et pourquoi** (Q36) : je n'ai supprimé ni les 5 tables qui ne servent plus, ni fermé les 17 fonctions que personne n'appelle, ni retiré le code que plus aucun écran n'atteint. Pour les tables, je ne peux pas vérifier ce qu'elles contiennent en production ; pour le code, des tests le tiennent encore et le retirer m'obligerait à supprimer ces tests. **Retour en arrière** : script écrit et testé.

## 22/11/2026 — Entre deux lots : deux fragilités trouvées en jouant toute la suite tard le soir, et un oubli de l'audit

- **Un test du lot 26 dépendait de l'heure.** Rejouée après 23 h, la suite complète a fait échouer un test de la relance de facture : il datait ses factures « il y a 30 jours, à la même heure », ce qui tombe sur 29 ou 31 jours quand un changement d'heure s'intercale près de minuit. Le programme était juste, c'est le test qui comptait mal. Le test et le parcours navigateur du lot 26 datent maintenant leurs factures à midi, heure de Paris. Même contrôle à refaire sur les autres tests datés pendant la vérification finale.
- **Un ancien test attendait un refus silencieux.** Depuis le lot 31, supprimer ou modifier une restitution de dépôt sans y avoir droit est refusé avec un message, au lieu de ne rien faire en silence. Le test l'attend désormais et vérifie en plus que la ligne n'a pas bougé. Le refus est donc plus net qu'avant, pas moins.
- **Un oubli de l'audit, trouvé en mettant à jour le wiki** : un cinquième e-mail automatique ne part pas (la relance de l'artisan quand un locataire demande le report d'un rendez-vous). L'audit ne l'avait pas vu. Je n'ai rien modifié : le plan est une liste fermée. Je le signale (Q37), l'audit est rectifié (erratum), et je reprendrai tous les e-mails un par un pendant la vérification finale.
- **Wiki** : cinq pages qui décrivaient l'ancien programme ou l'état d'octobre sont remises à jour, avec leur date (rendez-vous, intervention et clôture, agenda, devis, demande de devis).

## 23/11/2026 — Lot 32 : le plafond et l'abattement du micro-foncier ne sont plus écrits dans le code (P2-09)

- **Fait** : l'aide du récapitulatif fiscal citait deux chiffres du régime micro-foncier (15 000 € de recettes, abattement de 30 %) écrits dans le programme : pour en changer un, il fallait un développeur et une publication. Ils se règlent maintenant dans la console (Paramètres généraux, « Repères fiscaux »), avec la date de leur dernière vérification.
- **Ce que lit le propriétaire** : la même phrase qu'avant, avec les valeurs du réglage, suivie de « vérifiés par Gerimmo le … ». Tant que rien n'a été confirmé, la phrase le dit et demande de contrôler dans la notice officielle. Si le réglage ne peut pas être lu, aucun chiffre n'est affiché et l'écran continue de fonctionner.
- **Ce que vous faites, une fois par an** : contrôler les deux valeurs sur le site des impôts, les saisir, cocher « J'ai contrôlé ces deux valeurs aujourd'hui », enregistrer. C'est daté du jour et inscrit au journal de la supervision, avec les valeurs d'avant. La console affiche « À revérifier » dès que l'année change.
- **Vérifié** : 57 tests nouveaux (une valeur mal formée n'est jamais affichée ; seul le superviseur en double vérification règle ; la base refait les bornes ; migration rejouée, retour arrière rejoué). Passage complet sur une base d'essai remise à neuf : 14 197 tests réussis ; 307 parcours navigateur réussis du premier coup, 3 mis de côté par conception, aucun échec, aucun second essai (deux fichiers de tests ne se chargent que sur l'intégration continue, comme aux lots précédents ; ils ne sont pas comptés). Captures du téléphone relues : un deux-points partait seul à la ligne, corrigé.
- **Supposé, pas vérifié** (Q38) : je n'ai pas pu contrôler 15 000 € et 30 % à la source (sites officiels inaccessibles d'ici, Q5). J'ai repris les valeurs que l'écran affichait déjà, livrées « sans date de vérification » : rien n'est présenté comme vérifié. Aucun calcul n'utilise ces deux valeurs.
- **Non touché** : le simulateur public de location meublée a ses propres valeurs, déjà rangées dans son fichier de règles ; ce n'était pas le point du plan. **Reste** : votre confirmation dans la console après publication. **Retour en arrière** : script écrit et testé.

## 23/11/2026 — Lot 33 : cinq points de droit que je n'ai pas pu vérifier — Gerimmo avertit au lieu d'affirmer (P0-04, P0-07, P0-08, P0-09, P0-11)

- **Pourquoi ce lot** : cinq points importants du plan demandaient de lire un texte officiel, et je n'ai pas pu les ouvrir (Q5). Le plan prévoit ce cas : la question part chez le juriste, et Gerimmo prend la position la plus prudente — prévenir, sans rien affirmer et sans rien bloquer. **Rien n'est présenté comme conforme.**
- **Pièces demandées à un candidat** : le bouton « RIB » n'est plus proposé d'un clic ni donné en exemple. Tant que la personne n'a pas de bail signé, sa fiche rappelle que les pièces qu'on peut lui demander sont encadrées, et renvoie au site de l'administration. Vous pouvez toujours écrire le nom de la pièce que vous voulez.
- **Notice d'information du bail** : le document que Gerimmo prépare est un résumé. Il le dit maintenant en tête, et l'écran du bail vous demande de remettre aussi au locataire la notice officielle complète. Je n'ai pas pu y mettre le texte officiel lui-même.
- **Congé donné par le bailleur** : pour une vente ou une reprise, l'écran dit « À faire relire avant de notifier » : un congé incomplet peut être annulé, et je n'ai pas pu comparer ce modèle au texte. Pour la reprise, deux lignes en plus dans la lettre : l'adresse du bénéficiaire et les raisons. Tant qu'elles ne sont pas remplies, Gerimmo ne prépare pas la lettre et dit ce qui manque (il l'exigeait déjà pour le nom et le lien du bénéficiaire).
- **Caution demandée par une société, et facture créée par l'artisan** : un rappel sur l'acte de cautionnement (un bailleur en société ne peut pas toujours demander une caution : à vérifier avant de faire signer) ; une ligne sous le numéro de facture (Gerimmo ne numérote pas et ne contrôle pas les mentions : l'artisan en reste responsable).
- **Une erreur de ma première rédaction, corrigée avant d'être poussée** : l'écran annonçait que ces deux lignes, laissées vides, s'imprimeraient « en blanc à compléter à la main ». C'était faux : la lettre est refusée. Je l'ai vu en préparant le contrôle des documents. L'écran dit maintenant ce qui se passe, et le parcours navigateur joue le refus pour de vrai. Au passage, un renvoi trompeur est corrigé : pour une information manquante du congé, l'écran proposait d'aller la saisir sur la fiche du locataire.
- **Vérifié** : 17 tests nouveaux (aucun rappel ne cite un article que je n'ai pas relu ; ce que vous saisissez dans le congé est imprimé tel quel et ne peut pas abîmer la lettre ; hors du congé pour reprise, rien n'est bloqué) et un parcours navigateur du propriétaire sur téléphone (fiche d'un candidat, fiche d'une locataire en place, bail avec garant, préparation d'un congé), captures relues. Passage complet commun aux lots 33 et 34, sur une base d'essai remise à neuf : 14 227 tests réussis ; 310 parcours navigateur réussis du premier coup, 3 mis de côté par conception, aucun échec, aucun second essai (deux fichiers de tests ne se chargent que sur l'intégration continue ; ils ne sont pas comptés).
- **Ce qui n'est PAS fait, et pourquoi** (Q39) : la liste fermée des pièces avant le bail ; le texte officiel de la notice ; les textes de loi à reproduire dans un congé ; le refus de l'acte de caution pour une société ; la numérotation automatique des factures ; et l'activation des durées de conservation (P1-15), qui supprime des données et ne se défait pas : je ne le fais pas sans vous. Ces points sont chez le juriste ou l'expert-comptable (JURISTE.md). **Retour en arrière** : aucun changement en base ; revenir à la version précédente de l'application suffit.

## 23/11/2026 — Lot 34 : l'écran du locataire ne promet plus un rappel qui ne part pas (complément de P1-08)

- **Défaut trouvé en préparant la vérification finale** : sous un rendez-vous confirmé, le locataire lisait « nous vous le rappellerons la veille ». La même promesse figurait après un report accepté, et dans l'e-mail qui l'annonce. Or ce rappel est l'un des quatre e-mails automatiques fermés tant que vous ne les ouvrez pas (lot 15). Un locataire qui compte sur un rappel qui ne vient pas manque son rendez-vous.
- **Corrigé** : les trois textes regardent maintenant si vous avez ouvert le rappel de rendez-vous. Fermé (c'est l'état à la livraison) : « Notez bien cette date : aucun rappel ne vous sera envoyé. » Ouvert : la promesse d'avant, mot pour mot. Si l'état ne peut pas être lu, l'écran ne promet rien.
- **Ce que je n'avais pas vu au lot 15** : j'avais corrigé les écrans du propriétaire (« envoi suspendu »), pas ceux du locataire. Un test parcourt désormais tout le programme et échoue si une promesse de rappel est écrite ailleurs.
- **Vérifié** : 13 tests nouveaux (les deux états, à l'écran et dans l'e-mail) et un parcours navigateur sur téléphone : le locataire lit « notez bien cette date », puis la promesse une fois l'envoi ouvert, puis de nouveau « notez bien » une fois refermé ; captures relues. Même passage complet que le lot 33.
- **Reste** : rien sur ce point. **Retour en arrière** : aucun changement en base ; revenir à la version précédente de l'application suffit.

## 23/11/2026 — Entre deux lots : ce que le passage complet des lots 33 et 34 a montré, et un parcours qui manquait

- **Deux parcours navigateur échouaient, par ma faute, pas par celle de l'application.** Je les avais écrits sans les jouer seuls d'abord. Celui du lot 33 cherchait le rappel sur les pièces au mauvais endroit (il est dans l'onglet « Demander à la personne », fermé par défaut) et attendait « Paul Garant » là où l'écran écrit « Garant Paul », comme partout. Celui du lot 26 réussissait une fois sur deux : la page rouvre, à son démarrage, la rubrique gardée dans l'adresse, et le parcours vérifiait trop tôt. Les trois sont corrigés ; désormais, chaque parcours nouveau ou modifié est joué seul avant le passage complet.
- **Une erreur d'écran corrigée avant d'être poussée (lot 33)** : voir l'entrée du lot 33, « congé pour reprise ».
- **Le parcours qui manquait** : aucun ne jouait le report ni l'annulation d'un rendez-vous par le locataire (noté pour la vérification finale). Il est écrit et joué : report demandé puis accepté par l'artisan ; second report refusé avec un motif ; plus de report proposé après deux, avec la raison ; annulation confirmée en deux temps ; l'artisan en prend acte. Chaque étape est vérifiée à l'écran et en base. Joué seul puis dans le même passage complet : réussi du premier coup, captures relues.
- **Incident de banc** : la base de données locale de mon banc s'est arrêtée avec un redémarrage de ma session ; un contrôle n'a pas pu démarrer. Relancée ; mes scripts la relancent désormais d'eux-mêmes. Aucun effet sur la préproduction ni sur la production.

## 23/11/2026 — Phase 3, vérification des documents : les 46 modèles du palier 1 produits et relus page par page

- **Ce que j'ai fait** : j'ai monté sur mon banc six espaces de propriétaire fictifs complets : baux, colocation, dépôt et sortie, loyers, impayés, charges et travaux. Les données sont inventées et chaque geste passe par l'application. J'y ai produit les 46 modèles de documents du palier 1, avec leurs variantes, soit environ 150 PDF.
- **Comment je les ai relus** : chaque page de chaque PDF a été relue, en texte et en image. Chaque défaut relevé a ensuite été soumis à trois contradicteurs, qui cherchaient à prouver qu'il n'en était pas un. Seuls les défauts qui ont résisté sont gardés : **97 défauts confirmés**, dont 1 bloquant (un calcul de prorata faux) et une trentaine de majeurs.
- **Quelques exemples de défauts majeurs** : un congé ou un avenant proposé pour un bail terminé ; un courrier émis au nom de l'espace de travail au lieu du bailleur ; des codes de la base imprimés tels quels ; un protocole d'apurement qui promettait une suspension des relances que l'application ne faisait pas ; des retenues décidées après coup imprimées dans l'état des lieux de sortie signé ; un ordre d'intervention sans horaire ni travaux commandés.
- **Correction** : quatorze lots (35 à 48), un par cause commune. Chaque lot a été corrigé, puis relu par deux relecteurs indépendants (l'un défaut par défaut, l'autre à la recherche de régressions), repris sur leurs constats, puis contre-relu. Deux tours de plus ont traité ce que les contre-relectures avaient encore trouvé.
- **Rien n'est présenté comme conforme.** Les points de droit vont dans JURISTE.md (partie 5), et les choix qui vous reviennent dans QUESTIONS.md (Q40 à Q53). Dans les deux cas, l'option la plus prudente est appliquée en attendant.

## 23/11/2026 — Lot 35 : mise en forme commune des documents

- **Fait** : l'étage n'est plus écrit deux fois (« 2e étage », jamais « étage 2e étage ») et les surfaces, volumes et index s'écrivent à la française (« 45 m² », « 4 521,3 »). Le point final n'est plus doublé, et le blanc avant une virgule a disparu. Les signatures et la mention « Fait à » ne partent plus seules sur une page, et les titres ne restent plus en bas de page séparés de leur suite. On lit aussi « le 1er du mois ».
- **Point délicat, traité** : un bail déjà préparé pour la signature électronique est contrôlé, à son activation, par une empreinte du texte. Changer la mise en page aurait bloqué l'activation des baux préparés avant la publication. Gerimmo garde donc l'ancienne mise en page pour les relire. Un relecteur a vérifié sur 70 dossiers variés que le code de la production actuelle et le nouveau donnent la même empreinte.
- **Vérifié** : sur les six espaces, les 150 variantes gardent le même état qu'avant, et chaque défaut corrigé a été contrôlé dans le texte et à l'image. Les tests nouveaux échouaient tous sur l'ancien code.
- **Reste** : avant la publication, vérifier en production qu'aucun circuit de signature n'attend une activation (plan de publication). Les circuits préparés mais pas encore envoyés seront à préparer de nouveau : un message clair le dit.
- **Retour en arrière** : aucun changement en base ; revenir à la version précédente de l'application suffit.

## 23/11/2026 — Lot 36 : des libellés lisibles à la place des codes de la base

- **Fait** : les documents impriment désormais les mots des écrans au lieu des codes techniques. C'est le cas pour les diagnostics, l'état du mobilier (« Usagé », « Absent »), le mode de règlement, la période d'un terme (« février 2025 — prorata du 15/02 au 28/02 »), l'état d'un incident, d'un devis ou d'une écriture, et les titres de classement. Les prix des devis n'ont plus seize décimales.
- **Documents d'incident** : ils ne reprennent plus les consignes internes de l'écran du gestionnaire (« à requalifier », « à réaffecter »). L'entreprise lit des états neutres : « Signalé », « Terminé », « Refusée »…
- **Vérifié** : 43 cas de test nouveaux (39 échouaient avant). Aucun document n'a changé d'état ni de nombre de pages.
- **Reste** : les catégories d'écriture des documents d'agence (palier 2), vérifiées par tests seulement, faute de dossier fictif d'agence.
- **Retour en arrière** : aucun changement en base.

## 23/11/2026 — Lot 37 : le bon émetteur et le bon destinataire

- **Fait** : chez un propriétaire qui gère lui-même, les documents d'un bail sont émis et signés par le bailleur, et non plus au nom technique de l'espace : bordereau des clés, courriers de charges, demande d'attestation d'assurance… « Votre gestionnaire » et « le bailleur ou son mandataire » n'apparaissent plus que dans une agence. L'ordre et le compte rendu d'intervention partent du donneur d'ordre. Les courriers de recouvrement portent l'adresse postale du locataire.
- **Prudence** : faute d'adresse connue après la sortie, le courrier porte le nom seul : aucune adresse n'est inventée (juriste partie 5, point 1).
- **Vérifié** : 52 cas de test nouveaux, agence comprise (48 échouaient avant), et les PDF des six espaces relus.
- **Reste** : un colocataire parti n'est plus traité comme locataire (lot 46). Le même travail a été fait ensuite dans les e-mails et les écrans du locataire (lot 47).
- **Retour en arrière** : aucun changement en base.

## 23/11/2026 — Lot 38 : chaque document ne propose que les dossiers qu'il accepte

- **Fait** : on ne peut plus préparer un avenant ou un congé du bailleur sur un bail terminé, un accusé de congé sans congé, un avis d'échéance sur un terme payé, un inventaire sur un logement vide. L'acte de cautionnement n'est plus proposé pendant le préavis. Gerimmo refuse aussi un dossier imposé par l'adresse, en disant pourquoi et quoi faire. Un incident des parties communes produit maintenant ses documents, avec l'immeuble.
- **Avis d'un terme passé ou payé en partie** : il dit au passé que l'échéance est passée, ce qui est déjà reçu, ce qui reste à payer, et le total réellement dû à sa date (lot 44).
- **Vérifié** : 68 cas de test nouveaux (38 échouaient avant). Dans les six espaces, plus aucun document n'est proposé puis refusé pour l'état du dossier (lot 46).
- **Reste** : dans un très grand parc, une page de la liste peut montrer moins de 50 dossiers ; le lien « Dossiers suivants » complète (Q48).
- **Retour en arrière** : aucun changement en base.

## 23/11/2026 — Lot 39 : loyers et impayés, des documents qui disent ce que fait Gerimmo

- **Le défaut bloquant est corrigé** : le décompte au prorata imprimait le loyer actuel du bail (710,50 €) au lieu de celui du mois concerné (700 €). Il imprime maintenant la base et la formule de l'appel.
- **Fait** : l'avis et les courriers qui demandent un virement impriment l'IBAN du profil. S'il manque, le PDF est refusé et un lien mène au profil, au lieu d'un tiret. Chaque échéance a son reste dû. Les attestations d'un bail en préavis donnent la date de fin. Le protocole d'apurement reprend le plan enregistré et ne promet plus rien que l'application ne fasse pas. Aucune relance n'est proposée ni préparée pendant un plan d'apurement, et une relance datée du jour de l'activation ou après ne s'enregistre pas ; une relance envoyée avant le plan peut encore être consignée (lots 39 et 44 ; phrase rectifiée le 24/11, la première rédaction disait « ni enregistrée », ce qui ne correspondait pas au code).
- **Révision du loyer prise en cours de mois** : le calcul n'est pas modifié. La lettre dit désormais honnêtement ce qui se passe pour le mois de l'effet (Q43, juriste partie 5, point 6).
- **Vérifié** : 43 cas de test nouveaux, et un rendu avec un IBAN et un plan d'apurement fictifs.
- **Retour en arrière** : aucun changement en base.

## 23/11/2026 — Lot 40 : baux, notice, inventaires et avenants disent ce qui est

- **Fait** : la notice est présentée partout comme un résumé, qui ne remplace pas la notice officielle. Les inventaires sont datés à la signature et l'inventaire de sortie a ses colonnes propres. Une première location imprime « Sans objet » dans la rubrique des travaux. Le bail étudiant n'est plus décrit avec une « durée de droit commun ». L'avenant de remplacement d'un colocataire a ses vraies signatures et choisit le sortant parmi les titulaires. Chaque avenant a une référence stable.
- **Une migration** (20261123170000) : le message de la base qui refuse un contrat individuel sans plafond parle désormais du « loyer maximal applicable au logement entier », comme le contrat. Son retour arrière est écrit et testé.
- **Vérifié** : 43 cas de test nouveaux (37 échouaient avant). Les PDF baux et colocation relus, en texte et à l'image.
- **Non fait** : un contrôle de la date du constat d'inventaire, faute de règle existante. Seules les dates impossibles sont refusées (Q47).
- **Retour en arrière** : script de retour de la migration, puis version précédente de l'application.

## 23/11/2026 — Lot 41 : dépôt, états des lieux, clés et congé

- **Fait** : l'état des lieux de sortie imprime la pièce de chaque écart. Il n'imprime plus les retenues : elles sont décidées après sa signature et figurent dans les deux décomptes (juriste partie 5, point 14). L'état des lieux est daté du jour du constat, et le bordereau des clés du jour de la remise. Un numéro de compteur ou une référence de clé non saisis s'impriment « — ». Pour le congé du bailleur, le catalogue demande ce qu'exige le motif choisi.
- **Livrables mis à jour** : la recette D0.4 et le plan de livraison ne promettent plus le comparatif chiffré dans l'état des lieux de sortie.
- **Vérifié** : 32 cas de test nouveaux, et la famille dépôt-sortie rendue avant et après.
- **Reste** : le décompte des retenues reste bloqué quand une retenue n'a pas de justificatif (Q49).
- **Retour en arrière** : aucun changement en base.

## 23/11/2026 — Lot 42 : charges, travaux et comptabilité

- **Fait** : l'ordre d'intervention donne les heures du créneau et décrit les travaux du devis retenu. Il est refusé pour une mission sans devis. Le comparatif et le récapitulatif suivent l'état réel du dossier. Le journal de clôture indique le logement et la catégorie. La contre-écriture est datée. Une ligne à compléter imprime « à compléter » au lieu de 0,00 €, et l'année en cours porte « document provisoire ».
- **Une migration** (20261123150000) : la première mensualité d'une régularisation étalée tombe au moins un mois après son émission, comme pour l'échéancier de charges. Les régularisations déjà émises ne sont pas modifiées. Le courrier n'annonce plus « un mois avant » quand les dates le contredisent (Q50, juriste partie 5, point 15).
- **Vérifié** : 74 cas de test nouveaux, migration rejouée, retour arrière rejoué, PDF relus.
- **Reste** : le nom du fichier d'un devis et la référence imprimée dessus diffèrent (défaut ancien, Q51).
- **Retour en arrière** : script de retour de la migration, puis version précédente de l'application.

## 23/11/2026 — Lots 43 à 47 : ce que les contre-relectures ont encore trouvé

- **Lot 43** : un test du lot 42 était cassé, et le code est réparé sans toucher au test. Les autres corrections : « non déposé » pour une mission terminée sans compte rendu ; les dates des documents de mandat en clair ; le protocole et l'autorisation de travaux datés à la signature ; une phrase propre à l'inventaire de sortie ; « Le 1er de chaque mois » sur trois écrans.
- **Lot 44 (majeur)** : l'avis d'un terme passé annonçait un total trop bas. Il oubliait les termes suivants déjà échus : 1 120 € au lieu de 1 890,50 €. Les trois avis du jeu d'essai annoncent maintenant le même total vrai. Pendant un plan d'apurement, plus aucun écran ne propose de relance.
- **Lot 45 (majeur)** : la fiche du bail pouvait ouvrir l'ancien résumé de la notice après une mise à jour. La fiche, le récapitulatif et la signature retiennent maintenant le même, le plus récent. Un état des lieux signé sans index de compteur ni nombre de clés n'est plus bloqué pour toujours : il imprime « non relevé » ou « non compté » (Q49, juriste partie 5, point 16).
- **Lot 46** : plus aucun document n'est proposé puis refusé pour l'état du dossier. Un colocataire parti n'est plus traité comme locataire. Chaque « À renseigner » mène à l'écran où l'information se corrige.
- **Lot 47 (majeur)** : chez un propriétaire, les e-mails et les écrans du locataire disaient encore « votre gestionnaire ». Ils disent « votre bailleur », et « gestionnaire » ne reste qu'en agence. Aucun e-mail réel n'a été envoyé.

## 24/11/2026 — Lots 48 et 49 : les derniers constats, et un retrait par prudence

- **Un test qui dépendait de l'heure** : un test des relances sous plan d'apurement réussissait le 23/11 au matin et échouait le soir, parce qu'il comparait une date figée à l'heure réelle. Il a maintenant son horloge figée, sans rien changer à ce qu'il vérifie. En avançant l'horloge jusqu'à sept ans, j'ai trouvé quatre autres tests du même genre : ils sont figés aussi.
- **Corrigé aussi** : chaque « À renseigner » mène à l'écran où l'information manque vraiment, en agence comme chez un propriétaire. En agence, le fil de discussion d'une intervention dit « Gestionnaire » au lieu de « Propriétaire ». Un contrat signé de première location renvoie au texte du contrat. Un duplex dont le nom du lot dit déjà les niveaux ne voit plus son étage répété.
- **Retiré par prudence** : le lot 48 avait aligné la quittance consultée en ligne sur le PDF, par une modification de la base. Le locataire, même un ancien colocataire, aurait alors lu l'adresse, l'e-mail et le téléphone des propriétaires actuels, même après une vente. Et des quittances déjà émises lui seraient devenues inaccessibles tant que la fiche du propriétaire n'aurait pas d'adresse. Ce choix vous revient (Q52). La quittance en ligne reste donc comme aujourd'hui en production. Le retour arrière a été joué sur mon banc, et la version complète reste dans l'historique de la branche.
- **Un recul évité** : la dernière reprise de la règle de l'étage voulait couvrir des saisies rares, mais elle lisait mal une adresse courante (« 1er étage, 2e porte à droite »). Je suis revenu à la règle précédente, plus simple. Les saisies rares d'un duplex peuvent encore répéter un niveau : c'est une limite connue (Q41).
- **Vérifié** : chaque défaut a son test, qui échouait avant la correction. Les six espaces fictifs ont été rendus de nouveau : 108 documents au même état, textes et 148 images identiques, sauf ce qui était visé. Chaque lot a été relu par deux relecteurs, repris, puis contre-relu.

## 24/11/2026 — Entre deux lots : la vérification complète après les lots 35 à 49

- **Passage complet** sur une base d'essai remise à neuf (commit 5f8cf977) : compilation, contrôle des types et du style sans erreur ; 14 961 tests réussis, 31 mis de côté par conception ; les deux fichiers qui ne se chargent que sur l'intégration continue ne sont pas comptés, comme aux lots précédents. Parcours navigateur : 309 réussis du premier coup, 3 mis de côté par conception, 1 réussi seulement au second essai.
- **Le parcours du second essai, expliqué et corrigé** : il vérifie qu'un propriétaire ne peut pas ouvrir l'espace d'une agence par son ancienne adresse. L'application fait ce qu'il faut : elle le renvoie chez lui, sans rien montrer de l'agence. Mais le parcours attendait la fin du chargement de la première page, alors que la redirection arrive parfois avant. Il attend maintenant l'adresse finale, puis vérifie la même chose qu'avant.
- **Contrôle de stabilité** : j'ai rejoué six fois de suite tout le fichier de ce parcours, à deux navigateurs, sans second essai permis. Un autre parcours du même fichier a alors échoué trois fois, parce que deux exécutions simultanées déposaient le même PDF d'essai, ce que la base refuse à juste titre. Chaque exécution a désormais son propre fichier. Nouveau passage de six répétitions : 97 réussis sur 97, au premier essai.
- **Poussé** sur la branche de préproduction (d43eb1a0). Rien n'est publié en production.
- **Suite** : la première passe de recette complète de la phase 3 (chaque écran, chaque bouton, IA activée puis coupée, documents, sécurité et isolation).

## 24/11/2026 — Phase 3, lots 50 à 54 : les 48 défauts de documents de la première passe

La première passe de recette a relu de nouveau tous les documents produits. Elle a confirmé 48 défauts, presque tous de présentation ou de rédaction. Cinq lots les traitent. Chaque lot a été relu par un relecteur indépendant, puis repris sur ses constats. Rien n'est présenté comme conforme.

- **Lot 50 — baux, colocation, notice (8 défauts).**
  - Fait : un bail payé par virement n'imprime plus « Coordonnées bancaires : — ». Il est refusé tant que l'IBAN manque. Le bail meublé généré est classé « à faire signer ». Le résumé de la notice n'annonce plus des « voies d'indemnisation » qu'il ne traitait pas.
  - Vérifié : un test par défaut, documents rendus de nouveau et relus.
  - Relecteur : un vrai défaut. Le lien « Compléter ici » pour l'IBAN manquant menait au mauvais écran. Il mène maintenant au profil de l'espace.
  - Reste : une ligne « eau chaude » encore coupée en fin de ligne ; la personne qui entre dans une colocation par avenant se saisit encore en texte libre (Q45 pour l'IBAN, juriste partie 6, points 1 et 2).
- **Lot 51 — état des lieux, dépôt, cautionnement, congé (14 défauts).**
  - Fait : une grille d'état des lieux coupée par la page redit le nom de la pièce. Le reçu de dépôt tient sur une page. Chaque acte de cautionnement a son propre numéro. Le congé du bailleur n'imprime plus de consignes destinées à l'expéditeur. Le contrat est désigné par sa date dans les documents du dossier de bail (Q55).
  - Vérifié : un test par défaut, documents rendus de nouveau et relus.
  - Relecteur : aucun défaut bloquant. Deux petits : une phrase de vétusté imprimée à tort, et deux formes d'apostrophe. Corrigés au lot 53.
  - Reste : le signe « € » peut encore passer seul à la ligne ailleurs que dans le cautionnement (Q54) ; trois formules du congé pour vendre sont à faire vérifier (juriste partie 6, points 4 à 6).
- **Lot 52 — loyers, révision, attestations (10 défauts, dont un en partie).**
  - Fait : le décompte au prorata tient sur une page. L'IBAN s'imprime par groupes de quatre. La lettre de révision cite la date de la demande, les indices à deux décimales et l'origine de l'indice. Le dossier pour la CAF se dit « récapitulatif » partout (Q56).
  - Relecteur : **un vrai défaut dans la correction elle-même.** Le décompte au prorata ne tenait sur une page que sans image de signature. Avec une signature enregistrée, la fin du document repartait en page 2. Corrigé, puis prouvé sur un rendu réel avec une signature et deux locataires.
  - Relecteur, suite : un IBAN mal saisi pouvait être regroupé en un IBAN faux. Il n'est regroupé que si sa clé de contrôle est juste ; sinon la saisie est imprimée telle quelle.
  - Reste : le nom du titulaire du compte n'est pas imprimé (Q45) ; dans un cas extrême, l'avis d'échéance fait deux pages, mais sa fin part entière.
- **Lot 53 — impayés (3 défauts).**
  - Fait : le solde reste sous le tableau qu'il totalise. La mise en demeure n'imprime plus de consigne destinée à l'expéditeur : elle est donnée à l'écran, sous le bouton. Les courriers d'impayés sont archivés avec leur date (Q57).
  - Relecteur : **un vrai défaut dans la correction elle-même.** Sur un relevé de dette de 36 à 38 lignes, soit un bail de trois ans environ, la signature partait seule en page 3. Corrigé : le solde est la dernière ligne du tableau, et la fin du document n'est jamais coupée.
  - Vérifié : relevés rendus de 1 à 45 lignes, avec et sans image de signature.
  - Reste : le protocole d'apurement n'a pas reçu cette correction, parce qu'il se signe en ligne (Q40) ; mention du mode d'envoi sur la mise en demeure (juriste partie 6, point 8).
- **Lot 54 — charges, travaux, comptabilité (13 défauts, dont un non corrigé et un en partie).**
  - Fait : les trois courriers de charges sont signés. Les consignes destinées à l'utilisateur sortent du courrier. L'ordre d'une mission déjà terminée est « établi pour le dossier ». Le comparatif ne parle de « comparaison des offres » que s'il y a plusieurs entreprises (Q58).
  - Relecteur : aucun défaut bloquant, six points repris. Les deux principaux : la période d'occupation n'est imprimée que si elle est certaine (Q60) ; l'ordre d'intervention se signe à la main, sans image enregistrée (Q61).
  - Non corrigé : l'autorisation de travaux ne dit pas qui autorise qui. C'est une question pour le juriste (partie 6, point 9).
  - Reste : avec la signature ajoutée, quelques variantes très longues gagnent une page (64 cas sur 504 essayés), toujours avec leur fin entière ; un compte rendu peut encore imprimer « Cause constatée : — ».
- **Dernière relecture des reprises des lots 52 et 53** : aucun défaut bloquant. Deux petits points corrigés.
- **Conséquence pour la publication** : ces corrections changent la mise en page de documents qui se signent en ligne. Un dossier préparé mais pas encore envoyé devra être préparé de nouveau (Q40, complétée). En production, aucun dossier n'est dans ce cas le 24/11.
- **Vérification complète après les lots 50 à 54** : 15 183 tests réussis. Les 2 seuls fichiers en échec sont ceux qui ne tournent que dans la vérification automatique du dépôt : c'est attendu sur mon banc. Parcours navigateur : 307 réussis, 1 en échec deux fois de suite. La cause : une capture d'écran prise trop tôt ; l'écran lui-même était juste. Le parcours est corrigé, et le contrôle répété est en cours : je ne l'annonce pas encore comme réussi.
- **Tests de rendu réel** : vérifié, ils tournent aussi dans la vérification automatique du dépôt (elle dispose du navigateur nécessaire).
- **Suite, même jour** : le parcours corrigé a été rejoué quatre fois de suite, sans nouvel essai automatique : 17 réussites sur 17. Un premier contrôle, où les copies tournaient en même temps, avait échoué : elles se disputaient le même réglage. Les lots 50 à 54 sont poussés sur la branche de préproduction. Rien n'est publié en production.
- **Nouvelles questions** : Q54 à Q61 dans QUESTIONS.md, et la partie 6 de JURISTE.md.

## 24/11/2026 — Décisions du dirigeant reçues

- **Reçu** : vos réponses aux questions Q1 à Q53. Vingt-quatre options sont confirmées. Les autres décisions sont recopiées mot pour mot dans QUESTIONS.md, colonne « Décision du 24/11/2026 ». Vos règles générales sont notées : tout respecte les textes ; rien n'est « conforme » sans texte officiel lu ; le projet reste simple à reprendre par un informaticien ; je ne publie qu'après votre message « je valide la publication ».
- **Accès aux sites officiels** : approuvé par vous le 24/11 (Q5). J'ai lu les fiches de service-public, des impôts et de la CNIL. Ce qui a été lu est consigné dans TEXTES-OFFICIELS-LUS-2026-11-24.md.
- **Légifrance** refuse les lectures automatiques. Aucun article de loi n'a donc été lu mot à mot. Choix prudent, en attendant votre réponse (Q62) : une fiche officielle lue suffit pour une règle de fond. Ce qui demande le mot à mot d'un article, ou repose sur un texte de 2026 non lu, n'est pas corrigé et reste dans JURISTE.md.
- **Réponses aux questions du juriste** : reçues le 24/11 (REPONSES-JURISTE.md). Ce n'est pas une consultation signée, et leur règle est que le texte de loi relu l'emporte. Aucune question n'est donc retirée de JURISTE.md, et rien n'est corrigé sur leur seule base.
- **Contrôle de la production, en lecture seule, le 24/11** : 10 comptes en tout, dont 2 créés le 19/11, aucun autre depuis le 14/11. Aucune ancienne demande de signature « télécharger, signer, redéposer ». Aucun appel de charges. Aucune régularisation de charges. Un seul circuit de signature, celui d'un bail, terminé. La table de liste d'attente que vous avez citée est vide.
- **Ce que ce contrôle règle** : aucune liste à faire pour Q27 et Q50 ; l'ancien écran de signature peut être retiré (Q21). **Ce qu'il ne règle pas** : je ne peux pas dire si les 2 comptes du 19/11 sont de vraies personnes. Vous seul le savez (Q64).
- **Deux alertes lues sur les sites officiels** : la référence légale de la mention « TVA non applicable » aurait changé le 01/09/2026, avec des sources officielles qui ne disent pas toutes la même chose ; un nouveau modèle de bail s'applique depuis le 01/10/2026. Les deux sont posées au juriste (partie 6, points 13 et 14).
- **Plan d'application de vos décisions, en sept lots** (aucun n'est encore fait) :
  - **D1 — écrans** : signature électronique proposée en premier ; liens vers Statistiques et Journal sur le tableau de bord ; motif du retrait d'une évaluation lu par le client qui a noté ; mention « rédigé avec l'aide de l'IA » sur chaque article (Q11, Q18, Q20, Q13).
  - **D2 — révision du loyer** : date limite affichée, second rappel 30 jours avant, refus au-delà ; révision appliquée au premier terme qui suit la demande ; date limite au calendrier (Q23, Q43, Q34).
  - **D3 — dossier du bail et sortie** : notice officielle déposée par le bailleur, envoi en signature bloqué sans elle ; avertissement quand il y a plusieurs diagnostics ; deux décomptes alignés ; date et source des repères fiscaux (Q46, Q28, Q49, Q38).
  - **D4 — envois et conditions** : relance à la main ouverte ; cinquième envoi automatique avec son interrupteur ; nouvelle version des conditions avec accord exprès. L'ouverture des envois et le mode commercial se régleront le jour de la publication (Q24, Q37, Q15, Q6, Q16).
  - **D5 — ancien parcours de signature** : retrait de l'écran et de son code, le contrôle de la production étant fait (Q21).
  - **D6 — facture de l'artisan fabriquée par Gerimmo** : avec mandat, validation de chaque facture, numérotation propre et acompte ; fermée jusqu'à l'accord d'un expert-comptable (Q14).
  - **D7 — vendeur Sauve Expert** : en attente de sa forme, de son SIREN, de son adresse, de son régime de TVA et du médiateur (Q7, Q63).
- **Restent à faire avec vous** : la nouvelle clé des sauvegardes (Q9) ; le référentiel unique (Q2) ; le guide de reprise pour un informaticien. Le point « Antivirus à installer » est noté en fin de QUESTIONS.md et de JURISTE.md (Q8).

## 24/11/2026 — Décisions du dirigeant, lot D1 (écrans)

- **Fait** : signature électronique proposée en premier, papier toujours possible (Q11) ; liens vers Statistiques et Journal sur le tableau de bord, menu resté court (Q18) ; seul l'auteur d'une note lit le motif de son retrait, l'artisan ne lit rien (Q20) ; mention « Rédigé avec l'aide de l'IA » sur chaque article préparé avec l'IA et à la fin du post Facebook (Q13).
- **Deux reprises après relecture.** Première relecture, deux vrais défauts sur Q11 : en agence, le bouton mis en avant menait à un refus ; et la signature était annoncée « en premier » alors que le service était fermé. Corrigés : elle n'est mise en avant que là où elle peut servir. Seconde relecture, un défaut créé par la correction de Q20 : les évaluations d'artisans disparaissaient de l'export complet d'un espace. Corrigé.
- **Choix pris sur votre délégation** (« Fais soit selon les lois, sois selon ce que tu juge le plus pertinent par rapport à la vision de Gerimmo ») : pas de mention sur les listes d'articles, ni sur un article écrit entièrement à la main ; le locataire lit le motif pour sa propre note, l'espace ne lit plus celui de la note de son locataire.
- **Vérifié** (lots D1 et D2 ensemble, sur le dernier état) : 15 444 tests réussis ; les 2 seuls fichiers en échec sont ceux qui ne tournent que dans la vérification automatique du dépôt ; 314 parcours navigateur réussis au premier essai, aucun instable. Poussé sur la branche de préproduction. Rien n'est publié en production.
- **Reste** : Q67 à Q69 dans QUESTIONS.md ; les aperçus du post Facebook ne montrent ni le lien ni la mention ; une phrase dite deux fois sur l'écran du bail. À la publication, la base doit être mise à jour avant le code.

## 24/11/2026 — Décisions du dirigeant, lot D2 (révision du loyer)

- **Fait** : date limite de révision affichée, second rappel 30 jours avant, refus au-delà (Q23) ; la même date au calendrier (Q34) ; nouveau loyer appliqué au premier mois qui suit la demande, et la lettre le dit (Q43). Bail révisable le 15/10 : demande le 15/10, novembre est le premier mois révisé ; demande le 03/12, janvier ; demande le 16/10 de l'année suivante, la révision de l'année passée est refusée.
- **Quatre passages, trois reprises.** Chacune des trois premières relectures a trouvé un vrai défaut : l'année qui suit une révision perdue, le calcul rattrapait deux années d'indice ; le même rattrapage passait encore quand le trimestre était mal saisi ; l'indice de la révision suivante était accepté pour les baux commençant entre janvier et mi-avril. Tous corrigés. Exemple : bail du 15/10/2023, 700 €, aucune révision en 2024, révision en 2025 : 742,00 € avant, 720,39 € maintenant (calcul sur un an).
- **Choix pris sur votre délégation** : après une année perdue, calcul sur un an avec l'indice de l'année précédente ; une demande antidatée ne fait pas gagner un mois ; révision refusée pour un bail terminé ; le renvoi à la fiche Service-Public est retiré de la lettre au locataire.
- **Vérifié** : la quatrième relecture a refait le calcul de son côté sur 1 400 baux et 97 790 demandes : aucun écart. Verdict : « juste et sûr », sans défaut bloquant. Vérification complète et préproduction : voir l'entrée du lot D1. Rien n'est noté « conforme » : les points de droit sont dans JURISTE.md, partie 7.
- **Reste** : des points mineurs pour un petit lot à venir (refuser un indice égal à celui du bail, un message plus clair quand il n'y a rien à réviser, un parcours navigateur de plus, un mot de la lettre) ; trois limites connues, dont le bail repris en cours de route (Q70) ; Q71 à Q73 ; un point découvert en passant, à examiner à part : la répartition fiscale des paiements suit l'ordre d'enregistrement et non la date (Q73).

- **Relecture des écrans de la première passe : 224 défauts confirmés**, dont 21 majeurs et 203 mineurs. Beaucoup sont comptés deux fois, une fois sur téléphone et une fois sur ordinateur. Ils seront traités dans des lots à venir : artisan 26, locataire 26, pages publiques 27, propriétaire 52, super admin 93. Aucun n'est encore corrigé.
- **Vendeur (Q7, Q63)** : entrepreneur individuel, et non société, sous le nom commercial SAUVEXPERT. Vos décisions : « TVA non applicable » pour l'instant, adresse publiée, ventes ouvrables sans médiateur. Risque signalé (Q65) ; activité déclarée « formation continue d'adultes », à voir avec l'expert-comptable (Q66). Le lot D7 reste à faire.

## 24/11/2026 — Décisions du dirigeant, lot D3 (notice, diagnostics, retenues, repères fiscaux)

- **Fait** : le bailleur dépose lui-même la notice d'information, et l'envoi du bail en signature électronique est bloqué sans elle ; la signature sur papier n'est pas bloquée, l'écran rappelle d'annexer la notice (Q46). Un avertissement s'affiche quand un logement a plusieurs diagnostics de performance énergétique ; la règle de choix n'est pas changée (Q28). Chaque retenue sur le dépôt doit avoir sa pièce, un devis suffit : sans elle, les deux décomptes sont bloqués, et « Non fourni » ne s'imprime plus (Q49). Le réglage des repères fiscaux enregistre la source du contrôle avec sa date, affichées aux propriétaires (Q38).
- **Deux reprises après relecture.** Première relecture, un défaut bloquant sur Q49 : un même devis ne pouvait justifier qu'une seule retenue, et les décomptes restaient bloqués. Corrigé : une pièce déjà rangée se rattache sans copie, sous contrôle de la base. Seconde relecture, aucun bloquant, cinq points mineurs : la pièce ne peut plus venir du dossier d'un autre locataire, d'un autre logement ou d'un autre bail ; une pièce purgée se remplace. La notice n'est exigée que pour un bien d'habitation.
- **Ce que Gerimmo ne fait pas** : il ne fournit pas le texte officiel de la notice et ne vérifie pas le fichier déposé ; la règle « le diagnostic le plus récent décide » n'est pas codée ; aucune valeur, date ni source des repères fiscaux n'est écrite en production.
- **Vérifié** : chaque commit apporte ses tests (unitaires, de base, parcours navigateur) et six migrations, chacune avec son retour arrière. **La vérification complète est en cours** : son résultat n'est pas connu. Le lot est fait localement, il n'est pas encore poussé sur la branche de préproduction. Rien n'est publié en production. Rien n'est noté « conforme » : les points de droit sont dans JURISTE.md, partie 8.
- **Reste** : la notice officielle jointe par Gerimmo (texte non lu, Q62) ; à la publication, les six migrations `20261124180000` à `20261124230000` avant le code, puis la saisie des repères fiscaux avec leur source dans la console ; un bail « prêt » mais non envoyé est à préparer de nouveau après le dépôt de la notice. Questions notées, pas encore numérotées dans QUESTIONS.md : durée de conservation de la notice déposée, accès du locataire à la notice, pièce exigée dès la saisie d'une retenue, pièces liées à un mandat ou rapports de diagnostic non contrôlés.

## 24/11/2026 — Phase 3, lot 61 : les défauts d'écran de l'espace du locataire

- **Fait** : les 26 défauts relevés côté locataire (17 défauts différents, comptés sur téléphone et sur ordinateur) sont traités, sauf un. Mes demandes : la discussion d'une intervention est placée sous sa demande. Mes paiements et la FAQ ne disent plus « rien à demander » quand un document attend les informations de l'émetteur. La page « Mes données personnelles » reprend le bandeau du compte et renvoie vers le gestionnaire ou le bailleur. Plusieurs textes et zones tactiles sont corrigés.
- **Non modifié** : le texte de la politique de confidentialité, qui promet un téléchargement des données que le locataire ne trouve pas (défaut E141). C'est une question pour vous, à traiter avec Q15.
- **Une reprise après relecture** : aucun défaut bloquant, six points mineurs, corrigés. Exemples : l'ancien locataire est renvoyé vers son bailleur ou son gestionnaire ; « loyers et charges appelés » remplace « échus » ; le lien de confidentialité retrouve une zone de 44 px au doigt.
- **Vérifié** : chaque commit apporte ses tests et un parcours navigateur qui pose lui-même son état. Aucune migration, aucun droit ni règle de lecture touchés. **La vérification complète est en cours** : son résultat n'est pas connu. Le lot est fait localement, il n'est pas encore poussé. Rien n'est publié en production.
- **Reste** : E141 ; trois questions notées, pas encore numérotées dans QUESTIONS.md (la carte « données d'une location » aussi pour le propriétaire et l'agence ; « en principe, rien à demander » quand l'émetteur ne se lit pas ; la carte du plan de paiement pour un terme non échu payé en partie) ; un nom d'espace long est coupé sous « Urgence » sur téléphone ; un calcul de fond peut échouer si un espace est supprimé pendant son passage (rare). Les autres espaces de la relecture des écrans (artisan, pages publiques, propriétaire, super admin) ne sont pas dans ce lot.

## 24/11/2026 (nuit) — Point d'arrêt et de reprise (changement de modèle, quota)

- **Poussé et vérifié** (préproduction `claude/palier-1-preproduction`, commit `fde4cbb4`) : décisions D1 à D3, écrans du locataire. Vérification complète réussie (329 parcours, seuls les deux échecs attendus du banc aux tests unitaires).
- **Fait, relu, NON encore vérifié en entier, NON poussé sur la préproduction** — sauvegardé sur deux branches :
  `claude/sauvegarde-banc-principal` (dans l'ordre : vendeur D7, écrans de l'artisan lot 60, congés T1, bail/caution/colocation T2, dépôt/charges/état des lieux T3, petites reprises en cours) et `claude/sauvegarde-banc-vendeur` (reprises du vendeur et médiateur, textes T4 avec conditions du 24/11 et conservation dix ans, décisions D4 = Q15/Q24/Q37, retrait de l'ancien écran D5 en cours).
- **En cours au moment de l'arrêt** : relecture de T3, petites reprises (lot 60 et T2), relecture de D4, lot D5.
- **Reste, dans l'ordre** : 1) finir ces quatre travaux et reprendre ce que les relectures trouvent ; 2) lot « case mariés ou pacsés » (double relecture) ; 3) réunir les deux branches de sauvegarde en une (conflits attendus : `ordre-migrations.txt`, manifeste des migrations, `vitest.config.ts`, LISEZ-MOI des retours ; le banc doit recevoir un « type de vendeur » fictif) ; 4) UNE vérification complète groupée, puis pousser sur la préproduction ; 5) défauts d'écran MAJEURS seulement (public, propriétaire, six de la console) ; 6) mettre à jour QUESTIONS.md, JURISTE.md (points à retirer/alléger/ajouter listés dans les notes), wiki ; 7) seconde passe complète (IA activée puis coupée) ; 8) livraison.
- **Où lire le détail** : `livrables/notes-banc/` (notes de chaque lot, rapports de relecture, liste des petites reprises), `livrables/recueil/` (analyses du recueil), `DECISIONS-2026-11-24.md`, `QUESTIONS.md` (Q75 à Q77). Rien n'est publié en production ; rien n'est noté « conforme ».

## 24-25/11/2026 — Lot D7 : le vendeur des abonnements, et ses deux reprises

- **Fait** : l'identité du vendeur (entrepreneur individuel) se saisit dans la console, sans valeur écrite dans le code ; nom suivi de « EI » contrôlé ; SIREN et SIRET sur les mentions légales ; aucune première souscription sans vendeur complet, agence comprise ; plus aucune page ni courriel ne promet un médiateur qui n'existe pas. Première reprise (même commit que le lot T4) : nouvelle version des conditions du 24/11, dont l'article 17 reste vrai sans médiateur ; sans médiateur, un particulier ne peut pas souscrire par défaut (articles L612-1 et L616-1 du recueil, Q75). Seconde reprise : réglage à part « Vente aux particuliers sans médiateur », avec une case « j'ai lu les deux articles » et une décision datée ; choix du « type de vendeur ».
- **Vérifié** : lot D7 — 30 tests nouveaux réussis ; 62 fichiers liés, 1 109 tests réussis ; suite complète 15 634 tests réussis, 3 en échec hors du lot (environnement d'essai) ; relecture : aucun défaut bloquant, 3 importants et 9 mineurs, tous repris ensuite. Première reprise : relecture sans défaut bloquant, 1 important et 9 mineurs, repris. Seconde reprise : 245 fichiers liés, 4 400 tests réussis, 4 en échec, les mêmes qu'avant le lot ; 169 tests échouent sur le code d'avant (les tests prouvent bien le changement).
- **Reste** : la seconde reprise n'est pas relue ; construction, parcours navigateur et suite complète non rejoués ; le jour de la publication : quatre migrations avant le code, type de vendeur et identité complète à saisir (Q76), archivage des conditions, en-tête des factures dans votre compte Stripe (Q80) ; médiateur à désigner, ou votre décision datée (Q75) ; questions Q78 à Q83.
- **État** : non encore vérifié en entier, non poussé sur la préproduction ; sauvegardé sur `claude/sauvegarde-banc-principal` (lot D7, `e9e46692`) et `claude/sauvegarde-banc-vendeur` (reprises `6b9d9e01` et `a1093368`). Rien n'est publié en production ; rien n'est noté « conforme ».

## 24-25/11/2026 — Lot 60 : les écrans de l'espace de l'artisan, et leur reprise

- **Fait** : 26 défauts relevés (18 différents) : 15 corrigés (l'aide mène à l'assistance, onglets lisibles à 390 px, « Ma fiche entreprise » partout, dates à garder libres dans l'agenda, adresse lue dans les coordonnées, « démarrer sans rendez-vous » mis au second plan…) et 3 déjà corrigés par le lot 61. Reprise, faite avec les petites reprises du lot T2 : libellé de l'export qui promettait trop, phrase « Sur place » (le locataire ne lit la discussion que s'il a un compte), onglets entre 421 et 470 px, tests, compteur de l'agenda, lien d'aide, double mise en garde.
- **Vérifié** : 76 parcours navigateur réussis ; captures avant et après à 390 et 1 440 px ; relecture : rien de bloquant, 2 défauts importants (des textes) et 7 mineurs. Reprise : 80 parcours réussis, aucun échec, aucun instable ; 7 fichiers de tests liés, 161 tests réussis (contrôle fait par le coordinateur, l'agent ayant été arrêté par la limite de quota).
- **Reste** : le point R9 (renvois possibles entre deux pages en cas de panne, facultatif) n'est pas fait ; la reprise n'a pas de rapport de relecture ; hors des 26 défauts : la carte « Dates proposées » de l'accueil, un volet sans chevron, des liens discrets non soulignés ailleurs ; questions Q88 à Q90.
- **État** : non encore vérifié en entier, non poussé sur la préproduction ; sauvegardé sur `claude/sauvegarde-banc-principal` (`9c54271c`, reprise `4a410eda`). Rien n'est publié en production.

## 24-25/11/2026 — Lot T1 : les congés du bailleur et du locataire, d'après le recueil

- **Fait** : le congé du bailleur n'est plus accepté un jour trop tard (réception + préavis au plus tard le dernier jour du bail ; la date limite s'affiche) ; congé pour vendre d'un logement nu : les cinq alinéas de l'article 15 II reproduits mot pour mot, conditions de la vente exigées, notice de 2017 annoncée (à joindre par le bailleur) ; préavis d'un mois en zone tendue seulement si la lettre du locataire précise et justifie le motif ; « réception » au lieu de « première présentation » ; reprise refusée à une SCI non familiale en location nue ; question « logement acheté déjà loué ». Une migration, avec son retour arrière.
- **Vérifié** : exemples de la notice reproduits ; même date limite dans la base et dans l'application sur 2 × 1 461 termes ; 113 essais de documents : 103 PDF, 8 refus et 2 « incomplets » attendus ; suite complète : 15 704 tests réussis, échecs seulement dans les fichiers déjà connus ; parcours navigateur réussi. Relecture : rien de bloquant, aucun défaut important, 6 mineurs ; 33 604 termes et 7 560 réceptions recalculés sans écart ; 150 PDF relus. Quatre mineurs repris dans le commit du lot T3.
- **Reste** : le sens de « terme » (dernier jour ou anniversaire) et le meublé sont posés au juriste (JURISTE.md, partie 9) ; relire une fois les cinq alinéas sur Légifrance ; les congés enregistrés sous l'ancienne règle ne sont pas comptés (Q105) ; à la publication, la migration passe avant le code ; questions Q102 à Q106.
- **État** : non encore vérifié en entier, non poussé sur la préproduction ; sauvegardé sur `claude/sauvegarde-banc-principal` (`75128ffb`). Rien n'est publié en production ; rien n'est noté « conforme ».

## 24-25/11/2026 — Lot T2 : bail, cautionnement et colocation, d'après le recueil

- **Fait** : l'acte de cautionnement est refusé à un bailleur société hors SCI familiale (sauf étudiant non boursier), et tant que le garant n'est pas rattaché à un colocataire ; résumé de la notice corrigé (majoration de 10 % du dépôt rendu en retard) et version de la notice à déposer indiquée ; montant de la première échéance comme le contrat type ; activité et garant de l'agence ; clause résolutoire et article 5 I mot pour mot ; clause de solidarité conditionnelle pour deux époux ou partenaires pacsés ; bail nu à durée réduite refusé, rubrique retirée du bail meublé. Aucune migration.
- **Vérifié** : 93 fichiers de tests liés, 2 012 tests réussis ; suite complète : 15 754 réussis, échecs seulement dans les fichiers déjà connus ; argent : premier terme identique à l'appel de loyer sur 50 764 cas (l'ancien calcul s'écartait d'un centime dans 9 973) ; 13 824 rendus archivés identiques, donc les baux déjà préparés gardent leur empreinte ; 36 PDF, 3 refus et 1 « incomplet » attendus ; 11 parcours navigateur sur 11. Relecture : rien de bloquant, 1 défaut important (la base applique encore les six mois à des époux) et 6 mineurs.
- **Reste** : la reprise est faite avec les petites reprises (commit `4a410eda`, 80 parcours réussis) mais sans rapport de relecture ; le calcul des six mois pour des époux attend la case « mariés ou pacsés » (en cours) ; baux et actes de cautionnement « prêts » mais non envoyés à préparer de nouveau (Q40) ; rubriques « le cas échéant » du contrat type non faites ; questions Q107 à Q111.
- **État** : non encore vérifié en entier, non poussé sur la préproduction ; sauvegardé sur `claude/sauvegarde-banc-principal` (`13495037`, reprise `4a410eda`). Rien n'est publié en production ; rien n'est noté « conforme ».

## 24-25/11/2026 — Lot T3 : dépôt de garantie, charges, état des lieux et pièces, d'après le recueil

- **Fait** : reçu de dépôt avec le plafond qui suit le bail (un ou deux mois) ; « adresse du nouveau domicile ou du lieu d'hébergement » à l'état des lieux de sortie ; complément de charges ancien : plus de refus « prescrit », un avertissement et une case à cocher ; avant le bail, et pour une caution, pièces demandables limitées à la liste du décret (34 textes recopiés mot pour mot) ; information de la caution d'un impayé sous un mois signalée à l'écran ; terme d'un bail commencé un 29 février corrigé ; quatre petites reprises du lot T1. Une migration, avec son retour arrière.
- **Vérifié** : 52 tests nouveaux (dont 9 en base) ; suite complète : 15 693 réussis, échecs seulement dans les fichiers déjà connus ; argent au centime (complément de 1 234,56 €, étalement de 1 200,05 € en douze mensualités exactes) ; 34 PDF et 1 « incomplet » attendu ; 7 parcours navigateur réussis. Relecture : rien de bloquant, 2 défauts importants — la confirmation se contourne par un appel direct à la base (recul par rapport à avant), et le libellé libre des pièces est retiré aussi à un locataire sorti et à un propriétaire mandant — et 6 mineurs.
- **Reste** : la reprise du lot T3 est **en cours** (entrée plus bas) ; mineurs non traités (note de chauffage collectif, état des risques, domicile du bailleur en agence…) ; questions Q112 à Q115.
- **État** : non encore vérifié en entier, non poussé sur la préproduction ; sauvegardé sur `claude/sauvegarde-banc-principal` (`978be58b`). Rien n'est publié en production ; rien n'est noté « conforme ».

## 24-25/11/2026 — Lot T4 : vente et données, d'après le recueil

- **Fait** : factures gardées dix ans au lieu de six (loi n° 2026-534 du recueil), dans les purges programmées, les conditions, la page de confidentialité et la console ; rien n'est supprimé ni raccourci ; une archive de compte fermé ne disparaît plus avant la suppression du client chez Stripe ; le courrier d'impayé part aussi sous la nouvelle version des conditions ; l'annexe OpenAI des conditions décrit les trois envois réels ; « article 293 B » en toutes lettres. Quatre migrations (avec le lot D7), chacune avec son retour arrière.
- **Vérifié** : suite complète du premier commit : 15 469 tests réussis ; 15 fichiers en échec (6 tests), aucun venant du lot (service absent, ou même échec sur le code d'avant) ; 147 tests nouveaux ; contre-épreuve de la migration du courrier : sans elle, 3 tests échouent. Relecture : aucun défaut bloquant, 1 important (la fiche du client chez Stripe n'aurait jamais été supprimée à dix ans) et 9 mineurs, repris dans la seconde reprise (245 fichiers liés, 4 400 tests réussis).
- **Reste** : facture fabriquée pour l'artisan reportée (Q14) ; deux pages de test à relever sur un vrai serveur ; suite complète, construction et parcours navigateur non relancés après la seconde reprise ; migrations à jouer avant le 1er janvier 2027 au plus tard ; questions Q84 à Q87.
- **État** : non encore vérifié en entier, non poussé sur la préproduction ; sauvegardé sur `claude/sauvegarde-banc-vendeur` (`6b9d9e01`, `a1093368`). Rien n'est publié en production ; rien n'est noté « conforme ».

## 24-25/11/2026 — Lot D4 : vos décisions Q15, Q24 et Q37, et sa reprise

- **Fait** : cinquième envoi automatique (relance d'une demande de report de rendez-vous) avec son interrupteur, fermé à la livraison (Q37) ; la relance de loyer envoyée d'un clic suit l'interrupteur de la relance automatique, l'accord des espaces restant exigé pour l'automatique (Q24) ; conditions du 24/11 avec accord exprès de l'abonné au prochain acte, par une case non cochée, sans jamais rien couper (Q15). Reprise : un accord ne s'enregistre plus pour une version non archivée ; pas de nouvelle version archivée tant qu'il existe un abonné actif et que l'annonce par courriel n'est pas écrite ; une relance à la main ne repart plus seule, sans trace. Deux migrations, avec leur retour arrière.
- **Vérifié** : 291 fichiers liés : 5 777 tests réussis, aucun en échec (7 fichiers ne démarrent pas sans le banc, comme sur le code d'avant) ; 49 tests échouent sur le code d'avant. Relecture : rien de bloquant, 3 défauts importants et 4 mineurs. Reprise : 322 fichiers liés, 6 002 tests réussis, 5 échecs dans 10 fichiers, tous liés à l'environnement d'essai.
- **Reste** : la reprise n'est pas relue ; l'ordre de sa migration (après l'archivage des conditions, selon l'auteur) est à revérifier avant le plan de publication ; parcours navigateur non joués ; questions Q91 à Q98.
- **État** : non encore vérifié en entier, non poussé sur la préproduction ; sauvegardé sur `claude/sauvegarde-banc-vendeur` (`3ed997a1`, reprise `3788220b`). Rien n'est publié en production.

## 24-25/11/2026 — Lot D5 : votre décision Q21, l'ancien parcours « télécharger, signer, redéposer » retiré

- **Fait** : l'écran du locataire, son action et le courriel « Document à signer » sont retirés ; la signature électronique et le dépôt du bail signé sur papier ne sont pas touchés ; en base, rien n'est supprimé : une migration retire seulement trois droits, et s'arrête d'elle-même si une ancienne demande est encore en attente.
- **Vérifié** : contrôle des types et du style sans erreur ; 135 fichiers liés : 2 336 tests réussis, 1 échec déjà présent avant le lot (chaîne des retours arrière, reprise ensuite avec le lot D4) ; nouveau test en base (7 cas).
- **Reste** : le jour de la publication, refaire en lecture seule le contrôle des anciennes demandes (attendu : 0) avant la migration ; parcours navigateur de l'espace du locataire à rejouer ; pas de rapport de relecture dans les notes ; nettoyage des fonctions restantes dans un lot à part.
- **État** : non encore vérifié en entier, non poussé sur la préproduction ; sauvegardé sur `claude/sauvegarde-banc-vendeur` (`cb731af9`). Rien n'est publié en production.

## 24-25/11/2026 — Défauts d'écran majeurs restants (pages publiques et console)

- **Fait** : dix défauts vus un par un sur le code actuel : neuf traités, un déjà réglé par les lots D7 et T4 (annexe OpenAI des conditions). Outil public de calcul de l'IRL : plus aucun indice prérempli (il affichait un montant et une lettre sans indice lu chez l'Insee) ; page de confidentialité datée de son propre texte ; lien de signature non valable : « un document à signer » ; console : bouton qui menait à un renvoi retiré, « actions faites par ce compte » nommées comme elles sont, champ lisible à 390 px, collecte de veille et publication Facebook proposées seulement quand elles peuvent marcher, Stripe en vert seulement s'il est relié. Espace du propriétaire : aucun défaut majeur. Aucune migration.
- **Vérifié** : 24 tests échouent sur le code d'avant ; après, 87 fichiers liés, 1 918 tests réussis ; contrôle des types et du style sans erreur. Parcours navigateur écrits mais non lancés ; captures à prendre.
- **Reste** : vos réponses du 25/11 (Q99 à Q101) — page de confidentialité datée de sa modification : rien à changer ; exemples de l'outil IRL en texte grisé seulement, et diffusion Facebook masquée tant que la Page n'est pas vérifiée : **décidé, à appliquer** (autre agent) ; trois lignes fictives laissées par erreur sur le banc partagé (demandes de contact) ; défauts mineurs reportés (votre décision).
- **État** : non encore vérifié en entier, non poussé sur la préproduction ; sauvegardé sur `claude/sauvegarde-banc-vendeur` (`b04d89f1`). Rien n'est publié en production.

## 25/11/2026 — En cours : reprise du lot T3

- **Fait** : en cours ; rien de terminé à ce jour.
- **Vérifié** : rien encore.
- **Reste** : les huit points de la relecture : la confirmation d'un complément de charges ancien doit aussi être demandée par la base (migration additive, test en base) ; rendre le libellé libre des pièces à un locataire sorti et à un propriétaire mandant ; e-mail qui coupe le texte du décret ; deux noms de pièces à aligner sur le recueil ; pièce unique impossible à redemander ; en-tête « Article 22 » du reçu de dépôt en meublé ; terme des baux étudiants à dire et à tester. Argent et sécurité : relecture ensuite.
- **État** : en cours ; non encore vérifié en entier, non poussé sur la préproduction.

## 25/11/2026 — En cours : case « mariés ou pacsés » au bail (votre décision du 24/11)

- **Fait** : en cours ; rien de terminé à ce jour.
- **Vérifié** : rien encore.
- **Reste** : une donnée au bail (migration additive, avec retour arrière), saisie à la préparation d'un bail à deux locataires ou plus ; clause du bail et libellés des écrans de colocation ; quand la case est cochée, plus de fin de solidarité six mois après le départ d'un des deux (calcul de la base, et appels et relances qui en dépendent) ; aucun départ déjà enregistré n'est modifié ; double relecture (argent, document légal).
- **État** : en cours ; non encore vérifié en entier, non poussé sur la préproduction.

## 25/11/2026 — Fusion des deux arbres et corrections

- **Fait** : les deux branches de sauvegarde sont réunies en une seule, `claude/palier-1-fusion` (d'un côté le vendeur D7, le lot 60, les textes T1 à T3 avec la reprise T3, la case « mariés ou pacsés » ; de l'autre les reprises du vendeur, le lot T4, les lots D4 et D5, les défauts d'écran majeurs et vos décisions du 25/11, Q100 et Q101). Sept commits repris un par un ; conflits seulement dans les listes de migrations et de tests, réglés en réunissant les deux listes dans l'ordre des dates ; contrôle de non-perte : aucun écart. En plus : le serveur refuse lui aussi la diffusion Facebook tant que la Page n'est pas « Relié ».
- **Corrigé après deux relectures** : la première (argent, contrats, écrans, envois) a confirmé 8 défauts, tous corrigés (`e71d2644`) ; par exemple, un tiers ajouté au bail de deux époux n'avait, comme eux, aucune fin de solidarité ; l'avenant de remplacement annonçait la fin de solidarité de l'époux sortant (il est maintenant refusé pour un bail coché) ; sur une base neuve, un nouveau compte ne pouvait plus accepter les conditions, donc plus s'inscrire ; une relance à la main partie à un seul colocataire n'était jamais consignée et pouvait repartir. La seconde relecture a trouvé 4 défauts mineurs, corrigés (`89cb87ff`) : marque restée après « Corriger », retours arrière qui pouvaient s'appliquer à moitié, envoi incertain compté « non parti », contrôle du plan de publication qui aurait écrit une ligne en production (devenu une simple lecture).
- **Vérifié** : fusion (`3aeeee94`) : 16 445 tests réussis, 4 en échec dont 3 dus au blocage de l'inscription corrigé ensuite, 39 parcours navigateur sur 39 ; corrections (`e71d2644`) : 16 479 tests réussis, 6 fichiers en échec, tous attendus sur le banc, 22 parcours réussis et 2 ignorés (paiement non configuré) ; seconde reprise : 2 068 tests liés sur 2 068, 8 parcours réussis ; chaque défaut a un test qui échoue avant et passe après. La vérification complète de `89cb87ff`, encore en cours quand les comptes rendus ont été écrits, s'est terminée depuis (banc remis à neuf, 576 migrations, `fusion-finale.status` à 03:15 UTC) : 16 506 tests réussis, seuls les 2 fichiers attendus en échec (service et base fictifs absents du banc), 355 parcours réussis et 3 ignorés, types, style et construction sans erreur.
- **Reste** : vos réponses aux questions Q116 à Q123 ; cinq points nouveaux pour le juriste (JURISTE.md, partie 9, points 39 à 43) ; la seconde passe complète de vérification (IA activée puis coupée), démarrée sur `89cb87ff` ; le jour de la publication, toutes les migrations avant le code, après une lecture de l'état de la production (versions archivées, abonnés actifs, jamais lue) ; une trentaine de retours arrière à plusieurs instructions non revus un par un ; résultat de la CI GitHub non lu ; écrans des nouveaux avertissements non regardés à la main sur téléphone et ordinateur.
- **État** : poussé sur la branche de préproduction `claude/palier-1-preproduction` (`89cb87ff`, le 25/11 à 03:16 UTC, lu dans le dépôt distant) et sauvegardé sur `claude/sauvegarde-fusion`. Les entrées « non poussé sur la préproduction » des lots ci-dessus datent d'avant cette fusion. Rien n'est publié en production ; rien n'est noté « conforme ».

## 25/11/2026 — Seconde passe complète, essais de publication, vérification CI

- **Fait** : seconde passe complète sur `89cb87ff`, IA activée puis coupée (parcours navigateur, documents générés, isolation entre espaces, captures relues par six relecteurs et un vérificateur ; rapports dans `livrables/notes-banc/passe2/`) ; essais de publication au banc : les 52 migrations d'un seul bloc, l'ancien code `81740dec` sur la base migrée, la chaîne des 52 retours arrière (`livrables/notes-banc/essais/`) ; première vérification automatique de GitHub (CI) sur `89cb87ff`, exécution n° 45547334372.
- **Corrigé** : RET-01, 11 retours arrière gardaient leur version au registre et empêchaient de réappliquer le lot (`140f4216`) ; L-01, seul défaut majeur confirmé de la seconde passe : la carte « Mon logement » du locataire dit maintenant « L'usure normale du logement ne peut pas vous être retenue », FAQ alignée, test ajouté (`f78e3a3f`) ; les 4 tests en échec dans la CI, tous dus aux tests eux-mêmes (ordre de tri selon la langue de la machine, données d'épreuve incomplètes), rendus indépendants de la machine, sans toucher à la logique de l'application (`ee28d874`) ; consigne A-01 sur les révisions de loyer ajoutée au plan de publication.
- **Vérifié** : seconde passe : 355 puis 354 parcours réussis au premier essai (3 ignorés), documents sans anomalie, aucune fuite entre espaces (un signal sur l'état des discussions d'intervention, contrôlé en base : seuls les participants légitimes les lisent), tous les défauts majeurs de la première passe corrigés ; essais : bloc réussi, ancien code avec 282 parcours réussis, 52 retours passés puis lot réappliqué avec un schéma identique ; `f78e3a3f` au banc : construction, typage et style sans erreur, 16 574 tests réussis (seuls `lot2-auth-reel` et `lot3-notifications-base` en échec, attendus au banc, ils passent dans la CI), 355 parcours réussis au premier essai, 3 ignorés ; les trois tests changés par `ee28d874` : 80 réussis, 1 ignoré, 34 PDF produits par l'épreuve.
- **Reste** : le résultat de la CI GitHub sur `ee28d874` (en cours, **résultat en attente**) ; les défauts mineurs, reportés (votre décision) ; Q123 complétée et Q124 (quittance avec une part payée par la CAF ; JURISTE.md, partie 9, point 44) ; les points supposés de l'ancien code sur la base migrée (A-05), à accepter par écrit ; les décisions P1 à P3 du plan.
- **État** : `ee28d874` poussé sur `claude/palier-1-preproduction` le 25/11 ; plan de publication, résumé, parcours de vérification et liste du non-fait mis à jour sur la branche `claude/audit-final-pr335` ; rien n'est publié en production.

## 25/11/2026 — CI GitHub : deux défauts d'écran qu'elle seule voyait (WebKit mobile, fiche de mission de l'artisan)

- **Fait** : la vérification automatique de GitHub (CI) a trouvé deux défauts d'écran que le banc ne voyait pas. (1) Sur iPhone (WebKit), arrivé sur une rubrique d'un bail par son ancre (`/baux/<id>#loyers`), l'écran y revenait à chaque rafraîchissement de la page et le geste en cours tombait sur un autre élément : l'ancre n'est plus appliquée qu'une fois par adresse (`becd15c0`, avec un test). (2) Sur la fiche de mission de l'artisan, l'avertissement « Le locataire a annulé le rendez-vous » était un paragraphe qui portait le formulaire « J'en prends acte » ; le navigateur fermait le paragraphe avant le formulaire, la page ne correspondait plus à celle de React (erreur d'hydratation n° 418) et toute la fiche était redessinée à l'ouverture, bouton compris : l'avertissement devient un bloc, même apparence (`062296e2`). Trois parcours rendus fiables (compte partagé, rechargement pendant une action, titre de page attendu avant l'analyse d'accessibilité ; `becd15c0`, `e821bb49`).
- **Vérifié** : (2) reproduit au banc avec un processeur ralenti (10 échecs sur 10), cause lue en mode développement ; après correction, 8 réussites sur 8 dont 4 ralenties, aucune erreur d'hydratation ; un test en vrai navigateur échoue avant et passe après ; une garde ajoutée au parcours échoue 3 fois sur 3 sur l'ancienne version. Les autres avertissements, erreurs, succès et informations de l'espace artisan ne portent que du texte et des liens (relu dans tout le code) ; le balayage de la seconde passe (28 relevés) n'a noté aucune erreur de page. Vérification complète au banc sur `062296e2` : construction, typage et style sans erreur ; 16 578 tests réussis, seuls les 2 fichiers en échec attendus du banc ; 355 parcours réussis au premier essai, 3 ignorés. CI GitHub sur `062296e2` (exécution n° 45591695035) : verte, sans aucune reprise (16 620 tests, 355 parcours au premier essai, 75 parcours WebKit mobile, envois, vrai PostgREST, invitation artisan).
- **Corrigé dans ce journal** : le 25/11 au matin, j'ai lu la CI de `ee28d874` comme « verte, sauf WebKit » ; ce parcours y était passé au second essai seulement, et la première CI de `89cb87ff` l'avait vu échouer deux fois. Je ne l'avais pas relevé.
- **Reste** : rien sur ces deux défauts. La CI de la PR et celle de `main` restent exigées le jour J (plan, É2, É4).
- **État** : `062296e2` poussé sur `claude/palier-1-preproduction` et sur `claude/sauvegarde-fusion` ; plan, résumé, parcours de vérification, liste du non-fait, wiki et index mis à jour ; rien n'est publié en production.

## 25/11/2026 (soir) — Clé des sauvegardes remplacée et contrôle de restauration (étapes P1 et P2 du plan)

- **Fait** : vous avez remplacé la clé `GERIMMO_BACKUP_KEY` (P1, votre message « Étape 1, c'est fait ») ; avec votre accord, j'ai lancé une sauvegarde à la demande (n° 45692125958), puis le contrôle de restauration de la sauvegarde réelle (n° 45693311092).
- **Vérifié** : sauvegarde « 20261125-2009 déposée et relue » ; restauration réussie dans une base jetable avec la nouvelle clé : 269 tables, 51 746 lignes, 112 fichiers, aucun manquant, protections validées. Ni le site ni la base de production n'ont été modifiés.
- **Non vérifié** : la date de mise à jour du secret (l'outil GitHub de la session refuse ce chemin) ; la bascule vers un projet Supabase de secours (hors du contrôle, comme prévu).
- **Reste** : les étapes 3 à 7 du plan avant le jour J (qui peut annuler les changements de la base, relecture des réglages, accord écrit sur l'ancien code, demi-journée, « je valide la publication »).
- **Décidé (P3)** : vous seul pourrez annuler les changements de la base (« Seulement moi »), depuis l'éditeur SQL de Supabase avec votre compte ; voie non essayée, consignée dans le plan et dans `DECISIONS-2026-11-24.md`.
- **Décidé (P3, complément)** : vous autorisez l'agent à jouer les retours de la base par le connecteur Supabase, seulement après votre accord écrit à chaque fois (texte mot pour mot dans `DECISIONS-2026-11-24.md`) ; vous gardez l'éditeur SQL en secours. Droit d'écriture du connecteur non vérifié.
- **Fait (P4, à votre demande, lecture seule)** : réglages Vercel et GitHub relus. Production servie par `81740dec` (domaines sur `dpl_AV9825DK…`, VÉRIFIÉ) ; la construction de `main` du 22/11 n'a pas pris les domaines ; mode `commercial` vérifié par déduction ; variable de publication `true` et approbateur unique `GERIMMO` vérifiés au 21/11 (lecture directe refusée par l'outil) ; `main` protégée par la vérification CI, revue non exigée selon toute apparence. Détail au plan, § 7, points 2 à 6.
- **Décidé (P6 b)** : vous acceptez les points non essayés de l'ancien code sur la nouvelle base (« J'accepte les points non essayés de l'ancien code sur la nouvelle base. ») ; la consigne A-01 (aucune révision de loyer entre l'application des migrations et la publication) reste.

## 25/11/2026 (nuit) — Publication en production de la version préparée `062296e2` (`main` = `8f9dd9ce`)

- **Fait**, après votre message « Je valide la publication » et vos quatre approbations dans GitHub (compte `GERIMMO`, lu dans les approbations de chaque exécution), en suivant le plan pas à pas :
  - **É1 à É3** : PR [#358](https://github.com/GERIMMO/GERIMMO_V4/pull/358) ; CI de la PR verte (n° 45696719871) ; fusion « squash » à 21:15Z → `main` = `8f9dd9ce09248a53bb4a56d9de678d4f6188f768`. `git diff 062296e2 8f9dd9ce` : vide.
  - **É4** : CI de `main` verte (n° 45702663673) ; construction Vercel `dpl_p8CPxwFujan3vyqLjrKBReop6ssE` prête, sans domaine ; le site servait encore `81740dec`.
  - **É5** : publication contrôlée en « vérifier seulement » (n° 45708465217) : `prete_a_valider`.
  - **É6** : simulation des 52 migrations (n° 45708871873) : « tout a été joué puis annulé ».
  - **É7** : sauvegarde (n° 45709572024) : `20261125-2201` déposée et relue.
  - **É8** : application des 52 migrations (n° 45710263565), de 22:08 à 22:09Z, dans une seule transaction, terminée par `COMMIT`. Garde « sauvegarde récente » : 3 min. Aucune erreur ni aucun avertissement ; 26 avis « n'existe pas, ignoré » (suppressions conditionnelles des fichiers).
  - **É9** (lecture seule, connecteur Supabase) : 52 versions enregistrées entre `20261122090000` et `20261125154000`, aucune après ; texte de `accepter_cgu` inchangé ; l'accord exige l'empreinte du texte archivé ; consigne A-01 : aucune ligne. `acceptations_sans_version_archivee()` répond « Accès refusé » depuis le connecteur, comme le plan le prévoyait (fonction stable, sans écriture, vérifié avant l'appel).
  - **É10** : publication contrôlée (n° 45711136251), `publier` et `base_compatible` cochés : **`publiee_verifiee` à 23:17Z (00 h 17 à Paris)** ; 24 tests du contrôleur réussis.
  - **É11** : `/api/sante` : `ok`, base OK, révision `8f9dd9ce…`, pas de maintenance. Neuf pages publiques en 200 (accueil, tarifs, outils, journal, connexion, inscription, conditions, mentions légales, confidentialité). `/conditions` : « Version du 24 novembre 2026, en vigueur depuis cette date ». `/tarifs` : les souscriptions restent fermées. `www.gerimmo.app` et `gerimmo.app` portés par `dpl_p8CP…`. Aucune erreur d'exécution chez Vercel de 23:15Z au 26/11 à 05:30Z.
  - **É12** : recette de production n° 58 (n° 45720418609) réussie : 67 parcours réussis, dont 1 au second essai seulement (ci-dessous) ; purge vérifiée (organisations 0, comptes 0, artisans 0, supervision 0).
- **Consigne A-01** : aucune révision de loyer enregistrée entre É8 et le succès de É10 (VÉRIFIÉ le 26/11 à 05:30Z : 0 ligne créée depuis 22:09Z). La consigne est levée depuis le succès de É10.
- **Constat de la recette n° 58** : au premier essai du parcours « inscription, confirmation et récupération d'un compte fictif », le compte neuf a été envoyé vers la connexion (`/connexion?suite=/espace/<id>`) au lieu de son espace, juste après « Créer mon espace ». Le second essai est passé. Ce parcours avait réussi aux sept recettes précédentes (n° 51 à 57).
  - VÉRIFIÉ dans les journaux de Supabase : l'accord aux conditions et le mot de passe ont été enregistrés ; la nouvelle session « mot de passe » a été ouverte, puis celle du lien fermée ; ensuite, deux requêtes du navigateur ont encore présenté la session du lien, refusée (« session introuvable »).
  - VÉRIFIÉ avec git : le proxy, l'action « Créer mon espace », la page, les fichiers de session et les versions des bibliothèques sont **identiques** entre `81740dec` et `8f9dd9ce`. Ce défaut existait donc avant la publication ; la recette l'a rencontré cette fois.
  - SUPPOSÉ, enquête en cours (lecture seule) : une requête lancée par la page avant la fin de l'action revient après elle et remet ou efface le cookie de session dans le navigateur.
  - Effet pour un vrai propriétaire, si cela se reproduit : il voit la page de connexion et se connecte avec le mot de passe qu'il vient de choisir. Rien n'est perdu (VÉRIFIÉ pour cet essai dans les journaux). Aucun correctif n'est publié sans votre accord.
- **Non vérifié** : la capture de l'échec (téléchargement refusé par le proxy de la session) ; les journaux Vercel de la nuit (hors de leur durée de conservation) ; les gestes de la console R1 à R8 (à vous) ; le parcours manuel de 15 minutes (R4 bis).
- **Incident de la session** : le processus de l'agent a redémarré pendant la recette. Le dossier de travail a été remis sur la branche `claude/compassionate-euler-qpqjp6`, sans aucun changement en attente ; l'agent est revenu sur `claude/audit-final-pr335`. Rien n'a été fusionné.
- **Reste** : R1 à R8 dans la console (`PLAN-DE-PUBLICATION.md`, § 4), puis le parcours R4 bis ; l'enquête sur l'inscription ; les points reportés (Q14, défauts mineurs, Q36, #139, #144).

## 26/11/2026 (matin) — Réglages de la console après la publication (R1 à R4)

- **R1 fait par vous** : identité du vendeur saisie. VÉRIFIÉ sur les pages publiques : `/mentions-legales` affiche le nom, l'adresse, le RNE, le SIREN, le SIRET, la TVA non applicable (article 293 B), le directeur de publication, l'e-mail et le téléphone ; aucune ligne « Capital social » ; médiateur « aucun organisme n'est désigné à ce jour » ; ni encadré « Document en cours de finalisation » ni « (à venir) ». `/conditions` et `/confidentialite` portent le nom et l'adresse. La forme juridique affichée est « Entrepreneur individuel (EI) », sans le nom commercial que proposait le plan (signalé avant R2).
- **R2 fait par vous** : contrôle C2 refait juste avant (aucun abonné actif, aucune archive du 24/11). VÉRIFIÉ en base : conditions clients du 24/11/2026 archivées le 26/11 à 05:56Z, date d'effet 2026-11-24, nature « substantielle », le texte archivé porte le nom et la date, l'empreinte correspond au texte. L'identité archivée garde la forme « Entrepreneur individuel (EI) ». Irréversible.
- **R3** : interrupteur de l'IA activé en base (VÉRIFIÉ) ; le libellé de la console n'est pas lu par l'agent.
- **R4 fait par vous** : BOFiP BOI-RFPI-DECLA-10 relu le 26/11 par l'agent (version en vigueur du 06/03/2025 : plafond 15 000 €, abattement 30 %) ; la page impots.gouv.fr citée par le plan répond « introuvable » à son adresse, elle n'est plus citée. VÉRIFIÉ en base : 15 000 €, 30 %, source « BOFiP BOI-RFPI-DECLA-10, version en vigueur du 06/03/2025 (bofip.impots.gouv.fr), relue le 26/11/2026 », enregistrés à 06:00Z, datés du 26/11/2026.
- **Parcours de vérification** : A1 à A4 faits par l'agent (version servie, mentions légales, dates de la confidentialité et des conditions, calcul de l'IRL vide) : conformes. A5 à A15 : chez vous.
- **Reste** : R4 bis (A5 à A15), R5 (envois, un par un, sur votre décision), R7 (Stripe), R8 (seulement si vous le décidez). Les ventes restent fermées.

## 26/11/2026 (matin) — Cause du renvoi vers la connexion après « Créer mon espace » (recette n° 58)

- **Enquête en lecture seule** (cinq agents : bibliothèques, requêtes du navigateur, deux contre-examens, synthèse), puis contrôle par l'agent. Rien n'a été poussé ni publié ; la production et sa base n'ont pas été touchées.
- **VÉRIFIÉ dans le code de production et de ses bibliothèques** : quand Supabase répond « session introuvable » (403, `session_not_found`) à une requête qui porte encore la session du lien, `auth-js` efface la session (`fetch.js` : `AuthSessionMissingError` ; `GoTrueClient.js` : `_removeSession`), et `@supabase/ssr` demande au proxy d'effacer les cookies `sb-…-auth-token.0/.1`. Le proxy renvoie ces effacements au navigateur pour une page publique ou une adresse inconnue (`app/src/proxy.ts`, branche sans session). Ces cookies ont le même nom que ceux de la nouvelle session posés par l'action : si cette réponse arrive après celle de l'action, la nouvelle session disparaît, et l'écran suivant mène à la connexion, sans « session expirée ».
- **VÉRIFIÉ par exécution** : un test qui fait tourner le vrai proxy de production et la vraie bibliothèque (Supabase simulé avec la forme de sa réponse de production) reproduit la perte : 7 cas sur 14 en échec ; avec le correctif proposé, 14 sur 14 (relancé par l'agent, deux fois). Le banc local ne pouvait pas le voir : son émulateur répond sans l'en-tête de version qui fait lire le code `session_not_found`.
- **SUPPOSÉ** : que ce soit exactement ce qui s'est passé le 25/11 (l'ordre d'arrivée des réponses n'est plus lisible : journaux Vercel hors durée, recette sans trace). Fréquence chez un vrai client : inconnue, sans doute plus faible (le robot clique en 2 à 3 secondes, depuis les États-Unis).
- **Effet** : rien n'est perdu (accord, mot de passe, profil et espace enregistrés avant ; session du lien fermée, PRO-5 intact). La personne voit « Connexion » et se connecte avec le mot de passe choisi.
- **Correctif proposé, non appliqué** : `app/src/proxy.ts` seul ; une déconnexion pure n'est renvoyée au navigateur que sur une navigation de document (`Sec-Fetch-Mode`), sauf si la fermeture par le proxy n'est pas confirmée. Diff et test : `livrables/notes-banc/inscription-session/`. Question Q125.

## 26/11/2026 (matin) — Parcours de vérification, partie A, fait par l'agent à votre demande

- **À votre demande** (« Tu peux faire tout ça à la place ? »), l'agent a fait la partie A du parcours (`livrables/PARCOURS-15-MINUTES.md`) en production, avec un navigateur automatique, entre 07:24 et 07:36Z. Il a utilisé un compte fictif `TEST-PUBLICATION`, et pour Alice et Bruno `TEST-EPOUX`. Les adresses sont des boîtes de test Resend (`delivered+…@resend.dev`), qui n'arrivent chez personne, ni chez vous ni chez un client. Le mot de passe a été tiré au hasard, jamais affiché, puis effacé avec la session à la fin. Le lien de confirmation a été lu dans la base en lecture seule, comme le fait la recette automatique. Aucune invitation n'a été envoyée, aucun paiement fait, aucune signature lancée. La partie B n'est pas faite.
- **A1 à A4** : conformes (entrée « R1 à R4 » ci-dessus).
- **A5** : conforme (titre « Ouvrir mon espace propriétaire », phrase avant le bouton, aucun champ de mot de passe, « Vérifiez votre boîte mail… »).
- **A6** : la case des conditions porte « J'accepte les conditions générales d'utilisation et de vente. » et son lien mène à `/conditions`. VÉRIFIÉ en base : l'accord est enregistré sur la version du 24/11 avec l'empreinte du texte archivé, et l'espace propriétaire est créé. Aucun message « L'acceptation des conditions n'a pas pu être enregistrée ». **Le défaut Q125 s'est reproduit** : après « Créer mon espace », passage par `/espaces` puis `/connexion?suite=…`. La connexion avec le mot de passe choisi mène à l'espace (« Bonjour »). Le premier relevé de la page « Choisir mon mot de passe » (usage choisi, case décochée au départ) a été tronqué à l'affichage. L'usage propriétaire est établi indirectement : l'espace créé est un espace propriétaire.
- **A7** : archive du 24/11 VÉRIFIÉE en base (entrée R2). Les libellés de `/admin/sante` ne sont pas lus : l'agent n'a pas d'accès à la console.
- **A8** : VÉRIFIÉ en base : les cinq envois automatiques sont fermés (avis d'échéance, relance de loyer, rappel de rendez-vous, relance d'invitation, relance de report), jamais modifiés. L'IA est activée ; côté propriétaire, la page « Messages » montre « Demander à Gerimmo ».
- **A9** (Facebook) : non vérifié, la page n'existe que dans la console.
- **A10** : conforme, avec trois écarts de libellé par rapport au parcours écrit :
  - le compte neuf voit « Indiquer mon adresse et créer mon premier bien », et non « Ajouter un bien » ;
  - le formulaire du bien exige aussi « Parties communes » et « Accès internet, téléphone, TV » ;
  - le code postal `75000` est accepté ;
  - après « Créer le lot et continuer », l'écran « Compléter le lot » s'ouvre ; « Commencer un bail » est sur la fiche du lot.
- **A11** : conforme. Bail « Colocation · contrat commun » au 01/12/2026, étape « Personnes » ouverte.
- **A12** : Alice et Bruno sont ajoutés (bouton « Utiliser cette adresse » présent pour Bruno). La case « mariés ou pacsés » et le texte « Article 8-1 de la loi du 6 juillet 1989 : … » sont VÉRIFIÉS après rechargement, case décochée. Juste après l'ajout de Bruno, la case n'était pas encore affichée au bout de 3,5 s, sans rechargement (SUPPOSÉ : rafraîchissement de la page plus lent ; à revoir).
- **A13** : conforme. « Enregistré : bail consenti à deux époux ou partenaires de PACS. » ; case cochée après rechargement ; plus de bouton « Ajouter un colocataire » ; message « Case « mariés ou pacsés » cochée : ce bail est consenti à deux personnes. Décochez-la avant d'ajouter un troisième locataire. »
- **A14 et A15** (couper puis rallumer l'IA) : non faits, ils demandent la console avec la double vérification.
- **Constat à examiner** : les « coordonnées de bailleur » saisies au premier bien sont rangées sur l'espace (adresse renseignée), mais la fiche « personne » du propriétaire reste sans adresse (VÉRIFIÉ en base). Le bail affiche donc « Adresse à compléter » pour le propriétaire, qui doit la saisir une seconde fois. Effet sur le contrat généré non vérifié.
- **Nettoyage** : demande « Fermer mon compte » enregistrée depuis le compte fictif à 07:35Z (VÉRIFIÉ en base : demande « Données personnelles — Fermer mon compte », état « nouveau »). Reste à la programmer dans la console (`/admin/donnees`, « Afficher le bilan sans rien effacer », puis « Programmer la fermeture » si le bilan ne cite que `TEST-PUBLICATION`). Effacement 14 jours plus tard.

## 26/11/2026 (matin) — Correctif Q125 : branche, relectures, PR #359

- **Branche** `claude/correctif-q125-inscription`, partie de `main` (`8f9dd9ce`). Commits : `4ed6760` (correctif `app/src/proxy.ts` et son test) puis `85253c0` (reprises des relectures). PR [#359](https://github.com/GERIMMO/GERIMMO_V4/pull/359). Votre accord : « Publie le correctif Q125 », sous condition de CI verte et de relectures sans point bloquant (`DECISIONS-2026-11-24.md`).
- **VÉRIFIÉ localement sur `85253c0`** : eslint et typage (après `next typegen`) sans erreur. Nouveau test, 21 cas : 14 échecs sans le correctif, 21 réussites avec, dont le symptôme (« Mes espaces » ne renvoie plus vers la connexion après une réponse tardive). 20 fichiers de tests du proxy : 363 réussis, 9 ignorés.
- **Trois relectures indépendantes** (sécurité, effets de bord, qualité du test) : « acceptable avec réserves » pour les trois, aucune bloquante.
  - Réserves gardées :
    - un cookie de session déjà fermée reste dans le navigateur jusqu'à la prochaine navigation de document ou connexion, avec un appel refusé à Auth par requête d'ici là ;
    - transmission de `Sec-Fetch-Mode` par Vercel non prouvée (sans elle, rien ne change) ;
    - navigateurs anciens sans cet en-tête : comportement d'avant.
  - Hors périmètre : l'erreur de la fermeture des autres sessions dans `actions/auth.ts` n'est pas lue (faiblesse antérieure, à traiter à part).
- **CI** : PR sur `85253c0` en cours. Les deux exécutions sur `4ed6760` (n° 45778448064 et n° 45778793179) ont été arrêtées, devenues sans objet.
- **À contrôler après la mise en ligne** : recettes de production rejouées (parcours d'inscription au premier essai), volume des 403 `/user` dans les journaux Auth.

## 26/11/2026 (matin) — Correctif Q125 publié en production (`main` `1dca28b`)

- **Conditions remplies** : CI de la PR #359 sur `85253c0` (n° 45781383488) verte sans reprise ni test instable (16 641 tests, 355 parcours, 4 envois, 75 WebKit mobile, 9 PostgREST, 2 invitation). Trois relectures sans point bloquant. PR fusionnée en squash à 08:50Z → `main` = `1dca28b703f489f80ffbd228c247f578a0f58aea`, identique à `85253c0` (`git diff` vide).
- **CI de `main`** n° 45786610412 verte, mêmes chiffres, sans reprise. Construction Vercel `dpl_EiNdP9F8LdtMpTx1Fx2ZC8pXrHK8` prête, sans domaine avant la publication ; le site servait encore `8f9dd9c`.
- **Publication contrôlée** n° 45792561969 (`publier`, `base_compatible` ; aucune migration), approuvée par vous (`GERIMMO`) : **`publiee_verifiee` à 09:50Z** ; 24 tests du contrôleur réussis.
- **Après** :
  - VÉRIFIÉ depuis une autre adresse que celle de l'agent : `/api/sante` sert `1dca28b` (base OK, pas de maintenance) ; accueil, tarifs, inscription, connexion et conditions en 200 ; conditions du 24/11 en vigueur ; souscriptions toujours présentées comme fermées.
  - Domaines `www.gerimmo.app` et `gerimmo.app` sur `dpl_EiNd…` ; aucune erreur d'exécution Vercel depuis 09:45Z.
  - Recette de production n° 59 (n° 45795700074) réussie : 68 parcours au premier essai, inscription comprise ; purge vérifiée.
- **Ce que la recette n° 59 ne prouve pas** : pour son compte d'inscription, les journaux de Supabase ne montrent aucune requête tardive avec la session du lien après sa fermeture. La situation à risque ne s'est pas présentée, donc rien ne prouve encore que le correctif agit en production : la transmission de `Sec-Fetch-Mode` par Vercel reste SUPPOSÉE. Deux recettes de plus sont lancées (n° 45798190513 et n° 45798196475).
- **Incident annexe** : depuis environ 09:29Z, Vercel montre un contrôle anti-robot (« Vercel Security Checkpoint », 403) à l'adresse de la machine de l'agent, sans doute après ses passages automatiques du matin. VÉRIFIÉ depuis une autre adresse : le public n'est pas concerné. Les contrôles de l'agent passent désormais par d'autres moyens (outil de lecture web, Vercel, Supabase).
- **Suite (10:31Z)** :
  - Recettes n° 60 (n° 45798190513) et n° 61 (n° 45798196475) réussies : 68 parcours chacune au premier essai, inscription comprise, purge vérifiée. Pas plus que la n° 59, elles ne montrent la situation à risque dans les journaux de Supabase. Les seules requêtes refusées après une fermeture concernent la partie « récupération », où la déconnexion complète est voulue.
  - **Preuve directe en production (VÉRIFIÉ)** : session **factice** (jeton expiré, jeton de renouvellement inventé, aucun compte réel ; renouvellement refusé par Supabase) envoyée à `/conditions` depuis un vrai navigateur, une fois en navigation de document, une fois en requête d'arrière-plan. Avec `Sec-Fetch-Mode: navigate`, la réponse efface `sb-rddlxunppddzpsaatdaz-auth-token` ; avec `Sec-Fetch-Mode: cors`, elle ne l'efface pas. L'en-tête atteint donc bien le proxy derrière Vercel, et le correctif agit en production.
  - Limite : l'en-tête est posé par l'outil de la sonde ; en vrai, c'est le navigateur qui le pose (préchargements et navigations du routeur en mode « cors », SUPPOSÉ d'après le code de Next et la spécification Fetch).

## 26/11/2026 — Adresse du bailleur non reprise sur sa fiche : cause, correctif préparé (non publié)

- **Votre demande** : « Fais tout ça ». Les gestes de la console (fermeture du compte fictif, essai de l'IA, R5 à R8) ne peuvent pas être faits par l'agent : ils demandent votre compte avec la double vérification, ou votre compte Stripe, ou une décision à vous. L'agent a pris le défaut noté au parcours A.
- **Cause, VÉRIFIÉE dans le code de `1dca28b`** :
  - « D'abord, vos coordonnées de bailleur » (`completerCoordonneesBailleur`) n'écrit que l'espace. La recopie SCI-2 vers la fiche ne vise que les sociétés.
  - Les documents d'un propriétaire direct lisent le domicile du bailleur sur la fiche « personne » de chaque détenteur (`documents/modeles/communs.ts`, `bail-nu.ts`, `bail-meuble.ts`).
  - Pour un particulier qui n'a pas ouvert le bloc facultatif de l'inscription, la fiche reste donc sans adresse. VÉRIFIÉ en base pour `TEST-PUBLICATION` (Personne physique, fiche du compte sans adresse).
- **Effet, VÉRIFIÉ dans le code** :
  - Bloqués : la génération du bail en PDF, la préparation de la signature électronique et tous les PDF du bail (avis, quittance PDF, reçus, courriers), jusqu'à une seconde saisie de l'adresse dans la fiche.
  - Pas bloqués : la quittance délivrée en ligne (adresse de l'espace) et l'activation par dépôt d'un bail signé sur papier.
  - Aucun document n'est émis avec une adresse vide : les documents incomplets sont refusés.
- **Correctif préparé** : branche `claude/correctif-adresse-bailleur`, commit `efb5094`, partie de `main`.
  - Le geste recopie rue, code postal et ville sur la fiche du compte, si elle est la seule, n'est pas une société et n'a aucune adresse.
  - Jamais par-dessus une saisie, jamais une autre fiche. Aucune migration.
  - Tests : 16 cas nouveaux sur l'action (5 échouent sans le correctif), 2 qui figent la règle des documents. eslint et typage sans erreur ; 18 fichiers voisins : 596 réussis, 12 ignorés.
  - CI n° 45818153847 et deux relectures indépendantes en cours.
- **Non couvert par le correctif** : les comptes qui ont déjà saisi leur adresse de cette façon (en production, des comptes de test, Q64) gardent une fiche sans adresse. Le bouton « Compléter » de la carte « Propriétaire » du bail permet de la saisir. Une reprise automatique serait une décision à part.
- **Publication** : seulement avec votre accord écrit.
- **Suite (26/11, après-midi)** :
  - Première relecture (deux relecteurs) : « acceptable avec réserves » et « à reprendre ». Seconde relecture après reprise : « acceptable avec réserves », aucun point bloquant.
  - Reprises : `067ec6a` puis `bf2c6ad`.
    - le profil complet recopie aussi l'adresse ;
    - une adresse partielle concordante est complétée ;
    - l'écriture est conditionnée sur « champ encore vide » ;
    - avis « Votre fiche de bailleur n'a pas d'adresse complète » sur « Ajouter un bien », avec lien direct vers la fiche en modification ;
    - un déménagement est signalé dans le profil, sans rien écraser ;
    - règle réunie et testée dans `lib/fiche-titulaire.ts`.
  - **CI n° 45821988599 sur `bf2c6ad` : verte, sans reprise ni test instable** (16 677 tests, 355 parcours, 4 envois, 75 WebKit mobile, 9 PostgREST, 2 invitation). Localement : 19 fichiers voisins, 615 réussis ; eslint et typage sans erreur.
  - **Pas fait** : un parcours navigateur de bout en bout sur ce chemin (banc local indisponible dans cette session ; les tests unitaires couvrent l'action et la règle) ; la reprise des comptes déjà touchés (Q126).
  - **Rien de publié.** Question Q126.

## 26/11/2026 (soir) — Correctif de l'adresse du bailleur publié (`main` `f9e874b`)

- **Accord** : « Publie ce correctif » (Q126). PR [#360](https://github.com/GERIMMO/GERIMMO_V4/pull/360) : CI de la PR n° 45868044631 verte sans reprise ; fusion « squash » à 18:20Z → `main` = `f9e874bf647bb521d5af53ed79769415ff7f9784`, identique à `bf2c6ad`.
- **CI de `main`** n° 45875096490 : verte. 16 677 tests ; 354 parcours au premier essai et **1 au second essai** : `e2e/outils.spec.ts:159` (outil public de quittance, mobile), le nom du bailleur mémorisé n'est pas retrouvé après rechargement. Ce parcours ne touche pas le correctif ; il est mis à l'étude dans le lot 1 (outils publics), cause non encore établie. Le même parcours était passé sur les CI précédentes.
- **Publication contrôlée** n° 45881769432 (aucune migration), approuvée par vous (`GERIMMO`) : **`publiee_verifiee` à 19:14Z**. Construction `dpl_CKrJ3P3L8N1283Pem7tDLTdsn8w8`, sans domaine avant la publication ; `www.gerimmo.app` et `gerimmo.app` dessus après.
- **Après, VÉRIFIÉ depuis une autre adresse que celle de l'agent** : `/api/sante` sert `f9e874b` (base OK, pas de maintenance) ; accueil, inscription, conditions en 200. Aucune erreur d'exécution Vercel depuis 19:10Z.
- **Reprise des données, recompte en lecture seule après la mise en ligne** : 0 vrai compte à reprendre ; seule reste la fiche du compte fictif du parcours (fermeture demandée). Rien n'est écrit en base.
- **Recette de production n° 62** (n° 45882154250, sur `f9e874b`) : **réussie**, de 19:14Z à 19:26:49Z. Cinq comptes éphémères, sessions artisan et supervision avec un vrai second facteur, parcours des espaces sur téléphone, puis suppression des comptes, des dossiers et de la supervision : toutes les étapes vertes.

## 26/11/2026 (soir) — Lot 1 de corrections terminé, poussé, CI verte (rien de publié)

- **Périmètre** : lots L1 (sessions) et L4 (écrans console, espaces, pages publiques) du plan `livrables/PLAN-CORRECTIONS-2026-11-26.md`, sur votre délégation (« fais le reste… débrouille toi »). Détail, verdicts et choix par délégation : [[Passation — état du 26 novembre 2026]], section c.
- **Branches poussées sur GitHub** : `claude/lot1-l1` `960285b`, `claude/lot1-l4a` `929ab95`, `claude/lot1-l4b` `0ad214f`, `claude/lot1-l4c` `4b65597`. Chacune : une relecture adverse, une reprise, une contre-relecture (deux pour L4c), puis les dernières retouches.
- **Intégration** `claude/lot1-integration` `ef14afa` = `main` `f9e874b` + les quatre branches, sans conflit, **sans migration**. Localement : lint et typage sans erreur, 12 271 tests réussis, 0 en échec (19 fichiers sans base locale, les mêmes que sur `main`).
- **CI n° 45894260072** (lancée à la main, sans PR) : **verte sans reprise**, 16 829 tests, 357 parcours au premier essai (3 ignorés), aucun second essai. Le test instable `e2e/outils.spec.ts:159` a une cause établie (saisie avant l'hydratation, refaite à l'identique) et une correction prouvée par sonde.
- **Pas fait, à la demande de la session « Discussion Gerimmo »** : aucune PR, aucune fusion, aucune publication. La suite (PR, votre accord écrit, publication contrôlée, recette) se fait dans la nouvelle session.

## 27/11/2026 (matin) — Lot 1 de corrections publié en production (`main` `c3e2ba6`)

- **Accord** : « Oui, publie le lot 1 ici (Recommandé) » (26/11 au soir), puis approbation de la publication : « C'est approuvé » (27/11). `DECISIONS-2026-11-24.md`.
- **PR [#361](https://github.com/GERIMMO/GERIMMO_V4/pull/361)** depuis `claude/lot1-integration` (`ef14afa`, aucune migration), avec la liste des choix faits par délégation. CI de la PR n° 45901793551 verte sans reprise ; fusion « squash » le 26/11 à 22:49Z → `main` = `c3e2ba6694af86c9d618d55a2134792d41ba7190`.
- **CI de `main`** n° 45907193348 : verte sans reprise. 16 829 tests ; 357 parcours au premier essai, 3 ignorés, aucun second essai. Le parcours de la quittance publique autrefois instable (`e2e/outils.spec.ts:159` avant le lot 1, ligne 197 sur `c3e2ba6`) passe au premier essai, dans la CI de la PR comme dans celle de `main`.
- **Publication contrôlée** n° 45911337396, lancée le 26/11 à 23:30Z : en attente de votre approbation toute la nuit, approuvée depuis le compte `GERIMMO` le 27/11 après votre message « C'est approuvé » (GitHub ne montre que le compte, que l'agent utilise aussi) ; **`publiee_verifiee` à 06:17Z** (job de contrôle de 06:16:49Z à 06:17:36Z). Construction `dpl_6XTUnD2Qrsz3vnLz1JQabN5EgDc9` ; `www.gerimmo.app` et `gerimmo.app` dessus.
- **Après, VÉRIFIÉ par le connecteur Vercel (autre adresse que celle de l'agent)** :
  - `/api/sante` sert `c3e2ba6` (base OK, pas de maintenance) ;
  - accueil en 200 ;
  - `/confidentialite` en 200, avec la date « 26 novembre 2026 » et la phrase corrigée « conservées 24 mois après leur dernier traitement » (espace présent) ;
  - `/outils/quittance-de-loyer` en 200, champs vides et exemples en grisé (« Ex. 850 », « Ex. 120 », « Ex. 970 »), aide « AAAA-MM » du mois ;
  - aucune erreur d'exécution Vercel depuis 06:16Z (relevé de 06:28Z, après la recette).
- **Recette de production n° 63** (n° 45950975860, sur `c3e2ba6`) : **réussie**, de 06:18:15Z à 06:27:56Z. Cinq comptes éphémères, sessions artisan et supervision avec un vrai second facteur, **68 parcours réussis au premier essai** sur téléphone (aucun échec, aucun second essai), puis purge vérifiée (« organisations 0, comptes 0, artisans 0, supervision 0 ; fichiers retirés par API ») : toutes les étapes vertes.
- **Pas vérifié en ligne** : les écrans de la console, des espaces et de l'artisan touchés par le lot 1 ne sont vus que par la recette (parcours généraux) et par la CI ; les trois autres outils publics, lus dans le code publié seulement.
- **Lien de partage Vercel** : le connecteur Vercel a créé, pour ces lectures, un lien de partage temporaire sur la construction de production (créé à 06:18:33Z, expire le 28/11 vers 05:18Z). Sa valeur n'est écrite nulle part.
- **PR #362** (documentation seule, ouverte à 06:18:59Z par la session « Discussion Gerimmo ») : elle ne contient pas ces mises à jour du 27/11 ; à réunir avec cette branche avant sa fusion.
- **Ce qui reste** : la note [[Passation — état du 26 novembre 2026]] est mise à jour (sections a, b, c, d.4, d.8, d.11, f, g, h, i). Aucun nouveau lot de code n'est lancé sans votre demande.

## 01/12/2026 (matin) — Lot du 28/11 au 01/12 publié en production (`main` `ae97089`)

- **Accord** : « Oui et maintenant, j'accepte la comptabilité, publie dès que c'est fusionne » (compatibilité acceptée,
  créneau immédiat), puis « Fait », « Fait », « C'est fait » pour les trois approbations. `DECISIONS-2026-11-24.md`.
- **Contenu** : PR #367, #372, #375, #378, #381, #382 et les PR des missions fusionnées depuis `74019c9` ; onze migrations,
  de `20261127210000` à `20261130150000`.
- **CI de `main`** n° 46592001694 sur `ae97089bcdbf3559eec09b018a5d86957d507b35` : verte. Construction Vercel
  `dpl_E1vZBCfL2Vw5kgNNo2vGufr3jj9b`, prête sans domaine ; `/api/sante` servait encore `74019c9` avant la publication.
- **Simulation** n° 46597389785 : 573 versions en base, dernière `20261125154000` ; les onze fichiers joués puis annulés.
- **Sauvegarde** n° 46598706838 : réussie, de 07:29Z à 07:34Z.
- **Application** n° 46599533374 : `COMMIT` ; sauvegarde de 23 minutes au moment de la garde. Lecture seule ensuite :
  584 versions, les onze nouvelles présentes, fonctions et garde attendues en place.
- **Publication contrôlée** n° 46602786031 (n° 32) : **`publiee_verifiee`**. `/api/sante` : `ae97089`, base OK, pas de
  maintenance ; neuf pages publiques en 200 ; aucune erreur d'exécution Vercel sur l'heure.
- **Recette de production** n° 46603514967 (n° 66) : **67 parcours sur 68**. Échec unique : l'accueil du locataire sans
  bail attendait « Bonjour » ; depuis la PR #372 (mission 9), cet accueil est titré « Votre bail n’est pas encore actif »,
  comme le vérifie déjà `e2e/lot2-invitations.spec.ts`. Défaut de la recette, pas du site : la recette est corrigée sur
  la branche de travail, à fusionner puis à rejouer.
- **Pas vérifié en ligne** : les écrans nouveaux (meublé au réel, aide au logement, départ par bail, plan de paiement,
  en-tête du locataire) ne sont vus que par la CI et par les parcours généraux de la recette.
- **Après** : séance des secrets avec la PR #366 ; réglages de l'ADEME dans `/admin/parametres` par le dirigeant.
- **Recette rejouée** après la PR #383 (`main` `09599e7e`) : recette n° 67 (n° 46647997986) **réussie**, 68 parcours
  sur 68, purge vérifiée (organisations 0, comptes 0, artisans 0, supervision 0).

## 02-03/12/2026 — Cinq publications : audit « concurrent hostile », Codex, audit complet du 02/12 (`main` `f64fdf7`)

- **Fait** : PR #392 et #393 (corrections de l'audit « concurrent hostile »), #394 (corrections de Codex), #395
  (« Mes paiements », Codex), #396 (audit complet de Codex du 02/12 : états des lieux, pannes de lecture, règles et
  textes, affichage), toutes fusionnées puis publiées ; trois migrations en tout (`20261201195435`, `20261203100000`,
  `20261203110000`), chacune simulée, sauvegardée puis appliquée par le chantier.
- **Vérifié** : publications contrôlées n° 33 à 37 `publiee_verifiee` ; recettes n° 68 à 72 : 68 parcours sur 68
  chacune, purge vérifiée ; `/api/sante` sert `f64fdf7` ; aucune erreur d'exécution Vercel ; en base, les nouvelles
  protections des états des lieux et les textes du congé sont en place.
- **Accords** : « Ouvre une PR, fusionne-la et publie », « Ouvre, fusionne et publie », « Ouvre une pr, fusionne et
  publie », « Fusionne la 395 et publie », « Oui corrige tout », puis les approbations dans GitHub.
  `DECISIONS-2026-11-24.md`.
- **Limite** : les écrans changés ne sont vus que par la CI et les parcours généraux de la recette.
- **Reste** : missions M1 à M14 de Codex ; deux choix à confirmer (2026 par défaut dans le simulateur LMNP, « Revenir
  à mes espaces ») ; séance des secrets avec la PR #366 ; démarches du dirigeant (médiateur, nom, adresse de contact,
  avis, réseaux sociaux, ADEME) ; mise à jour des outils de développement signalés par GitHub.

## 10/12/2026 — Audit complet de Thira : lots 1 et 2 publiés (`main` `fa92ff6`)

- **Fait** : audit complet remis en document privé (règle du 03/12) ; PR #430 (lot 1 : textes) et #431 (lot 2 : écrans
  et navigation, « Documents » dans le menu de l'agent, parrainage caché à l'agent) fusionnées puis publiées, sans
  migration ni nouvelle fonctionnalité.
- **Vérifié** : publications contrôlées n° 44 et 45 `publiee_verifiee` ; `/api/sante` sert `fa92ff6` ; recette n° 78 :
  68 parcours sur 69, purge vérifiée. Le parcours en échec venait du test (il refermait un volet désormais ouvert
  d'office), pas du site : test corrigé dans une PR à part.
- **Accords** : « Fusionne », « Publié », « Publie le paquet 1 (Recommandé) », « Fusionne », « Publié », « Publié »,
  « Approuvé », plus les approbations dans GitHub. `DECISIONS-2026-11-24.md`.
- **Reste** : relancer la recette après la fusion du test corrigé ; lots suivants de l'audit (textes écrits par la base,
  règles et gardes, points à soumettre à l'expert-comptable).

## 11/12/2026 — Lot 3a de l'audit et Comptabilité publiés (`main` `4584f42`)

- **Fait** : PR #435 (lot 3a : règles et garde-fous, code seul) fusionnée après résolution d'un conflit avec la PR #434
  (Comptabilité et dossier annuel du bailleur). Onze migrations de la Comptabilité appliquées par le circuit habituel,
  puis publication des deux ensemble. Contrôle de nuit à J+60 : un essai de date corrigé (PR #436).
- **Vérifié** : simulation n° 207 puis application n° 208 (`COMMIT`, onze versions en base) ; site encore en ligne sain
  entre les deux ; publication contrôlée n° 46 `publiee_verifiee` ; `/api/sante` sert `4584f42` ; recette n° 80 :
  69 parcours sur 69 ; contrôle J+60 sur la branche de la PR #436 : réussi.
- **Accords** : « Par la suite, fusionne et publie », « Oui », « Prêt », « C'est approuvé » (deux fois), « Fusionne la
  436 », plus les approbations dans GitHub. `DECISIONS-2026-11-24.md`.
- **Leçon** : une sauvegarde n'est valable que 90 minutes pour une application ; la lancer au signal du dirigeant.
- **Reste** : lot 3b (constats qui demandent une migration) ; choix du dirigeant sur l'appel du loyer à l'activation
  (FIN-09) ; calendrier du propriétaire (même défaut d'accessibilité que celui corrigé pour l'agence).
