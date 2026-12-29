import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Check,
  Coins,
  Crown,
  Gift,
  Heart,
  Keyboard,
  Lock,
  MessageSquarePlus,
  Music,
  Palette,
  Play,
  Plus,
  RotateCw,
  Settings,
  ShoppingBag,
  Sliders,
  Smartphone,
  Sparkles,
  ThumbsUp,
  Trophy,
  Upload,
  User,
  Users,
  Video,
} from 'lucide-react';
import {
  ChartNote,
  HitSfxId,
  SavedReplay,
  SuperBricksGameMode,
  SuperBricksGenre,
  SuperBricksProfile,
  SuperBricksSong,
  TileShapeId,
} from '../../types/superbricks';
import {
  ACHIEVEMENTS_LIST,
  COLLECTIBLE_CARDS,
  PLAYER_TITLES,
  STORE_CATALOG,
  STORY_CHAPTERS,
  StoreItem,
  computeLevelFromStars,
  computeLevelFromXp,
  getEffectTypeGuard,
  getLeaderboardEntries,
  getSkinTypeGuard,
  getThemeTypeGuard,
  getTodayDateStr,
  getTrailTypeGuard,
} from '../../data/superbricksProgression';
import {
  SUPERBRICKS_GENRES,
  createInstantRequestedSong,
} from '../../data/superbricksSongs';
import { superBricksAudio } from '../../sim/superbricksAudio';
import { getLaptopLaneKeys } from '../../sim/superbricksEngine';

export type SuperBricksTab =
  | 'home'
  | 'library'
  | 'modes'
  | 'store'
  | 'customize'
  | 'missions'
  | 'leaderboard'
  | 'feedback'
  | 'profile'
  | 'settings';

interface HubProps {
  tab: SuperBricksTab;
  profile: SuperBricksProfile;
  allSongs: SuperBricksSong[];
  onUpdateProfile: (updater: (prev: SuperBricksProfile) => SuperBricksProfile) => void;
  onPlaySong: (song: SuperBricksSong, mode?: SuperBricksGameMode) => void;
  onWatchReplay: (replay: SavedReplay) => void;
  onToast: (msg: string) => void;
}

