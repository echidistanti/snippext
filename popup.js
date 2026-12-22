const $ = (id) => document.getElementById(id);

(async () => {
  const [{ enabled = true }, { excludedSites = [] }, [tab]] = await Promise.all([
    chrome.storage.local.get('enabled'), // not synced: next to Mantice, on Windows only, it can stay off
    chrome.storage.sync.get('excludedSites'),
    chrome.tabs.query({ active: true, currentWindow: true }),
  ]);
  $('enabled').checked = enabled;
  $('enabled').onchange = (e) => chrome.storage.local.set({ enabled: e.target.checked });

  const url = URL.parse(tab?.url);
  if (/^https?:$/.test(url?.protocol)) {
    const site = url.hostname.replace(/^www\./, '');
    $('site').textContent = site;
    $('site-row').hidden = false;
    $('on-site').checked = !isExcluded([site], excludedSites);
    const others = excludedSites.filter((s) => !isExcluded([site], [s]));
    $('on-site').onchange = (e) => chrome.storage.sync.set({ excludedSites: e.target.checked ? others : [...others, site] });
  }
  $('manage').onclick = () => chrome.runtime.openOptionsPage();
})();
