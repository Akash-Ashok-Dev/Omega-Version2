import { createHash } from "node:crypto";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const NAME_LETTERS = 3;
const DEPARTMENT_LETTERS = 2;
const SUFFIX_LENGTH = 3;
export const AMBASSADOR_MIN_TEAMS = 5;

const MEC_COLLEGE_ALIASES = new Set([
  "mec",
  "modelengineeringcollege",
  "modelengineeringcollegethrikkakara",
  "govtmodelengineeringcollege",
  "governmentmodelengineeringcollege",
  "govtmodelengineeringcollegethrikkakara",
  "governmentmodelengineeringcollegethrikkakara",
]);

export function normalizeCollegeName(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function isMecCollege(value) {
  const normalized = normalizeCollegeName(value);
  if (!normalized) return false;
  if (MEC_COLLEGE_ALIASES.has(normalized)) return true;
  return (
    normalized.includes("modelengineeringcollege") ||
    normalized === "mec"
  );
}

export function countsTowardAmbassador(teamCollege) {
  return !isMecCollege(teamCollege);
}

export const AMBASSADOR_PRIZE_POOL = "₹6,000";

export const AMBASSADOR_RULES = [
  "Open to college and university students across India.",
  "Campus ambassador registration is free.",
  "Promote Omega in your college and campus community.",
  "Share updates and encourage registrations and participation.",
  "Represent Omega and connect the festival with your campus.",
  "Your leaderboard ranking reflects the counted teams registered with your ambassador code.",
  `A prize pool of ${AMBASSADOR_PRIZE_POOL} is available for campus ambassadors.`,
  "Bring at least 5 counted teams to qualify for ambassador rewards and recognition.",
  "For ambassadors from MEC (Model Engineering College), only teams from outside MEC count toward eligibility.",
];

function lettersOnly(value) {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
}

function prefixFor(value, fallback, length) {
  return `${lettersOnly(value)}${lettersOnly(fallback)}`
    .slice(0, length)
    .padEnd(length, "X");
}

function suffixFor(fields, attempt) {
  const input = [
    fields.mail.trim().toLowerCase(),
    fields.mobileNumber.trim(),
    fields.college.trim().toLowerCase(),
    String(attempt),
  ].join("|");
  const digest = createHash("sha256").update(input).digest();

  let suffix = "";
  for (let index = 0; suffix.length < SUFFIX_LENGTH; index += 1) {
    suffix += CODE_ALPHABET[digest[index] % CODE_ALPHABET.length];
  }
  return suffix;
}

export function generateAmbassadorCode(fields, codeExists) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const code = [
      prefixFor(fields.name, fields.department, NAME_LETTERS),
      prefixFor(fields.department, fields.college, DEPARTMENT_LETTERS),
      suffixFor(fields, attempt),
    ].join("");
    if (!codeExists(code)) return code;
  }
  throw new Error("Could not generate a unique ambassador code.");
}