export const SuperBricksHubViews: React.FC<HubProps> = ({
  tab,
  profile,
  allSongs,
  onUpdateProfile,
  onPlaySong,
  onWatchReplay,
  onToast,
}) => {
  const [storeFilter, setStoreFilter] = useState<'all' | StoreItem['kind']>('all');
  const [lbScope, setLbScope] = useState<'level' | 'global' | 'regional' | 'friends' | 'seasonal'>('level');
  const [spinning, setSpinning] = useState(false);

  // Song Request / Feedback Form State
  const [reqTitle, setReqTitle] = useState('');
  const [reqArtist, setReqArtist] = useState('');
  const [reqGenre, setReqGenre] = useState<SuperBricksGenre>('Phonk');
  const [reqMood, setReqMood] = useState('Hype');
  const [reqBpm, setReqBpm] = useState(138);
  const [reqNotes, setReqNotes] = useState('');

  // Custom Song Chart Editor & Legal Local Audio Import State
  const [customTitle, setCustomTitle] = useState('');
  const [customGenre, setCustomGenre] = useState<SuperBricksGenre>('Phonk');
  const [customBpm, setCustomBpm] = useState(132);
  const [editorNotes, setEditorNotes] = useState<ChartNote[]>([
    { id: 1, timeSec: 2.0, durationSec: 0, lane: 0, kind: 'tap', midiNote: 60 },
    { id: 2, timeSec: 2.5, durationSec: 0, lane: 1, kind: 'tap', midiNote: 62 },
    { id: 3, timeSec: 3.0, durationSec: 0.6, lane: 2, kind: 'hold', midiNote: 64 },
    { id: 4, timeSec: 4.0, durationSec: 0, lane: 1, kind: 'tap', midiNote: 67 },
  ]);
  const [importingAudio, setImportingAudio] = useState(false);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);

  // Timing Calibration Interactive Tapper State
  const [calibrating, setCalibrating] = useState(false);
  const [calibSamples, setCalibSamples] = useState<number[]>([]);
  const calibRef = useRef<{ timer: number | null; lastBeatMs: number }>({ timer: null, lastBeatMs: 0 });

  const totalScoreSum = useMemo(
    () => Object.values(profile.songRecords).reduce((a, r) => a + r.bestScore, 0),
    [profile.songRecords]
  );

  const levelInfo = computeLevelFromStars(profile.totalStars || 0);

  const handleBuyStoreItem = (item: StoreItem) => {
    const owned =
      (item.kind === 'skin' && getSkinTypeGuard(item.value) && profile.unlockedSkins.includes(item.value)) ||
      (item.kind === 'theme' && getThemeTypeGuard(item.value) && profile.unlockedThemes.includes(item.value)) ||
      (item.kind === 'effect' && getEffectTypeGuard(item.value) && profile.unlockedEffects.includes(item.value)) ||
      (item.kind === 'trail' && getTrailTypeGuard(item.value) && profile.unlockedTrails.includes(item.value)) ||
      (item.kind === 'frame' && profile.unlockedFrames.includes(item.value));

    if (owned) {
      // Equip immediately!
      onUpdateProfile((p) => ({
        ...p,
        equippedSkin: item.kind === 'skin' && getSkinTypeGuard(item.value) ? item.value : p.equippedSkin,
        equippedTheme: item.kind === 'theme' && getThemeTypeGuard(item.value) ? item.value : p.equippedTheme,
        equippedEffect: item.kind === 'effect' && getEffectTypeGuard(item.value) ? item.value : p.equippedEffect,
        equippedTrail: item.kind === 'trail' && getTrailTypeGuard(item.value) ? item.value : p.equippedTrail,
        avatar: item.kind === 'frame' ? { ...p.avatar, frameId: item.value } : p.avatar,
      }));
      superBricksAudio.playUiClick(820);
      onToast(`Equipped ${item.name}!`);
      return;
    }

    if (profile.coins < item.priceCoins) {
      onToast(`Need ${item.priceCoins.toLocaleString()} coins to unlock ${item.name}. Play songs or claim missions!`);
      return;
    }

    onUpdateProfile((p) => ({
      ...p,
      coins: p.coins - item.priceCoins,
      unlockedSkins:
        item.kind === 'skin' && getSkinTypeGuard(item.value)
          ? [...p.unlockedSkins, item.value]
          : p.unlockedSkins,
      unlockedThemes:
        item.kind === 'theme' && getThemeTypeGuard(item.value)
          ? [...p.unlockedThemes, item.value]
          : p.unlockedThemes,
      unlockedEffects:
        item.kind === 'effect' && getEffectTypeGuard(item.value)
          ? [...p.unlockedEffects, item.value]
          : p.unlockedEffects,
      unlockedTrails:
        item.kind === 'trail' && getTrailTypeGuard(item.value)
          ? [...p.unlockedTrails, item.value]
          : p.unlockedTrails,
      unlockedFrames:
        item.kind === 'frame' ? [...p.unlockedFrames, item.value] : p.unlockedFrames,
      equippedSkin: item.kind === 'skin' && getSkinTypeGuard(item.value) ? item.value : p.equippedSkin,
      equippedTheme: item.kind === 'theme' && getThemeTypeGuard(item.value) ? item.value : p.equippedTheme,
      equippedEffect: item.kind === 'effect' && getEffectTypeGuard(item.value) ? item.value : p.equippedEffect,
      equippedTrail: item.kind === 'trail' && getTrailTypeGuard(item.value) ? item.value : p.equippedTrail,
      avatar: item.kind === 'frame' ? { ...p.avatar, frameId: item.value } : p.avatar,
    }));
    superBricksAudio.playFanfare(true);
    onToast(`Unlocked & equipped ${item.name}!`);
  };

  const handleDailySpin = () => {
    const today = getTodayDateStr();
    if (profile.lastSpinDate === today || spinning) {
      onToast('Daily Spin already claimed today — come back tomorrow!');
      return;
    }
    setSpinning(true);
    superBricksAudio.playUiClick(740);
    window.setTimeout(() => {
      const prizes = [
        { label: '+350 Coins', coins: 350, gems: 0, xp: 80 },
        { label: '+600 Coins & +10 Gems', coins: 600, gems: 10, xp: 150 },
        { label: '+25 Gems Jackpot!', coins: 200, gems: 25, xp: 200 },
        { label: '+900 Coins Super Spin!', coins: 900, gems: 5, xp: 250 },
      ];
      const pick = prizes[Math.floor(Math.random() * prizes.length)];
      onUpdateProfile((p) => ({
        ...p,
        lastSpinDate: today,
        coins: p.coins + pick.coins,
        gems: p.gems + pick.gems,
        xp: p.xp + pick.xp,
      }));
      setSpinning(false);
      superBricksAudio.playFanfare(true);
      onToast(`Daily Spin Wheel Winner: ${pick.label}!`);
    }, 900);
  };

  const handleOpenLuckyChest = () => {
    if (profile.gems < 10) {
      onToast('Need 10 Gems to open a Lucky Reward Chest! Earn gems from songs & missions.');
      return;
    }
    const lockedCards = COLLECTIBLE_CARDS.filter((c) => !profile.collectibleCardIds.includes(c.id));
    const rewardCoins = 250 + Math.floor(Math.random() * 450);
    const cardDrop = lockedCards.length > 0 ? lockedCards[Math.floor(Math.random() * lockedCards.length)] : null;
    onUpdateProfile((p) => ({
      ...p,
      gems: p.gems - 10,
      coins: p.coins + rewardCoins,
      luckyChestsOpened: p.luckyChestsOpened + 1,
      collectibleCardIds: cardDrop ? [...p.collectibleCardIds, cardDrop.id] : p.collectibleCardIds,
    }));
    superBricksAudio.playFanfare(true);
    onToast(
      cardDrop
        ? `Lucky Chest: +${rewardCoins} Coins & Collectible Card "${cardDrop.name}"!`
        : `Lucky Chest: +${rewardCoins} Coins!`
    );
  };

  const handleSubmitSongRequest = (e: React.FormEvent, autoCompose: boolean) => {
    e.preventDefault();
    if (!reqTitle.trim()) {
      onToast('Enter a song title or idea first!');
      return;
    }
    const newSong = autoCompose
      ? createInstantRequestedSong(reqTitle, reqArtist || 'Community Request', reqGenre, reqMood, reqBpm)
      : undefined;

    onUpdateProfile((p) => {
      const ach = new Set(p.unlockedAchievements);
      ach.add('ach_custom_maker');
      return {
        ...p,
        unlockedAchievements: Array.from(ach),
        customSongs: newSong ? [newSong, ...p.customSongs] : p.customSongs,
        songRequests: [
          {
            id: `req_${Date.now()}`,
            title: reqTitle.trim(),
            artist: reqArtist.trim() || 'Community Request',
            genre: reqGenre,
            mood: reqMood.trim() || 'Custom',
            bpm: reqBpm,
            notes: reqNotes.trim() || 'Requested via SuperBricks Feedback Hub',
            votes: 1,
            createdAt: Date.now(),
            composedSongId: newSong?.id,
          },
          ...p.songRequests,
        ],
      };
    });

    setReqTitle('');
    setReqArtist('');
    setReqNotes('');
    superBricksAudio.playFanfare(true);
    if (newSong) {
      onToast(`Requested & Auto-Composed "${newSong.title}"! Ready to play immediately!`);
    } else {
      onToast('Song request & feedback submitted to the community board!');
    }
  };

  const handleImportAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingAudio(true);
    try {
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      const baseSong = createInstantRequestedSong(cleanName, 'Local Audio Import', customGenre, 'Imported', 120);
      const { durationSec, estimatedBpm, notes } = await superBricksAudio.decodeImportedAudioToChart(
        file,
        profile.settings.lanes,
        profile.settings.beatPace,
        baseSong.id
      );
      const importedSong: SuperBricksSong = {
        ...baseSong,
        bpm: estimatedBpm,
        durationSec,
        requiredLevel: 1,
        isCustom: true,
        customNotes: notes,
        customAudioUrl: 'decoded-buffer',
      };
      onUpdateProfile((p) => ({
        ...p,
        customSongs: [importedSong, ...p.customSongs],
      }));
      onToast(`Imported "${cleanName}" (${notes.length} beat-synced tiles)! Launching now...`);
      onPlaySong(importedSong, 'custom_song');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not decode that audio file.');
    } finally {
      setImportingAudio(false);
      e.target.value = '';
    }
  };

  const handleSaveCustomChart = () => {
    const title = customTitle.trim() || `Custom Beat #${profile.customSongs.length + 1}`;
    const base = createInstantRequestedSong(title, profile.playerName, customGenre, 'Custom Chart', customBpm);
    const maxT = Math.max(25, ...editorNotes.map((n) => n.timeSec + n.durationSec + 3));
    const chartSong: SuperBricksSong = {
      ...base,
      durationSec: Math.round(maxT),
      isCustom: true,
      customNotes: [...editorNotes].sort((a, b) => a.timeSec - b.timeSec),
    };
    onUpdateProfile((p) => ({
      ...p,
      customSongs: [chartSong, ...p.customSongs],
      unlockedAchievements: Array.from(new Set([...p.unlockedAchievements, 'ach_custom_maker'])),
    }));
    onToast(`Saved "${title}" to your Custom Songs!`);
    onPlaySong(chartSong, 'custom_song');
  };

  const toggleCalibration = () => {
    if (calibrating) {
      if (calibRef.current.timer) window.clearInterval(calibRef.current.timer);
      calibRef.current.timer = null;
      setCalibrating(false);
      return;
    }
    setCalibSamples([]);
    setCalibrating(true);
    superBricksAudio.ensureContext();
    calibRef.current.lastBeatMs = performance.now();
    superBricksAudio.playUiClick(900);
    calibRef.current.timer = window.setInterval(() => {
      calibRef.current.lastBeatMs = performance.now();
      superBricksAudio.playUiClick(900);
    }, 600);
  };

  const tapCalibration = () => {
    if (!calibrating) return;
    const now = performance.now();
    let delta = now - calibRef.current.lastBeatMs;
    if (delta > 300) delta -= 600;
    const clamped = Math.max(-150, Math.min(150, Math.round(delta)));
    const next = [...calibSamples, clamped].slice(-8);
    setCalibSamples(next);
    const avg = Math.round(next.reduce((a, b) => a + b, 0) / next.length);
    onUpdateProfile((p) => ({
      ...p,
      settings: { ...p.settings, audioOffsetMs: avg },
    }));
  };

  // ==================== STORE TAB ====================
  if (tab === 'store') {
    const filtered = STORE_CATALOG.filter((i) => storeFilter === 'all' || i.kind === storeFilter);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Cosmetic Store</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              100% cosmetic skins, stages, effects & frames earned through gameplay — zero pay-to-win.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-white/[0.04] rounded-lg">
            {(['all', 'skin', 'theme', 'effect', 'trail', 'frame'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setStoreFilter(k)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition cursor-pointer whitespace-nowrap ${
                  storeFilter === k ? 'bg-[#ff2a85] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {k === 'all' ? 'All Packs' : `${k}s`}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const owned =
              (item.kind === 'skin' && getSkinTypeGuard(item.value) && profile.unlockedSkins.includes(item.value)) ||
              (item.kind === 'theme' && getThemeTypeGuard(item.value) && profile.unlockedThemes.includes(item.value)) ||
              (item.kind === 'effect' && getEffectTypeGuard(item.value) && profile.unlockedEffects.includes(item.value)) ||
              (item.kind === 'trail' && getTrailTypeGuard(item.value) && profile.unlockedTrails.includes(item.value)) ||
              (item.kind === 'frame' && profile.unlockedFrames.includes(item.value));

            const equipped =
              (item.kind === 'skin' && profile.equippedSkin === item.value) ||
              (item.kind === 'theme' && profile.equippedTheme === item.value) ||
              (item.kind === 'effect' && profile.equippedEffect === item.value) ||
              (item.kind === 'trail' && profile.equippedTrail === item.value) ||
              (item.kind === 'frame' && profile.avatar.frameId === item.value);

            return (
              <div
                key={item.id}
                className="rounded-xl bg-[#130826] border border-white/10 p-4 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <div
                    className="h-12 w-12 rounded-xl shrink-0 border border-white/25 shadow-lg"
                    style={{
                      background: `linear-gradient(135deg, ${item.previewColor}, #1e0a3c)`,
                    }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs text-slate-400">
                      {item.rarity} · {item.kind}
                    </div>
                    <h3 className="font-display text-base font-bold text-white truncate">
                      {item.name}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => handleBuyStoreItem(item)}
                  className={`w-full py-2.5 px-4 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                    equipped
                      ? 'bg-[#00f5d4]/15 text-[#00f5d4] border border-[#00f5d4]/40'
                      : owned
                        ? 'bg-white/10 hover:bg-white/20 text-white'
                        : 'bg-gradient-to-r from-[#ff2a85] to-[#a855f7] hover:brightness-110 text-white'
                  }`}
                >
                  {equipped ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Equipped
                    </>
                  ) : owned ? (
                    'Equip Cosmetic'
                  ) : (
                    <>
                      <Coins className="w-3.5 h-3.5" />
                      Unlock · {item.priceCoins.toLocaleString()} Coins
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== CUSTOMIZATION STUDIO (TILE EDITOR + BG CREATOR + AVATAR DESIGNER) ====================
  if (tab === 'customize') {
    const shapes: { id: TileShapeId; label: string }[] = [
      { id: 'brick', label: 'Classic Brick' },
      { id: 'bevel', label: 'Neon Bevel' },
      { id: 'crystal', label: 'Prism Crystal' },
      { id: 'capsule_cut', label: 'Smooth Glass' },
      { id: 'diamond_cap', label: 'Octa Cut' },
    ];
    const sfxList: { id: HitSfxId; label: string }[] = [
      { id: 'synth_crystal', label: 'Crystal Synth' },
      { id: 'grand_piano', label: 'Grand Piano' },
      { id: 'phonk_perc', label: 'Phonk Cowbell' },
      { id: 'laser_pop', label: 'Laser Pop' },
      { id: 'arcade_chime', label: 'Arcade Chime' },
    ];

    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Customization Studio</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Design your own tiles, stage backgrounds, avatars, hit effects, trails & sound packs.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Custom Tile Editor */}
          <div className="rounded-xl bg-[#130826] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Custom Tile Editor</h3>
              <button
                onClick={() => {
                  onUpdateProfile((p) => ({ ...p, equippedSkin: 'custom_editor' }));
                  onToast('Equipped your Custom Tile Design!');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#ff2a85] text-white text-xs font-bold cursor-pointer"
              >
                Use Custom Tile
              </button>
            </div>

            {/* Live Tile Preview */}
            <div className="h-24 rounded-xl bg-[#070312] border border-white/10 flex items-center justify-center">
              <div
                className="w-28 h-12 rounded-lg border-2 flex items-center justify-center font-display text-xs font-bold text-white"
                style={{
                  background: `linear-gradient(180deg, ${profile.customTileDesign.primaryColor}, ${profile.customTileDesign.secondaryColor})`,
                  borderColor: profile.customTileDesign.borderColor,
                  opacity: profile.customTileDesign.opacity,
                  boxShadow: `0 0 ${Math.round(profile.customTileDesign.glowIntensity * 26)}px ${profile.customTileDesign.primaryColor}`,
                }}
              >
                SUPERBRICK
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400 block">Primary</span>
                <input
                  type="color"
                  value={profile.customTileDesign.primaryColor}
                  onChange={(e) =>
                    onUpdateProfile((p) => ({
                      ...p,
                      equippedSkin: 'custom_editor',
                      customTileDesign: { ...p.customTileDesign, primaryColor: e.target.value },
                    }))
                  }
                  className="w-full h-9 rounded bg-transparent cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">Secondary</span>
                <input
                  type="color"
                  value={profile.customTileDesign.secondaryColor}
                  onChange={(e) =>
                    onUpdateProfile((p) => ({
                      ...p,
                      equippedSkin: 'custom_editor',
                      customTileDesign: { ...p.customTileDesign, secondaryColor: e.target.value },
                    }))
                  }
                  className="w-full h-9 rounded bg-transparent cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">Border</span>
                <input
                  type="color"
                  value={profile.customTileDesign.borderColor}
                  onChange={(e) =>
                    onUpdateProfile((p) => ({
                      ...p,
                      equippedSkin: 'custom_editor',
                      customTileDesign: { ...p.customTileDesign, borderColor: e.target.value },
                    }))
                  }
                  className="w-full h-9 rounded bg-transparent cursor-pointer"
                />
              </label>
            </div>

            <label className="block text-xs space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Tile Opacity</span>
                <span className="font-mono-num">{Math.round(profile.customTileDesign.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={1}
                step={0.05}
                value={profile.customTileDesign.opacity}
                onChange={(e) =>
                  onUpdateProfile((p) => ({
                    ...p,
                    equippedSkin: 'custom_editor',
                    customTileDesign: { ...p.customTileDesign, opacity: Number(e.target.value) },
                  }))
                }
                className="w-full sim-slider"
              />
            </label>

            <div>
              <div className="text-xs text-slate-400 mb-2">Tile Shape</div>
              <div className="flex flex-wrap gap-1.5">
                {shapes.map((sh) => (
                  <button
                    key={sh.id}
                    onClick={() => onUpdateProfile((p) => ({ ...p, equippedShape: sh.id }))}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      profile.equippedShape === sh.id
                        ? 'bg-[#00e5ff] text-slate-950'
                        : 'bg-white/8 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Background Creator */}
          <div className="rounded-xl bg-[#130826] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Background Creator</h3>
              <button
                onClick={() => {
                  onUpdateProfile((p) => ({ ...p, equippedTheme: 'custom_bg' }));
                  onToast('Equipped Custom Stage Background!');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#00e5ff] text-slate-950 text-xs font-bold cursor-pointer"
              >
                Apply Stage
              </button>
            </div>

            <div
              className="h-24 rounded-xl border border-white/15 flex items-center justify-center text-xs font-semibold text-white/90"
              style={{
                background: `linear-gradient(180deg, ${profile.customBackgroundDesign.topColor}, ${profile.customBackgroundDesign.midColor}, ${profile.customBackgroundDesign.bottomColor})`,
              }}
            >
              Custom Stage Atmosphere
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              {(['topColor', 'midColor', 'bottomColor', 'particleColor'] as const).map((field) => (
                <label key={field} className="space-y-1">
                  <span className="text-slate-400 block capitalize">
                    {field.replace('Color', ' Color')}
                  </span>
                  <input
                    type="color"
                    value={profile.customBackgroundDesign[field]}
                    onChange={(e) =>
                      onUpdateProfile((p) => ({
                        ...p,
                        equippedTheme: 'custom_bg',
                        customBackgroundDesign: {
                          ...p.customBackgroundDesign,
                          [field]: e.target.value,
                        },
                      }))
                    }
                    className="w-full h-9 rounded bg-transparent cursor-pointer"
                  />
                </label>
              ))}
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-2">Hit Sound Effect Pack</div>
              <div className="flex flex-wrap gap-1.5">
                {sfxList.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      onUpdateProfile((p) => ({ ...p, equippedSfx: s.id }));
                      superBricksAudio.playNoteHit(64, 'Happy', s.id, true, 0.25);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      profile.equippedSfx === s.id
                        ? 'bg-[#ff2a85] text-white'
                        : 'bg-white/8 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Avatar Designer */}
          <div className="rounded-xl bg-[#130826] border border-white/10 p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-white">Avatar & Title Designer</h3>
            <div className="flex items-center gap-4">
              <div
                className="h-20 w-20 rounded-2xl flex items-center justify-center font-display text-2xl font-bold text-white border-2 shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${profile.avatar.bgColor}, ${profile.avatar.accentColor})`,
                  borderColor:
                    profile.avatar.frameId === 'frame_gold'
                      ? '#fbbf24'
                      : profile.avatar.frameId === 'frame_prism'
                        ? '#00f5d4'
                        : 'rgba(255,255,255,0.4)',
                }}
              >
                {profile.avatar.symbol}
              </div>
              <div className="flex-1 space-y-2 text-xs">
                <input
                  type="text"
                  maxLength={18}
                  value={profile.playerName}
                  onChange={(e) => onUpdateProfile((p) => ({ ...p, playerName: e.target.value }))}
                  placeholder="Player Name"
                  className="w-full rounded-lg bg-black/40 border border-white/15 px-3 py-2 text-white outline-none focus:border-[#ff2a85]"
                />
                <input
                  type="text"
                  maxLength={3}
                  value={profile.avatar.symbol}
                  onChange={(e) =>
                    onUpdateProfile((p) => ({
                      ...p,
                      avatar: { ...p.avatar, symbol: e.target.value.toUpperCase() || 'SB' },
                    }))
                  }
                  placeholder="Monogram (2-3 chars)"
                  className="w-full rounded-lg bg-black/40 border border-white/15 px-3 py-1.5 text-white outline-none focus:border-[#00e5ff]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400 block">Avatar Color A</span>
                <input
                  type="color"
                  value={profile.avatar.bgColor}
                  onChange={(e) =>
                    onUpdateProfile((p) => ({
                      ...p,
                      avatar: { ...p.avatar, bgColor: e.target.value },
                    }))
                  }
                  className="w-full h-9 rounded cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 block">Avatar Color B</span>
                <input
                  type="color"
                  value={profile.avatar.accentColor}
                  onChange={(e) =>
                    onUpdateProfile((p) => ({
                      ...p,
                      avatar: { ...p.avatar, accentColor: e.target.value },
                    }))
                  }
                  className="w-full h-9 rounded cursor-pointer"
                />
              </label>
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-2">Player Title</div>
              <div className="flex flex-wrap gap-1.5">
                {PLAYER_TITLES.map((t) => (
                  <button
                    key={t}
                    onClick={() => onUpdateProfile((p) => ({ ...p, title: t }))}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      profile.title === t
                        ? 'bg-[#a855f7] text-white'
                        : 'bg-white/8 text-slate-300 hover:text-white'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== MISSIONS, SPIN WHEEL, CHEST, STREAKS & ACHIEVEMENTS ====================
  if (tab === 'missions') {
    const today = getTodayDateStr();
    const spunToday = profile.lastSpinDate === today;

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Daily Spin Wheel & Lucky Reward Chest */}
          <div className="rounded-xl bg-[#130826] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Daily Spin Wheel & Lucky Chest</h3>
              <span className="text-xs text-slate-400">{profile.streakDays}-Day Streak</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={handleDailySpin}
                disabled={spunToday || spinning}
                className="p-4 rounded-xl bg-gradient-to-br from-[#ff2a85]/25 to-[#7c3aed]/25 border border-[#ff2a85]/45 hover:brightness-110 disabled:opacity-55 text-left transition cursor-pointer"
              >
                <RotateCw className={`w-6 h-6 text-[#ff5db1] mb-2 ${spinning ? 'animate-spin' : ''}`} />
                <div className="font-display text-sm font-bold text-white">
                  {spunToday ? 'Daily Spin Claimed' : spinning ? 'Spinning...' : 'Spin Daily Wheel'}
                </div>
                <div className="text-xs text-slate-300 mt-0.5">Win up to 900 Coins & 25 Gems</div>
              </button>

              <button
                onClick={handleOpenLuckyChest}
                className="p-4 rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-600/20 border border-cyan-400/40 hover:brightness-110 text-left transition cursor-pointer"
              >
                <Gift className="w-6 h-6 text-[#00e5ff] mb-2" />
                <div className="font-display text-sm font-bold text-white">Open Lucky Chest</div>
                <div className="text-xs text-slate-300 mt-0.5">Cost: 10 Gems · Coins + Music Card</div>
              </button>
            </div>

            {/* 7-Day Streak & Weekly Reward Calendar */}
            <div>
              <div className="text-xs font-semibold text-slate-300 mb-2">7-Day Streak Reward Calendar</div>
              <div className="grid grid-cols-7 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map((day) => {
                  const claimed = profile.claimedStreakDays.includes(day);
                  const canClaim = !claimed && day <= Math.max(1, profile.streakDays);
                  return (
                    <button
                      key={day}
                      onClick={() => {
                        if (!canClaim) return;
                        onUpdateProfile((p) => ({
                          ...p,
                          claimedStreakDays: [...p.claimedStreakDays, day],
                          coins: p.coins + day * 100,
                          gems: p.gems + (day === 7 ? 20 : 3),
                        }));
                        superBricksAudio.playFanfare(true);
                        onToast(`Claimed Day ${day} Streak Reward: +${day * 100} Coins!`);
                      }}
                      className={`py-2.5 rounded-lg text-center border text-[11px] transition ${
                        claimed
                          ? 'bg-[#00f5d4]/15 border-[#00f5d4]/40 text-[#00f5d4]'
                          : canClaim
                            ? 'bg-[#ff2a85]/25 border-[#ff2a85] text-white cursor-pointer hover:brightness-110'
                            : 'bg-white/[0.03] border-white/10 text-slate-500'
                      }`}
                    >
                      <div className="font-bold">D{day}</div>
                      <div className="font-mono-num text-[10px]">{day * 100}c</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Daily & Mystery Missions */}
          <div className="rounded-xl bg-[#130826] border border-white/10 p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white">Daily & Mystery Missions</h3>
            {profile.missions.map((m) => {
              const done = m.progress >= m.target;
              return (
                <div
                  key={m.id}
                  className="rounded-lg bg-white/[0.03] border border-white/8 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-white">
                      {m.title}
                      {m.isMystery ? ' · Mystery' : ''}
                    </div>
                    <div className="text-xs text-slate-400">{m.description}</div>
                    <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#ff2a85] to-[#00e5ff]"
                        style={{ width: `${Math.min(100, (m.progress / m.target) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <button
                    disabled={!done || m.claimed}
                    onClick={() => {
                      onUpdateProfile((p) => ({
                        ...p,
                        coins: p.coins + m.rewardCoins,
                        gems: p.gems + m.rewardGems,
                        missions: p.missions.map((x) => (x.id === m.id ? { ...x, claimed: true } : x)),
                      }));
                      superBricksAudio.playFanfare(true);
                      onToast(`Claimed ${m.title}: +${m.rewardCoins} Coins & +${m.rewardGems} Gems!`);
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                      m.claimed
                        ? 'bg-white/5 text-slate-500'
                        : done
                          ? 'bg-[#00f5d4] text-slate-950 cursor-pointer'
                          : 'bg-white/8 text-slate-400'
                    }`}
                  >
                    {m.claimed ? 'Claimed' : done ? `Claim +${m.rewardCoins}` : `${m.progress}/${m.target}`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Achievements Showcase (including Secret Achievements) */}
        <div className="rounded-xl bg-[#130826] border border-white/10 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-lg font-bold text-white">Achievements & Secret Trophies</h3>
            <span className="text-xs font-mono-num text-slate-300">
              {profile.unlockedAchievements.length} / {ACHIEVEMENTS_LIST.length} Unlocked
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ACHIEVEMENTS_LIST.map((ach) => {
              const unlocked = profile.unlockedAchievements.includes(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`rounded-xl p-3.5 border ${
                    unlocked
                      ? 'bg-[#ff2a85]/12 border-[#ff2a85]/45'
                      : 'bg-white/[0.02] border-white/8 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">{ach.secret && !unlocked ? 'Secret Achievement' : ach.name}</span>
                    {unlocked ? <Award className="w-4 h-4 text-amber-300" /> : <Lock className="w-3.5 h-3.5 text-slate-500" />}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {ach.secret && !unlocked ? 'Clear a hidden challenge condition to reveal.' : ach.description}
                  </p>
                  <div className="text-[11px] font-mono-num text-[#00f5d4] mt-2">
                    Reward: +{ach.rewardCoins} Coins · +{ach.rewardGems} Gems
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== LEADERBOARDS (LEVEL & SCORE), TOURNAMENT BRACKETS, STORY & MULTIPLAYER ====================
  if (tab === 'leaderboard') {
    const entries = getLeaderboardEntries(lbScope, profile.playerName, totalScoreSum, levelInfo.level);
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Rankings Table */}
          <div className="lg:col-span-2 rounded-xl bg-[#130826] border border-white/10 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Level & Score Leaderboards</h2>
                <p className="text-xs text-slate-400">
                  Climb by Player Level & Total Score as you unlock harder real songs!
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-white/[0.04] rounded-lg overflow-x-auto">
                {(
                  [
                    ['level', 'By Level'],
                    ['global', 'Global'],
                    ['regional', 'Regional'],
                    ['friends', 'Friends'],
                    ['seasonal', 'Seasonal'],
                  ] as const
                ).map(([s, label]) => (
                  <button
                    key={s}
                    onClick={() => setLbScope(s)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      lbScope === s ? 'bg-[#ff2a85] text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-white/8">
              {entries.map((row) => (
                <div
                  key={`${row.name}-${row.rank}`}
                  className={`flex items-center justify-between py-2.5 px-3 rounded-lg text-sm ${
                    row.isSelf ? 'bg-[#ff2a85]/18 text-white font-bold' : 'text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num w-7 text-xs text-amber-300">#{row.rank}</span>
                    <span>{row.name}</span>
                    <span className="text-xs font-mono-num text-[#ff6eb4]">LVL {row.level}</span>
                    <span className="text-xs text-slate-400">{row.country}</span>
                  </div>
                  <div className="flex items-center gap-5 font-mono-num text-xs">
                    <span className="text-[#00f5d4]">{row.accuracy}%</span>
                    <span className="text-white font-bold w-20 text-right">
                      {row.score.toLocaleString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Multiplayer & Weekly Tournament Quick Launch */}
          <div className="rounded-xl bg-[#130826] border border-white/10 p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white">Multiplayer & Tournaments</h3>
            <p className="text-xs text-slate-400">
              Challenge a friend on 1 device in Two-Player split-screen or race AI ghost rivals in the Weekly Bracket.
            </p>
            <button
              onClick={() => onPlaySong(allSongs[0], 'two_player')}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#ff2a85] to-[#a855f7] text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Users className="w-4 h-4" />
              Start Local Two-Player (A·S·D vs V·B·N)
            </button>
            <button
              onClick={() => onPlaySong(allSongs[1] || allSongs[0], 'multiplayer_race')}
              className="w-full py-3 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trophy className="w-4 h-4 text-[#00e5ff]" />
              Enter Multiplayer Ghost Race
            </button>
            <button
              onClick={() => onPlaySong(allSongs[2] || allSongs[0], 'championship')}
              className="w-full py-3 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-amber-300 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Crown className="w-4 h-4" />
              SUPERBRICKS Championship Bracket
            </button>
          </div>
        </div>

        {/* Story Chapters & Unlockable Worlds */}
        <div className="rounded-xl bg-[#130826] border border-white/10 p-5">
          <h3 className="font-display text-lg font-bold text-white mb-3">Story Mode & World Tour</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {STORY_CHAPTERS.map((ch) => {
              const cleared = profile.completedStoryChapters.includes(ch.chapter);
              const unlocked = ch.chapter === 1 || profile.completedStoryChapters.includes(ch.chapter - 1) || profile.unlockedWorlds.includes(ch.worldId);
              const track =
                allSongs.find((s) => s.title.toLowerCase() === ch.songTitle.toLowerCase()) ||
                allSongs[0];
              return (
                <div
                  key={ch.chapter}
                  className={`rounded-xl p-4 border flex flex-col justify-between gap-3 ${
                    cleared
                      ? 'bg-[#00f5d4]/10 border-[#00f5d4]/35'
                      : unlocked
                        ? 'bg-white/[0.04] border-white/12'
                        : 'bg-white/[0.02] border-white/6 opacity-60'
                  }`}
                >
                  <div>
                    <div className="text-[11px] text-[#ff6eb4] font-semibold">
                      World {ch.chapter} · {cleared ? 'Cleared' : unlocked ? 'Open' : 'Locked'}
                    </div>
                    <div className="font-display text-sm font-bold text-white mt-1">{ch.title}</div>
                    <p className="text-xs text-slate-400 mt-1">{ch.desc}</p>
                  </div>
                  <button
                    disabled={!unlocked}
                    onClick={() =>
                      onPlaySong(track, ch.chapter === 3 || ch.chapter === 5 ? 'boss_battle' : 'story')
                    }
                    className="w-full py-2 rounded-lg bg-[#ff2a85] hover:brightness-110 disabled:bg-white/10 text-white text-xs font-bold cursor-pointer"
                  >
                    {cleared ? 'Replay Chapter' : unlocked ? 'Play Chapter' : 'Complete Previous'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== SONG REQUESTS / FEEDBACK HUB + CUSTOM CHART EDITOR + LEGAL AUDIO IMPORT ====================
  if (tab === 'feedback') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Request ANY Song & Feedback Form */}
          <form
            onSubmit={(e) => handleSubmitSongRequest(e, true)}
            className="rounded-xl bg-[#130826] border border-[#ff2a85]/35 p-5 space-y-4"
          >
            <div>
              <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <MessageSquarePlus className="w-5 h-5 text-[#ff5db1]" />
                Song Feedback & Instant Song Request
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Want any song, vibe, Phonk track, Sad piano piece, or Happy banger? Submit feedback OR instantly auto-compose a playable track right into your library!
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-300 block">Song Title / Idea</span>
                <input
                  type="text"
                  required
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                  placeholder="e.g. Midnight Drift Phonk"
                  className="w-full rounded-lg bg-black/45 border border-white/15 px-3 py-2.5 text-white outline-none focus:border-[#ff2a85]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-300 block">Artist / Style Inspiration</span>
                <input
                  type="text"
                  value={reqArtist}
                  onChange={(e) => setReqArtist(e.target.value)}
                  placeholder="e.g. KuroDrift"
                  className="w-full rounded-lg bg-black/45 border border-white/15 px-3 py-2.5 text-white outline-none focus:border-[#ff2a85]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-300 block">Genre</span>
                <select
                  value={reqGenre}
                  onChange={(e) => setReqGenre(e.target.value as SuperBricksGenre)}
                  className="w-full rounded-lg bg-[#0d061c] border border-white/15 px-3 py-2.5 text-white outline-none focus:border-[#ff2a85]"
                >
                  {SUPERBRICKS_GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-300 block">Target BPM ({reqBpm})</span>
                <input
                  type="range"
                  min={70}
                  max={200}
                  value={reqBpm}
                  onChange={(e) => setReqBpm(Number(e.target.value))}
                  className="w-full sim-slider mt-2"
                />
              </label>
            </div>

            <label className="block text-xs space-y-1">
              <span className="text-slate-300 block">Feedback / Rhythm Notes</span>
              <textarea
                rows={2}
                value={reqNotes}
                onChange={(e) => setReqNotes(e.target.value)}
                placeholder="Tell us what kind of drop, melody, mood, or speed you want..."
                className="w-full rounded-lg bg-black/45 border border-white/15 px-3 py-2 text-white outline-none focus:border-[#00e5ff]"
              />
            </label>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#ff2a85] to-[#a855f7] text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Submit & Compose Playable Song Now
              </button>
              <button
                type="button"
                onClick={(e) => handleSubmitSongRequest(e, false)}
                className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs cursor-pointer"
              >
                Feedback Only
              </button>
            </div>
          </form>

          {/* Custom Song Chart Editor & Legal Local Audio Import */}
          <div className="rounded-xl bg-[#130826] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Custom Chart Editor & Audio Import</h2>
                <p className="text-xs text-slate-400">
                  Import legally owned MP3/WAV/OGG files for automatic beat-sync, or build a custom tile chart!
                </p>
              </div>
              <input
                ref={audioFileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleImportAudioFile}
                className="hidden"
              />
              <button
                onClick={() => audioFileInputRef.current?.click()}
                disabled={importingAudio}
                className="px-3.5 py-2 rounded-xl bg-[#00e5ff] text-slate-950 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {importingAudio ? 'Analyzing...' : 'Import Audio'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Custom Track Title"
                className="col-span-2 rounded-lg bg-black/45 border border-white/15 px-3 py-2 text-white outline-none"
              />
              <input
                type="number"
                min={68}
                max={210}
                value={customBpm}
                onChange={(e) => setCustomBpm(Number(e.target.value))}
                className="rounded-lg bg-black/45 border border-white/15 px-3 py-2 text-white font-mono-num outline-none"
              />
            </div>

            <div className="rounded-lg bg-black/40 border border-white/10 p-3 max-h-40 overflow-y-auto space-y-1.5 text-xs">
              {editorNotes.map((n) => (
                <div key={n.id} className="flex items-center justify-between gap-2 bg-white/[0.04] rounded px-2.5 py-1.5">
                  <span className="font-mono-num text-[#00f5d4]">{n.timeSec.toFixed(2)}s</span>
                  <span className="text-white">
                    Lane {n.lane + 1} ({getLaptopLaneKeys(profile.settings.lanes)[n.lane] || n.lane + 1}) · {n.kind}
                  </span>
                  <button
                    onClick={() => setEditorNotes((prev) => prev.filter((x) => x.id !== n.id))}
                    className="text-rose-400 hover:text-rose-300 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  const lastT = editorNotes.length > 0 ? editorNotes[editorNotes.length - 1].timeSec : 1.5;
                  setEditorNotes((prev) => [
                    ...prev,
                    {
                      id: Date.now(),
                      timeSec: Number((lastT + 0.5).toFixed(2)),
                      durationSec: prev.length % 4 === 3 ? 0.5 : 0,
                      lane: prev.length % profile.settings.lanes,
                      kind: prev.length % 4 === 3 ? 'hold' : 'tap',
                      midiNote: 60 + (prev.length % 7) * 2,
                    },
                  ]);
                }}
                className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Beat Note
              </button>
              <button
                onClick={handleSaveCustomChart}
                className="flex-1 py-2 px-4 rounded-lg bg-[#ff2a85] hover:brightness-110 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Save & Play Custom Chart
              </button>
            </div>
          </div>
        </div>

        {/* Community Song Request Board */}
        <div className="rounded-xl bg-[#130826] border border-white/10 p-5">
          <h3 className="font-display text-lg font-bold text-white mb-3">
            Community Song Requests ({profile.songRequests.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {profile.songRequests.map((req) => {
              const composedTrack = req.composedSongId
                ? allSongs.find((s) => s.id === req.composedSongId)
                : undefined;
              return (
                <div
                  key={req.id}
                  className="rounded-xl bg-white/[0.03] border border-white/8 p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold text-white truncate">{req.title}</div>
                    <div className="text-xs text-slate-400">
                      {req.genre} · {req.bpm} BPM · {req.mood}
                    </div>
                    <p className="text-xs text-slate-300 mt-1 line-clamp-1">{req.notes}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {composedTrack && (
                      <button
                        onClick={() => onPlaySong(composedTrack)}
                        className="px-3 py-1.5 rounded-lg bg-[#00f5d4] text-slate-950 font-bold text-xs cursor-pointer"
                      >
                        Play
                      </button>
                    )}
                    <button
                      onClick={() =>
                        onUpdateProfile((p) => ({
                          ...p,
                          songRequests: p.songRequests.map((r) =>
                            r.id === req.id ? { ...r, votes: r.votes + 1 } : r
                          ),
                        }))
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-[#ff2a85]/30 text-xs font-mono-num text-white flex items-center gap-1 cursor-pointer"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      {req.votes}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== PROFILE, STATISTICS DASHBOARD, HEATMAP, CARDS & REPLAYS ====================
  if (tab === 'profile') {
    const perfectRatio =
      profile.totalNotesHit > 0
        ? Math.round((profile.totalPerfects / profile.totalNotesHit) * 100)
        : 0;
    const maxScoreDay = Math.max(1, ...profile.weeklyHistory.map((d) => d.score));

    return (
      <div className="space-y-6">
        <div className="rounded-xl bg-[#130826] border border-white/10 p-6 flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div
              className="h-16 w-16 rounded-2xl flex items-center justify-center font-display text-2xl font-bold text-white border-2 border-[#ff2a85]"
              style={{
                background: `linear-gradient(135deg, ${profile.avatar.bgColor}, ${profile.avatar.accentColor})`,
              }}
            >
              {profile.avatar.symbol}
            </div>
            <div>
              <div className="text-xs text-[#ff6eb4] font-semibold">
                {profile.title} · {profile.isGuest ? 'Local Guest Profile' : 'Synced Account'}
              </div>
              <h2 className="font-display text-2xl font-bold text-white">{profile.playerName}</h2>
              <div className="text-xs text-slate-400 font-mono-num">
                Level {levelInfo.level} · {profile.xp.toLocaleString()} XP · {profile.totalGamesPlayed} Songs Played
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 text-center">
            <div className="rounded-xl bg-white/[0.04] px-4 py-2.5">
              <div className="font-mono-num text-lg font-bold text-white">{profile.bestGlobalCombo}x</div>
              <div className="text-[11px] text-slate-400">Best Combo</div>
            </div>
            <div className="rounded-xl bg-white/[0.04] px-4 py-2.5">
              <div className="font-mono-num text-lg font-bold text-[#00f5d4]">{perfectRatio}%</div>
              <div className="text-[11px] text-slate-400">Perfect Rate</div>
            </div>
            <div className="rounded-xl bg-white/[0.04] px-4 py-2.5">
              <div className="font-mono-num text-lg font-bold text-amber-300">
                {Object.keys(profile.songRecords).length}
              </div>
              <div className="text-[11px] text-slate-400">Songs Cleared</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Weekly Report & Performance Heatmap */}
          <div className="rounded-xl bg-[#130826] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#00e5ff]" />
                Weekly Report & Performance Heatmap
              </h3>
              <span className="text-xs text-slate-400">Last 7 Days</span>
            </div>

            <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
              {profile.weeklyHistory.map((d) => {
                const pct = Math.max(12, Math.round((d.score / maxScoreDay) * 100));
                return (
                  <div key={d.day} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="font-mono-num text-[10px] text-[#00f5d4]">{d.avgAcc}%</span>
                    <div
                      className="w-full rounded-t-md bg-gradient-to-t from-[#ff2a85] to-[#00e5ff]"
                      style={{ height: `${pct}%` }}
                    />
                    <span className="text-[11px] text-slate-400">{d.day}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Collectible Music Cards */}
          <div className="rounded-xl bg-[#130826] border border-white/10 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Collectible Music Cards</h3>
              <span className="text-xs font-mono-num text-slate-400">
                {profile.collectibleCardIds.length}/{COLLECTIBLE_CARDS.length}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {COLLECTIBLE_CARDS.map((card) => {
                const owned = profile.collectibleCardIds.includes(card.id);
                return (
                  <div
                    key={card.id}
                    className={`rounded-xl p-3 border text-xs ${
                      owned ? 'bg-white/[0.05] border-white/20' : 'bg-white/[0.02] border-white/6 opacity-45'
                    }`}
                  >
                    <div
                      className="h-10 rounded-lg mb-2"
                      style={{
                        background: owned
                          ? `linear-gradient(135deg, ${card.accent}, #18082b)`
                          : '#111827',
                      }}
                    />
                    <div className="font-bold text-white truncate">{card.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {card.genre} · {card.rarity}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Saved Gameplay Replays */}
        <div className="rounded-xl bg-[#130826] border border-white/10 p-5">
          <h3 className="font-display text-base font-bold text-white mb-3">Saved Gameplay Replays</h3>
          {profile.replays.length === 0 ? (
            <p className="text-xs text-slate-400">
              Complete any song to automatically record a playable replay here.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {profile.replays.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-xl bg-white/[0.03] border border-white/8 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold text-white truncate">{rep.songTitle}</div>
                    <div className="text-xs font-mono-num text-slate-400">
                      Grade {rep.grade} · {rep.score.toLocaleString()} · {rep.accuracy}% · {rep.maxCombo}x
                    </div>
                  </div>
                  <button
                    onClick={() => onWatchReplay(rep)}
                    className="px-3 py-2 rounded-lg bg-[#00e5ff] text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Video className="w-3.5 h-3.5" />
                    Watch
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== COMPLETE SETTINGS MENU (ALL GAMEPLAY, PACE, BACKGROUNDS, TILES, AUDIO & ACCESSIBILITY) ====================
  if (tab === 'settings') {
    const s = profile.settings;
    const keysPreview = getLaptopLaneKeys(s.lanes);
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Complete Settings Menu</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Customize Beat Pace (Slow / Medium / Fast), Laptop V·B·N & Touch Controls, Tile Size & Speed, Song Backgrounds, Audio Calibration & Accessibility.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Controls, Beat Pace, Lanes, Tile Size & Speed */}
          <div className="rounded-xl bg-[#130826] border border-white/10 p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#ff5db1]" />
              Gameplay, Beat Pace & Tile Settings
            </h3>

            {/* Beat Pace: Slow (Less Beats) / Medium (Med Beats) / Fast (More Beats) */}
            <div>
              <div className="text-xs text-slate-300 mb-2">
                Real-Song Beat Pace (Matches the Real Song&apos;s Beats)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'slow', label: 'Slow', sub: 'Less Beats' },
                    { id: 'medium', label: 'Medium', sub: 'Med Beats' },
                    { id: 'fast', label: 'Fast', sub: 'More Beats' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() =>
                      onUpdateProfile((p) => ({
                        ...p,
                        settings: { ...p.settings, beatPace: opt.id },
                      }))
                    }
                    className={`py-2.5 px-2 rounded-xl border text-center cursor-pointer transition ${
                      s.beatPace === opt.id
                        ? 'bg-[#ff2a85]/25 border-[#ff2a85] text-white'
                        : 'bg-white/[0.03] border-white/10 text-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className="text-[10px] text-slate-300">{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Primary Input Mode */}
            <div>
              <div className="text-xs text-slate-300 mb-2">Primary Input Mode</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'laptop', label: `Laptop (${keysPreview.join('·')})`, icon: Keyboard },
                    { id: 'touch', label: 'Touchscreen Tiles', icon: Smartphone },
                    { id: 'hybrid', label: 'Both Active', icon: Sparkles },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() =>
                      onUpdateProfile((p) => ({
                        ...p,
                        settings: { ...p.settings, controlMode: opt.id },
                      }))
                    }
                    className={`py-2.5 px-2 rounded-xl border text-xs font-bold flex flex-col items-center gap-1 cursor-pointer ${
                      s.controlMode === opt.id
                        ? 'bg-[#ff2a85]/25 border-[#ff2a85] text-white'
                        : 'bg-white/[0.03] border-white/10 text-slate-300'
                    }`}
                  >
                    <opt.icon className="w-4 h-4" />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Adjustable Lanes */}
            <div>
              <div className="text-xs text-slate-300 mb-2">
                Adjustable Lanes — Laptop Keys: <strong className="text-[#00f5d4]">{keysPreview.join(', ')}</strong>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {([3, 4, 5, 6] as const).map((cnt) => (
                  <button
                    key={cnt}
                    onClick={() =>
                      onUpdateProfile((p) => ({
                        ...p,
                        settings: { ...p.settings, lanes: cnt },
                      }))
                    }
                    className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                      s.lanes === cnt
                        ? 'bg-[#00e5ff] text-slate-950'
                        : 'bg-white/8 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    {cnt} Lanes
                  </button>
                ))}
              </div>
            </div>

            {/* Extra Touch Mode Toggle (OFF by default — enables XL Tiles & Wide Touch Hitboxes) */}
            <div className="rounded-xl border border-white/12 bg-white/[0.03] p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[#00f5d4]" />
                  Extra Touch Mode (XL Tiles)
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Wider lanes, XL falling tiles, and generous finger touch hitboxes (OFF by default).
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateProfile((p) => {
                    const nextOn = !p.settings.extraTouchMode;
                    return {
                      ...p,
                      settings: {
                        ...p.settings,
                        extraTouchMode: nextOn,
                        tileSize: nextOn ? 'xl' : 'large',
                        controlMode: nextOn ? 'touch' : 'hybrid',
                      },
                    };
                  })
                }
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition ${
                  s.extraTouchMode
                    ? 'bg-[#00f5d4] text-slate-950 shadow-[0_0_16px_rgba(0,245,212,0.5)]'
                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                }`}
              >
                {s.extraTouchMode ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Tile Size Selector (Medium Rectangles Default!) */}
            <div>
              <div className="text-xs text-slate-300 mb-2">Falling Tile Size (Medium Rectangles Default)</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'normal', label: 'Compact' },
                    { id: 'large', label: 'Medium (Default)' },
                    { id: 'xl', label: 'XL Tiles' },
                  ] as const
                ).map((sz) => (
                  <button
                    key={sz.id}
                    onClick={() =>
                      onUpdateProfile((p) => ({
                        ...p,
                        settings: { ...p.settings, tileSize: sz.id },
                      }))
                    }
                    className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                      s.tileSize === sz.id
                        ? 'bg-[#ff2a85] text-white'
                        : 'bg-white/8 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Falling Tile Speed Slider */}
            <label className="block text-xs space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Falling Tile Scroll Speed</span>
                <span className="font-mono-num text-[#00f5d4]">{s.tileSpeed.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.55}
                max={1.8}
                step={0.05}
                value={s.tileSpeed}
                onChange={(e) =>
                  onUpdateProfile((p) => ({
                    ...p,
                    settings: { ...p.settings, tileSpeed: Number(e.target.value) },
                  }))
                }
                className="w-full sim-slider"
              />
            </label>

            {/* Song Background Theme Picker right in Settings */}
            <div className="rounded-xl bg-black/35 border border-white/10 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Song Stage Background</span>
                <button
                  onClick={() =>
                    onUpdateProfile((p) => ({
                      ...p,
                      settings: { ...p.settings, dynamicSongBackground: !p.settings.dynamicSongBackground },
                    }))
                  }
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    s.dynamicSongBackground
                      ? 'bg-[#00f5d4] text-slate-950'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Auto Change Per Song: {s.dynamicSongBackground ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {profile.unlockedThemes.map((th) => (
                  <button
                    key={th}
                    onClick={() =>
                      onUpdateProfile((p) => ({
                        ...p,
                        equippedTheme: th,
                        settings: { ...p.settings, dynamicSongBackground: false },
                      }))
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                      !s.dynamicSongBackground && profile.equippedTheme === th
                        ? 'bg-[#ff2a85] text-white'
                        : 'bg-white/8 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {th.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Tile Skin & Shape Selectors */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400 block">Equipped Tile Skin</span>
                <select
                  value={profile.equippedSkin}
                  onChange={(e) => {
                    if (getSkinTypeGuard(e.target.value)) {
                      const val = e.target.value;
                      onUpdateProfile((p) => ({ ...p, equippedSkin: val }));
                    }
                  }}
                  className="w-full rounded-lg bg-[#0d061c] border border-white/15 px-3 py-2 text-white capitalize"
                >
                  {profile.unlockedSkins.map((sk) => (
                    <option key={sk} value={sk}>
                      {sk.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400 block">Tile Shape</span>
                <select
                  value={profile.equippedShape}
                  onChange={(e) =>
                    onUpdateProfile((p) => ({
                      ...p,
                      equippedShape: e.target.value as TileShapeId,
                    }))
                  }
                  className="w-full rounded-lg bg-[#0d061c] border border-white/15 px-3 py-2 text-white capitalize"
                >
                  <option value="brick">Classic Brick</option>
                  <option value="bevel">Bevel Neon</option>
                  <option value="crystal">Crystal</option>
                  <option value="capsule_cut">Capsule Cut</option>
                  <option value="diamond_cap">Diamond Cap</option>
                </select>
              </label>
            </div>
          </div>

          {/* Audio, Calibration, Visuals & Accessibility */}
          <div className="rounded-xl bg-[#130826] border border-white/10 p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#00e5ff]" />
              Audio, Calibration, Visuals & Accessibility
            </h3>

            {(
              [
                ['masterVolume', 'Master Volume'],
                ['musicVolume', 'Real Song Music Volume'],
                ['sfxVolume', 'Tactile Tap SFX Volume'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block text-xs space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>{label}</span>
                  <span className="font-mono-num">{Math.round(s[key] * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={s[key]}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onUpdateProfile((p) => ({
                      ...p,
                      settings: { ...p.settings, [key]: val },
                    }));
                  }}
                  className="w-full sim-slider"
                />
              </label>
            ))}

            {/* Interactive Timing Calibration */}
            <div className="rounded-xl bg-black/35 border border-white/10 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Timing Calibration Offset</span>
                <span className="font-mono-num text-[#00f5d4]">{s.audioOffsetMs} ms</span>
              </div>
              <input
                type="range"
                min={-150}
                max={150}
                step={5}
                value={s.audioOffsetMs}
                onChange={(e) =>
                  onUpdateProfile((p) => ({
                    ...p,
                    settings: { ...p.settings, audioOffsetMs: Number(e.target.value) },
                  }))
                }
                className="w-full sim-slider"
              />
              <div className="flex items-center gap-2">
                <button
                  onClick={toggleCalibration}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  {calibrating ? 'Stop Metronome' : 'Start Audio Calibration'}
                </button>
                {calibrating && (
                  <button
                    onClick={tapCalibration}
                    className="flex-1 py-1.5 rounded-lg bg-[#ff2a85] text-white text-xs font-bold cursor-pointer"
                  >
                    TAP ON THE BEEP ({calibSamples.length} taps)
                  </button>
                )}
              </div>
            </div>

            {/* All Feature Toggles */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              {(
                [
                  ['showKeyHints', 'Show V·B·N Key Hints'],
                  ['showVisualizer', 'Music Visualizer'],
                  ['colorSyncBeat', 'Beat Color Sync'],
                  ['dynamicSongBackground', 'Auto Song Backgrounds'],
                  ['menuMusicEnabled', 'Custom Menu Music'],
                  ['hapticsEnabled', 'Haptic Vibration'],
                  ['highContrast', 'High Contrast Mode'],
                  ['reducedMotion', 'Reduced Motion'],
                  ['adaptiveDifficulty', 'Adaptive Difficulty'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() =>
                    onUpdateProfile((p) => ({
                      ...p,
                      settings: { ...p.settings, [key]: !p.settings[key] },
                    }))
                  }
                  className={`py-2 px-3 rounded-lg border text-left font-semibold flex items-center justify-between cursor-pointer ${
                    s[key]
                      ? 'bg-[#00f5d4]/15 border-[#00f5d4]/45 text-white'
                      : 'bg-white/[0.03] border-white/10 text-slate-400'
                  }`}
                >
                  <span className="truncate">{label}</span>
                  <span className="font-mono-num text-[10px]">{s[key] ? 'ON' : 'OFF'}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400 block">Colorblind Mode</span>
                <select
                  value={s.colorblindMode}
                  onChange={(e) =>
                    onUpdateProfile((p) => ({
                      ...p,
                      settings: {
                        ...p.settings,
                        colorblindMode: e.target.value as SuperBricksProfile['settings']['colorblindMode'],
                      },
                    }))
                  }
                  className="w-full rounded-lg bg-[#0d061c] border border-white/15 px-3 py-2 text-white"
                >
                  <option value="none">Standard Neon</option>
                  <option value="deuteranopia">Deuteranopia Safe</option>
                  <option value="protanopia">Protanopia Safe</option>
                  <option value="tritanopia">Tritanopia Safe</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400 block">Screen Orientation</span>
                <select
                  value={s.orientationLock}
                  onChange={(e) =>
                    onUpdateProfile((p) => ({
                      ...p,
                      settings: {
                        ...p.settings,
                        orientationLock: e.target.value as 'auto' | 'portrait' | 'landscape',
                      },
                    }))
                  }
                  className="w-full rounded-lg bg-[#0d061c] border border-white/15 px-3 py-2 text-white"
                >
                  <option value="auto">Auto Responsive</option>
                  <option value="portrait">Portrait Focus</option>
                  <option value="landscape">Landscape Wide</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400 block">Hit Sound Preset</span>
                <select
                  value={profile.equippedSfx}
                  onChange={(e) =>
                    onUpdateProfile((p) => ({
                      ...p,
                      equippedSfx: e.target.value as HitSfxId,
                    }))
                  }
                  className="w-full rounded-lg bg-[#0d061c] border border-white/15 px-3 py-2 text-white"
                >
                  <option value="synth_crystal">Synth Crystal</option>
                  <option value="grand_piano">Grand Piano</option>
                  <option value="phonk_perc">Phonk Perc</option>
                  <option value="laser_pop">Laser Pop</option>
                  <option value="arcade_chime">Arcade Chime</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400 block">Player Profile Name</span>
                <input
                  type="text"
                  value={profile.playerName}
                  onChange={(e) =>
                    onUpdateProfile((p) => ({ ...p, playerName: e.target.value.slice(0, 22) }))
                  }
                  className="w-full rounded-lg bg-[#0d061c] border border-white/15 px-3 py-2 text-white outline-none"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
