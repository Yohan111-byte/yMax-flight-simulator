import React, { useEffect, useLayoutEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  List,
  Sparkles,
  X,
} from 'lucide-react';

export interface TourStep {
  id: string;
  target: string;
  category: string;
  title: string;
  description: string;
  tips: string[];
  /** Hint for App.tsx to prepare the exact screen/panel/tab */
  scene:
    | 'home'
    | 'hud'
    | 'overhead'
    | 'touch'
    | 'atc'
    | 'gps'
    | 'chat'
    | 'tools-checklists'
    | 'tools-weight'
    | 'tools-metar'
    | 'tools-logbook'
    | 'tools-cabinpa'
    | 'menu-airports'
    | 'menu-settings';
}

export const FULL_TOUR_STEPS: TourStep[] = [
  {
    id: 'home-globe',
    target: 'home-globe',
    category: 'Home Launchpad',
    title: 'ymAx 2.0 — 12 Aircraft, 50 Pilot Levels & Progression',
    description:
      'Start free with the Cessna 172 Skyhawk and progress across 12 unique aircraft up to the double-deck Airbus A380 and supersonic Concorde (with Hold-SHIFT 1,000,000 KT Turbo Mode!). Earn Money ($) & Pilot XP independently via flights, smooth landings, emergency road/local-airstrip landings, missions, and contracts.',
    tips: [
      'Open SHOP, HANGAR, PILOT LEVEL, MISSIONS, ACHIEVEMENTS, PROFILE, or LEADERBOARDS right from the top bar',
      'Controlled straight landings on clear flat roads or uncharted local airports are accepted!',
    ],
    scene: 'home',
  },
  {
    id: 'home-roles',
    target: 'home-roles',
    category: 'Aviation Life Roles',
    title: 'Pilot, Passenger & Flight Attendant Modes',
    description:
      'Fly as a Pilot (Free Flight or Airline Service with animated 3D jetway docking), or explore our upgraded 35-gate airport completely FREE in Passenger & Flight Attendant modes featuring diverse real aircraft across all 12 models, rotating ATC radar, ground vehicles, and smooth arriving flights.',
    tips: [
      'Passenger & Flight Attendant modes let you board all 12 aircraft types for free!',
      'Every aircraft has a bespoke cabin interior matching its real size — including the 2-floor A380',
    ],
    scene: 'home',
  },
  {
    id: 'home-launch-deck',
    target: 'home-launch-deck',
    category: 'Home Launchpad',
    title: '12-Aircraft Fleet, GPS Route & Aircraft Shop',
    description:
      'Pick from 12 distinct aircraft: Cessna 172, ATR 72, Heart ES-30 Electric, King Air 350, Learjet 45, A320, B737-700, B737-800ER, B737 MAX 8, B787-9 Dreamliner, A380, and Concorde. Choose Departure & GPS Destination, then launch into Google Earth 3D.',
    tips: [
      'Open the Aircraft Shop & Hangar to inspect any plane in interactive 3D and compare stats side-by-side',
      'Existing owned aircraft and DLC unlocks are always preserved',
    ],
    scene: 'home',
  },
  {
    id: 'home-airline',
    target: 'home-airline',
    category: '22 Airlines & Emblem Tail Logos',
    title: '22 Airlines with Vector Tail Logos + Custom Paint',
    description:
      'Choose from 22 copyright-safe airlines with real fuselage windows, cabin doors, and clean airline emblem logos on the tail (no text names on tails!), or open the Hangar Customizer to paint your own colors and tail registration.',
    tips: [
      'Every session picks a fresh random airline livery automatically unless you customize your plane',
      'Switch airlines or custom paint live anytime in Hangar → Customize',
    ],
    scene: 'home',
  },
  {
    id: 'hud-brand-fleet',
    target: 'hud-brand-fleet',
    category: 'Top Flight Bar',
    title: 'Instant Fleet Switcher, Money & Pilot Level',
    description:
      'Switch among your owned aircraft right from the top bar, monitor your live $ Money balance and Pilot Level, or jump straight into Shop, Hangar, Missions, and Leaderboards.',
    tips: [
      'Powered permanently by photorealistic Google Earth 3D across the entire simulator',
      'Hold SHIFT in the Concorde to activate 1,000,000 KT TURBO MODE!',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-telemetry',
    target: 'hud-telemetry',
    category: 'Top Flight Bar',
    title: 'Live Digital Telemetry Strip',
    description:
      'Monitor real-time Indicated Airspeed (IAS), Altitude (ALT), Heading (HDG), Engine Throttle % with live thrust bar, Fuel %, and Flight Phase at a glance.',
    tips: [
      'Toggle any individual readout ON or OFF in Hub Menu → Settings → HUD Layout',
      'Switch between Aviation (KT / FT) and Metric (KM/H / M) units anytime',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-top-actions',
    target: 'hud-top-actions',
    category: 'Top Flight Bar',
    title: 'Uncrowded Flight Operations & World Controls',
    description:
      'One-click access to Live Satellite Map (M) and Systems/Ground, plus the organized Flight menu containing Avionics, ATC Radio, Multiplayer Chat, Replay, 5 NM Approach, Level Wings (U), realistic billowing Smoke (X), Sim Speed (1×/2×/4×), Time of Day, Weather, SAT/OSM terrain, and 8 World City Flyovers.',
    tips: [
      'Press Escape or click outside to dismiss any menu cleanly',
      'Press H to hide/show the bottom cockpit dock for maximum 3D view',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-clippy-bot',
    target: 'hud-clippy-bot',
    category: 'Top Flight Bar',
    title: 'ClipWing — Your Clippy-Style Sim AI Helper',
    description:
      'Need help while flying? Click Sim AI right here in the top bar to ask ClipWing anything about ymAx flight — takeoff steps, autopilot, GPS routes, airlines, cameras, or settings. ClipWing sticks strictly to simulator help (no math homework!).',
    tips: [
      'ClipWing reads your current plane, airline, phase, and altitude to give tailored flight tips',
      'Typing inside ClipWing automatically pauses keyboard flight controls',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-features-menu',
    target: 'hud-features-menu',
    category: 'Top Flight Bar',
    title: 'Accessible Flight Tools & Settings Menu',
    description:
      'Jump straight into Airlines (22) & All Settings or open flight tools neatly organized inside this Tools menu: Checklists, Weight & Balance, METAR & Wind, Flight Logbook, Cabin PA, Manual Pitch Trim, Voice Callouts, STD Barometer, Photo Mode, PNG Screenshots, Guided Tour, and Home Screen.',
    tips: [
      'Photo Mode hides all HUD chrome and lets you save clean PNG screenshots',
      'Adjust Pitch Trim (- / 0 / +) right inside this menu for hands-free climb/cruise',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-autopilot',
    target: 'hud-autopilot',
    category: 'Glass Avionics',
    title: 'Autopilot MCP / FCU Strip',
    description:
      'Engage CMD A (Boeing) or AP1 (Airbus) to fly automatically. Hold Heading (HDG), Target Altitude (ALT), Vertical Speed climb/descent rate (V/S), Autothrottle Airspeed (A/T SPD), Flight Director (FD), and GPS Auto-Steer (LNAV).',
    tips: [
      'Use V/S (- / +) to command smooth +1,500 fpm climbs or -1,000 fpm descents',
      'Click LNAV / GPS NAV when a destination is set to fly straight to the airport',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-baro',
    target: 'hud-baro',
    category: 'Glass Avionics',
    title: 'Altimeter Barometer (QNH / STD 1013)',
    description:
      'Flip between local airport atmospheric pressure (QNH hPa) for low-altitude approaches and Standard Pressure (STD 1013 hPa) above transition altitude for Flight Levels.',
    tips: [
      'Watch the tiny altimeter tape shift immediately when switching QNH ↔ STD',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-airspeed',
    target: 'hud-airspeed',
    category: 'Tiny PFD Instruments',
    title: 'Tiny Airspeed Tape, VR & Mach Readout',
    description:
      'This compact left PFD strip tracks live Indicated Airspeed (IAS KT) in green, live Rotation Speed (VR) dynamically calculated for your aircraft & payload weight, and current Mach number.',
    tips: [
      'Pull back gently on W when IAS reaches VR on the runway for a smooth liftoff',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-altimeter',
    target: 'hud-altimeter',
    category: 'Tiny PFD Instruments',
    title: 'Tiny Altimeter Tape & Vertical Speed',
    description:
      'Right here on the right edge of the PFD sits the precision Altimeter (ALT FT) showing your barometric altitude in feet, paired directly underneath with your live Vertical Speed (FPM climb/sink rate).',
    tips: [
      'Keep sink rate gentle on final approach for Butter or Smooth landing scores',
      'Pairs with QNH / STD 1013 pressure setting for realistic Flight Level flying',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-heading-ra',
    target: 'hud-heading-ra',
    category: 'Tiny PFD Instruments',
    title: 'Compass Heading, Radio Altimeter (RA) & AOA',
    description:
      'Below the artificial horizon, read your exact magnetic heading in degrees, live Radio Altimeter height above ground (RA FT), and live wing Angle of Attack (AOA°) to stay clear of aerodynamic stalls.',
    tips: [
      'Left/Right Arrow keys apply smooth natural rudder that holds heading cleanly',
      'Artificial Horizon magenta/green crosshairs show Flight Director steering cues',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-gs-gps',
    target: 'hud-gs-gps',
    category: 'GPS Navigation',
    title: 'GS / Navigation Display & Magenta GPS Marker',
    description:
      'Click "SET GPS" right inside this GS gauge to pick any airport on Earth. A glowing magenta diamond marker, ICAO tag, bearing track line, Distance (NM), ETE minutes, and off-arc turn chevrons guide you straight to the runway.',
    tips: [
      'Within 12 NM of your GPS airport, a Runway Localizer + PAPI Glide Guidance bar appears automatically',
      'Click LNAV on the autopilot strip to steer automatically toward the magenta marker',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-engines',
    target: 'hud-engines',
    category: 'Glass Avionics',
    title: 'Engine N1%, EGT, Fuel & Gear/Flaps Status',
    description:
      'Live engine telemetry showing N1 fan RPM (or 4×N1 on the A380), Exhaust Gas Temperature (EGT °C), remaining Fuel %, Landing Gear status (DN / TR / UP), Flaps angle, and REV / PKB / ENG FIRE alerts.',
    tips: [
      'Fuel turns red below 15% — refuel anytime in Systems/Ground or Weight & Balance',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-throttle',
    target: 'hud-throttle',
    category: 'Flight Controls Dock',
    title: 'Engine Throttle & TO/GA Takeoff Power',
    description:
      'Drag the throttle slider or press Q / E to dial engine power smoothly from 0% idle to 100%. Click TOGA for instant 100% Takeoff / Go-Around thrust.',
    tips: [
      'W / S controls Pitch, A / D controls Roll, and ← / → controls natural Rudder',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-flaps-gear',
    target: 'hud-flaps-gear',
    category: 'Flight Controls Dock',
    title: 'Flaps, Landing Gear, Reverse Thrust & Brakes',
    description:
      'Set exact flap detents (UP, 1°, 5°, 15°, 30°, 40°) with F / Shift+F, raise or lower Landing Gear with G, deploy Thrust Reversers on rollout, and hold Spacebar for instant hard braking (30 to 10 kt in ~4s) or tap Space when stopped to toggle Parking Brake.',
    tips: [
      'Any airport runway landing — smooth or hard — is graded and recorded in your Logbook',
      'Set Flaps 5° for takeoff and Flaps 30°–40° with Gear Down for landing',
    ],
    scene: 'hud',
  },
  {
    id: 'hud-cameras',
    target: 'hud-cameras',
    category: '11 Camera Views',
    title: '11 Exterior, Cockpit, Cabin Window & Flyby Cameras',
    description:
      'Cycle with V or click any preset: Chase, 3D Cockpit, Pilot Eye, Passenger Cabin Window, Wing view, Cinematic Flyby, Nose Gear, Landing Gear, Rear Tail, Control Tower, and Free Orbit (drag to look around).',
    tips: [
      'Try Cabin for a passenger window-seat view over the wing',
      'Try Flyby for dramatic cinematic pass-by angles',
    ],
    scene: 'hud',
  },
  {
    id: 'panel-overhead-map-touch',
    target: 'panel-overhead-map-touch',
    category: 'Systems & Ground',
    title: 'Touchscreen Mode & Google Earth 3D Systems',
    description:
      'Inside Systems / Ground, activate Full Touchscreen Mode (OFF by default), verify active Google Earth 3D global terrain, arm Autobrake (OFF/RTO/1/2/3/MAX), jettison or refuel to 100%, manage electrical/engines/pushback trucks, or test emergency failures.',
    tips: [
      'Autobrake automatically decelerates the jet on runway touchdown',
      'Fuel Jettison dumps 15% fuel quickly to lighten landing weight',
    ],
    scene: 'overhead',
  },
  {
    id: 'touch-yoke',
    target: 'touch-yoke',
    category: 'Touchscreen Mode',
    title: 'Full Touchscreen Cockpit Controls',
    description:
      'When activated in Systems / Ground, a full touch flight deck appears: draggable virtual thumbstick yoke (pitch & roll), touch rudder pedals, pitch trim buttons, vertical throttle fader, TOGA/IDLE/REV, flaps, gear, wheel brakes, parking brake, level wings, camera, and smoke.',
    tips: [
      'Default is OFF on desktop — enable it anytime in Systems / Ground or Settings',
    ],
    scene: 'touch',
  },
  {
    id: 'panel-atc',
    target: 'panel-atc',
    category: 'ATC Communications',
    title: 'Live VHF Air Traffic Control Radio',
    description:
      'Tune realistic Clearance, Ground, Tower, Approach, and Center frequencies for your airport. Request IFR Clearance, Taxi to Runway, Takeoff Clearance, Radar Vectors, and Landing Clearance with automated callouts.',
    tips: [
      'ATC automatically tracks your flight phase and calls you on climb & approach',
    ],
    scene: 'atc',
  },
  {
    id: 'panel-gps',
    target: 'panel-gps',
    category: 'Navigation Map',
    title: 'Live Satellite Moving Map & 1-Click Direct-To',
    description:
      'Press M anytime to pop open the live zoomable moving map (SAT / MAP / TOPO layers) with your aircraft breadcrumb trail, WGS84 coordinates, magnetic/true heading, and 1-click Direct-To (DTO) nearest airports.',
    tips: [
      'Clicking DTO updates both the Moving Map and your GS Compass magenta marker',
    ],
    scene: 'gps',
  },
  {
    id: 'panel-chat',
    target: 'panel-chat',
    category: 'Multiplayer & Hitboxes',
    title: 'Live Multiplayer Radio Chat & Real 3D Hitboxes',
    description:
      'Fly alongside real pilots with live callsign nameplates and full yMaxAir jets. Chat on GLOBAL, SERVER, or ATC channels with quick radio presets. All 3D buildings, airport towers, and other aircraft have solid collision hitboxes that trigger full crash breakup & fire on impact!',
    tips: [
      'Toggle Building & Plane Hitboxes or Pilot Nameplates anytime in Settings',
      'Crashed planes clear cleanly on respawn with zero stuck ghost frames',
    ],
    scene: 'chat',
  },
  {
    id: 'tools-tabs',
    target: 'tools-tabs',
    category: 'Flight Deck Utility Suite',
    title: 'Checklists, Weight & CG, METAR, Logbook & Cabin PA',
    description:
      'Explore all 5 utility tabs from the Features menu: live auto-checked Flight Checklists, Passenger/Cargo Weight & Balance (adjusts real aircraft mass & V-speeds), live METAR + Runway Crosswind calculator, Flight Logbook with live SVG Altitude Graph, and Cabin PA announcements with chime & voice.',
    tips: [
      'Every landing you complete is logged automatically with touchdown FPM & score',
      'Trigger Cabin PA announcements with realistic dual-tone chime & voice speech',
    ],
    scene: 'tools-checklists',
  },
  {
    id: 'menu-tabs',
    target: 'menu-tabs',
    category: 'Hub Command Center',
    title: 'World Airports, Flight Planner, Multiplayer & Missions',
    description:
      'Press ESC or click Hub Menu to access 30+ global airports, interactive Flight Route Planner, custom coordinates spawner, Multiplayer server rooms, Career & Airline Manager, structured Landing/Emergency Missions, and full Weather/Time sliders.',
    tips: [
      'You can also upload custom 3D .GLB aircraft models inside the Aircraft tab',
    ],
    scene: 'menu-airports',
  },
  {
    id: 'settings-airlines',
    target: 'settings-airlines',
    category: 'Airlines & Easy Settings',
    title: '22 Airline Liveries & Fast Settings Category Bar',
    description:
      'Use the quick category bar at the top of Settings to jump straight to Airlines (22), World & Map, Realism & Controls, HUD Rearrangement, or Keyboard Keybinds. Click any airline card to repaint your aircraft live in 3D.',
    tips: [
      'SouthEast Air (full blue fuselage with windows & cockpit) is your default livery',
      'Every airline paints custom tail graphics, stripes, engine cowlings, and fuselage titles',
    ],
    scene: 'menu-settings',
  },
  {
    id: 'settings-hud-layout',
    target: 'settings-hud-layout',
    category: 'Settings & Customization',
    title: 'HUD Rearrangement System & Deep World Settings',
    description:
      'Rearrange every top-bar button left or right, hide buttons you rarely use, move the Avionics & GS gauge to Bottom Left / Center / Right, change HUD scale, and toggle individual telemetry readouts — alongside Graphics Quality, Volumetric Cloud Density, Building Density, Hitboxes, and Control Sensitivity.',
    tips: [
      'Your custom HUD arrangement and settings are saved automatically',
      'Click Reset Layout anytime to restore defaults',
    ],
    scene: 'menu-settings',
  },
  {
    id: 'settings-keybinds',
    target: 'settings-keybinds',
    category: 'Mappable Controls',
    title: 'Fully Mappable Keyboard Buttons',
    description:
      'Click any control button here — Pitch, Roll, Throttle, Rudder, Landing Gear, Flaps, Wheel Brakes, Parking Brake, Cameras, Pause, or Reset — then press any key on your keyboard to remap it instantly.',
    tips: [
      'Click Reset Keybinds to return to standard W/A/S/D + Q/E + Arrow controls',
      'You have now seen every single feature in yMaxfsim — have an awesome flight!',
    ],
    scene: 'menu-settings',
  },
];

interface AppTourModalProps {
  open: boolean;
  onClose: () => void;
  onFinishAndFly: () => void;
  onStepSceneChange: (step: TourStep) => void;
}

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const AppTourModal: React.FC<AppTourModalProps> = ({
  open,
  onClose,
  onFinishAndFly,
  onStepSceneChange,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [showJumpList, setShowJumpList] = useState(false);
  const [viewport, setViewport] = useState({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const currentStep = FULL_TOUR_STEPS[stepIndex] || FULL_TOUR_STEPS[0];

  // Reset to step 0 when tour opens
  useEffect(() => {
    if (open) {
      setStepIndex(0);
      setShowJumpList(false);
    }
  }, [open]);

  // Notify App.tsx to open/display the exact screen/panel/tab for this step
  useEffect(() => {
    if (!open) return;
    onStepSceneChange(currentStep);
  }, [open, currentStep, onStepSceneChange]);

  // Keyboard navigation while tour is active
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setStepIndex((i) => Math.min(FULL_TOUR_STEPS.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Measure target element & smoothly scroll into view if inside a scrollable container
  useLayoutEffect(() => {
    if (!open) return;

    let cancelled = false;
    const measure = (shouldScroll: boolean) => {
      if (cancelled) return;
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = document.querySelector(`[data-tour="${currentStep.target}"]`);
      if (!el) {
        setTargetRect(null);
        return;
      }
      if (shouldScroll && typeof (el as HTMLElement).scrollIntoView === 'function') {
        try {
          (el as HTMLElement).scrollIntoView({
            behavior: 'smooth',
            block: 'center',
            inline: 'nearest',
          });
        } catch {
          // SVG elements in older browsers may ignore scrollIntoView options
        }
      }
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setTargetRect({
          top: r.top,
          left: r.left,
          width: r.width,
          height: r.height,
        });
      } else {
        setTargetRect(null);
      }
    };

    // Measure repeatedly as panels mount & scroll settles
    const t0 = window.setTimeout(() => measure(true), 45);
    const t1 = window.setTimeout(() => measure(false), 180);
    const t2 = window.setTimeout(() => measure(false), 420);
    const interval = window.setInterval(() => measure(false), 500);

    const onResizeOrScroll = () => measure(false);
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);

    return () => {
      cancelled = true;
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearInterval(interval);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [open, currentStep.target]);

  if (!open) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === FULL_TOUR_STEPS.length - 1;

  // Compute spotlight padded box
  const pad = 7;
  const spot = targetRect
    ? {
        x: Math.max(4, targetRect.left - pad),
        y: Math.max(4, targetRect.top - pad),
        w: Math.min(viewport.w - 8, targetRect.width + pad * 2),
        h: Math.min(viewport.h - 8, targetRect.height + pad * 2),
      }
    : null;

  // Compute smart non-overlapping Tour Card placement + Arrow Anchor points
  const cardW = Math.min(370, viewport.w - 24);
  const cardH = 290;
  const margin = 16;
  const gap = 36;

  let cardLeft = Math.round((viewport.w - cardW) / 2);
  let cardTop = Math.round((viewport.h - cardH) / 2);
  let arrowStart = { x: cardLeft + cardW / 2, y: cardTop };
  let arrowEnd = { x: cardLeft + cardW / 2, y: cardTop };
  let hasArrow = false;

  if (spot) {
    const spaceBelow = viewport.h - (spot.y + spot.h);
    const spaceAbove = spot.y;
    const spaceRight = viewport.w - (spot.x + spot.w);
    const spaceLeft = spot.x;

    const spotCx = spot.x + spot.w / 2;
    const spotCy = spot.y + spot.h / 2;

    if (spaceBelow >= cardH + gap + margin) {
      // Place below target
      cardTop = Math.min(viewport.h - cardH - margin, spot.y + spot.h + gap);
      cardLeft = Math.max(margin, Math.min(viewport.w - cardW - margin, spotCx - cardW / 2));
      arrowStart = { x: Math.max(cardLeft + 24, Math.min(cardLeft + cardW - 24, spotCx)), y: cardTop };
      arrowEnd = { x: spotCx, y: spot.y + spot.h + 4 };
      hasArrow = true;
    } else if (spaceAbove >= cardH + gap + margin) {
      // Place above target
      cardTop = Math.max(margin, spot.y - cardH - gap);
      cardLeft = Math.max(margin, Math.min(viewport.w - cardW - margin, spotCx - cardW / 2));
      arrowStart = {
        x: Math.max(cardLeft + 24, Math.min(cardLeft + cardW - 24, spotCx)),
        y: cardTop + cardH,
      };
      arrowEnd = { x: spotCx, y: spot.y - 4 };
      hasArrow = true;
    } else if (spaceRight >= cardW + gap + margin) {
      // Place to the right of target
      cardLeft = Math.min(viewport.w - cardW - margin, spot.x + spot.w + gap);
      cardTop = Math.max(margin, Math.min(viewport.h - cardH - margin, spotCy - cardH / 2));
      arrowStart = {
        x: cardLeft,
        y: Math.max(cardTop + 28, Math.min(cardTop + cardH - 28, spotCy)),
      };
      arrowEnd = { x: spot.x + spot.w + 4, y: spotCy };
      hasArrow = true;
    } else if (spaceLeft >= cardW + gap + margin) {
      // Place to the left of target
      cardLeft = Math.max(margin, spot.x - cardW - gap);
      cardTop = Math.max(margin, Math.min(viewport.h - cardH - margin, spotCy - cardH / 2));
      arrowStart = {
        x: cardLeft + cardW,
        y: Math.max(cardTop + 28, Math.min(cardTop + cardH - 28, spotCy)),
      };
      arrowEnd = { x: spot.x - 4, y: spotCy };
      hasArrow = true;
    } else {
      // Large target filling viewport — place in best corner with arrow pointing to its center/edge
      const preferTop = spotCy > viewport.h * 0.5;
      cardLeft = viewport.w - cardW - margin;
      cardTop = preferTop ? margin + 12 : viewport.h - cardH - margin;
      arrowStart = {
        x: cardLeft,
        y: cardTop + cardH / 2,
      };
      arrowEnd = {
        x: Math.max(spot.x + 12, Math.min(spot.x + spot.w - 12, cardLeft - 24)),
        y: Math.max(spot.y + 12, Math.min(spot.y + spot.h - 12, cardTop + cardH / 2)),
      };
      hasArrow = true;
    }
  }

  // Smooth curved quadratic Bezier control point for the pointer arrow
  const midX = (arrowStart.x + arrowEnd.x) / 2;
  const midY = (arrowStart.y + arrowEnd.y) / 2;
  const dx = arrowEnd.x - arrowStart.x;
  const dy = arrowEnd.y - arrowStart.y;
  const ctrlX = midX - dy * 0.14;
  const ctrlY = midY + dx * 0.14;

  return (
    <div className="fixed inset-0 z-[70] pointer-events-none select-none">
      {/* Full-Screen Interactive Spotlight Cutout & Directional Arrow SVG */}
      <svg
        width={viewport.w}
        height={viewport.h}
        className="fixed inset-0 w-full h-full pointer-events-auto"
        onClick={(e) => {
          // Clicking outside card doesn't accidentally break tour; keep clicks absorbed safely
          e.stopPropagation();
        }}
      >
        <defs>
          <mask id="tour-spotlight-mask">
            <rect x="0" y="0" width={viewport.w} height={viewport.h} fill="white" />
            {spot && (
              <rect
                x={spot.x}
                y={spot.y}
                width={spot.w}
                height={spot.h}
                rx="10"
                fill="black"
              />
            )}
          </mask>
          <marker
            id="tour-arrowhead"
            markerWidth="10"
            markerHeight="10"
            refX="7"
            refY="5"
            orient="auto"
          >
            <path d="M 0 1 L 9 5 L 0 9 z" fill="#38bdf8" />
          </marker>
          <filter id="tour-glow">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Dimmed backdrop with crystal-clear hole punched over the target feature */}
        <rect
          x="0"
          y="0"
          width={viewport.w}
          height={viewport.h}
          fill="rgba(2, 6, 23, 0.72)"
          mask="url(#tour-spotlight-mask)"
        />

        {/* Highlight Ring & Corner Beacon on Target Element */}
        {spot && (
          <g>
            <rect
              x={spot.x}
              y={spot.y}
              width={spot.w}
              height={spot.h}
              rx="10"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2.5"
              filter="url(#tour-glow)"
            />
            <rect
              x={spot.x - 3}
              y={spot.y - 3}
              width={spot.w + 6}
              height={spot.h + 6}
              rx="12"
              fill="none"
              stroke="rgba(56, 189, 248, 0.45)"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
          </g>
        )}

        {/* Curved Pointer Arrow pointing from Tour Card straight to the Highlighted Feature */}
        {hasArrow && (
          <g filter="url(#tour-glow)">
            <path
              d={`M ${arrowStart.x} ${arrowStart.y} Q ${ctrlX} ${ctrlY} ${arrowEnd.x} ${arrowEnd.y}`}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="3"
              strokeLinecap="round"
              markerEnd="url(#tour-arrowhead)"
            />
            <circle cx={arrowStart.x} cy={arrowStart.y} r="4.5" fill="#fbbf24" />
            <circle cx={arrowEnd.x} cy={arrowEnd.y} r="4" fill="#38bdf8" opacity="0.85" />
          </g>
        )}
      </svg>

      {/* Floating Smart-Positioned Tour Callout Card */}
      <div
        style={{
          left: `${cardLeft}px`,
          top: `${cardTop}px`,
          width: `${cardW}px`,
        }}
        className="pointer-events-auto fixed rounded-2xl border border-sky-400/70 bg-slate-950/97 shadow-2xl shadow-sky-950/80 overflow-hidden transition-all duration-200"
      >
        {/* Progress bar */}
        <div className="h-1 w-full bg-slate-800">
          <div
            className="h-full bg-sky-400 transition-all duration-300"
            style={{ width: `${((stepIndex + 1) / FULL_TOUR_STEPS.length) * 100}%` }}
          />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="font-mono-num text-[10px] font-bold uppercase tracking-wider text-sky-300">
              {stepIndex + 1} / {FULL_TOUR_STEPS.length} · {currentStep.category}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowJumpList((v) => !v)}
              className={`rounded-md p-1 text-xs transition-colors ${
                showJumpList
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
              title="Jump to any feature stop"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onClose}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              title="Close Tour (Esc)"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Jump-to-Feature Directory Overlay */}
        {showJumpList ? (
          <div className="max-h-60 overflow-y-auto p-2.5 space-y-1 bg-slate-950">
            <div className="px-2 py-1 text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
              Jump to Any Feature ({FULL_TOUR_STEPS.length} Stops)
            </div>
            {FULL_TOUR_STEPS.map((st, idx) => (
              <button
                key={st.id}
                onClick={() => {
                  setStepIndex(idx);
                  setShowJumpList(false);
                }}
                className={`w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                  idx === stepIndex
                    ? 'bg-sky-500 text-slate-950 font-bold'
                    : 'bg-slate-900/70 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <span className="truncate pr-2">
                  <span className="font-mono-num text-[10px] opacity-70 mr-1.5">
                    {idx + 1}.
                  </span>
                  {st.title}
                </span>
                <span className="font-mono-num text-[9px] uppercase opacity-75 shrink-0">
                  {st.category}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="p-4 space-y-3">
            <div>
              <h3 className="font-display text-base font-bold text-white leading-snug">
                {currentStep.title}
              </h3>
              <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                {currentStep.description}
              </p>
            </div>

            {currentStep.tips.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5 space-y-1">
                {currentStep.tips.map((tip) => (
                  <div
                    key={tip}
                    className="flex items-start gap-1.5 text-[11px] text-sky-200 leading-snug"
                  >
                    <Sparkles className="w-3 h-3 text-amber-300 shrink-0 mt-0.5" />
                    <span>{tip}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Footer Navigation */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
          <button
            onClick={onClose}
            className="text-[11px] font-medium text-slate-400 hover:text-white"
          >
            Exit Tour
          </button>

          <div className="flex items-center gap-1.5">
            <button
              disabled={isFirst}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-35"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Back
            </button>

            {isLast ? (
              <button
                onClick={onFinishAndFly}
                className="flex items-center gap-1 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Finish &amp; Fly
              </button>
            ) : (
              <button
                onClick={() => setStepIndex((i) => Math.min(FULL_TOUR_STEPS.length - 1, i + 1))}
                className="flex items-center gap-1 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
