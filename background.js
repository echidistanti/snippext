// The icon in the toolbar is grey while Snippext is off. Chrome forgets it at every restart, so it is set again.
async function showState() {
  const { enabled = true } = await chrome.storage.local.get('enabled');
  const off = enabled ? '' : '-off';
  chrome.action.setIcon({ path: { 16: `icons/16${off}.png`, 32: `icons/32${off}.png` } });
  chrome.action.setTitle({ title: enabled ? 'Snippext' : 'Snippext (off)' });
}

chrome.runtime.onStartup.addListener(showState);
chrome.runtime.onInstalled.addListener(showState);
chrome.storage.local.onChanged.addListener(showState);
