import { useEffect, useRef } from "react";

import { useAuth } from "@/context/auth";

type ProfileModalProps = {
  onClose: () => void;
};

const YEAR_OF_STUDY_LABELS: Record<string, string> = {
  first: "First",
  second: "Second",
  third: "Third",
  fourth: "Fourth",
  others: "Others",
};

export function ProfileModal({ onClose }: ProfileModalProps) {
  const { account } = useAuth();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [onClose]);

  if (!account) return null;

  return (
    <div
      className="auth-modal"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="auth-modal__window"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
      >
        <button
          className="auth-modal__close"
          type="button"
          onClick={onClose}
          ref={closeRef}
          aria-label="Close profile"
        >
          ×
        </button>

        <p className="eyebrow">ACCOUNT / PROFILE</p>
        <h2 id="profile-modal-title">Your profile</h2>
        <p className="auth-modal__lede">
          Your account details for Omega &apos;26.
        </p>

        <dl className="profile-fields">
          <div>
            <dt>Name</dt>
            <dd>{account.name}</dd>
          </div>
          <div>
            <dt>Username</dt>
            <dd>{account.email}</dd>
          </div>
          <div>
            <dt>Mobile number</dt>
            <dd>{account.mobileNumber || "—"}</dd>
          </div>
          <div>
            <dt>Department</dt>
            <dd>{account.department || "—"}</dd>
          </div>
          <div>
            <dt>College</dt>
            <dd>{account.college || "—"}</dd>
          </div>
          <div>
            <dt>Year of study</dt>
            <dd>
              {YEAR_OF_STUDY_LABELS[account.yearOfStudy] ||
                account.yearOfStudy ||
                "—"}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

export default ProfileModal;
