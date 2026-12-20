import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { apiUrl } from "@/lib/api";
import type { AmbassadorProfile } from "@/lib/ambassadors";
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
          yearOfStudy:
            typeof account.yearOfStudy === "string" ? account.yearOfStudy : "",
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
  const [ambassadorOpen, setAmbassadorOpen] = useState(false);
  const [ambassador, setAmbassadorState] = useState<AmbassadorProfile | null>(
    null,
  );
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

  const refreshAmbassador = useCallback(async () => {
    if (!token) {
      setAmbassadorState(null);
      return;
    }

    try {
      const response = await fetch(apiUrl("/api/ambassador/me"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        if (response.status === 401) setAmbassadorState(null);
        return;
      }
      const body = (await response.json().catch(() => null)) as {
        ambassador?: AmbassadorProfile | null;
      } | null;
      setAmbassadorState(body?.ambassador ?? null);
    } catch {
      setAmbassadorState(null);
    }
  }, [token]);

  useEffect(() => {
    void refreshAmbassador();
  }, [refreshAmbassador]);

  const openAuth = useCallback(() => setAuthOpen(true), []);
  const closeAuth = useCallback(() => setAuthOpen(false), []);
  const openAmbassador = useCallback(() => setAmbassadorOpen(true), []);
  const closeAmbassador = useCallback(() => setAmbassadorOpen(false), []);
  const setAmbassador = useCallback((next: AmbassadorProfile | null) => {
    setAmbassadorState(next);
  }, []);
  const authenticate = useCallback((next: AuthAccount, nextToken: string) => {
    setSession({ account: next, token: nextToken });
    setAuthOpen(false);
  }, []);
  const signOut = useCallback(() => {
    setSession(null);
    setAuthOpen(false);
    setAmbassadorOpen(false);
    setAmbassadorState(null);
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
      ambassador,
      ambassadorOpen,
      openAuth,
      closeAuth,
      openAmbassador,
      closeAmbassador,
      authenticate,
      setAmbassador,
      refreshAmbassador,
      signOut,
    }),
    [
      account,
      token,
      authOpen,
      ambassador,
      ambassadorOpen,
      openAuth,
      closeAuth,
      openAmbassador,
      closeAmbassador,
      authenticate,
      setAmbassador,
      refreshAmbassador,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
