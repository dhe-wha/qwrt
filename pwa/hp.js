'use strict';
/* Tambahan khusus versi HP (/pwa/). Logika & halaman tetap dari ../web/app.js:
   - menu bawah diberi ikon + nama pendek
   - setiap sel tabel diberi label kolomnya (data-l) supaya pwa.css bisa menampilkan baris sebagai kartu
   - service worker untuk pemasangan ke layar utama */
(() => {
  const PENDEK = { pengajuan: 'Ajukan', daftar: 'Daftar', staf: 'Staf', dokumen: 'Dokumen', transport: 'Tempo', kehadiran: 'Hadir', setting: 'Setting' };
  const dock = document.getElementById('dock'), pages = document.getElementById('pages');
  const hiasDock = () => dock.querySelectorAll('[data-dock]').forEach(b => {
    if (b.dataset.hp) return;
    const m = MENU.find(x => x.k === b.dataset.dock); if (!m) return;
    b.dataset.hp = '1'; b.title = m.l;
    b.innerHTML = `${ic(m.i)}<span>${PENDEK[m.k] || m.l}</span>`;
  });
  const labelTabel = () => pages.querySelectorAll('table.t').forEach(t => {
    const h = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim());
    t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => {
      if (h[i] && td.dataset.l !== h[i]) td.dataset.l = h[i];
    }));
  });
  // form & kartu cuti selebar kertas A4: diperkecil supaya pas selebar layar (cetak tetap ukuran asli)
  const frame = document.getElementById('mFrame');
  const pasFrame = () => {
    const d = frame.contentDocument; if (!d || !d.documentElement) return;
    d.documentElement.style.zoom = '';
    const lebar = Math.max(d.documentElement.scrollWidth, d.body ? d.body.scrollWidth : 0);
    if (lebar > frame.clientWidth) d.documentElement.style.zoom = String((frame.clientWidth - 4) / lebar);
  };
  frame.addEventListener('load', pasFrame);
  addEventListener('resize', pasFrame);
  new MutationObserver(hiasDock).observe(dock, { childList: true });
  new MutationObserver(labelTabel).observe(pages, { childList: true, subtree: true });
  hiasDock(); labelTabel();
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
