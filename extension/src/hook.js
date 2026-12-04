// Okey Asistan — sayfanın kendi dünyasında (MAIN) çalışır.
// WebSocket mesajlarını yakalar, çözer, durumu relay.js'e postMessage ile yollar.
//
// Yakalama yöntemi: MessageEvent.prototype.data okuyucusunu sarıyoruz. Oyun her mesajda
// e.data'yı okuduğu için hem yeni açılan hem de ZATEN AÇIK olan soketler yakalanır —
// böylece uzantı sonradan enjekte edilse bile sayfayı yenilemek gerekmez.
(function () {
  'use strict';
  const core = window.__okeyCore;
  try { delete window.__okeyCore; } catch (e) { /* yoksay */ }
  if (!core) return;
  // Devralma: uzantı güncellenince sayfada eski kopya çalışmaya devam eder. Yeni kopya eskisini
  // durdurur, masanın durumunu ondan alır ve yerine geçer — sayfayı yenilemek gerekmez.
  // (__okeyHooked = true bırakan ilk sürümler durdurulamıyor; onlar için sayfa bir kez yenilenmeli.)
  const prev = window.__okeyHookCtl;
  if (window.__okeyHooked === true && !prev) return;
  let inherited = null;
  if (prev) {
    try { inherited = prev.state(); } catch (e) { /* yoksay */ }
    try { prev.stop(); } catch (e) { /* yoksay */ }
  }

  const state = core.createState();
  if (inherited && typeof inherited === 'object') {
    // eski durumdaki alanları al; yeni sürümün eklediği alanlar varsayılan kalsın
    for (const k of Object.keys(inherited)) if (k in state) state[k] = inherited[k];
  }
  let timer = null;
  let stopped = false;
  const onPing = e => {
    try { if (!stopped && e.source === window && e.data && e.data.__okeyAsistanPing === 1) emit(); } catch (err) { /* yoksay */ }
  };
  try {
    window.__okeyHookCtl = {
      version: 3,
      state: () => state,
      stop: () => { stopped = true; clearTimeout(timer); timer = null; window.removeEventListener('message', onPing); }
    };
  } catch (e) { return; }

  function emit() {
    if (timer || stopped) return;
    timer = setTimeout(() => {
      timer = null;
      try {
        const o = location.origin;
        window.postMessage({ __okeyAsistan: 1, state: core.snapshot(state) }, o && o !== 'null' ? o : '*');
      } catch (e) { state.errors++; }
    }, 80);
  }

  function handle(bytes) {
    try { if (core.feed(state, bytes)) emit(); } catch (e) { state.errors++; }
  }

  function onData(d) {
    try {
      if (typeof d === 'string') {
        let bytes;
        try { bytes = core.b64(d); } catch (e) { return; }
        handle(bytes);
      } else if (d instanceof ArrayBuffer) {
        handle(new Uint8Array(d));
      } else if (typeof Blob !== 'undefined' && d instanceof Blob) {
        d.arrayBuffer().then(b => handle(new Uint8Array(b)), () => {});
      }
    } catch (e) {
      state.errors++;
    }
  }

  const WS = window.WebSocket;
  const desc = Object.getOwnPropertyDescriptor(MessageEvent.prototype, 'data');
  if (!WS || !desc || !desc.get) return;
  const origGet = desc.get;
  const done = new WeakSet();

  try { Object.defineProperty(MessageEvent.prototype, 'data', {
    configurable: true,
    enumerable: desc.enumerable,
    get: function () {
      // Mesaj olmayan bir nesneden okunursa (ör. bir kütüphane prototipi tararken) tarayıcının
      // kendi okuyucusu "Illegal invocation" fırlatır; sarmaladığımız için hata bu dosyaya yazılırdı.
      let v;
      try { v = origGet.call(this); } catch (e) { return undefined; }
      if (stopped) return v;
      try {
        if (this instanceof MessageEvent && !done.has(this) && this.target instanceof WS) {
          done.add(this);
          onData(v);
        }
      } catch (e) { state.errors++; }
      return v;
    }
  }); } catch (e) { return; }

  // Panel / relay güncel durumu isteyebilsin
  window.addEventListener('message', onPing);
  emit();
})();
