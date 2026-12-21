import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { apiUrl } from "@/lib/api";
import { normalizeAmbassadorCode } from "@/lib/ambassadors";
import {
  clearRegistrationDraft,
  readRegistrationDraft,
  writeRegistrationDraft,
  type DraftMember,
  type DraftPhase,
  type DraftRegistrationResult,
} from "@/lib/registrationDraft";
import { useAuth, type AuthAccount } from "@/context/auth";

type RegistrationModalProps = {
  eventTitle: string;
  passTitle: string;
  onClose: () => void;
};

type RegistrationResponse = DraftRegistrationResult;

type Phase =
  | "form"
  | "submitting"
  | "qr"
  | "transaction"
  | "saving"
  | "success";

type MemberField = keyof DraftMember;
type MemberInput = DraftMember;

const TEAM_SIZE = 3;
const EMPTY_MEMBER: MemberInput = {
  name: "",
  mobileNumber: "",
  mail: "",
  department: "",
  college: "",
  yearOfStudy: "",
  rasId: "",
  ieeeId: "",
  foodPreference: "",
  fasting: "",
};
const TRANSACTION_ID_RE = /^[A-Za-z0-9._/-]{4,100}$/;

function memberFromAccount(account: AuthAccount | null): MemberInput {
  return {
    ...EMPTY_MEMBER,
    name: account?.name ?? "",
    mobileNumber: account?.mobileNumber ?? "",
    mail: account?.email ?? "",
    department: account?.department ?? "",
    college: account?.college ?? "",
    yearOfStudy: account?.yearOfStudy ?? "",
  };
}

function memberHasContent(member: MemberInput) {
  return Boolean(
    member.name.trim() ||
    member.mobileNumber.trim() ||
    member.mail.trim() ||
    member.department.trim() ||
    member.college.trim() ||
    member.yearOfStudy.trim() ||
    member.rasId.trim() ||
    member.ieeeId.trim() ||
    member.foodPreference.trim() ||
    member.fasting.trim(),
  );
}

