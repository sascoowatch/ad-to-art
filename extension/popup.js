// Per-site off switch. The list of switched-off sites stays in this browser (chrome.storage.local).
(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const $ = (id) => document.getElementById(id);
  let host;
  try { const u = new URL(tab.url); if (/^https?:$/.test(u.protocol)) host = u.hostname; } catch {}
  if (!host) { $('state').textContent = 'Works on web pages only.'; return; }

  const { disabled = [] } = await chrome.storage.local.get('disabled');
  const off = disabled.includes(host);
  $('host').textContent = host;
  $('state').textContent = off ? 'Ad to Art is off on this site.' : 'Ad to Art is on.';
  $('toggle').hidden = false;
  $('toggle').textContent = off ? 'Turn on for this site' : 'Turn off for this site';
  $('toggle').onclick = async () => {
    await chrome.storage.local.set({ disabled: off ? disabled.filter((d) => d !== host) : [...disabled, host] });
    chrome.tabs.reload(tab.id); // the page picks the change up on reload
    window.close();
  };
})();
