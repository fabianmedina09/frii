// Injected into the page's own JavaScript world at document_start, on covered sites only.
import '../vendor/ublock/src/js/resources/scriptlets.js';
import { registeredScriptlets } from '../vendor/ublock/src/js/resources/base.js';
import data from '../generated/scriptlets.json';
import { appliesTo, runScriptlets, type RegisteredScriptlet, type ScriptletCall } from '../lib/run-scriptlets';

export default defineUnlistedScript(() => {
  const host = location.hostname;
  runScriptlets(
    data.scriptlets as ScriptletCall[],
    registeredScriptlets as RegisteredScriptlet[],
    host,
  );

  const selectors = data.scopedSelectors.filter((s) => appliesTo(s, host)).map((s) => s.selector);
  if (selectors.length !== 0) {
    const style = document.createElement('style');
    style.textContent = selectors.map((s) => `${s} { display: none !important; }`).join('\n');
    (document.head ?? document.documentElement).append(style);
  }
});
