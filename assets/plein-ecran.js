/* V2 · Plein écran des schémas, pour les 76 séances (audit phase 1b, étape 4).
   Remplace le module « Plein écran + zoom » que la V1 avait recopié dans 59 fichiers seulement.
   - un bouton « Agrandir » sur chaque schéma animé (gabarit A : .stagebox ; B et B0 : la scène du film,
     sinon chaque .svgbox) ;
   - le schéma occupe tout l'écran : la coque cache sa barre et ses boutons (EdegardPont.pleinEcran) ;
   - dessous, le texte de l'étape reste lisible (règle d'or n° 5) ;
   - en bas, un dock fixe : ◀ Précédent · ▶ Lecture · Suivant ▶ · 🔊 Voix · ✕, qui pilote les VRAIS
     boutons de la séance (rien n'est réécrit) ; les puces d'étapes au-dessus du dock ;
   - pincer ou +/− pour zoomer ; à zoom 1, glisser à gauche/droite change d'étape ;
   - en paysage : schéma à gauche, texte et dock à droite.
   Le schéma est déplacé tel quel dans le calque puis remis à sa place : le code de l'auteur continue
   de le dessiner normalement. */
(function () {
  'use strict';
  var P = null;
  try { P = window.parent !== window ? window.parent.EdegardPont : null; } catch (e) { P = null; }
  var html = document.documentElement;
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function texte(el) { return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function visible(el) { return !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'); }

  var ICONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';

  /* ---------- Le calque ---------- */
  var ov = document.createElement('div');
  ov.className = 'app-pe'; ov.hidden = true; ov.setAttribute('data-app', '');
  ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Schéma en plein écran');
  ov.innerHTML =
    '<div class="app-pe-vue"><div class="app-pe-pan"></div>' +
    '<div class="app-pe-zoom"><button type="button" data-z="menu" aria-label="Zoom" aria-expanded="false">🔍</button><button type="button" data-z="in" aria-label="Zoomer">+</button><button type="button" data-z="out" aria-label="Dézoomer">−</button><button type="button" data-z="fit" aria-label="Taille d\'origine" style="font-size:.8rem">1:1</button></div></div>' +
    '<div class="app-pe-texte" aria-live="polite"><h3></h3><p></p></div>' +
    '<div class="app-pe-puces" role="group" aria-label="Étapes"></div>' +
    '<div class="app-pe-dock">' +
    '<button type="button" data-a="prec" aria-label="Étape précédente">◀<small>Précédent</small></button>' +
    '<button type="button" data-a="lecture" class="lecture" aria-label="Lecture automatique">▶<small>Lecture</small></button>' +
    '<button type="button" data-a="suiv" aria-label="Étape suivante">▶<small>Suivant</small></button>' +
    '<button type="button" data-a="voix" aria-label="Voix">🔈<small>Voix</small></button>' +
    '<button type="button" data-a="fermer" class="fermer" aria-label="Fermer le plein écran">✕</button>' +
    '</div><div class="app-pe-aide" hidden>Glisse à gauche ou à droite pour changer d’étape · pince pour zoomer</div>';
  function monter() { if (!ov.parentNode && document.body) document.body.appendChild(ov); }
  var vue = ov.querySelector('.app-pe-vue'), pan = ov.querySelector('.app-pe-pan');
  var boiteTexte = ov.querySelector('.app-pe-texte'), puces = ov.querySelector('.app-pe-puces'), aide = ov.querySelector('.app-pe-aide');
  var bt = {};
  $$('[data-a]', ov).forEach(function (b) { bt[b.getAttribute('data-a')] = b; });

  var defilement = 0, hauteurGardee = '';
  var cible = null, deplaces = [], ctx = null, src = {}, obs = null;
  var sc = 1, tx = 0, ty = 0;
  function appliquer() { pan.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sc + ')'; }
  function borner() {
    var w = vue.clientWidth, h = vue.clientHeight;
    if (sc <= 1) { sc = 1; tx = 0; ty = 0; return; }
    tx = Math.min(0, Math.max(w - w * sc, tx)); ty = Math.min(0, Math.max(h - h * sc, ty));
  }
  function zoomer(f, cx, cy) { var ns = Math.min(5, Math.max(1, sc * f)); tx = cx - (cx - tx) * ns / sc; ty = cy - (cy - ty) * ns / sc; sc = ns; borner(); appliquer(); }

  /* ---------- Ce que la séance propose autour du schéma ---------- */
  function contexte(el) { return el.closest('[role=tabpanel], .panel, section') || document.body; }
  function trouver(c) {
    var r = {};
    var parId = function (re) { return $$('button[id]', c).filter(function (b) { return re.test(b.id) && !b.closest('.app-pe'); })[0] || null; };
    var parTexte = function (re) { return $$('button', c).filter(function (b) { return re.test(texte(b)) && !b.closest('.app-pe') && !b.closest('.app-agrandir'); })[0] || null; };
    r.prec = c.querySelector('#bPrev') || parId(/Prev$/) || parTexte(/pr[ée]c[ée]dent/i);
    r.suiv = c.querySelector('#bNext') || parId(/Next$/) || parTexte(/^suivant|suivant\s*▶?$/i);
    r.lecture = c.querySelector('#bPlay, #bCycle') || parId(/Play$/) || parTexte(/film complet|lancer|lecture/i);
    r.voix = c.querySelector('#bAudio');
    // Puces d'étapes seulement (pas les puces de choix « .chips.k »).
    var groupe = c.querySelector('#stepChips') || $$('.ctrls .chips:not(.k)', c).filter(function (g) { return g.querySelector('.chip'); })[0] || null;
    r.puces = groupe ? $$('.chip', groupe) : [];
    r.titre = c.querySelector('#stepCard h2, .phasecard h2');
    r.legende = c.querySelector('#capt, .phasecard .sub');
    return r;
  }
  function etapeActive() {
    for (var i = 0; i < src.puces.length; i++) {
      var c = src.puces[i];
      if (c.classList.contains('on') || c.getAttribute('aria-pressed') === 'true') return i;
    }
    return -1;
  }
  function libelle(b, symbole, defaut) {
    var t = texte(b).replace(/\(.*?\)/g, '').replace(/^[▶◀■⏸❚\s]+|[▶◀\s]+$/g, '').trim();
    return symbole + '<small>' + (t ? t.slice(0, 14) : defaut) + '</small>';
  }
  function synchroniser() {
    if (!cible) return;
    // Texte de l'étape.
    // Le titre et la légende sont recréés à chaque étape par la séance : on les recherche à chaque fois.
    src.titre = ctx.querySelector('#stepCard h2, .phasecard h2');
    src.legende = ctx.querySelector('#capt, .phasecard .sub');
    var n = src.titre && src.titre.querySelector('.n');
    var t = texte(src.titre);
    if (n && texte(n)) t = texte(n) + ' · ' + t.slice(texte(n).length).trim();
    var l = texte(src.legende);
    boiteTexte.querySelector('h3').textContent = t;
    boiteTexte.querySelector('p').textContent = l && l !== t ? l : '';
    boiteTexte.hidden = !t && !l;
    // Puces.
    var a = etapeActive();
    $$('button', puces).forEach(function (p, k) { p.setAttribute('aria-pressed', k === a ? 'true' : 'false'); });
    var on = puces.querySelector('[aria-pressed="true"]');
    if (on) puces.scrollLeft = on.offsetLeft - puces.clientWidth / 2 + on.clientWidth / 2;
    // Dock : reflet des vrais boutons.
    var n = src.puces.length;
    bt.prec.disabled = src.prec ? !!src.prec.disabled : !(n && a > 0);
    bt.suiv.disabled = src.suiv ? !!src.suiv.disabled : !(n && a < n - 1);
    bt.lecture.hidden = !src.lecture;
    if (src.lecture) {
      var enLecture = /^\s*(■|❚❚|⏸)|pause|arr[êe]ter/i.test(texte(src.lecture)) || src.lecture.getAttribute('aria-pressed') === 'true';
      bt.lecture.innerHTML = enLecture ? '■<small>Arrêter</small>' : libelle(src.lecture, '▶', 'Lecture');
      bt.lecture.setAttribute('aria-label', enLecture ? 'Arrêter la lecture' : 'Lecture automatique');
    }
    bt.voix.hidden = !src.voix;
    if (src.voix) bt.voix.innerHTML = (/oui/i.test(texte(src.voix)) ? '🔊' : '🔈') + '<small>' + (/oui/i.test(texte(src.voix)) ? 'Voix : oui' : 'Voix : non') + '</small>';
  }
  function construirePuces() {
    puces.innerHTML = '';
    src.puces.forEach(function (c, k) {
      var p = document.createElement('button');
      p.type = 'button'; p.textContent = texte(c) || String(k + 1);
      p.addEventListener('click', function () { c.click(); setTimeout(synchroniser, 30); });
      puces.appendChild(p);
    });
  }
  function aller(sens) {
    // Retour en arrière : dans certaines séances, « Précédent » ramène d'abord au début de l'étape en
    // cours (puis l'animation repart). Dans le calque, on va à l'étape d'avant par sa puce.
    var a0 = etapeActive();
    if (sens < 0 && src.puces.length && a0 > 0) { src.puces[a0 - 1].click(); setTimeout(synchroniser, 30); return; }
    var b = sens > 0 ? src.suiv : src.prec;
    if (b) { if (!b.disabled) b.click(); }
    else if (src.puces.length) {
      var a = etapeActive(), i = Math.min(src.puces.length - 1, Math.max(0, (a < 0 ? 0 : a) + sens));
      if (i !== a) src.puces[i].click();
    }
    setTimeout(synchroniser, 30);
  }

  /* ---------- Ouvrir / fermer ---------- */
  function ouvrir(t) {
    if (cible) return;
    monter();
    cible = t;
    // La page raccourcit quand le schéma part dans le calque : on garde sa place et la position de lecture.
    defilement = window.scrollY || 0;
    hauteurGardee = t.style.minHeight;
    t.style.minHeight = t.getBoundingClientRect().height + 'px';
    ctx = contexte(t);
    src = trouver(ctx);
    // Les schémas sont déplacés dans le calque (des repères gardent leur place d'origine).
    var aDeplacer = t.classList.contains('app-scene') ? $$(':scope > *', t).filter(function (e) { return !e.classList.contains('app-agrandir'); })
      : $$(':scope > svg', t);
    deplaces = aDeplacer.map(function (e) { var m = document.createComment('app-pe'); e.parentNode.insertBefore(m, e); pan.appendChild(e); return { e: e, m: m }; });
    sc = 1; tx = 0; ty = 0; appliquer();
    construirePuces();
    obs = new MutationObserver(function () { synchroniser(); });
    obs.observe(ctx, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'aria-pressed', 'disabled'] });
    ov.hidden = false;
    html.classList.add('app-plein');
    if (P && P.pleinEcran) try { P.pleinEcran(true); } catch (e) { /* rien */ }
    var vu = 0; try { vu = +localStorage.getItem('app.pe.aide') || 0; localStorage.setItem('app.pe.aide', String(vu + 1)); } catch (e) { /* rien */ }
    aide.hidden = vu >= 3;
    synchroniser();
    bt.fermer.focus();
  }
  function fermer() {
    if (!cible) return false;
    deplaces.forEach(function (x) { if (x.m.parentNode) { x.m.parentNode.insertBefore(x.e, x.m); x.m.parentNode.removeChild(x.m); } });
    deplaces = [];
    if (obs) { obs.disconnect(); obs = null; }
    var b = cible.querySelector('.app-agrandir');
    cible.style.minHeight = hauteurGardee || '';
    cible = null; ctx = null; src = {};
    puces.innerHTML = '';
    ov.hidden = true;
    html.classList.remove('app-plein');
    if (P && P.pleinEcran) try { P.pleinEcran(false); } catch (e) { /* rien */ }
    if (b) try { b.focus({ preventScroll: true }); } catch (e) { /* rien */ }
    // Certaines séances ont « scroll-behavior: smooth » : on revient sans animation, après la mise en page.
    var y = defilement;
    var revenir = function () { try { window.scrollTo({ top: y, behavior: 'instant' }); } catch (e) { window.scrollTo(0, y); } };
    revenir(); setTimeout(revenir, 60);
    return true;
  }
  window.__appPleinEcran = { ouvert: function () { return !!cible; }, fermer: fermer };

  ov.addEventListener('click', function (e) {
    var z = e.target.closest('[data-z]');
    if (z) {
      var k = z.getAttribute('data-z');
      if (k === 'menu') { var zm = z.parentNode; zm.classList.toggle('ouvert'); z.setAttribute('aria-expanded', zm.classList.contains('ouvert') ? 'true' : 'false'); return; }
      if (k === 'fit') { sc = 1; tx = 0; ty = 0; appliquer(); } else zoomer(k === 'in' ? 1.4 : 1 / 1.4, vue.clientWidth / 2, vue.clientHeight / 2);
      return;
    }
    var b = e.target.closest('[data-a]');
    if (!b) return;
    var a = b.getAttribute('data-a');
    if (a === 'fermer') fermer();
    else if (a === 'prec') aller(-1);
    else if (a === 'suiv') aller(1);
    else if (a === 'lecture' && src.lecture) { src.lecture.click(); setTimeout(synchroniser, 30); }
    else if (a === 'voix' && src.voix) { src.voix.click(); setTimeout(synchroniser, 30); }
  });
  document.addEventListener('keydown', function (e) {
    if (!cible) return;
    if (e.key === 'Escape') fermer();
    else if (e.key === 'ArrowRight') aller(1);
    else if (e.key === 'ArrowLeft') aller(-1);
  });

  /* ---------- Gestes : pincer pour zoomer ; à zoom 1, glisser pour changer d'étape ---------- */
  var pts = new Map(), depart = null, bouge = false, dernierTap = 0;
  vue.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.app-pe-zoom')) return;
    // Le schéma est redessiné à chaque image : l'élément touché disparaît aussitôt. On capture le
    // pointeur sur la vue pour recevoir la suite du geste (contrôle qualité I-2).
    try { vue.setPointerCapture(e.pointerId); } catch (err) { /* rien */ }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); bouge = false;
    if (pts.size === 2) { var v = Array.from(pts.values()); depart = { d: Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y), sc: sc, tx: tx, ty: ty, cx: (v[0].x + v[1].x) / 2, cy: (v[0].y + v[1].y) / 2 }; }
    else depart = { x: e.clientX, y: e.clientY, tx: tx, ty: ty, t: Date.now() };
  });
  vue.addEventListener('pointermove', function (e) {
    if (!pts.has(e.pointerId) || !depart) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    var r = vue.getBoundingClientRect();
    if (pts.size === 2 && depart.d) {
      var v = Array.from(pts.values()), d = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
      var ns = Math.min(5, Math.max(1, depart.sc * d / depart.d)), cx = depart.cx - r.left, cy = depart.cy - r.top;
      tx = cx - (cx - depart.tx) * ns / depart.sc; ty = cy - (cy - depart.ty) * ns / depart.sc; sc = ns; borner(); appliquer(); bouge = true;
    } else if (pts.size === 1 && sc > 1) {
      var dx = e.clientX - depart.x, dy = e.clientY - depart.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) bouge = true;
      if (bouge) { tx = depart.tx + dx; ty = depart.ty + dy; borner(); appliquer(); }
    } else if (pts.size === 1 && Math.abs(e.clientX - depart.x) > 10) bouge = true;
  });
  function lever(e) {
    var d = depart;
    pts.delete(e.pointerId);
    try { vue.releasePointerCapture(e.pointerId); } catch (err) { /* rien */ }
    if (d && !d.d && sc <= 1 && pts.size === 0) {
      var dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy) && Date.now() - d.t < 800) aller(dx < 0 ? 1 : -1);
      else if (!bouge) { var t = Date.now(); if (t - dernierTap < 300) zoomer(2, e.clientX - vue.getBoundingClientRect().left, e.clientY - vue.getBoundingClientRect().top); dernierTap = t; }
    }
    if (pts.size === 1) { var a = Array.from(pts.values())[0]; depart = { x: a.x, y: a.y, tx: tx, ty: ty, t: Date.now() }; }
    else if (!pts.size) depart = null;
  }
  vue.addEventListener('pointerup', lever);
  vue.addEventListener('pointercancel', function (e) { try { vue.releasePointerCapture(e.pointerId); } catch (err) { /* rien */ } pts.delete(e.pointerId); if (!pts.size) depart = null; });
  vue.addEventListener('click', function (e) { if (bouge) { e.stopPropagation(); e.preventDefault(); bouge = false; } }, true);
  vue.addEventListener('wheel', function (e) { e.preventDefault(); var r = vue.getBoundingClientRect(); zoomer(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  window.addEventListener('resize', function () { if (cible) { borner(); appliquer(); } });

  /* ---------- Un bouton « Agrandir » sur chaque schéma animé ---------- */
  function cibles() {
    var l = $$('.stagebox').filter(function (b) { return b.querySelector(':scope > svg'); });
    l = l.concat($$('.app-scene'));
    l = l.concat($$('.svgbox').filter(function (b) { return b.querySelector(':scope > svg') && !b.closest('.app-scene') && !b.closest('.app-pe') && !b.closest('#p-quiz, #quiz'); }));
    return l;
  }
  function equiper() {
    cibles().forEach(function (t) {
      if (t.querySelector(':scope > .app-agrandir')) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'app-agrandir'; b.setAttribute('data-app', '');
      b.setAttribute('aria-label', 'Agrandir le schéma'); b.title = 'Agrandir';
      b.innerHTML = ICONE + '<span>Agrandir</span>';
      b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); ouvrir(t); });
      t.appendChild(b);
    });
  }
  var prevu = false;
  function plusTard() { if (prevu) return; prevu = true; setTimeout(function () { prevu = false; if (!cible) equiper(); }, 120); }
  function demarrer() {
    monter(); equiper();
    if (window.MutationObserver) new MutationObserver(function (rs) {
      // Les schémas se redessinent 30 fois par seconde : on ignore ce qui se passe dans un <svg>.
      for (var i = 0; i < rs.length; i++) if (!(rs[i].target.closest && rs[i].target.closest('svg'))) { plusTard(); return; }
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
  window.addEventListener('load', plusTard);
})();
