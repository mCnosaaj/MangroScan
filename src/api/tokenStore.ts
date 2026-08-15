export interface ApiTokenSession {
  accessToken: string;
  expiresAt: string;
}

export interface TokenStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ApiTokenStore {
  getSession(): ApiTokenSession | null;
  getAccessToken(): string | null;
  setSession(session: ApiTokenSession): void;
  clear(): void;
}

const SESSION_STORAGE_KEY = "mangroscan.api.session";

function browserSessionStorage(): TokenStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function validSession(value: unknown): value is ApiTokenSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Partial<ApiTokenSession>;
  return Boolean(
    session.accessToken?.trim()
    && session.expiresAt
    && Number.isFinite(Date.parse(session.expiresAt)),
  );
}

export function createApiTokenStore(options: {
  storage?: TokenStorage | null;
  storageKey?: string;
  now?: () => number;
} = {}): ApiTokenStore {
  const storage = options.storage === undefined ? browserSessionStorage() : options.storage;
  const storageKey = options.storageKey ?? SESSION_STORAGE_KEY;
  const now = options.now ?? Date.now;
  let memorySession: ApiTokenSession | null = null;

  const clear = () => {
    memorySession = null;
    try {
      storage?.removeItem(storageKey);
    } catch {
      // Session storage may be unavailable in privacy-restricted browser contexts.
    }
  };

  const read = (): ApiTokenSession | null => {
    if (memorySession) {
      if (Date.parse(memorySession.expiresAt) > now()) return memorySession;
      clear();
      return null;
    }
    let value: unknown;
    try {
      const raw = storage?.getItem(storageKey);
      value = raw ? JSON.parse(raw) : null;
    } catch {
      clear();
      return null;
    }
    if (!validSession(value) || Date.parse(value.expiresAt) <= now()) {
      clear();
      return null;
    }
    memorySession = value;
    return memorySession;
  };

  return {
    getSession: read,
    getAccessToken() {
      return read()?.accessToken ?? null;
    },
    setSession(session) {
      if (!validSession(session)) throw new Error("A valid access token and ISO-8601 expiry are required.");
      if (Date.parse(session.expiresAt) <= now()) throw new Error("The access token is already expired.");
      memorySession = { ...session, accessToken: session.accessToken.trim() };
      try {
        storage?.setItem(storageKey, JSON.stringify(memorySession));
      } catch {
        // Keep the token in memory if session storage is unavailable.
      }
    },
    clear,
  };
}

export const apiTokenStore = createApiTokenStore();