export function RegistrationModal({
  eventTitle,
  passTitle,
  onClose,
}: RegistrationModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { account, token, authOpen, openAuth } = useAuth();
  const isLocked = !account;
  const [draft] = useState(() => {
    const stored = readRegistrationDraft();
    if (!stored) return null;
    if (stored.eventTitle !== eventTitle || stored.passTitle !== passTitle) {
      return null;
    }
    if (stored.accountId && stored.accountId !== account?.id) return null;
    return stored;
  });
  const [phase, setPhase] = useState<Phase>(draft?.phase ?? "form");
  const [error, setError] = useState("");
  const [result, setResult] = useState<RegistrationResponse | null>(
    draft?.result ?? null,
  );
  const [teamName, setTeamName] = useState(draft?.teamName ?? "");
  const [ambassadorCode, setAmbassadorCode] = useState(
    draft?.ambassadorCode ?? "",
  );
  const [transactionId, setTransactionId] = useState(
    draft?.transactionId ?? "",
  );
  const [touched, setTouched] = useState(draft?.touched ?? false);
  const [members, setMembers] = useState<MemberInput[]>(() => {
    const saved = draft?.members ?? [];
    return Array.from({ length: TEAM_SIZE }, (_, index) => ({
      ...(index === 0 ? memberFromAccount(account) : { ...EMPTY_MEMBER }),
      ...(saved[index] ?? {}),
    }));
  });
  const appliedAccountId = useRef<string | null>(account?.id ?? null);

  const isSaving = phase === "saving";
  const isSubmitting = phase === "submitting" || isSaving;
  const fieldsDisabled = isSubmitting || phase === "success";
  const membershipField =
    passTitle === "RAS" || passTitle === "IEEE" ? "ieeeId" : null;
  const membershipLabel = membershipField ? "IEEE membership ID" : null;
  const hasMembershipId =
    !membershipField ||
    members.some((member) => member[membershipField].trim());

  const persistedPhase: DraftPhase =
    phase === "submitting"
      ? "form"
      : phase === "saving"
        ? "transaction"
        : phase;
  const shouldPersist = touched || persistedPhase !== "form" || Boolean(result);

  useEffect(() => {
    if (!account || !shouldPersist) return;
    writeRegistrationDraft({
      eventTitle,
      passTitle,
      phase: persistedPhase,
      teamName,
      ambassadorCode,
      transactionId,
      members,
      result,
      accountId: account.id,
      touched,
    });
  }, [
    account,
    ambassadorCode,
    eventTitle,
    members,
    passTitle,
    persistedPhase,
    result,
    shouldPersist,
    teamName,
    touched,
    transactionId,
  ]);

  const handleClose = useCallback(() => {
    if (draft && !shouldPersist) clearRegistrationDraft();
    onClose();
  }, [draft, onClose, shouldPersist]);

  useEffect(() => {
    if (!account) {
      appliedAccountId.current = null;
      return;
    }
    if (appliedAccountId.current === account.id) return;

    appliedAccountId.current = account.id;
    setMembers((current) => [
      memberFromAccount(account),
      ...current.slice(1),
    ]);
  }, [account]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!authOpen) closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (authOpen) return;

      if (event.key === "Escape") {
        handleClose();
        return;
      }

      if (event.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), select, a[href]",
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
  }, [authOpen, handleClose]);

  function updateMember(index: number, field: MemberField, value: string) {
    setTouched(true);
    setMembers((current) =>
      current.map((member, memberIndex) =>
        memberIndex === index ? { ...member, [field]: value } : member,
      ),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (fieldsDisabled) return;

    setError("");

    if (!hasMembershipId) {
      setError(`At least one team member must provide a ${membershipLabel}.`);
      return;
    }

    const normalizedAmbassadorCode = normalizeAmbassadorCode(ambassadorCode);
    if (normalizedAmbassadorCode && normalizedAmbassadorCode.length !== 8) {
      setError("Ambassador code must be exactly 8 characters.");
      return;
    }

    const payload = {
      teamName: teamName.trim(),
      members: members.map((member) => ({
        name: member.name.trim(),
        mobileNumber: member.mobileNumber.trim(),
        mail: member.mail.trim(),
        department: member.department.trim(),
        college: member.college.trim(),
        yearOfStudy: member.yearOfStudy,
        rasId: member.rasId.trim(),
        ieeeId: member.ieeeId.trim(),
        foodPreference: member.foodPreference,
        fasting: member.fasting,
      })),
      ambassadorCode: normalizedAmbassadorCode,
      eventTitle,
      passTitle,
    };

    setPhase("submitting");

    try {
      const response = await fetch(apiUrl("/api/register"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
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
            : "Registration failed. Please try again.",
        );
      }

      const next = body as RegistrationResponse;
      setResult(next);
      setTouched(true);
      setPhase("qr");
    } catch (caught) {
      setPhase("form");
      setError(
        caught instanceof Error
          ? caught.message
          : "Registration failed. Please try again.",
      );
    }
  }

  async function handleTransactionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!result || isSaving) return;

    setError("");
    const value = transactionId.trim();

    if (!TRANSACTION_ID_RE.test(value)) {
      setError(
        "Enter a valid transaction ID (4–100 letters, numbers, or . _ / -).",
      );
      return;
    }

    setPhase("saving");

    try {
      const response = await fetch(
        apiUrl(`/api/registrations/${result.id}/transaction`),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transactionId: value }),
        },
      );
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
            : "Could not submit your transaction ID. Please try again.",
        );
      }

      setTransactionId(value);
      setResult((current) =>
        current
          ? {
              ...current,
              paymentStatus:
                typeof body?.paymentStatus === "string"
                  ? body.paymentStatus
                  : "PENDING",
              whatsappGroupUrl:
                typeof body?.whatsappGroupUrl === "string" &&
                body.whatsappGroupUrl
                  ? body.whatsappGroupUrl
                  : current.whatsappGroupUrl,
            }
          : current,
      );
      setTouched(true);
      setPhase("success");
    } catch (caught) {
      setPhase("transaction");
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not submit your transaction ID. Please try again.",
      );
    }
  }

  const headline =
    phase === "success"
      ? "You're in."
      : phase === "qr"
        ? "Scan & pay."
        : phase === "transaction" || phase === "saving"
          ? "Confirm your payment."
          : "Secure your pass.";

  return (
    <div
      className="registration-modal"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div
        className={`registration-modal__window${isLocked ? " is-locked" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="registration-modal-title"
        ref={dialogRef}
      >
        <button
          className="registration-modal__close"
          type="button"
          onClick={handleClose}
          ref={closeRef}
          aria-label="Close registration form"
        >
          ×
        </button>

        {isLocked && (
          <div className="registration-modal__lock">
            <div className="registration-modal__lock-card">
              <p className="eyebrow">ACCOUNT REQUIRED</p>
              <h3>Sign in to register</h3>
              <p>
                Sign in to your Omega account or create one to continue
                registering your team.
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
          className={`registration-modal__content${
            result ? " has-payment" : ""
          }`}
          inert={isLocked}
        >
          <div className="registration-modal__intro">
            <p className="eyebrow">
              REGISTRATION / {eventTitle} / {passTitle}
            </p>
            <h2 id="registration-modal-title">{headline}</h2>
            {phase === "form" && (
              <p>
                Enter your team name and member details below. Each team can
                consist of 1 to 3 members. Member 1 must be the Team Leader,
                while Members 2 and 3 are optional. Your leader details are
                filled in from your profile. Please ensure all required fields
                are completed before proceeding.
              </p>
            )}
            {phase === "qr" && (
              <p>
                Open the payment link to complete your payment. Keep the
                transaction ID or reference number from your payment receipt
                handy, then click next.
              </p>
            )}
            {(phase === "transaction" || phase === "saving") && (
              <p>
                Enter the transaction ID from your payment receipt. Our team
                will verify it before issuing your ticket.
              </p>
            )}
            {phase === "success" && (
              <p>
                Your transaction ID has been received. Join the WhatsApp group
                for event updates — your ticket QR will be emailed once the
                organizers confirm your payment.
              </p>
            )}
          </div>

          {result && phase !== "form" && phase !== "submitting" && (
            <p className="registration-modal__ref">
              TEAM: {result.registration.teamName} · ID: {result.id} · STATUS:{" "}
              {result.paymentStatus}
            </p>
          )}

          {result && phase === "qr" && (
            <div className="registration-modal__payment">
              <div className="registration-modal__payment-details">
                <p className="eyebrow">
                  PAYMENT / {result.registration.eventTitle} /{" "}
                  {result.registration.passTitle}
                </p>
                <p>
                  Open the payment link and pay the pass amount. After paying,
                  tap next and submit the transaction ID shown in your receipt.
                </p>
                <p>
                  Your pass will be confirmed after the organizers verify your
                  payment. The ticket QR will be emailed to you and available on
                  the ticket page.
                </p>
              </div>
              <div className="registration-modal__form-link">
                <a href={result.googleFormUrl} target="_blank" rel="noreferrer">
                  Open payment link ↗
                </a>
              </div>
              <div className="registration-modal__actions">
                <button
                  className="registration-form__submit"
                  type="button"
                  onClick={() => {
                    setError("");
                    setTouched(true);
                    setPhase("transaction");
                  }}
                >
                  Next: enter transaction ID ↗
                </button>
              </div>
            </div>
          )}

          {result && (phase === "transaction" || phase === "saving") && (
            <form
              className="registration-form registration-form--transaction"
              onSubmit={handleTransactionSubmit}
            >
              <label className="registration-form__team-name">
                Transaction ID
                <input
                  type="text"
                  value={transactionId}
                  onChange={(event) => {
                    setTransactionId(event.target.value);
                    setTouched(true);
                  }}
                  minLength={4}
                  maxLength={100}
                  pattern="[A-Za-z0-9._/-]{4,100}"
                  title="Enter the transaction ID from your payment receipt"
                  placeholder="e.g. 123456789012"
                  required
                  autoComplete="off"
                  disabled={isSaving}
                  autoFocus
                />
              </label>

              {error && (
                <p className="registration-form__error" role="alert">
                  {error}
                </p>
              )}

              <button
                className="registration-form__submit"
                type="submit"
                disabled={isSaving}
              >
                {isSaving ? "Submitting…" : "Submit transaction ID ↗"}
              </button>
            </form>
          )}

          {result && phase === "success" && (
            <div className="registration-modal__payment">
              <div className="registration-modal__payment-details">
                <p className="eyebrow">
                  PAYMENT SUBMITTED / {result.registration.eventTitle} /{" "}
                  {result.registration.passTitle}
                </p>
                <p>
                  We have received your transaction ID. Keep your registration
                  ID safe — you will need it for verification.
                </p>
                <p className="registration-modal__ref">
                  TRANSACTION ID: {transactionId}
                </p>
              </div>
              <div className="registration-modal__form-link">
                <a
                  href={result.whatsappGroupUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Join WhatsApp group ↗
                </a>
              </div>
            </div>
          )}

          {!result && (
            <>
              <form className="registration-form" onSubmit={handleSubmit}>
                <label className="registration-form__team-name">
                  Team name
                  <input
                    type="text"
                    value={teamName}
                    onChange={(event) => {
                      setTeamName(event.target.value);
                      setTouched(true);
                    }}
                    maxLength={255}
                    required
                    autoComplete="organization"
                    placeholder="Your team name"
                    disabled={fieldsDisabled}
                  />
                </label>

                {membershipLabel && (
                  <p className="registration-form__hint">
                    At least one team member must provide a {membershipLabel}.
                    Leave it blank for everyone else.
                  </p>
                )}

                {account && (
                  <p className="registration-form__hint">
                    Team leader details are taken from your profile.
                  </p>
                )}

                {members.map((member, index) => {
                  const isLeader = index === 0;
                  const isRequired = isLeader || memberHasContent(member);
                  const profileLocked = isLeader && Boolean(account);

                  return (
                    <fieldset
                      className={`registration-team-member${
                        isLeader ? " registration-team-member--leader" : ""
                      }`}
                      key={index}
                    >
                      <legend>
                        {isLeader
                          ? "Team leader / Member 1"
                          : `Team member ${index + 1}`}
                        <span>{isLeader ? "required" : "optional"}</span>
                      </legend>
                      <div className="registration-team-member__fields">
                        <label className="registration-team-member__field--third">
                          Name
                          <input
                            type="text"
                            value={member.name}
                            onChange={(event) =>
                              updateMember(index, "name", event.target.value)
                            }
                            maxLength={255}
                            required={isRequired}
                            autoComplete={isLeader ? "name" : "off"}
                            disabled={fieldsDisabled || profileLocked}
                          />
                        </label>
                        <label className="registration-team-member__field--third">
                          Mobile number
                          <input
                            type="tel"
                            inputMode="numeric"
                            pattern="[0-9]{10}"
                            maxLength={10}
                            value={member.mobileNumber}
                            onChange={(event) =>
                              updateMember(
                                index,
                                "mobileNumber",
                                event.target.value,
                              )
                            }
                            required={isRequired}
                            title="Enter a 10 digit mobile number"
                            autoComplete={isLeader ? "tel" : "off"}
                            disabled={fieldsDisabled || profileLocked}
                          />
                        </label>
                        <label className="registration-team-member__field--third">
                          Mail
                          <input
                            type="email"
                            maxLength={255}
                            value={member.mail}
                            onChange={(event) =>
                              updateMember(index, "mail", event.target.value)
                            }
                            required={isRequired}
                            autoComplete={isLeader ? "email" : "off"}
                            disabled={fieldsDisabled || profileLocked}
                          />
                        </label>
                        <label className="registration-team-member__field--half">
                          Department
                          <input
                            type="text"
                            value={member.department}
                            onChange={(event) =>
                              updateMember(
                                index,
                                "department",
                                event.target.value,
                              )
                            }
                            maxLength={255}
                            required={isRequired}
                            autoComplete="off"
                            disabled={fieldsDisabled || profileLocked}
                          />
                        </label>
                        <label className="registration-team-member__field--half">
                          College
                          <input
                            type="text"
                            value={member.college}
                            onChange={(event) =>
                              updateMember(index, "college", event.target.value)
                            }
                            maxLength={255}
                            required={isRequired}
                            autoComplete={isLeader ? "organization" : "off"}
                            disabled={fieldsDisabled || profileLocked}
                          />
                        </label>
                        <label className="registration-team-member__field--half">
                          Year of study
                          <select
                            value={member.yearOfStudy}
                            onChange={(event) =>
                              updateMember(
                                index,
                                "yearOfStudy",
                                event.target.value,
                              )
                            }
                            required={isRequired}
                            disabled={fieldsDisabled || profileLocked}
                          >
                            <option value="">Select year</option>
                            <option value="first">First</option>
                            <option value="second">Second</option>
                            <option value="third">Third</option>
                            <option value="fourth">Fourth</option>
                            <option value="others">Others</option>
                          </select>
                        </label>
                        <div className="registration-team-member__dietary-fields">
                          <label>
                            Food preference
                            <select
                              value={member.foodPreference}
                              onChange={(event) =>
                                updateMember(
                                  index,
                                  "foodPreference",
                                  event.target.value,
                                )
                              }
                              required={isRequired}
                              disabled={fieldsDisabled}
                            >
                              <option value="">Select food preference</option>
                              <option value="veg">Vegetarian</option>
                              <option value="non-veg">Non-vegetarian</option>
                            </select>
                          </label>
                          <label>
                            Are you fasting?
                            <select
                              value={member.fasting}
                              onChange={(event) =>
                                updateMember(
                                  index,
                                  "fasting",
                                  event.target.value,
                                )
                              }
                              required={isRequired}
                              disabled={fieldsDisabled}
                            >
                              <option value="">Select an option</option>
                              <option value="yes">Yes</option>
                              <option value="no">No</option>
                            </select>
                          </label>
                        </div>
                        {membershipField && membershipLabel && (
                          <label className="registration-team-member__field--full">
                            {membershipLabel}
                            <input
                              type="text"
                              value={member[membershipField]}
                              onChange={(event) =>
                                updateMember(
                                  index,
                                  membershipField,
                                  event.target.value,
                                )
                              }
                              maxLength={100}
                              placeholder={membershipLabel}
                              autoComplete="off"
                              disabled={fieldsDisabled}
                            />
                          </label>
                        )}
                      </div>
                    </fieldset>
                  );
                })}

                <label>
                  Ambassador code <span>(optional)</span>
                  <input
                    name="ambassadorCode"
                    type="text"
                    value={ambassadorCode}
                    onChange={(event) => {
                      setAmbassadorCode(
                        normalizeAmbassadorCode(event.target.value),
                      );
                      setTouched(true);
                    }}
                    pattern="[A-Z0-9]{8}"
                    maxLength={8}
                    placeholder="e.g. AKAC7K2Q"
                    title="Enter an 8 character ambassador code"
                    autoComplete="off"
                    disabled={fieldsDisabled}
                  />
                </label>

                {error && (
                  <p className="registration-form__error" role="alert">
                    {error}
                  </p>
                )}

                <button
                  className="registration-form__submit"
                  type="submit"
                  disabled={fieldsDisabled}
                >
                  {phase === "submitting"
                    ? "Saving details…"
                    : "Continue to payment ↗"}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default RegistrationModal;
