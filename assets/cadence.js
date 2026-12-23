/* V2 · Cadence des animations d'origine (audit phase 1b, étape 6).
   Chargé en tête de chaque séance, AVANT le code de l'auteur, sans rien changer à ce code :
   - requestAnimationFrame limité à 30 images/s (25 quand la voix parle, pour lui laisser le processeur),
     et moins encore sur un téléphone lent : le dessin ne doit pas prendre plus de 35 % du temps ;
   - aucune image calculée quand la page est cachée ou quand aucun schéma n'est à l'écran ;
   - réglage « Moins de mouvement » de l'appli transmis aux séances (comme le réglage du téléphone) ;
     avec ce réglage, l'image est FIGÉE au repos : elle ne bouge que pendant ~6 s après une action de
     l'élève, ou pendant une lecture automatique qu'il a lancée (contrôle qualité I-5).
   2.2 : relevé des erreurs de la séance (écran de diagnostic), annulation sûre, pas de pause pendant
   un film lancé, fenêtre d'activité de 6 s avec « Moins de mouvement ». */
(function () {
  'use strict';
  // Relevé des erreurs : gardées dans la page et transmises à l'appli (écran de diagnostic caché).
  var erreurs = window.__appErreurs = [];
  function noter(m) {
    m = String(m || '').slice(0, 300);
    if (erreurs.length >= 20 || erreurs.indexOf(m) >= 0) return;
    erreurs.push(m);
    try { var P = window.parent && window.parent !== window && window.parent.EdegardPont; if (P && P.erreur) P.erreur(m); } catch (e) { /* rien */ }
  }
  window.__appNoter = noter;
  window.addEventListener('error', function (e) {
    if (e && e.message) noter(e.message + (e.lineno ? ' (ligne ' + e.lineno + ')' : ''));
    else if (e && e.target && e.target !== window) noter('ressource absente : ' + (e.target.src || e.target.href || e.target.tagName));
  }, true);
  window.addEventListener('unhandledrejection', function (e) { noter('promesse : ' + (e && e.reason && (e.reason.message || e.reason))); });
  var KEY = 'svteehb.tled.v2';
  var moins = false;
  try { var d = JSON.parse(localStorage.getItem(KEY) || 'null'); moins = !!(d && d.reglages && d.reglages.moinsMouvement); } catch (e) { /* rien */ }
  if (moins) {
    document.documentElement.setAttribute('data-moins-mouvement', '');
    var mm = window.matchMedia;
    if (mm) {
      window.matchMedia = function (q) {
        if (/prefers-reduced-motion\s*:\s*reduce/i.test(String(q))) {
          return { matches: true, media: String(q), onchange: null, addListener: function () {}, removeListener: function () {},
            addEventListener: function () {}, removeEventListener: function () {}, dispatchEvent: function () { return false; } };
        }
        return mm.call(window, q);
      };
    }
  }

  var natif = window.requestAnimationFrame && window.requestAnimationFrame.bind(window);
  if (!natif) return;
  var file = [], parId = {}, n = 0, prevu = false, dernier = 0;
  var cout = 0; // durée moyenne (ms) d'une image dessinée par la séance

  // Schémas visibles à l'écran (IntersectionObserver) : sans schéma visible, on ne dessine pas.
  var visibles = 0, observes = 0, vus = typeof WeakSet === 'function' ? new WeakSet() : null, io = null;
  if (window.IntersectionObserver && vus) {
    io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var avant = e.target.__appVisible === true;
        e.target.__appVisible = e.isIntersecting;
        if (e.isIntersecting && !avant) visibles++;
        if (!e.isIntersecting && avant) visibles--;
      });
    });
    var chercher = function () {
      var l = document.querySelectorAll('.stagebox, .svgbox');
      for (var i = 0; i < l.length; i++) if (!vus.has(l[i])) { vus.add(l[i]); observes++; io.observe(l[i]); }
    };
    document.addEventListener('DOMContentLoaded', chercher);
    setInterval(chercher, 1500);
  }
  function enPause() {
    if (document.hidden) return true;
    // Un film lancé par l'élève continue même si le schéma sort de l'écran (sinon il s'arrête en route).
    if (enLecture()) return false;
    // Un plein écran ouvert : le schéma déplacé est toujours visible.
    if (document.documentElement.classList.contains('app-plein')) return false;
    if (observes === 0 || visibles > 0) return false;
    // Pause seulement si l'onglet affiché a bien un schéma (sinon d'autres animations peuvent en dépendre).
    var p = document.querySelectorAll('[role=tabpanel], .panel');
    for (var i = 0; i < p.length; i++) {
      if (p[i].hidden || !p[i].offsetParent) continue;
      if (p[i].querySelector('.stagebox, .svgbox')) return true;
    }
    return false;
  }

  // Coût réel d'une image (script + styles + mise en page + dessin) : un message posté pendant l'image
  // n'est traité qu'après son rendu ; on mesure le temps écoulé jusque-là.
  var debutImage = 0, canal = typeof MessageChannel === 'function' ? new MessageChannel() : null;
  if (canal) canal.port1.onmessage = function () {
    if (!debutImage) return;
    cout = cout * 0.7 + (performance.now() - debutImage) * 0.3; debutImage = 0;
  };
  // « Moins de mouvement » : fenêtre d'activité après une action de l'élève.
  var actifJusqua = 0, gele = false;
  function enLecture() {
    var l = document.querySelectorAll('#bPlay, #bCycle, button[id$="Play"]');
    for (var i = 0; i < l.length; i++) {
      if (!l[i].offsetParent) continue;
      if (/^\s*(■|❚❚|⏸)|pause|arr[êe]ter/i.test(l[i].textContent || '') || l[i].getAttribute('aria-pressed') === 'true') return true;
    }
    return false;
  }
  function reveil() {
    actifJusqua = performance.now() + 6000; // un geste de l'animation dure rarement plus
    if (gele) { gele = false; if (file.length && !prevu) { prevu = true; natif(tick); } }
  }
  if (moins) {
    actifJusqua = performance.now() + 2500; // premier dessin de la séance
    ['pointerdown', 'click', 'input', 'change', 'keydown'].forEach(function (t) { document.addEventListener(t, reveil, true); });
    window.addEventListener('load', reveil);
  }
  window.__appReveil = reveil;
  function tick(ts) {
    prevu = false;
    if (moins && performance.now() > actifJusqua && !enLecture()) { gele = true; return; }
    var pas = Math.max(window.__voixParle ? 40 : 31, Math.min(100, cout / 0.35));
    if (enPause() || ts - dernier < pas) { prevu = true; natif(tick); return; }
    // Cadence moyenne exacte : à 25 i/s, une image toutes les 2 ou 3 images d'un écran à 60 Hz.
    dernier = window.__voixParle ? Math.max(dernier + pas, ts - pas) : ts; // rattrapage seulement pendant la voix
    var l = file; file = [];
    debutImage = performance.now();
    if (canal) canal.port2.postMessage(0);
    for (var i = 0; i < l.length; i++) {
      var e = l[i];
      delete parId[e.id];
      if (e.annule) continue;
      try { e.cb(ts); } catch (err) { setTimeout(function () { throw err; }); }
    }
  }
  window.requestAnimationFrame = function (cb) {
    var e = { id: ++n, cb: cb, annule: false };
    file.push(e); parId[e.id] = e;
    if (!prevu) { prevu = true; natif(tick); }
    return e.id;
  };
  window.cancelAnimationFrame = function (id) {
    // Tous les identifiants viennent de nous (ce fichier est chargé avant la séance) : ne jamais
    // transmettre un identifiant inconnu à l'annulation native, il pourrait viser notre propre image
    // prévue et figer toute l'animation.
    var e = parId[id];
    if (e) { e.annule = true; delete parId[id]; }
  };
})();
