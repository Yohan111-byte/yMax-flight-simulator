import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Crown,
  Gift,
  Library,
  MessageSquarePlus,
  Music,
  Palette,
  Play,
  Settings,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Star,
  Swords,
  Trophy,
  User,
  X,
} from 'lucide-react';
import type { SuperBricksTab } from './SuperBricksHubViews';

export interface SuperBricksTourStep {
  id: string;
  tab: SuperBricksTab;
  badge: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  accent: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TOUR_STEPS: SuperBricksTourStep[] = [
  {
    id: 'welcome',
    tab: 'home',
    badge: 'Step 1 · Welcome',
    title: 'Welcome to SuperBricks',
    subtitle: '100% audio-clock rhythm arcade synced with your Firebase account',
    description:
      'Play 860+ real songs with falling neon tiles locked 100% to the hardware audio clock. Sign in once with Email/Password or Google to save your progress across SuperBricks, MAGLEV, and yMax flight.',
    highlights: [
      'Real streaming songs with 100% hardware-clock beat & BPM sync',
      'Works on Laptop (V · B · N keys) AND Touchscreen (tap tiles or lanes)',
      'Unified Firebase Sign Up / Log In keeps progress synced across portals',
    ],
    accent: '#ff2a85',
    icon: Music,
  },
  {
    id: 'gameplay_sync',
    tab: 'home',
    badge: 'Step 2 · Core Gameplay',
    title: 'Spring-Damper Receptors & 100% Beat Sync',
    subtitle: 'Scrolling beat barlines, crisp timing windows & live timing gauge',
    description:
      'Every tile, beat barline, and audio pulse runs on the exact Web Audio hardware clock with zero drift. Spring-damper receptor pads give tactile kickback while the live Early / Perfect / Late meter helps you nail 100% on-beat streaks.',
    highlights: [
      'Scrolling quarter-note & measure barlines locked to the real beat',
      'Spring-damper receptor pads with shockwave rings on PERFECT hits',
      'Pick Slow, Medium, or Fast beat density without distorting song tempo',
    ],
    accent: '#00f5d4',
    icon: Sparkles,
  },
  {
    id: 'star_levels',
    tab: 'home',
    badge: 'Step 3 · Levels & Stars',
    title: 'Star Level Progression (10 ★ = +1 Level)',
    subtitle: 'Earn stars every song to climb the 8-tier Level Roadmap',
    description:
      'Every finished song awards 3 Stars for Perfect (85%+), 2 Stars for Mid (60%+), or 1 Star for Clear. Every 10 Stars automatically levels you up and unlocks harder song tiers across the entire catalog.',
    highlights: [
      '3 ★ Perfect · 2 ★ Mid · 1 ★ Clear on every completed run',
      'Live LVL & ★ X/10 progress bar always visible in the top header',
      '8-tier Level Unlock Roadmap right on the Home screen (LVL 1 → LVL 20+)',
    ],
    accent: '#fbbf24',
    icon: Star,
  },
  {
    id: 'library',
    tab: 'library',
    badge: 'Step 4 · Song Library',
    title: '860+ Real Songs, Filters & Playlists',
    subtitle: 'Top 10 hits, genres, favorites, recent plays & smart recommendations',
    description:
      'Browse the complete catalog by genre (Phonk, Pop, EDM, Sad, Happy, K-Pop, Hip-Hop, Rock, Anime), search by title or artist, bookmark Favorites, build custom Playlists, or use Smart Recommendations.',
    highlights: [
      'Instant search across 860+ real songs & Top 10 featured tracks',
      'Sort by Level Progression, Top 10, A–Z, or BPM',
      'Create custom playlists & unlock tracks early with Coins',
    ],
    accent: '#ec4899',
    icon: Library,
  },
  {
    id: 'modes',
    tab: 'modes',
    badge: 'Step 5 · Modes & Modifiers',
    title: '19 Game Modes & 12 Challenge Modifiers',
    subtitle: 'Classic, Arcade, Endless, Zen, Boss Battle, Two Player & more',
    description:
      'Switch between 19 distinct rhythm modes — from stress-free Zen and Practice to Hardcore, Survival, Time Attack, Boss Battle, Split-Screen Two Player, and Rival Ghost Race — then stack any of 12 score-multiplying modifiers.',
    highlights: [
      'Story Mode (5 Chapters) & World Tour (5 Futuristic Worlds)',
      'Boss Battle with live Boss HP bar & Daily / Weekly Tournaments',
      'Modifiers: Reverse Upside-Down, Invisible Tiles, No-Miss, Double-Score & more',
    ],
    accent: '#a855f7',
    icon: Swords,
  },
  {
    id: 'store',
    tab: 'store',
    badge: 'Step 6 · Neon Store',
    title: 'Skins, Stage Themes, Hit FX & Trails',
    subtitle: 'Customize the entire look and feel of your rhythm arena',
    description:
      'Spend Coins and Gems earned from songs and missions to unlock 11 Tile Skins (Holographic, Rainbow Spectrum, Golden Crown, Transparent Glass), 10 Stage Themes, 5 Hit Effects (Fireworks, Shockwave, Plasma Arc), Trails, and Avatar Frames.',
    highlights: [
      '11 Tile Skins & 5 Tile Shapes (Brick, Bevel, Crystal, Capsule, Diamond)',
      '10 Stage Themes including Galaxy, Fire, Ice, Underwater & Dynamic Storm',
      '5 Hit Sound Effects (Synth Crystal, Grand Piano, Phonk Perc, Laser, Chime)',
    ],
    accent: '#38bdf8',
    icon: ShoppingBag,
  },
  {
    id: 'customize',
    tab: 'customize',
    badge: 'Step 7 · Custom Studio',
    title: 'Tile Designer, Background Studio & MP3 Importer',
    subtitle: 'Design your own neon visuals and import your own music',
    description:
      'Use the Custom Tile Editor and Custom Background Designer to craft your own neon palette, build custom note charts, or upload any local MP3/audio file from your device and play it with automatic beat-synced tiles!',
    highlights: [
      'Custom Tile color, border, glow intensity & opacity sliders',
      'Custom Stage Background gradient, grid & particle color editor',
      'Local MP3 / WAV audio importer + Custom Song Chart Creator',
    ],
    accent: '#f472b6',
    icon: Palette,
  },
  {
    id: 'missions',
    tab: 'missions',
    badge: 'Step 8 · Rewards & Missions',
    title: 'Daily Streaks, Spin Wheel, Missions & Cards',
    subtitle: 'Earn bonus Coins, Gems, Lucky Chests & Collectible Cards',
    description:
      'Come back daily to claim 7-Day Streak bonuses, spin the Daily Lucky Wheel, open Lucky Chests, complete Daily & Mystery Missions, and unlock Achievements & genre Collectible Cards.',
    highlights: [
      'Daily Login Streak Calendar & Daily Spin Wheel rewards',
      '4 Daily Missions + Mystery Genre Challenge for bonus Gems',
      'Achievements gallery (including secret achievements) & Collectible Cards',
    ],
    accent: '#fb923c',
    icon: Gift,
  },
  {
    id: 'leaderboard',
    tab: 'leaderboard',
    badge: 'Step 9 · Leaderboards',
    title: 'Global, Level & Seasonal Leaderboards',
    subtitle: 'Track your rank against top rhythm players',
    description:
      'Compare your Level and high scores across Level, Global, Regional, Friends, and Seasonal Championship leaderboards — updated live as you climb in stars and accuracy.',
    highlights: [
      '5 Leaderboard Scopes: Level, Global, Regional, Friends & Seasonal',
      'Automatic live rank highlighting for your signed-in username',
      'Tracks score, player level, accuracy & championship standings',
    ],
    accent: '#facc15',
    icon: Trophy,
  },
  {
    id: 'feedback',
    tab: 'feedback',
    badge: 'Step 10 · Song Requests',
    title: 'Song Request Board & Announcements',
    subtitle: 'Request any song and play it immediately',
    description:
      'Missing your favorite track? Submit any song title and artist in the Song Requests tab — it gets added directly into your playable library so you can jump straight in with real audio resolution!',
    highlights: [
      'Instant Song Request form adds custom real tracks to your library',
      'Live SuperBricks Patch Notes & Season Announcements',
      'Request history saved with your player profile',
    ],
    accent: '#22d3ee',
    icon: MessageSquarePlus,
  },
  {
    id: 'profile',
    tab: 'profile',
    badge: 'Step 11 · Profile & Replays',
    title: 'Player Profile, Badges, Stats & Replays',
    subtitle: 'Customize your avatar, inspect stats & rewatch saved runs',
    description:
      'Personalize your Avatar, Frame, Badge, and Title, review your 7-day accuracy & score chart, and rewatch up to 12 saved gameplay Replays straight on the live canvas.',
    highlights: [
      'Custom Avatar colors, initials, frames, titles & badges',
      'Weekly Performance Analytics (games played, avg accuracy & scores)',
      'Saved Run Replays viewer — replay your best S+ performances anytime',
    ],
    accent: '#c084fc',
    icon: User,
  },
  {
    id: 'settings',
    tab: 'settings',
    badge: 'Step 12 · Settings & Extra Touch Mode',
    title: 'Controls, Extra Touch Mode (XL Tiles) & Accessibility',
    subtitle: 'Fine-tune lanes, tile size, audio offset, haptics & visuals',
    description:
      'Customize everything in Settings: toggle Extra Touch Mode (OFF by default) for wider lanes & XL tiles, pick 3–6 lanes, adjust scroll speed, calibrate audio sync offset, switch Dynamic Song Backgrounds, or enable Colorblind & High-Contrast modes.',
    highlights: [
      'Extra Touch Mode (XL Tiles + wide touch hitboxes, OFF by default)',
      '3, 4, 5, or 6 adjustable lanes + Laptop / Touch / Hybrid control modes',
      'Audio Offset calibration, Volume sliders, Haptics & Colorblind presets',
    ],
    accent: '#00e5ff',
    icon: Settings,
  },
];

interface SuperBricksTourModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateTab: (tab: SuperBricksTab) => void;
  onStartPlaying: () => void;
}

