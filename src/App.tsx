import { useCallback, useEffect, useRef, useState } from 'react';
import { Monitor } from 'lucide-react';
import {
  GAME_ITEMS,
  THEMES,
  type EasterEggPhoto,
  type GameItem,
  type GameSettings,
  type ThemeId,
  type ThemeMeta,
} from './data/items';
import { createPhotoDeck } from './utils/gameLogic';
import { isNativeAndroidApp } from './utils/apiUrl';
import { loadSettings, saveSettings, type StoredCustomTheme } from './services/storageService';
import { loadCatalog } from './services/catalogService';
import { pullCloudSettings, pushCloudSettings } from './services/aiStudioService';
import { loadAllEggPhotos } from './services/photoEggService';
import { playTapPop, unlockAudio } from './services/soundEffects';
import { stopSpeaking, unlockSpeech } from './services/speechService';
import { useMobileAppExperience } from './hooks/useMobileAppExperience';
import { HomeScreen } from './components/HomeScreen';
import { GameScreen } from './components/GameScreen';
import { PhotoEasterEggModal } from './components/PhotoEasterEggModal';
import { ParentDashboard } from './components/ParentDashboard';
import { DesktopStudioShell } from './components/DesktopStudioShell';

function useIsDesktopWide(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || isNativeAndroidApp()) return false;
    return window.innerWidth >= 1024;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || isNativeAndroidApp()) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export function App() {
  const isDesktopWide = useIsDesktopWide();
  const [forcePlayerView, setForcePlayerView] = useState(false);

  const [screen, setScreen] = useState<'home' | 'game'>('home');
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>('animals');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());

  // Dynamic catalog (built-in + AI/batch custom themes & items)
  const [themes, setThemes] = useState<ThemeMeta[]>(THEMES);
  const [items, setItems] = useState<GameItem[]>(GAME_ITEMS);
  const [customThemes, setCustomThemes] = useState<StoredCustomTheme[]>([]);
  const revokeCatalogUrlsRef = useRef<(() => void) | null>(null);

  // Photo eggs
  const [localPhotos, setLocalPhotos] = useState<EasterEggPhoto[]>([]);
  const [bundledPhotos, setBundledPhotos] = useState<EasterEggPhoto[]>([]);
  const revokeUrlsRef = useRef<(() => void) | null>(null);
  const photoDeckRef = useRef(createPhotoDeck([]));

  const [eggModal, setEggModal] = useState<{
    photo: EasterEggPhoto | null;
    isPreview: boolean;
  } | null>(null);
  const [parentOpen, setParentOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [backNotice, setBackNotice] = useState(false);

  const showDesktopStudio = isDesktopWide && !isNativeAndroidApp() && !forcePlayerView;

  const reloadCatalog = useCallback(async () => {
    const loaded = await loadCatalog();
    revokeCatalogUrlsRef.current?.();
    revokeCatalogUrlsRef.current = loaded.revokeUrls;
    setThemes(loaded.themes);
    setItems(loaded.items);
    setCustomThemes(loaded.customThemes);
  }, []);

  const syncSettingsFromCloud = useCallback(async () => {
    const remote = await pullCloudSettings();
    if (!remote) return;
    setSettings((prev) => {
      const merged: GameSettings = {
        ...prev,
        language: remote.language,
        cardCount: remote.cardCount,
        eggInterval: remote.eggInterval,
        soundEnabled: remote.soundEnabled,
        voiceEnabled: remote.voiceEnabled,
        hintAfterTwoMisses: remote.hintAfterTwoMisses,
        hiddenThemeIds: remote.hiddenThemeIds ?? [],
      };
      saveSettings(merged);
      return merged;
    });
  }, []);

  const syncAllFromCloud = useCallback(async () => {
    setSyncing(true);
    try {
      await Promise.all([syncSettingsFromCloud(), reloadCatalog()]);
    } finally {
      setSyncing(false);
    }
  }, [syncSettingsFromCloud, reloadCatalog]);

  const reloadPhotos = useCallback(async () => {
    const loaded = await loadAllEggPhotos();
    revokeUrlsRef.current?.();
    revokeUrlsRef.current = loaded.revokeLocalUrls;
    setLocalPhotos(loaded.local);
    setBundledPhotos(loaded.bundled);
    photoDeckRef.current.setPhotos(loaded.all);
  }, []);

  useEffect(() => {
    void syncAllFromCloud();
    void reloadPhotos();
    return () => {
      revokeCatalogUrlsRef.current?.();
      revokeUrlsRef.current?.();
    };
  }, [syncAllFromCloud, reloadPhotos]);

  const { canInstallPwa, isStandalone, promptInstallPwa } = useMobileAppExperience({
    keepAwake: screen === 'game',
    hasOpenModal: Boolean(eggModal) || (parentOpen && !showDesktopStudio),
    onCloseModal: () => {
      if (eggModal) {
        stopSpeaking();
        setEggModal(null);
      } else if (parentOpen) {
        stopSpeaking();
        setParentOpen(false);
      }
    },
    onBackBlocked: () => {
      setBackNotice(true);
      window.setTimeout(() => setBackNotice(false), 1800);
    },
  });

  // Ensure selectedTheme always points to a visible theme
  const hiddenSet = new Set(settings.hiddenThemeIds ?? []);
  const candidateVisible = themes.filter(
    (t) => t.id === 'all' || !hiddenSet.has(t.id),
  );
  const visibleThemes =
    candidateVisible.some((t) => t.id !== 'all') ? candidateVisible : themes;

  useEffect(() => {
    if (!visibleThemes.some((t) => t.id === selectedTheme) && visibleThemes[0]) {
      setSelectedTheme(visibleThemes[0].id);
    }
  }, [visibleThemes, selectedTheme]);

  const handleChangeSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    // Sync non-private game settings to Cloudflare KV (photos/recordings/API keys stay local!)
    void pushCloudSettings(next);
  };

  const handleStartGame = () => {
    unlockAudio();
    unlockSpeech();
    playTapPop(settings.soundEnabled);
    setScreen('game');
  };

  const handleTriggerEasterEgg = () => {
    stopSpeaking();
    const nextPhoto = photoDeckRef.current.next();
    setEggModal({ photo: nextPhoto, isPreview: false });
  };

  const handlePreviewEgg = (photo: EasterEggPhoto | null) => {
    unlockAudio();
    stopSpeaking();
    setEggModal({ photo, isPreview: true });
  };

  const handleOpenParent = () => {
    stopSpeaking();
    playTapPop(settings.soundEnabled);
    if (showDesktopStudio) return;
    setParentOpen(true);
  };

  const totalPhotoCount = localPhotos.length + bundledPhotos.length;

  const playerNode =
    screen === 'home' ? (
      <HomeScreen
        themes={visibleThemes}
        items={items}
        selectedTheme={selectedTheme}
        settings={settings}
        photoCount={totalPhotoCount}
        onSelectTheme={(theme) => {
          unlockAudio();
          playTapPop(settings.soundEnabled);
          setSelectedTheme(theme);
        }}
        onStart={handleStartGame}
        onOpenParent={handleOpenParent}
      />
    ) : (
      <GameScreen
        theme={selectedTheme}
        allItems={items}
        settings={settings}
        paused={Boolean(eggModal) || (parentOpen && !showDesktopStudio)}
        onGoHome={() => setScreen('home')}
        onOpenParent={handleOpenParent}
        onTriggerEasterEgg={handleTriggerEasterEgg}
      />
    );

  if (showDesktopStudio) {
    return (
      <div className="h-full w-full overflow-hidden">
        <DesktopStudioShell
          syncing={syncing}
          onSyncNow={() => void syncAllFromCloud()}
          onSwitchToPlayerOnly={() => setForcePlayerView(true)}
          studioContent={
            <ParentDashboard
              embedded
              defaultTab="batch"
              settings={settings}
              themes={themes}
              items={items}
              customThemes={customThemes}
              localPhotos={localPhotos}
              bundledPhotos={bundledPhotos}
              canInstallPwa={canInstallPwa}
              isStandalone={isStandalone}
              onInstallPwa={promptInstallPwa}
              onSyncFromCloud={syncAllFromCloud}
              onChangeSettings={handleChangeSettings}
              onPhotosChanged={reloadPhotos}
              onCatalogChanged={reloadCatalog}
              onPreviewEgg={handlePreviewEgg}
            />
          }
          phonePreviewContent={
            <div className="relative h-full w-full overflow-hidden bg-[#FFF9EC]">
              {playerNode}
              {eggModal && (
                <PhotoEasterEggModal
                  photo={eggModal.photo}
                  settings={settings}
                  isPreview={eggModal.isPreview}
                  onClose={() => {
                    stopSpeaking();
                    setEggModal(null);
                  }}
                />
              )}
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#FFF9EC]">
      {playerNode}

      {/* On desktop when switched to pure preview, provide a subtle button to return to Studio */}
      {isDesktopWide && forcePlayerView && (
        <button
          type="button"
          onClick={() => setForcePlayerView(false)}
          className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-1.5 rounded-full border-2 border-[#E5D3BD] bg-white/95 px-3.5 py-2 text-xs font-black text-[#5C4332] shadow-lg"
        >
          <Monitor className="h-4 w-4 text-[#F59E0B]" />
          <span>返回电脑工作台</span>
        </button>
      )}

      {backNotice && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-10 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#5C4332]/90 px-4 py-1.5 text-xs font-bold text-white shadow-lg"
        >
          已防误触锁定返回键
        </div>
      )}

      {parentOpen && (
        <ParentDashboard
          settings={settings}
          themes={themes}
          items={items}
          customThemes={customThemes}
          localPhotos={localPhotos}
          bundledPhotos={bundledPhotos}
          canInstallPwa={canInstallPwa}
          isStandalone={isStandalone}
          onInstallPwa={promptInstallPwa}
          onSyncFromCloud={syncAllFromCloud}
          onChangeSettings={handleChangeSettings}
          onPhotosChanged={reloadPhotos}
          onCatalogChanged={reloadCatalog}
          onPreviewEgg={handlePreviewEgg}
          onClose={() => setParentOpen(false)}
        />
      )}

      {eggModal && (
        <PhotoEasterEggModal
          photo={eggModal.photo}
          settings={settings}
          isPreview={eggModal.isPreview}
          onClose={() => {
            stopSpeaking();
            setEggModal(null);
          }}
        />
      )}
    </div>
  );
}

export default App;
