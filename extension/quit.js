const $ = (id) => document.getElementById(id);
const a = ART_PACK.filter((x) => x.w / x.h > 1.3 && x.w >= 500)[Math.floor(Math.random() * 20)] || ART_PACK[0];
$('art').src = 'pack/' + a.file; $('art').alt = a.title;
$('cap').textContent = `${a.title} · ${a.artist}`;
$('stay').onclick = () => window.close();
$('quit').onclick = async () => {
  await chrome.storage.local.set({ enabled: false });
  $('ask').style.display = 'none'; $('done').style.display = 'block';
};
