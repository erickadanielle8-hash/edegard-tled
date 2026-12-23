/* V2 · Pont entre une séance d'origine et la coque (lecteur de compatibilité, docs/05 §3).
   Injecté en fin de <body> de chaque séance, APRÈS le code pédagogique. Il n'en modifie rien :
   il observe, ajoute des éléments marqués data-app et range l'affichage (feuille legacy-fix.css).
   1. habillage : feuille legacy-fix.css, titre et mentions de bas de page masqués (la coque les affiche) ;
   2. onglets : la coque choisit les onglets visibles selon le temps de la séance (film, manipule, bac) ;
   3. événements vers la coque : onglet ouvert, étape du film ;
   4. ouverture d'un onglet et d'une étape précis (« Revoir le film ») ;
   5. touche Retour : fermer d'abord le plein écran de la séance (plein-ecran.js) ;
   6. lecture audio des encadrés « À retenir » (F8 de la V1) ;
   7. image collée (gabarit A) seulement si elle tient : sinon elle défile avec le texte.
   Revu après l'audit de la phase 1b : puces d'étapes distinguées des puces de choix, arrêt de la
   lecture automatique quand on quitte le film, gabarit B0 (séance 8) reconnu. */
(function () {
  'use strict';
  var dataEl = document.getElementById('app-data');
  if (!dataEl) return;
  var DATA = JSON.parse(dataEl.textContent);
  var NUM = DATA.numero;
  var P = null;
  try { P = window.parent !== window ? window.parent.EdegardPont : null; } catch (e) { P = null; }

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  /* ---------- 1. Habillage ---------- */
  var html = document.documentElement;
  html.classList.add('app-v2');
  var GAB = DATA.gabarit === 'A' ? 'A' : DATA.gabarit === 'B0' ? 'B0' : 'B';
  html.setAttribute('data-gabarit', GAB);
  var lien = document.createElement('link');
  lien.rel = 'stylesheet';
  lien.href = new URL('../assets/legacy-fix.css', location.href).href; // absolu : aussi valable pour une séance venue d'un pack (2.2)
  lien.setAttribute('data-app', '');
  document.head.appendChild(lien);
  // Gabarit B : l'image, puis le texte de l'étape juste dessous (les commandes suivent).
  if (DATA.gabarit !== 'A') html.classList.add('app-b');
  // Gabarit B : les schémas du film (parfois deux : la cellule et la courbe d'ADN) sont regroupés dans
  // une même zone collée en haut ; on déplace les éléments existants, sans rien changer à leur contenu.
  function regrouperScene() {
    var box = document.getElementById('filmBox');
    if (!box || box.querySelector('.app-scene')) return !!box;
    var boites = $$('.svgbox', box).filter(function (b) { return b.parentNode === box; });
    if (!boites.length) return false;
    var sc = document.createElement('div');
    sc.className = 'app-scene' + (boites.length > 1 ? ' app-2' : '');
    sc.setAttribute('data-app', '');
    var p0 = boites[0].previousElementSibling;
    box.insertBefore(sc, p0 && p0.classList.contains('lvl') ? p0 : boites[0]);
    boites.forEach(function (b) {
      var l = b.previousElementSibling;
      if (l && l !== sc && l.classList.contains('lvl')) sc.appendChild(l);
      sc.appendChild(b);
    });
    // Remplace :has() (Chrome 105+) : marque la scène sans titre en tête.
    var t0 = sc.firstElementChild;
    if (!(t0 && t0.classList.contains('lvl'))) sc.className += ' app-sans-titre';
    return true;
  }
  if (DATA.gabarit !== 'A') {
    if (!regrouperScene()) {
      document.addEventListener('DOMContentLoaded', regrouperScene);
      window.addEventListener('load', regrouperScene);
    }
  }
  var st = document.createElement('style');
  st.setAttribute('data-app', '');
  st.textContent =
    'html{font-size:calc(100% * var(--app-zoom,1))}body{font-size:calc(16px * var(--app-zoom,1))}' +
    'h1,h2,h3{overflow-wrap:break-word;-webkit-hyphens:auto;hyphens:auto}' +
    'html[data-grand] .wrap{overflow-wrap:anywhere}' +
    '.app-say{display:inline-flex;align-items:center;gap:6px;min-height:44px;min-width:44px;margin:6px 0 0;padding:6px 14px;' +
    'border:1.5px solid var(--line);border-radius:999px;background:var(--surface,var(--card,#fff));color:var(--ink);font:700 .9rem/1.2 var(--body,inherit);cursor:pointer}' +
    '.app-say[aria-pressed="true"]{background:var(--accent,var(--teal,#0B6E80));color:var(--accent-ink,#fff);border-color:var(--accent,var(--teal,#0B6E80))}' +
    '.app-say[hidden]{display:none}' +
    '.app-say:focus-visible{outline:3px solid var(--accent,var(--teal,#0B6E80));outline-offset:2px}' +
    '.read strong,.read small{overflow-wrap:break-word;-webkit-hyphens:auto;hyphens:auto}' +
    '.app-flash{animation:appFlash 1.2s ease-out 1}' +
    '@keyframes appFlash{from{box-shadow:0 0 0 4px var(--accent,var(--teal,#0B6E80))}to{box-shadow:0 0 0 0 transparent}}' +
    '@media (prefers-reduced-motion:reduce){.app-flash{animation:none}}';
  document.head.appendChild(st);

  /* ---------- 2. Onglets ---------- */
  var tabs = $$('[role=tab][data-tab]');
  function idDe(t) { return t.getAttribute('data-tab'); }
  function actif() { var t = $('[role=tab][aria-selected="true"]'); return t && idDe(t); }
  function panneau(id) { return document.getElementById(id) || document.getElementById('p-' + id); }
  var visibles = null; // null = tous (sauf le quiz, toujours masqué)

  function ouvrirOnglet(id, etape, defiler) {
    var t = $('[role=tab][data-tab="' + id + '"]');
    if (!t || (visibles && visibles.indexOf(id) < 0)) t = premierVisible();
    if (!t) return;
    id = idDe(t);
    if (window.__appReveil) window.__appReveil();
    if (actif() !== id) { if (typeof window.__showTab === 'function') window.__showTab(id); else t.click(); }
    if (etape != null) {
      var puce = pucesEtapes(panneau(id) || document)[etape];
      if (puce) puce.click();
    }
    if (defiler) {
      try { t.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { /* ancien moteur */ }
      window.scrollTo(0, 0);
      var sec = panneau(id);
      if (sec) { sec.classList.add('app-flash'); setTimeout(function () { sec.classList.remove('app-flash'); }, 1300); }
    }
  }
  /** Puces d'ÉTAPES d'un panneau (les puces de choix « .chips.k » sont exclues). */
  function pucesEtapes(sec) {
    var g = sec.querySelector('#stepChips') || $$('.ctrls .chips:not(.k)', sec).filter(function (x) { return x.querySelector('.chip'); })[0]
      || $$('.chips:not(.k)', sec).filter(function (x) { return x.querySelector('.chip'); })[0];
    return g ? $$('.chip', g) : [];
  }
  // Les groupes de puces d'étapes restent sur une ligne qu'on fait glisser, comme dans l'original.
  function marquerDefilants() {
    $$('[role=tabpanel], .panel, section').forEach(function (sec) {
      var g = pucesEtapes(sec)[0];
      if (g && g.parentElement) g.parentElement.classList.add('app-defilant');
    });
  }
  function premierVisible() {
    for (var i = 0; i < tabs.length; i++) if (!tabs[i].classList.contains('app-cache') && idDe(tabs[i]) !== 'quiz') return tabs[i];
    return null;
  }
  /** La coque montre seulement les onglets du temps en cours (ids), et en ouvre un. */
  function filtrer(ids, ouvrir, etape) {
    visibles = ids && ids.length ? ids.slice() : null;
    tabs.forEach(function (t) {
      var cache = idDe(t) === 'quiz' || (visibles && visibles.indexOf(idDe(t)) < 0);
      t.classList.toggle('app-cache', !!cache);
      t.setAttribute('aria-hidden', cache ? 'true' : 'false');
      t.tabIndex = cache ? -1 : 0;
    });
    // Les onglets qui deviennent cachés n'ont plus le droit de jouer ni de parler (contrôle qualité I-3) :
    // en passant du film à « Je manipule », le film complet s'arrêtait pas.
    var coupe = false;
    tabs.forEach(function (t) {
      var sec = panneau(idDe(t));
      if (!sec) return;
      if (t.classList.contains('app-cache')) { if (arreterLectures(sec, true)) coupe = true; return; }
      // Le bonhomme des Gestes du TP démarre seul dans l'original : mis en pause parce que son onglet
      // était caché, il repart quand l'onglet redevient visible (contrôle qualité R-1).
      $$('button.app-relancer', sec).forEach(function (b) { b.classList.remove('app-relancer'); try { b.click(); } catch (e) { /* rien */ } });
    });
    if (coupe) arreterVoix();
    html.classList.toggle('app-un-onglet', tabs.filter(function (t) { return !t.classList.contains('app-cache'); }).length < 2);
    var cible = ouvrir || actif();
    ouvrirOnglet(cible && (!visibles || visibles.indexOf(cible) >= 0) ? cible : (premierVisible() && idDe(premierVisible())), etape, true);
  }

  /* ---------- 3. Événements vers la coque ---------- */
  var dernierOnglet = null;
  function signalerOnglet() {
    var id = actif();
    if (!id || id === dernierOnglet) return;
    dernierOnglet = id;
    if (P && P.onglet) P.onglet(NUM, id);
    signalerEtape();
  }
  var derniereEtape = '';
  function signalerEtape() {
    var id = actif(), sec = id && panneau(id);
    if (!sec) return;
    var puces = pucesEtapes(sec);
    if (!puces.length) return;
    var i = -1;
    puces.forEach(function (c, k) { if (c.classList.contains('on') || c.getAttribute('aria-pressed') === 'true') i = k; });
    var cle = id + ':' + i + '/' + puces.length;
    if (i < 0 || cle === derniereEtape) return;
    derniereEtape = cle;
    if (P && P.etape) P.etape(NUM, id, i, puces.length);
  }
  if (window.MutationObserver) {
    new MutationObserver(signalerOnglet).observe($('[role=tablist]') || document.body,
      { subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
    new MutationObserver(signalerEtape).observe(document.body,
      { subtree: true, attributes: true, attributeFilter: ['class', 'aria-pressed'], childList: true });
  }

  /* ---------- 5. Touche Retour ---------- */
  function retour() {
    if (window.__appPleinEcran && window.__appPleinEcran.ouvert()) { window.__appPleinEcran.fermer(); return true; }
    stopper();
    return false;
  }

  /* ---------- 6. Lecture audio des encadrés « À retenir » ---------- */
  var enCours = null;
  var audioOk = false;
  /** Quitter le film : fermer le plein écran, arrêter la lecture automatique de la séance, puis la voix. */
  function stopper() {
    if (window.__appPleinEcran && window.__appPleinEcran.ouvert()) window.__appPleinEcran.fermer();
    arreterLectures(document);
    arreterVoix();
  }
  /** Met en pause les lectures automatiques en cours dans r ; vrai si au moins une a été arrêtée. */
  function arreterLectures(r, cache) {
    var n = 0;
    $$('#bPlay, #bCycle, button[id$="Play"]', r).forEach(function (b) {
      if (/^\s*(■|❚❚|⏸)|pause|arr[êe]ter/i.test(norm(b.textContent)) || b.getAttribute('aria-pressed') === 'true') {
        // gPlay (gestes du TP) démarre en lecture : on le met en pause, l'élève le relancera.
        try { b.click(); n++; } catch (e) { /* rien */ }
        if (cache && b.id === 'gPlay') b.classList.add('app-relancer');
      }
    });
    return n > 0;
  }
  function arreterVoix() {
    if (enCours) enCours.setAttribute('aria-pressed', 'false');
    enCours = null;
    try {
      if (window.speechSynthesis && speechSynthesis.arreter) speechSynthesis.arreter();
      else if (window.speechSynthesis) speechSynthesis.cancel();
    } catch (e) { /* rien */ }
  }
  function voixFr() {
    if (!window.speechSynthesis || !speechSynthesis.getVoices) return null;
    var v = speechSynthesis.getVoices().filter(function (x) { return /^fr([-_]|$)/i.test(x.lang); });
    return v.filter(function (x) { return x.localService; })[0] || null; // voix locale = hors ligne
  }
  function lire(btn, texte) {
    if (enCours === btn) { stopper(); return; }
    stopper();
    var u = new SpeechSynthesisUtterance(texte);
    var v = voixFr(); if (v) u.voice = v;
    u.lang = 'fr-FR'; u.rate = 0.95;
    var fin = function () { if (enCours === btn) { btn.setAttribute('aria-pressed', 'false'); enCours = null; } };
    u.onend = fin; u.onerror = fin;
    enCours = btn;
    btn.setAttribute('aria-pressed', 'true');
    speechSynthesis.speak(u);
  }
  function ajouterBoutons() {
    $$('.retenir, .ret').forEach(function (box) {
      var n = box.nextElementSibling;
      if (n && n.classList.contains('app-say')) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'app-say';
      b.hidden = !audioOk;
      b.setAttribute('data-app', '');
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', 'Écouter l\'encadré à retenir');
      b.innerHTML = '<span aria-hidden="true">🔊</span> Écouter';
      b.addEventListener('click', function () { lire(b, norm(box.textContent)); });
      box.parentNode.insertBefore(b, box.nextSibling);
    });
  }
  function montrerAudio(ok) { audioOk = ok; $$('.app-say').forEach(function (b) { b.hidden = !ok; }); }
  ajouterBoutons();
  var carteEtape = $('#stepCard');
  if (carteEtape && window.MutationObserver) {
    new MutationObserver(function () { if (enCours && !document.body.contains(enCours)) stopper(); ajouterBoutons(); })
      .observe(carteEtape, { childList: true });
  }
  if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
    var essai = function () { montrerAudio(!!voixFr()); };
    essai();
    if (speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', essai);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) stopper(); });

  /* ---------- 7. Gabarit A : l'image collée seulement si elle tient (≤ 45 % de la hauteur) ---------- */
  function collage() {
    var paysage = innerWidth > innerHeight && innerHeight <= 560;
    if (GAB !== 'A') {
      // Petit écran : la scène des séances B ne colle que si elle tient dans 45 % de la hauteur.
      var sc = $('.app-scene');
      if (sc && visible(sc) && !paysage) html.classList.toggle('app-scene-libre', sc.getBoundingClientRect().height > innerHeight * 0.45 + 1);
      return;
    }
    $$('.stagecard').forEach(function (c) {
      var box = c.querySelector(':scope > .stagebox');
      if (!box) return;
      c.classList.add('app-colle');
      var parent = c.parentElement;
      if (parent && parent.classList.contains('obs')) parent.classList.add('app-grille');
      if (!visible(box)) return;
      var h = box.getBoundingClientRect().height;
      var max = paysage ? innerHeight - 8 : innerHeight * 0.45;
      if (h > max) c.classList.remove('app-colle');
    });
  }
  function visible(e) { return !!(e && e.getClientRects().length); }
  collage();
  window.addEventListener('load', collage);
  window.addEventListener('resize', function () { setTimeout(collage, 60); });
  if (window.MutationObserver) {
    new MutationObserver(function () { setTimeout(collage, 30); }).observe($('[role=tablist]') || document.body,
      { subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
  }

  /* ---------- Démarrage ---------- */
  // Le quiz interne est toujours masqué ; la coque précise ensuite les onglets du temps en cours.
  marquerDefilants();
  filtrer(null, null, null);
  window.SVTBridge = { numero: NUM, filtrer: filtrer, ouvrirOnglet: ouvrirOnglet, retour: retour, stopper: stopper, onglets: function () { return tabs.map(idDe); } };
  signalerOnglet();
  if (P && P.pret) P.pret(NUM, window.SVTBridge);
})();
