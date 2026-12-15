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
  let client = null, etatNet = 'connexion';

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
    return { code: S.code, ecran, jeu: jeu && { id: jeu.id, titre: jeu.titre }, equipes: S.equipes, joueurs: j, v, ctl: controles(), t: now() };
  }

  // ---------- messages des cells ----------
  function recu(d) {
    if (!d || typeof d.p !== 'string' || d.p.length > 40) return;
    const pid = d.p, j = S.joueurs[pid];
    if (j) j.vu = now();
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
      case 'rep': if (j) repQuiz(pid, d.i, d.q); break;
      case 'cmd': if (d.k === S.cle) action(String(d.id)); break;
    }
  }

  // présence : on republie quand quelqu'un arrive ou part
  let derniereVue = '';
  setInterval(() => {
    const sig = Object.values(S.joueurs).map(enLigne).join();
    if (sig !== derniereVue) { derniereVue = sig; publier(); }
  }, 3000);

  // ---------- contrôles (boutons télé + manette animateur) ----------
  function controles() {
    if (ecran === 'accueil') return JEUX.map(g => ['jeu:' + g.id, g.titre]);
    if (ecran === 'intro') return [['go', 'Commencer'], ['menu', 'Retour aux jeux']];
    if (ecran === 'fin') return [['menu', 'Retour aux jeux']];
    const c = [];
    if (v.k === 'manche') c.push(['suite', 'Commencer la manche']);
    if (v.k === 'tour') {
      if (!v.revele) c.push(['bon', 'Trouvé !'], ['rate', 'Pas trouvé']);
      else c.push(['suite', 'Suivant']);
      if (!v.revele && !v.p) c.push(['montrer', 'Montrer sur la télé']);
    }
    if (v.k === 'buzz') {
      if (v.buzz && !v.revele) c.push(['bon', 'Bonne réponse'], ['mauvais', 'Mauvaise réponse']);
      if (!v.revele) c.push(['revele', 'Révéler']);
      if (priv.audio && !v.revele) c.push(['rejouer', 'Rejouer l\'extrait']);
      c.push(['suite', v.revele ? 'Suivant' : 'Passer']);
    }
    if (v.k === 'quiz') c.push(v.bonne == null ? ['revele', 'Révéler'] : ['suite', 'Suivant']);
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
      case 'bon': return bon();
      case 'mauvais': return mauvais();
      case 'rate': v.revele = true; v.trouve = false; son('mauvais'); return publier();
      case 'revele': return reveler();
      case 'montrer': v.surTele = true; return publier();
      case 'rejouer': if (priv.audio) { priv.audio.currentTime = 0; priv.audio.play().catch(() => {}); } return;
    }
  }

  // ---------- jeux ----------
  function ouvrirJeu(id) {
    jeu = JEUX.find(g => g.id === id); if (!jeu) return;
    ecran = 'intro'; v = { k: 'intro' }; publier();
  }

  function demarrer() {
    depart = {}; S.equipes.forEach(e => depart[e.id] = e.pts);
    priv = { cartes: [], i: -1, tourEq: 0, tourJ: {} };
    if (jeu.type === 'buzz') {
      const choisies = PLEIN.manches.filter(m => !opts.exclues.includes(m.id));
      choisies.forEach(m => {
        priv.cartes.push({ manche: m });
        const src = m.id === 'envers' || m.id === 'trois' || m.id === 'mot' ? melange(PLEIN[m.id]) : melange(PLEIN[m.id]);
        src.slice(0, opts.parManche).forEach(x => priv.cartes.push({ m, x }));
      });
    } else if (jeu.type === 'quiz') {
      melange(QUIZ[jeu.deck]).slice(0, opts.nbQuiz).forEach(x => priv.cartes.push({ quiz: x }));
    } else if (jeu.type === 'image') {
      if (!medias.images.length) return publier();
      melange(medias.images).forEach(x => priv.cartes.push({ image: x }));
    } else if (jeu.type === 'audio') {
      if (medias.audios.length) melange(medias.audios).forEach(x => priv.cartes.push({ audio: x }));
      else PLEIN.libre.forEach(t => priv.cartes.push({ m: PLEIN.manches.find(m => m.id === 'libre'), x: t }));
    }
    if (!priv.cartes.length) return;
    ecran = 'jeu'; suivant();
  }

  function suivant() {
    arreterMedia();
    priv.i++;
    const c = priv.cartes[priv.i];
    if (!c) return terminer();
    if (c.manche) { v = { k: 'manche', titre: c.manche.titre, regle: c.manche.regle }; return publier(); }
    if (c.quiz) {
      const [q, ch, b] = c.quiz;
      priv.bonne = b; priv.reps = {}; priv.debut = now(); priv.duree = jeu.deck === 'enfants' ? 30 : 20; priv.fin = now() + priv.duree * 1000;
      v = { k: 'quiz', i: priv.i + 1, n: priv.cartes.length, q, ch, kids: jeu.deck === 'enfants', rep: {}, bonne: null, res: null };
      return publier();
    }
    if (c.m && c.m.tour) {
      const ordre = S.equipes;
      const e = ordre[priv.tourEq % ordre.length]; priv.tourEq++;
      const dispo = joueursDe(e.id);
      let p = null;
      if (dispo.length) { const k = (priv.tourJ[e.id] || 0); p = dispo[k % dispo.length]; priv.tourJ[e.id] = k + 1; }
      priv.fin = now() + c.m.duree * 1000; priv.temps = true;
      v = { k: 'tour', manche: c.m.titre, eq: e.id, p, secret: c.x, revele: false, trouve: null, surTele: false };
      return publier();
    }
    // carte à buzzer
    v = { k: 'buzz', ouvert: true, bloq: [], buzz: null, revele: false };
    if (c.m) {
      v.manche = c.m.titre;
      if (c.m.id === 'envers') { v.txt = c.x[0]; priv.rep = c.x[1]; }
      else if (c.m.id === 'trois') { v.txt = c.x[0]; v.aide = 'Qui chante ces trois titres ?'; priv.rep = c.x[1]; }
      else if (c.m.id === 'mot') { v.txt = c.x[0]; priv.rep = c.x[1]; }
      else { v.txt = c.x; priv.rep = null; v.libre = true; }
    } else if (c.image) {
      v.manche = jeu.titre; v.image = true; priv.rep = c.image.nom;
      priv.img = c.image; priv.prog = 0; priv.focus = [0.3 + Math.random() * 0.4, 0.25 + Math.random() * 0.4];
    } else if (c.audio) {
      v.manche = jeu.titre; v.txt = 'Écoutez bien…'; priv.rep = c.audio.nom;
      priv.audio = new Audio(c.audio.url); priv.audio.play().catch(() => {});
    }
    v.num = priv.cartes.slice(0, priv.i + 1).filter(x => !x.manche).length;
    publier();
  }

  function buzz(pid) {
    if (ecran !== 'jeu' || v.k !== 'buzz' || !v.ouvert || v.buzz || v.revele) return;
    const j = S.joueurs[pid]; if (!j || v.bloq.includes(j.e)) return;
    v.buzz = { p: pid, e: j.e, n: j.n };
    if (priv.audio) priv.audio.pause();
    son('buzz'); publier();
  }

  function points(e, pid, n) {
    const x = eq(e); if (x) x.pts += n;
    if (pid && S.joueurs[pid]) S.joueurs[pid].pts = (S.joueurs[pid].pts || 0) + n;
  }

  function bon() {
    if (v.k === 'tour' && !v.revele) { points(v.eq, v.p, 100); v.revele = true; v.trouve = true; son('bon'); return publier(); }
    if (v.k === 'buzz' && v.buzz && !v.revele) { points(v.buzz.e, v.buzz.p, 100); v.gagnant = v.buzz; reveler(); son('bon'); }
  }
  function mauvais() {
    if (v.k !== 'buzz' || !v.buzz) return;
    v.bloq.push(v.buzz.e); v.buzz = null; son('mauvais');
    if (v.bloq.length >= S.equipes.length) return reveler();
    if (priv.audio) priv.audio.play().catch(() => {});
    publier();
  }
  function reveler() {
    if (v.k === 'buzz') { v.revele = true; v.ouvert = false; v.rep = priv.rep; if (priv.img) priv.prog = 1; if (priv.audio) priv.audio.play().catch(() => {}); return publier(); }
    if (v.k === 'quiz' && v.bonne == null) return finQuiz();
  }

  function repQuiz(pid, i, q) {
    if (ecran !== 'jeu' || v.k !== 'quiz' || v.bonne != null || q !== v.i) return;
    if (priv.reps[pid] || !(i >= 0 && i < v.ch.length)) return;
    priv.reps[pid] = { i, t: now() };
    v.rep[pid] = true;
    const attendus = Object.entries(S.joueurs).filter(([, j]) => enLigne(j)).map(([p]) => p);
    if (attendus.length && attendus.every(p => priv.reps[p])) return finQuiz();
    publier();
  }
  function finQuiz() {
    const res = {}, dur = priv.duree * 1000, compte = v.ch.map(() => 0);
    for (const [pid, r] of Object.entries(priv.reps)) {
      compte[r.i]++;
      res[pid] = r.i === priv.bonne ? 50 + Math.round(50 * Math.max(0, 1 - (r.t - priv.debut) / dur)) : 0;
      if (S.joueurs[pid]) S.joueurs[pid].pts = (S.joueurs[pid].pts || 0) + res[pid];
    }
    // chaque équipe reçoit la moyenne de ses membres présents : juste, peu importe la taille
    S.equipes.forEach(e => {
      const m = Object.entries(S.joueurs).filter(([p, j]) => j.e === e.id && (enLigne(j) || priv.reps[p])).map(([p]) => res[p] || 0);
      if (m.length) e.pts += Math.round(m.reduce((a, b) => a + b, 0) / m.length);
    });
    v.bonne = priv.bonne; v.res = res; v.compte = compte;
    son('bon'); publier();
  }

  function terminer() {
    arreterMedia();
    if (!jeu) { ecran = 'accueil'; return publier(); }
    ecran = 'fin';
    v = { k: 'fin', gains: S.equipes.map(e => ({ id: e.id, g: e.pts - (depart[e.id] || 0) })) };
    son('fin'); publier();
  }

  function arreterMedia() {
    if (priv.audio) { priv.audio.pause(); priv.audio = null; }
    priv.img = null; priv.temps = false;
  }

  // ---------- options d'intro ----------
  const opts = { parManche: 3, exclues: [], nbQuiz: 12 };

  // ---------- chrono / animation ----------
  const toile = document.createElement('canvas');
  toile.id = 'toile';
  let derTick = now();
  function boucle() {
    const t = now(), dt = (t - derTick) / 1000; derTick = t;
    // chrono des tours et du quiz
    if (ecran === 'jeu' && v.k === 'tour' && !v.revele) {
      const reste = Math.max(0, Math.ceil((priv.fin - t) / 1000));
      const el = $('#chrono'); if (el) el.textContent = reste;
      if (reste === 0) { v.revele = true; v.trouve = false; son('mauvais'); publier(); }
    }
    if (ecran === 'jeu' && v.k === 'quiz' && v.bonne == null) {
      const reste = Math.max(0, Math.ceil((priv.fin - t) / 1000));
      const el = $('#chrono'); if (el) el.textContent = reste;
      if (reste === 0) finQuiz();
    }
    // image qui se dévoile
    if (ecran === 'jeu' && v.k === 'buzz' && priv.img) {
      if (!v.buzz && !v.revele) priv.prog = Math.min(1, priv.prog + dt / opts.dureeImage);
      dessiner();
      const el = $('#chrono'); if (el) el.textContent = v.revele ? '' : Math.ceil((1 - priv.prog) * opts.dureeImage);
    }
    requestAnimationFrame(boucle);
  }
  opts.dureeImage = 30;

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
        <p class="intro">Le jeu s'affiche ici. Chaque joueur scanne le code et son cell devient sa manette.</p>
        <div class="grille">${JEUX.map((g, i) => `<button class="carte" style="--c:${g.couleur}" data-act="jeu:${g.id}"><span class="no">${i + 1}</span><b>${esc(g.titre)}</b><small>${esc(g.sous)}</small></button>`).join('')}</div>
      </section>
      ${salon(false)}
    </div>`;
  }

  function vueIntro() {
    let reglages = '';
    if (jeu.type === 'buzz') {
      reglages = `<h3>Manches</h3><div class="manches">${PLEIN.manches.map(m => `<label class="chk"><input type="checkbox" data-manche="${m.id}" ${opts.exclues.includes(m.id) ? '' : 'checked'}><span><b>${esc(m.titre)}</b><small>${esc(m.regle)}</small></span></label>`).join('')}</div>
        <label class="ligne">Défis par manche <input type="number" min="1" max="12" value="${opts.parManche}" data-opt="parManche"></label>`;
    } else if (jeu.type === 'quiz') {
      reglages = `<label class="ligne">Nombre de questions <input type="number" min="1" max="${QUIZ[jeu.deck].length}" value="${Math.min(opts.nbQuiz, QUIZ[jeu.deck].length)}" data-opt="nbQuiz"></label>
        <p class="note">Tout le monde répond sur son cell. Plus tu réponds vite, plus tu fais de points. Chaque équipe reçoit la moyenne de ses joueurs.</p>`;
    } else if (jeu.type === 'image') {
      reglages = `<p class="note">Choisis des photos sur cet appareil (famille, amis, vedettes que tu as en photo). Le nom du fichier sert de réponse : « Tante Lise.jpg » donne « Tante Lise ». Les photos restent sur cet appareil.</p>
        <label class="fichier">Choisir des photos<input type="file" accept="image/*" multiple data-media="images"></label>
        <p class="compte">${medias.images.length} photo${medias.images.length > 1 ? 's' : ''} prête${medias.images.length > 1 ? 's' : ''}</p>
        <label class="ligne">Secondes par photo <input type="number" min="10" max="90" value="${opts.dureeImage}" data-opt="dureeImage"></label>`;
    } else if (jeu.type === 'audio') {
      reglages = `<p class="note">Choisis tes extraits sur cet appareil (MP3). Le nom du fichier sert de réponse. Sans fichier, le jeu passe en mode libre : tu fais jouer la musique de ton choix et ils buzzent.</p>
        <label class="fichier">Choisir des extraits<input type="file" accept="audio/*" multiple data-media="audios"></label>
        <p class="compte">${medias.audios.length} extrait${medias.audios.length > 1 ? 's' : ''} prêt${medias.audios.length > 1 ? 's' : ''}</p>`;
    }
    const bloque = jeu.type === 'image' && !medias.images.length;
    return `<div class="intro-jeu" style="--c:${jeu.couleur}">
      <div class="col"><p class="sur">Prochain jeu</p><h1>${esc(jeu.titre)}</h1><p class="lead">${esc(jeu.sous)}</p>${reglages}
      ${bloque ? '<p class="alerte">Ajoute au moins une photo pour commencer.</p>' : ''}</div>
      ${salon(true)}
    </div>`;
  }

  function bandeauScores() {
    return `<div class="scores">${S.equipes.map(e => `<span style="--c:${e.c}"><b>${esc(e.n)}</b>${e.pts}</span>`).join('')}</div>`;
  }

  function vueJeu() {
    const tete = `<header class="jtete"><span class="mjeu">${esc(jeu.titre)}</span>${v.manche ? `<span class="mmanche">${esc(v.manche)}</span>` : ''}<span class="mcode">Code ${esc(S.code)}</span></header>`;
    if (v.k === 'manche') return tete + `<div class="manche-carte" style="--c:${jeu.couleur}"><p class="sur">Nouvelle manche</p><h1>${esc(v.titre)}</h1><p class="lead">${esc(v.regle)}</p></div>` + bandeauScores();
    if (v.k === 'tour') {
      const e = eq(v.eq), j = v.p && S.joueurs[v.p];
      return tete + `<div class="tour" style="--c:${e.c}">
        <p class="sur">Au tour de</p><h1>${esc(e.n)}</h1>
        <p class="lead">${j ? `<b>${esc(j.n)}</b> regarde son cell. Son équipe devine !` : 'Personne de cette équipe n\'est connecté. Montre le secret à un joueur.'}</p>
        ${v.revele ? `<div class="reponse ${v.trouve ? 'oui' : 'non'}"><small>${v.trouve ? 'Trouvé ! +100' : 'Pas trouvé'}</small>${esc(v.secret)}</div>` : (v.surTele ? `<div class="reponse">${esc(v.secret)}</div>` : `<div id="chrono" class="chrono">${Math.ceil((priv.fin - now()) / 1000)}</div>`)}
      </div>` + bandeauScores();
    }
    if (v.k === 'buzz') {
      const b = v.buzz && eq(v.buzz.e);
      const bloques = v.bloq.map(id => eq(id)).filter(Boolean);
      return tete + `<div class="buzz-zone">
        ${v.image ? `<div class="cadre" id="cadre"></div><div id="chrono" class="chrono petit"></div>` : `<div class="defi"><small>Défi ${v.num}</small>${v.aide ? `<p class="aide">${esc(v.aide)}</p>` : ''}<h1>${esc(v.txt)}</h1>${v.libre ? '<p class="aide">Fais jouer ton extrait, puis attends le premier buzz.</p>' : ''}</div>`}
        <div class="etat-buzz">
          ${v.revele ? `<div class="reponse ${v.gagnant ? 'oui' : ''}"><small>${v.gagnant ? esc(v.gagnant.n) + ' · +100 pour ' + esc(eq(v.gagnant.e).n) : 'Réponse'}</small>${esc(v.rep || (v.libre ? 'À l\'animateur de juger' : '—'))}</div>`
          : b ? `<div class="buzzeur" style="--c:${b.c}"><small>Premier buzz</small><b>${esc(v.buzz.n)}</b><span>${esc(b.n)}</span></div>`
          : `<div class="attente">À vos buzzers !</div>`}
          ${bloques.length && !v.revele ? `<p class="bloq">Déjà répondu : ${bloques.map(e => esc(e.n)).join(', ')}</p>` : ''}
        </div>
      </div>` + bandeauScores();
    }
    if (v.k === 'quiz') {
      const nRep = Object.keys(v.rep).length, nOn = Object.values(S.joueurs).filter(enLigne).length;
      return tete + `<div class="quiz ${v.kids ? 'kids' : ''}">
        <div class="qtete"><small>Question ${v.i} de ${v.n}</small>${v.bonne == null ? `<div id="chrono" class="chrono petit">${Math.ceil((priv.fin - now()) / 1000)}</div>` : ''}</div>
        <h1>${esc(v.q)}</h1>
        <div class="choix">${v.ch.map((c, i) => `<div class="ch c${i} ${v.bonne == null ? '' : i === v.bonne ? 'bonne' : 'faux'}"><span class="lettre">${'ABCD'[i]}</span><b>${esc(c)}</b>${v.compte ? `<em>${v.compte[i]}</em>` : ''}</div>`).join('')}</div>
        <p class="aide">${v.bonne == null ? `${nRep} réponse${nRep > 1 ? 's' : ''} sur ${nOn}` : 'Points : rapide et juste = jusqu\'à 100'}</p>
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
