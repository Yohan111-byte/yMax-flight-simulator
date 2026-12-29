import * as THREE from 'three';
import { ExtraAircraftId, FlightState, ControlInputs, LiveryConfig } from '../types/flight';
import { EXTRA_AIRCRAFT_BY_ID } from '../data/extraAircraft';
import { getAircraftPhysicsSpec } from './physics';
import { drawAirlineTailLogo } from './airlineTailLogo';

export type FuselageProfile =
  | 'standard_tube'
  | 'hump_747'
  | 'an225_cargo'
  | 'area_rule_coke'
  | 'tu144_droop_canard'
  | 'sr71_chine_dart'
  | 'stealth_f22'
  | 'carrier_f18'
  | 'ga_high_cabin'
  | 'ga_low_sleek'
  | 'piaggio_push'
  | 'bizz_sleek';

export type WingStyle =
  | 'gull_supersonic'
  | 'double_delta'
  | 'sr71_delta'
  | 'diamond_stealth'
  | 'lerx_fighter'
  | 'high_strut'
  | 'high_regional'
  | 'low_ga'
  | 'swept_airliner';

export type WingtipStyle =
  | 'none'
  | 'blended_winglet'
  | 'sharklet'
  | 'split_scimitar'
  | 'raked'
  | 'folding_777x'
  | 'curled_a350'
  | 'canted_744'
  | 'missile_rail';

export type TailStyle =
  | 'conventional'
  | 't_tail'
  | 'cruciform'
  | 'twin_h_tail'
  | 'twin_canted_out'
  | 'twin_canted_in'
  | 'delta_tall'
  | 'v_tail';

export type EngineMount =
  | 'nose_prop'
  | 'wing_prop_2'
  | 'pusher_prop_2'
  | 'underwing_jet_2'
  | 'underwing_jet_4'
  | 'underwing_jet_6'
  | 'rear_jet_2'
  | 'trijet_3'
  | 'belly_box_4'
  | 'midwing_ramjet_2'
  | 'internal_vector_2'
  | 'internal_round_2';

export type NoseStyle =
  | 'airliner_round'
  | 'airliner_sharp'
  | 'supersonic_needle'
  | 'droop_snoot'
  | 'fighter_radome'
  | 'prop_cowl'
  | 'radial_blunt'
  | 'turboprop_long'
  | 'cargo_visor';

export type LiveryPattern =
  | 'cheatline'
  | 'wave_modern'
  | 'stealth_matte'
  | 'navy_tactical'
  | 'ukrainian_cargo'
  | 'sport_diagonal'
  | 'retro_stripe'
  | 'carbon_split'
  | 'executive_sweep'
  | 'bush_highvis';

export interface UniqueAircraftBlueprint {
  fuseProfile: FuselageProfile;
  wingStyle: WingStyle;
  wingtipStyle: WingtipStyle;
  tailStyle: TailStyle;
  engineMount: EngineMount;
  noseStyle: NoseStyle;
  liveryPattern: LiveryPattern;
  // Geometric proportions (meters, scaled cleanly for camera & runway feel)
  lengthM: number;
  wingspanM: number;
  fuseRadiusX: number;
  fuseRadiusY: number;
  wingSweepDeg: number;
  wingDihedralDeg: number;
  wingMountYFrac: number; // -0.6 low, 0 mid, +0.75 high
  tailHeightM: number;
  propBlades?: number;
  hasVentralPod?: boolean;
  hasCanards?: boolean;
  canardsRetractable?: boolean;
  hasZorroMask?: boolean;
  hasAfterburner?: boolean;
  isTaildragger?: boolean;
  hasWheelPants?: boolean;
  hasWingStruts?: boolean;
  hasDropTanks?: boolean;
  humpLengthFrac?: number;
  // Distinct manufacturer house livery palette
  primaryColor: string;
  bellyColor: string;
  accentColor: string;
  tailColor: string;
  engineColor: string;
  wingColor: string;
  metalness?: number;
  roughness?: number;
}

