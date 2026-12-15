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
- **Jouer** : table d'entraînement libre avec vos decks (vous appliquez les règles vous-même).
- **Graphique de valeur** : chaque lancement du script ajoute les prix du jour à `data/historique.json`. Lancez-le régulièrement (par exemple chaque semaine) pour enrichir la courbe.
- **Gacha** : boosters virtuels (visuels officiels des boosters, ouverture animée en 3D), cartes rangées dans une collection Gacha séparée de votre vraie collection.
- **Decks** : constructeur qui vérifie les règles officielles (1 légende, 1 champion désigné, exactement 40 cartes des deux domaines de la légende, side de 0 ou 8 cartes, 3 exemplaires max par nom side compris, 3 Signature max du champion, 12 runes, 3 champs de bataille différents). Decks enregistrés dans le navigateur, avec export et import.
