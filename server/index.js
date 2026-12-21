import {
  randomBytes,
  randomInt,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import cors from "cors";
import express from "express";

import {
  AMBASSADOR_MIN_TEAMS,
  AMBASSADOR_RULES,
  countsTowardAmbassador,
  generateAmbassadorCode,
  isMecCollege,
} from "./ambassadors.js";
import { db } from "./db.js";
import { sendPasswordResetEmail, sendTicketEmail } from "./mailer.js";
import { PASSWORD_RESET_OTPS } from "./password-reset.js";
import {
  extractTicketToken,
  eventIdForTitle,
  normalizeScannedAt,
  randomShortCode,
  ticketUrlFor,
} from "./tickets.js";

const PORT = Number(process.env.PORT ?? 3001);
const GOOGLE_FORM_URL = process.env.GOOGLE_FORM_URL ?? "https://forms.google.com/";
const GOOGLE_FORM_URLS = {
  RAS: process.env.GOOGLE_FORM_URL_RAS?.trim() || GOOGLE_FORM_URL,
  IEEE: process.env.GOOGLE_FORM_URL_IEEE?.trim() || GOOGLE_FORM_URL,
  "Non-IEEE": process.env.GOOGLE_FORM_URL_NON_IEEE?.trim() || GOOGLE_FORM_URL,
};
const GOOGLE_FORM_URL_BY_COMBO = {
  "Line Follower|RAS": process.env.GOOGLE_FORM_URL_LINE_FOLLOWER_RAS?.trim(),
  "Line Follower|IEEE": process.env.GOOGLE_FORM_URL_LINE_FOLLOWER_IEEE?.trim(),
  "Line Follower|Non-IEEE":
    process.env.GOOGLE_FORM_URL_LINE_FOLLOWER_NON_IEEE?.trim(),
  "Maze Solver|RAS": process.env.GOOGLE_FORM_URL_MAZE_SOLVER_RAS?.trim(),
  "Maze Solver|IEEE": process.env.GOOGLE_FORM_URL_MAZE_SOLVER_IEEE?.trim(),
  "Maze Solver|Non-IEEE":
    process.env.GOOGLE_FORM_URL_MAZE_SOLVER_NON_IEEE?.trim(),
};
const PAYMENT_QR_VALUE = process.env.PAYMENT_QR_VALUE?.trim() || "";
const PAYMENT_QR_VALUES = {
  RAS: process.env.PAYMENT_QR_VALUE_RAS?.trim() || "",
  IEEE: process.env.PAYMENT_QR_VALUE_IEEE?.trim() || "",
  "Non-IEEE": process.env.PAYMENT_QR_VALUE_NON_IEEE?.trim() || "",
};
const PAYMENT_QR_VALUE_BY_COMBO = {
  "Line Follower|RAS":
    process.env.PAYMENT_QR_VALUE_LINE_FOLLOWER_RAS?.trim(),
  "Line Follower|IEEE":
    process.env.PAYMENT_QR_VALUE_LINE_FOLLOWER_IEEE?.trim(),
  "Line Follower|Non-IEEE":
    process.env.PAYMENT_QR_VALUE_LINE_FOLLOWER_NON_IEEE?.trim(),
  "Maze Solver|RAS": process.env.PAYMENT_QR_VALUE_MAZE_SOLVER_RAS?.trim(),
  "Maze Solver|IEEE": process.env.PAYMENT_QR_VALUE_MAZE_SOLVER_IEEE?.trim(),
  "Maze Solver|Non-IEEE":
    process.env.PAYMENT_QR_VALUE_MAZE_SOLVER_NON_IEEE?.trim(),
};
const GOOGLE_FORM_URL_BACKUP = process.env.GOOGLE_FORM_URL_BACKUP?.trim() || "";
const GOOGLE_FORM_URL_BACKUP_BY_PASS = {
  RAS: process.env.GOOGLE_FORM_URL_BACKUP_RAS?.trim() || "",
  IEEE: process.env.GOOGLE_FORM_URL_BACKUP_IEEE?.trim() || "",
  "Non-IEEE": process.env.GOOGLE_FORM_URL_BACKUP_NON_IEEE?.trim() || "",
};
const GOOGLE_FORM_URL_BACKUP_BY_COMBO = {
  "Line Follower|RAS":
    process.env.GOOGLE_FORM_URL_BACKUP_LINE_FOLLOWER_RAS?.trim() || "",
  "Line Follower|IEEE":
    process.env.GOOGLE_FORM_URL_BACKUP_LINE_FOLLOWER_IEEE?.trim() || "",
  "Line Follower|Non-IEEE":
    process.env.GOOGLE_FORM_URL_BACKUP_LINE_FOLLOWER_NON_IEEE?.trim() || "",
  "Maze Solver|RAS":
    process.env.GOOGLE_FORM_URL_BACKUP_MAZE_SOLVER_RAS?.trim() || "",
  "Maze Solver|IEEE":
    process.env.GOOGLE_FORM_URL_BACKUP_MAZE_SOLVER_IEEE?.trim() || "",
  "Maze Solver|Non-IEEE":
    process.env.GOOGLE_FORM_URL_BACKUP_MAZE_SOLVER_NON_IEEE?.trim() || "",
};
const PAYMENT_QR_VALUE_BACKUP = process.env.PAYMENT_QR_VALUE_BACKUP?.trim() || "";
const PAYMENT_QR_VALUE_BACKUP_BY_PASS = {
  RAS: process.env.PAYMENT_QR_VALUE_BACKUP_RAS?.trim() || "",
  IEEE: process.env.PAYMENT_QR_VALUE_BACKUP_IEEE?.trim() || "",
  "Non-IEEE": process.env.PAYMENT_QR_VALUE_BACKUP_NON_IEEE?.trim() || "",
};
const PAYMENT_QR_VALUE_BACKUP_BY_COMBO = {
  "Line Follower|RAS":
    process.env.PAYMENT_QR_VALUE_BACKUP_LINE_FOLLOWER_RAS?.trim() || "",
  "Line Follower|IEEE":
    process.env.PAYMENT_QR_VALUE_BACKUP_LINE_FOLLOWER_IEEE?.trim() || "",
  "Line Follower|Non-IEEE":
    process.env.PAYMENT_QR_VALUE_BACKUP_LINE_FOLLOWER_NON_IEEE?.trim() || "",
  "Maze Solver|RAS":
    process.env.PAYMENT_QR_VALUE_BACKUP_MAZE_SOLVER_RAS?.trim() || "",
  "Maze Solver|IEEE":
    process.env.PAYMENT_QR_VALUE_BACKUP_MAZE_SOLVER_IEEE?.trim() || "",
  "Maze Solver|Non-IEEE":
    process.env.PAYMENT_QR_VALUE_BACKUP_MAZE_SOLVER_NON_IEEE?.trim() || "",
};
const REGISTRATION_DAILY_LIMIT = 15;
const WHATSAPP_GROUP_URL =
  process.env.WHATSAPP_GROUP_URL?.trim() ||
  "https://whatsapp.com/channel/0029Vb8ZohXISTkO9KGDvE3O";
const WHATSAPP_GROUP_URLS = {
  "line-follower": process.env.WHATSAPP_GROUP_URL_LINE_FOLLOWER?.trim() || "",
  "maze-solver": process.env.WHATSAPP_GROUP_URL_MAZE_SOLVER?.trim() || "",
};
const ADMIN_USERNAME = process.env.ADMIN_USERNAME ?? "kz";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "14032000";
const ADMIN_TOKEN = process.env.ADMIN_TOKEN?.trim() || randomUUID();

if (!process.env.ADMIN_TOKEN?.trim()) {
  console.warn(
    "ADMIN_TOKEN not set; using a temporary token for this server run.",
  );
}

const ALLOWED_EVENTS = new Set(["Line Follower", "Maze Solver"]);
const ALLOWED_EVENT_IDS = new Set(["line-follower", "maze-solver"]);
const ALLOWED_PASS_TYPES = new Set(["RAS", "IEEE", "Non-IEEE"]);
const PAYMENT_STATUSES = new Set([
  "INCOMPLETE",
  "PENDING",
  "SUCCESS",
  "FAILED",
]);
const MAX_TEAM_MEMBERS = 3;
const MAX_MEMBERSHIP_ID_LENGTH = 100;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 200;
const ACCOUNT_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const PASSWORD_RESET_OTP_SET = new Set(PASSWORD_RESET_OTPS);
const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;

const REGISTRATION_SELECT = `
  id, team_name, name, mobile_number, mail, department, college,
  ambassador_code, event_title, pass_title, payment_status, order_id,
  transaction_id, ticket_token, short_code, event_id, user_id, checked_in,
  checked_in_at, checked_in_by, created_at
`;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_RE = /^\d{10}$/;
const AMBASSADOR_RE = /^[A-Z0-9]{8}$/;
const TRANSACTION_ID_RE = /^[A-Za-z0-9._/-]{4,100}$/;
const FOOD_PREFERENCES = new Set(["veg", "non-veg"]);
const FASTING_OPTIONS = new Set(["yes", "no"]);
const YEARS_OF_STUDY = new Set(["first", "second", "third", "fourth", "others"]);

const insertRegistration = db.prepare(`
  INSERT INTO registrations (
    id, team_name, name, mobile_number, mail, department, college,
    ambassador_code, event_title, pass_title, payment_status,
    ticket_token, short_code, event_id, user_id
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'INCOMPLETE', ?, ?, ?, ?)
`);

const insertTeamMember = db.prepare(`
  INSERT INTO team_members (
    id, registration_id, position, name, mobile_number, mail, department,
    college, year_of_study, ras_id, ieee_id, food_preference, fasting
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const selectRegistration = db.prepare(`
  SELECT ${REGISTRATION_SELECT}
  FROM registrations
  WHERE id = ?
`);

const selectRegistrationByToken = db.prepare(`
  SELECT ${REGISTRATION_SELECT}
  FROM registrations
  WHERE ticket_token = ?
    AND payment_status = 'SUCCESS'
`);

const selectRegistrationByLookup = db.prepare(`
  SELECT ${REGISTRATION_SELECT}
  FROM registrations
  WHERE payment_status = 'SUCCESS'
    AND ticket_token IS NOT NULL
    AND (short_code = ? COLLATE NOCASE
      OR id = ?
      OR lower(mail) = lower(?)
      OR mobile_number = ?
      OR ticket_token = ?)
  ORDER BY created_at DESC
  LIMIT 1
`);

const ticketExists = db.prepare(`
  SELECT 1 FROM registrations
  WHERE ticket_token = ? OR short_code = ?
  LIMIT 1
`);

const selectTeamMembers = db.prepare(`
  SELECT id, registration_id, position, name, mobile_number, mail, department,
    college, year_of_study, ras_id, ieee_id, food_preference, fasting
  FROM team_members
  WHERE registration_id = ?
  ORDER BY position
`);

const updatePaymentStatus = db.prepare(`
  UPDATE registrations SET payment_status = ? WHERE id = ?
`);

const updateTransactionId = db.prepare(`
  UPDATE registrations
  SET transaction_id = ?,
      payment_status = CASE
        WHEN payment_status IN ('INCOMPLETE', 'PENDING') THEN 'PENDING'
        ELSE payment_status
      END
  WHERE id = ?
`);

const insertAccount = db.prepare(`
  INSERT INTO accounts (
    id, name, email, mobile_number, department, college, year_of_study,
    password_hash
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

const ACCOUNT_SELECT = `
  id, name, email, mobile_number, department, college, year_of_study,
  created_at
`;

const selectAccountByEmail = db.prepare(`
  SELECT ${ACCOUNT_SELECT}
  FROM accounts
  WHERE email = ?
`);

const selectAccountCredentials = db.prepare(`
  SELECT ${ACCOUNT_SELECT}, password_hash
  FROM accounts
  WHERE email = ?
`);

const selectAccounts = db.prepare(`
  SELECT ${ACCOUNT_SELECT}
  FROM accounts
  ORDER BY created_at DESC, id DESC
`);

const selectAccountById = db.prepare(`
  SELECT ${ACCOUNT_SELECT}
  FROM accounts
  WHERE id = ?
`);

const insertAmbassador = db.prepare(`
  INSERT INTO ambassadors (
    id, account_id, name, mobile_number, mail, department, college,
    year_of_study, code
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const AMBASSADOR_SELECT = `
  id, account_id, name, mobile_number, mail, department, college,
  year_of_study, code, created_at
`;

const selectAccountBySession = db.prepare(`
  SELECT a.id, a.name, a.email, a.mobile_number, a.department, a.college,
    a.year_of_study, a.created_at
  FROM account_sessions s
  JOIN accounts a ON a.id = s.account_id
  WHERE s.token = ? AND datetime(s.expires_at) > datetime('now')
  LIMIT 1
`);

const selectAmbassadorByAccount = db.prepare(`
  SELECT ${AMBASSADOR_SELECT} FROM ambassadors WHERE account_id = ?
`);

const selectAmbassadorByEmail = db.prepare(`
  SELECT ${AMBASSADOR_SELECT} FROM ambassadors
  WHERE mail = ? COLLATE NOCASE
`);

const selectAmbassadorByCode = db.prepare(`
  SELECT ${AMBASSADOR_SELECT} FROM ambassadors
  WHERE code = ? COLLATE NOCASE
`);

const selectAmbassadorReferrals = db.prepare(`
  SELECT id, team_name, name, college, event_title, pass_title, payment_status,
    created_at
  FROM registrations
  WHERE ambassador_code = ? COLLATE NOCASE
  ORDER BY created_at DESC, id DESC
  LIMIT 200
`);

const selectAmbassadorLeaderboardRows = db.prepare(`
  SELECT a.id, a.name, a.code, a.department, a.college, a.created_at,
    r.college AS team_college
  FROM ambassadors a
  LEFT JOIN registrations r
    ON UPPER(r.ambassador_code) = UPPER(a.code)
  ORDER BY a.created_at ASC, a.code ASC
`);

const selectAdminAmbassadors = db.prepare(`
  SELECT ${AMBASSADOR_SELECT} FROM ambassadors
  ORDER BY created_at DESC, id DESC
`);

const insertAccountSession = db.prepare(`
  INSERT INTO account_sessions (id, account_id, token, expires_at)
  VALUES (?, ?, ?, ?)
`);

const deleteAccountSession = db.prepare(`
  DELETE FROM account_sessions WHERE token = ?
`);

const deleteExpiredAccountSessions = db.prepare(`
  DELETE FROM account_sessions WHERE datetime(expires_at) <= datetime('now')
`);

const deleteAccountSessionsForAccount = db.prepare(`
  DELETE FROM account_sessions WHERE account_id = ?
`);

const updateAccountPassword = db.prepare(`
  UPDATE accounts SET password_hash = ? WHERE id = ?
`);

const upsertPasswordResetRequest = db.prepare(`
  INSERT INTO password_reset_requests (account_id, requested_at, expires_at)
  VALUES (?, datetime('now'), ?)
  ON CONFLICT(account_id) DO UPDATE SET
    requested_at = datetime('now'),
    expires_at = excluded.expires_at
`);

const selectActivePasswordReset = db.prepare(`
  SELECT account_id, expires_at
  FROM password_reset_requests
  WHERE account_id = ? AND datetime(expires_at) > datetime('now')
`);

const deletePasswordResetRequest = db.prepare(`
  DELETE FROM password_reset_requests WHERE account_id = ?
`);

const selectAccountRegistrations = db.prepare(`
  SELECT ${REGISTRATION_SELECT}
  FROM registrations
  WHERE (
    user_id = ?
    OR mail = ? COLLATE NOCASE
    OR EXISTS (
      SELECT 1 FROM team_members tm
      WHERE tm.registration_id = registrations.id
        AND tm.mail = ? COLLATE NOCASE
    )
  )
  AND transaction_id IS NOT NULL
  AND transaction_id <> ''
  ORDER BY created_at DESC, id DESC
`);

const issueTicket = db.prepare(`
  UPDATE registrations
  SET ticket_token = ?, short_code = ?
  WHERE id = ? AND ticket_token IS NULL
`);

const countByStatus = db.prepare(`
  SELECT payment_status AS status, COUNT(*) AS count
  FROM registrations
  GROUP BY payment_status
`);

const countDietarySummary = db.prepare(`
  SELECT
    COALESCE(SUM(CASE WHEN lower(food_preference) = 'veg' THEN 1 ELSE 0 END), 0) AS veg,
    COALESCE(SUM(CASE WHEN lower(food_preference) = 'non-veg' THEN 1 ELSE 0 END), 0) AS nonVeg,
    COALESCE(SUM(CASE WHEN lower(fasting) = 'yes' THEN 1 ELSE 0 END), 0) AS fasting
  FROM team_members
  INNER JOIN registrations ON registrations.id = team_members.registration_id
  WHERE registrations.payment_status = 'SUCCESS'
`);

const countRegistrationsToday = db.prepare(`
  SELECT COUNT(*) AS count
  FROM registrations
  WHERE date(created_at) = date('now')
`);

const countCheckInAll = db.prepare(`
  SELECT COUNT(*) AS total, COALESCE(SUM(checked_in), 0) AS checkedIn
  FROM registrations
  WHERE payment_status = 'SUCCESS' AND ticket_token IS NOT NULL
`);

const countCheckInByEvent = db.prepare(`
  SELECT COUNT(*) AS total, COALESCE(SUM(checked_in), 0) AS checkedIn
  FROM registrations
  WHERE payment_status = 'SUCCESS' AND ticket_token IS NOT NULL
    AND event_id = ?
`);

const markCheckedIn = db.prepare(`
  UPDATE registrations
  SET checked_in = 1, checked_in_at = ?, checked_in_by = ?
  WHERE id = ? AND checked_in = 0
`);

function asString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function createAccountSession(accountId) {
  deleteExpiredAccountSessions.run();
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + ACCOUNT_SESSION_MS).toISOString();
  insertAccountSession.run(randomUUID(), accountId, token, expiresAt);
  return token;
}

function accountFromRequest(req) {
  const authorization = req.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : asString(req.get("x-account-token"));
  if (!token) return null;
  return selectAccountBySession.get(token) ?? null;
}

function toPublicAccount(account) {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    mobileNumber: account.mobile_number ?? "",
    department: account.department ?? "",
    college: account.college ?? "",
    yearOfStudy: account.year_of_study ?? "",
    createdAt: account.created_at,
  };
}

function toPublicAmbassador(ambassador) {
  if (!ambassador) return null;
  return {
    id: ambassador.id,
    code: ambassador.code,
    name: ambassador.name,
    mobileNumber: ambassador.mobile_number ?? "",
    mail: ambassador.mail,
  department: ambassador.department ?? "",
  college: ambassador.college ?? "",
  yearOfStudy: ambassador.year_of_study ?? "",
    createdAt: ambassador.created_at,
  };
}

function ambassadorStatsForCode(code) {
  const rows = selectAmbassadorReferrals.all(code);
  const stats = {
    total: 0,
    success: 0,
    pending: 0,
    incomplete: 0,
    failed: 0,
    eligible: false,
  };
  const teams = [];

  for (const row of rows) {
    const counted = countsTowardAmbassador(row.college);
    if (counted) {
      stats.total += 1;
      if (row.payment_status === "SUCCESS") stats.success += 1;
      else if (row.payment_status === "PENDING") stats.pending += 1;
      else if (row.payment_status === "INCOMPLETE") stats.incomplete += 1;
      else if (row.payment_status === "FAILED") stats.failed += 1;
    }
    teams.push({
      id: row.id,
      teamName: row.team_name || row.name,
      name: row.name,
      college: row.college ?? "",
      eventTitle: row.event_title ?? "",
      passTitle: row.pass_title,
      paymentStatus: row.payment_status,
      createdAt: row.created_at,
      counted,
    });
  }

  stats.eligible = stats.total >= AMBASSADOR_MIN_TEAMS;
  return { stats, teams };
}

function ambassadorLeaderboardFor(ambassadorId) {
  const rows = selectAmbassadorLeaderboardRows.all();
  const byId = new Map();

  for (const row of rows) {
    let entry = byId.get(row.id);
    if (!entry) {
      entry = {
        id: row.id,
        name: row.name,
        department: row.department ?? "",
        college: row.college ?? "",
        code: row.code,
        createdAt: row.created_at,
        teamCount: 0,
      };
      byId.set(row.id, entry);
    }
    if (row.team_college != null && countsTowardAmbassador(row.team_college)) {
      entry.teamCount += 1;
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => {
      if (b.teamCount !== a.teamCount) return b.teamCount - a.teamCount;
      const at = String(a.createdAt ?? "");
      const bt = String(b.createdAt ?? "");
      if (at !== bt) return at.localeCompare(bt);
      return String(a.code ?? "").localeCompare(String(b.code ?? ""));
    })
    .slice(0, 50)
    .map((entry, index) => ({
      rank: index + 1,
      id: entry.id,
      name: entry.name,
      department: entry.department,
      college: entry.college,
      code: entry.code,
      teamCount: entry.teamCount,
      isYou: entry.id === ambassadorId,
    }));
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored).split(":");
  if (!salt || !hash) return false;
  try {
    const expected = Buffer.from(hash, "hex");
    const actual = scryptSync(password, salt, expected.length);
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  } catch {
    return false;
  }
}

function toPublicMember(member) {
  return {
    id: member.id,
    position: member.position,
    name: member.name,
    mobileNumber: member.mobile_number,
    mail: member.mail,
    department: member.department,
    college: member.college,
    yearOfStudy: member.year_of_study ?? "",
    rasId: member.ras_id ?? "",
    ieeeId: member.ieee_id ?? "",
    foodPreference: member.food_preference ?? "",
    fasting: member.fasting ?? "",
  };
}

function toPublicRegistration(row, members = []) {
  if (!row) return null;
  return {
    id: row.id,
    teamName: row.team_name ?? "",
    name: row.name,
    mobileNumber: row.mobile_number,
    mail: row.mail,
    department: row.department,
    college: row.college,
    ambassadorCode: row.ambassador_code ?? "",
    eventTitle: row.event_title ?? "",
    passTitle: row.pass_title,
    paymentStatus: row.payment_status,
    orderId: row.order_id ?? null,
    transactionId: row.transaction_id ?? "",
    ticketToken: row.ticket_token ?? "",
    shortCode: row.short_code ?? "",
    eventId: row.event_id ?? "",
    userId: row.user_id ?? null,
    checkedIn: Boolean(row.checked_in),
    checkedInAt: row.checked_in_at ?? null,
    checkedInBy: row.checked_in_by ?? null,
    createdAt: row.created_at,
    members: members.map(toPublicMember),
  };
}

function toPublicTicket(row, req) {
  if (!row) return null;
  return {
    token: row.ticket_token,
    shortCode: row.short_code,
    eventId: row.event_id,
    eventTitle: row.event_title,
    passTitle: row.pass_title,
    teamName: row.team_name || row.name,
    leaderName: row.name,
    checkedIn: Boolean(row.checked_in),
    checkedInAt: row.checked_in_at ?? null,
    checkedInBy: row.checked_in_by ?? null,
    ticketUrl: ticketUrlFor(req, row.ticket_token),
  };
}

function toPublicCheckInResult(row, req) {
  const ticket = toPublicTicket(row, req);
  if (!ticket) return null;
  return {
    ...ticket,
    leaderMobile: row.mobile_number,
    leaderMail: row.mail,
  };
}

function createUniqueTicket() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const token = randomUUID();
    const shortCode = randomShortCode();
    if (!ticketExists.get(token, shortCode)) {
      return { token, shortCode };
    }
  }
  throw new Error("Could not generate a unique ticket.");
}

function normalizeMember(value) {
  return {
    name: asString(value?.name),
    mobileNumber: asString(value?.mobileNumber ?? value?.mobile ?? value?.phone),
    mail: asString(value?.mail ?? value?.email).toLowerCase(),
    department: asString(value?.department),
    college: asString(value?.college),
    yearOfStudy: asString(value?.yearOfStudy).trim().toLowerCase(),
    rasId: asString(value?.rasId),
    ieeeId: asString(value?.ieeeId),
    foodPreference: asString(value?.foodPreference).toLowerCase(),
    fasting: asString(value?.fasting).toLowerCase(),
  };
}

function validateMember(member, index, errors) {
  const prefix = `members[${index}]`;

  if (!member.name || member.name.length > 255) {
    errors[`${prefix}.name`] =
      `Team member ${index + 1} name is required (max 255 characters).`;
  }
  if (!MOBILE_RE.test(member.mobileNumber)) {
    errors[`${prefix}.mobileNumber`] =
      `Team member ${index + 1} mobile number must be exactly 10 digits.`;
  }
  if (!EMAIL_RE.test(member.mail) || member.mail.length > 255) {
    errors[`${prefix}.mail`] =
      `Team member ${index + 1} needs a valid email address.`;
  }
  if (!member.department || member.department.length > 255) {
    errors[`${prefix}.department`] =
      `Team member ${index + 1} department is required (max 255 characters).`;
  }
  if (!member.college || member.college.length > 255) {
    errors[`${prefix}.college`] =
      `Team member ${index + 1} college is required (max 255 characters).`;
  }
  if (!YEARS_OF_STUDY.has(member.yearOfStudy)) {
    errors[`${prefix}.yearOfStudy`] =
      `Team member ${index + 1} must select a year of study.`;
  }
  if (!FOOD_PREFERENCES.has(member.foodPreference)) {
    errors[`${prefix}.foodPreference`] =
      `Team member ${index + 1} must select a food preference.`;
  }
  if (!FASTING_OPTIONS.has(member.fasting)) {
    errors[`${prefix}.fasting`] =
      `Team member ${index + 1} must indicate whether they are fasting.`;
  }
  if (member.rasId.length > MAX_MEMBERSHIP_ID_LENGTH) {
    errors[`${prefix}.rasId`] =
      `Team member ${index + 1} RAS membership ID must be at most ${MAX_MEMBERSHIP_ID_LENGTH} characters.`;
  }
  if (member.ieeeId.length > MAX_MEMBERSHIP_ID_LENGTH) {
    errors[`${prefix}.ieeeId`] =
      `Team member ${index + 1} IEEE membership ID must be at most ${MAX_MEMBERSHIP_ID_LENGTH} characters.`;
  }
}

function applyAccountProfile(values, account) {
  if (!account) return values;
  return {
    ...values,
    name: account.name || values.name,
    mobileNumber: account.mobile_number || values.mobileNumber,
    mail: account.email || values.mail,
    department: account.department || values.department,
    college: account.college || values.college,
    yearOfStudy: account.year_of_study || values.yearOfStudy,
  };
}

function validateAmbassadorDetails(body, account = null) {
  const submitted = {
    name: asString(body?.name),
    mail: asString(body?.mail ?? body?.email).toLowerCase(),
    mobileNumber: asString(body?.mobileNumber),
    department: asString(body?.department),
    college: asString(body?.college),
    yearOfStudy: asString(body?.yearOfStudy),
  };
  const { name, mail, mobileNumber, department, college, yearOfStudy } =
    applyAccountProfile(submitted, account);
  const errors = {};

  if (name.length < 2 || name.length > 120) {
    errors.name = "Name must be between 2 and 120 characters.";
  }
  if (!EMAIL_RE.test(mail) || mail.length > 255) {
    errors.mail = "Enter a valid email address.";
  }
  if (!MOBILE_RE.test(mobileNumber)) {
    errors.mobileNumber = "Mobile number must be exactly 10 digits.";
  }
  if (!department || department.length > 255) {
    errors.department = "Department is required (max 255 characters).";
  }
  if (!college || college.length > 255) {
    errors.college = "College is required (max 255 characters).";
  }
  if (!YEARS_OF_STUDY.has(yearOfStudy)) {
    errors.yearOfStudy = "Select a valid year of study.";
  }

  return {
    data: { name, mail, mobileNumber, department, college, yearOfStudy },
    errors,
  };
}

function normalizeSubmittedAmbassadorCode(value) {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function validateRegistration(body, account = null) {
  const teamName = asString(body?.teamName);
  const ambassadorCode = normalizeSubmittedAmbassadorCode(body?.ambassadorCode);
  const eventTitle = asString(body?.eventTitle);
  const passTitle = asString(body?.passTitle);
  const rawMembers = Array.isArray(body?.members) ? body.members : [];

  const errors = {};
  const members = [];

  if (!teamName || teamName.length > 255) {
    errors.teamName = "Team name is required (max 255 characters).";
  }
  if (ambassadorCode) {
    if (!AMBASSADOR_RE.test(ambassadorCode)) {
      errors.ambassadorCode =
        "Ambassador code must be exactly 8 letters or digits.";
    } else if (!selectAmbassadorByCode.get(ambassadorCode)) {
      errors.ambassadorCode = "Enter a valid ambassador code.";
    }
  }
  if (!ALLOWED_EVENTS.has(eventTitle)) {
    errors.eventTitle = "Select a valid event.";
  }
  if (!ALLOWED_PASS_TYPES.has(passTitle)) {
    errors.passTitle = "Select a valid pass type.";
  }

  if (rawMembers.length === 0) {
    errors.members = "Add at least the team leader (member 1).";
  } else if (rawMembers.length > MAX_TEAM_MEMBERS) {
    errors.members = `A team can have at most ${MAX_TEAM_MEMBERS} members.`;
  } else {
    rawMembers.forEach((rawMember, index) => {
      const member = normalizeMember(
        index === 0
          ? applyAccountProfile(rawMember, account)
          : rawMember,
      );
      const provided = Boolean(
        member.name ||
          member.mobileNumber ||
          member.mail ||
          member.department ||
          member.college ||
          member.yearOfStudy ||
          member.rasId ||
          member.ieeeId ||
          member.foodPreference ||
          member.fasting,
      );

      if (index === 0 && !provided) {
        errors["members[0].name"] = "Team member 1 (leader) is required.";
        return;
      }
      if (index > 0 && !provided) {
        return;
      }

      members.push({ ...member, position: index + 1 });
      validateMember(member, index, errors);
    });
  }

  if (
    (passTitle === "RAS" || passTitle === "IEEE") &&
    !members.some((member) => member.ieeeId)
  ) {
    errors.ieeeMembershipId =
      "At least one team member must provide an IEEE membership ID.";
  }

  const leader = members.find((member) => member.position === 1);
  const data = {
    teamName,
    members,
    name: leader?.name ?? "",
    mobileNumber: leader?.mobileNumber ?? "",
    mail: leader?.mail ?? "",
    department: leader?.department ?? "",
    college: leader?.college ?? "",
    ambassadorCode,
    eventTitle,
    passTitle,
  };

  return { data, errors };
}

function paymentLinksFor(eventTitle, passTitle, registrationsToday) {
  const comboKey = `${eventTitle}|${passTitle}`;
  const useBackup = registrationsToday > REGISTRATION_DAILY_LIMIT;
  const primaryFormUrl =
    GOOGLE_FORM_URL_BY_COMBO[comboKey] ||
    GOOGLE_FORM_URLS[passTitle] ||
    GOOGLE_FORM_URL;
  const primaryQrValue =
    PAYMENT_QR_VALUE_BY_COMBO[comboKey] ||
    PAYMENT_QR_VALUES[passTitle] ||
    PAYMENT_QR_VALUE ||
    primaryFormUrl;

  if (useBackup) {
    const backupFormUrl =
      GOOGLE_FORM_URL_BACKUP_BY_COMBO[comboKey] ||
      GOOGLE_FORM_URL_BACKUP_BY_PASS[passTitle] ||
      GOOGLE_FORM_URL_BACKUP;

    if (backupFormUrl) {
      const backupQrValue =
        PAYMENT_QR_VALUE_BACKUP_BY_COMBO[comboKey] ||
        PAYMENT_QR_VALUE_BACKUP_BY_PASS[passTitle] ||
        PAYMENT_QR_VALUE_BACKUP ||
        primaryQrValue;

      return {
        googleFormUrl: backupFormUrl,
        paymentQrValue: backupQrValue,
      };
    }
  }

  return {
    googleFormUrl: primaryFormUrl,
    paymentQrValue: primaryQrValue,
  };
}

function whatsappGroupUrlFor(eventTitle) {
  return WHATSAPP_GROUP_URLS[eventIdForTitle(eventTitle)] || WHATSAPP_GROUP_URL;
}

function createRateLimit(maxAttempts, windowMs, message) {
  const hits = new Map();

  return function rateLimiter(req, res, next) {
    const key = req.ip ?? "unknown";
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || now - entry.start > windowMs) {
      hits.set(key, { start: now, count: 1 });
      return next();
    }

    entry.count += 1;
    if (entry.count > maxAttempts) {
      return res.status(429).json({ error: message });
    }

    return next();
  };
}

const registerRateLimit = createRateLimit(
  10,
  10 * 60 * 1000,
  "Too many registration attempts. Please try again later.",
);

const loginRateLimit = createRateLimit(
  5,
  15 * 60 * 1000,
  "Too many login attempts. Please try again later.",
);

const accountLoginRateLimit = createRateLimit(
  10,
  15 * 60 * 1000,
  "Too many login attempts. Please try again later.",
);

const signupRateLimit = createRateLimit(
  10,
  60 * 60 * 1000,
  "Too many sign-up attempts. Please try again later.",
);

const forgotPasswordRateLimit = createRateLimit(
  5,
  15 * 60 * 1000,
  "Too many password reset requests. Please try again later.",
);

const resetPasswordRateLimit = createRateLimit(
  10,
  15 * 60 * 1000,
  "Too many password reset attempts. Please try again later.",
);

const ticketLookupRateLimit = createRateLimit(
  60,
  60 * 1000,
  "Too many ticket lookups. Please try again later.",
);

const ambassadorRateLimit = createRateLimit(
  10,
  60 * 60 * 1000,
  "Too many ambassador registration attempts. Please try again later.",
);

function safeEqual(value, expected) {
  const provided = Buffer.from(value);
  const target = Buffer.from(expected);
  return (
    provided.length === target.length && timingSafeEqual(provided, target)
  );
}

function hasValidAdminToken(req) {
  return safeEqual(req.get("x-admin-token") ?? "", ADMIN_TOKEN);
}

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "16kb" }));

app.use((req, res, next) => {
  if (/\.(db|sqlite|sqlite3)$/i.test(req.path)) {
    return res.status(404).end();
  }
  return next();
});

const allowedOrigins = (process.env.CORS_ORIGIN ?? "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "x-account-token",
      "x-admin-token",
    ],
  }),
);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/auth/signup", signupRateLimit, (req, res) => {
  const name = asString(req.body?.name);
  const email = asString(req.body?.email).toLowerCase();
  const mobileNumber = asString(req.body?.mobileNumber);
  const department = asString(req.body?.department);
  const college = asString(req.body?.college);
  const yearOfStudy = asString(req.body?.yearOfStudy);
  const password =
    typeof req.body?.password === "string" ? req.body.password : "";

  const errors = {};
  if (name.length < 2 || name.length > 120) {
    errors.name = "Name must be between 2 and 120 characters.";
  }
  if (!EMAIL_RE.test(email) || email.length > 255) {
    errors.email = "Enter a valid email address.";
  }
  if (!MOBILE_RE.test(mobileNumber)) {
    errors.mobileNumber = "Mobile number must be exactly 10 digits.";
  }
  if (!department || department.length > 255) {
    errors.department = "Department is required (max 255 characters).";
  }
  if (!college || college.length > 255) {
    errors.college = "College is required (max 255 characters).";
  }
  if (!YEARS_OF_STUDY.has(yearOfStudy)) {
    errors.yearOfStudy = "Select a valid year of study.";
  }
  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    errors.password = `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`;
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      error: "Please fix the highlighted fields.",
      fields: errors,
    });
  }

  if (selectAccountByEmail.get(email)) {
    return res
      .status(409)
      .json({ error: "An account with this email already exists." });
  }

  const id = randomUUID();
  try {
    insertAccount.run(
      id,
      name,
      email,
      mobileNumber,
      department,
      college,
      yearOfStudy,
      hashPassword(password),
    );
  } catch (error) {
    if (String(error?.message ?? "").includes("UNIQUE")) {
      return res
        .status(409)
        .json({ error: "An account with this email already exists." });
    }
    console.error("Failed to create account:", error);
    return res.status(500).json({
      error: "Could not create your account. Please try again.",
    });
  }

  const account = selectAccountByEmail.get(email);
  return res.status(201).json({
    account: toPublicAccount(account),
    token: createAccountSession(account.id),
  });
});

app.post("/api/auth/login", accountLoginRateLimit, (req, res) => {
  const email = asString(req.body?.email).toLowerCase();
  const password =
    typeof req.body?.password === "string" ? req.body.password : "";

  if (!email || !password) {
    return res.status(400).json({
      error: "Enter your email and password.",
    });
  }

  const account = selectAccountCredentials.get(email);
  if (!account) {
    return res.status(404).json({ error: "Account does not exist." });
  }

  if (!verifyPassword(password, account.password_hash)) {
    return res.status(401).json({ error: "Wrong password." });
  }

  return res.json({
    account: toPublicAccount(account),
    token: createAccountSession(account.id),
  });
});

app.post(
  "/api/auth/forgot-password",
  forgotPasswordRateLimit,
  async (req, res) => {
    const email = asString(req.body?.email).toLowerCase();

    if (!EMAIL_RE.test(email) || email.length > 255) {
      return res.status(400).json({
        error: "Enter a valid email address.",
        fields: { email: "Enter a valid email address." },
      });
    }

    if (PASSWORD_RESET_OTPS.length === 0) {
      return res.status(503).json({
        error: "Password reset is not configured. Please contact the organizers.",
      });
    }

    const account = selectAccountCredentials.get(email);
    if (!account) {
      return res.status(404).json({ error: "Account does not exist." });
    }

    const otp = PASSWORD_RESET_OTPS[randomInt(PASSWORD_RESET_OTPS.length)];
    let emailSent = false;

    try {
      emailSent = await sendPasswordResetEmail({
        to: account.email,
        otp,
        expiresInMinutes: Math.round(PASSWORD_RESET_TTL_MS / 60_000),
      });
    } catch (error) {
      console.error("Password reset email failed:", error);
    }

    if (!emailSent) {
      return res.status(503).json({
        error:
          "Could not send the OTP email. Please contact the organizers at omegamec24@gmail.com.",
      });
    }

    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS).toISOString();
    upsertPasswordResetRequest.run(account.id, expiresAt);

    return res.json({
      message: `We sent a 6-digit OTP to ${account.email}.`,
      expiresInMinutes: Math.round(PASSWORD_RESET_TTL_MS / 60_000),
    });
  },
);

app.post("/api/auth/reset-password", resetPasswordRateLimit, (req, res) => {
  const email = asString(req.body?.email).toLowerCase();
  const otp = asString(req.body?.otp).replace(/\s+/g, "");
  const password =
    typeof req.body?.password === "string" ? req.body.password : "";
  const errors = {};

  if (!EMAIL_RE.test(email) || email.length > 255) {
    errors.email = "Enter a valid email address.";
  }
  if (!/^\d{6}$/.test(otp)) {
    errors.otp = "Enter the 6-digit OTP from your email.";
  }
  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    errors.password = `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`;
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      error: "Please fix the highlighted fields.",
      fields: errors,
    });
  }

  const account = selectAccountCredentials.get(email);
  if (!account) {
    return res.status(400).json({ error: "Invalid email or OTP." });
  }

  const request = selectActivePasswordReset.get(account.id);
  if (!request || !PASSWORD_RESET_OTP_SET.has(otp)) {
    return res.status(400).json({
      error: "Invalid or expired OTP. Request a new OTP and try again.",
    });
  }

  try {
    db.exec("BEGIN");
    updateAccountPassword.run(hashPassword(password), account.id);
    deleteAccountSessionsForAccount.run(account.id);
    deletePasswordResetRequest.run(account.id);
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch (rollbackError) {
      console.error("Failed to roll back password reset:", rollbackError);
    }
    console.error("Failed to reset password:", error);
    return res.status(500).json({
      error: "Could not reset your password. Please try again.",
    });
  }

  return res.json({ message: "Password updated. Please log in." });
});

app.post("/api/auth/logout", (req, res) => {
  const authorization = req.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : asString(req.get("x-account-token"));

  if (token) deleteAccountSession.run(token);
  return res.status(204).end();
});

app.post("/api/ambassador/register", ambassadorRateLimit, (req, res) => {
  const account = accountFromRequest(req);
  if (!account) {
    return res
      .status(401)
      .json({ error: "Your session has expired. Please log in again." });
  }

  const existing = selectAmbassadorByAccount.get(account.id);
  if (existing) {
    return res.json({ ambassador: toPublicAmbassador(existing) });
  }

  const { data, errors } = validateAmbassadorDetails(req.body, account);
  const rulesAccepted = req.body?.rulesAccepted === true;
  if (!rulesAccepted) {
    errors.rulesAccepted =
      "You must read and accept the ambassador rules before registering.";
  }
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      error: "Please fix the highlighted fields.",
      fields: errors,
    });
  }

  if (selectAmbassadorByEmail.get(data.mail)) {
    return res.status(409).json({
      error: "An ambassador account already exists with this email.",
    });
  }

  const code = generateAmbassadorCode(data, (candidate) =>
    Boolean(selectAmbassadorByCode.get(candidate)),
  );

  try {
    insertAmbassador.run(
      randomUUID(),
      account.id,
      data.name,
      data.mobileNumber,
      data.mail,
      data.department,
      data.college,
      data.yearOfStudy,
      code,
    );
  } catch (error) {
    if (String(error?.message ?? "").includes("UNIQUE")) {
      return res.json({
        ambassador: toPublicAmbassador(
          selectAmbassadorByAccount.get(account.id) ??
            selectAmbassadorByEmail.get(data.mail),
        ),
      });
    }
    console.error("Failed to register ambassador:", error);
    return res.status(500).json({
      error: "Could not register you as an ambassador. Please try again.",
    });
  }

  return res.status(201).json({
    ambassador: toPublicAmbassador(selectAmbassadorByAccount.get(account.id)),
  });
});

app.get("/api/ambassador/me", (req, res) => {
  const account = accountFromRequest(req);
  if (!account) {
    return res
      .status(401)
      .json({ error: "Your session has expired. Please log in again." });
  }

  return res.json({
    ambassador: toPublicAmbassador(selectAmbassadorByAccount.get(account.id)),
  });
});

app.get("/api/ambassador/dashboard", (req, res) => {
  const account = accountFromRequest(req);
  if (!account) {
    return res
      .status(401)
      .json({ error: "Your session has expired. Please log in again." });
  }

  const ambassador = selectAmbassadorByAccount.get(account.id);
  if (!ambassador) {
    return res.json({
      ambassador: null,
      rules: AMBASSADOR_RULES,
      minTeams: AMBASSADOR_MIN_TEAMS,
      stats: {
        total: 0,
        success: 0,
        pending: 0,
        incomplete: 0,
        failed: 0,
        eligible: false,
      },
      teams: [],
      leaderboard: [],
    });
  }

  const { stats, teams } = ambassadorStatsForCode(ambassador.code);
  const leaderboard = ambassadorLeaderboardFor(ambassador.id);

  return res.json({
    ambassador: toPublicAmbassador(ambassador),
    rules: AMBASSADOR_RULES,
    minTeams: AMBASSADOR_MIN_TEAMS,
    stats,
    teams,
    leaderboard,
  });
});

app.get("/api/account/dashboard", (req, res) => {
  const account = accountFromRequest(req);
  if (!account) {
    return res
      .status(401)
      .json({ error: "Your session has expired. Please log in again." });
  }

  const rows = selectAccountRegistrations.all(
    account.id,
    account.email,
    account.email,
  );

  return res.json({
    account: toPublicAccount(account),
    registrations: rows.map((row) => {
      const registration = toPublicRegistration(row);
      return {
        ...registration,
        ticketAvailable:
          row.payment_status === "SUCCESS" && Boolean(row.ticket_token),
        ticketUrl: row.ticket_token
          ? ticketUrlFor(req, row.ticket_token)
          : "",
      };
    }),
  });
});

app.get("/api/admin/accounts", (req, res) => {
  if (!hasValidAdminToken(req)) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  return res.json({
    accounts: selectAccounts.all().map(toPublicAccount),
  });
});

app.get("/api/admin/ambassadors", (req, res) => {
  if (!hasValidAdminToken(req)) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const ambassadors = selectAdminAmbassadors.all().map((ambassador) => {
    const { stats, teams } = ambassadorStatsForCode(ambassador.code);
    return {
      ...toPublicAmbassador(ambassador),
      stats,
      teams,
    };
  });

  return res.json({ ambassadors });
});

app.get("/api/admin/backup", (req, res) => {
  if (!hasValidAdminToken(req)) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  let tempDir;
  try {
    tempDir = mkdtempSync(join(tmpdir(), "omega-backup-"));
    const backupPath = join(tempDir, "omega.db");
    db.exec(`VACUUM INTO '${backupPath.replaceAll("'", "''")}'`);
    const stamp = new Date().toISOString().slice(0, 10);

    return res.download(backupPath, `omega-${stamp}.db`, (error) => {
      rmSync(tempDir, { recursive: true, force: true });
      if (error && !res.headersSent) {
        res.status(500).json({ error: "Could not export database." });
      }
    });
  } catch (error) {
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
    console.error("Database export failed:", error);
    return res.status(500).json({ error: "Could not export database." });
  }
});

app.post("/api/admin/login", loginRateLimit, (req, res) => {
  const username = asString(req.body?.username);
  const password = asString(req.body?.password);

  const usernameOk = safeEqual(username, ADMIN_USERNAME);
  const passwordOk = safeEqual(password, ADMIN_PASSWORD);

  if (!usernameOk || !passwordOk) {
    return res.status(401).json({ error: "Invalid username or password." });
  }

  return res.json({ token: ADMIN_TOKEN });
});

app.post("/api/register", registerRateLimit, (req, res) => {
  const account = accountFromRequest(req);
  const { data, errors } = validateRegistration(req.body, account);

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      error: "Please fix the highlighted fields.",
      fields: errors,
    });
  }

  const id = randomUUID();
  const eventId = eventIdForTitle(data.eventTitle);
  const userId = account?.id ?? data.mail;

  try {
    db.exec("BEGIN");
    insertRegistration.run(
      id,
      data.teamName,
      data.name,
      data.mobileNumber,
      data.mail,
      data.department,
      data.college,
      data.ambassadorCode || null,
      data.eventTitle,
      data.passTitle,
      null,
      null,
      eventId,
      userId,
    );
    for (const member of data.members) {
      insertTeamMember.run(
        randomUUID(),
        id,
        member.position,
        member.name,
        member.mobileNumber,
        member.mail,
        member.department,
        member.college,
        member.yearOfStudy,
        member.rasId,
        member.ieeeId,
        member.foodPreference,
        member.fasting,
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch (rollbackError) {
      console.error("Failed to roll back registration:", rollbackError);
    }
    console.error("Failed to save registration:", error);
    return res.status(500).json({
      error: "Could not save your registration. Please try again.",
    });
  }

  const registrationsToday = Number(countRegistrationsToday.get()?.count ?? 0);
  const { googleFormUrl, paymentQrValue } = paymentLinksFor(
    data.eventTitle,
    data.passTitle,
    registrationsToday,
  );

  return res.status(201).json({
    id,
    paymentStatus: "INCOMPLETE",
    googleFormUrl,
    paymentQrValue,
    whatsappGroupUrl: whatsappGroupUrlFor(data.eventTitle),
    registration: {
      teamName: data.teamName,
      name: data.name,
      mail: data.mail,
      eventTitle: data.eventTitle,
      passTitle: data.passTitle,
      memberCount: data.members.length,
    },
  });
});

