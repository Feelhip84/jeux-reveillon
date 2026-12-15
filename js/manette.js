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

  let client = null, P = null, etatNet = 'connexion', changer = false, repondu = {}, rejoinEnvoye = false, essaiRelais = 0, minuterie = null;

  function envoyer(d) {
    if (!client || !code) return;
    d.p = pid;
    client.publish(NET.sujet(code, 'in'), JSON.stringify(d), { qos: 0 });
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
      message: (t, d) => { if (d && d.code === code) { P = d; clearTimeout(minuterie); auto(); render(); } }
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
    } else if (v.k === 'tour') {
      const e = P.equipes.find(x => x.id === v.eq);
      if (v.revele) h = `<div class="boite"><p class="sur">${v.trouve ? 'Trouvé !' : 'Pas trouvé'}</p><h1>${esc(v.secret)}</h1></div>`;
      else if (v.p === pid) h = `<div class="secret"><p class="sur">À toi ! Ne montre pas ton écran</p><p class="quoi">${esc(v.manche === 'Mime ta toune' ? 'Mime ce titre :' : 'Imite cette personne :')}</p><h1>${esc(v.secret)}</h1><p>Ton équipe a 60 secondes. Pas de mots !</p></div>`;
      else if (e && e.id === moi.e) h = `<div class="boite"><p class="sur">C'est ton équipe !</p><h1>Devine !</h1><p>${esc((P.joueurs[v.p] || {}).n || 'Quelqu\'un')} fait deviner. Criez vos réponses.</p></div>`;
      else h = `<div class="boite"><p class="sur">${esc(v.manche)}</p><h1>${esc(e ? e.n : '')} joue</h1><p>Attends ton tour.</p></div>`;
    } else if (v.k === 'buzz') {
      const bloque = (v.bloq || []).includes(moi.e);
      let etat = '', actif = false;
      if (v.revele) etat = v.gagnant ? (v.gagnant.p === pid ? 'Bravo ! +100' : esc(v.gagnant.n) + ' a trouvé') : (v.rep ? 'Réponse : ' + esc(v.rep) : 'Réponse révélée');
      else if (v.buzz) etat = v.buzz.p === pid ? 'À toi ! Réponds à voix haute' : esc(v.buzz.n) + ' a buzzé';
      else if (bloque) etat = 'Ton équipe a déjà répondu';
      else { etat = 'Buzze dès que tu sais !'; actif = true; }
      h = `<div class="buzzer-page"><p class="sur">${esc(v.manche || '')}</p>
        <button id="buzz" class="buzzer ${v.buzz && v.buzz.p === pid ? 'moi' : ''}" ${actif ? '' : 'disabled'} aria-label="Buzzer">BUZZ</button>
        <p class="etat">${etat}</p></div>`;
    } else if (v.k === 'quiz') {
      const deja = repondu[v.i];
      if (v.bonne != null) {
        const pts = v.res && v.res[pid];
        h = `<div class="boite"><p class="sur">Question ${v.i}</p><h1>${pts ? 'Bonne réponse !' : deja != null ? 'Raté' : 'Pas de réponse'}</h1>
          ${pts ? `<p class="gros-pts">+${pts}</p>` : `<p>C'était : <b>${esc(v.ch[v.bonne])}</b></p>`}</div>`;
      } else if (deja != null) {
        h = `<div class="boite"><p class="sur">Question ${v.i}</p><h1>Réponse envoyée</h1><p>Tu as choisi <b>${esc(v.ch[deja])}</b>. Regarde la télé.</p></div>`;
      } else {
        h = `<div class="quiz-cell ${v.kids ? 'kids' : ''}"><p class="q">${esc(v.q)}</p>
          <div class="choix">${v.ch.map((c, i) => `<button class="ch c${i}" data-rep="${i}"><span class="lettre">${'ABCD'[i]}</span>${esc(c)}</button>`).join('')}</div></div>`;
      }
    }
    $('#ecran').innerHTML = h;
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
    if (e.target.id === 'fcode') { code = ($('#code').value || '').toUpperCase().replace(/[^A-Z]/g, ''); if (code) { P = null; essaiRelais = 0; connecter(); } return; }
    if (e.target.id === 'fjoin') {
      const n = $('#nom').value.trim(), r = document.querySelector('input[name=eq]:checked');
      const err = $('#err');
      if (!n) { err.hidden = false; err.textContent = 'Écris ton nom.'; return; }
      if (!r) { err.hidden = false; err.textContent = 'Choisis une équipe.'; return; }
      store.set('jr-nom', n); store.set('jr-eq-' + code, r.value);
      envoyer({ t: 'join', n, e: r.value });
      changer = false;
      $('#ecran').innerHTML = '<p class="charge">On t\'ajoute à la partie…</p>';
    }
  });
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('#buzz');
    if (b && !b.disabled) { envoyer({ t: 'buzz' }); b.classList.add('appuye'); b.disabled = true; if (navigator.vibrate) navigator.vibrate(80); }
  });
  document.addEventListener('click', e => {
    const r = e.target.closest('[data-rep]');
    if (r && P && P.v && P.v.k === 'quiz') { const i = +r.dataset.rep; repondu[P.v.i] = i; envoyer({ t: 'rep', i, q: P.v.i }); if (navigator.vibrate) navigator.vibrate(40); render(); return; }
    const c = e.target.closest('[data-cmd]');
    if (c) { envoyer({ t: 'cmd', id: c.dataset.cmd, k: cle }); return; }
    if (e.target.closest('#changer')) { changer = true; render(); }
  });

  connecter();
})();
