# MyJobAfrica

Offres d'emploi de l'ONU, des ONG et des institutions régionales et internationales en Afrique. Site statique, sans dépendance à installer ni serveur à payer.

## Mettre en ligne (une seule fois)

1. Rendre le dépôt public : **Settings › General › Danger Zone › Change visibility**. L'hébergement gratuit de GitHub l'exige.
2. **Settings › Pages › Source : GitHub Actions**.
3. Onglet **Actions › Collecte et mise en ligne › Run workflow**.
4. Le site est ensuite mis à jour chaque jour à 4 h 37 UTC. Tant que le dépôt est privé, seule la collecte tourne.
5. Domaine : après l'achat, l'indiquer dans **Settings › Pages › Custom domain**.

## Travailler sur le site

Node 22 ou plus récent.

| Commande | Effet |
|---|---|
| `node collecte.mjs` | Lit toutes les sources et met à jour `data/offres.json` |
| `node collecte.mjs oim` | Lit une seule source |
| `node collecte.mjs --rejouer` | Recalcule les faits à partir du cache local, sans toucher aux sites |
| `node build.mjs` | Construit le site dans `public/` |
| `node apercu.mjs` | Montre le site sur http://localhost:4173 |
| `node --test` | Lance les tests |

## Où changer quoi

- **Ajouter un employeur** : `config/sources.json`. Lecteurs disponibles : `successfactors` (il suffit de l'adresse du portail), `greenhouse`, `workable`, `workday`, `oracle`, `gestmax`, `unicef`.
- **Ajouter une offre à la main** : `data/selection.json` (elle disparaît seule après sa date limite).
- **Nom, adresse, contact** : `config/site.json`.
- **Règles de lecture** (dates, éligibilité, langues, métiers) : `lib/lecture.mjs`. Ajouter un test dans `test/` à chaque nouvelle règle.
- **Score et fiches** : `site/commun.js`.

## Règles suivies

- Lire uniquement ce que chaque site autorise (`robots.txt`), lentement, et s'arrêter s'il demande de ralentir. `careers.un.org`, `afdb.org`, `acted.org` et `savethechildren.net` refusent les robots : leurs offres sont saisies à la main. HCR et Fondation Gates limitent les lectures (erreur 429).
- Publier des faits, un court extrait et le lien d'origine, jamais l'annonce entière.
- Dans le doute, afficher « à vérifier ».
- Écarter les postes réservés au personnel interne, les offres closes et celles sans date limite de plus de 120 jours.
- `data/ignorees.json` retient les annonces hors sujet pour ne pas les rouvrir chaque jour. Le vider si une règle de tri change.
- Une source en panne garde ses offres de la veille. L'état de chaque source est dans `data/etat.json`.

Polices : Bricolage Grotesque et Inter, licence OFL (textes dans `site/polices/`).
