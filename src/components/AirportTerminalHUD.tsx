import React, { useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  Coffee,
  Compass,
  Home,
  Map as MapIcon,
  MessageSquare,
  Monitor,
  Plane,
  Radio,
  ShoppingBag,
  Sparkles,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import { AirportData, AirportZoneId } from '../types/flight';
import {
  BISTRO_CATALOG,
  CarryOnBagItem,
  DUTY_FREE_CATALOG,
  TerminalGateConfig,
  TerminalShopItem,
} from '../data/terminalGates';
import {
  TerminalFlightBoardRow,
  TerminalInteractionPrompt,
} from '../sim/airportTerminalScene';
import { ClipWingMascot } from './SimClippyBot';

export interface TerminalPaAnnouncement {
  flightNumber: string;
  airline: string;
  destination: string;
  destinationIcao: string;
  gate: string;
  status: string;
  message: string;
}

interface AirportTerminalHUDProps {
  airport: AirportData;
  currentZone: AirportZoneId;
  playerPos: { x: number; z: number };
  nearbyPrompt: TerminalInteractionPrompt | null;
  gates: TerminalGateConfig[];
  departures: TerminalFlightBoardRow[];
  activeFlight: TerminalFlightBoardRow;
  selectedSeatId: string;
  boardingReady: boolean;
  paAnnouncement: TerminalPaAnnouncement | null;
  statusNote: string | null;
  showFidsModal: boolean;
  showClippy: boolean;
  showChat: boolean;
  touchModeEnabled: boolean;
  playerCash: number;
  carryOnBag: CarryOnBagItem[];
  activeShopModal: 'bistro' | 'duty-free' | null;
  onSetShowFidsModal: (open: boolean) => void;
  onCloseShopModal: () => void;
  onBuyShopItem: (item: TerminalShopItem) => void;
  onWithdrawCash: (amount: number) => void;
  onConsumeBagItem: (bagId: string) => void;
  onSelectFlight: (row: TerminalFlightBoardRow) => void;
  onSelectSeat: (seatId: string) => void;
  onTriggerBoardingCall: () => void;
  onInteract: (prompt: TerminalInteractionPrompt) => void;
  onBoardAircraftNow: () => void;
  onTeleportToZone: (zone: AirportZoneId) => void;
  onTeleportToGate: (gateName: string) => void;
  onDismissPa: () => void;
  onToggleClippy: () => void;
  onToggleChat: () => void;
  onOpenHome: () => void;
  onTouchMove: (x: number, y: number) => void;
}

const ZONE_LABELS: Record<AirportZoneId, string> = {
  checkin: 'Check-In Hall',
  security: 'Security Checkpoint',
  concourse: 'Main 35-Gate Concourse',
  shops: 'AeroRoast Bistro & Café',
  lounge: 'Panoramic Gate Lounge',
  restrooms: 'Duty Free · Travel Boutique',
  baggage: 'Baggage Claim · Carousel 1',
  gate: 'Boarding Gates (A1–C11)',
  jetway: 'Boarding Gate',
  cabin: 'Boarding Gate',
  cockpit: 'Boarding Gate',
  apron: 'Panoramic Window Overlook',
};

const QUICK_SEAT_OPTIONS = [
  { id: '6A', label: '6A · Left Wing Window' },
  { id: '6F', label: '6F · Right Wing Window' },
  { id: '3A', label: '3A · Forward Window' },
  { id: '10A', label: '10A · Aft Window' },
  { id: '5C', label: '5C · Aisle Seat' },
  { id: '8D', label: '8D · Aisle Seat' },
];

export const AirportTerminalHUD: React.FC<AirportTerminalHUDProps> = ({
  airport,
  currentZone,
  playerPos,
  nearbyPrompt,
  gates,
  departures,
  activeFlight,
  selectedSeatId,
  boardingReady,
  paAnnouncement,
  statusNote,
  showFidsModal,
  showClippy,
  showChat,
  touchModeEnabled,
  playerCash,
  carryOnBag,
  activeShopModal,
  onSetShowFidsModal,
  onCloseShopModal,
  onBuyShopItem,
  onWithdrawCash,
  onConsumeBagItem,
  onSelectFlight,
  onSelectSeat,
  onTriggerBoardingCall,
  onInteract,
  onBoardAircraftNow,
  onTeleportToZone,
  onTeleportToGate,
  onDismissPa,
  onToggleClippy,
  onToggleChat,
  onOpenHome,
  onTouchMove,
}) => {
  const [showMap, setShowMap] = useState(false);
  const [showBagModal, setShowBagModal] = useState(false);
  const [concourseFilter, setConcourseFilter] = useState<'ALL' | 'A' | 'B' | 'C'>('ALL');
  const [lastReceipt, setLastReceipt] = useState<string | null>(null);

  // Convert 580m mega-terminal coordinates (x: -290..290, z: -24..26) to 0..100% map coordinates
  const playerMapX = Math.max(2, Math.min(98, ((playerPos.x + 290) / 580) * 100));
  const playerMapY = Math.max(6, Math.min(94, ((playerPos.z + 24) / 50) * 100));

  const filteredDepartures =
    concourseFilter === 'ALL'
      ? departures
      : departures.filter((d) => d.gate.startsWith(concourseFilter));

  const shopCatalog = activeShopModal === 'bistro' ? BISTRO_CATALOG : DUTY_FREE_CATALOG;

  const handleBuyClick = (item: TerminalShopItem) => {
    if (playerCash < item.price) return;
    onBuyShopItem(item);
    setLastReceipt(`Paid $${item.price.toFixed(2)} cash for ${item.name}`);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4 select-none">
      {/* TOP BAR */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-700/90 bg-slate-950/94 px-3.5 py-2 shadow-xl">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 border border-sky-400/40">
            <Building2 className="w-4 h-4 text-sky-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-xs font-bold text-sky-400">{airport.icao}</span>
              <span className="text-xs font-semibold text-white truncate max-w-[180px] sm:max-w-[260px]">
                {airport.name}
              </span>
              <span className="hidden lg:inline rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-amber-300">
                35 GATES
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span>{ZONE_LABELS[currentZone] || 'International Terminal'}</span>
              <span className="text-slate-600">·</span>
              <span className="font-mono-num text-slate-300">
                {activeFlight.flightNumber} → {activeFlight.destinationIcao} (Gate {activeFlight.gate})
              </span>
            </div>
          </div>
        </div>

        {/* Right Action Controls + Cash Wallet + Carry-On Bag */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Live Cash Wallet & Bag */}
          <button
            onClick={() => setShowBagModal(true)}
            className="flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-slate-950/94 px-2.5 py-2 text-xs font-semibold text-emerald-300 hover:border-emerald-400 hover:text-white transition-colors"
            title="Cash Wallet & Carry-On Bag"
          >
            <Wallet className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-mono-num font-bold">${playerCash.toFixed(0)}</span>
            <span className="text-slate-600">|</span>
            <ShoppingBag className="w-3.5 h-3.5 text-sky-400" />
            <span className="font-mono-num text-slate-200">{carryOnBag.length}</span>
          </button>

          <button
            onClick={() => onSetShowFidsModal(!showFidsModal)}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
              showFidsModal
                ? 'border-sky-400 bg-sky-500 text-slate-950'
                : 'border-slate-700 bg-slate-950/94 text-slate-200 hover:border-sky-400 hover:text-white'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">35 Flights</span>
          </button>

          <button
            onClick={() => setShowMap((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
              showMap
                ? 'border-sky-400 bg-sky-500 text-slate-950'
                : 'border-slate-700 bg-slate-950/94 text-slate-200 hover:border-sky-400 hover:text-white'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Map</span>
          </button>

          <button
            onClick={onToggleChat}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
              showChat
                ? 'border-sky-400 bg-sky-500 text-slate-950'
                : 'border-slate-700 bg-slate-950/94 text-slate-200 hover:border-sky-400 hover:text-white'
            }`}
            title="Multiplayer Radio Chat"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Chat</span>
          </button>

          <button
            onClick={onToggleClippy}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
              showClippy
                ? 'border-amber-400 bg-amber-400 text-slate-950'
                : 'border-amber-400/50 bg-slate-950/94 text-amber-200 hover:bg-slate-900 hover:text-white'
            }`}
            title="Ask ClipWing — yMax Sim Helper"
          >
            <ClipWingMascot size={16} />
            <span className="hidden md:inline">Ask Sim AI</span>
          </button>

          <button
            onClick={onOpenHome}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950/94 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500 hover:text-white transition-colors"
            title="Return to Home Screen"
          >
            <Home className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Home</span>
          </button>
        </div>
      </div>

      {/* CENTER-TOP: REAL AIRPORT PA ANNOUNCEMENT NOTIFICATION BANNER */}
      <div className="flex flex-col items-center gap-2.5 my-auto">
        {paAnnouncement && (
          <div className="pointer-events-auto w-full max-w-2xl rounded-2xl border border-amber-400/70 bg-slate-950/96 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-amber-500/15 px-4 py-2">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-mono-num text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                  AIRPORT PUBLIC ANNOUNCEMENT
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-emerald-500 px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-slate-950">
                  {paAnnouncement.status}
                </span>
                <button
                  onClick={onDismissPa}
                  className="text-slate-400 hover:text-white transition-colors"
                  aria-label="Dismiss announcement"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-4 py-3 space-y-2.5">
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono-num text-xs">
                <div>
                  <div className="text-[10px] text-slate-400 uppercase">Flight</div>
                  <div className="font-bold text-white">
                    {paAnnouncement.airline} · {paAnnouncement.flightNumber}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 uppercase">Destination</div>
                  <div className="font-bold text-sky-300">
                    {paAnnouncement.destination} ({paAnnouncement.destinationIcao})
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-slate-400 uppercase">Gate</div>
                  <div className="font-bold text-emerald-400">Gate {paAnnouncement.gate}</div>
                </div>
              </div>

              <p className="text-sm text-slate-100 leading-relaxed font-medium">
                &ldquo;{paAnnouncement.message}&rdquo;
              </p>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] text-slate-400">
                  Assigned Seat: <span className="font-mono-num font-bold text-white">{selectedSeatId}</span>
                </span>
                <button
                  onClick={() => {
                    onTeleportToGate(paAnnouncement.gate);
                    onDismissPa();
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-sky-400/60 bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500 hover:text-slate-950 transition-colors"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Go to Gate {paAnnouncement.gate}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {statusNote && !paAnnouncement && (
          <div className="rounded-xl border border-sky-500/50 bg-slate-950/94 px-4 py-2 text-xs font-medium text-sky-100 shadow-xl">
            {statusNote}
          </div>
        )}
      </div>

      {/* BOTTOM AREA: Contextual [E] Prompt + Clean Navigation Strip */}
      <div className="flex flex-col items-center gap-3">
        {nearbyPrompt && (
          <button
            onClick={() => onInteract(nearbyPrompt)}
            className={`pointer-events-auto group flex items-center gap-3.5 rounded-2xl border-2 px-5 py-3 shadow-2xl transition-transform active:scale-[0.98] ${
              nearbyPrompt.primary
                ? 'border-emerald-400 bg-slate-950/96 text-white hover:bg-slate-900'
                : nearbyPrompt.id === 'bistro' || nearbyPrompt.id === 'duty-free'
                ? 'border-amber-400 bg-slate-950/96 text-white hover:bg-slate-900'
                : 'border-sky-400/80 bg-slate-950/95 text-white hover:bg-slate-900'
            }`}
          >
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-lg font-mono-num text-base font-black ${
                nearbyPrompt.primary
                  ? 'bg-emerald-400 text-slate-950'
                  : nearbyPrompt.id === 'bistro' || nearbyPrompt.id === 'duty-free'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-sky-400 text-slate-950'
              }`}
            >
              {nearbyPrompt.keyHint}
            </span>
            <div className="text-left">
              <div className="font-display text-sm sm:text-base font-black tracking-wide uppercase text-white">
                [{nearbyPrompt.keyHint}] {nearbyPrompt.label}
              </div>
              <div className="text-[11px] text-slate-300">{nearbyPrompt.sublabel}</div>
            </div>
            {nearbyPrompt.primary && (
              <Plane className="w-5 h-5 text-emerald-400 ml-1 group-hover:translate-x-0.5 transition-transform" />
            )}
          </button>
        )}

        {/* Bottom Status & Quick Navigation Strip */}
        <div className="pointer-events-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/90 bg-slate-950/95 px-4 py-2.5 shadow-xl">
          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5 font-mono-num">
              <span
                className={`h-2 w-2 rounded-full ${
                  boardingReady ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span className="font-bold text-white">{activeFlight.flightNumber}</span>
              <span className="text-slate-400">
                to {activeFlight.destination} · Gate {activeFlight.gate}
              </span>
            </div>
            <span className="hidden lg:inline text-slate-600">|</span>
            <span className="hidden lg:inline text-[11px] text-slate-400">
              WASD Walk · Drag Look · Shift Sprint · E Sit / Shop / Board
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => onTeleportToZone('shops')}
              className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:border-amber-400 hover:text-white transition-colors"
            >
              <Coffee className="w-3.5 h-3.5 text-amber-400" />
              <span>Bistro</span>
            </button>
            <button
              onClick={() => onTeleportToZone('restrooms')}
              className="flex items-center gap-1 rounded-lg border border-sky-500/40 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:border-sky-400 hover:text-white transition-colors"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-sky-400" />
              <span>Duty Free</span>
            </button>
            {!boardingReady && (
              <button
                onClick={onTriggerBoardingCall}
                className="flex items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400 hover:text-slate-950 transition-colors"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>PA Call</span>
              </button>
            )}
            <button
              onClick={() => onTeleportToGate(activeFlight.gate)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400 hover:text-white transition-colors"
            >
              <Compass className="w-3.5 h-3.5 text-sky-400" />
              <span>Gate {activeFlight.gate}</span>
            </button>
            {boardingReady && (
              <button
                onClick={onBoardAircraftNow}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 transition-colors"
              >
                <Plane className="w-3.5 h-3.5" />
                <span>Board Flight</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* TOUCH MOVEMENT PAD */}
      {touchModeEnabled && (
        <div className="pointer-events-auto fixed bottom-24 left-4 z-30 grid grid-cols-3 gap-1 rounded-xl border border-slate-700 bg-slate-950/92 p-2">
          <div />
          <button
            onPointerDown={() => onTouchMove(0, -1)}
            onPointerUp={() => onTouchMove(0, 0)}
            onPointerLeave={() => onTouchMove(0, 0)}
            className="h-10 w-10 rounded-lg bg-slate-800 text-xs font-bold text-white active:bg-sky-500 active:text-slate-950"
          >
            W
          </button>
          <div />
          <button
            onPointerDown={() => onTouchMove(-1, 0)}
            onPointerUp={() => onTouchMove(0, 0)}
            onPointerLeave={() => onTouchMove(0, 0)}
            className="h-10 w-10 rounded-lg bg-slate-800 text-xs font-bold text-white active:bg-sky-500 active:text-slate-950"
          >
            A
          </button>
          <button
            onPointerDown={() => onTouchMove(0, 1)}
            onPointerUp={() => onTouchMove(0, 0)}
            onPointerLeave={() => onTouchMove(0, 0)}
            className="h-10 w-10 rounded-lg bg-slate-800 text-xs font-bold text-white active:bg-sky-500 active:text-slate-950"
          >
            S
          </button>
          <button
            onPointerDown={() => onTouchMove(1, 0)}
            onPointerUp={() => onTouchMove(0, 0)}
            onPointerLeave={() => onTouchMove(0, 0)}
            className="h-10 w-10 rounded-lg bg-slate-800 text-xs font-bold text-white active:bg-sky-500 active:text-slate-950"
          >
            D
          </button>
        </div>
      )}

      {/* REAL INTERACTIVE POS SHOP MODAL (AEROROAST BISTRO OR DUTY FREE BOUTIQUE) */}
      {activeShopModal && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-[#080f1d] shadow-2xl overflow-hidden">
            <div
              className={`flex items-center justify-between border-b border-slate-800 px-5 py-3.5 ${
                activeShopModal === 'bistro' ? 'bg-amber-950/40' : 'bg-sky-950/40'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                    activeShopModal === 'bistro'
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                      : 'border-sky-400/50 bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {activeShopModal === 'bistro' ? (
                    <Coffee className="w-5 h-5" />
                  ) : (
                    <ShoppingBag className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="font-mono-num text-[11px] font-bold uppercase tracking-widest text-amber-300">
                    {activeShopModal === 'bistro'
                      ? 'BARISTA MAYA · POS REGISTER #1'
                      : 'CASHIER ALEX · DUTY FREE REGISTER #2'}
                  </div>
                  <h2 className="font-display text-lg font-bold text-white">
                    {activeShopModal === 'bistro'
                      ? 'AeroRoast Bistro & Café'
                      : 'Duty Free · Travel Boutique'}
                  </h2>
                </div>
              </div>
              <button
                onClick={() => {
                  setLastReceipt(null);
                  onCloseShopModal();
                }}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[76vh] overflow-y-auto">
              {/* Cashier Greeting + Live Cash Balance & ATM */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-3">
                <div className="text-xs text-slate-200 max-w-md">
                  {activeShopModal === 'bistro'
                    ? '"Welcome to AeroRoast! Everything is baked fresh and brewed to order — pay cash right here at the register."'
                    : '"Welcome to International Duty Free! All travel gear, fragrances, and headphones are 100% tax-free today."'}
                </div>
                <div className="flex items-center gap-2">
                  <div className="rounded-lg border border-emerald-500/50 bg-emerald-950/40 px-3 py-1.5 text-right">
                    <div className="text-[10px] uppercase text-emerald-300 font-semibold">Your Cash</div>
                    <div className="font-mono-num text-sm font-black text-white">
                      ${playerCash.toFixed(2)}
                    </div>
                  </div>
                  <button
                    onClick={() => onWithdrawCash(100)}
                    className="flex items-center gap-1 rounded-lg border border-sky-400/50 bg-sky-500/15 px-2.5 py-2 text-[11px] font-bold text-sky-200 hover:bg-sky-500 hover:text-slate-950 transition-colors"
                    title="Withdraw $100 cash from Terminal ATM"
                  >
                    <Banknote className="w-3.5 h-3.5" />
                    <span>ATM +$100</span>
                  </button>
                </div>
              </div>

              {lastReceipt && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{lastReceipt} — added to your Carry-On Bag!</span>
                </div>
              )}

              {/* Purchasable Catalog Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {shopCatalog.map((item) => {
                  const canAfford = playerCash >= item.price;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 hover:border-slate-600 transition-colors"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono-num text-[10px] font-bold uppercase text-slate-300">
                            {item.category}
                          </span>
                          <span className="font-mono-num text-sm font-black text-emerald-400">
                            ${item.price.toFixed(2)}
                          </span>
                        </div>
                        <div className="mt-1.5 text-sm font-bold text-white">{item.name}</div>
                        <div className="text-[11px] text-slate-400 leading-snug">{item.subtitle}</div>
                      </div>

                      <button
                        onClick={() => handleBuyClick(item)}
                        disabled={!canAfford}
                        className={`w-full rounded-lg py-2 text-xs font-extrabold transition-colors ${
                          canAfford
                            ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {canAfford
                          ? `Buy Now ($${item.price.toFixed(0)} Cash)`
                          : `Need $${(item.price - playerCash).toFixed(0)} more`}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
                <span>Items in Carry-On Bag: {carryOnBag.length}</span>
                <button
                  onClick={() => {
                    onCloseShopModal();
                    setShowBagModal(true);
                  }}
                  className="font-semibold text-sky-400 hover:text-sky-300"
                >
                  Open Carry-On Bag →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CARRY-ON BAG & CASH WALLET MODAL */}
      {showBagModal && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#080f1d] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-5 h-5 text-sky-400" />
                <div>
                  <div className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-sky-400">
                    TRAVELER WALLET &amp; INVENTORY
                  </div>
                  <h2 className="font-display text-base font-bold text-white">
                    Cash Wallet &amp; Carry-On Bag
                  </h2>
                </div>
              </div>
              <button
                onClick={() => setShowBagModal(false)}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                    Available Terminal Cash
                  </div>
                  <div className="font-mono-num text-2xl font-black text-white">
                    ${playerCash.toFixed(2)}
                  </div>
                </div>
                <button
                  onClick={() => onWithdrawCash(100)}
                  className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400 transition-colors"
                >
                  <Banknote className="w-4 h-4" />
                  <span>ATM +$100</span>
                </button>
              </div>

              {carryOnBag.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-center text-xs text-slate-400">
                  Your carry-on bag is empty. Visit <strong className="text-amber-300">AeroRoast Bistro</strong> or{' '}
                  <strong className="text-sky-300">Duty Free Boutique</strong> in the central plaza to buy food, coffee, and travel gear!
                </div>
              ) : (
                <div className="space-y-2">
                  {carryOnBag.map((bagItem) => (
                    <div
                      key={bagItem.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2.5"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{bagItem.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {bagItem.shop === 'bistro' ? 'AeroRoast Bistro' : 'Duty Free Boutique'} · Paid $
                          {bagItem.price.toFixed(2)}
                        </div>
                      </div>
                      {bagItem.consumable ? (
                        <button
                          onClick={() => onConsumeBagItem(bagItem.id)}
                          className="flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-400 hover:text-slate-950 transition-colors"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Enjoy</span>
                        </button>
                      ) : (
                        <span className="rounded bg-slate-800 px-2 py-1 font-mono-num text-[10px] font-bold text-sky-300">
                          IN CARRY-ON
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ALL 35 DEPARTURES (FIDS) & FLIGHT SELECTION MODAL */}
      {showFidsModal && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-4xl rounded-2xl border border-slate-700 bg-[#080f1d] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-5 py-3.5">
              <div>
                <div className="font-mono-num text-[11px] font-bold uppercase tracking-widest text-sky-400">
                  {airport.icao} INTERNATIONAL DEPARTURES · 35 ACTIVE GATES
                </div>
                <h2 className="font-display text-lg font-bold text-white">
                  All 35 Airlines, Aircraft &amp; Destinations
                </h2>
              </div>
              <button
                onClick={() => onSetShowFidsModal(false)}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
              {/* Concourse Filter Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['ALL', 'All 35 Gates'],
                    ['A', 'Concourse A (A1–A12)'],
                    ['B', 'Concourse B (B1–B12)'],
                    ['C', 'Concourse C (C1–C11)'],
                  ] as Array<['ALL' | 'A' | 'B' | 'C', string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setConcourseFilter(key)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                      concourseFilter === key
                        ? 'border-sky-400 bg-sky-500 text-slate-950'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* 35-Flight Departures Table */}
              <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                {filteredDepartures.map((row) => {
                  const selected = row.flightNumber === activeFlight.flightNumber;
                  return (
                    <div
                      key={`${row.gate}-${row.flightNumber}`}
                      className={`grid grid-cols-12 items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                        selected
                          ? 'border-sky-400 bg-sky-500/15 text-white'
                          : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <button
                        onClick={() => onSelectFlight(row)}
                        className="col-span-10 grid grid-cols-10 items-center gap-2 text-left"
                      >
                        <span className="col-span-1 font-mono-num text-[11px] text-slate-400">
                          {row.time}
                        </span>
                        <span className="col-span-2 font-mono-num text-xs font-bold text-white">
                          {row.flightNumber}
                        </span>
                        <span className="col-span-2 text-xs font-semibold text-amber-200 truncate">
                          {row.airline}
                        </span>
                        <span className="col-span-3 text-xs font-semibold truncate">
                          {row.destination}{' '}
                          <span className="font-mono-num text-slate-400">({row.destinationIcao})</span>
                        </span>
                        <span className="col-span-1 font-mono-num text-xs font-bold text-sky-300">
                          {row.gate}
                        </span>
                        <span className="col-span-1 font-mono-num text-[10px] font-bold uppercase text-slate-400">
                          {row.aircraftId || 'b738'}
                        </span>
                      </button>

                      <div className="col-span-2 flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            onSelectFlight(row);
                            onTeleportToGate(row.gate);
                            onSetShowFidsModal(false);
                          }}
                          className="rounded-md bg-sky-500/20 border border-sky-400/50 px-2 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-500 hover:text-slate-950 transition-colors"
                        >
                          Go to {row.gate}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Seat Preference Selection */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Preferred Cabin Seat (Real Aircraft)</span>
                  <span className="font-mono-num text-sky-400">Assigned: {selectedSeatId}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {QUICK_SEAT_OPTIONS.map((seat) => {
                    const active = selectedSeatId === seat.id;
                    return (
                      <button
                        key={seat.id}
                        onClick={() => onSelectSeat(seat.id)}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                          active
                            ? 'border-emerald-400 bg-emerald-500/20 text-white font-bold'
                            : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span>{seat.label}</span>
                        {active && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  onClick={() => {
                    onTriggerBoardingCall();
                    onSetShowFidsModal(false);
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-amber-400/70 bg-amber-500/20 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400 hover:text-slate-950 transition-colors"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Play PA Boarding Call</span>
                </button>

                <button
                  onClick={() => {
                    onSetShowFidsModal(false);
                    onTeleportToGate(activeFlight.gate);
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 transition-colors"
                >
                  <Compass className="w-4 h-4" />
                  <span>Go to Gate {activeFlight.gate}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 35-GATE INTERNATIONAL TERMINAL MAP MODAL */}
      {showMap && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-4xl rounded-2xl border border-slate-700 bg-[#080f1d] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-5 py-3.5">
              <div>
                <div className="font-mono-num text-[11px] font-bold uppercase tracking-widest text-sky-400">
                  580M MEGA-TERMINAL FLOORPLAN · {airport.icao} · 35 GATES
                </div>
                <h2 className="font-display text-lg font-bold text-white">
                  Jump to Any Gate, Shop, or Concourse
                </h2>
              </div>
              <button
                onClick={() => setShowMap(false)}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Schematic 580m Mega-Terminal Floorplan */}
              <div className="relative h-56 w-full rounded-xl border border-slate-700 bg-slate-900 overflow-hidden">
                {/* 35 Parked Airliners Strip Outside Glass */}
                <div className="absolute top-1.5 inset-x-3 flex justify-between items-center rounded bg-sky-500/15 border border-sky-400/40 px-3 py-1 font-mono-num text-[10px] text-sky-200">
                  <span>✈ A1–A12 PARKED JETS</span>
                  <span>✈ B1–B12 PARKED JETS (ALL AIRLINES)</span>
                  <span>✈ C1–C11 PARKED JETS</span>
                </div>

                {/* Concourse Pier Strip */}
                <div className="absolute top-10 inset-x-3 h-16 grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-amber-500/40 bg-amber-950/25 p-2 text-[10px] font-bold text-amber-200">
                    Concourse A · Gates A1–A12
                    <div className="text-[9px] font-normal text-amber-300/80">Moving Walkway + Chairs</div>
                  </div>
                  <div className="rounded-lg border border-emerald-400/50 bg-emerald-950/25 p-2 text-[10px] font-bold text-emerald-200 text-center">
                    Concourse B · Gates B1–B12
                    <div className="text-[9px] font-normal text-emerald-300/80">Bistro · Duty Free · Chairs</div>
                  </div>
                  <div className="rounded-lg border border-sky-500/40 bg-sky-950/25 p-2 text-[10px] font-bold text-sky-200 text-right">
                    Concourse C · Gates C1–C11
                    <div className="text-[9px] font-normal text-sky-300/80">Moving Walkway + Chairs</div>
                  </div>
                </div>

                {/* Central Shops & Security */}
                <div className="absolute top-28 left-[32%] w-[16%] h-9 rounded-lg border border-amber-400/50 bg-amber-500/15 flex items-center justify-center text-[10px] font-bold text-amber-200">
                  AeroRoast Bistro
                </div>
                <div className="absolute top-28 left-[52%] w-[16%] h-9 rounded-lg border border-sky-400/50 bg-sky-500/15 flex items-center justify-center text-[10px] font-bold text-sky-200">
                  Duty Free Shop
                </div>

                {/* South Central Atrium */}
                <div className="absolute bottom-3 left-[28%] w-[44%] h-12 rounded-lg border border-slate-700 bg-slate-800/75 flex items-center justify-around px-2 text-[10px] font-semibold text-slate-200">
                  <span>Check-In</span>
                  <span className="text-slate-500">|</span>
                  <span>Security &amp; FIDS</span>
                  <span className="text-slate-500">|</span>
                  <span>Baggage Claim</span>
                </div>

                {/* Live Player Marker */}
                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10"
                  style={{ left: `${playerMapX}%`, top: `${playerMapY}%` }}
                >
                  <div className="h-3.5 w-3.5 rounded-full border-2 border-white bg-sky-400 shadow-lg" />
                  <span className="mt-0.5 rounded bg-slate-950 px-1 font-mono-num text-[9px] font-bold text-sky-300">
                    YOU
                  </span>
                </div>
              </div>

              {/* Quick Terminal Zone Buttons */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                {(
                  [
                    ['checkin', 'Check-In'],
                    ['security', 'Security'],
                    ['shops', 'AeroRoast Bistro'],
                    ['restrooms', 'Duty Free'],
                    ['lounge', 'Lounge Chairs'],
                    ['baggage', 'Baggage Claim'],
                  ] as Array<[AirportZoneId, string]>
                ).map(([zId, label]) => (
                  <button
                    key={zId}
                    onClick={() => {
                      onTeleportToZone(zId);
                      setShowMap(false);
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400 hover:text-white transition-colors"
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Clickable Directory of All 35 Gates! */}
              <div className="space-y-2">
                <div className="font-mono-num text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Direct Gate Teleport (All 35 Gates · Different Airlines &amp; Destinations)
                </div>
                <div className="grid grid-cols-5 sm:grid-cols-7 gap-1.5">
                  {gates.map((g) => {
                    const isActive = g.gate === activeFlight.gate;
                    return (
                      <button
                        key={g.gate}
                        onClick={() => {
                          onTeleportToGate(g.gate);
                          setShowMap(false);
                        }}
                        title={`${g.gate}: ${g.airline} ${g.flightNumber} → ${g.destination}`}
                        className={`rounded-lg border px-2 py-1.5 text-left transition-colors ${
                          isActive
                            ? 'border-emerald-400 bg-emerald-500/20 text-white'
                            : 'border-slate-800 bg-slate-900/90 text-slate-200 hover:border-sky-400 hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono-num text-xs font-black text-sky-300">
                            {g.gate}
                          </span>
                          <span className="font-mono-num text-[9px] text-amber-300">
                            {g.destinationIcao}
                          </span>
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">{g.airline}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
