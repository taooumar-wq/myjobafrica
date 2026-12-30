# MyJobAfrica

Offres d'emploi de l'ONU, des ONG et des institutions régionales et internationales en Afrique. Site statique, sans dépendance à installer ni serveur à payer.

## Mettre en ligne (une seule fois)

1. Rendre le dépôt public : **Settings › General › Danger Zone › Change visibility**. L'hébergement gratuit de GitHub l'exige.
2. **Settings › Pages › Source : GitHub Actions**.
3. Onglet **Actions › Collecte et mise en ligne › Run workflow**.
4. Le site est ensuite mis à jour chaque jour à 4 h 37 UTC. GitHub saute parfois un passage : un second horaire (9 h 23 UTC) et le relevé quotidien prennent alors le relais. Tant que le dépôt est privé, seule la collecte tourne.
5. Domaine : après l'achat, l'indiquer dans **Settings › Pages › Custom domain**.

## Alertes et chaînes

- **Sans réglage** : l'accueil signale les nouvelles offres depuis la dernière visite, et chaque pays, métier et employeur a son flux (`/alertes/`).
- **WhatsApp** : il n'existe pas d'accès officiel pour publier automatiquement dans une chaîne. Ouvrir `/nouveautes/`, « Copier le message », puis le coller dans la chaîne. Mettre l'adresse de la chaîne dans `config/site.json` (`whatsapp`) pour afficher le bouton.
- **Telegram** : créer une chaîne et un robot avec @BotFather, nommer le robot administrateur de la chaîne, puis enregistrer deux secrets dans **Settings › Secrets and variables › Actions** : `TELEGRAM_JETON` et `TELEGRAM_CANAL` (par exemple `@myjobafrica`). Un message part après la première collecte du jour. Adresse publique dans `config/site.json` (`telegram`).

## Images de partage

À la construction, `lib/image.mjs` compose une image par offre et par liste, montrée par WhatsApp quand on partage un lien. Les lettres et les drapeaux viennent de `lib/planche.bin`, à refaire avec `node outils/planche.cjs` (il faut Playwright) seulement si les polices ou les drapeaux changent.

## Google

- Déclarer le site dans Google Search Console (balise HTML : mettre son code dans `config/site.json`, `google`), puis y envoyer `sitemap.xml`.
- Ne pas ajouter de données « JobPosting » : Google exige l'annonce complète et l'accord de l'employeur, or le site ne publie que de courts extraits.
- Une offre close garde sa page 45 jours (`data/closes.json`), avec des offres proches et sans être proposée à Google.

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

- **Ajouter un employeur** : `config/sources.json`. Lecteurs disponibles : `successfactors` (il suffit de l'adresse du portail), `greenhouse`, `workable`, `workday`, `oracle`, `gestmax`, `unicef`, et un lecteur propre à la BCEAO (`tzportal`), à l'UEMOA (`uemoa`), à la BOAD (`digitalrecruiters`) et à la CEDEAO (`cedeao`).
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
