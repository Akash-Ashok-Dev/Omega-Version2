import { useEffect, useRef, useState, type FormEvent } from "react";

import { apiUrl } from "@/lib/api";
import { useAuth, type AuthAccount } from "@/context/auth";

type Mode = "login" | "signup" | "forgot";

function firstFieldError(body: unknown) {
  const fields = (body as { fields?: Record<string, unknown> } | null)?.fields;
  if (!fields) return undefined;
  return Object.values(fields)[0];
}

export function AuthModal() {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { closeAuth, authenticate } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [department, setDepartment] = useState("");
  const [college, setCollege] = useState("");
  const [yearOfStudy, setYearOfStudy] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetRequested, setResetRequested] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeAuth();
        return;
      }

      if (event.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), a[href]',
      );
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
  }, [closeAuth]);

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
    setNotice("");
    setPassword("");
    setOtp("");
    setNewPassword("");
    setConfirmPassword("");
    setResetRequested(false);
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setError("");
    setNotice("");
    setSubmitting(true);

    try {
      const response = await fetch(apiUrl("/api/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const body = await response.json().catch(() => null);

      if (!response.ok) {
        const fieldError = firstFieldError(body);
        throw new Error(
          typeof fieldError === "string"
            ? fieldError
            : body?.error ?? "Login failed. Please try again.",
        );
      }

      if (typeof body?.token !== "string") {
        throw new Error("Login session could not be created. Please try again.");
      }
      authenticate(body.account as AuthAccount, body.token);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Login failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setError("");
    setNotice("");
    setSubmitting(true);

    try {
      const response = await fetch(apiUrl("/api/auth/signup"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          mobileNumber: mobileNumber.trim(),
          department: department.trim(),
          college: college.trim(),
          yearOfStudy,
          password,
        }),
      });
      const body = await response.json().catch(() => null);

      if (!response.ok) {
        const fieldError = firstFieldError(body);
        throw new Error(
          typeof fieldError === "string"
            ? fieldError
            : body?.error ?? "Could not create your account.",
        );
      }

      setMode("login");
      setPassword("");
      setNotice("Account created. Please log in with your new password.");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not create your account.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function requestResetOtp() {
    if (submitting) return;

    setError("");
    setNotice("");
    setSubmitting(true);

    try {
      const response = await fetch(apiUrl("/api/auth/forgot-password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const body = await response.json().catch(() => null);

      if (!response.ok) {
        const fieldError = firstFieldError(body);
        throw new Error(
          typeof fieldError === "string"
            ? fieldError
            : body?.error ?? "Could not send the reset OTP.",
        );
      }

      setResetRequested(true);
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setNotice(
        typeof body?.message === "string"
          ? body.message
          : "We sent a 6-digit OTP to your email.",
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not send the reset OTP.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await requestResetOtp();
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setError("");
    setNotice("");

    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(apiUrl("/api/auth/reset-password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          otp: otp.trim(),
          password: newPassword,
        }),
      });
      const body = await response.json().catch(() => null);

      if (!response.ok) {
        const fieldError = firstFieldError(body);
        throw new Error(
          typeof fieldError === "string"
            ? fieldError
            : body?.error ?? "Could not reset your password.",
        );
      }

      setMode("login");
      setResetRequested(false);
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setPassword("");
      setNotice("Password updated. Please log in with your new password.");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not reset your password.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const title =
    mode === "signup"
      ? "Sign up"
      : mode === "forgot"
        ? "Forgot password"
        : "Log in";

  return (
    <div
      className="auth-modal"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeAuth();
      }}
    >
      <div
        className="auth-modal__window"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        ref={dialogRef}
      >
        <button
          className="auth-modal__close"
          type="button"
          onClick={closeAuth}
          ref={closeRef}
          aria-label="Close account dialog"
        >
          ×
        </button>

        <p className="eyebrow">OMEGA &apos;26 / ACCOUNT</p>
        <h2 id="auth-modal-title">{title}</h2>

        {mode === "login" && (
          <>
            <p className="auth-modal__lede">
              Log in with your email and password.
            </p>
            <form className="auth-form" onSubmit={handleLogin}>
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                  disabled={submitting}
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                  disabled={submitting}
                />
              </label>

              {notice && (
                <p className="auth-form__notice" role="status">
                  {notice}
                </p>
              )}
              {error && (
                <p className="auth-form__error" role="alert">
                  {error}
                </p>
              )}

              <button
                className="auth-form__submit"
                type="submit"
                disabled={submitting}
              >
                {submitting ? "Logging in…" : "Log in ↗"}
              </button>
            </form>

            <div className="auth-modal__links">
              <button
                className="auth-link"
                type="button"
                onClick={() => switchMode("forgot")}
              >
                Forgot password?
              </button>
              <p>
                Don&apos;t have an account?{" "}
                <button
                  className="auth-link"
                  type="button"
                  onClick={() => switchMode("signup")}
                >
                  Sign up
                </button>
              </p>
            </div>
          </>
        )}

        {mode === "signup" && (
          <>
            <p className="auth-modal__lede">
              Create your account to register and track your passes.
            </p>
            <form className="auth-form" onSubmit={handleSignup}>
              <label>
                Name
                <input
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  minLength={2}
                  maxLength={120}
                  autoComplete="name"
                  required
                  disabled={submitting}
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  maxLength={255}
                  autoComplete="email"
                  required
                  disabled={submitting}
                />
              </label>
              <label>
                Mobile number
                <input
                  type="tel"
                  inputMode="numeric"
                  value={mobileNumber}
                  onChange={(event) =>
                    setMobileNumber(
                      event.target.value.replace(/\D/g, "").slice(0, 10),
                    )
                  }
                  pattern="[0-9]{10}"
                  maxLength={10}
                  autoComplete="tel"
                  required
                  disabled={submitting}
                />
              </label>
              <label>
                Department
                <input
                  type="text"
                  value={department}
                  onChange={(event) => setDepartment(event.target.value)}
                  maxLength={255}
                  required
                  disabled={submitting}
                />
              </label>
              <label>
                College
                <input
                  type="text"
                  value={college}
                  onChange={(event) => setCollege(event.target.value)}
                  maxLength={255}
                  autoComplete="organization"
                  required
                  disabled={submitting}
                />
              </label>
              <label>
                Year of study
                <select
                  value={yearOfStudy}
                  onChange={(event) => setYearOfStudy(event.target.value)}
                  required
                  disabled={submitting}
                >
                  <option value="">Select year</option>
                  <option value="first">First</option>
                  <option value="second">Second</option>
                  <option value="third">Third</option>
                  <option value="fourth">Fourth</option>
                  <option value="others">Others</option>
                </select>
              </label>
              <label>
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={8}
                  maxLength={200}
                  autoComplete="new-password"
                  required
                  disabled={submitting}
                />
              </label>

              {error && (
                <p className="auth-form__error" role="alert">
                  {error}
                </p>
              )}

              <button
                className="auth-form__submit"
                type="submit"
                disabled={submitting}
              >
                {submitting ? "Creating account…" : "Create account ↗"}
              </button>
            </form>

            <div className="auth-modal__links">
              <p>
                Already have an account?{" "}
                <button
                  className="auth-link"
                  type="button"
                  onClick={() => switchMode("login")}
                >
                  Log in
                </button>
              </p>
            </div>
          </>
        )}

        {mode === "forgot" && !resetRequested && (
          <>
            <p className="auth-modal__lede">
              Enter your account email and we&apos;ll send you a 6-digit OTP.
            </p>
            <form className="auth-form" onSubmit={handleForgotRequest}>
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  maxLength={255}
                  autoComplete="email"
                  required
                  disabled={submitting}
                />
              </label>

              {error && (
                <p className="auth-form__error" role="alert">
                  {error}
                </p>
              )}

              <button
                className="auth-form__submit"
                type="submit"
                disabled={submitting}
              >
                {submitting ? "Sending OTP…" : "Send OTP ↗"}
              </button>
            </form>

            <div className="auth-modal__links">
              <p>
                Remembered your password?{" "}
                <button
                  className="auth-link"
                  type="button"
                  onClick={() => switchMode("login")}
                >
                  Log in
                </button>
              </p>
            </div>
          </>
        )}

        {mode === "forgot" && resetRequested && (
          <>
            <p className="auth-modal__lede">
              Enter the OTP sent to <b>{email}</b> and choose a new password.
            </p>
            <form className="auth-form" onSubmit={handleResetPassword}>
              <label>
                OTP
                <input
                  type="text"
                  value={otp}
                  onChange={(event) =>
                    setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  autoComplete="one-time-code"
                  required
                  disabled={submitting}
                />
              </label>
              <label>
                New password
                <input
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  minLength={8}
                  maxLength={200}
                  autoComplete="new-password"
                  required
                  disabled={submitting}
                />
              </label>
              <label>
                Confirm new password
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  minLength={8}
                  maxLength={200}
                  autoComplete="new-password"
                  required
                  disabled={submitting}
                />
              </label>

              {notice && (
                <p className="auth-form__notice" role="status">
                  {notice}
                </p>
              )}
              {error && (
                <p className="auth-form__error" role="alert">
                  {error}
                </p>
              )}

              <button
                className="auth-form__submit"
                type="submit"
                disabled={submitting}
              >
                {submitting ? "Resetting password…" : "Reset password ↗"}
              </button>
            </form>

            <div className="auth-modal__links">
              <button
                className="auth-link"
                type="button"
                onClick={() => void requestResetOtp()}
                disabled={submitting}
              >
                Resend OTP
              </button>
              <button
                className="auth-link"
                type="button"
                onClick={() => {
                  setResetRequested(false);
                  setOtp("");
                  setNewPassword("");
                  setConfirmPassword("");
                  setError("");
                  setNotice("");
                }}
                disabled={submitting}
              >
                Use a different email
              </button>
              <button
                className="auth-link"
                type="button"
                onClick={() => switchMode("login")}
                disabled={submitting}
              >
                Back to log in
              </button>
            </div>
          </>
        )}

      </div>
    </div>
  );
}

export default AuthModal;
