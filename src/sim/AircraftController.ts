import { KeyBindings, OverheadSystemsState, WeatherPreset, WeatherState } from '../types/flight';

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  pitchUp: 'KeyW',
  pitchDown: 'KeyS',
  rollLeft: 'KeyA',
  rollRight: 'KeyD',
  throttleDown: 'KeyQ',
  throttleUp: 'KeyE',
  rudderLeft: 'ArrowLeft',
  rudderRight: 'ArrowRight',
  toggleGear: 'KeyG',
  flapsExtend: 'KeyF',
  wheelBrakes: 'KeyB',
  parkingBrake: 'Space',
  cycleCamera: 'KeyV',
  cockpitCamera: 'KeyC',
  pauseSim: 'KeyP',
  resetAircraft: 'KeyR',
};

export const DEFAULT_OVERHEAD_SYSTEMS: OverheadSystemsState = {
  batteryMaster: true,
  gen1: true,
  gen2: true,
  apuMaster: false,
  apuBleed: false,
  fuelPumpLeft: true,
  fuelPumpRight: true,
  fuelPumpCenter: true,
  hydElecA: true,
  hydElecB: true,
  wingAntiIce: false,
  engAntiIce: false,
  seatbeltSigns: true,
  beaconLight: true,
  navLight: true,
  taxiLight: true,
  engine1Running: true,
  engine2Running: true,
  simEngine1Fire: false,
  simHydraulicLeak: false,
  simGearJam: false,
};

export function formatKeyCodeLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'ArrowLeft') return '← Left Arrow';
  if (code === 'ArrowRight') return '→ Right Arrow';
  if (code === 'ArrowUp') return '↑ Up Arrow';
  if (code === 'ArrowDown') return '↓ Down Arrow';
  if (code === 'Space') return 'Spacebar';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
  return code;
}

export function applyWeatherAtmosphere(
  base: Omit<WeatherState, 'timeOfDayHours' | 'qnhHpa' | 'temperatureC'>,
  timeOfDayHours = 14.5
): WeatherState {
  const qnhMap: Record<WeatherPreset, number> = {
    clear: 1018,
    scattered: 1015,
    overcast: 1010,
    rain: 1004,
    thunderstorm: 996,
    snow: 1008,
    fog: 1016,
  };
  const tempMap: Record<WeatherPreset, number> = {
    clear: 19,
    scattered: 16,
    overcast: 13,
    rain: 11,
    thunderstorm: 17,
    snow: -4,
    fog: 9,
  };
  return {
    ...base,
    timeOfDayHours,
    qnhHpa: qnhMap[base.preset] ?? 1013,
    temperatureC: tempMap[base.preset] ?? 15,
  };
}
