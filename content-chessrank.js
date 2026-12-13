(() => {
  const MAX_AGE_MS = 120000;

  async function runAutoImport() {
    const { pendingImport } = await chrome.storage.local.get('pendingImport');
    if (!pendingImport || pendingImport.platform !== 'chessrank') return;
    if (Date.now() - (pendingImport.timestamp || 0) > MAX_AGE_MS) {
      await chrome.storage.local.remove('pendingImport');
      return;
    }

    const pgn = pendingImport.pgn;
    await chrome.storage.local.remove('pendingImport');
    if (!pgn) return;

    // Wait for either the inline PGN toggle or the "Paste PGN" row button
    const trigger = await waitForElement('.pgn-toggle, .dg-add-pgn', 10000);
    if (!trigger) return;

    // Give Next.js hydration a brief moment before clicking
    await sleep(300);

    let textarea = findPgnTextarea();
    if (!textarea) {
      trigger.click();
      textarea = await waitForConditionElement(findPgnTextarea, 5000);
    }
    if (!textarea) return;

    setReactTextareaValue(textarea, pgn);

    // Find and click the Analyze PGN / Analyze game button
    const analyzeBtn = await waitForConditionElement(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      return buttons.find((b) => {
        if (b.disabled) return false;
        const txt = (b.innerText || b.textContent || '').trim();
        return /^analyze\s*(pgn|game)?$/i.test(txt);
      }) || null;
    }, 3000);

    if (analyzeBtn) {
      analyzeBtn.click();
    }
  }

  function findPgnTextarea() {
    const textareas = Array.from(document.querySelectorAll('textarea'));
    return (
      textareas.find((ta) => {
        const ph = (ta.getAttribute('placeholder') || '').toLowerCase();
        return ph.includes('pgn') || ph.includes('paste');
      }) || textareas[0] || null
    );
  }

  function setReactTextareaValue(textarea, value) {
    textarea.focus();
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      'value'
    )?.set;

    if (nativeSetter) {
      nativeSetter.call(textarea, value);
    } else {
      textarea.value = value;
    }

    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function waitForElement(selector, timeoutMs) {
    return waitForConditionElement(() => document.querySelector(selector), timeoutMs);
  }

  function waitForConditionElement(finder, timeoutMs) {
    return new Promise((resolve) => {
      const existing = finder();
      if (existing) return resolve(existing);

      const timer = setTimeout(() => {
        observer.disconnect();
        resolve(null);
      }, timeoutMs);

      const observer = new MutationObserver(() => {
        const el = finder();
        if (el) {
          clearTimeout(timer);
          observer.disconnect();
          resolve(el);
        }
      });

      observer.observe(document.documentElement, { childList: true, subtree: true });
    });
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  runAutoImport().catch(() => {});
})();
