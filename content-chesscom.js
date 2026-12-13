(() => {
  const PLATFORM_LABELS = {
    chessigma: 'Chessigma',
    lumichess: 'Lumichess',
    chessrank: 'ChessRank'
  };

  const PLATFORM_LOGOS = {
    chessigma: 'icons/logo-chessigma.png',
    lumichess: 'icons/logo-lumichess.svg',
    chessrank: 'icons/logo-chessrank.png'
  };

  let currentPlatform = 'chessigma';

  chrome.storage.sync.get({ platform: 'chessigma' }, (res) => {
    currentPlatform = res.platform || 'chessigma';
    updateAllButtonBadges();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.platform) {
      currentPlatform = changes.platform.newValue || 'chessigma';
      updateAllButtonBadges();
    }
  });

  function getLogoUrl(platform) {
    const path = PLATFORM_LOGOS[platform] || PLATFORM_LOGOS.chessigma;
    return chrome.runtime.getURL(path);
  }

  function updateAllButtonBadges() {
    const label = PLATFORM_LABELS[currentPlatform] || 'Chessigma';
    const logoUrl = getLogoUrl(currentPlatform);
    document.querySelectorAll('.fcr-review-btn').forEach((btn) => {
      const badge = btn.querySelector('.fcr-platform-badge');
      if (badge) badge.textContent = label;
      const logoImg = btn.querySelector('.fcr-logo-img');
      if (logoImg) {
        logoImg.src = logoUrl;
        logoImg.alt = label;
      }
      btn.title = `Analyze this game for free on ${label}`;
    });
  }

  function isGamePageUrl() {
    // Match /game/live/123, /game/daily/123, /game/123, /live/game/123, etc. (with optional locale prefix)
    return /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:game\/(?:(?:live|daily)\/)?\d+|(?:live|daily)\/game\/\d+)/i.test(
      window.location.pathname
    );
  }

  function isInsideGameResultContext(el) {
    // Never inject into main site navigation, headers, or promo banners
    if (el.closest('nav, header, [class*="nav-"], [class*="Nav"], [data-cy*="nav"], [class*="upsell"], [class*="promo"]')) {
      return false;
    }

    // Allow inside Game Over modals or the game sidebar/result area
    return Boolean(
      el.closest(
        '[class*="game-over"], [class*="gameOver"], [class*="GameOver"], ' +
        '[class*="game-result"], [class*="gameResult"], ' +
        '.board-layout-sidebar, [class*="sidebar-component"], [class*="game-controls"]'
      )
    );
  }

  function isChessComReviewButton(el) {
    if (!el || el.classList.contains('fcr-review-btn')) return false;
    if (el.dataset.fcrProcessed === 'true') return false;
    if (el.closest('.fcr-btn-row')) return false;

    const tag = el.tagName;
    if (tag !== 'BUTTON' && tag !== 'A') return false;

    if (!isInsideGameResultContext(el)) return false;

    // Must be visible
    const rect = el.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 20) return false;

    const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    const href = tag === 'A' ? (el.getAttribute('href') || '') : '';

    // Match "Game Review" text or analysis/game review links
    if (/^game\s*review$/i.test(text)) return true;
    if (/game\s*review/i.test(text) && text.length <= 24) return true;
    if (href.includes('/analysis/game/') && /review/i.test(text)) return true;

    return false;
  }

  function createCustomReviewButton(referenceEl) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fcr-review-btn';

    const platformName = PLATFORM_LABELS[currentPlatform] || 'Chessigma';
    const logoUrl = getLogoUrl(currentPlatform);
    btn.title = `Analyze this game for free on ${platformName}`;

    // Match border-radius and approximate height of the existing button if available
    const cs = window.getComputedStyle(referenceEl);
    if (cs.borderRadius && cs.borderRadius !== '0px') {
      btn.style.borderRadius = cs.borderRadius;
    }

    btn.innerHTML = `
      <span class="fcr-icon" aria-hidden="true">
        <img class="fcr-logo-img" src="${logoUrl}" alt="${platformName}" />
      </span>
      <span class="fcr-label-wrap">
        <span class="fcr-label">Free Review</span>
        <span class="fcr-platform-badge">${platformName}</span>
      </span>
    `;

    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (btn.classList.contains('is-loading')) return;

      btn.classList.add('is-loading');
      const labelEl = btn.querySelector('.fcr-label');
      const origText = labelEl.textContent;
      labelEl.textContent = 'Opening...';

      try {
        const payload = collectGamePayload();
        const response = await chrome.runtime.sendMessage({
          type: 'REVIEW_GAME',
          payload
        });

        if (!response?.ok) {
          showToast(response?.error || 'Could not open game review.', true);
        }
      } catch (err) {
        showToast(err?.message || 'Extension error. Try reloading the page.', true);
      } finally {
        btn.classList.remove('is-loading');
        labelEl.textContent = origText;
      }
    });

    return btn;
  }

  function injectBesideButton(targetBtn) {
    if (!targetBtn || targetBtn.dataset.fcrProcessed === 'true') return;
    targetBtn.dataset.fcrProcessed = 'true';

    const parent = targetBtn.parentElement;
    if (!parent) return;

    // Avoid duplicate injection in the same container
    if (parent.querySelector('.fcr-review-btn')) return;

    const customBtn = createCustomReviewButton(targetBtn);
    const parentStyle = window.getComputedStyle(parent);
    const isRowFlex =
      (parentStyle.display === 'flex' || parentStyle.display === 'inline-flex') &&
      parentStyle.flexDirection === 'row';

    if (isRowFlex) {
      targetBtn.insertAdjacentElement('afterend', customBtn);
    } else {
      const origRect = targetBtn.getBoundingClientRect();
      const row = document.createElement('div');
      row.className = 'fcr-btn-row';
      if (origRect.width > 0) {
        row.style.maxWidth = `${Math.round(origRect.width)}px`;
      }
      parent.insertBefore(row, targetBtn);
      row.appendChild(targetBtn);
      row.appendChild(customBtn);
    }
  }

  function cleanupInjectedButtons() {
    document.querySelectorAll('.fcr-btn-row').forEach((row) => {
      const orig = row.querySelector('[data-fcr-processed="true"]');
      if (orig && row.parentElement) {
        delete orig.dataset.fcrProcessed;
        row.parentElement.insertBefore(orig, row);
      }
      row.remove();
    });
    document.querySelectorAll('.fcr-review-btn').forEach((btn) => btn.remove());
    document.querySelectorAll('[data-fcr-processed="true"]').forEach((el) => {
      delete el.dataset.fcrProcessed;
    });
  }

  function scanForReviewButtons(root = document) {
    if (!isGamePageUrl()) {
      cleanupInjectedButtons();
      return;
    }
    if (!root || !root.querySelectorAll) return;
    const candidates = root.querySelectorAll('button, a');
    for (const el of candidates) {
      if (isChessComReviewButton(el)) {
        injectBesideButton(el);
      }
    }
  }

  function collectGamePayload() {
    const path = window.location.pathname;
    const match = path.match(/\/(?:game\/)?(live|daily)(?:\/game)?\/(\d+)/i) || path.match(/\/game\/(\d+)/i);
    let gameType = 'live';
    let gameId = null;

    if (match) {
      if (match.length === 3) {
        gameType = match[1].toLowerCase();
        gameId = match[2];
      } else {
        gameId = match[1];
      }
    }

    // Check if an already-open Share modal has PGN textarea
    let pgn = null;
    const pgnTextarea = document.querySelector('textarea[name="pgn"], .share-menu-tab-pgn-textarea, textarea.pgn-textarea');
    if (pgnTextarea && pgnTextarea.value && pgnTextarea.value.trim().length > 8) {
      pgn = pgnTextarea.value.trim();
    }

    // Build a lightweight DOM move-list fallback just in case APIs are unavailable
    const fallbackPgn = extractDomMoveListFallback();

    return {
      gameId,
      gameType,
      pageUrl: window.location.href,
      pgn,
      fallbackPgn
    };
  }

  function extractDomMoveListFallback() {
    const moveRows = document.querySelectorAll('.main-line-row, wc-simple-move-list .move');
    if (!moveRows.length) return null;

    const moves = [];
    moveRows.forEach((row) => {
      const text = (row.innerText || row.textContent || '').replace(/\s+/g, ' ').trim();
      if (text) moves.push(text);
    });
    const joined = moves.join(' ').trim();
    return joined.length >= 4 ? joined : null;
  }

  function showToast(message, isError = false) {
    let toast = document.getElementById('fcr-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'fcr-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.className = isError ? 'fcr-toast fcr-toast-error is-visible' : 'fcr-toast is-visible';
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 4500);
  }

  // Initial scan + MutationObserver for dynamically rendered Game Over modals
  scanForReviewButtons(document.body);

  let scanQueued = false;
  const observer = new MutationObserver(() => {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(() => {
      scanQueued = false;
      scanForReviewButtons(document.body);
    });
  });

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
})();
