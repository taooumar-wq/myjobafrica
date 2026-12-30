// Offres closes gardées quelque temps : un lien partagé sur WhatsApp mène à des offres proches plutôt qu'à une page d'erreur.
export const GARDE = 45; // jours
const jours = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
/** `connues` : toutes les offres de la veille ; `restantes` : identifiants encore affichés par les portails. */
export function archiver(closes, connues, restantes, auj) {
  const par = new Map(closes.filter((o) => o.clos >= jours(auj, -GARDE)).map((o) => [o.id, o]));
  for (const o of connues) {
    const close = (o.fin && o.fin < auj) || (!o.id.startsWith('sel-') && !restantes.has(o.id));
    if (!close) par.delete(o.id);
    else if (!par.has(o.id)) par.set(o.id, { id: o.id, t: o.t, o: o.o, f: o.f, v: o.v, p: o.p, m: o.m, fin: o.fin, clos: auj });
  }
  return [...par.values()].sort((a, b) => a.id.localeCompare(b.id));
}
