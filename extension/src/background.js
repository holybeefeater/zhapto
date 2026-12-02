/* Zhapto service worker: session storage access, toolbar badge, sites the user opted in to. No network. */
"use strict";

const SCRIPTS = { js: ["src/engine.js", "src/checklist.js", "src/snapshot.js", "src/content.js"] };

chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" }).catch(() => {});
chrome.runtime.onStartup.addListener(() => chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" }).catch(() => {}));
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ color: "#FF3B1F" });
});

const scriptId = (origin) => "zx-site-" + origin.replace(/[^a-z0-9]/gi, "_");

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === "zx:whoami") { reply({ tabId: sender.tab ? sender.tab.id : null }); return false; }
  if (msg?.type === "zx:badge" && sender.tab) {
    chrome.action.setBadgeBackgroundColor({ tabId: sender.tab.id, color: msg.count ? "#FF3B1F" : "#0B0B0C" });
    chrome.action.setBadgeText({ tabId: sender.tab.id, text: msg.count ? String(msg.count) : "" });
    return false;
  }
  if (msg?.type === "zx:enable-site") {
    enableSite(msg.origin, msg.tabId).then(() => reply({ ok: true }), (e) => reply({ ok: false, error: String(e) }));
    return true;
  }
  return false;
});

/** After the user grants this one origin from the popup, keep Zhapto running there and start it now. */
async function enableSite(origin, tabId) {
  const id = scriptId(origin);
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
  if (!existing.length) {
    await chrome.scripting.registerContentScripts([{ id, matches: [origin + "/*"], ...SCRIPTS, runAt: "document_idle", persistAcrossSessions: true }]);
  }
  if (tabId != null) await chrome.scripting.executeScript({ target: { tabId }, files: SCRIPTS.js });
}

chrome.permissions.onRemoved.addListener(async ({ origins = [] }) => {
  const ids = origins.map((o) => scriptId(o.replace(/\/\*$/, "")));
  if (ids.length) await chrome.scripting.unregisterContentScripts({ ids }).catch(() => {});
});
