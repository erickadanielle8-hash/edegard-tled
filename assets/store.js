/* V2 · Stockage vu depuis une séance d'origine (lecteur de compatibilité, docs/05 §3).
   Les séances chargent ce fichier dans <head>. La progression n'est plus écrite ici : la coque V2
   est la seule source de vérité (clé « svteehb.tled.v2 ») et le pont (app-bridge.js) lui transmet
   les événements. Ce fichier applique seulement le thème et la taille du texte choisis dans l'appli. */
(function () {
  'use strict';
  var KEY = 'svteehb.tled.v2';
  var TAILLES = [0.9, 1, 1.15];
  function reglages() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY) || 'null');
      return (d && d.reglages) || {};
    } catch (e) { return {}; }
  }
  function themeEffectif(t) {
    if (t === 'light' || t === 'dark') return t;
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  // Dans l'APK, la taille passe par le zoom natif de la WebView (réglé par la coque, il vaut aussi pour
  // cette page) : pas de second agrandissement en CSS. Dans un navigateur : repli CSS.
  var parentCap = null;
  try { parentCap = window.parent && window.parent !== window ? window.parent.Capacitor : null; } catch (e) { parentCap = null; }
  // Le parent d'abord : les réponses du téléphone (promesses) reviennent toujours à la page principale.
  var Cap = parentCap || window.Capacitor;
  var natif = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  function appliquerReglages() {
    var r = reglages(), html = document.documentElement;
    html.setAttribute('data-theme', themeEffectif(r.theme));
    var t = r.taille === 0 || r.taille === 2 ? r.taille : 1;
    html.setAttribute('data-taille', natif ? '1' : String(t));
    if (t === 2) html.setAttribute('data-grand', ''); else html.removeAttribute('data-grand');
    html.style.setProperty('--app-zoom', natif ? '1' : String(TAILLES[t]));
  }
  window.addEventListener('storage', function (e) { if (e.key === KEY) appliquerReglages(); });
  window.SVTStore = { KEY: KEY, reglages: reglages, appliquerReglages: appliquerReglages };
  appliquerReglages();
})();
