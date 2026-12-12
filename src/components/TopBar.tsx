import { HERO } from "@/data/site";
import { AutobotDevice } from "@/components/AutobotDevice";
import { useAuth } from "@/context/auth";

export function TopBar() {
  const { account, openAuth, signOut } = useAuth();

  return (
    <header className="topbar">
      <div className="topbar__left">
        <div className="status">{HERO.status}</div>
        <AutobotDevice />
      </div>
      <div className="topbar__dates">{HERO.dates}</div>
      <div className="topbar__actions">
        <button
          className="topbar__cta"
          type="button"
          onClick={account ? signOut : openAuth}
          title={account ? `Signed in as ${account.email}` : undefined}
        >
          {account ? "LOG OUT" : "LOGIN"}
        </button>
      </div>
    </header>
  );
}
