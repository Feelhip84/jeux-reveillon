// Liaison en direct entre la télé et les cells, sans compte : relais MQTT publics et gratuits.
window.NET = (function () {
  const RELAIS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];
  const BASE = 'jeux-reveillon-v1/';
  const qs = new URLSearchParams(location.search);

  function relaisUrl(i) {
    const perso = qs.get('relais');
    if (perso) return perso;
    return RELAIS[i] || RELAIS[0];
  }

  function rid() { return Math.random().toString(36).slice(2, 10); }

  // Essaie les relais dans l'ordre (ou seulement celui demandé) jusqu'à ce qu'un réponde.
  function connecter(opts) {
    const liste = opts.index != null ? [opts.index] : RELAIS.map((_, i) => i);
    let essai = 0, client = null, fini = false;
    function suivant() {
      if (fini) return;
      const i = liste[essai % liste.length];
      essai++;
      const url = relaisUrl(i);
      const c = mqtt.connect(url, {
        clientId: 'jr_' + rid(), clean: true, keepalive: 30,
        connectTimeout: 7000, reconnectPeriod: 2500, protocolVersion: 4,
        timerVariant: typeof Worker === 'undefined' ? 'native' : 'auto'
      });
      let ok = false;
      const delai = setTimeout(() => { if (!ok && opts.index == null) { c.end(true); suivant(); } }, 8000);
      c.on('connect', () => {
        if (!ok) { ok = true; clearTimeout(delai); client = c; fini = true; opts.pret && opts.pret(c, i); }
        opts.etat && opts.etat('en ligne');
        opts.connecte && opts.connecte(c);
      });
      c.on('reconnect', () => opts.etat && opts.etat('reconnexion'));
      c.on('offline', () => opts.etat && opts.etat('hors ligne'));
      c.on('message', (t, m) => { let d; try { d = JSON.parse(m.toString()); } catch (e) { return; } opts.message && opts.message(t, d); });
    }
    suivant();
  }

  return {
    connecter,
    sujet: (code, x) => BASE + code + '/' + x,
    relaisPerso: () => qs.get('relais')
  };
})();

window.esc = function (s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
};
