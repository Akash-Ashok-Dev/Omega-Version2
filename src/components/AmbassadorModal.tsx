import { useEffect, useRef, useState, type FormEvent } from "react";

import { apiUrl } from "@/lib/api";
import {
  useAuth,
  type AuthAccount,
} from "@/context/auth";
import {
  AMBASSADOR_PRIZE_POOL,
  AMBASSADOR_RULES,
  type AmbassadorProfile,
} from "@/lib/ambassadors";

type AmbassadorModalProps = {
  onClose?: () => void;
};

type AmbassadorField =
  | "name"
  | "mobileNumber"
  | "mail"
  | "department"
  | "college"
  | "yearOfStudy";
type AmbassadorInput = Record<AmbassadorField, string>;

function inputFromAccount(account: AuthAccount | null): AmbassadorInput {
  return {
    name: account?.name ?? "",
    mobileNumber: account?.mobileNumber ?? "",
    mail: account?.email ?? "",
    department: account?.department ?? "",
    college: account?.college ?? "",
    yearOfStudy: account?.yearOfStudy ?? "",
  };
}

export function AmbassadorModal({ onClose }: AmbassadorModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const {
    account,
    token,
    authOpen,
    openAuth,
    ambassador,
    setAmbassador,
    closeAmbassador,
  } = useAuth();
  const dismiss = onClose ?? closeAmbassador;
  const [values, setValues] = useState<AmbassadorInput>(() =>
    inputFromAccount(account),
  );
  const [result, setResult] = useState<AmbassadorProfile | null>(ambassador);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const appliedAccountId = useRef<string | null>(account?.id ?? null);
  const locked = !account;
  const profileLocked = Boolean(account);

  useEffect(() => {
    if (!account) {
      appliedAccountId.current = null;
      return;
    }
    if (appliedAccountId.current === account.id) return;

    appliedAccountId.current = account.id;
    setValues(inputFromAccount(account));
  }, [account]);

  useEffect(() => {
    setResult(ambassador);
  }, [ambassador]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!authOpen) closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (authOpen) return;

      if (event.key === "Escape") {
        dismiss();
        return;
      }

      if (event.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), a[href]",
        ),
      ).filter((element) => !element.closest("[inert]"));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [authOpen, dismiss]);

  function update(field: AmbassadorField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || locked) return;

    setError("");
    setSubmitting(true);

    try {
      const response = await fetch(apiUrl("/api/ambassador/register"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: values.name.trim(),
          mobileNumber: values.mobileNumber.trim(),
          mail: values.mail.trim(),
          department: values.department.trim(),
          college: values.college.trim(),
          yearOfStudy: values.yearOfStudy,
          rulesAccepted,
        }),
      });
      const body = await response.json().catch(() => null);

      if (!response.ok) {
        const fieldError = body?.fields
          ? Object.values(body.fields)[0]
          : undefined;
        const message =
          typeof fieldError === "string" ? fieldError : body?.error;
        throw new Error(
          typeof message === "string"
            ? message
            : "Could not register you as an ambassador. Please try again.",
        );
      }

      const next = body?.ambassador as AmbassadorProfile | null;
      if (!next) throw new Error("Your ambassador code could not be created.");

      setAmbassador(next);
      setResult(next);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not register you as an ambassador. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function copyCode() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div
      className="registration-modal"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <div
        className={`registration-modal__window${locked ? " is-locked" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ambassador-modal-title"
        ref={dialogRef}
      >
        <button
          className="registration-modal__close"
          type="button"
          onClick={dismiss}
          ref={closeRef}
          aria-label="Close ambassador registration"
        >
          ×
        </button>

        {locked && (
          <div className="registration-modal__lock">
            <div className="registration-modal__lock-card">
              <p className="eyebrow">ACCOUNT REQUIRED</p>
              <h3>Sign in to continue</h3>
              <p>
                Sign in or create an Omega account first. Your ambassador form
                will be filled in from your profile.
              </p>
              <button
                className="registration-form__submit"
                type="button"
                onClick={openAuth}
              >
                Sign in to register ↗
              </button>
            </div>
          </div>
        )}

        <div
          className="registration-modal__content"
          inert={locked}
        >
          <div className="registration-modal__intro">
            <p className="eyebrow">OMEGA 2.0 / CAMPUS AMBASSADOR</p>
            <h2 id="ambassador-modal-title">
              {result ? "You're an ambassador." : "Lead the call."}
            </h2>
            {result ? (
              <p>
                Share this code with teams you bring to Omega. Their
                registrations using your code appear on your ambassador
                dashboard.
              </p>
            ) : (
              <p>
                Confirm your profile details below and we&apos;ll generate your
                personal ambassador code.
              </p>
            )}
          </div>

          {result ? (
            <div className="ambassador-modal__result">
              <p className="eyebrow">YOUR AMBASSADOR CODE</p>
              <code className="ambassador-modal__code">{result.code}</code>
              <p className="ambassador-modal__hint">
                Give this 8-character code to every team you register. It can be
                used on any team registration form.
              </p>
              <div className="ambassador-modal__actions">
                <button
                  className="registration-form__submit"
                  type="button"
                  onClick={() => void copyCode()}
                >
                  {copied ? "Copied ✓" : "Copy code ↗"}
                </button>
                <a
                  className="ambassador-modal__dashboard-link"
                  href="/ambassador-dashboard"
                >
                  Open ambassador dashboard ↗
                </a>
                <a
                  className="ambassador-modal__dashboard-link"
                  href="https://chat.whatsapp.com/FiTHCYtuw0y4mJNpssmkqK?s=sw&p=a&iam=2"
                  target="_blank"
                  rel="noreferrer"
                >
                  Join ambassador WhatsApp ↗
                </a>
              </div>
            </div>
          ) : (
            <form className="registration-form" onSubmit={handleSubmit}>
              <div className="ambassador-rules">
                <p className="eyebrow">AMBASSADOR RULES</p>
                <div className="ambassador-prize" aria-label={`Prize pool ${AMBASSADOR_PRIZE_POOL}`}>
                  <span className="ambassador-prize__label">PRIZE POOL</span>
                  <strong className="ambassador-prize__value">{AMBASSADOR_PRIZE_POOL}</strong>
                  <span className="ambassador-prize__note">for campus ambassadors</span>
                </div>
                <ul className="ambassador-rules__list">
                  {AMBASSADOR_RULES.map((rule) => {
                    const isPrize = rule.toLowerCase().includes("prize pool");
                    return (
                      <li key={rule} className={isPrize ? "is-prize" : undefined}>
                        {rule}
                      </li>
                    );
                  })}
                </ul>
                <label className="ambassador-rules__accept">
                  <input
                    type="checkbox"
                    checked={rulesAccepted}
                    onChange={(event) => setRulesAccepted(event.target.checked)}
                    required
                    disabled={submitting || profileLocked}
                  />
                  <span>I have read and agree to the ambassador rules.</span>
                </label>
              </div>
              <label>
                Name
                <input
                  type="text"
                  value={values.name}
                  onChange={(event) => update("name", event.target.value)}
                  minLength={2}
                  maxLength={120}
                  autoComplete="name"
                  required
                  disabled={submitting || profileLocked}
                />
              </label>
              <label>
                Mobile number
                <input
                  type="tel"
                  inputMode="numeric"
                  value={values.mobileNumber}
                  onChange={(event) =>
                    update(
                      "mobileNumber",
                      event.target.value.replace(/\D/g, "").slice(0, 10),
                    )
                  }
                  pattern="[0-9]{10}"
                  maxLength={10}
                  autoComplete="tel"
                  required
                  disabled={submitting || profileLocked}
                />
              </label>
              <label>
                Mail
                <input
                  type="email"
                  value={values.mail}
                  onChange={(event) => update("mail", event.target.value)}
                  maxLength={255}
                  autoComplete="email"
                  required
                  disabled={submitting}
                />
              </label>
              <label>
                Department
                <input
                  type="text"
                  value={values.department}
                  onChange={(event) =>
                    update("department", event.target.value)
                  }
                  maxLength={255}
                  required
                  disabled={submitting || profileLocked}
                />
              </label>
              <label>
                College
                <input
                  type="text"
                  value={values.college}
                  onChange={(event) => update("college", event.target.value)}
                  maxLength={255}
                  autoComplete="organization"
                  required
                  disabled={submitting || profileLocked}
                />
              </label>
              <label>
                Year of study
                <select
                  value={values.yearOfStudy}
                  onChange={(event) =>
                    update("yearOfStudy", event.target.value)
                  }
                  required
                  disabled={submitting || profileLocked}
                >
                  <option value="">Select year</option>
                  <option value="first">First</option>
                  <option value="second">Second</option>
                  <option value="third">Third</option>
                  <option value="fourth">Fourth</option>
                  <option value="others">Others</option>
                </select>
              </label>

              {error && (
                <p className="registration-form__error" role="alert">
                  {error}
                </p>
              )}

              <button
                className="registration-form__submit"
                type="submit"
                disabled={submitting}
              >
                {submitting
                  ? "Creating your code…"
                  : "Confirm and get my code ↗"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default AmbassadorModal;