export const SuperBricksTourModal: React.FC<SuperBricksTourModalProps> = ({
  open,
  onClose,
  onNavigateTab,
  onStartPlaying,
}) => {
  const [stepIdx, setStepIdx] = useState(0);

  const step = TOUR_STEPS[stepIdx] || TOUR_STEPS[0];

  useEffect(() => {
    if (!open) return;
    onNavigateTab(step.tab);
  }, [open, step.tab, onNavigateTab]);

  useEffect(() => {
    if (open) {
      setStepIdx(0);
    }
  }, [open]);

  if (!open) return null;

  const Icon = step.icon;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[3px] p-3 sm:p-5">
      <div className="w-full max-w-2xl rounded-2xl border border-white/20 bg-[#0d0520]/96 text-white shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Top Progress Accent Bar */}
        <div className="h-1.5 w-full bg-white/10">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${((stepIdx + 1) / TOUR_STEPS.length) * 100}%`,
              background: `linear-gradient(90deg, #ff2a85, ${step.accent})`,
            }}
          />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10 bg-[#14082c]/90">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center border border-white/20 shrink-0"
              style={{ backgroundColor: `${step.accent}28` }}
            >
              <Icon className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  {step.badge}
                </span>
                <span className="text-[10px] font-mono-num text-slate-400">
                  ({stepIdx + 1} / {TOUR_STEPS.length})
                </span>
              </div>
              <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#00f5d4]" />
                SuperBricks — Full Feature App Tour
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer transition"
            aria-label="Close App Tour"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Content */}
        <div className="p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-black text-white leading-tight">
              {step.title}
            </h2>
            <p className="text-xs sm:text-sm font-semibold mt-1" style={{ color: step.accent }}>
              {step.subtitle}
            </p>
          </div>

          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            {step.description}
          </p>

          <div className="rounded-xl border border-white/12 bg-black/35 p-3.5 space-y-2">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5 text-amber-300" />
              Included Features in This Section
            </div>
            <ul className="space-y-1.5">
              {step.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs text-slate-100">
                  <span
                    className="mt-1 w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: step.accent }}
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Interactive Step Jump Bar (Jump straight to any feature!) */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                title={s.title}
                className={`h-7 min-w-[28px] px-2 rounded-lg text-[11px] font-mono-num font-bold transition cursor-pointer ${
                  idx === stepIdx
                    ? 'bg-gradient-to-r from-[#ff2a85] to-[#00e5ff] text-white shadow-md'
                    : idx < stepIdx
                      ? 'bg-emerald-500/20 border border-emerald-400/35 text-emerald-200'
                      : 'bg-white/8 text-slate-400 hover:bg-white/15 hover:text-white'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-white/10 bg-[#090315]">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition"
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 disabled:opacity-35 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartPlaying();
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#ff2a85] via-[#a855f7] to-[#00e5ff] hover:brightness-110 text-xs font-black text-white flex items-center gap-1.5 shadow-lg cursor-pointer transition"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                Finish &amp; Play Now!
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#ff2a85] to-[#7c3aed] hover:brightness-110 text-xs font-black text-white flex items-center gap-1.5 shadow-lg cursor-pointer transition"
              >
                <span>Next Feature</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