export const UNIQUE_AIRCRAFT_BLUEPRINTS: Record<ExtraAircraftId, UniqueAircraftBlueprint> = {
  // ==================== 10 GENERAL AVIATION & PROPS ====================
  c152: {
    fuseProfile: 'ga_high_cabin',
    wingStyle: 'high_strut',
    wingtipStyle: 'none',
    tailStyle: 'conventional',
    engineMount: 'nose_prop',
    noseStyle: 'prop_cowl',
    liveryPattern: 'retro_stripe',
    lengthM: 7.4,
    wingspanM: 10.1,
    fuseRadiusX: 0.56,
    fuseRadiusY: 0.68,
    wingSweepDeg: 0,
    wingDihedralDeg: 2.0,
    wingMountYFrac: 0.85,
    tailHeightM: 1.7,
    propBlades: 2,
    hasWingStruts: true,
    primaryColor: '#fffbeb',
    bellyColor: '#f8fafc',
    accentColor: '#dc2626',
    tailColor: '#dc2626',
    engineColor: '#991b1b',
    wingColor: '#f8fafc',
  },
  c182: {
    fuseProfile: 'ga_high_cabin',
    wingStyle: 'high_strut',
    wingtipStyle: 'none',
    tailStyle: 'conventional',
    engineMount: 'nose_prop',
    noseStyle: 'prop_cowl',
    liveryPattern: 'sport_diagonal',
    lengthM: 8.8,
    wingspanM: 11.1,
    fuseRadiusX: 0.64,
    fuseRadiusY: 0.76,
    wingSweepDeg: 1,
    wingDihedralDeg: 2.2,
    wingMountYFrac: 0.85,
    tailHeightM: 2.05,
    propBlades: 3,
    hasWheelPants: true,
    hasWingStruts: true,
    primaryColor: '#f8fafc',
    bellyColor: '#1e3a5f',
    accentColor: '#0284c7',
    tailColor: '#0c4a6e',
    engineColor: '#0284c7',
    wingColor: '#f1f5f9',
  },
  c208_caravan: {
    fuseProfile: 'ga_high_cabin',
    wingStyle: 'high_strut',
    wingtipStyle: 'none',
    tailStyle: 'conventional',
    engineMount: 'nose_prop',
    noseStyle: 'turboprop_long',
    liveryPattern: 'bush_highvis',
    lengthM: 12.7,
    wingspanM: 15.9,
    fuseRadiusX: 0.86,
    fuseRadiusY: 0.96,
    wingSweepDeg: 1,
    wingDihedralDeg: 2.5,
    wingMountYFrac: 0.88,
    tailHeightM: 3.1,
    propBlades: 3,
    hasVentralPod: true,
    hasWingStruts: true,
    primaryColor: '#f8fafc',
    bellyColor: '#334155',
    accentColor: '#ea580c',
    tailColor: '#0f172a',
    engineColor: '#ea580c',
    wingColor: '#e2e8f0',
  },
  pa28_cherokee: {
    fuseProfile: 'ga_low_sleek',
    wingStyle: 'low_ga',
    wingtipStyle: 'none',
    tailStyle: 'conventional',
    engineMount: 'nose_prop',
    noseStyle: 'prop_cowl',
    liveryPattern: 'cheatline',
    lengthM: 7.4,
    wingspanM: 10.8,
    fuseRadiusX: 0.58,
    fuseRadiusY: 0.64,
    wingSweepDeg: 0,
    wingDihedralDeg: 7.0,
    wingMountYFrac: -0.58,
    tailHeightM: 1.8,
    propBlades: 2,
    hasWheelPants: true,
    primaryColor: '#ffffff',
    bellyColor: '#14532d',
    accentColor: '#16a34a',
    tailColor: '#15803d',
    engineColor: '#16a34a',
    wingColor: '#f8fafc',
  },
  sr22t: {
    fuseProfile: 'ga_low_sleek',
    wingStyle: 'low_ga',
    wingtipStyle: 'blended_winglet',
    tailStyle: 'conventional',
    engineMount: 'nose_prop',
    noseStyle: 'prop_cowl',
    liveryPattern: 'carbon_split',
    lengthM: 8.1,
    wingspanM: 11.7,
    fuseRadiusX: 0.66,
    fuseRadiusY: 0.68,
    wingSweepDeg: 3,
    wingDihedralDeg: 5.0,
    wingMountYFrac: -0.56,
    tailHeightM: 1.9,
    propBlades: 3,
    hasWheelPants: true,
    primaryColor: '#18181b',
    bellyColor: '#e11d48',
    accentColor: '#f43f5e',
    tailColor: '#be123c',
    engineColor: '#18181b',
    wingColor: '#f4f4f5',
  },
  bonanza_g36: {
    fuseProfile: 'ga_low_sleek',
    wingStyle: 'low_ga',
    wingtipStyle: 'none',
    tailStyle: 'v_tail',
    engineMount: 'nose_prop',
    noseStyle: 'prop_cowl',
    liveryPattern: 'executive_sweep',
    lengthM: 8.5,
    wingspanM: 10.3,
    fuseRadiusX: 0.64,
    fuseRadiusY: 0.72,
    wingSweepDeg: 2,
    wingDihedralDeg: 6.0,
    wingMountYFrac: -0.56,
    tailHeightM: 2.05,
    propBlades: 3,
    primaryColor: '#fafaf9',
    bellyColor: '#78350f',
    accentColor: '#d97706',
    tailColor: '#92400e',
    engineColor: '#b45309',
    wingColor: '#f5f5f4',
  },
  da40_ng: {
    fuseProfile: 'ga_low_sleek',
    wingStyle: 'low_ga',
    wingtipStyle: 'blended_winglet',
    tailStyle: 't_tail',
    engineMount: 'nose_prop',
    noseStyle: 'turboprop_long',
    liveryPattern: 'wave_modern',
    lengthM: 8.1,
    wingspanM: 11.8,
    fuseRadiusX: 0.56,
    fuseRadiusY: 0.6,
    wingSweepDeg: 1,
    wingDihedralDeg: 5.5,
    wingMountYFrac: -0.52,
    tailHeightM: 1.95,
    propBlades: 3,
    hasWheelPants: true,
    primaryColor: '#ffffff',
    bellyColor: '#0f172a',
    accentColor: '#06b6d4',
    tailColor: '#0891b2',
    engineColor: '#0e7490',
    wingColor: '#ffffff',
  },
  da62_twin: {
    fuseProfile: 'ga_low_sleek',
    wingStyle: 'low_ga',
    wingtipStyle: 'blended_winglet',
    tailStyle: 't_tail',
    engineMount: 'wing_prop_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'carbon_split',
    lengthM: 9.4,
    wingspanM: 14.6,
    fuseRadiusX: 0.72,
    fuseRadiusY: 0.74,
    wingSweepDeg: 2,
    wingDihedralDeg: 5.5,
    wingMountYFrac: -0.45,
    tailHeightM: 2.4,
    propBlades: 3,
    primaryColor: '#0f172a',
    bellyColor: '#cbd5e1',
    accentColor: '#38bdf8',
    tailColor: '#0284c7',
    engineColor: '#1e293b',
    wingColor: '#e2e8f0',
  },
  pc12_ngx: {
    fuseProfile: 'bizz_sleek',
    wingStyle: 'low_ga',
    wingtipStyle: 'blended_winglet',
    tailStyle: 't_tail',
    engineMount: 'nose_prop',
    noseStyle: 'turboprop_long',
    liveryPattern: 'executive_sweep',
    lengthM: 14.4,
    wingspanM: 16.3,
    fuseRadiusX: 0.88,
    fuseRadiusY: 0.94,
    wingSweepDeg: 3,
    wingDihedralDeg: 4.5,
    wingMountYFrac: -0.55,
    tailHeightM: 3.4,
    propBlades: 5,
    primaryColor: '#f8fafc',
    bellyColor: '#7f1d1d',
    accentColor: '#ef4444',
    tailColor: '#991b1b',
    engineColor: '#991b1b',
    wingColor: '#f1f5f9',
  },
  dhc2_beaver: {
    fuseProfile: 'ga_high_cabin',
    wingStyle: 'high_strut',
    wingtipStyle: 'none',
    tailStyle: 'conventional',
    engineMount: 'nose_prop',
    noseStyle: 'radial_blunt',
    liveryPattern: 'bush_highvis',
    lengthM: 9.3,
    wingspanM: 14.6,
    fuseRadiusX: 0.74,
    fuseRadiusY: 0.84,
    wingSweepDeg: 0,
    wingDihedralDeg: 2.0,
    wingMountYFrac: 0.84,
    tailHeightM: 2.3,
    propBlades: 2,
    isTaildragger: true,
    hasWingStruts: true,
    primaryColor: '#f97316',
    bellyColor: '#fef3c7',
    accentColor: '#1e293b',
    tailColor: '#ea580c',
    engineColor: '#18181b',
    wingColor: '#fb923c',
  },

  // ==================== 8 REGIONAL TURBOPROPS ====================
  dash8_q400: {
    fuseProfile: 'standard_tube',
    wingStyle: 'high_regional',
    wingtipStyle: 'none',
    tailStyle: 't_tail',
    engineMount: 'wing_prop_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'wave_modern',
    lengthM: 32.8,
    wingspanM: 28.4,
    fuseRadiusX: 1.38,
    fuseRadiusY: 1.46,
    wingSweepDeg: 3,
    wingDihedralDeg: 1.5,
    wingMountYFrac: 0.78,
    tailHeightM: 6.4,
    propBlades: 6,
    primaryColor: '#ffffff',
    bellyColor: '#0369a1',
    accentColor: '#0ea5e9',
    tailColor: '#0c4a6e',
    engineColor: '#0284c7',
    wingColor: '#e2e8f0',
  },
  saab_340b: {
    fuseProfile: 'standard_tube',
    wingStyle: 'low_ga',
    wingtipStyle: 'none',
    tailStyle: 'cruciform',
    engineMount: 'wing_prop_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'retro_stripe',
    lengthM: 19.7,
    wingspanM: 21.4,
    fuseRadiusX: 1.18,
    fuseRadiusY: 1.24,
    wingSweepDeg: 4,
    wingDihedralDeg: 7.0,
    wingMountYFrac: -0.58,
    tailHeightM: 4.9,
    propBlades: 4,
    primaryColor: '#f8fafc',
    bellyColor: '#1d4ed8',
    accentColor: '#eab308',
    tailColor: '#1e3a8a',
    engineColor: '#1d4ed8',
    wingColor: '#e2e8f0',
  },
  beech_1900d: {
    fuseProfile: 'standard_tube',
    wingStyle: 'low_ga',
    wingtipStyle: 'blended_winglet',
    tailStyle: 't_tail',
    engineMount: 'wing_prop_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'cheatline',
    lengthM: 17.6,
    wingspanM: 17.7,
    fuseRadiusX: 0.92,
    fuseRadiusY: 1.12,
    wingSweepDeg: 2,
    wingDihedralDeg: 5.5,
    wingMountYFrac: -0.62,
    tailHeightM: 4.1,
    propBlades: 4,
    primaryColor: '#ffffff',
    bellyColor: '#0f766e',
    accentColor: '#14b8a6',
    tailColor: '#115e59',
    engineColor: '#0f766e',
    wingColor: '#f1f5f9',
  },
  emb_120: {
    fuseProfile: 'standard_tube',
    wingStyle: 'low_ga',
    wingtipStyle: 'none',
    tailStyle: 't_tail',
    engineMount: 'wing_prop_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'sport_diagonal',
    lengthM: 20.0,
    wingspanM: 19.8,
    fuseRadiusX: 1.12,
    fuseRadiusY: 1.18,
    wingSweepDeg: 6,
    wingDihedralDeg: 6.5,
    wingMountYFrac: -0.58,
    tailHeightM: 4.8,
    propBlades: 4,
    primaryColor: '#f8fafc',
    bellyColor: '#15803d',
    accentColor: '#facc15',
    tailColor: '#166534',
    engineColor: '#15803d',
    wingColor: '#e2e8f0',
  },
  fokker_50: {
    fuseProfile: 'standard_tube',
    wingStyle: 'high_regional',
    wingtipStyle: 'none',
    tailStyle: 'conventional',
    engineMount: 'wing_prop_2',
    noseStyle: 'airliner_round',
    liveryPattern: 'cheatline',
    lengthM: 25.3,
    wingspanM: 29.0,
    fuseRadiusX: 1.35,
    fuseRadiusY: 1.4,
    wingSweepDeg: 1,
    wingDihedralDeg: 1.0,
    wingMountYFrac: 0.78,
    tailHeightM: 5.8,
    propBlades: 6,
    primaryColor: '#ffffff',
    bellyColor: '#0284c7',
    accentColor: '#f97316',
    tailColor: '#0369a1',
    engineColor: '#0369a1',
    wingColor: '#e2e8f0',
  },
  atr42_600: {
    fuseProfile: 'standard_tube',
    wingStyle: 'high_regional',
    wingtipStyle: 'none',
    tailStyle: 't_tail',
    engineMount: 'wing_prop_2',
    noseStyle: 'airliner_round',
    liveryPattern: 'wave_modern',
    lengthM: 22.7,
    wingspanM: 24.6,
    fuseRadiusX: 1.36,
    fuseRadiusY: 1.4,
    wingSweepDeg: 2,
    wingDihedralDeg: 0.5,
    wingMountYFrac: 0.8,
    tailHeightM: 5.6,
    propBlades: 6,
    primaryColor: '#ffffff',
    bellyColor: '#4f46e5',
    accentColor: '#ec4899',
    tailColor: '#3730a3',
    engineColor: '#4338ca',
    wingColor: '#f1f5f9',
  },
  dornier_328: {
    fuseProfile: 'standard_tube',
    wingStyle: 'high_regional',
    wingtipStyle: 'raked',
    tailStyle: 't_tail',
    engineMount: 'wing_prop_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'sport_diagonal',
    lengthM: 21.1,
    wingspanM: 21.0,
    fuseRadiusX: 1.18,
    fuseRadiusY: 1.24,
    wingSweepDeg: 5,
    wingDihedralDeg: 1.5,
    wingMountYFrac: 0.78,
    tailHeightM: 5.2,
    propBlades: 6,
    primaryColor: '#f8fafc',
    bellyColor: '#18181b',
    accentColor: '#dc2626',
    tailColor: '#eab308',
    engineColor: '#18181b',
    wingColor: '#e2e8f0',
  },
  piaggio_avanti: {
    fuseProfile: 'piaggio_push',
    wingStyle: 'low_ga',
    wingtipStyle: 'none',
    tailStyle: 't_tail',
    engineMount: 'pusher_prop_2',
    noseStyle: 'supersonic_needle',
    liveryPattern: 'executive_sweep',
    lengthM: 14.5,
    wingspanM: 14.1,
    fuseRadiusX: 0.94,
    fuseRadiusY: 0.96,
    wingSweepDeg: 4,
    wingDihedralDeg: 2.5,
    wingMountYFrac: -0.15,
    tailHeightM: 3.1,
    propBlades: 5,
    hasCanards: true,
    primaryColor: '#ffffff',
    bellyColor: '#991b1b',
    accentColor: '#dc2626',
    tailColor: '#b91c1c',
    engineColor: '#dc2626',
    wingColor: '#f8fafc',
  },

  // ==================== 8 BUSINESS JETS ====================
  citation_cj4: {
    fuseProfile: 'bizz_sleek',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'none',
    tailStyle: 't_tail',
    engineMount: 'rear_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'executive_sweep',
    lengthM: 16.3,
    wingspanM: 15.5,
    fuseRadiusX: 0.84,
    fuseRadiusY: 0.88,
    wingSweepDeg: 14,
    wingDihedralDeg: 4.0,
    wingMountYFrac: -0.55,
    tailHeightM: 3.4,
    primaryColor: '#ffffff',
    bellyColor: '#1e293b',
    accentColor: '#2563eb',
    tailColor: '#1d4ed8',
    engineColor: '#1e293b',
    wingColor: '#f1f5f9',
  },
  citation_longitude: {
    fuseProfile: 'bizz_sleek',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'blended_winglet',
    tailStyle: 't_tail',
    engineMount: 'rear_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'wave_modern',
    lengthM: 22.3,
    wingspanM: 21.0,
    fuseRadiusX: 1.02,
    fuseRadiusY: 1.06,
    wingSweepDeg: 28,
    wingDihedralDeg: 3.8,
    wingMountYFrac: -0.52,
    tailHeightM: 4.4,
    primaryColor: '#f8fafc',
    bellyColor: '#0f172a',
    accentColor: '#d97706',
    tailColor: '#0f172a',
    engineColor: '#b45309',
    wingColor: '#e2e8f0',
  },
  phenom_300e: {
    fuseProfile: 'bizz_sleek',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'blended_winglet',
    tailStyle: 't_tail',
    engineMount: 'rear_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'sport_diagonal',
    lengthM: 15.7,
    wingspanM: 15.9,
    fuseRadiusX: 0.86,
    fuseRadiusY: 0.9,
    wingSweepDeg: 18,
    wingDihedralDeg: 4.5,
    wingMountYFrac: -0.55,
    tailHeightM: 3.5,
    primaryColor: '#ffffff',
    bellyColor: '#064e3b',
    accentColor: '#10b981',
    tailColor: '#047857',
    engineColor: '#065f46',
    wingColor: '#f8fafc',
  },
  challenger_350: {
    fuseProfile: 'bizz_sleek',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'canted_744',
    tailStyle: 't_tail',
    engineMount: 'rear_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'executive_sweep',
    lengthM: 20.9,
    wingspanM: 21.0,
    fuseRadiusX: 1.12,
    fuseRadiusY: 1.12,
    wingSweepDeg: 27,
    wingDihedralDeg: 3.5,
    wingMountYFrac: -0.54,
    tailHeightM: 4.5,
    primaryColor: '#f8fafc',
    bellyColor: '#312e81',
    accentColor: '#6366f1',
    tailColor: '#3730a3',
    engineColor: '#312e81',
    wingColor: '#e2e8f0',
  },
  falcon_8x: {
    fuseProfile: 'bizz_sleek',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'blended_winglet',
    tailStyle: 'cruciform',
    engineMount: 'trijet_3',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'wave_modern',
    lengthM: 24.5,
    wingspanM: 26.3,
    fuseRadiusX: 1.18,
    fuseRadiusY: 1.22,
    wingSweepDeg: 33,
    wingDihedralDeg: 3.2,
    wingMountYFrac: -0.5,
    tailHeightM: 5.5,
    primaryColor: '#ffffff',
    bellyColor: '#1e1b4b',
    accentColor: '#e11d48',
    tailColor: '#1e3a8a',
    engineColor: '#1e3a8a',
    wingColor: '#f1f5f9',
  },
  gulfstream_g650er: {
    fuseProfile: 'bizz_sleek',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'blended_winglet',
    tailStyle: 't_tail',
    engineMount: 'rear_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'executive_sweep',
    lengthM: 30.4,
    wingspanM: 30.4,
    fuseRadiusX: 1.32,
    fuseRadiusY: 1.32,
    wingSweepDeg: 36,
    wingDihedralDeg: 3.0,
    wingMountYFrac: -0.52,
    tailHeightM: 5.9,
    primaryColor: '#f8fafc',
    bellyColor: '#0c4a6e',
    accentColor: '#38bdf8',
    tailColor: '#075985',
    engineColor: '#0c4a6e',
    wingColor: '#e2e8f0',
  },
  gulfstream_g700: {
    fuseProfile: 'bizz_sleek',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'curled_a350',
    tailStyle: 't_tail',
    engineMount: 'rear_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'carbon_split',
    lengthM: 33.5,
    wingspanM: 31.4,
    fuseRadiusX: 1.34,
    fuseRadiusY: 1.34,
    wingSweepDeg: 37,
    wingDihedralDeg: 3.0,
    wingMountYFrac: -0.52,
    tailHeightM: 6.1,
    primaryColor: '#ffffff',
    bellyColor: '#18181b',
    accentColor: '#f59e0b',
    tailColor: '#18181b',
    engineColor: '#d97706',
    wingColor: '#f1f5f9',
  },
  global_7500: {
    fuseProfile: 'bizz_sleek',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'sharklet',
    tailStyle: 't_tail',
    engineMount: 'rear_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'wave_modern',
    lengthM: 33.8,
    wingspanM: 31.7,
    fuseRadiusX: 1.34,
    fuseRadiusY: 1.36,
    wingSweepDeg: 35,
    wingDihedralDeg: 3.2,
    wingMountYFrac: -0.52,
    tailHeightM: 6.2,
    primaryColor: '#f8fafc',
    bellyColor: '#0f172a',
    accentColor: '#06b6d4',
    tailColor: '#0f172a',
    engineColor: '#0891b2',
    wingColor: '#e2e8f0',
  },

  // ==================== 10 NARROWBODY & REGIONAL JETS ====================
  e195_e2: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'raked',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'sport_diagonal',
    lengthM: 41.5,
    wingspanM: 35.1,
    fuseRadiusX: 1.54,
    fuseRadiusY: 1.68,
    wingSweepDeg: 24,
    wingDihedralDeg: 5.0,
    wingMountYFrac: -0.5,
    tailHeightM: 7.4,
    primaryColor: '#f8fafc',
    bellyColor: '#0f172a',
    accentColor: '#f59e0b',
    tailColor: '#d97706',
    engineColor: '#f59e0b',
    wingColor: '#e2e8f0',
  },
  a220_300: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'sharklet',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'wave_modern',
    lengthM: 38.7,
    wingspanM: 35.1,
    fuseRadiusX: 1.75,
    fuseRadiusY: 1.85,
    wingSweepDeg: 26,
    wingDihedralDeg: 5.5,
    wingMountYFrac: -0.48,
    tailHeightM: 7.8,
    primaryColor: '#ffffff',
    bellyColor: '#1e3a8a',
    accentColor: '#38bdf8',
    tailColor: '#1d4ed8',
    engineColor: '#1e40af',
    wingColor: '#f1f5f9',
  },
  a319neo: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'sharklet',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_round',
    liveryPattern: 'cheatline',
    lengthM: 33.8,
    wingspanM: 35.8,
    fuseRadiusX: 1.98,
    fuseRadiusY: 2.08,
    wingSweepDeg: 25,
    wingDihedralDeg: 5.0,
    wingMountYFrac: -0.46,
    tailHeightM: 8.2,
    hasZorroMask: true,
    primaryColor: '#ffffff',
    bellyColor: '#0f172a',
    accentColor: '#0ea5e9',
    tailColor: '#0284c7',
    engineColor: '#0284c7',
    wingColor: '#e2e8f0',
  },
  a321neo: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'sharklet',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_round',
    liveryPattern: 'wave_modern',
    lengthM: 44.5,
    wingspanM: 35.8,
    fuseRadiusX: 1.98,
    fuseRadiusY: 2.08,
    wingSweepDeg: 25,
    wingDihedralDeg: 5.0,
    wingMountYFrac: -0.46,
    tailHeightM: 8.4,
    hasZorroMask: true,
    primaryColor: '#ffffff',
    bellyColor: '#1e1b4b',
    accentColor: '#8b5cf6',
    tailColor: '#4c1d95',
    engineColor: '#6d28d9',
    wingColor: '#e2e8f0',
  },
  a321xlr: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'sharklet',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_round',
    liveryPattern: 'sport_diagonal',
    lengthM: 44.8,
    wingspanM: 35.8,
    fuseRadiusX: 1.98,
    fuseRadiusY: 2.08,
    wingSweepDeg: 25,
    wingDihedralDeg: 5.0,
    wingMountYFrac: -0.46,
    tailHeightM: 8.5,
    hasZorroMask: true,
    primaryColor: '#f8fafc',
    bellyColor: '#0c4a6e',
    accentColor: '#f43f5e',
    tailColor: '#0284c7',
    engineColor: '#e11d48',
    wingColor: '#e2e8f0',
  },
  b737_900er: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'split_scimitar',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'cheatline',
    lengthM: 42.1,
    wingspanM: 35.8,
    fuseRadiusX: 1.88,
    fuseRadiusY: 2.0,
    wingSweepDeg: 25,
    wingDihedralDeg: 5.5,
    wingMountYFrac: -0.48,
    tailHeightM: 8.3,
    primaryColor: '#ffffff',
    bellyColor: '#0f172a',
    accentColor: '#0284c7',
    tailColor: '#0369a1',
    engineColor: '#0369a1',
    wingColor: '#e2e8f0',
  },
  b737_max10: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'split_scimitar',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'wave_modern',
    lengthM: 43.8,
    wingspanM: 35.9,
    fuseRadiusX: 1.88,
    fuseRadiusY: 2.0,
    wingSweepDeg: 25,
    wingDihedralDeg: 5.5,
    wingMountYFrac: -0.48,
    tailHeightM: 8.5,
    primaryColor: '#f8fafc',
    bellyColor: '#1d4ed8',
    accentColor: '#06b6d4',
    tailColor: '#1e40af',
    engineColor: '#1d4ed8',
    wingColor: '#e2e8f0',
  },
  b757_200: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'blended_winglet',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'retro_stripe',
    lengthM: 47.3,
    wingspanM: 38.1,
    fuseRadiusX: 1.84,
    fuseRadiusY: 1.98,
    wingSweepDeg: 26,
    wingDihedralDeg: 5.0,
    wingMountYFrac: -0.48,
    tailHeightM: 9.2,
    primaryColor: '#ffffff',
    bellyColor: '#1e293b',
    accentColor: '#dc2626',
    tailColor: '#1d4ed8',
    engineColor: '#334155',
    wingColor: '#cbd5e1',
  },
  b717_200: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'none',
    tailStyle: 't_tail',
    engineMount: 'rear_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'cheatline',
    lengthM: 37.8,
    wingspanM: 28.5,
    fuseRadiusX: 1.68,
    fuseRadiusY: 1.74,
    wingSweepDeg: 24,
    wingDihedralDeg: 3.5,
    wingMountYFrac: -0.5,
    tailHeightM: 7.4,
    primaryColor: '#ffffff',
    bellyColor: '#991b1b',
    accentColor: '#1d4ed8',
    tailColor: '#1e3a8a',
    engineColor: '#991b1b',
    wingColor: '#e2e8f0',
  },
  comac_c919: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'blended_winglet',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'wave_modern',
    lengthM: 38.9,
    wingspanM: 35.8,
    fuseRadiusX: 1.98,
    fuseRadiusY: 2.06,
    wingSweepDeg: 25,
    wingDihedralDeg: 5.0,
    wingMountYFrac: -0.48,
    tailHeightM: 8.3,
    primaryColor: '#ffffff',
    bellyColor: '#0284c7',
    accentColor: '#16a34a',
    tailColor: '#0369a1',
    engineColor: '#0284c7',
    wingColor: '#f1f5f9',
  },

  // ==================== 8 WIDEBODY & HEAVY AIRLINERS ====================
  b767_300er: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'blended_winglet',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_round',
    liveryPattern: 'retro_stripe',
    lengthM: 54.9,
    wingspanM: 47.6,
    fuseRadiusX: 2.52,
    fuseRadiusY: 2.66,
    wingSweepDeg: 31,
    wingDihedralDeg: 5.5,
    wingMountYFrac: -0.44,
    tailHeightM: 11.2,
    primaryColor: '#ffffff',
    bellyColor: '#334155',
    accentColor: '#0284c7',
    tailColor: '#0f172a',
    engineColor: '#0369a1',
    wingColor: '#dbe2ea',
  },
  a330_900neo: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'curled_a350',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_round',
    liveryPattern: 'wave_modern',
    lengthM: 63.7,
    wingspanM: 64.0,
    fuseRadiusX: 2.82,
    fuseRadiusY: 2.84,
    wingSweepDeg: 30,
    wingDihedralDeg: 5.5,
    wingMountYFrac: -0.42,
    tailHeightM: 12.2,
    hasZorroMask: true,
    primaryColor: '#ffffff',
    bellyColor: '#0284c7',
    accentColor: '#0ea5e9',
    tailColor: '#0c4a6e',
    engineColor: '#0284c7',
    wingColor: '#e2e8f0',
  },
  a350_900: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'curled_a350',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'carbon_split',
    lengthM: 66.8,
    wingspanM: 64.8,
    fuseRadiusX: 2.98,
    fuseRadiusY: 3.04,
    wingSweepDeg: 32,
    wingDihedralDeg: 5.5,
    wingMountYFrac: -0.42,
    tailHeightM: 12.6,
    hasZorroMask: true,
    primaryColor: '#f8fafc',
    bellyColor: '#1e3a8a',
    accentColor: '#38bdf8',
    tailColor: '#172554',
    engineColor: '#1e3a8a',
    wingColor: '#e2e8f0',
  },
  a350_1000: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'curled_a350',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'carbon_split',
    lengthM: 73.8,
    wingspanM: 64.8,
    fuseRadiusX: 2.98,
    fuseRadiusY: 3.04,
    wingSweepDeg: 32,
    wingDihedralDeg: 5.5,
    wingMountYFrac: -0.42,
    tailHeightM: 13.0,
    hasZorroMask: true,
    primaryColor: '#ffffff',
    bellyColor: '#0f172a',
    accentColor: '#f43f5e',
    tailColor: '#be123c',
    engineColor: '#0f172a',
    wingColor: '#e2e8f0',
  },
  b777_300er: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'raked',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_round',
    liveryPattern: 'cheatline',
    lengthM: 73.9,
    wingspanM: 64.8,
    fuseRadiusX: 3.1,
    fuseRadiusY: 3.1,
    wingSweepDeg: 32,
    wingDihedralDeg: 6.0,
    wingMountYFrac: -0.44,
    tailHeightM: 13.4,
    primaryColor: '#ffffff',
    bellyColor: '#b45309',
    accentColor: '#dc2626',
    tailColor: '#991b1b',
    engineColor: '#f8fafc',
    wingColor: '#dbe2ea',
  },
  b777x: {
    fuseProfile: 'standard_tube',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'folding_777x',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_2',
    noseStyle: 'airliner_sharp',
    liveryPattern: 'wave_modern',
    lengthM: 76.7,
    wingspanM: 71.8,
    fuseRadiusX: 3.1,
    fuseRadiusY: 3.1,
    wingSweepDeg: 33,
    wingDihedralDeg: 6.5,
    wingMountYFrac: -0.44,
    tailHeightM: 14.0,
    primaryColor: '#f8fafc',
    bellyColor: '#1e3a8a',
    accentColor: '#0ea5e9',
    tailColor: '#1d4ed8',
    engineColor: '#1e3a8a',
    wingColor: '#f1f5f9',
  },
  b747_400: {
    fuseProfile: 'hump_747',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'canted_744',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_4',
    noseStyle: 'airliner_round',
    liveryPattern: 'cheatline',
    lengthM: 70.7,
    wingspanM: 64.4,
    fuseRadiusX: 3.25,
    fuseRadiusY: 3.25,
    wingSweepDeg: 37.5,
    wingDihedralDeg: 7.0,
    wingMountYFrac: -0.46,
    tailHeightM: 14.6,
    humpLengthFrac: 0.34,
    primaryColor: '#ffffff',
    bellyColor: '#1e3a8a',
    accentColor: '#dc2626',
    tailColor: '#1e40af',
    engineColor: '#1e3a8a',
    wingColor: '#dbe2ea',
  },
  b747_8i: {
    fuseProfile: 'hump_747',
    wingStyle: 'swept_airliner',
    wingtipStyle: 'raked',
    tailStyle: 'conventional',
    engineMount: 'underwing_jet_4',
    noseStyle: 'airliner_round',
    liveryPattern: 'executive_sweep',
    lengthM: 76.3,
    wingspanM: 68.4,
    fuseRadiusX: 3.25,
    fuseRadiusY: 3.25,
    wingSweepDeg: 37.5,
    wingDihedralDeg: 7.0,
    wingMountYFrac: -0.46,
    tailHeightM: 14.8,
    humpLengthFrac: 0.43,
    primaryColor: '#f8fafc',
    bellyColor: '#0f172a',
    accentColor: '#f59e0b',
    tailColor: '#0f172a',
    engineColor: '#f8fafc',
    wingColor: '#e2e8f0',
  },

  // ==================== 6 SUPERSONIC, TACTICAL & HEAVY CARGO ====================
  boom_overture: {
    fuseProfile: 'area_rule_coke',
    wingStyle: 'gull_supersonic',
    wingtipStyle: 'none',
    tailStyle: 'delta_tall',
    engineMount: 'underwing_jet_4',
    noseStyle: 'supersonic_needle',
    liveryPattern: 'wave_modern',
    lengthM: 61.0,
    wingspanM: 32.3,
    fuseRadiusX: 1.72,
    fuseRadiusY: 1.82,
    wingSweepDeg: 58,
    wingDihedralDeg: 2.0,
    wingMountYFrac: -0.25,
    tailHeightM: 8.6,
    hasAfterburner: false,
    primaryColor: '#ffffff',
    bellyColor: '#1e1b4b',
    accentColor: '#e11d48',
    tailColor: '#312e81',
    engineColor: '#1e1b4b',
    wingColor: '#f8fafc',
    roughness: 0.14,
    metalness: 0.18,
  },
  tu_144: {
    fuseProfile: 'tu144_droop_canard',
    wingStyle: 'double_delta',
    wingtipStyle: 'none',
    tailStyle: 'delta_tall',
    engineMount: 'belly_box_4',
    noseStyle: 'droop_snoot',
    liveryPattern: 'retro_stripe',
    lengthM: 65.7,
    wingspanM: 28.8,
    fuseRadiusX: 1.65,
    fuseRadiusY: 1.86,
    wingSweepDeg: 64,
    wingDihedralDeg: -3.5,
    wingMountYFrac: -0.35,
    tailHeightM: 9.8,
    hasCanards: true,
    canardsRetractable: true,
    hasAfterburner: true,
    primaryColor: '#f8fafc',
    bellyColor: '#94a3b8',
    accentColor: '#0284c7',
    tailColor: '#dc2626',
    engineColor: '#475569',
    wingColor: '#f1f5f9',
    roughness: 0.24,
    metalness: 0.28,
  },
  sr71_blackbird: {
    fuseProfile: 'sr71_chine_dart',
    wingStyle: 'sr71_delta',
    wingtipStyle: 'none',
    tailStyle: 'twin_canted_in',
    engineMount: 'midwing_ramjet_2',
    noseStyle: 'supersonic_needle',
    liveryPattern: 'stealth_matte',
    lengthM: 32.8,
    wingspanM: 17.0,
    fuseRadiusX: 1.15,
    fuseRadiusY: 0.92,
    wingSweepDeg: 60,
    wingDihedralDeg: 0,
    wingMountYFrac: 0.0,
    tailHeightM: 3.4,
    hasAfterburner: true,
    primaryColor: '#111318',
    bellyColor: '#090a0d',
    accentColor: '#dc2626',
    tailColor: '#14171f',
    engineColor: '#181c26',
    wingColor: '#111318',
    roughness: 0.68,
    metalness: 0.35,
  },
  f22_raptor: {
    fuseProfile: 'stealth_f22',
    wingStyle: 'diamond_stealth',
    wingtipStyle: 'none',
    tailStyle: 'twin_canted_out',
    engineMount: 'internal_vector_2',
    noseStyle: 'fighter_radome',
    liveryPattern: 'stealth_matte',
    lengthM: 19.0,
    wingspanM: 13.6,
    fuseRadiusX: 1.35,
    fuseRadiusY: 0.72,
    wingSweepDeg: 42,
    wingDihedralDeg: -1.5,
    wingMountYFrac: 0.05,
    tailHeightM: 2.9,
    hasAfterburner: true,
    primaryColor: '#64748b',
    bellyColor: '#475569',
    accentColor: '#334155',
    tailColor: '#475569',
    engineColor: '#1e293b',
    wingColor: '#64748b',
    roughness: 0.42,
    metalness: 0.48,
  },
  fa18_hornet: {
    fuseProfile: 'carrier_f18',
    wingStyle: 'lerx_fighter',
    wingtipStyle: 'missile_rail',
    tailStyle: 'twin_canted_out',
    engineMount: 'internal_round_2',
    noseStyle: 'fighter_radome',
    liveryPattern: 'navy_tactical',
    lengthM: 18.4,
    wingspanM: 13.7,
    fuseRadiusX: 1.08,
    fuseRadiusY: 0.76,
    wingSweepDeg: 20,
    wingDihedralDeg: -2.0,
    wingMountYFrac: 0.1,
    tailHeightM: 2.95,
    hasAfterburner: true,
    hasDropTanks: true,
    primaryColor: '#94a3b8',
    bellyColor: '#cbd5e1',
    accentColor: '#eab308',
    tailColor: '#1e293b',
    engineColor: '#334155',
    wingColor: '#94a3b8',
    roughness: 0.46,
    metalness: 0.34,
  },
  an225_mriya: {
    fuseProfile: 'an225_cargo',
    wingStyle: 'high_regional',
    wingtipStyle: 'none',
    tailStyle: 'twin_h_tail',
    engineMount: 'underwing_jet_6',
    noseStyle: 'cargo_visor',
    liveryPattern: 'ukrainian_cargo',
    lengthM: 84.0,
    wingspanM: 88.4,
    fuseRadiusX: 3.45,
    fuseRadiusY: 3.75,
    wingSweepDeg: 35,
    wingDihedralDeg: -3.5,
    wingMountYFrac: 0.68,
    tailHeightM: 12.2,
    primaryColor: '#ffffff',
    bellyColor: '#e2e8f0',
    accentColor: '#0057b7',
    tailColor: '#ffd700',
    engineColor: '#0057b7',
    wingColor: '#e2e8f0',
  },
};

