import { initializeApp } from 'firebase/app';
import {
  getAuth,
  browserLocalPersistence,
  setPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const PORTAL_RESET_EPOCH = '2026-12-14-wipe-v1';
export const PORTAL_RESET_EPOCH_KEY = 'ymax_portal_reset_epoch';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {});
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export interface CloudFlightSave {
  uid: string;
  level: number;
  xp: number;
  rank: string;
  money: number;
  totalEarnings: number;
  totalFlightTimeSec: number;
  totalDistanceNm: number;
  totalLandings: number;
  bestLandingScore: number;
  ownedAircraft: string[];
  activeAircraftId: string;
  completedMissionIds: string[];
  unlockedAchievementIds: string[];
  trainingBestScore: number;
  trainingsCompleted: number;
}

export interface CloudCarSave {
  uid: string;
  ownedCars: string[];
  activeCarId: string;
  totalMilesDriven: number;
  highestSpeedMph: number;
  missionsCompleted: number;
  policeEscapesCount: number;
  locationsVisited: string[];
}

function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function sanitizeId(id: string, maxLen: number, fallback: string): string {
  const clean = (id || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, maxLen);
  return clean.length > 0 ? clean : fallback;
}

function sanitizeCallsign(raw: string): string {
  const clean = (raw || 'PILOT-1').replace(/[^A-Za-z0-9\-_ ]/g, '').trim().slice(0, 24);
  return clean.length > 0 ? clean : 'PILOT-1';
}

function sanitizeStringList(list: string[], maxLen: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 80);
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= maxLen) break;
  }
  return out;
}

/**
 * Wipes all client-side user sessions, saves, and signs out any stale Firebase session
 * when a global portal user reset epoch is triggered.
 */
export async function wipeClientPortalSessionAndStorage(
  targetEpoch: string = PORTAL_RESET_EPOCH
): Promise<boolean> {
  try {
    const current = localStorage.getItem(PORTAL_RESET_EPOCH_KEY);
    if (current === targetEpoch) return false;

    // Preserve only theme & graphics preferences across the user wipe
    const savedTheme = localStorage.getItem('ymax_theme_mode_v1');
    const savedGraphics = localStorage.getItem('ymax_graphics_tier_v1');

    // If a Firebase user is currently logged in from before the wipe, clear their cloud save docs & sign out
    const activeUser = auth.currentUser;
    if (activeUser) {
      await Promise.allSettled([
        deleteDoc(doc(db, 'users', activeUser.uid, 'saves', 'flight')),
        deleteDoc(doc(db, 'users', activeUser.uid, 'saves', 'maglev')),
        deleteDoc(doc(db, 'users', activeUser.uid, 'saves', 'car')),
        deleteDoc(doc(db, 'users', activeUser.uid)),
      ]);
      await signOut(auth).catch(() => {});
    }

    // Clear all local storage keys belonging to user accounts/saves/progression
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith('ymax') ||
        k.startsWith('maglev') ||
        k.startsWith('superbricks') ||
        k.startsWith('skybound') ||
        k.startsWith('pilot') ||
        k.includes('auth') ||
        k.includes('session') ||
        k.includes('profile') ||
        k.includes('progression')
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore
      }
    });

    if (savedTheme) localStorage.setItem('ymax_theme_mode_v1', savedTheme);
    if (savedGraphics) localStorage.setItem('ymax_graphics_tier_v1', savedGraphics);
    localStorage.setItem(PORTAL_RESET_EPOCH_KEY, targetEpoch);
    return true;
  } catch {
    return false;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(result.user);
  return result.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  await ensureUserProfile(result.user);
  return result.user;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = (displayName || email.split('@')[0] || 'Pilot').trim().slice(0, 60);
  if (cleanName) {
    try {
      await updateProfile(result.user, { displayName: cleanName });
    } catch {
      // Non-fatal profile name update
    }
  }
  await ensureUserProfile(result.user, cleanName);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, async (user) => {
    try {
      const currentEpoch = localStorage.getItem(PORTAL_RESET_EPOCH_KEY);
      if (currentEpoch !== PORTAL_RESET_EPOCH) {
        if (user) {
          await Promise.allSettled([
            deleteDoc(doc(db, 'users', user.uid, 'saves', 'flight')),
            deleteDoc(doc(db, 'users', user.uid, 'saves', 'maglev')),
            deleteDoc(doc(db, 'users', user.uid, 'saves', 'car')),
            deleteDoc(doc(db, 'users', user.uid)),
          ]);
          await signOut(auth).catch(() => {});
        }
        await wipeClientPortalSessionAndStorage(PORTAL_RESET_EPOCH);
        callback(null);
        return;
      }
    } catch {
      // ignore storage errors
    }
    callback(user);
  });
}

