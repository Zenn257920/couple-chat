import { fetch } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import { apiOrigin, buildRequest, parseSessionCookie } from './protocol.cjs';

export const origin = apiOrigin(process.env.EXPO_PUBLIC_WE_TALK_URL || 'https://couple-chat-umber.vercel.app');
const STORE = 'we-talk.session.' + origin.replace(/[^A-Z0-9._-]/gi, '_');
let cookie;
let epoch = 0;
let storageQueue = Promise.resolve();

function persist(value) {
  cookie = value;
  storageQueue = storageQueue.catch(() => {}).then(() => value
    ? SecureStore.setItemAsync(STORE, value)
    : SecureStore.deleteItemAsync(STORE));
  return storageQueue;
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method, body, auth = true, updateSession = false } = {}) {
  if (cookie === undefined) cookie = (await SecureStore.getItemAsync(STORE)) || null;
  const requestEpoch = epoch;
  const request = buildRequest(origin, path, method, body, auth ? cookie : undefined);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16000);
  try {
    const response = await fetch(request.url, { ...request.options, signal: controller.signal });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new ApiError(payload?.error || payload?.message || `Request failed (${response.status})`, response.status);
    }
    if (updateSession && requestEpoch === epoch) {
      const raw = response.headers.get('set-cookie');
      const updated = parseSessionCookie(raw);
      if (updated !== undefined) await persist(updated);
      if (path === '/api/auth/sign-in/email' && !updated) {
        throw new ApiError('Sign-in succeeded, but the server session could not be saved on this device.', 0);
      }
    }
    return payload;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(controller.signal.aborted ? 'The server took too long. Please try again.' : 'Unable to connect. Check your internet and try again.', 0);
  } finally {
    clearTimeout(timeout);
  }
}

export function post(path, body, options) {
  return api(path, { method: 'POST', body: body ?? {}, ...options });
}

export async function session() {
  const data = await api('/api/auth/get-session', { updateSession: true });
  return data?.user ?? null;
}

export async function clearSession() {
  epoch += 1;
  await persist(null);
}

export async function signOut() {
  try {
    await post('/api/auth/sign-out');
  } finally {
    await clearSession();
  }
}