app.post(
  "/api/registrations/:id/transaction",
  registerRateLimit,
  (req, res) => {
    const registration = selectRegistration.get(req.params.id);
    if (!registration) {
      return res.status(404).json({ error: "Registration not found." });
    }

    const transactionId = asString(req.body?.transactionId);
    if (!TRANSACTION_ID_RE.test(transactionId)) {
      return res.status(400).json({
        error:
          "Enter a valid transaction ID (4–100 letters, numbers, or . _ / -).",
        fields: {
          transactionId:
            "Enter a valid transaction ID (4–100 letters, numbers, or . _ / -).",
        },
      });
    }

    updateTransactionId.run(transactionId, registration.id);
    const updated = selectRegistration.get(registration.id);

    return res.json({
      id: registration.id,
      transactionId,
      paymentStatus: updated?.payment_status ?? "PENDING",
      whatsappGroupUrl: whatsappGroupUrlFor(registration.event_title),
    });
  },
);

app.get("/api/ticket/lookup", ticketLookupRateLimit, (req, res) => {
  const query = asString(req.query.query).slice(0, 100);
  if (!query) {
    return res.status(400).json({
      error: "Enter a registration ID, short code, email, or mobile number.",
    });
  }

  const registration = selectRegistrationByLookup.get(
    query,
    query,
    query,
    query,
    extractTicketToken(query),
  );
  if (!registration) {
    return res
      .status(404)
      .json({ error: "Ticket not found or not confirmed yet." });
  }

  return res.json({ ticket: toPublicTicket(registration, req) });
});

