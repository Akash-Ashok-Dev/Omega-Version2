import { useEffect, useRef, useState } from "react";

import { HERO } from "@/data/site";
import { AutobotDevice } from "@/components/AutobotDevice";
import { ProfileModal } from "@/components/ProfileModal";
import { useAuth } from "@/context/auth";

type TopBarProps = {
  showBrand?: boolean;
};

export function TopBar({ showBrand = true }: TopBarProps = {}) {
  const { account, ambassador, openAuth, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!account) {
      setMenuOpen(false);
      setProfileOpen(false);
    }
  }, [account]);

  function handleLogout() {
    setMenuOpen(false);
    setProfileOpen(false);
    signOut();
  }

  return (
    <>
      <header className={`topbar${showBrand ? "" : " topbar--dashboard"}`}>
        {showBrand && (
          <div className="topbar__left">
            <div className="status">{HERO.status}</div>
            <AutobotDevice />
          </div>
        )}
        <div className="topbar__dates">{HERO.dates}</div>
        <div className="topbar__actions">
          {account ? (
            <div className="topbar__account" ref={menuRef}>
              <button
                className="button button--register topbar__cta topbar__account-trigger"
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                title={account.email}
              >
                <span className="topbar__account-name">{account.name}</span>
                <span className="topbar__account-caret" aria-hidden="true">
                  ▾
                </span>
              </button>

              {menuOpen && (
                <div className="account-menu" role="menu">
                  <button
                    className="account-menu__item"
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setProfileOpen(true);
                    }}
                  >
                    Profile
                  </button>
                  <a
                    className="account-menu__item"
                    href="/dashboard"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                  >
                    Event dashboard
                  </a>
                  {ambassador && (
                    <a
                      className="account-menu__item"
                      href="/ambassador-dashboard"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                    >
                      Ambassador dashboard
                    </a>
                  )}
                  <button
                    className="account-menu__item"
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                  >
                    Logout
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              className="button button--register topbar__cta"
              type="button"
              onClick={openAuth}
            >
              LOGIN
            </button>
          )}
        </div>
      </header>

      {profileOpen && <ProfileModal onClose={() => setProfileOpen(false)} />}
    </>
  );
}
