// Sécurité : GitHub saute parfois un lancement programmé. Lance la lecture des portails si elle n'a pas eu lieu aujourd'hui (UTC).
// Usage : node relance.mjs   (il faut l'outil `gh`, connecté au dépôt)
import { execFileSync } from 'node:child_process';
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' }), D = ['--repo', 'taooumar-wq/myjobafrica'], jour = new Date().toISOString().slice(0, 10);
/** Un passage du jour, en cours ou réussi, suffit. Un simple envoi de code (« push ») ne lit pas les portails. */
export const faite = (passages, j) => passages.some((p) => p.event !== 'push' && p.createdAt.startsWith(j) && (p.status !== 'completed' || p.conclusion === 'success'));
if (import.meta.main ?? process.argv[1]?.endsWith('relance.mjs')) {
  const p = JSON.parse(gh('run', 'list', ...D, '--workflow', 'site.yml', '--limit', '40', '--json', 'event,status,conclusion,createdAt'));
  if (faite(p, jour)) console.log('Lecture des portails déjà faite ou en cours aujourd’hui.');
  else { gh('workflow', 'run', 'site.yml', ...D, '--ref', 'main'); console.log('GitHub avait sauté le passage : lecture des portails lancée.'); }
}
