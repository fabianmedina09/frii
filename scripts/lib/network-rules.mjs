// Turns the converter's output into the rules Frii ships.

const ACTIONS = new Set(['block', 'allow', 'allowAllRequests']);
const CONDITION_KEYS = new Set([
  'urlFilter',
  'isUrlFilterCaseSensitive',
  'requestDomains',
  'excludedRequestDomains',
  'initiatorDomains',
  'excludedInitiatorDomains',
  'resourceTypes',
  'excludedResourceTypes',
  'requestMethods',
  'excludedRequestMethods',
  'domainType',
]);
const RESOURCE_TYPES = new Set([
  'main_frame', 'sub_frame', 'stylesheet', 'script', 'image', 'font', 'object',
  'xmlhttprequest', 'ping', 'csp_report', 'media', 'websocket', 'webtransport', 'other',
]);

/**
 * Keeps plain block/allow rules and drops everything else: rules the converter rejected,
 * regular expressions (browsers cap and re-validate them), and any action that would
 * change a request or a response (redirect, header or parameter rewriting).
 */
export function toShippedRules(converted) {
  const dropped = { error: 0, action: 0, regex: 0, condition: 0, blocksPages: 0 };
  const rules = [];
  for (const rule of converted) {
    if (rule._error !== undefined) { dropped.error++; continue; }
    const type = rule.action?.type;
    if (!ACTIONS.has(type)) { dropped.action++; continue; }
    const source = rule.condition ?? {};
    if (source.regexFilter !== undefined) { dropped.regex++; continue; }

    const condition = {};
    let ok = true;
    for (const [key, value] of Object.entries(source)) {
      if (value === undefined) continue;
      if (!CONDITION_KEYS.has(key)) { ok = false; break; }
      condition[key] = value;
    }
    for (const key of ['resourceTypes', 'excludedResourceTypes']) {
      if (condition[key] === undefined) continue;
      // "popup" is the converter's own marker, not a request type.
      const types = condition[key].filter((t) => RESOURCE_TYPES.has(t));
      if (types.length === 0) {
        if (key === 'resourceTypes') ok = false;
        delete condition[key];
      } else {
        condition[key] = types;
      }
    }
    if (!ok) { dropped.condition++; continue; }
    // Frii never blocks a whole page from loading: without a way to continue, that is a dead end.
    if (type === 'block' && condition.resourceTypes?.includes('main_frame')) {
      condition.resourceTypes = condition.resourceTypes.filter((t) => t !== 'main_frame');
      if (condition.resourceTypes.length === 0) { dropped.blocksPages++; continue; }
    }
    if (type === 'allowAllRequests' && !condition.resourceTypes?.every((t) => t === 'main_frame' || t === 'sub_frame')) {
      dropped.condition++;
      continue;
    }
    const out = { action: { type }, condition };
    if (Number.isInteger(rule.priority) && rule.priority > 0) out.priority = rule.priority;
    rules.push(out);
  }
  // Block rules come first, so an id at or below blockRules is a block rule.
  rules.sort((a, b) => Number(a.action.type !== 'block') - Number(b.action.type !== 'block'));
  const ordered = rules.map((rule, i) => ({ id: i + 1, ...rule }));
  const blockRules = ordered.filter((r) => r.action.type === 'block').length;
  return { rules: ordered, blockRules, dropped };
}
