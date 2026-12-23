import { browser } from 'wxt/browser';
import { getTools, setTool } from '../../lib/settings';
import { PAGE_ORIGINS, TOOLS } from '../../lib/tools';

type MessageKey = Parameters<typeof browser.i18n.getMessage>[0];
const t = (key: MessageKey) => browser.i18n.getMessage(key);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

$('tool-speed-label').textContent = t('toolSpeed');
$('tool-speed-keys').textContent = t('toolSpeedKeys');

async function render(): Promise<void> {
  const hasAccess = await browser.permissions.contains({ origins: PAGE_ORIGINS });
  const tools = await getTools();
  for (const name of TOOLS) $<HTMLInputElement>(`tool-${name}`).checked = hasAccess && tools.includes(name);
}

for (const name of TOOLS) {
  const input = $<HTMLInputElement>(`tool-${name}`);
  input.addEventListener('change', async () => {
    // Asked here, on the click, and only when a tool that works inside pages is switched on.
    if (input.checked && !(await browser.permissions.request({ origins: PAGE_ORIGINS }))) {
      input.checked = false;
      return;
    }
    await setTool(name, input.checked);
    $('hint').textContent = t('reloadHint');
    $('hint').hidden = false;
  });
}

await render();
browser.storage.onChanged.addListener(() => void render());
