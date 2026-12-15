// Extraits de chansons trouvés en ligne (iTunes, sinon Deezer) et correction des réponses dites au micro.
window.MUSIQUE = (function () {
  let n = 0;
  function jsonp(url, ms) {
    return new Promise((ok, ko) => {
      const cb = '__jr' + (++n) + Date.now().toString(36);
      const s = document.createElement('script');
      const fin = () => { delete window[cb]; s.remove(); };
      const t = setTimeout(() => { fin(); ko(new Error('délai')); }, ms || 7000);
      window[cb] = d => { clearTimeout(t); fin(); ok(d); };
      s.onerror = () => { clearTimeout(t); fin(); ko(new Error('réseau')); };
      s.src = url + (url.includes('?') ? '&' : '?') + 'callback=' + cb;
      document.head.appendChild(s);
    });
  }

  const cache = {};
  // Retourne { url, image, titre, artiste } ou null
  async function trouver(artiste, titre) {
    const cle = artiste + '|' + titre;
    if (cache[cle] !== undefined) return cache[cle];
    const voulu = JUGE.mots(artiste)[0] || JUGE.norm(artiste);
    const bon = a => JUGE.norm(a).includes(voulu);
    let r = null;
    try {
      const d = await jsonp('https://itunes.apple.com/search?entity=song&limit=10&country=CA&term=' + encodeURIComponent(artiste + ' ' + titre));
      const x = (d.results || []).find(x => x.previewUrl && bon(x.artistName)) || null;
      if (x) r = { url: x.previewUrl, image: (x.artworkUrl100 || '').replace('100x100bb', '600x600bb'), titre, artiste };
    } catch (e) {}
    if (!r) {
      try {
        const d = await jsonp('https://api.deezer.com/search?output=jsonp&limit=10&q=' + encodeURIComponent('artist:"' + artiste + '" track:"' + titre + '"'));
        const x = (d.data || []).find(x => x.preview && x.artist && bon(x.artist.name)) || null;
        if (x) r = { url: x.preview, image: x.album && (x.album.cover_xl || x.album.cover_big) || '', titre, artiste };
      } catch (e) {}
    }
    cache[cle] = r;
    return r;
  }

  return { trouver };
})();

window.JUGE = (function () {
  const STOP = new Set('le la les l un une des de du d et a au aux en the an of to c est ce que qui mon ma mes ton ta tes son sa ses on je j tu il elle y s is it my your me moi c\'est euh ben bah'.split(' '));
  const NOMBRES = { zero: '0', un: '1', une: '1', deux: '2', trois: '3', quatre: '4', cinq: '5', six: '6', sept: '7', huit: '8', neuf: '9', dix: '10', onze: '11', douze: '12', treize: '13', quatorze: '14', quinze: '15', seize: '16', vingt: '20', trente: '30' };
  function norm(s) {
    return String(s || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/&/g, ' et ')
      .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
      .split(' ').map(t => NOMBRES[t] || t).join(' ');
  }
  function racine(t) { return t.length > 3 ? t.replace(/(s|x)$/, '') : t; }
  function mots(s) {
    const tout = norm(s).split(' ').filter(Boolean);
    const m = tout.filter(t => !STOP.has(t));
    return (m.length ? m : tout).map(racine);
  }
  function lev(a, b) {
    const d = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let p = d[0]; d[0] = i;
      for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; }
    }
    return d[b.length];
  }
  function pareil(a, b) {
    if (a === b) return true;
    const l = Math.min(a.length, b.length);
    if (l < 4) return false;
    return lev(a, b) <= (l >= 8 ? 2 : 1);
  }
  // Est-ce que « dit » contient la réponse « cible » ?
  function contient(dit, cible) {
    const nc = norm(cible); if (!nc) return false;
    if ((' ' + norm(dit) + ' ').includes(' ' + nc + ' ')) return true;
    const collee = nc.replace(/ /g, '');
    if (nc.includes(' ') && collee.length >= 4 && norm(dit).replace(/ /g, '').includes(collee)) return true;
    const T = mots(cible), D = mots(dit);
    if (!T.length) return false;
    const touches = T.filter(t => D.some(d => pareil(d, t))).length;
    const requis = T.length <= 3 ? T.length : Math.ceil(T.length * 0.7);
    return touches >= requis;
  }
  // lettre dite pour un choix : « B », « la B », « réponse B »…
  const LETTRES = { a: 0, ah: 0, b: 1, be: 1, bee: 1, c: 2, ce: 2, se: 2, ses: 2, cest: 2, d: 3, de: 3, des: 3, dee: 3 };
  function lettre(dit) {
    const s = norm(dit).replace(/^((la|le|reponse|lettre|c est|choix|cest) )+/, '').replace(/ /g, '');
    return s in LETTRES ? LETTRES[s] : -1;
  }
  // q = { ok: [réponses acceptées], choix: [..], bonne: index } ; alts = ce que le micro a compris
  function juger(alts, q) {
    alts = (alts || []).filter(Boolean);
    for (const dit of alts) {
      if (q.choix) {
        const l = lettre(dit);
        if (l >= 0) return l === q.bonne;
        const autres = q.choix.filter((c, i) => i !== q.bonne && contient(dit, c) && !contient(q.choix[q.bonne], c));
        if (autres.length) continue;
      }
      if (q.ok.some(o => contient(dit, o))) return true;
    }
    return false;
  }
  return { norm, mots, contient, juger };
})();
