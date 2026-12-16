# Sans spoil

Widget Android pour Claude : le foot en direct et la Formule 1, avec les résultats cachés tant qu'on n'a pas vu le match.

![Aperçu](apercu.png)

## Ce qu'il montre

- **Le match suivi** : score, minute, buteurs, penalties, cartons rouges.
- **Les compos** : les 11 de départ et le système de jeu, dès qu'ils sont publiés.
- **Les autres matchs** : en direct, derniers résultats, prochaines rencontres.
- **La Formule 1** : le dernier Grand Prix, toujours caché jusqu'à ce qu'on touche « Voir le résultat ».

Compétitions suivies : Ligue 1, Ligue 2, Ligue des champions.

## Les boutons

| Bouton | Effet |
|---|---|
| Œil | active le mode sans spoil : scores et buteurs disparaissent |
| Score caché | une touche révèle ce match, et lui seul |
| Étoile | choisir son équipe, par exemple `Rennes` (`aucune` pour l'enlever) |
| Ligne d'un match | le met en tête du widget |
| Flèche ronde | actualise |

Couper puis remettre le mode sans spoil recache tout.

## Installer

Il faut l'application Claude sur Android 12 ou plus, avec un compte qui a accès aux widgets.

1. Ouvrir une nouvelle conversation dans l'application Claude.
2. Joindre `widget.js` et `widget.json`.
3. Écrire : « Fais-en mon widget Android, sans rien changer. »
4. Toucher **Autoriser**, puis **Ajouter à l'écran d'accueil**.

## Modifier

Tout est en haut de `widget.js` :

- `LEAGUES` : les compétitions, dans l'ordre de priorité. Autres codes ESPN : `eng.1`, `esp.1`, `ita.1`, `ger.1`, `uefa.europa`.
- `F1` : `false` pour enlever la Formule 1.
- `TOP` : nombre de pilotes affichés.

## Limites

- **Pas de notification** : un widget ne peut ni sonner ni prévenir d'un but.
- **Pas tout à fait en direct** : mise à jour environ toutes les 5 minutes, plus tard si le téléphone économise la batterie.
- **Le mode sans spoil ne couvre que ce widget.** Il ne cache rien dans Facebook ou dans les autres applications.
- Les données viennent de l'accès public d'ESPN, non officiel et non documenté : il peut changer sans prévenir.

## Licence

Code sous licence MIT, voir `LICENSE`. Projet sans lien avec ESPN, les ligues ou les clubs.

## Le site des matchs

`site/` : la liste du jour, la fiche d'un match (score, temps forts, compositions, statistiques), le mode sans spoil et le suivi avec alertes ntfy. Node 22, sans dépendance.

```
HOST=127.0.0.1 PORT=8080 DATA_DIR=/var/lib/match SITE=https://mon-adresse NTFY_URL=https://ntfy.sh NTFY_TOPIC=mon-sujet node site/server.mjs
```

À placer derrière une connexion : le serveur ne contrôle pas l'identité. La page lit ESPN depuis le navigateur ; le serveur n'interroge que les matchs suivis, une fois par minute. Essai : `node --test test/*.mjs`.

## L'appli Android

`appli/` : un vrai widget Android, sans Gradle ni dépendance (30 Ko). Trois matchs avec leurs logos, mode sans spoil ; toucher un match l'ouvre dans le navigateur habituel. Mets l'adresse de ton site dans `SITE` (`Widget.java`) et ta clé de signature dans `construire.sh`.
