# MyJobAfrica

Offres d'emploi de l'ONU, des ONG et des institutions régionales et internationales en Afrique. Site statique, sans dépendance à installer ni serveur à payer.

## Mettre en ligne (une seule fois)

1. Rendre le dépôt public : **Settings › General › Danger Zone › Change visibility**. L'hébergement gratuit de GitHub l'exige.
2. **Settings › Pages › Source : GitHub Actions**.
3. Onglet **Actions › Collecte et mise en ligne › Run workflow**.
4. Le site est ensuite mis à jour chaque jour à 4 h 37 UTC. GitHub saute parfois un passage : un second horaire (9 h 23 UTC) et le relevé quotidien prennent alors le relais. Tant que le dépôt est privé, seule la collecte tourne.
5. Domaine : après l'achat, l'indiquer dans **Settings › Pages › Custom domain**.

## ReliefWeb

ReliefWeb (OCHA) réunit les offres de nombreuses ONG et les donne par une interface prévue pour les programmes.

1. Demander un identifiant (« appname ») avec le formulaire de https://apidoc.reliefweb.int/ et attendre l'accord par e-mail. Dire clairement que les offres seront republiées : les [conditions](https://reliefweb.int/terms-conditions) limitent la redistribution. Ne pas activer la source sans accord sur ce point.
2. L'enregistrer dans **Settings › Secrets and variables › Actions › New repository secret**, sous le nom `RELIEFWEB_APPNAME`.
3. Lancer la collecte. Sans identifiant, cette source est simplement ignorée.

Les employeurs déjà lus sur leur propre portail sont écartés (liste en tête de `sources/reliefweb.mjs`). Chaque offre affiche « lue sur ReliefWeb » et renvoie vers sa page. Seuls des faits sont publiés (poste, employeur, lieu, dates), sans extrait du texte.

## Travailler sur le site

Node 22 ou plus récent.

| Commande | Effet |
|---|---|
| `node collecte.mjs` | Lit toutes les sources et met à jour `data/offres.json` |
| `node collecte.mjs oim` | Lit une seule source |
| `node collecte.mjs --rejouer` | Recalcule les faits à partir du cache local, sans toucher aux sites |
| `node relance.mjs` | Lance la lecture sur GitHub si elle n'a pas eu lieu aujourd'hui |
| `node build.mjs` | Construit le site dans `public/` |
| `node apercu.mjs` | Montre le site sur http://localhost:4173 |
| `node --test` | Lance les tests |

## Où changer quoi

- **Ajouter un employeur** : `config/sources.json`. Lecteurs disponibles : `successfactors` (il suffit de l'adresse du portail), `greenhouse`, `workable`, `workday`, `oracle`, `gestmax`, `unicef`, et un lecteur propre à la BCEAO (`tzportal`), à l'UEMOA (`uemoa`), à la BOAD (`digitalrecruiters`) et à la CEDEAO (`cedeao`), `reliefweb` pour l'interface publique de ReliefWeb.
- **Ajouter une offre à la main** : `data/selection.json` (elle disparaît seule après sa date limite, ou 14 jours après la date `vu` si elle n'en a pas).
- **Nom, adresse, contact** : `config/site.json`.
- **Règles de lecture** (dates, éligibilité, langues, métiers) : `lib/lecture.mjs`. Ajouter un test dans `test/` à chaque nouvelle règle.
- **Score et fiches** : `site/commun.js`.

## Règles suivies

- Lire uniquement ce que chaque site autorise (`robots.txt`), lentement, et s'arrêter s'il demande de ralentir. `careers.un.org`, `afdb.org` et `acted.org` refusent les robots : leurs offres sont relevées chaque jour par recherche (voir `RELEVE.md`).
- HCR et Fondation Gates (Workday) affichent parfois un contrôle anti-robot. Le programme fait une tentative par jour, s'arrête dès que le contrôle apparaît et ne change jamais d'outil ou d'identité pour passer. Quand la lecture est acceptée, le plan du site donne toutes les offres ouvertes, puis 20 fiches au plus sont lues lentement.
- UEMOA : son `robots.txt` exclut les robots d'IA et l'aspiration de masse, mais autorise les autres avec 10 secondes entre deux lectures. Ce délai est respecté. Son serveur oublie un certificat intermédiaire : `config/certificats.pem` le fournit, la vérification reste complète (à remplacer s'il change d'autorité).
- Publier des faits, un court extrait et le lien d'origine, jamais l'annonce entière.
- Dans le doute, afficher « à vérifier ».
- Écarter les postes réservés au personnel interne, les offres closes et celles sans date limite de plus de 120 jours.
- `data/ignorees.json` retient les annonces hors sujet pour ne pas les rouvrir chaque jour. Le vider si une règle de tri change.
- Une source en panne garde ses offres de la veille. L'état de chaque source est dans `data/etat.json`.

Design : étiquettes, vignettes, drapeaux et icônes d'après [Tabler](https://github.com/tabler/tabler), ombres et espacements d'après [Open Props](https://github.com/argyleink/open-props), licences MIT dans `site/licences.txt`. Les couleurs se changent en tête de `site/style.css`.

Polices : Bricolage Grotesque et Inter, licence OFL (textes dans `site/polices/`).
