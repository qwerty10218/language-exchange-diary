export const PWA_DISMISS_KEY = 'language-exchange-diary:pwa-hint:v1';

export function isStandaloneMode(win = typeof window !== 'undefined' ? window : undefined) {
  if (!win) return false;
  try {
    if (win.matchMedia?.('(display-mode: standalone)').matches) return true;
    if (win.navigator && 'standalone' in win.navigator && win.navigator.standalone === true) return true;
  } catch {
    return false;
  }
  return false;
}

export function isIosSafari(userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  const ua = String(userAgent ?? '');
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isWebKit = /WebKit/i.test(ua);
  const isOtherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return isIos && isWebKit && !isOtherBrowser;
}

/** @param {Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>} device */
export function installInstructions(device) {
  const { userAgent, platform, maxTouchPoints } = device;
  const iPadDesktop = platform === 'MacIntel' && maxTouchPoints > 1;
  if (isIosSafari(userAgent) || iPadDesktop) {
    return '在 Safari 點「分享」，再選「加入主畫面」。';
  }
  if (/iPhone|iPad|iPod/i.test(userAgent)) {
    return '用 Safari 開啟此網站，點「分享」，再選「加入主畫面」。';
  }
  if (/Android/i.test(userAgent)) {
    return '開啟瀏覽器選單，選「安裝應用程式」或「加入主畫面」。';
  }
  if (/Edg\//.test(userAgent)) {
    return '在 Edge 開啟「設定及其他」，選「應用程式」再選「將此網站安裝為應用程式」。';
  }
  if (/Chrome\//.test(userAgent)) {
    return '點網址列的安裝圖示，或從 Chrome 選單的「投放、儲存及分享」選「將網頁安裝為應用程式」。';
  }
  if (/Macintosh.*Version\/.*Safari\//.test(userAgent)) {
    return '在 Mac 的 Safari 點「分享」，再選「加入 Dock」（支援時）。';
  }
  return '請查看瀏覽器選單是否有安裝或加入主畫面的選項。也可以將此頁加入書籤。';
}

export function loadPwaDismissed(getStorage) {
  try {
    return getStorage().getItem(PWA_DISMISS_KEY) === 'dismissed';
  } catch {
    return false;
  }
}

export function savePwaDismissed(getStorage) {
  try {
    getStorage().setItem(PWA_DISMISS_KEY, 'dismissed');
  } catch {
    // Non-fatal if storage is unavailable.
  }
}

/**
 * @param {string} baseUrl
 * @param {(applyUpdate: () => void) => void} onUpdateReady
 * @returns {() => void}
 */
export function registerAppServiceWorker(baseUrl, onUpdateReady) {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return () => {};
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const swUrl = `${normalizedBase}sw.js`;
  let disposed = false;
  let applyingUpdate = false;
  let reloading = false;

  const onControllerChange = () => {
    if (!applyingUpdate || reloading) return;
    reloading = true;
    window.location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

  navigator.serviceWorker
    .register(swUrl, { scope: normalizedBase, updateViaCache: 'none' })
    .then(reg => {
      if (disposed) return;
      const notify = worker => {
        if (!worker || disposed) return;
        onUpdateReady(() => {
          applyingUpdate = true;
          worker.postMessage({ type: 'SKIP_WAITING' });
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) {
        notify(reg.waiting);
      }
      reg.addEventListener('updatefound', () => {
        const next = reg.installing;
        if (!next) return;
        next.addEventListener('statechange', () => {
          if (next.state === 'installed' && navigator.serviceWorker.controller) {
            notify(reg.waiting || next);
          }
        });
      });
    })
    .catch(() => {
      // Service worker registration failure never blocks app usage.
    });

  return () => {
    disposed = true;
    navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
  };
}
