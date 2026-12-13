const DEFAULT_SETTINGS = {
  platform: 'chessigma',
  openInNewTab: true
};

const PLATFORM_URLS = {
  chessigma: 'https://www.chessigma.com/',
  lumichess: 'https://lumichess.com/',
  chessrank: 'https://chessrank.org/game-analysis'
};

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.sync.get(['platform', 'openInNewTab']);
  if (!existing.platform) {
    await chrome.storage.sync.set(DEFAULT_SETTINGS);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'REVIEW_GAME') {
    handleReviewGame(message.payload, sender.tab)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }
});

async function handleReviewGame(payload, senderTab) {
  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  const platform = settings.platform || 'chessigma';
  const openInNewTab = settings.openInNewTab !== false;

  const pgn = await resolvePgn(payload, senderTab?.id);
  if (!pgn || pgn.trim().length < 8) {
    throw new Error('Could not extract PGN for this game. Make sure the game has moves.');
  }

  let targetUrl = PLATFORM_URLS[platform] || PLATFORM_URLS.chessigma;

  if (platform === 'chessigma') {
    targetUrl = await submitToChessigma(pgn);
  } else if (platform === 'lumichess' || platform === 'chessrank') {
    await chrome.storage.local.set({
      pendingImport: {
        platform,
        pgn,
        timestamp: Date.now()
      }
    });
  }

  if (openInNewTab || !senderTab?.id) {
    await chrome.tabs.create({ url: targetUrl });
  } else {
    await chrome.tabs.update(senderTab.id, { url: targetUrl });
  }

  return { platform, url: targetUrl };
}

async function resolvePgn(payload, tabId) {
  // 1. Use PGN directly if content script already extracted it from DOM/Share modal
  if (payload?.pgn && payload.pgn.trim().length >= 8) {
    return payload.pgn.trim();
  }

  // 2. Try reading board.game.getPGN() from the page's MAIN world
  if (tabId) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: () => {
          try {
            const board = document.querySelector('wc-chess-board, chess-board');
            if (board?.game?.getPGN) {
              const pgn = board.game.getPGN();
              if (typeof pgn === 'string' && pgn.trim().length > 8) return pgn;
            }
          } catch {}
          return null;
        }
      });
      const mainPgn = results?.[0]?.result;
      if (mainPgn) return mainPgn.trim();
    } catch {
      // Ignore scripting errors and continue to API fallbacks
    }
  }

  // 3. Use Chess.com callback + public archive API using gameId & gameType
  const { gameId, gameType, pageUrl } = payload || {};
  if (gameId) {
    const callbackTypes = gameType === 'daily' ? ['daily', 'live'] : ['live', 'daily'];
    for (const type of callbackTypes) {
      try {
        const cbRes = await fetch(`https://www.chess.com/callback/${type}/game/${gameId}`);
        if (!cbRes.ok) continue;
        const cbData = await cbRes.json();
        const headers = cbData?.game?.pgnHeaders;
        if (headers?.White && headers?.Date) {
          const pubPgn = await fetchFromPublicArchive(headers.White, headers.Date, gameId);
          if (pubPgn) return pubPgn;
        }
        // Also try Black player in case White archive lags
        if (headers?.Black && headers?.Date) {
          const pubPgn = await fetchFromPublicArchive(headers.Black, headers.Date, gameId);
          if (pubPgn) return pubPgn;
        }
      } catch {
        // Try next type
      }
    }
  }

  // 4. Last resort: if DOM move text was provided, build minimal valid PGN
  if (payload?.fallbackPgn && payload.fallbackPgn.trim().length >= 4) {
    return payload.fallbackPgn.trim();
  }

  if (pageUrl) {
    throw new Error(`Unable to fetch PGN for ${pageUrl}`);
  }
  throw new Error('Unable to extract PGN from this page.');
}

async function fetchFromPublicArchive(username, dateStr, gameId) {
  const parts = String(dateStr).split('.');
  if (parts.length < 2) return null;
  const year = parts[0];
  const month = parts[1].padStart(2, '0');
  const user = encodeURIComponent(username.toLowerCase());

  const res = await fetch(`https://api.chess.com/pub/player/${user}/games/${year}/${month}`);
  if (!res.ok) return null;
  const data = await res.json();
  const games = data?.games;
  if (!Array.isArray(games)) return null;

  const match = games.find((g) => g?.url && g.url.endsWith(`/${gameId}`));
  return match?.pgn || null;
}

async function submitToChessigma(pgn) {
  const res = await fetch('https://www.chessigma.com/public-api/v1/game', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ pgn })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Chessigma API error (${res.status}): ${errText || res.statusText}`);
  }

  const data = await res.json();
  if (!data?.url) {
    throw new Error('Chessigma API did not return an analysis URL.');
  }
  return data.url;
}