app.get("/api/ticket/:token", ticketLookupRateLimit, (req, res) => {
  const token = extractTicketToken(req.params.token);
  if (!token) {
    return res.status(400).json({ error: "Ticket token is required." });
  }

  const registration = selectRegistrationByToken.get(token);
  if (!registration) {
    return res
      .status(404)
      .json({ error: "Ticket not found or not confirmed yet." });
  }

  return res.json({ ticket: toPublicTicket(registration, req) });
});

app.get("/api/admin/check-in/stats", (req, res) => {
  if (!hasValidAdminToken(req)) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const eventId = asString(req.query.eventId);
  if (eventId && !ALLOWED_EVENT_IDS.has(eventId)) {
    return res.status(400).json({ error: "Invalid event." });
  }

  const counts = eventId
    ? countCheckInByEvent.get(eventId)
    : countCheckInAll.get();

  return res.json({
    total: Number(counts?.total ?? 0),
    checkedIn: Number(counts?.checkedIn ?? 0),
  });
});

app.get("/api/admin/check-in/search", (req, res) => {
  if (!hasValidAdminToken(req)) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const query = asString(req.query.query).slice(0, 100);
  if (!query) {
    return res.json({ results: [] });
  }

  const eventId = asString(req.query.eventId);
  if (eventId && !ALLOWED_EVENT_IDS.has(eventId)) {
    return res.status(400).json({ error: "Invalid event." });
  }

  const like = `%${query}%`;
  const conditions = [
    "payment_status = 'SUCCESS'",
    "ticket_token IS NOT NULL",
    `(team_name LIKE ? OR name LIKE ? OR mobile_number LIKE ? OR mail LIKE ?
      OR short_code LIKE ? OR id = ?)`,
  ];
  const params = [like, like, like, like, like, query];

  if (eventId) {
    conditions.push("event_id = ?");
    params.push(eventId);
  }

  const rows = db
    .prepare(
      `SELECT ${REGISTRATION_SELECT}
       FROM registrations
       WHERE ${conditions.join(" AND ")}
       ORDER BY checked_in ASC, created_at DESC
       LIMIT 20`,
    )
    .all(...params);

  return res.json({
    results: rows.map((row) => toPublicCheckInResult(row, req)),
  });
});

