import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Download,
  Gift,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  Unlock,
  UserCheck,
  UserMinus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface AdminStats {
  playingCount: number;
  signedInCount: number;
  signedInInactiveCount: number;
  totalAccountsCount: number;
  suspendedCount: number;
}

interface AdminSystemStats {
  uptimeSec: number;
  memoryMb: number;
  wsConnections: number;
  activeSessions: number;
  ymaxProfiles: number;
  maglevProfiles?: number;
  totalMaglevJourneys?: number;
  totalMaglevKm?: number;
  topMaglevSpeedKmh?: number;
  totalLandingsAll: number;
  totalFlightHoursAll: number;
  blockedCount: number;
  mutedCount: number;
  chatCount: number;
  activeRoomsCount: number;
}

interface AdminUserRow {
  id: string;
  username: string;
  callsign: string;
  signedIn: boolean;
  isPlaying: boolean;
  suspended: boolean;
  blocked?: boolean;
  muted?: boolean;
  verified?: boolean;
  warnings?: number;
  status: 'PLAYING' | 'SIGNED_IN_INACTIVE' | 'SIGNED_OUT' | 'SUSPENDED';
  aircraftId: string;
  phase: string;
  lastPortal?: string;
  maglevLevel?: number;
  maglevXp?: number;
  maglevTrainsCount?: number;
  maglevTopSpeedKmh?: number;
  lastActiveAt: number;
  createdAt: string;
}

interface BlockedEntry {
  target: string;
  reason: string;
  addedAt: number;
}

interface ChatRow {
  id: string;
  timestamp: string;
  channel: string;
  username: string;
  callsign: string;
  text: string;
}

interface AuditEntry {
  id: string;
  at: number;
  action: string;
  detail: string;
}

interface AdminGlobalControls {
  broadcastBanner: { text: string; level: 'info' | 'event' | 'alert'; updatedAt: number } | null;
  maintenanceMode: boolean;
  doubleRewards: boolean;
  freeEarlyUnlocks: boolean;
  globalScoreMult: number;
  godModeShield: boolean;
  chatLocked: boolean;
  slowModeSec: number;
  profanityFilter: boolean;
  vipSpotlightText: string;
}

export interface LocalGiftPayload {
  ymaxCash?: number;
  ymaxXp?: number;
  maglevXp?: number;
  maglevUnlockAll?: boolean;
}

interface AdminPanelModalProps {
  open: boolean;
  activePortal?: 'portal' | 'maglev' | 'flight';
  onClose: () => void;
  onUnlockAllYmax?: () => void;
  onUnlockAllMaglev?: () => void;
  onAdminUnlocked?: () => void;
  wipGateLocked?: boolean;
  onToggleWipGate?: (locked: boolean) => void;
  onGiftLocal?: (payload: LocalGiftPayload) => void;
  onAfterGlobalWipe?: (newEpoch?: string) => void;
}