export interface UniqueAircraftRig {
  root: THREE.Group;
  update: (
    state: FlightState,
    inputs: ControlInputs,
    timeSec: number,
    dt: number,
    hideExterior: boolean,
    isCabinView?: boolean
  ) => void;
  dispose: () => void;
}

function shouldApplyFullAirlineLivery(
  bp: UniqueAircraftBlueprint,
  livery?: Partial<LiveryConfig> | null,
  forceCustomPaint = false
): boolean {
  if (forceCustomPaint) return true;
  if (!livery || !livery.id) return false;
  const isTacticalHouse =
    bp.fuseProfile === 'sr71_chine_dart' ||
    bp.fuseProfile === 'stealth_f22' ||
    bp.fuseProfile === 'carrier_f18' ||
    bp.fuseProfile === 'an225_cargo';
  // Keep iconic stealth/fighter/An-225 house liveries when on default airline,
  // but honor any airline livery the user actively picks (or custom paint)!
  if (isTacticalHouse && livery.id === 'southeast-air') {
    return false;
  }
  return true;
}

function createUniqueFuselageTexture(
  id: ExtraAircraftId,
  bp: UniqueAircraftBlueprint,
  liveryOverride?: Partial<LiveryConfig> | null,
  applyAirline = false
): { texture: THREE.CanvasTexture; hasTransparentWindows: boolean } {
  const meta = EXTRA_AIRCRAFT_BY_ID[id];
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const primary = applyAirline && liveryOverride?.fuselageTop ? liveryOverride.fuselageTop : bp.primaryColor;
  const belly = applyAirline && liveryOverride?.fuselageBottom ? liveryOverride.fuselageBottom : bp.bellyColor;
  const accent = applyAirline && liveryOverride?.accentStripe ? liveryOverride.accentStripe : bp.accentColor;

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 1024, 512);

  // Realistic aircraft aluminum/composite skin panel seams & subtle specular shading
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, 'rgba(255,255,255,0.14)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.02)');
  grad.addColorStop(0.75, 'rgba(0,0,0,0.06)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle riveted skin panel lines
  ctx.strokeStyle = 'rgba(15,23,42,0.08)';
  ctx.lineWidth = 1;
  for (let x = 96; x < 940; x += 72) {
    ctx.beginPath();
    ctx.moveTo(x, 40);
    ctx.lineTo(x, 472);
    ctx.stroke();
  }

  // Belly paint band
  ctx.fillStyle = belly;
  ctx.fillRect(0, 345, 1024, 167);
  ctx.fillRect(0, 0, 1024, 54);

  // Pattern styling (preserves unique character while adapting cleanly to chosen airline colors)
  if (!applyAirline && bp.liveryPattern === 'ukrainian_cargo') {
    ctx.fillStyle = '#0057b7';
    ctx.fillRect(0, 278, 1024, 34);
    ctx.fillStyle = '#ffd700';
    ctx.fillRect(0, 312, 1024, 24);
  } else if (bp.liveryPattern === 'wave_modern') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, 342);
    ctx.bezierCurveTo(280, 275, 560, 385, 1024, 265);
    ctx.lineTo(1024, 348);
    ctx.lineTo(0, 348);
    ctx.closePath();
    ctx.fill();
  } else if (bp.liveryPattern === 'sport_diagonal') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(490, 348);
    ctx.lineTo(750, 130);
    ctx.lineTo(845, 130);
    ctx.lineTo(585, 348);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(0, 322, 1024, 20);
  } else if (bp.liveryPattern === 'carbon_split') {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 294, 1024, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let x = 0; x < 1024; x += 24) {
      ctx.fillRect(x, 312, 12, 36);
    }
  } else if (bp.liveryPattern === 'stealth_matte' && !applyAirline) {
    ctx.strokeStyle = 'rgba(255,255,255,0.11)';
    ctx.lineWidth = 2;
    for (let x = 80; x < 960; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 60);
      ctx.lineTo(x + 28, 190);
      ctx.lineTo(x, 340);
      ctx.stroke();
    }
    ctx.fillStyle = accent;
    ctx.fillRect(140, 250, 520, 6);
  } else if (bp.liveryPattern === 'navy_tactical' && !applyAirline) {
    ctx.fillStyle = accent;
    ctx.fillRect(120, 225, 360, 12);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(120, 237, 360, 6);
  } else if (bp.liveryPattern === 'bush_highvis') {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 286, 1024, 42);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 328, 1024, 10);
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 294, 1024, 24);
    ctx.fillStyle = belly;
    ctx.fillRect(0, 322, 1024, 10);
  }

  // Emergency exits & cabin doors outline
  const isTactical =
    bp.fuseProfile === 'sr71_chine_dart' ||
    bp.fuseProfile === 'stealth_f22' ||
    bp.fuseProfile === 'carrier_f18';
  const isCargo = bp.fuseProfile === 'an225_cargo';

  let hasTransparentWindows = false;
  if (!isTactical && !isCargo) {
    hasTransparentWindows = true;
    const isBizz = bp.fuseProfile === 'bizz_sleek' || bp.fuseProfile === 'piaggio_push';
    const isGA = bp.fuseProfile === 'ga_high_cabin' || bp.fuseProfile === 'ga_low_sleek';
    const winCount = isGA
      ? 3
      : isBizz
      ? 7
      : Math.min(30, Math.max(10, Math.round(bp.lengthM * 0.44)));
    const startX = isGA ? 350 : 215;
    const endX = isGA ? 660 : 830;
    const winW = isGA ? 64 : isBizz ? 34 : 13;
    const winH = isGA ? 48 : isBizz ? 24 : 18;
    const winY = 232;

    // Draw passenger cabin entry doors (for airliners)
    if (!isGA && !isBizz) {
      ctx.strokeStyle = 'rgba(30,41,59,0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(182, 212, 18, 66);
      ctx.strokeRect(844, 212, 18, 66);
    }

    // Punch REAL ALPHA-TRANSPARENT WINDOW CUTOUTS with brushed metallic frames!
    for (let i = 0; i < winCount; i++) {
      const t = winCount === 1 ? 0.5 : i / (winCount - 1);
      const wx = startX + t * (endX - startX);
      const radius = isBizz ? 10 : isGA ? 8 : 5;

      // Subtle metallic bezel ring outside cutout
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(wx - winW * 0.5 - 1.5, winY - 1.5, winW + 3, winH + 3, radius + 1);
      ctx.stroke();

      // Clear alpha right through the fuselage skin so the 3D cabin interior & glossy glass show!
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.roundRect(wx - winW * 0.5, winY, winW, winH, radius);
      ctx.fill();
      ctx.restore();
    }
  }

  // Airline title OR manufacturer badge + registration
  const primaryLower = primary.toLowerCase();
  const isDarkBody =
    (!applyAirline && bp.liveryPattern === 'stealth_matte') ||
    primaryLower === '#0f172a' ||
    primaryLower === '#18181b' ||
    primaryLower === '#111318' ||
    primaryLower === '#1e1b4b' ||
    primaryLower === '#1e293b' ||
    primaryLower === '#0a0f1f';
  const textColor = isDarkBody ? '#f8fafc' : '#0f172a';
  const sideTitle =
    applyAirline && liveryOverride?.airline ? liveryOverride.airline.toUpperCase() : meta.badgeSide;

  ctx.fillStyle = textColor;
  ctx.font = '900 30px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(sideTitle, 215, 206);
  ctx.font = '700 19px monospace';
  ctx.fillText(liveryOverride?.registration || meta.registration, 735, 204);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return { texture: tex, hasTransparentWindows };
}

function createUniqueTailTexture(
  id: ExtraAircraftId,
  bp: UniqueAircraftBlueprint,
  liveryOverride?: Partial<LiveryConfig> | null,
  applyAirline = false
): THREE.CanvasTexture {
  const meta = EXTRA_AIRCRAFT_BY_ID[id];
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const baseColor = applyAirline && liveryOverride?.tailPrimary ? liveryOverride.tailPrimary : bp.tailColor;
  const accent = applyAirline && liveryOverride?.tailAccent
    ? liveryOverride.tailAccent
    : applyAirline && liveryOverride?.accentStripe
    ? liveryOverride.accentStripe
    : bp.accentColor;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  if (applyAirline && liveryOverride && liveryOverride.id) {
    // Rich airline gradient + official vector airline tail emblem!
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, liveryOverride.tailPrimary || baseColor);
    grad.addColorStop(1, liveryOverride.tailSecondary || baseColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, 490);
    ctx.lineTo(512, 340);
    ctx.lineTo(512, 415);
    ctx.lineTo(0, 512);
    ctx.closePath();
    ctx.fill();

    drawAirlineTailLogo(ctx, liveryOverride as LiveryConfig, 256, 238, 235);
  } else {
    // Manufacturer / House tail design
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, 512);
    ctx.lineTo(512, 120);
    ctx.lineTo(512, 240);
    ctx.lineTo(120, 512);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(0, 380);
    ctx.lineTo(512, 20);
    ctx.lineTo(512, 68);
    ctx.lineTo(0, 428);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 72px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(meta.badgeTail, 256, 300);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Helper to create an extruded swept lifting surface (wing, canard, horizontal stab, or vertical fin)
 * with smooth aerodynamic leading/trailing edge bevels.
 */
