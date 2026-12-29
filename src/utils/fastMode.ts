export type GraphicsTier = 'high' | 'medium' | 'low';
export type ThemeMode = 'light' | 'dark';

const GRAPHICS_TIER_KEY = 'ymax_graphics_tier_v1';
const FAST_MODE_STORAGE_KEY = 'ymax_fast_mode_v1';
const THEME_MODE_KEY = 'ymax_theme_mode_v1';

/**
 * Graphics Quality Tiers:
 * - 'high'   : Full visuals (Google Earth 3D tiles, shadows, modern trains, full effects)
 * - 'medium' : Balanced for Intel i3 / budget GPUs (capped 1.0 DPR, shadows/antialias off, lighter density)
 * - 'low'    : Ultra-light for Intel Atom / lowest-end laptops (NO Google Earth 3D, classic lightweight trains, less physics, NO animations)
 */
export function loadGraphicsTier(): GraphicsTier {
  try {
    const saved = localStorage.getItem(GRAPHICS_TIER_KEY);
    if (saved === 'high' || saved === 'medium' || saved === 'low') {
      return saved;
    }
    // Migrate legacy fastMode flag if present
    if (localStorage.getItem(FAST_MODE_STORAGE_KEY) === '1') {
      return 'low';
    }
  } catch {
    // ignore storage errors
  }
  return 'high';
}

export function applyGraphicsTierDomClass(tier: GraphicsTier): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('ymax-fast-mode', tier === 'low');
  root.classList.toggle('ymax-low-graphics', tier === 'low');
  root.classList.toggle('ymax-med-graphics', tier === 'medium');
  root.setAttribute('data-graphics-tier', tier);
}

export function saveGraphicsTier(tier: GraphicsTier): void {
  applyGraphicsTierDomClass(tier);
  try {
    localStorage.setItem(GRAPHICS_TIER_KEY, tier);
    localStorage.setItem(FAST_MODE_STORAGE_KEY, tier === 'low' ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function loadFastMode(): boolean {
  return loadGraphicsTier() === 'low';
}

export function applyFastModeDomClass(enabled: boolean): void {
  applyGraphicsTierDomClass(enabled ? 'low' : 'high');
}

export function saveFastMode(enabled: boolean): void {
  saveGraphicsTier(enabled ? 'low' : 'high');
}

/**
 * Global Material 3 Theme Mode (Light / Dark)
 */
export function loadThemeMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_MODE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export function applyThemeModeDomClass(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', mode === 'dark');
  root.setAttribute('data-theme', mode);
  root.style.colorScheme = mode;
}

export function saveThemeMode(mode: ThemeMode): void {
  applyThemeModeDomClass(mode);
  try {
    localStorage.setItem(THEME_MODE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}
