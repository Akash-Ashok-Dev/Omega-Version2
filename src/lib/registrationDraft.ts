export const REGISTRATION_DRAFT_KEY = "omega-registration-draft";

const DRAFT_VERSION = 1;

export type DraftPhase = "form" | "qr" | "transaction" | "success";

export type DraftMember = {
  name: string;
  mobileNumber: string;
  mail: string;
  department: string;
  college: string;
  yearOfStudy: string;
  rasId: string;
  ieeeId: string;
  foodPreference: string;
  fasting: string;
};

export type DraftRegistrationResult = {
  id: string;
  paymentStatus: string;
  googleFormUrl: string;
  paymentQrValue: string;
  whatsappGroupUrl: string;
  registration: {
    teamName: string;
    name: string;
    mail: string;
    eventTitle: string;
    passTitle: string;
    memberCount: number;
  };
};

export type RegistrationDraft = {
  version: number;
  eventTitle: string;
  passTitle: string;
  phase: DraftPhase;
  teamName: string;
  ambassadorCode: string;
  transactionId: string;
  members: DraftMember[];
  result: DraftRegistrationResult | null;
  accountId: string | null;
  touched: boolean;
  updatedAt: number;
};

export type RegistrationDraftInput = Omit<
  RegistrationDraft,
  "version" | "updatedAt"
>;

const PHASES: DraftPhase[] = ["form", "qr", "transaction", "success"];

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function asMember(value: unknown): DraftMember {
  const raw = asRecord(value);
  return {
    name: asString(raw.name),
    mobileNumber: asString(raw.mobileNumber),
    mail: asString(raw.mail),
    department: asString(raw.department),
    college: asString(raw.college),
    yearOfStudy: asString(raw.yearOfStudy),
    rasId: asString(raw.rasId),
    ieeeId: asString(raw.ieeeId),
    foodPreference: asString(raw.foodPreference),
    fasting: asString(raw.fasting),
  };
}

function asResult(value: unknown): DraftRegistrationResult | null {
  if (!value || typeof value !== "object") return null;
  const raw = asRecord(value);
  if (!asString(raw.id)) return null;
  const registration = asRecord(raw.registration);
  return {
    id: asString(raw.id),
    paymentStatus: asString(raw.paymentStatus),
    googleFormUrl: asString(raw.googleFormUrl),
    paymentQrValue: asString(raw.paymentQrValue),
    whatsappGroupUrl: asString(raw.whatsappGroupUrl),
    registration: {
      teamName: asString(registration.teamName),
      name: asString(registration.name),
      mail: asString(registration.mail),
      eventTitle: asString(registration.eventTitle),
      passTitle: asString(registration.passTitle),
      memberCount: Number(registration.memberCount) || 0,
    },
  };
}

export function readRegistrationDraft(): RegistrationDraft | null {
  try {
    const raw = localStorage.getItem(REGISTRATION_DRAFT_KEY);
    if (!raw) return null;

    const parsed = asRecord(JSON.parse(raw) as unknown);
    if (parsed.version !== DRAFT_VERSION) return null;
    if (!PHASES.includes(parsed.phase as DraftPhase)) return null;

    return {
      version: DRAFT_VERSION,
      eventTitle: asString(parsed.eventTitle),
      passTitle: asString(parsed.passTitle),
      phase: parsed.phase as DraftPhase,
      teamName: asString(parsed.teamName),
      ambassadorCode: asString(parsed.ambassadorCode),
      transactionId: asString(parsed.transactionId),
      members: Array.isArray(parsed.members)
        ? parsed.members.map(asMember)
        : [],
      result: asResult(parsed.result),
      accountId: typeof parsed.accountId === "string" ? parsed.accountId : null,
      touched: parsed.touched === true,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
    };
  } catch {
    return null;
  }
}

export function writeRegistrationDraft(draft: RegistrationDraftInput): void {
  try {
    const payload: RegistrationDraft = {
      ...draft,
      version: DRAFT_VERSION,
      updatedAt: Date.now(),
    };
    localStorage.setItem(REGISTRATION_DRAFT_KEY, JSON.stringify(payload));
  } catch {
    return;
  }
}

export function clearRegistrationDraft(): void {
  try {
    localStorage.removeItem(REGISTRATION_DRAFT_KEY);
  } catch {
    return;
  }
}

export function registrationDraftHasProgress(draft: RegistrationDraft): boolean {
  return (
    draft.touched ||
    draft.phase !== "form" ||
    Boolean(draft.result) ||
    Boolean(draft.transactionId.trim())
  );
}
