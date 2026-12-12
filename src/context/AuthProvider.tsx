import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  AuthContext,
  type AuthAccount,
} from "@/context/auth";

const STORAGE_KEY = "omega-account";

function readStoredAccount(): AuthAccount | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthAccount> | null;
    if (
      parsed &&
      typeof parsed.id === "string" &&
      typeof parsed.name === "string" &&
      typeof parsed.email === "string"
    ) {
      return {
        id: parsed.id,
        name: parsed.name,
        email: parsed.email,
        createdAt:
          typeof parsed.createdAt === "string" ? parsed.createdAt : undefined,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AuthAccount | null>(readStoredAccount);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    if (account) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(account));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, [account]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setAccount(readStoredAccount());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const openAuth = useCallback(() => setAuthOpen(true), []);
  const closeAuth = useCallback(() => setAuthOpen(false), []);
  const authenticate = useCallback((next: AuthAccount) => {
    setAccount(next);
    setAuthOpen(false);
  }, []);
  const signOut = useCallback(() => {
    setAccount(null);
    setAuthOpen(false);
  }, []);

  const value = useMemo(
    () => ({
      account,
      authOpen,
      openAuth,
      closeAuth,
      authenticate,
      signOut,
    }),
    [account, authOpen, openAuth, closeAuth, authenticate, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
