# Double annonce

Extension de navigateur pour saisir une annonce une seule fois, puis préremplir les formulaires de dépôt de **Vinted** et de **Leboncoin**.

L'extension remplit le titre, la description, le prix et les photos. Elle ne publie jamais à ta place : tu vérifies chaque formulaire et tu cliques toi-même sur le bouton de publication.

## Prérequis

- Chrome, Edge ou Brave (version 116 ou plus récente). Firefox n'est pas pris en charge.
- Un compte Vinted et un compte Leboncoin, auxquels tu es connecté dans ce navigateur.

## Installation

L'extension n'est pas sur le Chrome Web Store : elle s'installe depuis le dossier du projet.

1. Récupère le projet :
   - avec git : `git clone https://github.com/LoucasTougeron/vinted_leboncoin_publication.git`
   - ou sans git : bouton **Code > Download ZIP** sur GitHub, puis décompresse l'archive.
2. Ouvre la page des extensions du navigateur : `chrome://extensions` (ou `edge://extensions`, `brave://extensions`).
3. Active le **mode développeur** (interrupteur en haut à droite).
4. Clique sur **Charger l'extension non empaquetée**.
5. Sélectionne le dossier `extension` du projet (celui qui contient `manifest.json`).

L'extension « Double annonce » apparaît dans la liste. Épingle-la à la barre d'outils via l'icône en forme de pièce de puzzle pour l'avoir sous la main.

## Utilisation

1. Clique sur l'icône de l'extension : le panneau latéral s'ouvre.
2. Clique sur **Nouvelle annonce**, ajoute les photos, le titre, la description, le prix et l'état, puis choisis les sites.
3. Clique sur **Enregistrer et publier** : un onglet s'ouvre par site, sur la page de dépôt.
4. Sur chaque onglet, un encart en bas à droite indique les champs remplis. Sur Leboncoin, le dépôt se fait en plusieurs étapes : les champs sont remplis au fur et à mesure.
5. Choisis à la main la catégorie, la marque, la taille et l'état, vérifie le tout, puis publie.
6. Clique sur **Terminer** dans l'encart quand tu as fini.

Pour republier une annonce plus tard, rouvre le panneau et clique sur **Publier** sur l'annonce. La liste affiche la date du dernier dépôt.

## Où sont stockées les annonces

Les annonces et les photos sont enregistrées sur ton ordinateur, dans le stockage local du navigateur. Rien n'est envoyé ailleurs que sur Vinted et Leboncoin.

Supprimer l'extension efface toutes ses données. Avant de la supprimer ou de changer d'ordinateur, utilise **Exporter une sauvegarde** sous la liste des annonces : tu obtiens un fichier `double-annonce-AAAA-MM-JJ.json`, que le bouton **Importer** permet de recharger.

## Mise à jour

1. Récupère la nouvelle version (`git pull`, ou télécharge à nouveau le ZIP dans le même dossier).
2. Sur la page des extensions, clique sur le bouton de rechargement de « Double annonce ».

Recharger l'extension conserve les annonces enregistrées.

## Si un champ n'est pas rempli

Vinted et Leboncoin modifient régulièrement leurs pages. Si un champ reste « en attente » dans l'encart :

1. Fais un clic droit sur le champ, puis **Inspecter**.
2. Note son `id`, son `name` ou son `data-testid`.
3. Ajoute le sélecteur CSS correspondant en tête de la liste concernée dans `extension/content/vinted.js` ou `extension/content/leboncoin.js`.
4. Recharge l'extension, puis clique sur **Re-remplir** dans l'encart.

Le format du prix envoyé à chaque site se règle au même endroit, dans la fonction `formatPrice`.

## Limites

- La catégorie, la marque, la taille et l'état ne sont pas remplis automatiquement.
- Quand un article est vendu sur un site, l'annonce n'est pas retirée de l'autre : il faut le faire à la main.
- Seuls `www.vinted.fr` et `www.leboncoin.fr` sont pris en charge.
