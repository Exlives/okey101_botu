// Okey Asistan — arka plan: durumu oturum deposuna yazar, paneli simgeye bağlar,
// gerekirse açık oyun sekmelerine dinleyiciyi yeniden takar.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

const GAME_URLS = ['https://*.altinstar.com/*'];

// Açık oyun sekmelerine hook (sayfa dünyası) + relay (izole dünya) enjekte et.
// Hook zaten varsa kendini tekrar kurmaz; relay her uzantı örneği için bir kez kurulur.
async function attachToTabs() {
  const tabs = await chrome.tabs.query({ url: GAME_URLS });
  let count = 0;
  for (const tab of tabs) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: ['src/core.js', 'src/hook.js', 'src/overlay.js'],
        world: 'MAIN'
      });
      await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: ['src/relay.js']
      });
      count++;
    } catch (e) {
      // sekme kapanmış / erişim yok
    }
  }
  return { tabs: tabs.length, attached: count };
}

// Uzantı kurulunca / yeniden yüklenince açık oyun sekmelerine otomatik bağlan
chrome.runtime.onInstalled.addListener(() => { attachToTabs(); });

// --- "Sıra sende" bildirimi ---
// Sıra bana geçtiğinde oyun sekmesi önde değilse (başka sekme / başka pencere / tarayıcı arkada)
// masaüstü bildirimi gösterilir. Oyun sekmesine dönünce, sıra geçince ya da bildirime tıklayınca kalkar.
const TURN_ID = 'okeyTurn';
let turn = { mine: false, tabId: null, shown: false };
const turnReady = chrome.storage.session.get('turn').then(r => { if (r.turn) turn = r.turn; }).catch(() => {});
function saveTurn() { chrome.storage.session.set({ turn }).catch(() => {}); }
function clearTurn() {
  if (!turn.shown) return;
  turn.shown = false;
  saveTurn();
  try { chrome.notifications.clear(TURN_ID, () => void chrome.runtime.lastError); } catch (e) { /* yoksay */ }
}
async function gameTabInFront(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.active) return false;
    const win = await chrome.windows.get(tab.windowId);
    return !!win.focused && win.state !== 'minimized';
  } catch (e) { return false; }
}
async function onTurnState(st, tabId) {
  await turnReady;
  const mine = !!(st && st.inRound !== false && st.mySeat != null && st.currentPlayer === st.mySeat);
  const was = turn.mine;
  turn.mine = mine;
  if (tabId != null) turn.tabId = tabId;
  if (!mine) { clearTurn(); if (was) saveTurn(); return; }
  if (was) return; // sıra zaten bendeydi
  saveTurn();
  const { turnNotify } = await chrome.storage.local.get('turnNotify');
  if (turnNotify === false || turn.tabId == null || await gameTabInFront(turn.tabId)) return;
  turn.shown = true;
  saveTurn();
  notifyTurn(true);
}
// Bildirim: geri çağırmalı kullanılır ve hata okunur (yoksa "Unchecked runtime.lastError").
// Windows bazı seçenekleri (kalıcı bildirim / öncelik) kabul etmezse sade haliyle bir kez daha dener.
function notifyTurn(full) {
  const opts = { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: 'Exlives Okey Asistanı', message: 'Sıra sende!' };
  if (full) { opts.priority = 2; opts.requireInteraction = true; }
  try {
    chrome.notifications.create(TURN_ID, opts, () => {
      const err = chrome.runtime.lastError;
      if (!err) return;
      if (full) notifyTurn(false);
      else { console.warn('[Okey Asistan] bildirim gösterilemedi:', err.message); turn.shown = false; saveTurn(); }
    });
  } catch (e) { turn.shown = false; saveTurn(); }
}
chrome.tabs.onActivated.addListener(async info => {
  await turnReady;
  if (turn.shown && info.tabId === turn.tabId) clearTurn();
});
chrome.windows.onFocusChanged.addListener(async () => {
  await turnReady;
  if (turn.shown && turn.tabId != null && await gameTabInFront(turn.tabId)) clearTurn();
});
chrome.tabs.onRemoved.addListener(async tabId => {
  await turnReady;
  if (tabId === turn.tabId) clearTurn();
});
chrome.notifications.onClicked.addListener(async id => {
  if (id !== TURN_ID) return;
  await turnReady;
  clearTurn();
  try {
    const tab = await chrome.tabs.update(turn.tabId, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } catch (e) { /* sekme kapanmış */ }
});
chrome.notifications.onClosed.addListener(async id => {
  if (id !== TURN_ID) return;
  await turnReady;
  if (turn.shown) { turn.shown = false; saveTurn(); }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'state' && msg.state) {
    const tabId = sender.tab ? sender.tab.id : null;
    chrome.storage.session.set({
      state: { ...msg.state, tabId, receivedAt: Date.now() }
    });
    onTurnState(msg.state, tabId);
  } else if (msg && msg.type === 'ping' && msg.tabId != null) {
    chrome.tabs.sendMessage(msg.tabId, { type: 'ping' }).catch(() => {});
  } else if (msg && msg.type === 'reconnect') {
    attachToTabs().then(sendResponse, () => sendResponse({ tabs: 0, attached: 0 }));
    return true; // yanıt asenkron
  }
});
