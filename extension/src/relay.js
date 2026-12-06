// Okey Asistan — izole dünyada çalışır: sayfadan gelen durumu arka plana iletir.
//
// Uzantı yeniden yüklenince eski kopya "ölü" kalır (chrome.runtime geçersizleşir).
// Her kopya kendine bir jeton alır; en son enjekte edilen devralır, eskiler kendini kapatır.
// Böylece kopyalar aynı dünyayı paylaşsa da paylaşmasa da tek bir canlı köprü kalır.
//
// Hiçbir hata dışarı sızmasın: sayfadaki her çerçevede (reklam, sandbox iframe'i…) çalışıyoruz.
// Sandbox çerçevelerinde location.origin "null" olur ve postMessage(…, "null") hata fırlatır;
// eski kopyalarda chrome.runtime'a dokunmak "Extension context invalidated" fırlatır.
(function () {
  'use strict';
  const token = Math.random().toString(36).slice(2) + Date.now();
  try { window.__okeyRelayToken = token; } catch (e) { return; }

  const target = (() => {
    try { const o = location.origin; return o && o !== 'null' ? o : '*'; } catch (e) { return '*'; }
  })();
  function post(data) {
    try { window.postMessage(data, target); } catch (e) { /* yoksay */ }
  }

  function alive() {
    try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; }
  }
  function current() {
    try { return window.__okeyRelayToken === token && alive(); } catch (e) { return false; }
  }

  function stop() {
    try { window.removeEventListener('message', onMessage); } catch (e) { /* yoksay */ }
  }

  function send(msg) {
    try {
      const p = chrome.runtime.sendMessage(msg);
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (err) {
      stop();
    }
  }

  function onMessage(e) {
    try {
      if (e.source !== window || !e.data || typeof e.data !== 'object') return;
      const d = e.data;
      if (d.__okeyArrangeResult !== 1 && d.__okeyLayResult !== 1 && d.__okeyAsistan !== 1 && d.__okeyKeyArrange !== 1 && d.__okeyScores !== 1) return;
      if (!current()) { stop(); return; }
      if (d.__okeyArrangeResult === 1) send({ type: 'arrangeResult', res: d.res, hasRack: d.hasRack });
      else if (d.__okeyLayResult === 1) send({ type: 'layResult', res: d.res, hasRack: d.hasRack });
      else if (d.__okeyKeyArrange === 1) send({ type: 'keyArrange' });
      else if (d.__okeyScores === 1) send({ type: 'scores', scores: d.scores });
      else send({ type: 'state', state: d.state });
    } catch (err) { /* yoksay */ }
  }
  window.addEventListener('message', onMessage);

  try {
    chrome.runtime.onMessage.addListener(msg => {
      try {
        if (window.__okeyRelayToken !== token || !msg) return;
        if (msg.type === 'ping') post({ __okeyAsistanPing: 1 });
        else if (msg.type === 'overlay') post({ __okeyOverlay: 1, marks: msg.marks });
        else if (msg.type === 'key' && (msg.key === 'space' || msg.key === 'enter')) post({ __okeyKey: 1, key: msg.key, force: !!msg.force });
        else if (msg.type === 'arrange') post({ __okeyArrange: 1, groups: msg.groups });
        else if (msg.type === 'lay') post({ __okeyLay: 1, sets: msg.sets, work: !!msg.work, keep: msg.keep == null ? null : msg.keep, first: Array.isArray(msg.first) ? msg.first : [] });
      } catch (err) { /* yoksay */ }
    });
  } catch (e) { /* bağlam geçersiz */ }

  // Yeni bağlandıysak hemen güncel durumu iste
  post({ __okeyAsistanPing: 1 });
})();