app.post("/api/admin/check-in", (req, res) => {
  if (!hasValidAdminToken(req)) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const token = extractTicketToken(req.body?.token);
  if (!token) {
    return res.status(400).json({ error: "Ticket token is required." });
  }

  const eventId = asString(req.body?.eventId);
  if (!ALLOWED_EVENT_IDS.has(eventId)) {
    return res.status(400).json({ error: "Select a valid event." });
  }

  const scannedAt = normalizeScannedAt(req.body?.scannedAt);
  if (!scannedAt) {
    return res.status(400).json({ error: "Invalid scan time." });
  }

  const volunteerName =
    asString(req.body?.volunteerName).slice(0, 120) || ADMIN_USERNAME;

  const registration = selectRegistrationByToken.get(token);
  if (!registration) {
    return res.status(404).json({
      result: "invalid",
      error: "Ticket not found.",
    });
  }

  if (registration.event_id !== eventId) {
    return res.status(409).json({
      result: "wrong-event",
      error: `This ticket is for ${registration.event_title}, not the selected event.`,
      ticket: toPublicCheckInResult(registration, req),
    });
  }

  if (registration.checked_in) {
    return res.json({
      result: "duplicate",
      error: "Ticket already checked in.",
      ticket: toPublicCheckInResult(registration, req),
    });
  }

  const update = markCheckedIn.run(scannedAt, volunteerName, registration.id);
  if (update.changes === 0) {
    const current = selectRegistration.get(registration.id);
    return res.json({
      result: "duplicate",
      error: "Ticket already checked in.",
      ticket: toPublicCheckInResult(current, req),
    });
  }

  const updated = selectRegistration.get(registration.id);
  return res.json({
    result: "checked-in",
    ticket: toPublicCheckInResult(updated, req),
  });
});

