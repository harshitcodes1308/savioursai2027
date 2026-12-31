import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { API_BASE_URL } from './theme';

const REFRESH_KEY = 'saviours.mobile.refresh.v1';

export type MobileUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  planType: string;
  onboardingComplete: boolean;
};

type TokenResponse = { accessToken: string; refreshToken: string; user: MobileUser };

let accessToken: string | null = null;
let currentUser: MobileUser | null = null;
let refreshPromise: Promise<MobileUser | null> | null = null;

export function getAccessToken() { return accessToken; }
export function getCurrentUser() { return currentUser; }

async function authRequest(path: string, body: object): Promise<TokenResponse> {
  const response = await fetch(`${API_BASE_URL}/api/mobile/auth/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || data.message || 'Could not connect. Please try again.');
  return data as TokenResponse;
}

async function saveSession(session: TokenResponse) {
  accessToken = session.accessToken;
  currentUser = session.user;
  await SecureStore.setItemAsync(REFRESH_KEY, session.refreshToken);
  return session.user;
}

export async function login(email: string, password: string) {
  return saveSession(await authRequest('login', { email: email.trim().toLowerCase(), password }));
}

export async function signup(name: string, email: string, password: string, phone?: string) {
  return saveSession(await authRequest('signup', { name: name.trim(), email: email.trim().toLowerCase(), password, phone: phone?.trim() || undefined }));
}

export async function googleLogin(): Promise<MobileUser | null> {
  const bytes = await Crypto.getRandomBytesAsync(32);
  const codeVerifier = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, codeVerifier, { encoding: Crypto.CryptoEncoding.BASE64 });
  const codeChallenge = digest.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const result = await WebBrowser.openAuthSessionAsync(`${API_BASE_URL}/api/mobile/auth/google/start?code_challenge=${codeChallenge}`, 'savioursai://auth/google');
  if (result.type !== 'success') return null;
  const parsed = Linking.parse(result.url);
  if (parsed.queryParams?.error) throw new Error('Google sign-in was not completed. Please try again.');
  const ticket = parsed.queryParams?.ticket;
  if (typeof ticket !== 'string') throw new Error('Google sign-in did not return a valid ticket.');
  return saveSession(await authRequest('google/exchange', { ticket, codeVerifier }));
}

export async function refreshSession(): Promise<MobileUser | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const stored = await SecureStore.getItemAsync(REFRESH_KEY);
    if (!stored) { accessToken = null; currentUser = null; return null; }
    try { return await saveSession(await authRequest('refresh', { refreshToken: stored })); }
    catch {
      accessToken = null; currentUser = null;
      await SecureStore.deleteItemAsync(REFRESH_KEY);
      return null;
    }
  })();
  try { return await refreshPromise; }
  finally { refreshPromise = null; }
}

export async function logout() {
  const stored = await SecureStore.getItemAsync(REFRESH_KEY);
  accessToken = null;
  currentUser = null;
  await SecureStore.deleteItemAsync(REFRESH_KEY);
  if (stored) {
    try { await authRequest('logout', { refreshToken: stored }); }
    catch { /* Local sign-out must work even offline. */ }
  }
}
