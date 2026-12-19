# Riftdex : site des cartes Riftbound

- **Ouvrir le site** : double-cliquez sur `index.html`. Aucun serveur nécessaire (les données sont dans `data/data.js`). Une connexion Internet est nécessaire pour les images et les polices.
- **Mettre à jour cartes et prix** : `python scripts/mettre-a-jour.py` (Python 3.8+, rien à installer). Réécrit `data/`.
- **Images** : jamais stockées en local, le site affiche les images officielles en ligne.
- **Données** : galerie officielle FR (noms et textes des cartes en anglais, comme chez Riot), promos via Riftcodex, prix et promos de coffrets via les fichiers publics de Cardmarket, vraies images des promos via le catalogue TCGplayer (tcgcsv.com).
- **Prix** : tendance, moyenne 30 jours et prix le plus bas, en normal et en foil. Cardmarket publie un seul prix par carte, toutes langues confondues.
- **En ligne** : le dépôt GitHub `riftdex` publie le site sur GitHub Pages. Une action GitHub met à jour cartes et prix chaque jour vers 6 h et republie le site.
- **Mise à jour quotidienne sur ce PC** : double-cliquez une fois sur `scripts/planifier-mise-a-jour.bat` (tâche Windows chaque jour à 9 h, Python requis).
- **Application mobile** : sur le site en ligne, menu du navigateur puis « Ajouter à l'écran d'accueil » (Android et iPhone).
- **Ma collection** : enregistrée dans le navigateur. Sauvegarde automatique : 40 versions gardées dans le navigateur, et un fichier réécrit à chaque changement si vous en choisissez un (bas de la page Ma collection). « Exporter » sert à changer d'ordinateur.
- **Statistiques** : complétion et valeur par extension, cartes les plus chères, rareté et domaines (lien depuis Ma collection).
- **Liste de souhaits** : bouton sur la fiche d'une carte, avec un prix d'alerte ; les cartes passées sous leur seuil sont signalées dans le menu « Souhaits ».
- **Graphique de valeur** : chaque lancement du script ajoute les prix du jour à `data/historique.json`. Lancez-le régulièrement (par exemple chaque semaine) pour enrichir la courbe.
- **Courbe de prix d'une carte** : sur chaque fiche, avec la variation sur 7 et 30 jours (normale ou foil). L'historique n'est chargé que sur les pages qui s'en servent.
- **Cartes manquantes** : sur la page d'une extension, le nombre de cartes du set de base qui vous manquent et leur coût ; filtre « Collection : possédées / manquantes » partout.
- **Filtres** : tag, illustrateur et fourchette de prix en plus des domaines, type, rareté et version.
- **Fiche carte** : flèches du clavier ou glissé du doigt pour passer à la carte voisine ; bouton « Partager ».
- **Liens partagés** : `data/partage/` contient une petite page par carte (faite par le script) pour que Discord, WhatsApp ou un SMS affichent le nom et l'image de la carte.
- **data.js allégé** : le script retire les valeurs vides (environ 30 % plus léger), le site les remet au chargement.
- **Pack Vault** (ancien Gacha) : boosters virtuels présentés en carrousel 3D (visuels officiels), ouverture animée en 3D, carte révélée affichée en grand d'un clic (flèches pour passer aux autres), cartes rangées dans une collection séparée de votre vraie collection.
- **Decks** : constructeur qui vérifie les règles officielles (1 légende, 1 champion désigné, exactement 40 cartes des deux domaines de la légende, side de 0 ou 8 cartes, 3 exemplaires max par nom side compris, 3 Signature max du champion, 12 runes, 3 champs de bataille différents). Decks enregistrés dans le navigateur, avec export et import. Liste des cartes à acheter pour finir un deck, à copier ou à ajouter d'un coup à la liste de souhaits.

## Comptes par adresse e-mail (synchronisation entre appareils)

Le site peut synchroniser collection et albums, decks, liste de souhaits et Pack Vault entre plusieurs appareils grâce à un compte par e-mail (Supabase, plan gratuit). Tant que `assets/config.js` est vide, la page « Mon compte » indique que les comptes ne sont pas encore activés et rien ne change.

Mise en place (une seule fois) :

1. Créer un projet sur https://supabase.com (région Europe).
2. SQL Editor > New query : coller `scripts/comptes.sql`, puis Run.
3. Authentication > URL Configuration : Site URL et Redirect URLs = `https://riftdex.github.io/riftdex/`.
4. Copier la Project URL et la clé publishable (ou anon) dans `assets/config.js`. Jamais la clé secret / service_role.

Fonctionnement : une ligne par utilisateur (table `sauvegardes`, protégée par RLS) contient le paquet de sauvegarde habituel. Chaque envoi augmente une version ; si deux appareils ont modifié leurs données en même temps, le site propose de fusionner ou de choisir. Avant de remplacer les données d'un appareil, une copie est gardée dans « Restaurer une version précédente ». L'envoi d'e-mails intégré à Supabase est limité à quelques messages par heure.
