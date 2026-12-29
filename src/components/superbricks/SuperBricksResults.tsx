import React, { useState } from 'react';
import {
  Award,
  Coins,
  Gem,
  Library,
  Play,
  RotateCcw,
  Share2,
  Star,
  Trophy,
  Video,
} from 'lucide-react';
import { GameplayRunResult } from '../../types/superbricks';
import { computeLevelFromStars } from '../../data/superbricksProgression';

interface SuperBricksResultsProps {
  result: GameplayRunResult;
  totalStarsAfterRun: number;
  onPlayAgain: () => void;
  onWatchReplay: () => void;
  onBackToLibrary: () => void;
}

export const SuperBricksResults: React.FC<SuperBricksResultsProps> = ({
  result,
  totalStarsAfterRun,
  onPlayAgain,
  onWatchReplay,
  onBackToLibrary,
}) => {
  const [copiedNotice, setCopiedNotice] = useState(false);

  const earnedStars = Math.max(1, Math.min(3, Math.round(result.stars || 1)));
  const prevStars = Math.max(0, totalStarsAfterRun - earnedStars);
  const prevLvl = computeLevelFromStars(prevStars);
  const newLvl = computeLevelFromStars(totalStarsAfterRun);
  const leveledUp = newLvl.level > prevLvl.level;
  const starTierLabel =
    earnedStars === 3 ? 'PERFECT · 3 STARS' : earnedStars === 2 ? 'MID · 2 STARS' : 'CLEAR · 1 STAR';

  const handleShareScoreCard = async () => {
    const text = `SuperBricks Score Card — ${result.song.title} (${result.song.genre}) | ${earnedStars}★ | Level ${newLvl.level} | Score ${result.score.toLocaleString()} | ${result.accuracy}% Accuracy | ${result.maxCombo}x Max Combo`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2600);
    } catch {
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2600);
    }
  };

  // Build 12-bin timing distribution for inline SVG accuracy graph
  const bins = new Array(12).fill(0);
  for (const ms of result.timingHistoryMs) {
    const idx = Math.max(0, Math.min(11, Math.floor(((ms + 240) / 480) * 12)));
    bins[idx]++;
  }
  const maxBin = Math.max(1, ...bins);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06020e]/95 overflow-y-auto p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-[#110624] border border-white/15 p-6 sm:p-8 shadow-[0_0_80px_rgba(255,42,133,0.28)] my-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <div className="text-xs font-semibold text-[#ff6eb4] tracking-wide">
              {starTierLabel} · {result.mode.replace('_', ' ')}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
              {result.song.title}
            </h2>
            <div className="text-xs text-slate-400 mt-0.5">
              {result.song.artist} · {result.song.genre} · {result.song.bpm} BPM
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              {[1, 2, 3].map((s) => (
                <Star
                  key={s}
                  className={`w-8 h-8 transition-transform ${
                    s <= earnedStars
                      ? 'text-amber-300 fill-amber-300 scale-110 drop-shadow-[0_0_12px_rgba(251,191,36,0.75)]'
                      : 'text-slate-700'
                  }`}
                />
              ))}
            </div>
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff2a85] to-[#7c3aed] font-display text-3xl font-bold text-white shadow-lg">
              {result.grade}
            </div>
          </div>
        </div>

        {/* Prominent 10-Stars-Per-Level Progress Bar */}
        <div className="mt-4 rounded-xl bg-gradient-to-r from-[#ff2a85]/16 via-purple-600/18 to-amber-500/15 border border-amber-300/35 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <div className="flex items-center gap-2 text-white">
              <span className="px-2.5 py-1 rounded-lg bg-[#ff2a85] text-white font-display text-sm">
                LEVEL {newLvl.level}
              </span>
              <span className="text-amber-300">
                +{earnedStars} ★ Earned ({starTierLabel})
              </span>
              {leveledUp && (
                <span className="px-2.5 py-0.5 rounded-lg bg-amber-400 text-slate-950 font-extrabold">
                  LEVEL UP!
                </span>
              )}
            </div>
            <span className="font-mono-num text-amber-200">
              {newLvl.starsInLevel} / 10 ★ to Level {newLvl.level + 1} ({newLvl.totalStars} ★ Total)
            </span>
          </div>
          <div className="h-3 rounded-full bg-black/55 overflow-hidden mt-2.5 border border-white/10">
            <div
              className="h-full bg-gradient-to-r from-amber-400 via-[#ff2a85] to-[#00e5ff] transition-all duration-500"
              style={{ width: `${Math.max(6, newLvl.pct)}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-300 mt-1.5">
            Perfect = 3 ★ · Mid = 2 ★ · Bad = 1 ★ · Every 10 ★ = +1 Level (unlocks harder songs!)
          </div>
        </div>

        {/* Score & Personal Best Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
          <div className="rounded-xl bg-white/[0.04] p-3.5">
            <div className="text-xs text-slate-400">Final Score</div>
            <div className="font-mono-num text-xl font-bold text-white mt-1">
              {result.score.toLocaleString()}
            </div>
            <div className="text-[11px] text-[#00f5d4] mt-0.5">
              {result.isNewHighScore
                ? 'New Personal Record!'
                : `Best: ${result.previousBestScore.toLocaleString()}`}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.04] p-3.5">
            <div className="text-xs text-slate-400">Accuracy</div>
            <div className="font-mono-num text-xl font-bold text-[#00f5d4] mt-1">
              {result.accuracy}%
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Precision Scoring</div>
          </div>
          <div className="rounded-xl bg-white/[0.04] p-3.5">
            <div className="text-xs text-slate-400">Max Combo</div>
            <div className="font-mono-num text-xl font-bold text-[#ff5db1] mt-1">
              {result.maxCombo}x
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Peak Streak</div>
          </div>
          <div className="rounded-xl bg-white/[0.04] p-3.5">
            <div className="text-xs text-slate-400">Rewards Earned</div>
            <div className="flex items-center gap-2.5 font-mono-num text-sm font-bold text-amber-300 mt-1.5">
              <span className="inline-flex items-center gap-1">
                <Coins className="w-3.5 h-3.5" />+{result.coinsEarned}
              </span>
              <span className="inline-flex items-center gap-1 text-cyan-300">
                <Gem className="w-3.5 h-3.5" />+{result.gemsEarned}
              </span>
            </div>
            <div className="text-[11px] text-amber-300 mt-0.5">+{earnedStars} ★ toward LVL {newLvl.level + 1}</div>
          </div>
        </div>

        {/* Special Mode Result Banner (Two Player / Race / Boss) */}
        {(result.p2Score !== undefined || result.racePlacement !== undefined || result.bossDefeated) && (
          <div className="mt-4 rounded-xl bg-gradient-to-r from-[#ff2a85]/18 via-purple-500/18 to-cyan-500/18 border border-white/10 px-4 py-2.5 flex items-center justify-between text-xs text-white">
            <span className="flex items-center gap-2 font-semibold">
              <Trophy className="w-4 h-4 text-amber-300" />
              {result.p2Score !== undefined
                ? result.score >= result.p2Score
                  ? `Player 1 Wins! (${result.score.toLocaleString()} vs ${result.p2Score.toLocaleString()})`
                  : `Player 2 Wins! (${result.p2Score.toLocaleString()} vs ${result.score.toLocaleString()})`
                : result.racePlacement !== undefined
                  ? `Multiplayer Race Finish: #${result.racePlacement} Place`
                  : `Boss Defeated: ${result.song.bossName || 'Neon Guardian'} Cleared!`}
            </span>
            <Award className="w-4 h-4 text-[#00f5d4]" />
          </div>
        )}

        {/* Judgment Breakdown + Timing Offset Graph */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-4 space-y-2 text-xs">
            <div className="font-semibold text-slate-200 mb-2">Judgment Breakdown</div>
            <div className="flex justify-between">
              <span className="text-[#00f5d4] font-semibold">Perfect</span>
              <span className="font-mono-num text-white">{result.perfectCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sky-400 font-semibold">Great</span>
              <span className="font-mono-num text-white">{result.greatCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-300 font-semibold">Good</span>
              <span className="font-mono-num text-white">{result.goodCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-rose-400 font-semibold">Miss</span>
              <span className="font-mono-num text-white">{result.missCount}</span>
            </div>
          </div>

          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-4">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-semibold text-slate-200">Timing Accuracy Graph</span>
              <span className="text-[11px] text-slate-400">Early · Exact · Late</span>
            </div>
            <svg viewBox="0 0 240 84" className="w-full h-20">
              {bins.map((cnt, i) => {
                const bh = Math.max(4, (cnt / maxBin) * 68);
                const isCenter = i === 5 || i === 6;
                return (
                  <rect
                    key={i}
                    x={i * 20 + 3}
                    y={76 - bh}
                    width={14}
                    height={bh}
                    rx={3}
                    fill={isCenter ? '#00f5d4' : i >= 3 && i <= 8 ? '#a855f7' : '#ff2a85'}
                    opacity={cnt === 0 ? 0.2 : 0.92}
                  />
                );
              })}
            </svg>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <button
            onClick={onPlayAgain}
            className="flex-1 min-w-[140px] py-3 px-4 rounded-xl bg-gradient-to-r from-[#ff2a85] to-[#a855f7] hover:brightness-110 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>
          <button
            onClick={onWatchReplay}
            className="py-3 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
          >
            <Video className="w-4 h-4 text-[#00e5ff]" />
            Watch Replay
          </button>
          <button
            onClick={handleShareScoreCard}
            className="py-3 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-4 h-4 text-[#ff6eb4]" />
            {copiedNotice ? 'Card Copied!' : 'Share Score'}
          </button>
          <button
            onClick={onBackToLibrary}
            className="py-3 px-4 rounded-xl bg-white/5 hover:bg-white/12 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
          >
            <Library className="w-4 h-4" />
            Library
          </button>
        </div>
      </div>
    </div>
  );
};
