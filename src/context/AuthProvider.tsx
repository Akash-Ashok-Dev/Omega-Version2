import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { apiUrl } from "@/lib/api";
import {
  AuthContext,
  type AuthAccount,
} from "@/context/auth";

const STORAGE_KEY = "omega-account";

type AuthSession = {
  account: AuthAccount;
  token: string;
};

function readStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as
      | { account?: Partial<AuthAccount>; token?: unknown }
      | null;
    const account = parsed?.account;
    if (
      parsed &&
      typeof parsed.token === "string" &&
      account &&
      typeof account.id === "string" &&
      typeof account.name === "string" &&
      typeof account.email === "string"
    ) {
      return {
        account: {
          id: account.id,
          name: account.name,
          email: account.email,
          mobileNumber:
            typeof account.mobileNumber === "string"
              ? account.mobileNumber
              : "",
          department:
            typeof account.department === "string" ? account.department : "",
          college: typeof account.college === "string" ? account.college : "",
          createdAt:
            typeof account.createdAt === "string"
              ? account.createdAt
              : undefined,
        },
        token: parsed.token,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(readStoredSession);
  const [authOpen, setAuthOpen] = useState(false);
  const account = session?.account ?? null;
  const token = session?.token ?? null;

  useEffect(() => {
    if (session) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, [session]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setSession(readStoredSession());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const openAuth = useCallback(() => setAuthOpen(true), []);
  const closeAuth = useCallback(() => setAuthOpen(false), []);
  const authenticate = useCallback((next: AuthAccount, nextToken: string) => {
    setSession({ account: next, token: nextToken });
    setAuthOpen(false);
  }, []);
  const signOut = useCallback(() => {
    setSession(null);
    setAuthOpen(false);
    if (token) {
      void fetch(apiUrl("/api/auth/logout"), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
  }, [token]);

  const value = useMemo(
    () => ({
      account,
      token,
      authOpen,
      openAuth,
      closeAuth,
      authenticate,
      signOut,
    }),
    [account, token, authOpen, openAuth, closeAuth, authenticate, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
