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

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'state' && msg.state) {
    chrome.storage.session.set({
      state: { ...msg.state, tabId: sender.tab ? sender.tab.id : null, receivedAt: Date.now() }
    });
  } else if (msg && msg.type === 'ping' && msg.tabId != null) {
    chrome.tabs.sendMessage(msg.tabId, { type: 'ping' }).catch(() => {});
  } else if (msg && msg.type === 'reconnect') {
    attachToTabs().then(sendResponse, () => sendResponse({ tabs: 0, attached: 0 }));
    return true; // yanıt asenkron
  }
});
