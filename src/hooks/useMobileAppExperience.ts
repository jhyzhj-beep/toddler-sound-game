import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { isNativeAndroidApp } from '../utils/apiUrl';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface UseMobileAppExperienceOptions {
  keepAwake: boolean;
  hasOpenModal: boolean;
  onCloseModal: () => void;
  onBackBlocked?: () => void;
}

export function useMobileAppExperience({
  keepAwake,
  hasOpenModal,
  onCloseModal,
  onBackBlocked,
}: UseMobileAppExperienceOptions) {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      isNativeAndroidApp() ||
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((navigator as unknown as { standalone?: boolean }).standalone)
    );
  });

  const hasOpenModalRef = useRef(hasOpenModal);
  const onCloseModalRef = useRef(onCloseModal);
  const onBackBlockedRef = useRef(onBackBlocked);

  useEffect(() => {
    hasOpenModalRef.current = hasOpenModal;
    onCloseModalRef.current = onCloseModal;
    onBackBlockedRef.current = onBackBlocked;
  }, [hasOpenModal, onCloseModal, onBackBlocked]);

  // Listen for Android Chrome/Edge PWA install prompt
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const promptInstallPwa = useCallback(async (): Promise<boolean> => {
    if (!installPrompt) return false;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallPrompt(null);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [installPrompt]);

  // Keep screen awake during play (Screen Wake Lock API)
  useEffect(() => {
    if (!keepAwake || typeof navigator === 'undefined') return;
    const wakeLockApi = (navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    }).wakeLock;
    if (!wakeLockApi) return;

    let sentinel: { release: () => Promise<void> } | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      try {
        sentinel = await wakeLockApi.request('screen');
      } catch {
        // Ignore wake lock failures (battery saver / unsupported WebView)
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      void sentinel?.release().catch(() => undefined);
    };
  }, [keepAwake]);

  // Guard Android hardware/gesture back button in native APK so toddlers don't exit accidentally
  useEffect(() => {
    if (!isNativeAndroidApp()) return;
    let handle: { remove: () => Promise<void> } | null = null;
    let disposed = false;

    void CapApp.addListener('backButton', () => {
      if (hasOpenModalRef.current) {
        onCloseModalRef.current();
      } else {
        onBackBlockedRef.current?.();
      }
    }).then((listener) => {
      if (disposed) {
        void listener.remove();
      } else {
        handle = listener;
      }
    });

    return () => {
      disposed = true;
      void handle?.remove();
    };
  }, []);

  return {
    canInstallPwa: Boolean(installPrompt) && !isStandalone,
    isStandalone,
    isNativeApp: isNativeAndroidApp(),
    promptInstallPwa,
  };
}
