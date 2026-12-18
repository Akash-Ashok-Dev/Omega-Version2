import { createHash } from "node:crypto";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const NAME_LETTERS = 3;
const DEPARTMENT_LETTERS = 2;
const SUFFIX_LENGTH = 3;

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
