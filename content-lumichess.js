(() => {
  const MAX_AGE_MS = 120000;

  async function runAutoImport() {
    const { pendingImport } = await chrome.storage.local.get('pendingImport');
    if (!pendingImport || pendingImport.platform !== 'lumichess') return;
    if (Date.now() - (pendingImport.timestamp || 0) > MAX_AGE_MS) {
      await chrome.storage.local.remove('pendingImport');
      return;
    }

    const pgn = pendingImport.pgn;
    await chrome.storage.local.remove('pendingImport');
    if (!pgn) return;

    const textarea = await waitForElement('#hp-pgn-text', 10000);
    const goBtn = document.getElementById('hp-pgn-go');
    if (!textarea || !goBtn) return;

    // Ensure PGN panel is expanded/visible
    const pgnPlatformBtn = document.querySelector('[data-platform="pgn"]');
    if (pgnPlatformBtn) {
      pgnPlatformBtn.click();
    }

    const toggle = document.getElementById('hp-pgn-toggle');
    const panel = document.getElementById('hp-pgn-panel');
    if (toggle && panel && panel.hidden) {
      toggle.click();
    }

    // Fill PGN and trigger input/change so Lumichess enables the Review button
    textarea.focus();
    textarea.value = pgn;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.dispatchEvent(new Event('change', { bubbles: true }));

    // Wait briefly for button to enable, then click
    await waitForCondition(() => !goBtn.disabled, 2000);
    if (!goBtn.disabled) {
      goBtn.click();
    }
  }

  function waitForElement(selector, timeoutMs) {
    return new Promise((resolve) => {
      const existing = document.querySelector(selector);
      if (existing) return resolve(existing);

      const timer = setTimeout(() => {
        observer.disconnect();
        resolve(null);
      }, timeoutMs);

      const observer = new MutationObserver(() => {
        const el = document.querySelector(selector);
        if (el) {
          clearTimeout(timer);
          observer.disconnect();
          resolve(el);
        }
      });

      observer.observe(document.documentElement, { childList: true, subtree: true });
    });
  }

  function waitForCondition(predicate, timeoutMs) {
    return new Promise((resolve) => {
      if (predicate()) return resolve(true);
      const start = Date.now();
      const id = setInterval(() => {
        if (predicate() || Date.now() - start >= timeoutMs) {
          clearInterval(id);
          resolve(predicate());
        }
      }, 50);
    });
  }

  runAutoImport().catch(() => {});
})();