type AdminTab = 'stats' | 'players' | 'gifts' | 'chat' | 'controls' | 'audit';

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0 ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  open,
  activePortal = 'portal',
  onClose,
  onUnlockAllYmax,
  onUnlockAllMaglev,
  onAdminUnlocked,
  wipGateLocked = false,
  onToggleWipGate,
  onGiftLocal,
  onAfterGlobalWipe,
}) => {
  // 2-Step PIN Verification Auth State (kept strictly in memory)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('stats');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [sysStats, setSysStats] = useState<AdminSystemStats | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [blockedList, setBlockedList] = useState<BlockedEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatRow[]>([]);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [controls, setControls] = useState<AdminGlobalControls | null>(null);

  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmWipeAll, setConfirmWipeAll] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [blockTargetInput, setBlockTargetInput] = useState('');
  const [blockReasonInput, setBlockReasonInput] = useState('');
  const [giftTarget, setGiftTarget] = useState<string>('LOCAL');
  const [giftYmaxCash, setGiftYmaxCash] = useState('10000');
  const [giftYmaxXp, setGiftYmaxXp] = useState('5000');
  const [giftMaglevXp, setGiftMaglevXp] = useState('2500');
  const [chatInput, setChatInput] = useState('');
  const [chatChannel, setChatChannel] = useState<'GLOBAL' | 'SERVER' | 'ATC' | 'SYSTEM'>('GLOBAL');
  const [broadcastInput, setBroadcastInput] = useState('');
  const [broadcastLevel, setBroadcastLevel] = useState<'info' | 'event' | 'alert'>('event');
  const [auditFilter, setAuditFilter] = useState('');

  const fetchOverview = useCallback(async (token: string) => {
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        setAuthError('Session expired. Please enter your 6-digit PIN again.');
        return;
      }
      const data = await res.json();
      if (data.stats) setStats(data.stats);
      if (data.systemStats) setSysStats(data.systemStats);
      if (Array.isArray(data.users)) setUsers(data.users);
      if (Array.isArray(data.blockedList)) setBlockedList(data.blockedList);
      if (Array.isArray(data.chatMessages)) setChatMessages(data.chatMessages);
      if (Array.isArray(data.auditLog)) setAuditLog(data.auditLog);
      if (data.adminControls) setControls(data.adminControls);
    } catch {
      // ignore transient poll errors
    }
  }, []);

  // Always lock admin session when closed so Ctrl+Alt+X NEVER opens unlocked by default
  useEffect(() => {
    if (!open) {
      if (adminToken) {
        fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        }).catch(() => {});
        setAdminToken(null);
      }
      setPinInput('');
      setAuthError(null);
      setFeedback(null);
      return;
    }
    if (!adminToken) return;
    let active = true;
    void fetchOverview(adminToken);
    const timer = window.setInterval(() => {
      if (active) void fetchOverview(adminToken);
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [open, adminToken, fetchOverview]);

  if (!open) return null;

  const handlePinVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim().length !== 6) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/verify-2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinInput.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Incorrect 6-digit verification PIN.');
        return;
      }
      setAdminToken(data.token);
      setPinInput('');
      onAdminUnlocked?.();
      onUnlockAllYmax?.();
      onUnlockAllMaglev?.();
      setFeedback(
        'Access verified — preview gate unlocked and all aircraft, trains & routes enabled across yMax.'
      );
    } catch {
      setAuthError('Unable to reach server for PIN verification.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminLogout = async () => {
    if (adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    setAdminToken(null);
    setPinInput('');
  };

  const postAdmin = async (url: string, body: Record<string, unknown>, successMsg?: string) => {
    if (!adminToken) return null;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setAdminToken(null);
        setAuthError('Admin session expired.');
        return null;
      }
      if (!res.ok) {
        setFeedback(data.error || 'Admin action failed.');
        return null;
      }
      if (successMsg) setFeedback(successMsg);
      await fetchOverview(adminToken);
      return data;
    } catch {
      setFeedback('Network error contacting admin API.');
      return null;
    }
  };

  const handleWipeAllUsers = async () => {
    const res = await postAdmin(
      '/api/admin/wipe-all-users',
      {},
      'All user accounts, sessions & saves wiped. Everyone has been signed out.'
    );
    if (res) {
      setConfirmWipeAll(false);
      onAfterGlobalWipe?.(res.resetEpoch);
    }
  };

  const handleUserAction = async (
    user: AdminUserRow,
    action: 'ban' | 'unban' | 'block' | 'unblock' | 'kick' | 'force_signout' | 'mute' | 'unmute' | 'verify' | 'unverify'
  ) => {
    setActionBusyId(user.id);
    await postAdmin(
      `/api/admin/users/${encodeURIComponent(user.id)}/action`,
      { action },
      `Action "${action.toUpperCase()}" applied to ${user.username}.`
    );
    setActionBusyId(null);
  };

  const handleDeleteUser = async (user: AdminUserRow) => {
    if (!adminToken) return;
    setActionBusyId(user.id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        setConfirmDeleteId(null);
        setFeedback(`Deleted account ${user.username} permanently.`);
        await fetchOverview(adminToken);
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSendGift = async (override?: {
    ymaxCash?: number;
    ymaxXp?: number;
    ymaxUnlockAll?: boolean;
    maglevXp?: number;
    maglevUnlockAll?: boolean;
  }) => {
    const payload = {
      ymaxCash: override?.ymaxCash ?? Math.max(0, Number(giftYmaxCash) || 0),
      ymaxXp: override?.ymaxXp ?? Math.max(0, Number(giftYmaxXp) || 0),
      ymaxUnlockAll: Boolean(override?.ymaxUnlockAll),
      maglevXp: override?.maglevXp ?? Math.max(0, Number(giftMaglevXp) || 0),
      maglevUnlockAll: Boolean(override?.maglevUnlockAll),
    };

    if (giftTarget === 'LOCAL' || giftTarget === 'ALL') {
      if (payload.ymaxUnlockAll) onUnlockAllYmax?.();
      if (payload.maglevUnlockAll) onUnlockAllMaglev?.();
      onGiftLocal?.({
        ymaxCash: payload.ymaxCash,
        ymaxXp: payload.ymaxXp,
        maglevXp: payload.maglevXp,
        maglevUnlockAll: payload.maglevUnlockAll,
      });
    }

    if (giftTarget !== 'LOCAL') {
      await postAdmin(
        '/api/admin/gift',
        { targetUserId: giftTarget, ...payload },
        `Gift delivered to ${giftTarget === 'ALL' ? 'ALL accounts' : 'selected player'}!`
      );
    } else {
      setFeedback('Gift applied to your local MAGLEV & yMax flight profiles.');
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.callsign.toLowerCase().includes(q) ||
      u.status.toLowerCase().includes(q)
    );
  });

  const filteredAudit = auditLog.filter((a) => {
    const q = auditFilter.trim().toLowerCase();
    if (!q) return true;
    return a.action.toLowerCase().includes(q) || a.detail.toLowerCase().includes(q);
  });

  const portalLabel =
    activePortal === 'maglev'
      ? 'MAGLEV'
      : activePortal === 'flight'
      ? 'yMax flight'
      : 'YMAX Portal';

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-[#0f1722]/70 p-3 sm:p-5">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-xl border border-[#c5ced6] dark:border-[#2a3441] bg-[#f7f9fb] dark:bg-[#121821] shadow-2xl overflow-hidden text-[#1f262d] dark:text-[#eef2f6]">
        {/* TOP HEADER */}
        <div className="shrink-0 flex items-center justify-between gap-2 border-b border-[#d0d8df] dark:border-[#26303d] bg-[#eef2f5] dark:bg-[#161e29] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#3b82b6] text-white flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold tracking-tight">
                  yMax Admin Control
                </h2>
                <span className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#3b82b6] dark:text-[#7fb8e8]">
                  · {portalLabel}
                </span>
              </div>
              <p className="text-[11px] text-[#55616d] dark:text-[#8f9cab]">
                Verified Administration · Launch Gate &amp; Fleet Access
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {adminToken && (
              <>
                <button
                  type="button"
                  onClick={() => void fetchOverview(adminToken)}
                  className="rounded-lg border border-[#c5ced6] dark:border-[#2e3947] bg-white dark:bg-[#1a2431] p-2 text-[#47535f] dark:text-[#b4c0cc] hover:border-[#3b82b6] cursor-pointer"
                  title="Refresh"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleAdminLogout()}
                  className="flex items-center gap-1.5 rounded-lg border border-[#c5ced6] dark:border-[#2e3947] bg-white dark:bg-[#1a2431] px-3 py-1.5 text-xs font-semibold text-[#2d3640] dark:text-[#d8e0e8] hover:border-rose-500 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-[#55616d] dark:text-[#98a6b4] hover:bg-[#dfe6ec] dark:hover:bg-[#1e2836] cursor-pointer"
              aria-label="Close admin panel"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 2-STEP PIN VERIFICATION GATE (No Password) */}
        {!adminToken ? (
          <div className="flex-1 flex items-center justify-center p-6 sm:p-10 bg-[#e7edf2] dark:bg-[#0e141c]">
            <div className="w-full max-w-md rounded-xl border border-[#c5ced6] dark:border-[#2a3441] bg-white dark:bg-[#141c27] p-6 space-y-5">
              <div className="flex items-center gap-3 pb-4 border-b border-[#dde3e9] dark:border-[#242e3b]">
                <div className="w-10 h-10 rounded-lg bg-[#e8f1f8] dark:bg-[#1a2c3d] text-[#3b82b6] dark:text-[#7fb8e8] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-[#3b82b6] dark:text-[#7fb8e8]">
                    Admin Verification
                  </div>
                  <h3 className="font-display text-lg font-bold tracking-tight">
                    Enter 6-Digit PIN
                  </h3>
                </div>
              </div>

              <form onSubmit={(e) => void handlePinVerify(e)} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#3c4652] dark:text-[#b4c0cc] mb-1.5">
                    Security PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    required
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full rounded-lg border border-[#c0cad3] dark:border-[#303b4a] bg-[#f6f8fa] dark:bg-[#0d131b] px-4 py-3 text-center font-mono-num text-xl font-bold tracking-[0.35em] text-[#1f262d] dark:text-white focus:outline-none focus:border-[#3b82b6]"
                  />
                </div>

                <p className="text-xs text-[#596572] dark:text-[#8f9cab] leading-relaxed">
                  Entering your admin PIN bypasses the development screen and unlocks all aircraft,
                  trains, and controls.
                </p>

                {authError && (
                  <div className="rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-200">
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authBusy || pinInput.length !== 6}
                  className="w-full rounded-lg bg-[#2f363e] dark:bg-[#3b82b6] hover:bg-[#1f262d] dark:hover:bg-[#3171a0] disabled:opacity-55 py-3 text-sm font-bold text-white cursor-pointer transition-colors"
                >
                  {authBusy ? 'Verifying...' : 'Verify & Enter yMax'}
                </button>
              </form>
            </div>
          </div>
        ) : (
          <>
            {/* NAVIGATION TABS */}
            <div className="shrink-0 flex items-center gap-1 overflow-x-auto border-b border-[var(--ymx-border)] bg-[var(--ymx-surface-muted)] px-4 py-2">
              {(
                [
                  { id: 'stats', label: 'Usage Stats', icon: Activity },
                  { id: 'players', label: `Players & Wipe (${users.length})`, icon: Users },
                  { id: 'gifts', label: 'Gifts & Unlocks', icon: Gift },
                  { id: 'chat', label: 'Chat & Broadcast', icon: MessageSquare },
                  { id: 'controls', label: 'Live Controls', icon: Sliders },
                  { id: 'audit', label: `Audit (${auditLog.length})`, icon: ShieldAlert },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`shrink-0 flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'border-[var(--ymx-accent)] bg-[var(--ymx-accent)] text-white'
                        : 'border-transparent text-[var(--ymx-ink-muted)] hover:border-[var(--ymx-border)] hover:bg-[var(--ymx-surface)] hover:text-[var(--ymx-ink)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-[var(--ymx-bg)]">
              {feedback && (
                <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--ymx-accent)]/40 bg-[var(--ymx-accent-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--ymx-accent-strong)]">
                  <span>{feedback}</span>
                  <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer hover:opacity-75">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* TAB 1: USAGE STATS */}
              {tab === 'stats' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="ymx-card p-4">
                      <div className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Live Playing
                      </div>
                      <div className="mt-1 font-mono-num text-3xl font-bold tabular-nums text-[var(--ymx-ink)]">
                        {stats?.playingCount ?? 0}
                      </div>
                    </div>
                    <div className="ymx-card p-4">
                      <div className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[var(--ymx-accent-strong)]">
                        Signed In
                      </div>
                      <div className="mt-1 font-mono-num text-3xl font-bold tabular-nums text-[var(--ymx-ink)]">
                        {stats?.signedInCount ?? 0}
                      </div>
                    </div>
                    <div className="ymx-card p-4">
                      <div className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[var(--ymx-ink-muted)]">
                        Total Accounts
                      </div>
                      <div className="mt-1 font-mono-num text-3xl font-bold tabular-nums text-[var(--ymx-ink)]">
                        {stats?.totalAccountsCount ?? 0}
                      </div>
                    </div>
                    <div className="ymx-card p-4">
                      <div className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                        Suspended
                      </div>
                      <div className="mt-1 font-mono-num text-3xl font-bold tabular-nums text-[var(--ymx-ink)]">
                        {stats?.suspendedCount ?? 0}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="ymx-card p-4 space-y-1.5 text-xs tabular-nums">
                      <div className="font-mono-num text-[11px] font-semibold text-[var(--ymx-accent-strong)] uppercase tracking-wider pb-1 border-b border-[var(--ymx-border)]">
                        MAGLEV Telemetry
                      </div>
                      <div>Profiles: {sysStats?.maglevProfiles ?? 0}</div>
                      <div>Journeys Completed: {sysStats?.totalMaglevJourneys ?? 0}</div>
                      <div>Total Distance: {sysStats?.totalMaglevKm ?? 0} km</div>
                      <div>Top Speed: {sysStats?.topMaglevSpeedKmh ?? 0} km/h</div>
                    </div>
                    <div className="ymx-card p-4 space-y-1.5 text-xs tabular-nums">
                      <div className="font-mono-num text-[11px] font-semibold text-[var(--ymx-accent-strong)] uppercase tracking-wider pb-1 border-b border-[var(--ymx-border)]">
                        yMax flight &amp; Server
                      </div>
                      <div>Pilot Profiles: {sysStats?.ymaxProfiles ?? 0}</div>
                      <div>Total Landings: {sysStats?.totalLandingsAll ?? 0}</div>
                      <div>Flight Hours: {sysStats?.totalFlightHoursAll ?? 0}h</div>
                      <div>
                        Server Uptime: {formatUptime(sysStats?.uptimeSec ?? 0)} · {sysStats?.memoryMb ?? 0} MB
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: PLAYERS & GLOBAL WIPE */}
              {tab === 'players' && (
                <div className="space-y-4">
                  {/* EMERGENCY FULL USER WIPE */}
                  <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-rose-800 dark:text-rose-300">
                        <AlertTriangle className="w-4 h-4" />
                        <span>Reset Portal Users &amp; Force Sign Out Everyone</span>
                      </div>
                      <p className="text-xs text-rose-800/80 dark:text-rose-200/80 mt-0.5">
                        Deletes all user accounts, sessions, and saved progress. Everyone will need
                        to sign up again with Email or Google.
                      </p>
                    </div>
                    {!confirmWipeAll ? (
                      <button
                        type="button"
                        onClick={() => setConfirmWipeAll(true)}
                        className="ymx-btn-danger px-4 py-2 text-xs"
                      >
                        Wipe All Users
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleWipeAllUsers()}
                          className="ymx-btn-danger px-4 py-2 text-xs"
                        >
                          Confirm Wipe Now
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmWipeAll(false)}
                          className="ymx-btn-secondary px-3 py-2 text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search players by username, callsign, or status..."
                    className="ymx-input w-full px-4 py-2.5 text-xs"
                  />

                  {filteredUsers.length === 0 ? (
                    <div className="ymx-card border-dashed p-8 text-center text-xs text-[var(--ymx-ink-muted)]">
                      No registered user accounts.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredUsers.map((u) => (
                        <div
                          key={u.id}
                          className="ymx-card p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-bold flex items-center gap-2 text-[var(--ymx-ink)]">
                              <span>{u.username}</span>
                              <span className="font-mono-num text-[11px] text-[var(--ymx-ink-muted)]">
                                ({u.callsign})
                              </span>
                              <span className="rounded-sm border border-[var(--ymx-border)] bg-[var(--ymx-surface-muted)] px-1.5 py-0.5 font-mono-num text-[10px] font-semibold uppercase">
                                {u.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--ymx-ink-muted)] mt-0.5">
                              MAGLEV LVL {u.maglevLevel ?? 1} · {u.aircraftId}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={actionBusyId === u.id}
                              onClick={() => void handleUserAction(u, u.suspended ? 'unban' : 'ban')}
                              className="ymx-btn-secondary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                            >
                              {u.suspended ? <Unlock className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                              <span>{u.suspended ? 'Unban' : 'Ban'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={actionBusyId === u.id}
                              onClick={() => void handleUserAction(u, 'force_signout')}
                              className="ymx-btn-secondary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                            >
                              <LogOut className="w-3 h-3" />
                              <span>Sign Out</span>
                            </button>
                            <button
                              type="button"
                              disabled={actionBusyId === u.id}
                              onClick={() => void handleUserAction(u, u.muted ? 'unmute' : 'mute')}
                              className="ymx-btn-secondary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                            >
                              {u.muted ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                              <span>{u.muted ? 'Unmute' : 'Mute'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={actionBusyId === u.id}
                              onClick={() => void handleUserAction(u, u.verified ? 'unverify' : 'verify')}
                              className="ymx-btn-secondary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>{u.verified ? 'Unverify' : 'Verify'}</span>
                            </button>
                            {confirmDeleteId === u.id ? (
                              <button
                                type="button"
                                onClick={() => void handleDeleteUser(u)}
                                className="ymx-btn-danger px-2.5 py-1 text-[11px]"
                              >
                                Confirm Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(u.id)}
                                className="rounded-md border border-rose-300 dark:border-rose-700 bg-[var(--ymx-surface)] px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Blocklist */}
                  <div className="ymx-card p-4 space-y-3">
                    <div className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[var(--ymx-ink-muted)]">
                      Username Blocklist
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!blockTargetInput.trim()) return;
                        const ok = await postAdmin(
                          '/api/admin/blocklist',
                          { action: 'add', target: blockTargetInput.trim(), reason: blockReasonInput.trim() },
                          `Blocked ${blockTargetInput.trim()}.`
                        );
                        if (ok) {
                          setBlockTargetInput('');
                          setBlockReasonInput('');
                        }
                      }}
                      className="flex flex-wrap gap-2"
                    >
                      <input
                        type="text"
                        value={blockTargetInput}
                        onChange={(e) => setBlockTargetInput(e.target.value)}
                        placeholder="Username to block"
                        className="ymx-input flex-1 min-w-[160px] px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={blockReasonInput}
                        onChange={(e) => setBlockReasonInput(e.target.value)}
                        placeholder="Reason (optional)"
                        className="ymx-input flex-1 min-w-[160px] px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        className="ymx-btn-accent px-4 py-2 text-xs"
                      >
                        Add Block
                      </button>
                    </form>
                    {blockedList.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {blockedList.map((b) => (
                          <span
                            key={b.target}
                            className="inline-flex items-center gap-1.5 rounded-sm border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-xs font-semibold text-rose-800 dark:text-rose-200"
                          >
                            <span>{b.target}</span>
                            <button
                              type="button"
                              onClick={() =>
                                void postAdmin('/api/admin/blocklist', { action: 'remove', target: b.target })
                              }
                              className="cursor-pointer hover:opacity-75"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: GIFTS & UNLOCKS (MAGLEV + YMAX FLIGHT ONLY) */}
              {tab === 'gifts' && (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() =>
                      void handleSendGift({
                        maglevUnlockAll: true,
                        ymaxUnlockAll: true,
                        maglevXp: 0,
                        ymaxCash: 0,
                        ymaxXp: 0,
                      })
                    }
                    className="w-full rounded-lg border border-[var(--ymx-accent)] bg-[var(--ymx-accent-soft)] p-4 text-left hover:brightness-95 cursor-pointer flex items-center justify-between gap-3 transition-all"
                  >
                    <div>
                      <div className="font-mono-num text-[10px] font-semibold text-[var(--ymx-accent-strong)] uppercase tracking-wider">
                        Master Unlock · Both Games
                      </div>
                      <div className="font-display text-sm font-bold text-[var(--ymx-ink)] mt-0.5">
                        Unlock Everything Across MAGLEV &amp; yMax flight
                      </div>
                    </div>
                    <Unlock className="w-5 h-5 text-[var(--ymx-accent-strong)] shrink-0" />
                  </button>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => void handleSendGift({ maglevUnlockAll: true, maglevXp: 0, ymaxCash: 0, ymaxXp: 0 })}
                      className="ymx-card p-4 text-left hover:border-[var(--ymx-accent)] cursor-pointer transition-colors"
                    >
                      <div className="font-mono-num text-[10px] font-semibold text-[var(--ymx-accent-strong)] uppercase tracking-wider">
                        MAGLEV Fleet Unlock
                      </div>
                      <div className="font-display text-sm font-bold text-[var(--ymx-ink)] mt-1">
                        Unlock All 65 Trains &amp; Routes
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSendGift({ ymaxUnlockAll: true, maglevXp: 0, ymaxCash: 0, ymaxXp: 0 })}
                      className="ymx-card p-4 text-left hover:border-[var(--ymx-accent)] cursor-pointer transition-colors"
                    >
                      <div className="font-mono-num text-[10px] font-semibold text-[var(--ymx-accent-strong)] uppercase tracking-wider">
                        yMax flight Hangar Unlock
                      </div>
                      <div className="font-display text-sm font-bold text-[var(--ymx-ink)] mt-1">
                        Unlock All 63 Aircraft &amp; Missions
                      </div>
                    </button>
                  </div>

                  <div className="ymx-card p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[var(--ymx-ink-muted)]">
                        Custom Resource Gift
                      </span>
                      <select
                        value={giftTarget}
                        onChange={(e) => setGiftTarget(e.target.value)}
                        className="ymx-input px-3 py-1.5 text-xs font-semibold"
                      >
                        <option value="LOCAL">My Local Profile</option>
                        <option value="ALL">All Signed-In Users</option>
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.username} ({u.callsign})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--ymx-ink-muted)] mb-1">
                          yMax Flight Cash ($)
                        </label>
                        <input
                          type="number"
                          value={giftYmaxCash}
                          onChange={(e) => setGiftYmaxCash(e.target.value)}
                          className="ymx-input w-full px-3 py-2 text-xs font-mono-num tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--ymx-ink-muted)] mb-1">
                          yMax Flight XP
                        </label>
                        <input
                          type="number"
                          value={giftYmaxXp}
                          onChange={(e) => setGiftYmaxXp(e.target.value)}
                          className="ymx-input w-full px-3 py-2 text-xs font-mono-num tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--ymx-ink-muted)] mb-1">
                          MAGLEV XP
                        </label>
                        <input
                          type="number"
                          value={giftMaglevXp}
                          onChange={(e) => setGiftMaglevXp(e.target.value)}
                          className="ymx-input w-full px-3 py-2 text-xs font-mono-num tabular-nums"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSendGift()}
                      className="ymx-btn-primary px-5 py-2 text-xs"
                    >
                      Deliver Gift
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 4: CHAT & BROADCAST */}
              {tab === 'chat' && (
                <div className="space-y-4">
                  <div className="ymx-card p-4 space-y-3">
                    <div className="flex items-center gap-2 font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[var(--ymx-ink-muted)]">
                      <Megaphone className="w-4 h-4 text-[var(--ymx-accent)]" />
                      <span>Global Broadcast Banner</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={broadcastLevel}
                        onChange={(e) => setBroadcastLevel(e.target.value as 'info' | 'event' | 'alert')}
                        className="ymx-input px-3 py-2 text-xs font-semibold"
                      >
                        <option value="info">Info</option>
                        <option value="event">Event</option>
                        <option value="alert">Alert</option>
                      </select>
                      <input
                        type="text"
                        value={broadcastInput}
                        onChange={(e) => setBroadcastInput(e.target.value)}
                        placeholder="Announcement shown to all players..."
                        className="ymx-input flex-1 min-w-[200px] px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void postAdmin(
                            '/api/admin/broadcast',
                            { text: broadcastInput.trim(), level: broadcastLevel },
                            'Broadcast updated.'
                          )
                        }
                        className="ymx-btn-accent px-4 py-2 text-xs"
                      >
                        Publish
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void postAdmin('/api/admin/broadcast', { text: '', level: 'info' }, 'Broadcast cleared.')
                        }
                        className="ymx-btn-secondary px-3 py-2 text-xs"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="ymx-card p-4 space-y-3">
                    <div className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[var(--ymx-ink-muted)]">
                      Send Multiplayer Chat
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={chatChannel}
                        onChange={(e) =>
                          setChatChannel(e.target.value as 'GLOBAL' | 'SERVER' | 'ATC' | 'SYSTEM')
                        }
                        className="ymx-input px-3 py-2 text-xs font-semibold"
                      >
                        <option value="GLOBAL">GLOBAL</option>
                        <option value="SERVER">SERVER</option>
                        <option value="ATC">ATC</option>
                        <option value="SYSTEM">SYSTEM</option>
                      </select>
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Message..."
                        className="ymx-input flex-1 px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!chatInput.trim()) return;
                          const ok = await postAdmin(
                            '/api/admin/chat',
                            { action: 'send', text: chatInput.trim(), channel: chatChannel },
                            'Sent message.'
                          );
                          if (ok) setChatInput('');
                        }}
                        className="ymx-btn-accent inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send</span>
                      </button>
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-1.5 text-xs">
                      {chatMessages.map((m) => (
                        <div
                          key={m.id}
                          className="ymx-well px-3 py-1.5 flex items-center justify-between gap-2"
                        >
                          <span className="truncate">
                            <strong className="text-[var(--ymx-accent-strong)]">[{m.channel}]</strong>{' '}
                            <strong>{m.username}:</strong> {m.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: LIVE CONTROLS */}
              {tab === 'controls' && controls && (
                <div className="space-y-4">
                  {onToggleWipGate && (
                    <div className="ymx-card p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-[var(--ymx-ink)]">
                          Work-in-Progress Launch Screen
                        </div>
                        <p className="text-[11px] text-[var(--ymx-ink-muted)] mt-0.5">
                          Lock the app behind the development screen or stay inside the preview.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleWipGate(!wipGateLocked)}
                        className="ymx-btn-primary px-4 py-2 text-xs"
                      >
                        {wipGateLocked ? 'Unlock Preview' : 'Show WIP Screen'}
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(
                      [
                        { key: 'doubleRewards', label: '2x Rewards Event' },
                        { key: 'maintenanceMode', label: 'Maintenance Mode' },
                        { key: 'chatLocked', label: 'Lock Multiplayer Chat' },
                        { key: 'freeEarlyUnlocks', label: 'Free Early Unlocks' },
                      ] as const
                    ).map((item) => {
                      const active = Boolean(controls[item.key]);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() =>
                            void postAdmin(
                              '/api/admin/controls',
                              { [item.key]: !active },
                              `${item.label} ${!active ? 'enabled' : 'disabled'}.`
                            )
                          }
                          className={`rounded-lg border p-4 flex items-center justify-between cursor-pointer transition-colors ${
                            active
                              ? 'border-[var(--ymx-accent)] bg-[var(--ymx-accent-soft)]'
                              : 'border-[var(--ymx-border)] bg-[var(--ymx-surface)] hover:border-[var(--ymx-border-strong)]'
                          }`}
                        >
                          <span className="text-xs font-bold text-[var(--ymx-ink)]">{item.label}</span>
                          <span
                            className={`font-mono-num text-[10px] font-bold uppercase tracking-wider ${
                              active
                                ? 'text-[var(--ymx-accent-strong)]'
                                : 'text-[var(--ymx-ink-muted)]'
                            }`}
                          >
                            {active ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 6: AUDIT LOG */}
              {tab === 'audit' && (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={auditFilter}
                      onChange={(e) => setAuditFilter(e.target.value)}
                      placeholder="Filter audit log..."
                      className="ymx-input flex-1 px-3.5 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([JSON.stringify({ stats, sysStats, users, auditLog }, null, 2)], {
                          type: 'application/json',
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'ymax-admin-audit.json';
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="ymx-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export</span>
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-72 overflow-y-auto text-xs">
                    {filteredAudit.map((entry) => (
                      <div
                        key={entry.id}
                        className="ymx-card px-3.5 py-2 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono-num font-bold text-[var(--ymx-accent-strong)] mr-2">
                            {entry.action}
                          </span>
                          <span className="text-[var(--ymx-ink)]">{entry.detail}</span>
                        </div>
                        <span className="font-mono-num text-[10px] text-[var(--ymx-ink-muted)] shrink-0 tabular-nums">
                          {new Date(entry.at).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
