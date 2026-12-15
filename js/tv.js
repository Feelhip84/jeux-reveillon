(function () {
  const $ = s => document.querySelector(s);
  const COULEURS = ['#22d3ee', '#ff2e88', '#ffc83d', '#4ade80'];
  const NOMS = ['Les gars', 'Les filles', 'Les lutins', 'Les rennes'];
  const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const now = () => Date.now();
  const melange = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- état durable (survit à un rafraîchissement de la télé) ----------
  let S;
  try { S = JSON.parse(sessionStorage.getItem('jr-tv') || 'null'); } catch (e) { S = null; }
  if (!S || !S.code) {
    S = {
      code: Array.from({ length: 4 }, () => LETTRES[Math.floor(Math.random() * LETTRES.length)]).join(''),
      cle: Math.random().toString(36).slice(2, 12),
      relais: null,
      equipes: [0, 1].map(i => ({ id: 'e' + i, n: NOMS[i], c: COULEURS[i], pts: 0 })),
      joueurs: {}
    };
  }
  const garder = () => { try { sessionStorage.setItem('jr-tv', JSON.stringify(S)); } catch (e) {} };

  // ---------- partie en cours (pas gardée) ----------
  let ecran = 'accueil', jeu = null, v = { k: 'accueil' }, priv = {}, depart = {};
  const medias = { images: [], audios: [] };
  let client = null, etatNet = 'connexion', animVu = 0;

  const eq = id => S.equipes.find(e => e.id === id);
  const enLigne = p => now() - (p.vu || 0) < 15000;
  const joueursDe = id => Object.entries(S.joueurs).filter(([, j]) => j.e === id && enLigne(j)).map(([pid]) => pid);

  // ---------- son ----------
  let ac = null;
  function son(type) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const notes = { buzz: [[220, .25, 'square']], bon: [[523, .12], [659, .12], [784, .25]], mauvais: [[180, .35, 'sawtooth']], tic: [[880, .05]], fin: [[392, .15], [523, .15], [659, .15], [784, .4]] }[type] || [];
      let t = ac.currentTime;
      notes.forEach(([f, d, w]) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = w || 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + .02); t += d * .9;
      });
    } catch (e) {}
  }

  // ---------- publication de l'état ----------
  let pubT = null;
  function publier() {
    garder();
    render();
    if (pubT) return;
    pubT = setTimeout(() => {
      pubT = null;
      if (!client) return;
      client.publish(NET.sujet(S.code, 's'), JSON.stringify(public_()), { retain: true, qos: 0 });
    }, 40);
  }
  function public_() {
    const j = {};
    for (const [pid, x] of Object.entries(S.joueurs)) j[pid] = { n: x.n, e: x.e, pts: x.pts || 0, on: enLigne(x) };
    return { code: S.code, son: sonActif, ecran, jeu: jeu && { id: jeu.id, titre: jeu.titre }, equipes: S.equipes, joueurs: j, v, ctl: controles(), t: now() };
  }

  // ---------- messages des cells ----------
  function recu(d) {
    if (!d || typeof d.p !== 'string' || d.p.length > 40) return;
    const pid = d.p, j = S.joueurs[pid];
    if (j) j.vu = now();
    if (d.k && d.k === S.cle) animVu = now();
    switch (d.t) {
      case 'salut': publier(); break;
      case 'hb': break;
      case 'join': {
        const n = String(d.n || '').trim().slice(0, 18) || 'Joueur';
        if (!eq(d.e)) return;
        S.joueurs[pid] = Object.assign(j || { pts: 0 }, { n, e: d.e, vu: now() });
        publier(); break;
      }
      case 'quitter': delete S.joueurs[pid]; publier(); break;
      case 'buzz': if (j) buzz(pid); break;
      case 'dit': if (j) recuDit(pid, d); break;
      case 'cmd': if (d.k === S.cle) action(String(d.id)); break;
    }
  }

  // présence : on republie quand quelqu'un arrive ou part
  let derniereVue = '';
  setInterval(() => {
    const sig = Object.values(S.joueurs).map(enLigne).join();
    if (sig !== derniereVue) { derniereVue = sig; publier(); }
  }, 3000);

  // ---------- contrôles (manette de l'animateur, qui joue aussi) ----------
  // Le bot mène la partie : il corrige, donne les points et passe à la suite. L'animateur choisit les jeux.
  function controles() {
    if (ecran === 'accueil') return JEUX.map(g => ['jeu:' + g.id, g.titre]).concat([['eq+', 'Une équipe de plus'], ['eq-', 'Une équipe de moins'], ['raz', 'Points à zéro']]);
    if (ecran === 'intro') return [['go', 'Commencer'], ['menu', 'Retour aux jeux']];
    if (ecran === 'fin') return [['menu', 'Retour aux jeux']];
    const c = [];
    if (v.k === 'manche') c.push(['suite', 'Commencer la manche']);
    if ((v.k === 'buzz' || v.k === 'tour') && !v.revele) {
      if (v.dernier && v.dernier.ok === false) c.push(['accepter', 'Accepter la réponse de ' + v.dernier.n]);
      c.push(['revele', 'Révéler']);
    }
    if (v.k === 'buzz' || v.k === 'tour') c.push(['suite', v.revele ? 'Suivant' : 'Passer']);
    c.push(['stop', 'Arrêter le jeu']);
    return c;
  }

  function action(id) {
    if (id.startsWith('jeu:')) return ouvrirJeu(id.slice(4));
    switch (id) {
      case 'menu': arreterMedia(); ecran = 'accueil'; jeu = null; v = { k: 'accueil' }; return publier();
      case 'stop': return terminer();
      case 'go': return demarrer();
      case 'suite': return suivant();
      case 'accepter': return accepter();
      case 'revele': return reveler();
      case 'eq+': return nbEquipes(1);
      case 'eq-': return nbEquipes(-1);
      case 'raz': S.equipes.forEach(x => x.pts = 0); Object.values(S.joueurs).forEach(j => j.pts = 0); return publier();
    }
  }
  function nbEquipes(d) {
    if (ecran !== 'accueil' && ecran !== 'intro') return;
    if (d > 0 && S.equipes.length < 4) { const i = S.equipes.length; S.equipes.push({ id: 'e' + Date.now().toString(36), n: NOMS[i], c: COULEURS[i], pts: 0 }); }
    if (d < 0 && S.equipes.length > 2) { const x = S.equipes.pop(); Object.values(S.joueurs).forEach(j => { if (j.e === x.id) j.e = S.equipes[0].id; }); }
    publier();
  }

  // ---------- le bot qui parle (si la télé sait parler) ----------
  function dire(txt) {
    try {
      if (!window.speechSynthesis || !txt) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(txt);
      u.lang = 'fr-CA'; u.rate = 1.05;
      const voix = speechSynthesis.getVoices().find(x => /^fr[-_]CA/i.test(x.lang)) || speechSynthesis.getVoices().find(x => /^fr/i.test(x.lang));
      if (voix) u.voice = voix;
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  // ---------- lecteur de musique de la télé ----------
  const lecteur = new Audio();
  lecteur.preload = 'auto';
  let sonActif = false;
  function silence() {
    const n = 800, b = new ArrayBuffer(44 + n), d = new DataView(b), w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); d.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); w(36, 'data'); d.setUint32(40, n, true);
    for (let i = 0; i < n; i++) d.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  function activerSon() {
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {}
    try { lecteur.src = silence(); const p = lecteur.play(); if (p && p.then) p.then(() => { sonActif = true; render(); }).catch(() => {}); else sonActif = true; } catch (e) {}
    sonActif = true;
    try { if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(' '); speechSynthesis.speak(u); } } catch (e) {}
    // si l'écran est un cell ou une tablette branchée sur la télé : on l'empêche de se mettre en veille
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {}
    try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {}
    render();
  }
  function jouer(url) {
    if (url && lecteur.src !== url) lecteur.src = url;
    const p = lecteur.play(); if (p && p.catch) p.catch(() => { sonActif = false; render(); });
  }

  // ---------- jeux ----------
  function ouvrirJeu(id) {
    jeu = JEUX.find(g => g.id === id); if (!jeu) return;
    ecran = 'intro'; v = { k: 'intro' }; publier();
  }

  function demarrer() {
    depart = {}; S.equipes.forEach(e => depart[e.id] = e.pts);
    priv = { cartes: [], i: -1, tourEq: 0, tourJ: {} };
    const chansons = melange(CHANSONS);
    let ci = 0;
    const prochaine = () => chansons[ci++ % chansons.length];
    if (jeu.type === 'buzz') {
      const choisies = PLEIN.manches.filter(m => !opts.exclues.includes(m.id));
      choisies.forEach(m => {
        priv.cartes.push({ manche: m });
        if (m.id === 'libre') for (let i = 0; i < opts.parManche; i++) priv.cartes.push({ m, chanson: prochaine() });
        else melange(PLEIN[m.id]).slice(0, opts.parManche).forEach(x => priv.cartes.push({ m, x }));
      });
    } else if (jeu.type === 'quiz') {
      melange(QUIZ[jeu.deck]).slice(0, opts.nbQuiz).forEach(x => priv.cartes.push({ quiz: x }));
    } else if (jeu.type === 'image') {
      if (medias.images.length) melange(medias.images).forEach(x => priv.cartes.push({ image: x }));
      else for (let i = 0; i < opts.nbChansons; i++) priv.cartes.push({ pochette: prochaine() });
    } else if (jeu.type === 'audio') {
      if (medias.audios.length) melange(medias.audios).forEach(x => priv.cartes.push({ audio: x }));
      else for (let i = 0; i < opts.nbChansons; i++) priv.cartes.push({ chanson: prochaine() });
    }
    priv.reserve = chansons.slice(ci + opts.nbChansons);
    if (!priv.cartes.length) return;
    ecran = 'jeu'; suivant();
  }

  // va chercher d'avance les extraits des prochaines cartes
  function precharger() {
    priv.cartes.slice(priv.i + 1, priv.i + 4).forEach(c => {
      const ch = c.chanson || c.pochette;
      if (ch) MUSIQUE.trouver(ch[0], ch[1]).then(r => { if (r && r.image && c.pochette) { const im = new Image(); im.src = r.image; } }).catch(() => {});
    });
  }

  function okDe(texte) { return [String(texte).split(' · ')[0], String(texte)]; }

  async function suivant() {
    arreterMedia();
    priv.i++;
    const no = priv.i;
    const c = priv.cartes[priv.i];
    if (!c) return terminer();
    if (c.manche) {
      v = { k: 'manche', titre: c.manche.titre, regle: c.manche.regle };
      dire(c.manche.titre + '. ' + c.manche.regle);
      plus(9000);
      return publier();
    }
    if (c.m && c.m.tour) {
      const e = S.equipes[priv.tourEq % S.equipes.length]; priv.tourEq++;
      const dispo = joueursDe(e.id);
      let p = null;
      if (dispo.length) { const k = (priv.tourJ[e.id] || 0); p = dispo[k % dispo.length]; priv.tourJ[e.id] = k + 1; }
      priv.fin = now() + c.m.duree * 1000;
      priv.q = { ok: [c.x] };
      v = { id: no, k: 'tour', manche: c.m.titre, eq: e.id, p, secret: c.x, revele: false, trouve: null, buzz: null, essai: 0, ouvert: true };
      dire('Au tour de ' + e.n + '. ' + (p ? S.joueurs[p].n + ' regarde son cell.' : ''));
      return publier();
    }
    // carte à buzzer
    v = { id: no, k: 'buzz', ouvert: true, bloq: [], buzz: null, revele: false, essai: 0 };
    v.num = priv.cartes.slice(0, priv.i + 1).filter(x => !x.manche).length;
    let duree = 40, lu = '';
    if (c.m && !c.chanson) {
      v.manche = c.m.titre;
      if (c.m.id === 'envers') { v.txt = c.x[0]; priv.rep = c.x[1]; priv.q = { ok: okDe(c.x[1]) }; }
      else if (c.m.id === 'trois') { v.txt = c.x[0]; v.aide = 'Qui chante ces trois titres ?'; priv.rep = c.x[1]; priv.q = { ok: [c.x[1]] }; }
      else if (c.m.id === 'mot') { v.txt = c.x[0].replace('___', '…'); priv.rep = c.x[1]; priv.q = { ok: [c.x[1]] }; }
      lu = v.aide || '';
    } else if (c.quiz) {
      const [q, ch, b, alias] = c.quiz;
      v.manche = jeu.titre; v.txt = q; v.ch = ch; v.kids = jeu.deck === 'enfants';
      priv.rep = ch[b]; priv.q = { ok: [ch[b]].concat(alias || []), choix: ch, bonne: b };
      duree = v.kids ? 45 : 35; lu = q;
    } else if (c.chanson || c.pochette) {
      const ch = c.chanson || c.pochette;
      v.manche = c.m ? c.m.titre : jeu.titre; v.charge = true; publier();
      let r = await MUSIQUE.trouver(ch[0], ch[1]);
      // chanson introuvable : on en prend une autre dans la réserve
      let essais = 0;
      while (!r && priv.reserve && priv.reserve.length && essais++ < 4) { const autre = priv.reserve.shift(); r = await MUSIQUE.trouver(autre[0], autre[1]); }
      if (no !== priv.i || ecran !== 'jeu') return;
      v.charge = false;
      if (!r) { v.erreur = 'Pas d\'accès aux extraits en ligne en ce moment.'; plus(5000); return publier(); }
      priv.rep = r.titre + ' · ' + r.artiste; priv.q = { ok: [r.titre.replace(/\s*\(.*\)\s*/g, ' ').trim(), r.artiste] };
      priv.pochette = r.image;
      if (c.pochette) {
        v.image = true; priv.img = { el: new Image() }; priv.img.el.src = r.image;
        priv.prog = 0; priv.focus = [0.3 + Math.random() * 0.4, 0.25 + Math.random() * 0.4];
        duree = opts.dureeImage;
      } else {
        v.txt = 'Écoutez bien…'; v.son = true; priv.audio = true;
        jouer(r.url); duree = 30;
      }
    } else if (c.image) {
      v.manche = jeu.titre; v.image = true; priv.rep = c.image.nom; priv.q = { ok: [c.image.nom] };
      priv.img = c.image; priv.prog = 0; priv.focus = [0.3 + Math.random() * 0.4, 0.25 + Math.random() * 0.4];
      duree = opts.dureeImage;
    } else if (c.audio) {
      v.manche = jeu.titre; v.txt = 'Écoutez bien…'; v.son = true; priv.rep = c.audio.nom; priv.q = { ok: [c.audio.nom] };
      priv.audio = true; jouer(c.audio.url); duree = 30;
    }
    priv.fin = now() + duree * 1000;
    if (lu) dire(lu);
    precharger();
    publier();
  }

  // ---------- buzz et réponse au micro ----------
  function peutBuzzer(pid) {
    const j = S.joueurs[pid]; if (!j || ecran !== 'jeu' || v.revele || v.buzz || !v.ouvert) return false;
    if (v.k === 'buzz') return !v.bloq.includes(j.e) && !v.charge && !v.erreur;
    if (v.k === 'tour') return j.e === v.eq && pid !== v.p;
    return false;
  }
  function buzz(pid) {
    if (!peutBuzzer(pid)) return;
    const j = S.joueurs[pid];
    v.essai++;
    v.buzz = { p: pid, e: j.e, n: j.n, essai: v.essai };
    v.dit = null;
    if (v.k === 'buzz') { priv.reste = Math.max(5000, priv.fin - now()); priv.fin = Infinity; }
    priv.finRep = now() + 15000;
    if (priv.audio) lecteur.pause();
    son('buzz'); publier();
  }
  function recuDit(pid, d) {
    if (ecran !== 'jeu' || !v.buzz || v.buzz.p !== pid || d.q !== v.id || d.essai !== v.buzz.essai) return;
    const alts = (Array.isArray(d.alts) ? d.alts : [d.txt]).map(x => String(x || '').slice(0, 120)).slice(0, 5);
    v.dit = { txt: alts[0] || '', fin: !!d.fin };
    if (!d.fin) { priv.finRep = Math.max(priv.finRep, now() + 4000); return publier(); }
    corriger(alts);
  }
  function corriger(alts) {
    const qui = v.buzz;
    const ok = !!(priv.q && alts.some(Boolean) && JUGE.juger(alts, priv.q));
    v.dernier = { p: qui.p, e: qui.e, n: qui.n, txt: alts[0] || '', ok };
    if (ok) return bon();
    mauvais();
  }

  function points(e, pid, n) {
    const x = eq(e); if (x) x.pts += n;
    if (pid && S.joueurs[pid]) S.joueurs[pid].pts = (S.joueurs[pid].pts || 0) + n;
  }

  function bon() {
    const qui = v.buzz || v.dernier; if (!qui) return;
    if (v.k === 'tour') {
      points(v.eq, v.p, 50); points(v.eq, qui.p, 50);
      v.revele = true; v.trouve = true; v.gagnant = qui; v.buzz = null; v.ouvert = false;
      son('bon'); dire('Bravo ' + qui.n + ' ! C\'était ' + v.secret + '.'); plus(7000);
      return publier();
    }
    points(qui.e, qui.p, 100); v.gagnant = qui; v.buzz = null;
    son('bon'); dire('Bonne réponse, ' + qui.n + ' ! ' + (priv.rep || '').replace(' · ', ', de '));
    reveler(true);
  }
  function accepter() {
    if (!v.dernier || v.dernier.ok !== false || v.revele) return;
    v.dernier.ok = true; v.buzz = v.dernier; bon();
  }
  function mauvais() {
    const qui = v.buzz; if (!qui) return;
    v.buzz = null; son('mauvais');
    if (v.k === 'tour') { dire('Non. Essayez encore !'); return publier(); }
    v.bloq.push(qui.e);
    if (v.bloq.length >= S.equipes.length) { dire('Non. Personne n\'a trouvé.'); return reveler(); }
    dire('Non ! ' + (eq(qui.e) || {}).n + ' est bloquée. Aux autres !');
    priv.fin = now() + (priv.reste || 15000);
    if (priv.audio) jouer();
    publier();
  }
  function reveler(dejaDit) {
    if (v.revele) return;
    if (v.k === 'tour') {
      v.revele = true; v.trouve = false; v.buzz = null; v.ouvert = false; son('mauvais');
      dire('Le temps est écoulé. C\'était ' + v.secret + '.'); plus(7000); return publier();
    }
    if (v.k !== 'buzz') return;
    v.revele = true; v.ouvert = false; v.buzz = null; v.rep = priv.rep; v.pochette = priv.pochette || null;
    if (priv.img) priv.prog = 1;
    if (priv.audio) jouer();
    if (!dejaDit && priv.rep) dire('La réponse était ' + priv.rep.replace(' · ', ', de '));
    plus(9000);
    publier();
  }
  // le bot passe tout seul à la suite après un moment
  function plus(ms) {
    clearTimeout(priv.auto);
    const i = priv.i;
    priv.auto = setTimeout(() => { if (ecran === 'jeu' && priv.i === i) suivant(); }, ms);
  }

  function terminer() {
    arreterMedia();
    if (!jeu) { ecran = 'accueil'; return publier(); }
    ecran = 'fin';
    v = { k: 'fin', gains: S.equipes.map(e => ({ id: e.id, g: e.pts - (depart[e.id] || 0) })) };
    const rang = S.equipes.slice().sort((a, b) => b.pts - a.pts);
    son('fin'); dire('Fin du jeu ! ' + rang[0].n + ' mène avec ' + rang[0].pts + ' points.');
    publier();
  }

  function arreterMedia() {
    clearTimeout(priv.auto);
    if (priv.audio) { lecteur.pause(); priv.audio = null; }
    priv.img = null; priv.pochette = null; priv.q = null;
  }

  // ---------- options d'intro ----------
  const opts = { parManche: 3, exclues: [], nbQuiz: 12, nbChansons: 10 };

  // ---------- chrono / animation ----------
  const toile = document.createElement('canvas');
  toile.id = 'toile';
  let derTick = now();
  function boucle() {
    const t = now(), dt = (t - derTick) / 1000; derTick = t;
    if (ecran === 'jeu' && (v.k === 'buzz' || v.k === 'tour') && !v.revele) {
      // temps pour répondre au micro
      if (v.buzz && t > priv.finRep) corriger(v.dit && v.dit.txt ? [v.dit.txt] : []);
      // temps pour buzzer
      else if (!v.buzz && !v.charge && !v.erreur && t > priv.fin) reveler();
      const el = $('#chrono');
      if (el) el.textContent = v.buzz ? Math.max(0, Math.ceil((priv.finRep - t) / 1000)) : (isFinite(priv.fin) ? Math.max(0, Math.ceil((priv.fin - t) / 1000)) : '');
    }
    // image qui se dévoile
    if (ecran === 'jeu' && v.k === 'buzz' && priv.img) {
      if (!v.buzz && !v.revele) priv.prog = Math.min(1, priv.prog + dt / opts.dureeImage);
      dessiner();
    }
    requestAnimationFrame(boucle);
  }
  opts.dureeImage = 30;
  lecteur.addEventListener('ended', () => { if (ecran === 'jeu' && v.k === 'buzz' && v.son && !v.buzz && !v.revele) reveler(); });
  function dessiner() {
    const img = priv.img && priv.img.el; if (!img || !img.naturalWidth) return;
    const box = toile.parentElement; if (!box) return;
    const W = box.clientWidth, H = box.clientHeight;
    if (toile.width !== W || toile.height !== H) { toile.width = W; toile.height = H; }
    const ctx = toile.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    const r = Math.min(W / img.naturalWidth, H / img.naturalHeight);
    const w = img.naturalWidth * r, h = img.naturalHeight * r, x = (W - w) / 2, y = (H - h) / 2;
    const p = v.revele ? 1 : priv.prog;
    if (jeu.mode === 'pixel') {
      const taille = Math.max(1, Math.round(70 * Math.pow(1 - p, 2.2)));
      const pw = Math.max(1, Math.round(w / taille)), ph = Math.max(1, Math.round(h / taille));
      const off = priv.off || (priv.off = document.createElement('canvas'));
      off.width = pw; off.height = ph;
      off.getContext('2d').drawImage(img, 0, 0, pw, ph);
      ctx.imageSmoothingEnabled = taille <= 1;
      ctx.drawImage(off, 0, 0, pw, ph, x, y, w, h);
    } else {
      const z = 1 + 9 * Math.pow(1 - p, 1.8);
      const [fx, fy] = priv.focus;
      const sw = img.naturalWidth / z, sh = img.naturalHeight / z;
      const sx = Math.min(img.naturalWidth - sw, Math.max(0, fx * img.naturalWidth - sw / 2));
      const sy = Math.min(img.naturalHeight - sh, Math.max(0, fy * img.naturalHeight - sh / 2));
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    }
  }

  // ---------- affichage ----------
  function urlManette(anim) {
    const base = location.href.split('?')[0].split('#')[0].replace(/index\.html$/, '');
    const q = new URLSearchParams({ r: S.code, b: String(S.relais || 0) });
    if (NET.relaisPerso()) q.set('relais', NET.relaisPerso());
    if (anim) q.set('k', S.cle);
    return base + 'manette.html?' + q.toString();
  }
  function qrSvg(texte) {
    const qr = qrcode(0, 'M'); qr.addData(texte); qr.make();
    const n = qr.getModuleCount(); let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#0b0820"/></svg>`;
  }

  function salon(petit) {
    const url = urlManette(false);
    return `<section class="salon ${petit ? 'petit' : ''}">
      <div class="qr">${qrSvg(url)}</div>
      <div class="rejoindre">
        <p class="sur">Scanne avec ton cell pour jouer</p>
        <p class="code">${esc(S.code)}</p>
        <p class="aide">Ou va sur la page de la manette et entre ce code.</p>
      </div>
      <div class="equipes">${S.equipes.map(e => {
        const js = Object.entries(S.joueurs).filter(([, j]) => j.e === e.id);
        return `<div class="eq" style="--c:${e.c}">
          <div class="eqtete">${petit ? `<b>${esc(e.n)}</b>` : `<input class="nomeq" data-eq="${e.id}" value="${esc(e.n)}" aria-label="Nom de l'équipe" maxlength="18">`}<span class="pts">${e.pts}</span></div>
          <div class="js">${js.map(([pid, j]) => `<span class="j ${enLigne(j) ? '' : 'off'}">${esc(j.n)}${petit ? '' : `<button class="x" data-retirer="${pid}" aria-label="Retirer ${esc(j.n)}">×</button>`}</span>`).join('') || '<span class="vide">Personne encore</span>'}</div>
        </div>`;
      }).join('')}</div>
      ${petit ? '' : `<div class="nbeq"><button data-nbeq="-1" aria-label="Une équipe de moins">−</button><span>${S.equipes.length} équipes</span><button data-nbeq="1" aria-label="Une équipe de plus">+</button><button class="lien" data-raz>Remettre les points à zéro</button></div>`}
    </section>`;
  }

  function vueAccueil() {
    return `<div class="accueil">
      <section class="jeux">
        <h1>Les jeux du réveillon</h1>
        <p class="intro">Le jeu s'affiche ici. Chaque joueur scanne le code : son cell devient un buzzer avec micro. Le bot corrige les réponses et mène la partie.</p>
        <div class="grille">${JEUX.map((g, i) => `<button class="carte" style="--c:${g.couleur}" data-act="jeu:${g.id}"><span class="no">${i + 1}</span><b>${esc(g.titre)}</b><small>${esc(g.sous)}</small></button>`).join('')}</div>
      </section>
      <div class="cote">${salon(false)}${now() - animVu > 20000 ? `<section class="salon anim-qr"><div class="qr">${qrSvg(urlManette(true))}</div><div><p class="sur">Animateur</p><p class="aide">Une seule personne scanne ce code-ci : elle choisit les jeux et joue aussi. Le bot s'occupe du reste.</p></div></section>` : ''}</div>
    </div>`;
  }

  function vueIntro() {
    let reglages = '';
    if (jeu.type === 'buzz') {
      reglages = `<h3>Manches</h3><div class="manches">${PLEIN.manches.map(m => `<label class="chk"><input type="checkbox" data-manche="${m.id}" ${opts.exclues.includes(m.id) ? '' : 'checked'}><span><b>${esc(m.titre)}</b><small>${esc(m.regle)}</small></span></label>`).join('')}</div>
        <label class="ligne">Défis par manche <input type="number" min="1" max="12" value="${opts.parManche}" data-opt="parManche"></label>`;
    } else if (jeu.type === 'quiz') {
      reglages = `<label class="ligne">Nombre de questions <input type="number" min="1" max="${QUIZ[jeu.deck].length}" value="${Math.min(opts.nbQuiz, QUIZ[jeu.deck].length)}" data-opt="nbQuiz"></label>
        <p class="note">La première personne qui buzze dit sa réponse au micro (le choix ou la lettre). Le bot corrige. Bonne réponse : 100 points. Mauvaise : son équipe est bloquée pour cette question.</p>`;
    } else if (jeu.type === 'image') {
      reglages = `<p class="note">La télé montre des pochettes d'albums trouvées en ligne. Buzze et dis l'artiste ou le titre. Si tu veux, tu peux plutôt choisir des photos sur cet appareil : le nom du fichier sert de réponse.</p>
        <label class="fichier">Choisir des photos (facultatif)<input type="file" accept="image/*" multiple data-media="images"></label>
        <p class="compte">${medias.images.length} photo${medias.images.length > 1 ? 's' : ''} prête${medias.images.length > 1 ? 's' : ''}</p>
        <label class="ligne">Secondes par photo <input type="number" min="10" max="90" value="${opts.dureeImage}" data-opt="dureeImage"></label>`;
    } else if (jeu.type === 'audio') {
      reglages = `<p class="note">La télé fait jouer des extraits de 30 secondes trouvés en ligne. Buzze et dis le titre ou l'interprète au micro.</p>
        <label class="fichier">Choisir mes propres extraits (facultatif)<input type="file" accept="audio/*" multiple data-media="audios"></label>
        <p class="compte">${medias.audios.length} extrait${medias.audios.length > 1 ? 's' : ''} prêt${medias.audios.length > 1 ? 's' : ''}</p>`;
    }
    const bloque = false;
    return `<div class="intro-jeu" style="--c:${jeu.couleur}">
      <div class="col"><p class="sur">Prochain jeu</p><h1>${esc(jeu.titre)}</h1><p class="lead">${esc(jeu.sous)}</p>${reglages}
      ${bloque ? '<p class="alerte">Ajoute au moins une photo pour commencer.</p>' : ''}</div>
      ${salon(true)}
    </div>`;
  }

  function bandeauScores() {
    return `<div class="scores">${S.equipes.map(e => `<span style="--c:${e.c}"><b>${esc(e.n)}</b>${e.pts}</span>`).join('')}</div>`;
  }

  function bulleMicro() {
    if (v.buzz) {
      const b = eq(v.buzz.e);
      return `<div class="buzzeur" style="--c:${b.c}"><small>Au micro</small><b>${esc(v.buzz.n)}</b><span class="dit">${v.dit && v.dit.txt ? '« ' + esc(v.dit.txt) + ' »' : 'Parle…'}</span><span id="chrono" class="mini"></span></div>`;
    }
    if (v.dernier && v.dernier.ok === false && !v.revele) return `<div class="verdict non"><b>✗ ${esc(v.dernier.n)}</b><span>${v.dernier.txt ? '« ' + esc(v.dernier.txt) + ' »' : 'Rien entendu'}</span></div>`;
    return '';
  }

  function vueJeu() {
    const tete = `<header class="jtete"><span class="mjeu">${esc(jeu.titre)}</span>${v.manche ? `<span class="mmanche">${esc(v.manche)}</span>` : ''}<span class="mcode">Code ${esc(S.code)}</span></header>`;
    if (v.k === 'manche') return tete + `<div class="manche-carte" style="--c:${jeu.couleur}"><p class="sur">Nouvelle manche</p><h1>${esc(v.titre)}</h1><p class="lead">${esc(v.regle)}</p></div>` + bandeauScores();
    if (v.k === 'tour') {
      const e = eq(v.eq), j = v.p && S.joueurs[v.p];
      return tete + `<div class="tour" style="--c:${e.c}">
        <p class="sur">Au tour de</p><h1>${esc(e.n)}</h1>
        <p class="lead">${j ? `<b>${esc(j.n)}</b> regarde son cell et fait deviner. Son équipe buzze et répond au micro !` : 'Personne de cette équipe n\'est connecté.'}</p>
        ${v.revele ? `<div class="reponse ${v.trouve ? 'oui' : 'non'}"><small>${v.trouve ? esc(v.gagnant.n) + ' a trouvé ! +100' : 'Pas trouvé'}</small>${esc(v.secret)}</div>`
          : `${bulleMicro()}${v.buzz ? '' : `<div id="chrono" class="chrono">${Math.ceil((priv.fin - now()) / 1000)}</div>`}`}
      </div>` + bandeauScores();
    }
    if (v.k === 'buzz') {
      const bloques = v.bloq.map(id => eq(id)).filter(Boolean);
      let gauche;
      if (v.charge) gauche = `<div class="defi"><small>Défi ${v.num}</small><h1>On cherche la chanson…</h1></div>`;
      else if (v.erreur) gauche = `<div class="defi"><small>Défi ${v.num}</small><h1>Oups</h1><p class="aide">${esc(v.erreur)} On passe au suivant.</p></div>`;
      else if (v.image) gauche = `<div class="cadre" id="cadre"></div>`;
      else if (v.revele && v.pochette) gauche = `<div class="defi pochette"><img src="${esc(v.pochette)}" alt=""><div><small>C'était</small><h1>${esc(v.rep)}</h1></div></div>`;
      else gauche = `<div class="defi ${v.son ? 'ecoute' : ''}"><small>${v.ch ? 'Question' : 'Défi'} ${v.num}</small>${v.aide ? `<p class="aide">${esc(v.aide)}</p>` : ''}<h1>${v.son ? '<span class="onde"><i></i><i></i><i></i><i></i><i></i></span>' : ''}${esc(v.txt)}</h1>
        ${v.ch ? `<div class="choix ${v.kids ? 'kids' : ''}">${v.ch.map((c, i) => `<div class="ch c${i} ${v.revele ? (c === v.rep ? 'bonne' : 'faux') : ''}"><span class="lettre">${'ABCD'[i]}</span><b>${esc(c)}</b></div>`).join('')}</div>` : ''}</div>`;
      return tete + `<div class="buzz-zone">
        ${gauche}
        <div class="etat-buzz">
          ${v.revele ? `<div class="reponse ${v.gagnant ? 'oui' : ''}"><small>${v.gagnant ? esc(v.gagnant.n) + ' · +100 pour ' + esc(eq(v.gagnant.e).n) : 'Réponse'}</small>${esc(v.rep || '—')}</div>`
          : `${bulleMicro()}${v.buzz || v.charge || v.erreur ? '' : `<div class="attente">À vos buzzers !</div><div id="chrono" class="chrono petit"></div>`}`}
          ${bloques.length && !v.revele ? `<p class="bloq">Bloquées : ${bloques.map(e => esc(e.n)).join(', ')}</p>` : ''}
        </div>
      </div>` + bandeauScores();
    }
    return tete;
  }

  function vueFin() {
    const rang = S.equipes.slice().sort((a, b) => b.pts - a.pts);
    const top = Object.values(S.joueurs).sort((a, b) => (b.pts || 0) - (a.pts || 0)).slice(0, 5);
    return `<div class="fin">
      <p class="sur">${esc(jeu ? jeu.titre : '')} · terminé</p>
      <h1>${esc(rang[0].n)} mène la soirée</h1>
      <div class="podium">${rang.map((e, i) => { const g = (v.gains || []).find(x => x.id === e.id); return `<div class="pod" style="--c:${e.c}"><span class="rg">${i + 1}</span><b>${esc(e.n)}</b><span class="tot">${e.pts}</span><small>+${g ? g.g : 0} ce jeu</small></div>`; }).join('')}</div>
      ${top.length ? `<h3>Meilleurs joueurs</h3><ol class="top">${top.map(j => `<li><b>${esc(j.n)}</b> ${j.pts || 0}</li>`).join('')}</ol>` : ''}
    </div>`;
  }

  function render() {
    const scene = $('#scene');
    const focusEl = document.activeElement && document.activeElement.matches('input.nomeq') ? document.activeElement.dataset.eq : null;
    let h = '';
    if (ecran === 'accueil') h = vueAccueil();
    else if (ecran === 'intro') h = vueIntro();
    else if (ecran === 'jeu') h = vueJeu();
    else h = vueFin();
    if (focusEl) return renderBarre(); // ne pas effacer pendant qu'on tape un nom d'équipe
    scene.innerHTML = h;
    const cadre = $('#cadre'); if (cadre) cadre.appendChild(toile);
    const voile = $('#voile');
    if (voile) { voile.hidden = sonActif; if (!sonActif && document.activeElement !== $('#activer')) { try { $('#activer').focus(); } catch (e) {} } }
    renderBarre();
  }
  function renderBarre() {
    const c = controles().filter(x => !x[0].startsWith('jeu:'));
    $('#barre').innerHTML = c.map((x, i) => `<button data-act="${x[0]}" class="${x[0] === 'bon' ? 'vert' : x[0] === 'mauvais' || x[0] === 'rate' ? 'rouge' : x[0] === 'stop' || x[0] === 'menu' ? 'discret' : ''}"><kbd>${i + 1}</kbd>${esc(x[1])}</button>`).join('');
    $('#net').textContent = etatNet === 'en ligne' ? 'En direct' : etatNet;
    $('#net').className = etatNet === 'en ligne' ? 'ok' : '';
  }

  // ---------- interactions télé ----------
  document.addEventListener('click', e => {
    if (ac && ac.state === 'suspended') ac.resume();
    if (e.target.closest('#activer')) return activerSon();
    const a = e.target.closest('[data-act]'); if (a) return action(a.dataset.act);
    const r = e.target.closest('[data-retirer]'); if (r) { delete S.joueurs[r.dataset.retirer]; return publier(); }
    const n = e.target.closest('[data-nbeq]');
    if (n) {
      const d = +n.dataset.nbeq;
      if (d > 0 && S.equipes.length < 4) { const i = S.equipes.length; S.equipes.push({ id: 'e' + Date.now().toString(36), n: NOMS[i], c: COULEURS[i], pts: 0 }); }
      if (d < 0 && S.equipes.length > 2) { const x = S.equipes.pop(); Object.values(S.joueurs).forEach(j => { if (j.e === x.id) j.e = S.equipes[0].id; }); }
      return publier();
    }
    if (e.target.closest('[data-raz]')) { S.equipes.forEach(x => x.pts = 0); Object.values(S.joueurs).forEach(j => j.pts = 0); return publier(); }
    if (e.target.closest('[data-panneau]')) return $('#panneau').classList.toggle('ouvert');
    if (e.target.closest('#plein')) { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (x) {} }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('input.nomeq')) { const x = eq(t.dataset.eq); if (x) { x.n = t.value.trim().slice(0, 18) || x.n; t.blur(); publier(); } }
    if (t.dataset.manche) { opts.exclues = opts.exclues.filter(m => m !== t.dataset.manche); if (!t.checked) opts.exclues.push(t.dataset.manche); }
    if (t.dataset.opt) { const n = parseInt(t.value, 10); if (n > 0) opts[t.dataset.opt] = n; }
    if (t.dataset.media) {
      const nom = f => f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
      Array.from(t.files || []).forEach(f => {
        const url = URL.createObjectURL(f);
        if (t.dataset.media === 'images') { const el = new Image(); el.src = url; medias.images.push({ nom: nom(f), url, el }); }
        else medias.audios.push({ nom: nom(f), url });
      });
      render();
    }
  });
  document.addEventListener('keydown', e => {
    if (e.target.matches('input')) { if (e.key === 'Enter') e.target.blur(); return; }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 9) {
      const c = ecran === 'accueil' ? controles() : controles().filter(x => !x[0].startsWith('jeu:'));
      if (c[n - 1]) action(c[n - 1][0]);
    }
  });

  // ---------- panneau animateur ----------
  function panneau() {
    $('#panneau').innerHTML = `<h2>Manette de l'animateur</h2><p>Scanne ce code avec TON cell pour mener la partie à distance (et jouer avec ton équipe). Ne le montre pas aux autres.</p><div class="qr">${qrSvg(urlManette(true))}</div><button data-panneau class="lien">Fermer</button>`;
  }

  // ---------- démarrage ----------
  render();
  NET.connecter({
    index: S.relais,
    pret: (c, i) => { client = c; S.relais = i; garder(); panneau(); },
    connecte: c => { c.subscribe(NET.sujet(S.code, 'in'), { qos: 0 }); client = c; publier(); },
    etat: x => { etatNet = x; renderBarre(); },
    message: (t, d) => recu(d)
  });
  requestAnimationFrame(boucle);
})();
