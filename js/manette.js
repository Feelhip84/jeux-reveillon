(function () {
  const $ = s => document.querySelector(s);
  const qs = new URLSearchParams(location.search);
  let code = (qs.get('r') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
  const cle = qs.get('k');
  const idxRelais = qs.get('b') != null ? +qs.get('b') : null;
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  let pid = store.get('jr-pid');
  if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 11); store.set('jr-pid', pid); }

  let client = null, P = null, etatNet = 'connexion', changer = false, rejoinEnvoye = false, essaiRelais = 0, minuterie = null;

  function envoyer(d) {
    if (!client || !code) return;
    d.p = pid;
    if (cle) d.k = cle;
    client.publish(NET.sujet(code, 'in'), JSON.stringify(d), { qos: 0 });
  }

  // ---------- micro : reconnaissance vocale du cell ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const M = { reco: null, carte: null, essai: null, alts: [], fin: false, envoye: false, rien: false, erreur: null, ecrit: false };
  function micDemarrer(carte) {
    micArreter();
    Object.assign(M, { carte, essai: null, alts: [], fin: false, envoye: false, rien: false, erreur: null });
    if (!SR) { M.erreur = 'pas de micro'; M.ecrit = true; return; }
    try {
      const r = new SR();
      r.lang = 'fr-CA'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 4;
      r.onresult = e => {
        const res = e.results[e.results.length - 1];
        let txt = ''; for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript;
        M.alts = [txt.trim()];
        if (res.isFinal) { M.fin = true; for (let i = 1; i < res.length; i++) M.alts.push(res[i].transcript.trim()); }
        micEnvoyer(); renderParle();
      };
      r.onerror = e => { M.erreur = e.error || 'erreur'; if (e.error === 'not-allowed' || e.error === 'service-not-allowed') M.ecrit = true; };
      r.onend = () => { M.reco = null; if (!M.fin) { if (M.alts[0]) { M.fin = true; micEnvoyer(); } else M.rien = true; } renderParle(); };
      r.start(); M.reco = r;
    } catch (e) { M.erreur = 'erreur'; M.ecrit = true; }
  }
  function micArreter() { if (M.reco) { try { M.reco.abort(); } catch (e) {} M.reco = null; } }
  function micEnvoyer() {
    const v = P && P.v;
    if (!v || !v.buzz || v.buzz.p !== pid || v.id !== M.carte || M.envoye) return;
    if (!M.alts.length) return;
    envoyer({ t: 'dit', q: v.id, essai: v.buzz.essai, txt: M.alts[0], alts: M.alts, fin: M.fin });
    if (M.fin) M.envoye = true;
  }
  // suit l'état de la télé : on garde le micro seulement si c'est bien nous qui avons le buzz
  function micSuivre() {
    const v = P && P.v;
    const aMoi = v && v.buzz && v.buzz.p === pid && v.id === M.carte;
    if (aMoi) { if (M.essai !== v.buzz.essai) { M.essai = v.buzz.essai; } micEnvoyer(); }
    else if (M.reco && !(v && !v.buzz && v.id === M.carte && !v.revele && attenteBuzz)) micArreter();
  }
  let attenteBuzz = false;
  function renderParle() {
    const el = $('#parle'); if (!el) return;
    el.querySelector('.micro').classList.toggle('on', !!M.reco);
    el.querySelector('.dit').textContent = M.alts[0] ? '« ' + M.alts[0] + ' »' : (M.reco ? 'Je t\'écoute…' : '');
    const plus = el.querySelector('.plus');
    if (M.envoye) plus.innerHTML = '<p class="petit">Le bot vérifie…</p>';
    else if (M.ecrit) plus.innerHTML = `<form id="fecrit" class="ecrit"><input id="txt" autocomplete="off" placeholder="Écris ta réponse" aria-label="Ta réponse"><button class="gros">Envoyer</button></form>`;
    else if (M.rien && !M.reco) plus.innerHTML = '<button class="gros" id="redire">Je n\'ai rien entendu. Réessayer</button>';
    else plus.innerHTML = '';
  }

  // ---------- connexion ----------
  function connecter() {
    if (!code) return renderCode();
    $('#ecran').innerHTML = '<p class="charge">Connexion à la partie ' + esc(code) + '…</p>';
    const index = idxRelais != null ? idxRelais : essaiRelais;
    NET.connecter({
      index,
      connecte: c => {
        client = c;
        c.subscribe(NET.sujet(code, 's'), { qos: 0 });
        envoyer({ t: 'salut' });
        // code tapé à la main : si aucune partie ne répond sur ce relais, on essaie le suivant
        if (idxRelais == null && !P) {
          clearTimeout(minuterie);
          minuterie = setTimeout(() => { if (!P && essaiRelais < 2) { essaiRelais++; c.end(true); client = null; connecter(); } else if (!P) introuvable(); }, 5000);
        }
      },
      etat: x => { etatNet = x; barreNet(); },
      message: (t, d) => { if (d && d.code === code) { P = d; clearTimeout(minuterie); auto(); micSuivre(); render(); } }
    });
  }
  setInterval(() => envoyer({ t: 'hb' }), 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) envoyer({ t: 'salut' }); });

  function auto() {
    // retour automatique dans son équipe après un rechargement
    if (P.joueurs[pid] || rejoinEnvoye) return;
    const n = store.get('jr-nom'), e = store.get('jr-eq-' + code);
    if (n && e && P.equipes.some(x => x.id === e)) { rejoinEnvoye = true; envoyer({ t: 'join', n, e }); }
  }

  function barreNet() {
    const el = $('#net'); el.textContent = etatNet === 'en ligne' ? 'En direct' : etatNet; el.className = etatNet === 'en ligne' ? 'ok' : '';
  }

  // ---------- écrans ----------
  function renderCode(msg) {
    $('#ecran').innerHTML = `<form class="boite" id="fcode"><h1>Rejoins la partie</h1><p>Entre le code affiché sur la télé.</p>
      ${msg ? `<p class="alerte">${esc(msg)}</p>` : ''}
      <input id="code" autocomplete="off" autocapitalize="characters" maxlength="6" placeholder="Code" aria-label="Code de la partie" value="${esc(code)}">
      <button class="gros">Rejoindre</button></form>`;
  }
  function introuvable() { const c = code; code = ''; P = null; renderCode('Aucune partie trouvée avec le code ' + c + '. Vérifie le code sur la télé.'); }

  function render() {
    if (document.activeElement && document.activeElement.id === 'txt' && P && P.v && P.v.buzz && P.v.buzz.p === pid) return;
    barreNet();
    renderAnim();
    if (!P) return;
    const moi = P.joueurs[pid];
    const monEq = moi && P.equipes.find(e => e.id === moi.e);
    $('#moi').innerHTML = moi && monEq ? `<span class="pastille" style="--c:${monEq.c}">${esc(moi.n)} · ${esc(monEq.n)}</span>` : '';
    if (!moi || changer) return renderJoin(moi);
    document.body.style.setProperty('--moi', monEq ? monEq.c : '#ff2e88');
    const v = P.v || {};
    let h = '';
    if (P.ecran === 'accueil' || P.ecran === 'intro') {
      h = `<div class="boite"><p class="sur">${P.ecran === 'intro' ? 'Prochain jeu' : 'Tu es dans la partie'}</p>
        <h1>${P.ecran === 'intro' && P.jeu ? esc(P.jeu.titre) : 'Regarde la télé !'}</h1>
        <p>Tu joues avec <b style="color:${monEq.c}">${esc(monEq.n)}</b>. La partie commence bientôt.</p>
        ${equipiers(moi.e)}
        <button class="lien" id="changer">Changer de nom ou d'équipe</button></div>`;
    } else if (P.ecran === 'fin') {
      const rang = P.equipes.slice().sort((a, b) => b.pts - a.pts);
      h = `<div class="boite"><p class="sur">${P.jeu ? esc(P.jeu.titre) : ''} · terminé</p><h1>${esc(rang[0].n)} mène !</h1>
        <ol class="rang">${rang.map(e => `<li style="--c:${e.c}"><b>${esc(e.n)}</b><span>${e.pts}</span></li>`).join('')}</ol>
        <p>Tes points ce soir : <b>${moi.pts || 0}</b></p></div>`;
    } else if (v.k === 'manche') {
      h = `<div class="boite"><p class="sur">Nouvelle manche</p><h1>${esc(v.titre)}</h1><p>${esc(v.regle)}</p></div>`;
    } else if (v.k === 'tour' || v.k === 'buzz') {
      const tour = v.k === 'tour', e = tour && P.equipes.find(x => x.id === v.eq);
      const aMoi = v.buzz && v.buzz.p === pid;
      if (tour && v.p === pid && !v.revele) {
        h = `<div class="secret"><p class="sur">À toi ! Ne montre pas ton écran</p><p class="quoi">${esc(v.manche === 'Mime ta toune' ? 'Mime ce titre :' : 'Imite cette personne :')}</p><h1>${esc(v.secret)}</h1><p>Ton équipe buzze et répond au micro. Pas de mots !</p></div>`;
      } else if (aMoi) {
        h = `<div class="parle" id="parle"><div class="micro ${M.reco ? 'on' : ''}" aria-hidden="true">🎤</div><h1>Parle !</h1><p class="dit"></p><div class="plus"></div></div>`;
      } else {
        const bloque = tour ? e && e.id !== moi.e : (v.bloq || []).includes(moi.e);
        let etat = '', actif = false;
        if (v.revele) etat = v.gagnant ? (v.gagnant.p === pid ? 'Bravo ! +100' : esc(v.gagnant.n) + ' a trouvé') : (tour ? 'C\'était : ' + esc(v.secret) : (v.rep ? 'Réponse : ' + esc(v.rep) : 'Réponse révélée'));
        else if (v.charge || v.erreur) etat = 'Un instant…';
        else if (v.buzz) etat = esc(v.buzz.n) + ' répond au micro';
        else if (tour && bloque) etat = esc(e ? e.n : '') + ' joue. Attends ton tour.';
        else if (bloque) etat = 'Ton équipe est bloquée pour cette question';
        else { etat = v.dernier && v.dernier.ok === false && v.dernier.p === pid ? 'Pas tout à fait… buzze encore !' : 'Buzze dès que tu sais !'; actif = true; }
        h = `<div class="buzzer-page"><p class="sur">${esc(v.manche || '')}</p>
          <button id="buzz" class="buzzer" ${actif ? '' : 'disabled'} aria-label="Buzzer">BUZZ</button>
          <p class="etat">${etat}</p><p class="petit">🎤 Le micro s'ouvre quand tu buzzes.</p></div>`;
      }
    }
    $('#ecran').innerHTML = h;
    renderParle();
  }

  function equipiers(id) {
    const js = Object.entries(P.joueurs).filter(([, j]) => j.e === id).map(([, j]) => j.n);
    return js.length > 1 ? `<p class="petit">Avec toi : ${js.filter(n => n !== P.joueurs[pid].n).map(esc).join(', ')}</p>` : '';
  }

  function renderJoin(moi) {
    const n = (moi && moi.n) || store.get('jr-nom') || '';
    const choisie = (moi && moi.e) || store.get('jr-eq-' + code) || '';
    $('#ecran').innerHTML = `<form class="boite" id="fjoin"><p class="sur">Partie ${esc(code)}</p><h1>Choisis ton équipe</h1>
      <label class="champ">Ton nom<input id="nom" maxlength="18" autocomplete="nickname" placeholder="Ton nom pour la partie" value="${esc(n)}"></label>
      <div class="eqs">${P.equipes.map(e => {
        const nb = Object.values(P.joueurs).filter(j => j.e === e.id).length;
        return `<label class="eqchoix" style="--c:${e.c}"><input type="radio" name="eq" value="${e.id}" ${e.id === choisie ? 'checked' : ''}><b>${esc(e.n)}</b><small>${nb} joueur${nb > 1 ? 's' : ''}</small></label>`;
      }).join('')}</div>
      <p class="alerte" id="err" hidden></p>
      <button class="gros">${moi ? 'Enregistrer' : 'Rejoindre'}</button></form>`;
  }

  function renderAnim() {
    const nav = $('#anim');
    if (!cle || !P) { nav.hidden = true; return; }
    nav.hidden = false;
    nav.innerHTML = `<p>Animateur</p><div>${(P.ctl || []).map(([id, l]) => `<button data-cmd="${esc(id)}" class="${id === 'bon' ? 'vert' : id === 'mauvais' || id === 'rate' ? 'rouge' : id === 'stop' || id === 'menu' ? 'discret' : ''}">${esc(l)}</button>`).join('')}</div>`;
  }

  // ---------- actions ----------
  document.addEventListener('submit', e => {
    e.preventDefault();
    if (e.target.id === 'fecrit') { const t = ($('#txt').value || '').trim(); if (t) { M.alts = [t]; M.fin = true; M.ecrit = false; micEnvoyer(); renderParle(); } return; }
    if (e.target.id === 'fcode') { code = ($('#code').value || '').toUpperCase().replace(/[^A-Z]/g, ''); if (code) { P = null; essaiRelais = 0; connecter(); } return; }
    if (e.target.id === 'fjoin') {
      const n = $('#nom').value.trim(), r = document.querySelector('input[name=eq]:checked');
      const err = $('#err');
      if (!n) { err.hidden = false; err.textContent = 'Écris ton nom.'; return; }
      if (!r) { err.hidden = false; err.textContent = 'Choisis une équipe.'; return; }
      store.set('jr-nom', n); store.set('jr-eq-' + code, r.value);
      preparerMicro();
      envoyer({ t: 'join', n, e: r.value });
      changer = false;
      $('#ecran').innerHTML = '<p class="charge">On t\'ajoute à la partie…</p>';
    }
  });
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('#buzz');
    if (b && !b.disabled) {
      envoyer({ t: 'buzz' }); b.classList.add('appuye'); b.disabled = true; if (navigator.vibrate) navigator.vibrate(80);
      attenteBuzz = true; setTimeout(() => { attenteBuzz = false; micSuivre(); }, 2500);
      micDemarrer(P && P.v && P.v.id);
    }
  });
  document.addEventListener('click', e => {
    if (e.target.closest('#redire')) { micDemarrer(M.carte); renderParle(); return; }
    const c = e.target.closest('[data-cmd]');
    if (c) { envoyer({ t: 'cmd', id: c.dataset.cmd, k: cle }); return; }
    if (e.target.closest('#changer')) { changer = true; render(); }
  });

  // demande la permission du micro tout de suite (au moment de rejoindre) et garde l'écran allumé
  function preparerMicro() {
    try { if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) navigator.mediaDevices.getUserMedia({ audio: true }).then(s => s.getTracks().forEach(t => t.stop())).catch(() => {}); } catch (e) {}
    reveil();
  }
  let verrou = null;
  function reveil() { try { if (navigator.wakeLock && !verrou) navigator.wakeLock.request('screen').then(l => { verrou = l; l.addEventListener('release', () => { verrou = null; }); }).catch(() => {}); } catch (e) {} }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && P && P.joueurs[pid]) reveil(); });

  connecter();
})();
