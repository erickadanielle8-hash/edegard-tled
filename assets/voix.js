/* Synthèse vocale hors ligne dans l'APK (F8), revue après l'audit de la phase 1b (étape 5).
   La WebView Android ne fournit pas de voix à l'API Web « speechSynthesis ». Dans l'application,
   ce petit adaptateur la remplace par le moteur de synthèse vocale DU TÉLÉPHONE (plugin natif
   TextToSpeech, hors ligne si une voix française est installée).
   Chargé dans <head>, AVANT le code des séances : leur bouton « Voix » fonctionne donc sans modification.
   - un seul arrêt du moteur par phrase (le plugin arrête déjà la phrase précédente quand une nouvelle commence) ;
   - une même phrase demandée deux fois de suite (en moins de 300 ms) n'est lue qu'une fois ;
   - la coque et la séance partagent le moteur : une séance n'arrête que SA voix (__voixProprietaire) ;
   - window.__finVoix() : promesse tenue quand la phrase en cours est finie (utilisée par « Film complet ») ;
   - window.__voixParle : vrai pendant la lecture (cadence.js ralentit alors l'animation). */
(function () {
  'use strict';
  window.__voixParle = false;
  // Durée raisonnable d'une phrase lue (environ 13 caractères par seconde), avec une marge.
  // 2.2.3 : plus de plafond à 30 s (les phrases de plus de 180 caractères étaient coupées) ;
  // seule une borne de 3 minutes protège d'un moteur qui ne répond jamais.
  // Même calcul dans la coque : src/app/voix-duree.ts (dureeMaxLecture), vérifié par tests/voix.test.ts.
  function dureeMax(texte) { return Math.min(180000, 3000 + String(texte || '').length * 150); }
  window.__voixDureeMax = dureeMax;
  // Hors APK (navigateur), retenir la phrase lue : sans elle, « Film complet » n'attendait que 3 s.
  try {
    var ss = window.speechSynthesis;
    if (ss && typeof ss.speak === 'function') {
      var parlerNavigateur = ss.speak.bind(ss);
      ss.speak = function (u) { window.__voixTexte = String((u && u.text) || ''); return parlerNavigateur(u); };
    }
  } catch (e) { /* rien */ }
  // Attendre la fin de la phrase en cours, quel que soit le moteur ; au plus le double de sa durée
  // estimée (2.2 : avant, jusqu'à 30 s à chaque étape quand le moteur du téléphone ne répondait pas).
  window.__finVoix = function () {
    return new Promise(function (ok) {
      var t0 = Date.now(), max = dureeMax(window.__voixTexte);
      (function verifier() {
        var s = window.speechSynthesis;
        if (!s || !s.speaking || Date.now() - t0 > max) { ok(); return; }
        setTimeout(verifier, 150);
      })();
    });
  };

  // V2 : la séance est affichée dans un cadre (iframe) de la coque ; le pont natif est celui de la coque.
  var parent = null;
  try { parent = window.parent && window.parent !== window ? window.parent : null; if (parent) void parent.document; } catch (e) { parent = null; }
  var parentCap = parent ? parent.Capacitor : null;
  // Le parent d'abord : les réponses du téléphone (promesses) reviennent toujours à la page principale.
  var Cap = parentCap || window.Capacitor;
  var TTS = Cap && Cap.Plugins && Cap.Plugins.TextToSpeech;
  if (!TTS) return;
  var hote = parent || window;
  var moi = {};
  function proprietaire() { return hote.__voixProprietaire === moi; }

  var voix = [];
  var abonnes = [];
  var enCours = null;
  var dernierTexte = '';
  var arretDiffere = null;
  var natif = 0;          // numéro de la phrase que le moteur lit encore (0 = rien)
  var compteur = 0;
  function arretNatif() { if (proprietaire()) { try { TTS.stop(); } catch (e) { /* rien */ } } natif = 0; }
  function terminer(u, erreur) {
    if (!u || enCours !== u) return;
    enCours = null; synth.speaking = false; window.__voixParle = false;
    var cb = erreur ? u.onerror : u.onend;
    if (typeof cb === 'function') try { cb({ type: erreur ? 'error' : 'end', utterance: u }); } catch (e) { /* rien */ }
  }
  var synth = {
    speaking: false, pending: false, paused: false, onvoiceschanged: null,
    getVoices: function () { return voix.slice(); },
    speak: function (u) {
      var texte = String(u.text || '');
      if (arretDiffere) { clearTimeout(arretDiffere); arretDiffere = null; }
      // La même phrase redemandée pendant qu'on la lit encore (« Voix : oui » puis « Film complet »,
      // ou cancel() puis speak() du même texte) : on la laisse continuer au lieu de la recommencer.
      if (natif && texte === dernierTexte && proprietaire()) {
        if (enCours && enCours !== u) terminer(enCours, false);
        enCours = u; synth.speaking = true; window.__voixParle = true;
        return;
      }
      if (enCours) terminer(enCours, false);
      dernierTexte = texte; window.__voixTexte = texte;
      enCours = u;
      synth.speaking = true; window.__voixParle = true;
      hote.__voixProprietaire = moi;
      var id = ++compteur; natif = id;
      if (typeof u.onstart === 'function') try { u.onstart({ type: 'start', utterance: u }); } catch (e) { /* rien */ }
      // Pas de stop natif avant : le plugin remplace la phrase précédente (QUEUE_FLUSH).
      var fin = function (erreur) { if (natif !== id) return; natif = 0; terminer(enCours, erreur); };
      TTS.speak({ text: texte, lang: 'fr-FR', rate: u.rate || 1, pitch: u.pitch || 1, volume: u.volume == null ? 1 : u.volume, category: 'ambient' })
        .then(function () { fin(false); }, function () { fin(true); });
      // Filet : certains téléphones ne signalent jamais la fin de la phrase ; la séance ne doit pas rester bloquée.
      setTimeout(function () { fin(false); }, dureeMax(texte) / (u.rate || 1));
    },
    cancel: function () {
      var u = enCours;
      enCours = null; synth.speaking = false; window.__voixParle = false;
      // Arrêt différé : si une phrase suit tout de suite (cancel() puis speak()), pas d'arrêt en double.
      if (natif && !arretDiffere) arretDiffere = setTimeout(function () { arretDiffere = null; if (!enCours) arretNatif(); }, 150);
      if (u && typeof u.onend === 'function') try { u.onend({ type: 'end', utterance: u }); } catch (e) { /* rien */ }
    },
    /** Arrêt immédiat (sortie du film, page cachée). */
    arreter: function () {
      if (arretDiffere) { clearTimeout(arretDiffere); arretDiffere = null; }
      var u = enCours;
      enCours = null; synth.speaking = false; window.__voixParle = false;
      if (natif) arretNatif();
      if (u && typeof u.onend === 'function') try { u.onend({ type: 'end', utterance: u }); } catch (e) { /* rien */ }
    },
    pause: function () {}, resume: function () {},
    addEventListener: function (t, f) { if (t === 'voiceschanged') abonnes.push(f); },
    removeEventListener: function (t, f) { abonnes = abonnes.filter(function (x) { return x !== f; }); },
  };
  function Utterance(texte) {
    this.text = texte || ''; this.lang = 'fr-FR'; this.voice = null;
    this.rate = 1; this.pitch = 1; this.volume = 1;
    this.onend = null; this.onerror = null; this.onstart = null;
  }
  try {
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true });
  } catch (e) { return; }

  // Une « voix » n'est annoncée que si le téléphone sait parler français.
  TTS.isLanguageSupported({ lang: 'fr-FR' }).then(function (r) {
    if (!r || !r.supported) return;
    voix = [{ name: 'Voix du téléphone', lang: 'fr-FR', localService: true, default: true, voiceURI: 'fr-FR' }];
    if (typeof synth.onvoiceschanged === 'function') try { synth.onvoiceschanged({ type: 'voiceschanged' }); } catch (e) { /* rien */ }
    abonnes.forEach(function (f) { try { f({ type: 'voiceschanged' }); } catch (e) { /* rien */ } });
  }, function () {});
  // Silence quand l'application passe en arrière-plan.
  document.addEventListener('visibilitychange', function () { if (document.hidden && synth.speaking) synth.arreter(); });
})();