app.get("/api/registrations", (req, res) => {
  if (!hasValidAdminToken(req)) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const status = asString(req.query.status).toUpperCase();
  if (status && !PAYMENT_STATUSES.has(status)) {
    return res.status(400).json({ error: "Invalid status filter." });
  }

  const search = asString(req.query.search).slice(0, 100);
  const requestedLimit = Number(req.query.limit ?? 200);
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 500)
    : 200;

  const conditions = [];
  const params = [];

  if (status) {
    conditions.push("payment_status = ?");
    params.push(status);
  }
  if (search) {
    conditions.push(
      `(team_name LIKE ? OR name LIKE ? OR mail LIKE ? OR mobile_number LIKE ?
        OR department LIKE ? OR college LIKE ? OR short_code LIKE ?
        OR ticket_token LIKE ? OR EXISTS (
          SELECT 1 FROM team_members tm
          WHERE tm.registration_id = registrations.id
             AND (tm.name LIKE ? OR tm.mail LIKE ? OR tm.mobile_number LIKE ?
                  OR tm.department LIKE ? OR tm.college LIKE ?
                  OR tm.ras_id LIKE ? OR tm.ieee_id LIKE ?)
         ))`,
    );
    const like = `%${search}%`;
    params.push(
      like,
      like,
      like,
      like,
      like,
      like,
      like,
      like,
      like,
      like,
      like,
      like,
      like,
      like,
      like,
    );
  }

  const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(
      `SELECT ${REGISTRATION_SELECT}
       FROM registrations${where}
       ORDER BY created_at DESC, id DESC
       LIMIT ?`,
    )
    .all(...params, limit);

  const memberRows = rows.length
    ? db
        .prepare(
          `SELECT id, registration_id, position, name, mobile_number, mail,
                 department, college, year_of_study, ras_id, ieee_id,
                 food_preference, fasting
           FROM team_members
           WHERE registration_id IN (${rows.map(() => "?").join(", ")})
           ORDER BY registration_id, position`,
        )
        .all(...rows.map((row) => row.id))
    : [];

  const membersByRegistration = new Map();
  for (const member of memberRows) {
    const list = membersByRegistration.get(member.registration_id) ?? [];
    list.push(member);
    membersByRegistration.set(member.registration_id, list);
  }

  const summary = { INCOMPLETE: 0, PENDING: 0, SUCCESS: 0, FAILED: 0 };
  for (const row of countByStatus.all()) {
    summary[row.status] = Number(row.count);
  }

  const checkInCounts = countCheckInAll.get();
  const dietaryCounts = countDietarySummary.get();

  return res.json({
    registrations: rows.map((row) =>
      toPublicRegistration(row, membersByRegistration.get(row.id) ?? []),
    ),
    count: rows.length,
    summary,
    checkIn: {
      total: Number(checkInCounts?.total ?? 0),
      checkedIn: Number(checkInCounts?.checkedIn ?? 0),
    },
    dietarySummary: {
      veg: Number(dietaryCounts?.veg ?? 0),
      nonVeg: Number(dietaryCounts?.nonVeg ?? 0),
      fasting: Number(dietaryCounts?.fasting ?? 0),
    },
    filters: { status: status || null, search: search || null, limit },
  });
});

