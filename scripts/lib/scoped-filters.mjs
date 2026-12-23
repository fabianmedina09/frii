// Takes, from a list meant for every site, only the plain hiding rules written for the
// given hosts. Used to adopt a narrow slice of a broad list (e.g. sign-up prompts on one
// site) without adopting the list. Scriptlets, exceptions and procedural rules are left out.

const covers = (domain, hosts) => hosts.some((h) => domain === h || domain.endsWith(`.${h}`));

export function pickHidingRulesFor(text, hosts) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line === '' || line.startsWith('!')) continue;
    const at = line.indexOf('##');
    if (at <= 0) continue;
    const selector = line.slice(at + 2);
    // "#@#", "#?#" and the like have another character before "##".
    if (line[at - 1] === '#' || selector.startsWith('+js(') || selector.startsWith('^')) continue;
    const domains = line.slice(0, at).split(',').map((d) => d.trim());
    const kept = domains.filter((d) => !d.startsWith('~') && covers(d, hosts));
    if (kept.length !== 0) out.push(`${kept.join(',')}##${selector}`);
  }
  return out.join('\n');
}
