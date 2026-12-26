import { useEffect, useState } from 'react';
import { installInstructions, isStandaloneMode, registerAppServiceWorker } from './pwa.mjs';
import { useChinese } from './Chinese';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export default function PwaBanner({ home }: { home: boolean }) {
  const { t } = useChinese();
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() => isStandaloneMode());
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const onModeChange = () => setInstalled(isStandaloneMode(window));
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
      setShowGuide(false);
    };
    displayMode.addEventListener('change', onModeChange);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    const cleanupSw = import.meta.env.PROD
      ? registerAppServiceWorker(import.meta.env.BASE_URL, trigger => setApplyUpdate(() => trigger))
      : () => {};
    return () => {
      displayMode.removeEventListener('change', onModeChange);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      cleanupSw();
    };
  }, []);

  const install = async () => {
    if (!installEvent) {
      setShowGuide(open => !open);
      return;
    }
    // The browser prompt is single-use and must start inside the click handler.
    setInstallEvent(null);
    try {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
    } catch {
      setShowGuide(true);
    }
  };

  const canShowInstall = home && !installed;
  if (!applyUpdate && !canShowInstall) return null;

  return (
    <aside className={applyUpdate ? 'pwa-banner pwa-banner-update' : 'pwa-banner'} aria-label={t('應用程式安裝與更新')}>
      {applyUpdate && (
        <div className="pwa-banner-actions">
          <span role="status">{t('有新詞庫或新版本可用。')}</span>
          <button type="button" className="primary-button" onClick={applyUpdate}>{t('立即更新')}</button>
        </div>
      )}
      {canShowInstall && (
        <div className="pwa-install">
          <button type="button" className="text-button" onClick={install}
            aria-expanded={installEvent ? undefined : showGuide}
            aria-controls={installEvent ? undefined : 'pwa-install-guide'}>
            {t('安裝／加入主畫面')}
          </button>
          <p id="pwa-install-guide" hidden={!showGuide}>{t(installInstructions(navigator))}</p>
        </div>
      )}
    </aside>
  );
}