function buildSweptSurfaceMesh(
  points2D: Array<[number, number]>,
  thickness: number,
  mat: THREE.Material
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(points2D[0][0], points2D[0][1]);
  for (let i = 1; i < points2D.length; i++) {
    shape.lineTo(points2D[i][0], points2D[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: Math.min(0.22, thickness * 0.42),
    bevelSize: Math.min(0.28, thickness * 0.48),
    bevelSegments: 4,
  });
  geo.translate(0, 0, -thickness * 0.5);
  return new THREE.Mesh(geo, mat);
}

/**
 * Procedural spiral spinner texture for jet engine cones (authentic white swirl on matte graphite).
 */
function createSpinnerSpiralTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1b222c';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const x = t * size;
    const y = (0.14 + t * 0.72) * size;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural radial motion-blur turbofan disc for realistic high-RPM spinning jet intakes.
 */
function createFanBlurTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  // Dark gunmetal radial motion-blur annulus (never milky white!)
  const ringGrad = ctx.createRadialGradient(c, c, size * 0.14, c, c, size * 0.49);
  ringGrad.addColorStop(0, 'rgba(8,12,18,0.0)');
  ringGrad.addColorStop(0.24, 'rgba(15,23,34,0.42)');
  ringGrad.addColorStop(0.76, 'rgba(20,29,42,0.34)');
  ringGrad.addColorStop(0.94, 'rgba(30,41,59,0.22)');
  ringGrad.addColorStop(1, 'rgba(15,23,34,0.0)');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.49, 0, Math.PI * 2);
  ctx.fill();

  // Crisp alternating dark titanium blade-blur wedges + slim specular rim arcs
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(a);
    const bladeGrad = ctx.createLinearGradient(0, size * 0.14, 0, size * 0.48);
    bladeGrad.addColorStop(0, 'rgba(10,15,22,0.05)');
    bladeGrad.addColorStop(
      0.55,
      i % 2 === 0 ? 'rgba(15,23,34,0.58)' : 'rgba(148,163,184,0.26)'
    );
    bladeGrad.addColorStop(1, 'rgba(15,23,34,0.0)');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(-4, size * 0.16);
    ctx.quadraticCurveTo(9, size * 0.34, 18, size * 0.47);
    ctx.lineTo(2, size * 0.48);
    ctx.quadraticCurveTo(-7, size * 0.32, -11, size * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural radial motion-blur propeller disc with dark swept blade arcs and accent tip stripe.
 */
function createPropBlurTexture(accentHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(c, c, size * 0.08, c, c, size * 0.49);
  grad.addColorStop(0, 'rgba(10,15,22,0.0)');
  grad.addColorStop(0.22, 'rgba(15,23,34,0.34)');
  grad.addColorStop(0.84, 'rgba(15,23,34,0.28)');
  grad.addColorStop(0.92, accentHex);
  grad.addColorStop(0.97, 'rgba(15,23,34,0.12)');
  grad.addColorStop(1, 'rgba(15,23,34,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.49, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(a);
    ctx.fillStyle = 'rgba(10,15,22,0.34)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, size * 0.48, -0.2, 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural glass-cockpit instrument panel canvas (Dual PFD, ND, center ECAM engine bars).
 */
function createCockpitPanelTexture(isFighter: boolean): THREE.CanvasTexture {
  const w = 512;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141b24';
  ctx.fillRect(0, 0, w, h);

  const drawPfd = (x: number, y: number, bw: number, bh: number) => {
    ctx.fillStyle = '#070b11';
    ctx.fillRect(x, y, bw, bh);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 14, y + 10, bw - 28, bh - 20);
    ctx.clip();
    ctx.fillStyle = '#2680c2';
    ctx.fillRect(x, y, bw, bh * 0.52);
    ctx.fillStyle = '#754c24';
    ctx.fillRect(x, y + bh * 0.52, bw, bh * 0.5);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 14, y + bh * 0.52);
    ctx.lineTo(x + bw - 14, y + bh * 0.52);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, bw, bh);
  };

  const drawNd = (x: number, y: number, bw: number, bh: number) => {
    ctx.fillStyle = '#05080f';
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x + bw * 0.5, y + bh * 0.72, bh * 0.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.strokeStyle = '#d946ef';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x + bw * 0.5, y + bh * 0.72);
    ctx.lineTo(x + bw * 0.62, y + bh * 0.22);
    ctx.stroke();
    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('GPS TRK', x + 8, y + 15);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, bw, bh);
  };

  if (isFighter) {
    drawPfd(184, 18, 144, 122);
    drawNd(32, 28, 120, 102);
    drawNd(360, 28, 120, 102);
  } else {
    drawPfd(18, 22, 102, 114);
    drawNd(130, 22, 92, 114);
    // Center ECAM
    ctx.fillStyle = '#060a10';
    ctx.fillRect(232, 22, 62, 114);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(250, 56, 12, Math.PI * 0.8, Math.PI * 2.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(278, 56, 12, Math.PI * 0.8, Math.PI * 2.1);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(240, 88, 46, 5);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(240, 100, 38, 5);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(240, 112, 28, 5);
    drawNd(304, 22, 92, 114);
    drawPfd(406, 22, 88, 114);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural cabin carpet runner texture with central aisle lines.
 */
function createCabinCarpetTexture(accentHex: string): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#243142';
  ctx.fillRect(0, 0, w, h);

  // Center aisle strip
  ctx.fillStyle = '#33465d';
  ctx.fillRect(w * 0.36, 0, w * 0.28, h);
  ctx.fillStyle = accentHex;
  ctx.fillRect(w * 0.35, 0, 3, h);
  ctx.fillRect(w * 0.65 - 3, 0, 3, h);

  // Subtle woven seat-bay ribs
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < h; y += 16) {
    ctx.fillRect(0, y, w, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 8);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a complete, 100% custom realistic procedural 3D airframe for any of the 50 extra aircraft!
 * Features:
 * - Balanced, non-stretched fuselage proportions + Karman wing-root belly fairings
 * - REAL transparent cockpit glass showing 3D cockpit seats, glareshield & glowing PFD/ND screens behind it
 * - REAL alpha-cutout transparent passenger windows showing an illuminated 3D cabin interior core inside
 * - Full 22-airline livery + vector tail emblem support
 * - Clean skinGroup vs airframeGroup separation so Cabin & Cockpit interiors NEVER clip or glitch!
 */
export function buildUniqueExtraAircraft(
  aircraftId: ExtraAircraftId,
  liveryOverride?: Partial<LiveryConfig> | null,
  forceCustomPaint = false
): UniqueAircraftRig {
  const bp = UNIQUE_AIRCRAFT_BLUEPRINTS[aircraftId];
  const physSpec = getAircraftPhysicsSpec(aircraftId);
  const gearGroundY = -physSpec.gearHeightM;
  const applyAirline = shouldApplyFullAirlineLivery(bp, liveryOverride, forceCustomPaint);

  const root = new THREE.Group();
  root.name = `UniqueAircraft_${aircraftId}`;

  // Separate skinGroup (hidden in cabin/cockpit interior views) from airframeGroup (wings/engines/tail stay visible out cabin windows!)
  const skinGroup = new THREE.Group();
  const airframeGroup = new THREE.Group();
  root.add(skinGroup);
  root.add(airframeGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // Materials
  const fuseResult = createUniqueFuselageTexture(aircraftId, bp, liveryOverride, applyAirline);
  const fuseTex = track(fuseResult.texture);
  const tailTex = track(createUniqueTailTexture(aircraftId, bp, liveryOverride, applyAirline));

  const primaryHex = applyAirline && liveryOverride?.fuselageTop ? liveryOverride.fuselageTop : bp.primaryColor;
  const accentHex = applyAirline && liveryOverride?.wingletColor
    ? liveryOverride.wingletColor
    : applyAirline && liveryOverride?.accentStripe
    ? liveryOverride.accentStripe
    : bp.accentColor;
  const engineHex = applyAirline && liveryOverride?.engineCowling ? liveryOverride.engineCowling : bp.engineColor;

  const fuseMat = track(
    new THREE.MeshPhysicalMaterial({
      map: fuseTex,
      roughness: bp.roughness ?? 0.22,
      metalness: bp.metalness ?? 0.16,
      clearcoat: bp.liveryPattern === 'stealth_matte' && !applyAirline ? 0.08 : 0.78,
      clearcoatRoughness: 0.14,
      transparent: fuseResult.hasTransparentWindows,
      alphaTest: fuseResult.hasTransparentWindows ? 0.15 : 0,
    })
  );
  const primarySolidMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(primaryHex),
      roughness: bp.roughness ?? 0.22,
      metalness: bp.metalness ?? 0.18,
      clearcoat: bp.liveryPattern === 'stealth_matte' && !applyAirline ? 0.08 : 0.72,
    })
  );
  const wingMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(bp.wingColor),
      roughness: bp.roughness ?? 0.28,
      metalness: bp.metalness ?? 0.28,
    })
  );
  const tailMat = track(
    new THREE.MeshPhysicalMaterial({
      map: tailTex,
      roughness: bp.roughness ?? 0.24,
      metalness: bp.metalness ?? 0.16,
      clearcoat: bp.liveryPattern === 'stealth_matte' && !applyAirline ? 0.06 : 0.7,
    })
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentHex),
      roughness: 0.24,
      metalness: 0.25,
    })
  );
  const engineMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(engineHex),
      roughness: 0.26,
      metalness: 0.36,
      clearcoat: 0.64,
    })
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x222937,
      roughness: 0.34,
      metalness: 0.84,
    })
  );
  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.12,
      metalness: 0.94,
    })
  );
  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161920,
      roughness: 0.88,
      metalness: 0.06,
    })
  );
  // HIGH-CONTRAST REFLECTIVE TINTED AEROSPACE COCKPIT GLASS (clearly visible from outside on all 50 planes!)
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: bp.fuseProfile === 'stealth_f22' ? 0xc89932 : 0x0b2540,
      roughness: 0.04,
      metalness: bp.fuseProfile === 'stealth_f22' ? 0.62 : 0.42,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: bp.fuseProfile === 'stealth_f22' ? 0.86 : 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  // Subtle dark-tinted glossy glass layer behind the fuselage window cutouts & upper deck
  const windowGlazeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f2d4c,
      roughness: 0.05,
      metalness: 0.38,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  // Deep acoustic inlet tunnel & dark fan backplate materials
  const inletLinerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0d121a,
      roughness: 0.85,
      metalness: 0.15,
      side: THREE.BackSide,
    })
  );
  const fanBackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x06090e,
      roughness: 0.9,
      metalness: 0.1,
      side: THREE.DoubleSide,
    })
  );
  const fanBladeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x202a36,
      roughness: 0.3,
      metalness: 0.74,
      side: THREE.DoubleSide,
    })
  );
  const cockpitFrameMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x18202c,
      roughness: 0.36,
      metalness: 0.45,
    })
  );
  // Warm illuminated interior cabin wall & ceiling material (visible through transparent passenger windows!)
  const cabinWallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.42,
      roughness: 0.72,
      side: THREE.BackSide,
    })
  );
  const cabinSeatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      roughness: 0.75,
    })
  );
  const cockpitTubMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0d131c,
      roughness: 0.82,
    })
  );
  const cockpitHudMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const spinnerSpiralTex = track(createSpinnerSpiralTexture());
  const spinnerSpiralMat = track(
    new THREE.MeshStandardMaterial({
      map: spinnerSpiralTex,
      roughness: 0.34,
      metalness: 0.22,
    })
  );
  const fanBlurTex = track(createFanBlurTexture());
  const fanBlurMat = track(
    new THREE.MeshBasicMaterial({
      map: fanBlurTex,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const propBlurTex = track(createPropBlurTexture(accentHex));
  const propBlurMat = track(
    new THREE.MeshBasicMaterial({
      map: propBlurTex,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const isFighterInterior =
    bp.fuseProfile === 'sr71_chine_dart' ||
    bp.fuseProfile === 'stealth_f22' ||
    bp.fuseProfile === 'carrier_f18';
  const cockpitPanelTex = track(createCockpitPanelTexture(isFighterInterior));
  const cockpitPanelMat = track(
    new THREE.MeshBasicMaterial({
      map: cockpitPanelTex,
    })
  );
  const cabinCarpetTex = track(createCabinCarpetTexture(accentHex));
  const cabinCarpetMat = track(
    new THREE.MeshStandardMaterial({
      map: cabinCarpetTex,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const binMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe9eef4,
      emissive: 0xbfdbfe,
      emissiveIntensity: 0.14,
      roughness: 0.45,
      metalness: 0.08,
    })
  );
  const lavWallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdbe3ea,
      roughness: 0.55,
      metalness: 0.12,
    })
  );
  const lavLedMat = track(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const cabinLedStripMat = track(
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
  );
  const seatHeadrestMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.72,
    })
  );
  const ifeScreenMat = track(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  const woodTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6b4226,
      roughness: 0.42,
      metalness: 0.12,
    })
  );
  const afterburnerMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const afterburnerCoreMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffedd5,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  // Animated part registries
  const propHubs: Array<{ hub: THREE.Group; blur: THREE.Mesh; side: number }> = [];
  const fanDisks: Array<{ mesh: THREE.Object3D; blur?: THREE.Mesh; side: number }> = [];
  const afterburnerCones: THREE.Mesh[] = [];
  const gearPivots: Array<{ pivot: THREE.Group; retractAxis: 'x' | 'z'; retractAngle: number }> = [];
  const rudderPivots: THREE.Group[] = [];
  const elevatorPivots: THREE.Group[] = [];
  const aileronPivots: Array<{ pivot: THREE.Group; side: number }> = [];
  const flapPivots: THREE.Group[] = [];
  const canardPivots: Array<{ pivot: THREE.Group; side: number }> = [];

  // =========================================================================
  // 1. REALISTIC UNSTRETCHED PROPORTIONS & SCULPTED FUSELAGE
  //    Balanced length-to-wingspan and length-to-diameter fineness ratios so
  //    no airliner, bizjet, supersonic or fighter ever looks stretched out!
  // =========================================================================
  const isSupersonicLike =
    bp.fuseProfile === 'tu144_droop_canard' ||
    bp.fuseProfile === 'area_rule_coke' ||
    bp.fuseProfile === 'sr71_chine_dart';
  const maxFineness = isSupersonicLike ? 13.5 : 10.6;
  const rawLen = bp.lengthM > 40 ? 40 + (bp.lengthM - 40) * 0.56 : bp.lengthM;
  const minWidthRatio = isSupersonicLike ? 0.072 : 0.095;
  const rx = Math.max(bp.fuseRadiusX * 1.24, (rawLen * minWidthRatio) * 0.5);
  const ry = Math.max(bp.fuseRadiusY * 1.2, rx * (isSupersonicLike ? 0.92 : 0.98));
  const L = Math.min(rawLen, Math.min(bp.wingspanM * (isSupersonicLike ? 1.85 : 1.18), rx * 2 * maxFineness));
  const halfL = L * 0.5;
  const stations = 36;
  const lathePts: THREE.Vector2[] = [];

  const getFuseRadiusFrac = (tRaw: number): number => {
    const t = THREE.MathUtils.clamp(tRaw, 0, 1);
    if (bp.fuseProfile === 'area_rule_coke') {
      if (t < 0.22) return Math.pow(t / 0.22, 0.7) * 1.06;
      if (t < 0.52) {
        const u = (t - 0.22) / 0.3;
        return 1.06 - Math.sin(u * Math.PI) * 0.13;
      }
      if (t < 0.75) return 0.96 + ((t - 0.52) / 0.23) * 0.08;
      const u = (t - 0.75) / 0.25;
      return 1.04 * Math.pow(1 - u, 0.75);
    }
    if (bp.fuseProfile === 'tu144_droop_canard') {
      if (t < 0.24) return Math.pow(t / 0.24, 0.66);
      if (t < 0.78) return 1.0;
      const u = (t - 0.78) / 0.22;
      return Math.pow(1 - u, 0.72);
    }
    if (bp.fuseProfile === 'sr71_chine_dart') {
      if (t < 0.26) return Math.pow(t / 0.26, 0.65);
      if (t < 0.85) return 1.0 - (t - 0.26) * 0.14;
      const u = (t - 0.85) / 0.15;
      return 0.91 * (1 - u * 0.8);
    }
    if (bp.fuseProfile === 'stealth_f22' || bp.fuseProfile === 'carrier_f18') {
      if (t < 0.24) return Math.pow(t / 0.24, 0.64);
      if (t < 0.88) return 1.0;
      return 0.88;
    }
    if (bp.fuseProfile === 'piaggio_push') {
      if (t < 0.28) return Math.sin((t / 0.28) * Math.PI * 0.5);
      if (t < 0.64) return 1.0;
      const u = (t - 0.64) / 0.36;
      return Math.cos(u * Math.PI * 0.48);
    }
    if (bp.fuseProfile === 'ga_high_cabin' || bp.fuseProfile === 'ga_low_sleek') {
      const noseEnd = bp.noseStyle === 'turboprop_long' ? 0.24 : 0.16;
      if (t < noseEnd) {
        return bp.noseStyle === 'radial_blunt'
          ? 0.56 + 0.44 * Math.sin((t / noseEnd) * Math.PI * 0.5)
          : 0.28 + 0.72 * Math.pow(t / noseEnd, 0.55);
      }
      if (t < 0.52) return 1.0;
      const u = (t - 0.52) / 0.48;
      return Math.max(0.18, 1.0 - u * 0.8);
    }
    const noseEnd = bp.noseStyle === 'airliner_sharp' ? 0.17 : 0.14;
    const tailStart = 0.74;
    if (t < noseEnd) return Math.pow(t / noseEnd, bp.noseStyle === 'airliner_sharp' ? 0.55 : 0.44);
    if (t < tailStart) return 1.0;
    const u = (t - tailStart) / (1 - tailStart);
    return Math.max(0.1, Math.pow(1 - u, 0.76));
  };

  for (let i = 0; i <= stations; i++) {
    const t = i / stations; // 0 = nose tip (-halfL), 1 = tail tip (+halfL)
    const yLathe = (t - 0.5) * L;
    const r = getFuseRadiusFrac(t);
    lathePts.push(new THREE.Vector2(Math.max(0.02, r), yLathe));
  }

  const fuseGeo = track(new THREE.LatheGeometry(lathePts, 32));
  fuseGeo.rotateX(Math.PI / 2);
  fuseGeo.scale(rx, ry, 1.0);

  // Recompute clean cylindrical UVs so side branding & transparent windows map cleanly along fuselage sides
  const posAttr = fuseGeo.attributes.position;
  const uvAttr = fuseGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    const u = (pz + halfL) / L;
    const v = 0.5 + Math.atan2(py, Math.abs(px) + 0.001) / Math.PI;
    uvAttr.setXY(i, THREE.MathUtils.clamp(u, 0, 1), THREE.MathUtils.clamp(v, 0, 1));
  }
  uvAttr.needsUpdate = true;

  const fuseMesh = new THREE.Mesh(fuseGeo, fuseMat);
  fuseMesh.castShadow = true;
  fuseMesh.receiveShadow = true;
  skinGroup.add(fuseMesh);

  // =========================================================================
  // 1B. FULL REWORKED 3D INTERIOR: SEATS, BAGGAGE, LAVATORIES & GLOWING COVE
  //     Visible both through transparent cabin windows AND inside Cabin View!
  // =========================================================================
  if (fuseResult.hasTransparentWindows) {
    const isGA = bp.fuseProfile === 'ga_high_cabin' || bp.fuseProfile === 'ga_low_sleek';
    const isBizjet = !isGA && bp.engineMount === 'rear_jet_2' && L < 26;
    const isCargo = bp.fuseProfile === 'an225_cargo';
    const cabLen = isGA ? L * 0.36 : L * 0.64;
    const cabCenterZ = isGA ? -L * 0.01 : L * 0.03;
    const floorY = -ry * 0.24;

    // Glossy outer glass glaze sleeve directly behind window cutouts
    const glazeGeo = track(new THREE.CylinderGeometry(rx * 0.984, rx * 0.984, cabLen, 24, 1, true));
    glazeGeo.rotateX(Math.PI / 2);
    glazeGeo.scale(1.0, ry / rx, 1.0);
    const glazeMesh = new THREE.Mesh(glazeGeo, windowGlazeMat);
    glazeMesh.position.z = cabCenterZ;
    glazeMesh.renderOrder = 2;
    skinGroup.add(glazeMesh);

    // Warm-lit interior cabin shell (ceiling & curved sidewalls)
    const innerShellGeo = track(new THREE.CylinderGeometry(rx * 0.915, rx * 0.915, cabLen, 22, 1, true));
    innerShellGeo.rotateX(Math.PI / 2);
    innerShellGeo.scale(1.0, (ry / rx) * 0.91, 1.0);
    const innerShell = new THREE.Mesh(innerShellGeo, cabinWallMat);
    innerShell.position.z = cabCenterZ;
    airframeGroup.add(innerShell);

    // Carpeted cabin floor with center aisle runner
    const cabFloor = new THREE.Mesh(
      track(new THREE.BoxGeometry(rx * 1.56, 0.08, cabLen * 0.98)),
      isCargo ? darkMetalMat : cabinCarpetMat
    );
    cabFloor.position.set(0, floorY, cabCenterZ);
    airframeGroup.add(cabFloor);

    // Continuous sculpted ceiling LED light strips running length of cabin
    const stripGeo = track(new THREE.BoxGeometry(Math.max(0.06, rx * 0.06), 0.04, cabLen * 0.92));
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(stripGeo, cabinLedStripMat);
      strip.position.set(side * rx * 0.36, ry * 0.68, cabCenterZ);
      airframeGroup.add(strip);
    }

    // Overhead BAGGAGE bins along both cabin sidewalls (airliners, bizjets & regional jets)
    if (!isGA && !isCargo) {
      const binLen = cabLen * 0.86;
      const binGeo = track(new THREE.BoxGeometry(rx * 0.34, ry * 0.24, binLen));
      const latchGeo = track(new THREE.BoxGeometry(0.04, 0.04, binLen * 0.96));
      for (const side of [-1, 1]) {
        const bin = new THREE.Mesh(binGeo, binMat);
        bin.position.set(side * rx * 0.58, ry * 0.52, cabCenterZ);
        bin.rotation.z = side * -0.28;
        airframeGroup.add(bin);

        const latch = new THREE.Mesh(latchGeo, chromeMat);
        latch.position.set(side * rx * 0.42, ry * 0.44, cabCenterZ);
        airframeGroup.add(latch);

        // Under-bin mood lighting strip
        const underLed = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.03, 0.025, binLen * 0.94)),
          cabinLedStripMat
        );
        underLed.position.set(side * rx * 0.48, ry * 0.38, cabCenterZ);
        airframeGroup.add(underLed);
      }
    }

    // Forward & Aft LAVATORY modules (enclosed bulkheads, hinged door, handle, green/blue occupied LED, sink/mirror vanity)
    const addLavatoryModule = (zPos: number, side: number) => {
      const lavW = rx * 0.54;
      const lavH = ry * 0.92;
      const lavD = Math.min(1.65, cabLen * 0.11);
      const lavGroup = new THREE.Group();
      lavGroup.position.set(side * rx * 0.46, floorY + lavH * 0.5, zPos);

      const enclosure = new THREE.Mesh(
        track(new THREE.BoxGeometry(lavW, lavH, lavD)),
        lavWallMat
      );
      lavGroup.add(enclosure);

      // Door frame + handle facing the aisle
      const door = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.05, lavH * 0.84, lavD * 0.62)),
        binMat
      );
      door.position.set(-side * (lavW * 0.5 + 0.015), -lavH * 0.04, 0);
      lavGroup.add(door);

      const handle = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.06, 0.12, 0.04)),
        chromeMat
      );
      handle.position.set(-side * (lavW * 0.5 + 0.045), -lavH * 0.05, lavD * 0.18);
      lavGroup.add(handle);

      const occLight = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.06, 0.05, 0.14)),
        lavLedMat
      );
      occLight.position.set(-side * (lavW * 0.5 + 0.03), lavH * 0.3, 0);
      lavGroup.add(occLight);

      // Interior vanity sink counter & mirror accent facing forward
      const counter = new THREE.Mesh(
        track(new THREE.BoxGeometry(lavW * 0.68, 0.08, lavD * 0.28)),
        chromeMat
      );
      counter.position.set(side * lavW * 0.08, -lavH * 0.12, -lavD * 0.36);
      lavGroup.add(counter);

      airframeGroup.add(lavGroup);
    };

    // Aft BAGGAGE compartment rack stocked with colorful 3D suitcases & carry-ons
    const addBaggageRack = (zPos: number) => {
      const rackW = rx * 1.18;
      const rackD = Math.min(2.2, cabLen * 0.13);
      const rack = new THREE.Group();
      rack.position.set(0, floorY + 0.05, zPos);

      const shelfBase = new THREE.Mesh(
        track(new THREE.BoxGeometry(rackW, 0.08, rackD)),
        darkMetalMat
      );
      rack.add(shelfBase);

      const midShelf = new THREE.Mesh(
        track(new THREE.BoxGeometry(rackW, 0.06, rackD * 0.85)),
        darkMetalMat
      );
      midShelf.position.set(0, ry * 0.38, 0);
      rack.add(midShelf);

      const bagColors = [0x1e3a5f, 0x991b1b, 0x3b82b6, 0x334155, 0x0f766e, 0xd97706];
      for (let row = 0; row < 2; row++) {
        const by = row === 0 ? 0.18 : ry * 0.38 + 0.16;
        const count = row === 0 ? 4 : 3;
        for (let b = 0; b < count; b++) {
          const bx = -rackW * 0.34 + (b / Math.max(1, count - 1)) * rackW * 0.68;
          const bw = Math.max(0.24, rackW * 0.18);
          const bh = Math.max(0.2, ry * 0.24);
          const bd = Math.max(0.28, rackD * 0.42);
          const bagMat = track(
            new THREE.MeshStandardMaterial({
              color: bagColors[(b + row * 3) % bagColors.length],
              roughness: 0.62,
              metalness: 0.18,
            })
          );
          const bag = new THREE.Mesh(track(new THREE.BoxGeometry(bw, bh, bd)), bagMat);
          bag.position.set(bx, by, (b % 2 === 0 ? -1 : 1) * rackD * 0.12);
          rack.add(bag);
        }
      }
      airframeGroup.add(rack);
    };

    if (isCargo) {
      // Heavy-lift cargo pallet bays with yellow freight containers on roller rails
      const crateMat = track(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.68 }));
      for (let r = 0; r < 6; r++) {
        const zCrate = cabCenterZ - cabLen * 0.38 + (r / 5) * cabLen * 0.76;
        const crate = new THREE.Mesh(
          track(new THREE.BoxGeometry(rx * 1.15, ry * 0.62, cabLen * 0.11)),
          crateMat
        );
        crate.position.set(0, floorY + ry * 0.35, zCrate);
        airframeGroup.add(crate);
      }
    } else if (isBizjet) {
      // Luxury executive club leather seating + walnut conference tables + aft lav + luggage rack
      addLavatoryModule(cabCenterZ + cabLen * 0.32, 1);
      addBaggageRack(cabCenterZ + cabLen * 0.43);
      for (let r = 0; r < 3; r++) {
        const zSeat = cabCenterZ - cabLen * 0.3 + r * (cabLen * 0.22);
        for (const side of [-1, 1]) {
          const seatG = new THREE.Group();
          seatG.position.set(side * rx * 0.42, floorY + 0.24, zSeat);
          seatG.add(new THREE.Mesh(track(new THREE.BoxGeometry(rx * 0.38, 0.24, 0.56)), cabinSeatMat));
          const back = new THREE.Mesh(track(new THREE.BoxGeometry(rx * 0.36, ry * 0.48, 0.14)), cabinSeatMat);
          back.position.set(0, ry * 0.26, r % 2 === 0 ? 0.22 : -0.22);
          seatG.add(back);
          const head = new THREE.Mesh(track(new THREE.BoxGeometry(rx * 0.28, 0.14, 0.16)), seatHeadrestMat);
          head.position.set(0, ry * 0.48, r % 2 === 0 ? 0.22 : -0.22);
          seatG.add(head);
          airframeGroup.add(seatG);
        }
        if (r === 1) {
          const table = new THREE.Mesh(track(new THREE.BoxGeometry(rx * 0.88, 0.06, 0.52)), woodTrimMat);
          table.position.set(0, floorY + 0.56, zSeat - cabLen * 0.11);
          airframeGroup.add(table);
        }
      }
    } else if (isGA) {
      // Compact touring cabin seats + rear baggage shelf
      const seatRows = 2;
      for (let r = 0; r < seatRows; r++) {
        const zSeat = cabCenterZ - cabLen * 0.22 + r * cabLen * 0.42;
        for (const side of [-1, 1]) {
          const sg = new THREE.Group();
          sg.position.set(side * rx * 0.36, floorY + 0.22, zSeat);
          sg.add(new THREE.Mesh(track(new THREE.BoxGeometry(rx * 0.42, 0.2, 0.46)), cabinSeatMat));
          const back = new THREE.Mesh(track(new THREE.BoxGeometry(rx * 0.4, ry * 0.44, 0.12)), cabinSeatMat);
          back.position.set(0, ry * 0.24, 0.18);
          sg.add(back);
          airframeGroup.add(sg);
        }
      }
      addBaggageRack(cabCenterZ + cabLen * 0.36);
    } else {
      // Commercial airliner cabin: forward & aft lavatories, aft baggage rack, contoured multi-part seat rows with headrests & seatback IFE glow
      addLavatoryModule(cabCenterZ - cabLen * 0.42, -1);
      addLavatoryModule(cabCenterZ + cabLen * 0.34, 1);
      addBaggageRack(cabCenterZ + cabLen * 0.44);

      const seatStartZ = cabCenterZ - cabLen * 0.3;
      const seatSpanZ = cabLen * 0.56;
      const seatRows = Math.min(14, Math.max(6, Math.round(seatSpanZ / 1.45)));
      const isWidebody = rx >= 2.25;
      const cushionGeo = track(new THREE.BoxGeometry(rx * (isWidebody ? 0.34 : 0.44), Math.max(0.16, ry * 0.1), 0.52));
      const backGeo = track(new THREE.BoxGeometry(rx * (isWidebody ? 0.33 : 0.42), ry * 0.38, 0.12));
      const headGeo = track(new THREE.BoxGeometry(rx * (isWidebody ? 0.24 : 0.3), Math.max(0.11, ry * 0.09), 0.13));
      const ifeGeo = track(new THREE.PlaneGeometry(Math.max(0.14, rx * 0.12), Math.max(0.1, ry * 0.07)));

      for (let r = 0; r < seatRows; r++) {
        const zSeat = seatStartZ + (r / Math.max(1, seatRows - 1)) * seatSpanZ;
        const xSlots = isWidebody ? [-0.62, 0, 0.62] : [-0.46, 0.46];
        for (const xf of xSlots) {
          const seatX = xf * rx;
          const sg = new THREE.Group();
          sg.position.set(seatX, floorY + 0.16, zSeat);

          const cushion = new THREE.Mesh(cushionGeo, cabinSeatMat);
          sg.add(cushion);

          const back = new THREE.Mesh(backGeo, cabinSeatMat);
          back.position.set(0, ry * 0.22, 0.2);
          back.rotation.x = 0.12;
          sg.add(back);

          const head = new THREE.Mesh(headGeo, seatHeadrestMat);
          head.position.set(0, ry * 0.41, 0.23);
          sg.add(head);

          // Glowing seatback IFE screen on rear face of seat
          const ife = new THREE.Mesh(ifeGeo, ifeScreenMat);
          ife.position.set(0, ry * 0.26, 0.275);
          sg.add(ife);

          airframeGroup.add(sg);
        }
      }
    }
  }

  // Sculpted Karman Wing-Root Belly Fairing + Metallic APU Tailcone + Dorsal Antennas
  const isFighterOrSR71 = isFighterInterior;
  if (!isFighterOrSR71 && bp.wingMountYFrac < 0.2) {
    const fairingLen = L * 0.28;
    const fairingGeo = track(new THREE.CapsuleGeometry(rx * 0.72, fairingLen, 10, 16));
    fairingGeo.rotateX(Math.PI / 2);
    fairingGeo.scale(1.18, 0.54, 1.0);
    const fairing = new THREE.Mesh(fairingGeo, primarySolidMat);
    fairing.position.set(0, -ry * 0.56, L * 0.02);
    skinGroup.add(fairing);
  }
  if (!isFighterOrSR71) {
    // Metallic APU tail exhaust cone
    const apu = new THREE.Mesh(
      track(new THREE.CylinderGeometry(rx * 0.09, rx * 0.16, Math.max(0.45, L * 0.025), 12)),
      darkMetalMat
    );
    apu.rotation.x = Math.PI / 2;
    apu.position.set(0, ry * 0.06, halfL + 0.06);
    skinGroup.add(apu);

    // Dorsal SATCOM hump & VHF blade antenna for airliners/bizjets
    if (L > 15) {
      const satcom = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(rx * 0.18, L * 0.06, 6, 12)),
        primarySolidMat
      );
      satcom.rotation.x = Math.PI / 2;
      satcom.scale.set(1.0, 0.45, 1.0);
      satcom.position.set(0, ry * 0.99, L * 0.16);
      skinGroup.add(satcom);

      const vhf = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.06, Math.max(0.28, ry * 0.2), Math.max(0.32, L * 0.015))),
        primarySolidMat
      );
      vhf.position.set(0, ry * 1.04, -L * 0.16);
      skinGroup.add(vhf);
    }
  }

  // Helper: Builds a proud, unmistakable EXTERIOR COCKPIT WINDSHIELD / BUBBLE CANOPY + full interior deck!
  // Every pane sits cleanly OUTSIDE the fuselage nose contour (never buried inside the white lathe skin).
  const addTransparentCockpit = (
    cx: number,
    cy: number,
    cz: number,
    width: number,
    height: number,
    depth: number,
    isFighterBubble = false
  ) => {
    const ckGroup = new THREE.Group();
    ckGroup.position.set(cx, cy, cz);

    // Interior dark cockpit backing tub + PFD/ND console visible through the tinted glass
    const tub = new THREE.Mesh(
      track(new THREE.BoxGeometry(width * 0.78, height * 0.48, depth * 0.72)),
      cockpitTubMat
    );
    tub.position.set(0, -height * 0.1, depth * 0.08);
    ckGroup.add(tub);

    const panelScreen = new THREE.Mesh(
      track(new THREE.PlaneGeometry(width * 0.68, height * 0.24)),
      cockpitPanelMat
    );
    panelScreen.position.set(0, height * 0.05, -depth * 0.14);
    ckGroup.add(panelScreen);

    if (isFighterBubble) {
      // Ejection seat + headrest + glowing green HUD combiner
      const ejSeat = new THREE.Mesh(
        track(new THREE.BoxGeometry(width * 0.42, height * 0.74, depth * 0.22)),
        cockpitFrameMat
      );
      ejSeat.position.set(0, height * 0.16, depth * 0.14);
      ckGroup.add(ejSeat);
      const ejHead = new THREE.Mesh(
        track(new THREE.BoxGeometry(width * 0.34, height * 0.2, depth * 0.2)),
        seatHeadrestMat
      );
      ejHead.position.set(0, height * 0.56, depth * 0.16);
      ckGroup.add(ejHead);
      const hudGlass = new THREE.Mesh(
        track(new THREE.PlaneGeometry(width * 0.3, height * 0.28)),
        cockpitHudMat
      );
      hudGlass.position.set(0, height * 0.34, -depth * 0.2);
      hudGlass.rotation.x = -0.35;
      ckGroup.add(hudGlass);

      // Raised panoramic bubble canopy clearly projecting above the fighter spine
      const bubbleGeo = track(new THREE.CapsuleGeometry(width * 0.48, depth * 0.74, 14, 20));
      bubbleGeo.rotateX(Math.PI / 2);
      bubbleGeo.scale(1.0, (height / Math.max(0.2, width)) * 1.18, 1.0);
      const bubble = new THREE.Mesh(bubbleGeo, glassMat);
      bubble.position.set(0, height * 0.26, 0);
      bubble.renderOrder = 6;
      ckGroup.add(bubble);

      // Base canopy seal collar + arched center bow frame
      const collarGeo = track(new THREE.TorusGeometry(width * 0.49, Math.max(0.035, width * 0.045), 8, 22));
      collarGeo.rotateX(Math.PI / 2);
      collarGeo.scale(1.0, (depth * 0.88) / Math.max(0.2, width), 1.0);
      const collar = new THREE.Mesh(collarGeo, cockpitFrameMat);
      collar.position.set(0, height * 0.06, 0);
      ckGroup.add(collar);

      const bow = new THREE.Mesh(
        track(new THREE.TorusGeometry(width * 0.49, Math.max(0.03, width * 0.038), 8, 18, Math.PI)),
        cockpitFrameMat
      );
      bow.scale.set(1.0, (height / Math.max(0.2, width)) * 1.18, 1.0);
      bow.position.set(0, height * 0.24, -depth * 0.14);
      ckGroup.add(bow);
    } else {
      // Twin cockpit seats + headrests + glowing screens right behind the windshield panes
      for (const side of [-1, 1]) {
        const seat = new THREE.Mesh(
          track(new THREE.BoxGeometry(width * 0.24, height * 0.5, depth * 0.2)),
          cabinSeatMat
        );
        seat.position.set(side * width * 0.22, height * 0.08, depth * 0.16);
        ckGroup.add(seat);
        const hr = new THREE.Mesh(
          track(new THREE.BoxGeometry(width * 0.18, height * 0.16, depth * 0.15)),
          seatHeadrestMat
        );
        hr.position.set(side * width * 0.22, height * 0.34, depth * 0.18);
        ckGroup.add(hr);
      }

      // Wraparound sculpted 6-pane commercial/bizjet/GA windshield band proud of nose curvature!
      const paneAngles = [-0.88, -0.52, -0.18, 0.18, 0.52, 0.88];
      const paneW = width * 0.22;
      const paneH = Math.max(0.26, height * 0.92);
      const paneThick = Math.max(0.045, width * 0.035);
      const arcRx = width * 0.52;
      const arcRz = Math.max(0.45, depth * 0.56);

      // Dark backing sill arc behind the glass panes so they never wash out against white fuselage
      const sillArc = new THREE.Mesh(
        track(
          new THREE.CylinderGeometry(
            arcRx * 1.0,
            arcRx * 1.03,
            paneH * 1.14,
            24,
            1,
            true,
            Math.PI - 1.12,
            2.24
          )
        ),
        cockpitFrameMat
      );
      sillArc.scale.set(1, 1, arcRz / Math.max(0.2, arcRx));
      sillArc.position.set(0, height * 0.12, depth * 0.14);
      sillArc.rotation.x = 0.36;
      ckGroup.add(sillArc);

      // Individual angled glossy dark-tinted glass panes framed by aluminum/charcoal mullions
      for (let i = 0; i < paneAngles.length; i++) {
        const a = paneAngles[i];
        const px = Math.sin(a) * arcRx;
        const pz = depth * 0.14 - Math.cos(a) * arcRz;
        const pane = new THREE.Mesh(
          track(new THREE.BoxGeometry(paneW, paneH, paneThick)),
          glassMat
        );
        pane.position.set(px, height * 0.16, pz);
        pane.rotation.order = 'YXZ';
        pane.rotation.y = -a;
        pane.rotation.x = 0.42;
        pane.renderOrder = 6;
        ckGroup.add(pane);
      }

      // Crisp exterior dark windshield pillars (center + inner + outer) & eyebrow/sill bars
      const pillarAngles = [-1.06, -0.7, -0.35, 0, 0.35, 0.7, 1.06];
      const barThick = Math.max(0.035, width * 0.032);
      for (const a of pillarAngles) {
        const px = Math.sin(a) * (arcRx + 0.02);
        const pz = depth * 0.14 - Math.cos(a) * (arcRz + 0.02);
        const pillar = new THREE.Mesh(
          track(new THREE.BoxGeometry(barThick, paneH * 1.08, barThick * 1.35)),
          cockpitFrameMat
        );
        pillar.position.set(px, height * 0.16, pz);
        pillar.rotation.order = 'YXZ';
        pillar.rotation.y = -a;
        pillar.rotation.x = 0.42;
        pillar.renderOrder = 7;
        ckGroup.add(pillar);
      }

      // Top eyebrow frame + bottom sill frame
      for (const [yOff, zOff] of [
        [paneH * 0.52, depth * 0.2],
        [-paneH * 0.36, -depth * 0.02],
      ]) {
        const rail = new THREE.Mesh(
          track(
            new THREE.TorusGeometry(
              arcRx * 1.02,
              barThick * 0.68,
              8,
              22,
              2.16
            )
          ),
          cockpitFrameMat
        );
        rail.scale.set(1, (arcRz * 1.02) / Math.max(0.2, arcRx), 1);
        rail.rotation.x = Math.PI / 2 - 0.06;
        rail.rotation.z = -Math.PI * 0.5 - 1.08;
        rail.position.set(0, height * 0.16 + yOff, depth * 0.14 + zOff);
        rail.renderOrder = 7;
        ckGroup.add(rail);
      }
    }

    skinGroup.add(ckGroup);
  };

  // =========================================================================
  // 2. SIGNATURE FUSELAGE SPECIAL FEATURES + REAL EXTERIOR COCKPIT GLASS
  // =========================================================================
  if (bp.fuseProfile === 'hump_747') {
    const humpLen = L * (bp.humpLengthFrac ?? 0.36);
    const humpGeo = track(new THREE.CapsuleGeometry(rx * 0.66, humpLen * 0.68, 12, 20));
    humpGeo.rotateX(Math.PI / 2);
    humpGeo.scale(1.0, 0.88, 1.0);
    const hump = new THREE.Mesh(humpGeo, primarySolidMat);
    hump.position.set(0, ry * 0.62, -halfL * 0.44);
    hump.castShadow = true;
    skinGroup.add(hump);

    // Proud dark-tinted upper-deck cockpit windshield on the front of the 747 hump!
    addTransparentCockpit(
      0,
      ry * 0.86,
      -halfL * 0.44 - humpLen * 0.48,
      rx * 1.24,
      ry * 0.42,
      humpLen * 0.22,
      false
    );

    // Upper-deck tinted cabin side windows
    const upperWinCount = bp.humpLengthFrac && bp.humpLengthFrac > 0.38 ? 14 : 10;
    for (const side of [-1, 1]) {
      for (let i = 0; i < upperWinCount; i++) {
        const uw = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.34, 0.28)), windowGlazeMat);
        uw.position.set(
          side * rx * 0.67,
          ry * 0.82,
          -halfL * 0.44 - humpLen * 0.24 + i * (humpLen * 0.046)
        );
        skinGroup.add(uw);
      }
    }
  } else if (bp.fuseProfile === 'an225_cargo') {
    const dorsalSpine = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(rx * 0.56, L * 0.52, 8, 16)),
      primarySolidMat
    );
    dorsalSpine.rotation.x = Math.PI / 2;
    dorsalSpine.scale.set(1.08, 0.48, 1.0);
    dorsalSpine.position.set(0, ry * 0.84, -L * 0.04);
    skinGroup.add(dorsalSpine);
    for (const side of [-1, 1]) {
      const mount = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 1.1, 2.2)), darkMetalMat);
      mount.position.set(side * rx * 0.45, ry * 1.1, -L * 0.02);
      skinGroup.add(mount);
    }
    const visorRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(rx * 0.96, 0.08, 8, 28)),
      darkMetalMat
    );
    visorRing.position.set(0, 0, -halfL + L * 0.14);
    skinGroup.add(visorRing);
    const tAn = 0.14;
    const rAn = getFuseRadiusFrac(tAn);
    addTransparentCockpit(0, ry * rAn * 0.72, -halfL + L * tAn, rx * rAn * 1.85, ry * 0.42, 2.8, false);
  } else if (bp.fuseProfile === 'sr71_chine_dart') {
    const chineShape: Array<[number, number]> = [
      [0, -halfL * 0.96],
      [rx * 1.95, -halfL * 0.42],
      [rx * 2.15, halfL * 0.1],
      [rx * 1.65, halfL * 0.72],
      [0, halfL * 0.88],
    ];
    for (const side of [-1, 1]) {
      const pts = chineShape.map(([x, z]) => [side * x, z] as [number, number]);
      if (side < 0) pts.reverse();
      const chine = buildSweptSurfaceMesh(pts, 0.24, primarySolidMat);
      chine.rotation.x = Math.PI / 2;
      chine.position.y = -0.04;
      skinGroup.add(chine);
    }
    const rSr1 = getFuseRadiusFrac(0.27);
    const rSr2 = getFuseRadiusFrac(0.36);
    addTransparentCockpit(0, ry * rSr1 * 0.94, -halfL * 0.46, rx * 1.05, ry * 0.72, 2.6, true);
    addTransparentCockpit(0, ry * rSr2 * 0.9, -halfL * 0.28, rx * 0.98, ry * 0.64, 1.9, true);
  } else if (bp.fuseProfile === 'stealth_f22' || bp.fuseProfile === 'carrier_f18') {
    const rFt = getFuseRadiusFrac(0.33);
    addTransparentCockpit(0, ry * rFt * 0.92, -halfL * 0.34, rx * 1.12, ry * 0.88, L * 0.24, true);

    for (const side of [-1, 1]) {
      const intake = new THREE.Mesh(
        track(new THREE.BoxGeometry(rx * 0.62, ry * 0.88, L * 0.36)),
        primarySolidMat
      );
      intake.position.set(side * rx * 0.96, -ry * 0.04, -L * 0.02);
      if (bp.fuseProfile === 'stealth_f22') {
        intake.rotation.z = side * -0.22;
      }
      skinGroup.add(intake);

      const intakeHole = new THREE.Mesh(
        track(new THREE.BoxGeometry(rx * 0.5, ry * 0.7, 0.22)),
        fanBackMat
      );
      intakeHole.position.set(side * rx * 0.96, -ry * 0.04, -L * 0.2);
      skinGroup.add(intakeHole);
    }

    if (bp.hasDropTanks) {
      const tank = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.32, 3.6, 8, 12)), wingMat);
      tank.rotation.x = Math.PI / 2;
      tank.position.set(0, -ry * 1.16, 0.2);
      airframeGroup.add(tank);
    }
  } else if (bp.fuseProfile === 'tu144_droop_canard') {
    const droop = new THREE.Mesh(
      track(new THREE.ConeGeometry(rx * 0.58, L * 0.15, 20)),
      primarySolidMat
    );
    droop.rotation.x = -Math.PI / 2 + 0.07;
    droop.position.set(0, -ry * 0.22, -halfL - L * 0.04);
    skinGroup.add(droop);

    const tTu = 0.2;
    const rTu = getFuseRadiusFrac(tTu);
    addTransparentCockpit(0, ry * rTu * 0.72, -halfL + L * tTu, rx * rTu * 1.92, ry * 0.48, 2.7, false);
  } else if (bp.fuseProfile === 'area_rule_coke') {
    const needle = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.03, 0.16, 2.8, 12)),
      chromeMat
    );
    needle.rotation.x = Math.PI / 2;
    needle.position.set(0, 0, -halfL - 1.3);
    skinGroup.add(needle);

    const tCk = 0.2;
    const rCk = getFuseRadiusFrac(tCk);
    addTransparentCockpit(0, ry * rCk * 0.72, -halfL + L * tCk, rx * rCk * 1.88, ry * 0.46, 2.8, false);
  } else {
    const isGA = bp.fuseProfile === 'ga_high_cabin' || bp.fuseProfile === 'ga_low_sleek';
    const tGlass = isGA ? 0.28 : 0.135;
    const rGlass = getFuseRadiusFrac(tGlass);
    const glassZ = -halfL + L * tGlass;
    const glassY = ry * rGlass * (isGA ? 0.72 : 0.62);
    const glassW = rx * rGlass * (isGA ? 1.88 : 1.94);
    const glassH = ry * (isGA ? 0.54 : 0.46);
    const glassD = Math.max(1.25, L * (isGA ? 0.095 : 0.068));

    addTransparentCockpit(0, glassY, glassZ, glassW, glassH, glassD, false);

    // Airbus A350 / A330neo / A321neo signature sleek dark Zorro eyebrow mask framing the windshield!
    if (bp.hasZorroMask) {
      const maskGeo = track(new THREE.TorusGeometry(glassW * 0.54, 0.09, 8, 24, Math.PI));
      const mask = new THREE.Mesh(maskGeo, cockpitFrameMat);
      mask.scale.set(1, (glassD * 0.58) / Math.max(0.2, glassW * 0.54), 1);
      mask.position.set(0, glassY + glassH * 0.06, glassZ + glassD * 0.04);
      mask.rotation.x = Math.PI * 0.5;
      skinGroup.add(mask);
    }
  }

  // Cessna 208B Grand Caravan iconic underbelly cargo pod
  if (bp.hasVentralPod) {
    const pod = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(rx * 0.62, L * 0.42, 8, 14)),
      accentMat
    );
    pod.rotation.x = Math.PI / 2;
    pod.scale.set(1.0, 0.55, 1.0);
    pod.position.set(0, -ry * 1.08, -L * 0.04);
    skinGroup.add(pod);
  }

  // Forward Canards (Tu-144 retractable mustache canards & Piaggio P.180 Avanti fixed nose wing!)
  if (bp.hasCanards) {
    const canardSpan = bp.fuseProfile === 'tu144_droop_canard' ? 3.2 : 1.95;
    const canardChord = bp.fuseProfile === 'tu144_droop_canard' ? 1.8 : 0.72;
    const canardZ = bp.fuseProfile === 'tu144_droop_canard' ? -halfL + L * 0.21 : -halfL + L * 0.13;
    const canardY = bp.fuseProfile === 'tu144_droop_canard' ? ry * 0.58 : -ry * 0.18;
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * rx * 0.62, canardY, canardZ);
      const pts: Array<[number, number]> = [
        [0, -canardChord * 0.5],
        [side * canardSpan, canardChord * 0.25],
        [side * canardSpan, canardChord * 0.65],
        [0, canardChord * 0.5],
      ];
      if (side < 0) pts.reverse();
      const mesh = buildSweptSurfaceMesh(pts, 0.12, wingMat);
      mesh.rotation.x = Math.PI / 2;
      pivot.add(mesh);
      airframeGroup.add(pivot);
      canardPivots.push({ pivot, side });
    }
  }

  // =========================================================================
  // 3. UNIQUE SCULPTED WINGS, WINGLETS, FLAPS & AILERONS
  // =========================================================================
  const halfSpan = bp.wingspanM * 0.5;
  const wingY = ry * bp.wingMountYFrac;
  const wingDihedralRad = THREE.MathUtils.degToRad(bp.wingDihedralDeg);

  for (const side of [-1, 1]) {
    const wingGroup = new THREE.Group();
    wingGroup.position.set(0, wingY, 0);
    wingGroup.rotation.z = side * wingDihedralRad;

    let wingPts: Array<[number, number]> = [];
    let wingThickness = Math.max(0.16, Math.min(1.05, bp.wingspanM * 0.015));
    let tipZ = 0;
    let tipChord = 1.2;

    if (bp.wingStyle === 'gull_supersonic') {
      wingPts = [
        [side * rx * 0.6, -L * 0.16],
        [side * halfSpan * 0.38, -L * 0.02],
        [side * halfSpan * 0.74, L * 0.18],
        [side * halfSpan, L * 0.34],
        [side * halfSpan * 0.94, L * 0.42],
        [side * halfSpan * 0.52, L * 0.34],
        [side * rx * 0.6, L * 0.38],
      ];
      wingThickness = 0.36;
      tipZ = L * 0.38;
      tipChord = L * 0.08;
    } else if (bp.wingStyle === 'double_delta') {
      wingPts = [
        [side * rx * 0.55, -L * 0.2],
        [side * halfSpan * 0.42, L * 0.06],
        [side * halfSpan, L * 0.36],
        [side * halfSpan, L * 0.45],
        [side * rx * 0.55, L * 0.42],
      ];
      wingThickness = 0.42;
      tipZ = L * 0.4;
      tipChord = L * 0.09;
    } else if (bp.wingStyle === 'sr71_delta') {
      wingPts = [
        [side * rx * 0.85, -L * 0.04],
        [side * halfSpan, L * 0.32],
        [side * halfSpan * 0.92, L * 0.42],
        [side * rx * 0.85, L * 0.4],
      ];
      wingThickness = 0.24;
      tipZ = L * 0.37;
      tipChord = 2.4;
    } else if (bp.wingStyle === 'diamond_stealth') {
      wingPts = [
        [side * rx * 0.8, -L * 0.14],
        [side * halfSpan, L * 0.14],
        [side * halfSpan, L * 0.24],
        [side * rx * 0.8, L * 0.28],
      ];
      wingThickness = 0.22;
      tipZ = L * 0.19;
      tipChord = 1.9;
    } else if (bp.wingStyle === 'lerx_fighter') {
      wingPts = [
        [side * rx * 0.65, -L * 0.36],
        [side * rx * 1.45, -L * 0.14],
        [side * halfSpan, L * 0.08],
        [side * halfSpan, L * 0.2],
        [side * rx * 0.85, L * 0.22],
      ];
      wingThickness = 0.2;
      tipZ = L * 0.14;
      tipChord = 2.1;
    } else if (bp.wingStyle === 'high_strut' || bp.wingStyle === 'high_regional' || bp.wingStyle === 'low_ga') {
      const rootChord = Math.max(1.5, L * 0.19);
      tipChord = rootChord * (bp.wingStyle === 'high_strut' ? 0.8 : 0.48);
      const sweepOffset = Math.tan(THREE.MathUtils.degToRad(bp.wingSweepDeg)) * halfSpan;
      const zStart = bp.fuseProfile === 'piaggio_push' ? L * 0.06 : -L * 0.1;
      wingPts = [
        [side * rx * 0.55, zStart],
        [side * halfSpan, zStart + sweepOffset],
        [side * halfSpan, zStart + sweepOffset + tipChord],
        [side * rx * 0.55, zStart + rootChord],
      ];
      tipZ = zStart + sweepOffset + tipChord * 0.5;
    } else {
      const rootChord = Math.max(2.4, L * 0.2);
      tipChord = rootChord * 0.3;
      const sweepOffset = Math.tan(THREE.MathUtils.degToRad(bp.wingSweepDeg)) * halfSpan;
      const zStart = -L * 0.12;
      wingPts = [
        [side * rx * 0.62, zStart],
        [side * halfSpan, zStart + sweepOffset],
        [side * halfSpan, zStart + sweepOffset + tipChord],
        [side * rx * 0.62, zStart + rootChord],
      ];
      tipZ = zStart + sweepOffset + tipChord * 0.5;
    }

    if (side < 0) wingPts = [...wingPts].reverse();
    const wingMesh = buildSweptSurfaceMesh(wingPts, wingThickness, wingMat);
    wingMesh.rotation.x = Math.PI / 2;
    wingMesh.castShadow = true;
    wingMesh.receiveShadow = true;
    wingGroup.add(wingMesh);

    // Tapered Swept Wingtip Devices (Extruded Aerodynamic Fins instead of flat blocks!)
    const addTaperedWinglet = (h: number, cantZ: number, sweepX = 0, ySign = 1) => {
      const wlPts: Array<[number, number]> = [
        [0, 0],
        [tipChord * 0.52, ySign * h],
        [tipChord * 0.96, ySign * h],
        [tipChord * 0.86, 0],
      ];
      if (ySign < 0) wlPts.reverse();
      const wl = buildSweptSurfaceMesh(wlPts, 0.11, accentMat);
      wl.rotation.y = -Math.PI / 2;
      wl.rotation.z = side * cantZ;
      wl.rotation.x = sweepX;
      wl.position.set(side * halfSpan, 0, tipZ - tipChord * 0.42);
      wingGroup.add(wl);
    };

    if (bp.wingtipStyle === 'blended_winglet' || bp.wingtipStyle === 'sharklet' || bp.wingtipStyle === 'canted_744') {
      const h = Math.max(0.85, bp.wingspanM * (bp.wingtipStyle === 'sharklet' ? 0.072 : 0.06));
      addTaperedWinglet(h, bp.wingtipStyle === 'canted_744' ? -0.42 : -0.22, 0, 1);
    } else if (bp.wingtipStyle === 'split_scimitar') {
      const h = Math.max(1.2, bp.wingspanM * 0.068);
      addTaperedWinglet(h, -0.22, 0, 1);
      addTaperedWinglet(h * 0.56, 0.28, 0, -1);
    } else if (bp.wingtipStyle === 'curled_a350') {
      const h = Math.max(1.8, bp.wingspanM * 0.075);
      addTaperedWinglet(h, -0.38, -0.22, 1);
    } else if (bp.wingtipStyle === 'folding_777x' || bp.wingtipStyle === 'raked') {
      const extLen = bp.wingspanM * (bp.wingtipStyle === 'folding_777x' ? 0.056 : 0.048);
      const rPts: Array<[number, number]> = [
        [0, -tipChord * 0.45],
        [side * extLen, tipChord * 0.18],
        [side * extLen, tipChord * 0.52],
        [0, tipChord * 0.45],
      ];
      if (side < 0) rPts.reverse();
      const raked = buildSweptSurfaceMesh(rPts, 0.16, accentMat);
      raked.rotation.x = Math.PI / 2;
      raked.position.set(side * halfSpan, 0.05, tipZ);
      wingGroup.add(raked);
    } else if (bp.wingtipStyle === 'missile_rail') {
      const rail = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 2.7, 10)), darkMetalMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side * (halfSpan + 0.12), 0, tipZ);
      wingGroup.add(rail);
    }

    // Diagonal Wing Struts for Cessna 152, 182T, 208B Caravan & DHC-2 Beaver
    if (bp.hasWingStruts) {
      const strutLen = Math.hypot(halfSpan * 0.52, ry * 1.4);
      const strut = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.055, 0.055, strutLen, 8)),
        darkMetalMat
      );
      strut.position.set(side * (rx * 0.6 + halfSpan * 0.24), -ry * 0.68, -L * 0.02);
      strut.rotation.z = side * Math.atan2(halfSpan * 0.48, ry * 1.32);
      wingGroup.add(strut);
    }

    // Animated Trailing-Edge Flaps & Ailerons (streamlined thin profiles)
    const flapPivot = new THREE.Group();
    flapPivot.position.set(side * halfSpan * 0.36, -wingThickness * 0.18, tipZ * 0.45 + 0.55);
    const flapMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(halfSpan * 0.34, wingThickness * 0.34, Math.max(0.45, tipChord * 0.44))),
      wingMat
    );
    flapPivot.add(flapMesh);
    wingGroup.add(flapPivot);
    flapPivots.push(flapPivot);

    const aileronPivot = new THREE.Group();
    aileronPivot.position.set(side * halfSpan * 0.76, -wingThickness * 0.12, tipZ * 0.85 + 0.42);
    const aileronMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(halfSpan * 0.24, wingThickness * 0.3, Math.max(0.35, tipChord * 0.34))),
      accentMat
    );
    aileronPivot.add(aileronMesh);
    wingGroup.add(aileronPivot);
    aileronPivots.push({ pivot: aileronPivot, side });

    // Wingtip Navigation Lights (Red Left, Green Right)
    const navMat = track(new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2a3c : 0x22ff66 }));
    const navBulb = new THREE.Mesh(
      track(new THREE.SphereGeometry(Math.max(0.1, bp.wingspanM * 0.008), 8, 8)),
      navMat
    );
    navBulb.position.set(side * halfSpan, 0.06, tipZ - tipChord * 0.3);
    wingGroup.add(navBulb);

    airframeGroup.add(wingGroup);
  }

  // =========================================================================
  // 4. UNIQUE EMPENNAGE / TAIL CONFIGURATIONS
  // =========================================================================
  const tailZ = halfL * 0.76;
  const tailH = bp.tailHeightM;
  const finRootChord = Math.max(1.6, L * 0.16);

  const addVerticalFin = (xPos: number, yPos: number, zPos: number, height: number, cantRad = 0) => {
    const finGroup = new THREE.Group();
    finGroup.position.set(xPos, yPos, zPos);
    finGroup.rotation.z = cantRad;

    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(finRootChord * 0.45, height);
    finShape.lineTo(finRootChord * 1.04, height);
    finShape.lineTo(finRootChord * 0.92, 0);
    finShape.closePath();

    const finGeo = track(
      new THREE.ExtrudeGeometry(finShape, {
        depth: Math.max(0.14, rx * 0.2),
        bevelEnabled: true,
        bevelSize: 0.08,
        bevelThickness: 0.06,
        bevelSegments: 3,
      })
    );
    // Normalize vertical fin UVs into [0..1] so drawAirlineTailLogo maps crisp & centered!
    finGeo.computeBoundingBox();
    const bb = finGeo.boundingBox!;
    const bbW = Math.max(0.01, bb.max.x - bb.min.x);
    const bbH = Math.max(0.01, bb.max.y - bb.min.y);
    const fPos = finGeo.attributes.position;
    const fUv = finGeo.attributes.uv;
    for (let i = 0; i < fPos.count; i++) {
      fUv.setXY(i, (fPos.getX(i) - bb.min.x) / bbW, (fPos.getY(i) - bb.min.y) / bbH);
    }
    fUv.needsUpdate = true;

    finGeo.translate(-finRootChord * 0.45, 0, -Math.max(0.14, rx * 0.2) * 0.5);
    finGeo.rotateY(-Math.PI / 2);
    const finMesh = new THREE.Mesh(finGeo, tailMat);
    finMesh.castShadow = true;
    finGroup.add(finMesh);

    const rudderPivot = new THREE.Group();
    rudderPivot.position.set(0, height * 0.48, finRootChord * 0.52);
    const rudderMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(Math.max(0.09, rx * 0.14), height * 0.78, finRootChord * 0.24)),
      accentMat
    );
    rudderPivot.add(rudderMesh);
    finGroup.add(rudderPivot);
    rudderPivots.push(rudderPivot);

    airframeGroup.add(finGroup);
  };

  const addHorizontalStab = (yPos: number, spanScale = 0.34, zOffset = 0) => {
    const hHalfSpan = bp.wingspanM * spanScale * 0.5;
    const hChord = Math.max(0.95, L * 0.09);
    for (const side of [-1, 1]) {
      let pts: Array<[number, number]> = [
        [0, -hChord * 0.5],
        [side * hHalfSpan, hChord * 0.22],
        [side * hHalfSpan, hChord * 0.72],
        [0, hChord * 0.52],
      ];
      if (side < 0) pts = [...pts].reverse();
      const stab = buildSweptSurfaceMesh(pts, Math.max(0.1, rx * 0.15), wingMat);
      stab.rotation.x = Math.PI / 2;
      stab.position.set(0, yPos, tailZ + zOffset);
      airframeGroup.add(stab);

      const elevPivot = new THREE.Group();
      elevPivot.position.set(side * hHalfSpan * 0.48, yPos, tailZ + zOffset + hChord * 0.52);
      const elev = new THREE.Mesh(
        track(new THREE.BoxGeometry(hHalfSpan * 0.76, Math.max(0.08, rx * 0.11), hChord * 0.28)),
        accentMat
      );
      elevPivot.add(elev);
      airframeGroup.add(elevPivot);
      elevatorPivots.push(elevPivot);
    }
    return hHalfSpan;
  };

  if (bp.tailStyle === 'conventional') {
    addVerticalFin(0, ry * 0.55, tailZ, tailH, 0);
    addHorizontalStab(ry * 0.18, 0.34, 0.3);
  } else if (bp.tailStyle === 't_tail') {
    addVerticalFin(0, ry * 0.55, tailZ, tailH, 0);
    addHorizontalStab(ry * 0.55 + tailH * 0.94, 0.32, finRootChord * 0.32);
  } else if (bp.tailStyle === 'cruciform') {
    addVerticalFin(0, ry * 0.55, tailZ, tailH, 0);
    addHorizontalStab(ry * 0.55 + tailH * 0.42, 0.33, finRootChord * 0.15);
  } else if (bp.tailStyle === 'twin_h_tail') {
    const hHalfSpan = addHorizontalStab(ry * 0.65, 0.38, 0.4);
    addVerticalFin(-hHalfSpan * 0.96, ry * 0.32, tailZ + 0.7, tailH * 0.82, 0);
    addVerticalFin(hHalfSpan * 0.96, ry * 0.32, tailZ + 0.7, tailH * 0.82, 0);
  } else if (bp.tailStyle === 'twin_canted_out') {
    const xSep = rx * 0.95;
    addVerticalFin(-xSep, ry * 0.42, tailZ - L * 0.04, tailH, 0.36);
    addVerticalFin(xSep, ry * 0.42, tailZ - L * 0.04, tailH, -0.36);
    addHorizontalStab(0.0, 0.56, L * 0.04);
  } else if (bp.tailStyle === 'twin_canted_in') {
    const podX = halfSpan * 0.46;
    addVerticalFin(-podX, 0.85, tailZ - L * 0.06, tailH, -0.26);
    addVerticalFin(podX, 0.85, tailZ - L * 0.06, tailH, 0.26);
  } else if (bp.tailStyle === 'delta_tall') {
    addVerticalFin(0, ry * 0.55, tailZ, tailH, 0);
  } else if (bp.tailStyle === 'v_tail') {
    addVerticalFin(-0.18, ry * 0.38, tailZ, tailH * 1.05, 0.82);
    addVerticalFin(0.18, ry * 0.38, tailZ, tailH * 1.05, -0.82);
  }

  // =========================================================================
  // 5. UNIQUE PROPULSION + REALISTIC SPINNING FAN BLADES, SPIRAL CONES & BLUR DISCS
  // =========================================================================
  const addPropeller = (parent: THREE.Object3D, zLocal: number, radius: number, blades: number, side: number) => {
    const hub = new THREE.Group();
    hub.position.set(0, 0, zLocal);
    const spinner = new THREE.Mesh(
      track(new THREE.ConeGeometry(radius * 0.16, radius * 0.38, 16)),
      spinnerSpiralMat
    );
    spinner.rotation.x = zLocal < 0 ? -Math.PI / 2 : Math.PI / 2;
    hub.add(spinner);

    for (let b = 0; b < blades; b++) {
      const ang = (b / blades) * Math.PI * 2;
      const blade = new THREE.Mesh(
        track(new THREE.BoxGeometry(radius * 0.105, radius, 0.035)),
        darkMetalMat
      );
      blade.position.set(Math.cos(ang) * radius * 0.5, Math.sin(ang) * radius * 0.5, 0);
      blade.rotation.z = ang - Math.PI / 2;
      blade.rotation.y = 0.22; // real blade pitch twist
      hub.add(blade);
      const tip = new THREE.Mesh(
        track(new THREE.BoxGeometry(radius * 0.11, radius * 0.12, 0.04)),
        accentMat
      );
      tip.position.set(Math.cos(ang) * radius * 0.94, Math.sin(ang) * radius * 0.94, 0);
      tip.rotation.z = ang - Math.PI / 2;
      hub.add(tip);
    }

    // Translucent radial spinning propeller motion-blur disc
    const blurDisc = new THREE.Mesh(
      track(new THREE.CircleGeometry(radius * 1.02, 28)),
      propBlurMat
    );
    blurDisc.position.z = zLocal < 0 ? -0.04 : 0.04;
    blurDisc.renderOrder = 4;
    parent.add(blurDisc);
    blurDisc.position.set(0, 0, zLocal + (zLocal < 0 ? -0.02 : 0.02));

    parent.add(hub);
    propHubs.push({ hub, blur: blurDisc, side });
  };

  const addAfterburner = (x: number, y: number, z: number, radius: number, length: number) => {
    const outer = new THREE.Mesh(track(new THREE.ConeGeometry(radius, length, 14, 1, true)), afterburnerMat);
    outer.rotation.x = Math.PI / 2;
    outer.position.set(x, y, z + length * 0.5);
    airframeGroup.add(outer);
    afterburnerCones.push(outer);

    const core = new THREE.Mesh(
      track(new THREE.ConeGeometry(radius * 0.52, length * 0.72, 10, 1, true)),
      afterburnerCoreMat
    );
    core.rotation.x = Math.PI / 2;
    core.position.set(x, y, z + length * 0.36);
    airframeGroup.add(core);
    afterburnerCones.push(core);
  };

  const addTurbofanPod = (
    x: number,
    y: number,
    z: number,
    radius: number,
    len: number,
    side: number,
    pylonDir: 'up' | 'inward' | 'none' = 'up'
  ) => {
    const pod = new THREE.Group();
    pod.position.set(x, y, z);

    // HOLLOW OPEN-ENDED turbofan nacelle shell so the spinning fan blades & spiral cone are 100% VISIBLE!
    const cowl = new THREE.Mesh(
      track(new THREE.CylinderGeometry(radius * 0.92, radius, len, 28, 1, true)),
      engineMat
    );
    cowl.rotation.x = Math.PI / 2;
    cowl.castShadow = true;
    pod.add(cowl);

    // Deep matte-black interior acoustic tunnel lining the full hollow nacelle
    const liner = new THREE.Mesh(
      track(new THREE.CylinderGeometry(radius * 0.91, radius * 0.97, len * 0.99, 24, 1, true)),
      inletLinerMat
    );
    liner.rotation.x = Math.PI / 2;
    pod.add(liner);

    // Brushed metallic intake lip ring right at the open front mouth
    const lip = new THREE.Mesh(
      track(new THREE.TorusGeometry(radius * 0.935, radius * 0.085, 12, 28)),
      chromeMat
    );
    lip.position.z = -len * 0.5;
    pod.add(lip);

    // Spinning 3D turbofan hub + matte-black/white spiral cone + 22 sculpted dark titanium blades!
    const fanGroup = new THREE.Group();
    fanGroup.position.z = -len * 0.42;

    const fanBack = new THREE.Mesh(track(new THREE.CircleGeometry(radius * 0.89, 24)), fanBackMat);
    fanBack.position.z = 0.08;
    fanGroup.add(fanBack);

    const fanCone = new THREE.Mesh(
      track(new THREE.ConeGeometry(radius * 0.24, radius * 0.52, 18)),
      spinnerSpiralMat
    );
    fanCone.rotation.x = -Math.PI / 2;
    fanCone.position.z = -radius * 0.14;
    fanGroup.add(fanCone);

    const bladeGeo = track(new THREE.BoxGeometry(radius * 0.115, radius * 0.8, 0.025));
    const edgeGeo = track(new THREE.BoxGeometry(radius * 0.026, radius * 0.78, 0.032));
    for (let b = 0; b < 22; b++) {
      const ang = (b / 22) * Math.PI * 2;
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = ang;
      const fb = new THREE.Mesh(bladeGeo, fanBladeMat);
      fb.position.set(0, radius * 0.45, -0.02);
      fb.rotation.y = 0.34; // sculpted wide-chord fan twist
      bladeWrap.add(fb);
      // Slim metallic leading-edge glint strip so every blade petal catches light as it spins!
      const lead = new THREE.Mesh(edgeGeo, chromeMat);
      lead.position.set(-radius * 0.048, radius * 0.45, -0.032);
      lead.rotation.y = 0.34;
      bladeWrap.add(lead);
      fanGroup.add(bladeWrap);
    }
    pod.add(fanGroup);

    // Subtle dark-gunmetal translucent motion-blur disc right in front of blades (never opaque white!)
    const blurDisc = new THREE.Mesh(
      track(new THREE.CircleGeometry(radius * 0.88, 24)),
      fanBlurMat
    );
    blurDisc.position.z = -len * 0.455;
    blurDisc.renderOrder = 4;
    pod.add(blurDisc);

    fanDisks.push({ mesh: fanGroup, blur: blurDisc, side });

    // Hollow open-ended exhaust core nozzle + dark exhaust cone plug
    const exhaust = new THREE.Mesh(
      track(new THREE.CylinderGeometry(radius * 0.52, radius * 0.68, len * 0.38, 20, 1, true)),
      darkMetalMat
    );
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.z = len * 0.56;
    pod.add(exhaust);

    const exhaustInner = new THREE.Mesh(
      track(new THREE.CylinderGeometry(radius * 0.5, radius * 0.65, len * 0.37, 18, 1, true)),
      inletLinerMat
    );
    exhaustInner.rotation.x = Math.PI / 2;
    exhaustInner.position.z = len * 0.56;
    pod.add(exhaustInner);

    const exhaustPlug = new THREE.Mesh(
      track(new THREE.ConeGeometry(radius * 0.28, len * 0.32, 14)),
      darkMetalMat
    );
    exhaustPlug.rotation.x = Math.PI / 2;
    exhaustPlug.position.z = len * 0.66;
    pod.add(exhaustPlug);

    // Shift-Boost Mach Afterburner flame cone on every jet engine!
    addAfterburner(x, y, z + len * 0.68, radius * 0.48, Math.max(2.6, radius * 3.4));

    if (pylonDir === 'up') {
      const pylon = new THREE.Mesh(
        track(new THREE.BoxGeometry(radius * 0.32, radius * 1.15, len * 0.72)),
        wingMat
      );
      pylon.position.set(0, radius * 0.85, len * 0.14);
      pod.add(pylon);
    } else if (pylonDir === 'inward') {
      const pylon = new THREE.Mesh(
        track(new THREE.BoxGeometry(radius * 1.15, radius * 0.28, len * 0.62)),
        wingMat
      );
      pylon.position.set(-side * radius * 0.95, 0, 0);
      pod.add(pylon);
    }

    airframeGroup.add(pod);
  };

  if (bp.engineMount === 'nose_prop') {
    const propR = Math.max(0.85, Math.min(1.55, bp.wingspanM * 0.095));
    addPropeller(airframeGroup, -halfL - 0.12, propR, bp.propBlades ?? 3, -1);
  } else if (bp.engineMount === 'wing_prop_2' || bp.engineMount === 'pusher_prop_2') {
    const isPusher = bp.engineMount === 'pusher_prop_2';
    const nacX = halfSpan * (isPusher ? 0.34 : 0.31);
    const nacY = wingY + Math.sin(wingDihedralRad) * nacX - (bp.wingStyle === 'high_regional' ? 0.25 : -0.18);
    const nacZ = isPusher ? L * 0.12 : -L * 0.08;
    const nacR = Math.max(0.32, rx * 0.4);
    const nacL = Math.max(2.4, L * 0.16);
    const propR = Math.max(1.05, Math.min(2.15, bp.wingspanM * 0.088));

    for (const side of [-1, 1]) {
      const nacGroup = new THREE.Group();
      nacGroup.position.set(side * nacX, nacY, nacZ);
      const body = new THREE.Mesh(track(new THREE.CapsuleGeometry(nacR, nacL * 0.65, 8, 12)), engineMat);
      body.rotation.x = Math.PI / 2;
      nacGroup.add(body);
      addPropeller(nacGroup, isPusher ? nacL * 0.55 : -nacL * 0.55, propR, bp.propBlades ?? 4, side);
      airframeGroup.add(nacGroup);
    }
  } else if (bp.engineMount === 'underwing_jet_2') {
    const engX = halfSpan * 0.32;
    const engR = Math.max(0.92, Math.min(2.05, rx * 0.6));
    const engL = engR * 3.1;
    const engY = wingY + Math.sin(wingDihedralRad) * engX - engR * 1.05;
    const engZ = -L * 0.08 + Math.tan(THREE.MathUtils.degToRad(bp.wingSweepDeg)) * engX * 0.55;
    addTurbofanPod(-engX, engY, engZ, engR, engL, -1, 'up');
    addTurbofanPod(engX, engY, engZ, engR, engL, 1, 'up');
  } else if (bp.engineMount === 'underwing_jet_4') {
    const isBoom = aircraftId === 'boom_overture';
    const positions = isBoom ? [0.34, 0.56] : [0.34, 0.64];
    const engR = isBoom ? 0.78 : Math.max(1.35, rx * 0.48);
    const engL = isBoom ? 5.2 : engR * 3.2;
    for (const frac of positions) {
      const ex = halfSpan * frac;
      const ey = wingY + Math.sin(wingDihedralRad) * ex - engR * 1.05;
      const ez = isBoom
        ? L * 0.04 + frac * L * 0.24
        : -L * 0.1 + Math.tan(THREE.MathUtils.degToRad(bp.wingSweepDeg)) * ex * 0.65;
      addTurbofanPod(-ex, ey, ez, engR, engL, -1, 'up');
      addTurbofanPod(ex, ey, ez, engR, engL, 1, 'up');
    }
  } else if (bp.engineMount === 'underwing_jet_6') {
    const engR = 1.48;
    const engL = 5.2;
    for (const frac of [0.24, 0.42, 0.6]) {
      const ex = halfSpan * frac;
      const ey = wingY + Math.sin(wingDihedralRad) * ex - engR * 1.15;
      const ez = -L * 0.14 + Math.tan(THREE.MathUtils.degToRad(bp.wingSweepDeg)) * ex * 0.62;
      addTurbofanPod(-ex, ey, ez, engR, engL, -1, 'up');
      addTurbofanPod(ex, ey, ez, engR, engL, 1, 'up');
    }
  } else if (bp.engineMount === 'rear_jet_2' || bp.engineMount === 'trijet_3') {
    const engR = Math.max(0.42, rx * 0.46);
    const engL = engR * 3.8;
    const ez = halfL * 0.54;
    const ey = ry * 0.24;
    addTurbofanPod(-(rx + engR * 0.9), ey, ez, engR, engL, -1, 'inward');
    addTurbofanPod(rx + engR * 0.9, ey, ez, engR, engL, 1, 'inward');
    if (bp.engineMount === 'trijet_3') {
      addTurbofanPod(0, ry * 1.18, halfL * 0.7, engR * 0.95, engL * 1.12, 1, 'none');
    }
  } else if (bp.engineMount === 'belly_box_4') {
    const boxW = rx * 2.45;
    const boxH = 1.44;
    const boxL = L * 0.34;
    const box = new THREE.Mesh(track(new THREE.BoxGeometry(boxW, boxH, boxL)), engineMat);
    box.position.set(0, -ry * 0.86, L * 0.18);
    airframeGroup.add(box);
    for (const nx of [-1.45, -0.5, 0.5, 1.45]) {
      const side = nx < 0 ? -1 : 1;
      const back = new THREE.Mesh(track(new THREE.CircleGeometry(0.45, 16)), fanBackMat);
      back.position.set(nx, -ry * 0.86, L * 0.18 - boxL * 0.505);
      back.rotation.y = Math.PI;
      airframeGroup.add(back);
      const intakeFan = new THREE.Mesh(track(new THREE.CircleGeometry(0.42, 18)), fanBlurMat);
      intakeFan.position.set(nx, -ry * 0.86, L * 0.18 - boxL * 0.52);
      airframeGroup.add(intakeFan);
      fanDisks.push({ mesh: intakeFan, blur: intakeFan, side });
      const noz = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.42, 0.48, 1.4, 16, 1, true)),
        darkMetalMat
      );
      noz.rotation.x = Math.PI / 2;
      noz.position.set(nx, -ry * 0.86, L * 0.18 + boxL * 0.54);
      airframeGroup.add(noz);
      addAfterburner(nx, -ry * 0.86, L * 0.18 + boxL * 0.58, 0.42, 5.2);
    }
  } else if (bp.engineMount === 'midwing_ramjet_2') {
    const podX = halfSpan * 0.46;
    const podR = 0.96;
    const podL = L * 0.44;
    for (const side of [-1, 1]) {
      const nac = new THREE.Mesh(
        track(new THREE.CylinderGeometry(podR, podR * 0.95, podL, 22, 1, true)),
        engineMat
      );
      nac.rotation.x = Math.PI / 2;
      nac.position.set(side * podX, 0.05, L * 0.18);
      airframeGroup.add(nac);
      const nacInner = new THREE.Mesh(
        track(new THREE.CylinderGeometry(podR * 0.98, podR * 0.93, podL * 0.99, 20, 1, true)),
        inletLinerMat
      );
      nacInner.rotation.x = Math.PI / 2;
      nacInner.position.set(side * podX, 0.05, L * 0.18);
      airframeGroup.add(nacInner);
      const lip = new THREE.Mesh(
        track(new THREE.TorusGeometry(podR * 0.96, podR * 0.075, 10, 22)),
        chromeMat
      );
      lip.position.set(side * podX, 0.05, L * 0.18 - podL * 0.5);
      airframeGroup.add(lip);
      const spike = new THREE.Mesh(track(new THREE.ConeGeometry(podR * 0.58, 3.4, 16)), spinnerSpiralMat);
      spike.rotation.x = -Math.PI / 2;
      spike.position.set(side * podX, 0.05, L * 0.18 - podL * 0.5 - 1.0);
      airframeGroup.add(spike);
      const compBlur = new THREE.Mesh(track(new THREE.CircleGeometry(podR * 0.88, 22)), fanBlurMat);
      compBlur.position.set(side * podX, 0.05, L * 0.18 - podL * 0.44);
      compBlur.renderOrder = 4;
      airframeGroup.add(compBlur);
      fanDisks.push({ mesh: spike, blur: compBlur, side });
      const noz = new THREE.Mesh(
        track(new THREE.CylinderGeometry(podR * 0.78, podR * 0.88, 1.6, 18, 1, true)),
        darkMetalMat
      );
      noz.rotation.x = Math.PI / 2;
      noz.position.set(side * podX, 0.05, L * 0.18 + podL * 0.54);
      airframeGroup.add(noz);
      addAfterburner(side * podX, 0.05, L * 0.18 + podL * 0.58, 0.78, 7.5);
    }
  } else if (bp.engineMount === 'internal_vector_2') {
    for (const side of [-1, 1]) {
      const noz = new THREE.Mesh(track(new THREE.BoxGeometry(1.05, 0.56, 1.4)), darkMetalMat);
      noz.position.set(side * 0.68, 0, halfL * 0.92);
      airframeGroup.add(noz);
      const back = new THREE.Mesh(track(new THREE.CircleGeometry(0.44, 16)), fanBackMat);
      back.position.set(side * 0.68, 0, halfL * 0.985);
      airframeGroup.add(back);
      const turbineBlur = new THREE.Mesh(track(new THREE.CircleGeometry(0.42, 16)), fanBlurMat);
      turbineBlur.position.set(side * 0.68, 0, halfL * 0.99);
      turbineBlur.rotation.y = Math.PI;
      airframeGroup.add(turbineBlur);
      fanDisks.push({ mesh: turbineBlur, blur: turbineBlur, side });
      addAfterburner(side * 0.68, 0, halfL * 0.98, 0.48, 5.4);
    }
  } else if (bp.engineMount === 'internal_round_2') {
    for (const side of [-1, 1]) {
      const noz = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.46, 0.52, 1.4, 16, 1, true)),
        darkMetalMat
      );
      noz.rotation.x = Math.PI / 2;
      noz.position.set(side * 0.54, 0, halfL * 0.92);
      airframeGroup.add(noz);
      const back = new THREE.Mesh(track(new THREE.CircleGeometry(0.44, 16)), fanBackMat);
      back.position.set(side * 0.54, 0, halfL * 0.985);
      airframeGroup.add(back);
      const turbineBlur = new THREE.Mesh(track(new THREE.CircleGeometry(0.42, 16)), fanBlurMat);
      turbineBlur.position.set(side * 0.54, 0, halfL * 0.99);
      turbineBlur.rotation.y = Math.PI;
      airframeGroup.add(turbineBlur);
      fanDisks.push({ mesh: turbineBlur, blur: turbineBlur, side });
      addAfterburner(side * 0.54, 0, halfL * 0.98, 0.44, 4.8);
    }
  }

  // =========================================================================
  // 6. GROUND-ACCURATE RETRACTABLE LANDING GEAR (Tires flush at Y = gearGroundY!)
  // =========================================================================
  const attachY = -ry * 0.72;
  const wheelR = Math.max(0.24, Math.min(0.68, Math.abs(gearGroundY) * 0.16));
  const strutLen = Math.max(0.35, Math.abs(gearGroundY - attachY) - wheelR);
  const wheelYLocal = -strutLen;

  const addGearLeg = (
    x: number,
    z: number,
    retractAxis: 'x' | 'z',
    retractAngle: number,
    wheelCount: 1 | 2 | 4 | 6,
    wheelPants = false
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, attachY, z);

    const strut = new THREE.Mesh(
      track(new THREE.CylinderGeometry(wheelR * 0.22, wheelR * 0.26, strutLen, 10)),
      chromeMat
    );
    strut.position.y = -strutLen * 0.5;
    pivot.add(strut);

    const makeWheel = (wx: number, wz: number) => {
      const w = new THREE.Mesh(
        track(new THREE.CylinderGeometry(wheelR, wheelR, wheelR * 0.54, 14)),
        tireMat
      );
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, wheelYLocal, wz);
      pivot.add(w);
    };

    if (wheelCount === 1) {
      makeWheel(0, 0);
      if (wheelPants) {
        const pant = new THREE.Mesh(
          track(new THREE.CapsuleGeometry(wheelR * 0.62, wheelR * 1.6, 6, 10)),
          accentMat
        );
        pant.rotation.x = Math.PI / 2;
        pant.position.set(0, wheelYLocal + wheelR * 0.12, 0);
        pivot.add(pant);
      }
    } else if (wheelCount === 2) {
      makeWheel(-wheelR * 0.52, 0);
      makeWheel(wheelR * 0.52, 0);
    } else if (wheelCount === 4) {
      for (const wx of [-wheelR * 0.6, wheelR * 0.6]) {
        for (const wz of [-wheelR * 0.9, wheelR * 0.9]) makeWheel(wx, wz);
      }
    } else {
      for (const wx of [-wheelR * 0.62, wheelR * 0.62]) {
        for (const wz of [-wheelR * 1.4, 0, wheelR * 1.4]) makeWheel(wx, wz);
      }
    }

    airframeGroup.add(pivot);
    const isFixedGear = bp.hasWheelPants || bp.hasWingStruts || bp.isTaildragger;
    if (!isFixedGear) {
      gearPivots.push({ pivot, retractAxis, retractAngle });
    }
  };

  const mainTrackX = Math.max(1.25, Math.min(halfSpan * 0.28, rx * 2.05));
  const mainWheelCount: 1 | 2 | 4 | 6 =
    aircraftId === 'a350_1000' || aircraftId === 'b777_300er' || aircraftId === 'b777x' || aircraftId === 'an225_mriya'
      ? 6
      : bp.lengthM > 50
      ? 4
      : bp.lengthM > 16
      ? 2
      : 1;

  if (bp.isTaildragger) {
    addGearLeg(-mainTrackX, -L * 0.16, 'z', 0, 1, false);
    addGearLeg(mainTrackX, -L * 0.16, 'z', 0, 1, false);
    const tailWheelPivot = new THREE.Group();
    tailWheelPivot.position.set(0, -ry * 0.35, halfL * 0.86);
    const tw = new THREE.Mesh(
      track(new THREE.CylinderGeometry(wheelR * 0.5, wheelR * 0.5, wheelR * 0.3, 10)),
      tireMat
    );
    tw.rotation.z = Math.PI / 2;
    tw.position.y = gearGroundY - -ry * 0.35 + wheelR * 0.5;
    tailWheelPivot.add(tw);
    airframeGroup.add(tailWheelPivot);
  } else {
    addGearLeg(0, -halfL * 0.72, 'x', -1.55, bp.lengthM > 22 ? 2 : 1, Boolean(bp.hasWheelPants));
    addGearLeg(-mainTrackX, L * 0.06, 'z', 1.48, mainWheelCount, Boolean(bp.hasWheelPants));
    addGearLeg(mainTrackX, L * 0.06, 'z', -1.48, mainWheelCount, Boolean(bp.hasWheelPants));
  }

  // Anti-collision strobe beacons
  const beaconMat = track(new THREE.MeshBasicMaterial({ color: 0xff2233 }));
  const topBeacon = new THREE.Mesh(track(new THREE.SphereGeometry(Math.max(0.1, rx * 0.11), 8, 8)), beaconMat);
  topBeacon.position.set(0, ry * 1.06, -L * 0.05);
  skinGroup.add(topBeacon);

  return {
    root,
    update: (state, inputs, timeSec, dt, hideExterior, isCabinView = false) => {
      // Zero interior glitches: in Cabin View hide fuselage skin while keeping wings & engines visible out the windows!
      // In Cockpit View hide the exterior shell cleanly so cockpitGroup has zero clipping!
      if (isCabinView) {
        root.visible = true;
        skinGroup.visible = false;
        airframeGroup.visible = true;
      } else if (hideExterior) {
        root.visible = false;
        return;
      } else {
        root.visible = true;
        skinGroup.visible = true;
        airframeGroup.visible = true;
      }

      const n1Avg = THREE.MathUtils.clamp((state.n1Left + state.n1Right) * 0.005, 0, 1);
      const fanSpeedL = state.n1Left > 2 ? 2.4 + (state.n1Left / 100) * 38.0 : 0.6;
      const fanSpeedR = state.n1Right > 2 ? 2.4 + (state.n1Right / 100) * 38.0 : 0.6;

      fanBlurMat.opacity = THREE.MathUtils.clamp(0.06 + n1Avg * 0.28, 0.06, 0.34);
      propBlurMat.opacity = THREE.MathUtils.clamp(0.06 + n1Avg * 0.28, 0.06, 0.34);

      for (const p of propHubs) {
        const rpm = p.side < 0 ? fanSpeedL : fanSpeedR;
        p.hub.rotation.z -= rpm * 1.45 * dt;
        p.blur.rotation.z -= rpm * 0.95 * dt;
      }
      for (const f of fanDisks) {
        const rpm = f.side < 0 ? fanSpeedL : fanSpeedR;
        f.mesh.rotation.z -= rpm * 1.15 * dt;
        if (f.blur && f.blur !== f.mesh) {
          f.blur.rotation.z += rpm * 0.7 * dt;
        }
      }

      // Afterburners for supersonics, fighters & Shift Boost on fast jets!
      if (afterburnerCones.length > 0) {
        const boostOn = Boolean(inputs.concordeTurbo || state.concordeTurboActive);
        const throttleFrac = THREE.MathUtils.clamp((state.n1Left + state.n1Right) * 0.005, 0, 1);
        const abIntensity = boostOn
          ? 1.0
          : bp.hasAfterburner && throttleFrac > 0.72
          ? (throttleFrac - 0.72) / 0.28
          : 0;
        const flicker = 0.88 + Math.sin(timeSec * 42) * 0.12;
        afterburnerMat.opacity = abIntensity * 0.82 * flicker;
        afterburnerCoreMat.opacity = abIntensity * 0.94 * flicker;
        const abScale = 0.55 + abIntensity * 1.05 * flicker;
        for (const c of afterburnerCones) {
          c.visible = abIntensity > 0.02;
          c.scale.set(1, abScale, 1);
        }
      }

      // Landing gear deploy/retract
      const retractFrac = 1 - THREE.MathUtils.clamp(state.gearDeploy, 0, 1);
      for (const g of gearPivots) {
        if (g.retractAxis === 'x') {
          g.pivot.rotation.x = g.retractAngle * retractFrac;
        } else {
          g.pivot.rotation.z = g.retractAngle * retractFrac;
        }
        g.pivot.visible = state.gearDeploy > 0.03;
      }

      // Tu-144 retractable mustache canards
      if (bp.canardsRetractable && canardPivots.length > 0) {
        const targetFold = state.iasKt > 260 ? 1 : 0;
        for (const cp of canardPivots) {
          cp.pivot.rotation.y = THREE.MathUtils.damp(
            cp.pivot.rotation.y,
            cp.side * targetFold * 1.48,
            3.5,
            dt
          );
        }
      }

      // Control surfaces
      const flapAngle = (state.flapsDeg / 40) * 0.58;
      for (const fp of flapPivots) {
        fp.rotation.x = -flapAngle;
      }
      const aileronAngle = state.aileronDeflect * 0.42;
      for (const ap of aileronPivots) {
        ap.pivot.rotation.x = ap.side * aileronAngle;
      }
      const elevAngle = state.elevatorDeflect * 0.36;
      for (const ep of elevatorPivots) {
        ep.rotation.x = elevAngle;
      }
      const rudderAngle = -state.rudderDeflect * 0.4;
      for (const rp of rudderPivots) {
        rp.rotation.y = rudderAngle;
      }

      // Flashing red beacon
      beaconMat.color.setHex(Math.sin(timeSec * 6.5) > 0.55 ? 0xff2233 : 0x3b0a0d);
    },
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