export async function ensureUserProfile(user: User, customCallsign?: string): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Pilot').slice(0, 120);
    const photoURL = (user.photoURL || '').slice(0, 500);
    const callsign = sanitizeCallsign(customCallsign || displayName.toUpperCase());

    if (!snap.exists() || snap.data()?.resetEpoch !== PORTAL_RESET_EPOCH) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        callsign,
        role: 'pilot',
        resetEpoch: PORTAL_RESET_EPOCH,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(ref, payload);
    } else if (customCallsign) {
      const updatePayload: Record<string, unknown> = {
        displayName,
        callsign,
        resetEpoch: PORTAL_RESET_EPOCH,
        updatedAt: serverTimestamp(),
      };
      if (photoURL) updatePayload.photoURL = photoURL;
      await setDoc(ref, updatePayload, { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudFlightSave(uid: string): Promise<CloudFlightSave | null> {
  const path = `users/${uid}/saves/flight`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'saves', 'flight'));
    if (!snap.exists()) return null;
    const d = snap.data();
    // Ignore pre-wipe cloud saves
    if (d.resetEpoch !== PORTAL_RESET_EPOCH) return null;
    return {
      uid: String(d.uid || uid),
      level: clampNum(Number(d.level ?? 1), 1, 999),
      xp: clampNum(Number(d.xp ?? 0), 0, 100000000),
      rank: String(d.rank || 'Student Pilot').slice(0, 64),
      money: clampNum(Number(d.money ?? 0), 0, 100000000000),
      totalEarnings: clampNum(Number(d.totalEarnings ?? 0), 0, 100000000000),
      totalFlightTimeSec: clampNum(Number(d.totalFlightTimeSec ?? 0), 0, 1000000000),
      totalDistanceNm: clampNum(Number(d.totalDistanceNm ?? 0), 0, 100000000),
      totalLandings: clampNum(Number(d.totalLandings ?? 0), 0, 1000000),
      bestLandingScore: clampNum(Number(d.bestLandingScore ?? 0), 0, 100),
      ownedAircraft: Array.isArray(d.ownedAircraft) ? sanitizeStringList(d.ownedAircraft, 30) : ['c172'],
      activeAircraftId: sanitizeId(String(d.activeAircraftId || 'c172'), 48, 'c172'),
      completedMissionIds: Array.isArray(d.completedMissionIds) ? sanitizeStringList(d.completedMissionIds, 80) : [],
      unlockedAchievementIds: Array.isArray(d.unlockedAchievementIds) ? sanitizeStringList(d.unlockedAchievementIds, 80) : [],
      trainingBestScore: clampNum(Number(d.trainingBestScore ?? 0), 0, 1000000),
      trainingsCompleted: clampNum(Number(d.trainingsCompleted ?? 0), 0, 100000),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudFlightSave(user: User, data: Omit<CloudFlightSave, 'uid'>): Promise<void> {
  await ensureUserProfile(user);
  const path = `users/${user.uid}/saves/flight`;
  try {
    const payload = {
      uid: user.uid,
      resetEpoch: PORTAL_RESET_EPOCH,
      level: clampNum(Math.round(data.level), 1, 999),
      xp: clampNum(Math.round(data.xp), 0, 100000000),
      rank: (data.rank || 'Student Pilot').slice(0, 64),
      money: clampNum(Math.round(data.money), 0, 100000000000),
      totalEarnings: clampNum(Math.round(data.totalEarnings), 0, 100000000000),
      totalFlightTimeSec: clampNum(Math.round(data.totalFlightTimeSec), 0, 1000000000),
      totalDistanceNm: clampNum(Number(data.totalDistanceNm.toFixed(2)), 0, 100000000),
      totalLandings: clampNum(Math.round(data.totalLandings), 0, 1000000),
      bestLandingScore: clampNum(Math.round(data.bestLandingScore), 0, 100),
      ownedAircraft: sanitizeStringList(data.ownedAircraft, 30),
      activeAircraftId: sanitizeId(data.activeAircraftId, 48, 'c172'),
      completedMissionIds: sanitizeStringList(data.completedMissionIds, 80),
      unlockedAchievementIds: sanitizeStringList(data.unlockedAchievementIds, 80),
      trainingBestScore: clampNum(Math.round(data.trainingBestScore), 0, 1000000),
      trainingsCompleted: clampNum(Math.round(data.trainingsCompleted), 0, 100000),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', user.uid, 'saves', 'flight'), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudCarSave(uid: string): Promise<CloudCarSave | null> {
  const path = `users/${uid}/saves/car`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'saves', 'car'));
    if (!snap.exists()) return null;
    const d = snap.data();
    if (d.resetEpoch !== PORTAL_RESET_EPOCH) return null;
    return {
      uid: String(d.uid || uid),
      ownedCars: Array.isArray(d.ownedCars) ? sanitizeStringList(d.ownedCars, 60) : ['tesla_model_3'],
      activeCarId: sanitizeId(String(d.activeCarId || 'tesla_model_3'), 64, 'tesla_model_3'),
      totalMilesDriven: clampNum(Number(d.totalMilesDriven ?? 0), 0, 100000000),
      highestSpeedMph: clampNum(Number(d.highestSpeedMph ?? 0), 0, 1000),
      missionsCompleted: clampNum(Number(d.missionsCompleted ?? 0), 0, 1000000),
      policeEscapesCount: clampNum(Number(d.policeEscapesCount ?? 0), 0, 1000000),
      locationsVisited: Array.isArray(d.locationsVisited) ? sanitizeStringList(d.locationsVisited, 60) : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudCarSave(user: User, data: Omit<CloudCarSave, 'uid'>): Promise<void> {
  await ensureUserProfile(user);
  const path = `users/${user.uid}/saves/car`;
  try {
    const payload = {
      uid: user.uid,
      resetEpoch: PORTAL_RESET_EPOCH,
      ownedCars: sanitizeStringList(data.ownedCars, 60),
      activeCarId: sanitizeId(data.activeCarId, 64, 'tesla_model_3'),
      totalMilesDriven: clampNum(Number(data.totalMilesDriven.toFixed(2)), 0, 100000000),
      highestSpeedMph: clampNum(Math.round(data.highestSpeedMph), 0, 1000),
      missionsCompleted: clampNum(Math.round(data.missionsCompleted), 0, 1000000),
      policeEscapesCount: clampNum(Math.round(data.policeEscapesCount), 0, 1000000),
      locationsVisited: sanitizeStringList(data.locationsVisited, 60),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', user.uid, 'saves', 'car'), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CloudMaglevSave {
  uid: string;
  xp: number;
  points?: number;
  level: number;
  unlockedTrains: string[];
  selectedTrainId: string;
  selectedJourneyId: string;
  completedJourneysCount: number;
  totalDistanceKm: number;
  perfectStops: number;
  maxSpeedReachedKmh: number;
}

export async function loadCloudMaglevSave(uid: string): Promise<CloudMaglevSave | null> {
  const path = `users/${uid}/saves/maglev`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'saves', 'maglev'));
    if (!snap.exists()) return null;
    const d = snap.data();
    // Ignore pre-wipe cloud saves
    if (d.resetEpoch !== PORTAL_RESET_EPOCH) return null;
    return {
      uid: String(d.uid || uid),
      xp: clampNum(Number(d.xp ?? 0), 0, 100000000),
      points: clampNum(Math.floor(Number(d.points ?? 0)), 0, 100000000),
      level: clampNum(Number(d.level ?? 1), 1, 999),
      unlockedTrains: Array.isArray(d.unlockedTrains)
        ? sanitizeStringList(d.unlockedTrains, 40)
        : ['starter'],
      selectedTrainId: sanitizeId(String(d.selectedTrainId || 'starter'), 48, 'starter'),
      selectedJourneyId: sanitizeId(
        String(d.selectedJourneyId || 'metropolis_express'),
        48,
        'metropolis_express'
      ),
      completedJourneysCount: clampNum(Number(d.completedJourneysCount ?? 0), 0, 1000000),
      totalDistanceKm: clampNum(Number(d.totalDistanceKm ?? 0), 0, 100000000),
      perfectStops: clampNum(Number(d.perfectStops ?? 0), 0, 1000000),
      maxSpeedReachedKmh: clampNum(Number(d.maxSpeedReachedKmh ?? 0), 0, 1000000000),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudMaglevSave(
  user: User,
  data: Omit<CloudMaglevSave, 'uid'>
): Promise<void> {
  await ensureUserProfile(user);
  const path = `users/${user.uid}/saves/maglev`;
  try {
    const payload = {
      uid: user.uid,
      resetEpoch: PORTAL_RESET_EPOCH,
      xp: clampNum(Math.round(data.xp), 0, 100000000),
      points: clampNum(Math.floor(data.points ?? 0), 0, 100000000),
      level: clampNum(Math.round(data.level), 1, 999),
      unlockedTrains: sanitizeStringList(data.unlockedTrains, 40),
      selectedTrainId: sanitizeId(data.selectedTrainId, 48, 'starter'),
      selectedJourneyId: sanitizeId(data.selectedJourneyId, 48, 'metropolis_express'),
      completedJourneysCount: clampNum(Math.round(data.completedJourneysCount), 0, 1000000),
      totalDistanceKm: clampNum(Number(data.totalDistanceKm.toFixed(2)), 0, 100000000),
      perfectStops: clampNum(Math.round(data.perfectStops), 0, 1000000),
      maxSpeedReachedKmh: clampNum(Math.round(data.maxSpeedReachedKmh), 0, 1000000000),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', user.uid, 'saves', 'maglev'), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
