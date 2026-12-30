// Switches live in chrome.storage.local (this browser only). Pages pick changes up on reload.
(async () => {
  const $ = (id) => document.getElementById(id);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let host;
  try { const u = new URL(tab.url); if (/^https?:$/.test(u.protocol)) host = u.hostname; } catch {}
  const s = await chrome.storage.local.get({ disabled: [], enabled: true, hideReligious: false });

  $('enabled').checked = s.enabled;
  $('hideReligious').checked = s.hideReligious;
  const save = async (patch) => { await chrome.storage.local.set(patch); if (host) chrome.tabs.reload(tab.id); }; // reload only after the write lands
  $('enabled').onchange = (e) => save({ enabled: e.target.checked });
  $('hideReligious').onchange = (e) => save({ hideReligious: e.target.checked });

  if (host) {
    $('host').textContent = host;
    $('siteRow').hidden = false;
    $('siteName').textContent = host;
    $('site').checked = !s.disabled.includes(host);
    $('site').onchange = (e) => save({ disabled: e.target.checked ? s.disabled.filter((d) => d !== host) : [...s.disabled, host] });
  } else $('host').textContent = 'Works on web pages only';

  $('quit').onclick = () => { chrome.tabs.create({ url: chrome.runtime.getURL('quit.html') }); window.close(); };
})();