app.get("/api/registrations/:id", (req, res) => {
  if (!hasValidAdminToken(req)) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const registration = selectRegistration.get(req.params.id);
  if (!registration) {
    return res.status(404).json({ error: "Registration not found." });
  }
  return res.json({
    registration: toPublicRegistration(
      registration,
      selectTeamMembers.all(registration.id),
    ),
  });
});

app.patch("/api/registrations/:id", async (req, res) => {
  if (!hasValidAdminToken(req)) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const paymentStatus = asString(req.body?.paymentStatus).toUpperCase();
  if (!PAYMENT_STATUSES.has(paymentStatus)) {
    return res.status(400).json({
      error: "paymentStatus must be INCOMPLETE, PENDING, SUCCESS, or FAILED.",
    });
  }

  const current = selectRegistration.get(req.params.id);
  if (!current) {
    return res.status(404).json({ error: "Registration not found." });
  }

  let ticket = null;
  try {
    db.exec("BEGIN");
    if (paymentStatus === "SUCCESS" && !current.ticket_token) {
      ticket = createUniqueTicket();
      const issued = issueTicket.run(
        ticket.token,
        ticket.shortCode,
        req.params.id,
      );
      if (issued.changes === 0) {
        throw new Error("Could not issue ticket for this registration.");
      }
    }
    updatePaymentStatus.run(paymentStatus, req.params.id);
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch (rollbackError) {
      console.error("Failed to roll back confirmation:", rollbackError);
    }
    console.error("Failed to confirm registration:", error);
    return res.status(500).json({
      error: "Could not confirm this registration. Please try again.",
    });
  }

  let emailSent = false;
  if (ticket) {
    const ticketUrl = ticketUrlFor(req, ticket.token);
    try {
      emailSent = await sendTicketEmail({
        to: current.mail,
        ticket: {
          token: ticket.token,
          shortCode: ticket.shortCode,
          url: ticketUrl,
        },
        registration: {
          registrationId: current.id,
          teamName: current.team_name,
          name: current.name,
          eventTitle: current.event_title,
          passTitle: current.pass_title,
        },
      });
    } catch (error) {
      console.error("Ticket email failed:", error);
    }
  }

  return res.json({
    registration: toPublicRegistration(
      selectRegistration.get(req.params.id),
      selectTeamMembers.all(req.params.id),
    ),
    ticketIssued: Boolean(ticket),
    emailSent,
  });
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found." });
});

const distDir = resolve(import.meta.dirname, "..", "dist");
if (existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api")) return next();
    return res.sendFile(resolve(distDir, "index.html"));
  });
}

app.use((error, _req, res, _next) => {
  console.error("Unexpected server error:", error);
  res.status(500).json({ error: "Unexpected server error." });
});

app.listen(PORT, () => {
  console.log(`OMEGA API listening on http://localhost:${PORT}`);
});
