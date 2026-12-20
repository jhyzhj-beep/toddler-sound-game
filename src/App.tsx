import { useCallback, useEffect, useRef, useState } from 'react';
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
import { loadSettings, saveSettings, type StoredCustomTheme } from './services/storageService';
import { loadCatalog } from './services/catalogService';
import { loadAllEggPhotos } from './services/photoEggService';
import { playTapPop, unlockAudio } from './services/soundEffects';
import { stopSpeaking, unlockSpeech } from './services/speechService';
import { HomeScreen } from './components/HomeScreen';
import { GameScreen } from './components/GameScreen';
import { PhotoEasterEggModal } from './components/PhotoEasterEggModal';
import { ParentDashboard } from './components/ParentDashboard';

export function App() {
  const [screen, setScreen] = useState<'home' | 'game'>('home');
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>('animals');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());

  // Dynamic catalog (built-in + AI-generated custom themes/items)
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

  const reloadCatalog = useCallback(async () => {
    const loaded = await loadCatalog();
    revokeCatalogUrlsRef.current?.();
    revokeCatalogUrlsRef.current = loaded.revokeUrls;
    setThemes(loaded.themes);
    setItems(loaded.items);
    setCustomThemes(loaded.customThemes);
  }, []);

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

  const reloadPhotos = useCallback(async () => {
    const loaded = await loadAllEggPhotos();
    revokeUrlsRef.current?.();
    revokeUrlsRef.current = loaded.revokeLocalUrls;
    setLocalPhotos(loaded.local);
    setBundledPhotos(loaded.bundled);
    photoDeckRef.current.setPhotos(loaded.all);
  }, []);

  useEffect(() => {
    void reloadCatalog();
    void reloadPhotos();
    return () => {
      revokeCatalogUrlsRef.current?.();
      revokeUrlsRef.current?.();
    };
  }, [reloadCatalog, reloadPhotos]);

  const handleChangeSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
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
    setParentOpen(true);
  };

  const totalPhotoCount = localPhotos.length + bundledPhotos.length;

  return (
    <div className="h-full w-full overflow-hidden bg-[#FFF9EC]">
      {screen === 'home' ? (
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
          paused={Boolean(eggModal) || parentOpen}
          onGoHome={() => setScreen('home')}
          onOpenParent={handleOpenParent}
          onTriggerEasterEgg={handleTriggerEasterEgg}
        />
      )}

      {parentOpen && (
        <ParentDashboard
          settings={settings}
          themes={themes}
          items={items}
          customThemes={customThemes}
          localPhotos={localPhotos}
          bundledPhotos={bundledPhotos}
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
