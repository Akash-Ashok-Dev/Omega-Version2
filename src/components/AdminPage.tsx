import {
  Fragment,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import { EVENTS, PASSES_TYPE } from "@/data/site";
import { apiUrl } from "@/lib/api";
import { formatTicketDate } from "@/lib/tickets";

const CheckInScanner = lazy(() => import("@/components/CheckInScanner"));

type PaymentStatus = "INCOMPLETE" | "PENDING" | "SUCCESS" | "FAILED";

type TeamMember = {
  id: string;
  position: number;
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

type Registration = {
  id: string;
  teamName: string;
  name: string;
  mobileNumber: string;
  mail: string;
  department: string;
  college: string;
  ambassadorCode: string;
  eventTitle: string;
  passTitle: string;
  paymentStatus: PaymentStatus;
  orderId: string | null;
  transactionId: string;
  ticketToken: string;
  shortCode: string;
  eventId: string;
  userId: string | null;
  checkedIn: boolean;
  checkedInAt: string | null;
  checkedInBy: string | null;
  createdAt: string;
  members: TeamMember[];
};

type Summary = Record<PaymentStatus, number>;

type Account = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
};

type AccountsResponse = {
  accounts: Account[];
};

type AmbassadorTeam = {
  id: string;
  teamName: string;
  name: string;
  college: string;
  eventTitle: string;
  passTitle: string;
  paymentStatus: PaymentStatus;
  createdAt: string;
  counted: boolean;
};

type AmbassadorRecord = {
  id: string;
  code: string;
  name: string;
  mobileNumber: string;
  mail: string;
  department: string;
  college: string;
  createdAt: string;
  stats: {
    total: number;
    success: number;
    pending: number;
    incomplete: number;
    failed: number;
    eligible: boolean;
  };
  teams: AmbassadorTeam[];
};

type AmbassadorsResponse = {
  ambassadors: AmbassadorRecord[];
};

type CheckInSummary = {
  total: number;
  checkedIn: number;
};

type DietarySummary = {
  veg: number;
  nonVeg: number;
  fasting: number;
};

type ListResponse = {
  registrations: Registration[];
  count: number;
  summary: Summary;
  checkIn?: CheckInSummary;
  dietarySummary?: DietarySummary;
};

const TOKEN_KEY = "omega-admin-token";
const STATUSES = ["ALL", "INCOMPLETE", "PENDING", "SUCCESS", "FAILED"] as const;
type StatusFilter = (typeof STATUSES)[number];

const EMPTY_SUMMARY: Summary = {
  INCOMPLETE: 0,
  PENDING: 0,
  SUCCESS: 0,
  FAILED: 0,
};
const EMPTY_CHECK_IN: CheckInSummary = { total: 0, checkedIn: 0 };
const EMPTY_DIETARY_SUMMARY: DietarySummary = { veg: 0, nonVeg: 0, fasting: 0 };

const PASS_ORDER = EVENTS.flatMap((event) =>
  PASSES_TYPE.map((pass) => ({
    eventTitle: event.title,
    passTitle: pass.title,
  })),
);

function summarize(records: Registration[]): Summary {
  const result: Summary = { INCOMPLETE: 0, PENDING: 0, SUCCESS: 0, FAILED: 0 };
  for (const record of records) {
    result[record.paymentStatus] += 1;
  }
  return result;
}

function teamMembersOf(record: Registration): TeamMember[] {
  if (record.members?.length) return record.members;
  return [
    {
      id: `${record.id}-leader`,
      position: 1,
      name: record.name,
      mobileNumber: record.mobileNumber,
      mail: record.mail,
      department: record.department,
      college: record.college,
      yearOfStudy: "",
      rasId: "",
      ieeeId: "",
      foodPreference: "",
      fasting: "",
    },
  ];
}

type PassGroup = {
  eventTitle: string;
  passTitle: string;
  records: Registration[];
};

function groupByPass(records: Registration[]) {
  const groups = new Map<string, PassGroup>();
  const unassigned: Registration[] = [];

  for (const combo of PASS_ORDER) {
    groups.set(`${combo.eventTitle}|${combo.passTitle}`, {
      ...combo,
      records: [],
    });
  }
  for (const record of records) {
    const key = `${record.eventTitle}|${record.passTitle}`;
    const existing = groups.get(key);
    if (existing) {
      existing.records.push(record);
    } else {
      unassigned.push(record);
    }
  }

  return { groups: Array.from(groups.values()), unassigned };
}

const PAYMENT_STATUS_ORDER = [
  "INCOMPLETE",
  "PENDING",
  "SUCCESS",
  "FAILED",
] as const;

type StatusGroupProps = {
  status: PaymentStatus;
  records: Registration[];
  updatingId: string | null;
  onUpdateStatus: (id: string, status: PaymentStatus) => void;
  expandedId: string | null;
  onToggleRow: (id: string) => void;
};

function StatusGroup({
  status,
  records,
  updatingId,
  onUpdateStatus,
  expandedId,
  onToggleRow,
}: StatusGroupProps) {
  return (
    <div className={`admin-status-group admin-status-group--${status}`}>
      <h3 className="admin-status-group__head">
        <span className={`admin-badge admin-badge--${status}`}>{status}</span>
        <span className="admin-status-group__count">{records.length}</span>
      </h3>

      <div className="admin-table-wrap">
        <table className="admin-table admin-table--pass">
          <thead>
            <tr>
              <th>Created</th>
              <th>Check-in</th>
              <th>Team / Leader</th>
              <th>Mobile</th>
              <th>Mail</th>
              <th>Dept</th>
              <th>College</th>
              <th>Ambassador</th>
              <th>Update</th>
            </tr>
          </thead>
          <tbody>
            {records.length === 0 ? (
              <tr>
                <td className="admin-empty" colSpan={9}>
                  No {status.toLowerCase()} registrations.
                </td>
              </tr>
            ) : (
              records.map((record) => {
                const isExpanded = expandedId === record.id;
                const members = teamMembersOf(record);

                return (
                  <Fragment key={record.id}>
                    <tr
                      className={`admin-table__row${
                        isExpanded ? " is-expanded" : ""
                      }`}
                      onClick={() => onToggleRow(record.id)}
                    >
                      <td className="admin-table__muted">
                        {formatTicketDate(record.createdAt)}
                      </td>
                      <td>
                        <span
                          className={`admin-checkin${
                            record.checkedIn ? " admin-checkin--yes" : ""
                          }`}
                        >
                          {record.checkedIn
                            ? `✓ ${
                                record.checkedInAt
                                  ? formatTicketDate(record.checkedInAt)
                                  : "IN"
                              }`
                            : "—"}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="admin-team__toggle"
                          aria-expanded={isExpanded}
                          onClick={(event) => {
                            event.stopPropagation();
                            onToggleRow(record.id);
                          }}
                        >
                          <span className="admin-team__name">
                            {record.teamName || record.name}
                          </span>
                          <span className="admin-team__leader">
                            {isExpanded ? "▾" : "▸"} Leader: {record.name} ·{" "}
                            {members.length} member
                            {members.length === 1 ? "" : "s"}
                          </span>
                        </button>
                      </td>
                      <td>{record.mobileNumber}</td>
                      <td>{record.mail}</td>
                      <td>{record.department}</td>
                      <td>{record.college}</td>
                      <td className="admin-table__muted">
                        {record.ambassadorCode || "—"}
                      </td>
                      <td onClick={(event) => event.stopPropagation()}>
                        <div className="admin-row-actions">
                          {PAYMENT_STATUS_ORDER.filter(
                            (option) => option !== record.paymentStatus,
                          ).map((option) => (
                            <button
                              key={option}
                              type="button"
                              title={
                                option === "SUCCESS"
                                  ? "Confirm payment and issue ticket"
                                  : undefined
                              }
                              disabled={updatingId === record.id}
                              onClick={() => onUpdateStatus(record.id, option)}
                            >
                              {option}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="admin-table__details-row">
                        <td colSpan={9}>
                          <div className="admin-team-details">
                            <p className="admin-team-details__head">
                              TEAM MEMBERS / {members.length} OF 3
                            </p>
                            {record.checkedIn && (
                              <p className="admin-team-details__checkin">
                                CHECKED IN{" "}
                                {record.checkedInAt
                                  ? formatTicketDate(record.checkedInAt)
                                  : ""}
                                {record.checkedInBy
                                  ? ` BY ${record.checkedInBy}`
                                  : ""}
                              </p>
                            )}
                            <p className="admin-team-details__checkin">
                              {record.ticketToken
                                ? `TICKET ISSUED / ${record.shortCode}`
                                : "TICKET PENDING CONFIRMATION"}
                            </p>
                            <p className="admin-team-details__checkin">
                              {record.transactionId
                                ? `TRANSACTION ID / ${record.transactionId}`
                                : "TRANSACTION ID NOT SUBMITTED"}
                            </p>
                            <ul>
                              {members.map((member) => (
                                <li key={member.id}>
                                  <span className="admin-team-details__pos">
                                    {member.position === 1
                                      ? "LEADER"
                                      : `MEMBER ${member.position}`}
                                  </span>
                                  <span className="admin-team-details__name">
                                    {member.name}
                                  </span>
                                  <a href={`tel:${member.mobileNumber}`}>
                                    {member.mobileNumber}
                                  </a>
                                  <a href={`mailto:${member.mail}`}>
                                    {member.mail}
                                  </a>
                                  <span className="admin-team-details__meta">
                                    DEPT {member.department || "—"} · COLLEGE{" "}
                                    {member.college || "—"}
                                    {" · YEAR "}
                                    {member.yearOfStudy || "—"}
                                    {member.rasId
                                      ? ` · RAS ${member.rasId}`
                                      : ""}
                                    {member.ieeeId
                                      ? ` · IEEE ${member.ieeeId}`
                                      : ""}
                                    {" · FOOD "}
                                    {member.foodPreference || "—"}
                                    {" · FASTING "}
                                    {member.fasting || "—"}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type PassSectionProps = {
  eventTitle: string;
  passTitle: string;
  index: number;
  records: Registration[];
  updatingId: string | null;
  onUpdateStatus: (id: string, status: PaymentStatus) => void;
  expandedId: string | null;
  onToggleRow: (id: string) => void;
};

function PassSection({
  eventTitle,
  passTitle,
  index,
  records,
  updatingId,
  onUpdateStatus,
  expandedId,
  onToggleRow,
}: PassSectionProps) {
  const stats = summarize(records);
  const grouped: Record<PaymentStatus, Registration[]> = {
    INCOMPLETE: [],
    PENDING: [],
    SUCCESS: [],
    FAILED: [],
  };
  for (const record of records) {
    grouped[record.paymentStatus].push(record);
  }

  return (
    <section
      className="admin-pass"
      aria-label={`${eventTitle} ${passTitle} registrations`}
    >
      <header className="admin-pass__head">
        <div className="admin-pass__title">
          <p className="eyebrow">PASS / {String(index).padStart(2, "0")}</p>
          <h2>
            {eventTitle} / {passTitle}
          </h2>
        </div>
        <div className="admin-pass__stats">
          <span>
            <small>TOTAL</small>
            <strong>{records.length}</strong>
          </span>
          <span>
            <small>INCOMPLETE</small>
            <strong>{stats.INCOMPLETE}</strong>
          </span>
          <span>
            <small>PENDING</small>
            <strong>{stats.PENDING}</strong>
          </span>
          <span>
            <small>SUCCESS</small>
            <strong>{stats.SUCCESS}</strong>
          </span>
          <span>
            <small>FAILED</small>
            <strong>{stats.FAILED}</strong>
          </span>
          <span>
            <small>CHECKED IN</small>
            <strong>
              {records.filter((record) => record.checkedIn).length}
            </strong>
          </span>
        </div>
      </header>

      {PAYMENT_STATUS_ORDER.map((status) => (
        <StatusGroup
          key={status}
          status={status}
          records={grouped[status]}
          updatingId={updatingId}
          onUpdateStatus={onUpdateStatus}
          expandedId={expandedId}
          onToggleRow={onToggleRow}
        />
      ))}
    </section>
  );
}

type UnassignedSectionProps = {
  records: Registration[];
  updatingId: string | null;
  onUpdateStatus: (id: string, status: PaymentStatus) => void;
  expandedId: string | null;
  onToggleRow: (id: string) => void;
};

function UnassignedSection({
  records,
  updatingId,
  onUpdateStatus,
  expandedId,
  onToggleRow,
}: UnassignedSectionProps) {
  const grouped: Record<PaymentStatus, Registration[]> = {
    INCOMPLETE: [],
    PENDING: [],
    SUCCESS: [],
    FAILED: [],
  };
  for (const record of records) {
    grouped[record.paymentStatus].push(record);
  }

  return (
    <section
      className="admin-pass admin-pass--legacy"
      aria-label="Unassigned registrations"
    >
      <header className="admin-pass__head">
        <div className="admin-pass__title">
          <p className="eyebrow">LEGACY / NO EVENT STORED</p>
          <h2>Unassigned records</h2>
          <p className="admin__subtitle">
            Saved before event tracking was added, so they do not belong to one
            of the 6 passes.
          </p>
        </div>
        <div className="admin-pass__stats">
          <span>
            <small>TOTAL</small>
            <strong>{records.length}</strong>
          </span>
        </div>
      </header>

      {PAYMENT_STATUS_ORDER.map((status) => (
        <StatusGroup
          key={status}
          status={status}
          records={grouped[status]}
          updatingId={updatingId}
          onUpdateStatus={onUpdateStatus}
          expandedId={expandedId}
          onToggleRow={onToggleRow}
        />
      ))}
    </section>
  );
}

export function AdminPage() {
  const [token, setToken] = useState(
    () => sessionStorage.getItem(TOKEN_KEY) ?? "",
  );
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [records, setRecords] = useState<Registration[]>([]);
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);
  const [checkInSummary, setCheckInSummary] =
    useState<CheckInSummary>(EMPTY_CHECK_IN);
  const [dietarySummary, setDietarySummary] = useState<DietarySummary>(
    EMPTY_DIETARY_SUMMARY,
  );
  const [view, setView] = useState<
    "registrations" | "scanner" | "accounts" | "ambassadors"
  >("registrations");
  const [search, setSearch] = useState("");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [ambassadors, setAmbassadors] = useState<AmbassadorRecord[]>([]);
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [loading, setLoading] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => {
      meta.remove();
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    setError("");
    setNotice("");

    try {
      const params = new URLSearchParams();
      if (status !== "ALL") params.set("status", status);
      if (search.trim()) params.set("search", search.trim());

      const response = await fetch(
        apiUrl(`/api/registrations?${params.toString()}`),
        {
          headers: { "x-admin-token": token },
        },
      );
      const body = await response.json().catch(() => null);

      if (response.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        setToken("");
        setError("Session expired. Please log in again.");
        return;
      }
      if (!response.ok) {
        throw new Error(body?.error ?? "Could not load registrations.");
      }

      const data = body as ListResponse;
      setRecords(data.registrations ?? []);
      setSummary(data.summary ?? EMPTY_SUMMARY);
      setCheckInSummary(data.checkIn ?? EMPTY_CHECK_IN);
      setDietarySummary(data.dietarySummary ?? EMPTY_DIETARY_SUMMARY);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not load registrations.",
      );
    } finally {
      setLoading(false);
    }
  }, [token, status, search]);

  const loadAccounts = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(apiUrl("/api/admin/accounts"), {
        headers: { "x-admin-token": token },
      });
      const body = await response.json().catch(() => null);

      if (response.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        setToken("");
        setError("Session expired. Please log in again.");
        return;
      }
      if (!response.ok) {
        throw new Error(body?.error ?? "Could not load accounts.");
      }

      const data = body as AccountsResponse;
      setAccounts(data.accounts ?? []);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not load accounts.",
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadAmbassadors = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(apiUrl("/api/admin/ambassadors"), {
        headers: { "x-admin-token": token },
      });
      const body = await response.json().catch(() => null);

      if (response.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        setToken("");
        setError("Session expired. Please log in again.");
        return;
      }
      if (!response.ok) {
        throw new Error(body?.error ?? "Could not load ambassadors.");
      }

      const data = body as AmbassadorsResponse;
      setAmbassadors(data.ambassadors ?? []);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not load ambassadors.",
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token || view !== "registrations") return;
    const timer = window.setTimeout(() => {
      void refresh();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [refresh, token, view]);

  useEffect(() => {
    if (!token || view !== "accounts") return;
    void loadAccounts();
  }, [loadAccounts, token, view]);

  useEffect(() => {
    if (!token || view !== "ambassadors") return;
    void loadAmbassadors();
  }, [loadAmbassadors, token, view]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loggingIn) return;

    setError("");
    setNotice("");
    setLoggingIn(true);

    try {
      const response = await fetch(apiUrl("/api/admin/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const body = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(body?.error ?? "Login failed.");
      }

      sessionStorage.setItem(TOKEN_KEY, body.token);
      setToken(body.token);
      setPassword("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Login failed.");
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken("");
    setRecords([]);
    setSummary(EMPTY_SUMMARY);
    setCheckInSummary(EMPTY_CHECK_IN);
    setDietarySummary(EMPTY_DIETARY_SUMMARY);
    setAccounts([]);
    setView("registrations");
    setError("");
    setNotice("");
    setExpandedId(null);
  }

  function toggleRow(id: string) {
    setExpandedId((current) => (current === id ? null : id));
  }

  async function handleDownloadBackup() {
    setError("");

    try {
      const response = await fetch(apiUrl("/api/admin/backup"), {
        headers: { "x-admin-token": token },
      });

      if (response.status === 401) {
        handleLogout();
        setError("Session expired. Please log in again.");
        return;
      }
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? "Could not download database.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `omega-${new Date().toISOString().slice(0, 10)}.db`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not download database.",
      );
    }
  }

  async function updateStatus(id: string, nextStatus: PaymentStatus) {
    if (
      nextStatus === "SUCCESS" &&
      !window.confirm("Confirm this payment and issue the ticket?")
    ) {
      return;
    }

    setUpdatingId(id);
    setError("");
    setNotice("");

    try {
      const response = await fetch(apiUrl(`/api/registrations/${id}`), {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-admin-token": token,
        },
        body: JSON.stringify({ paymentStatus: nextStatus }),
      });
      const body = await response.json().catch(() => null);

      if (response.status === 401) {
        handleLogout();
        setError("Session expired. Please log in again.");
        return;
      }
      if (!response.ok) {
        throw new Error(body?.error ?? "Could not update status.");
      }

      const updated = body.registration as Registration;
      setRecords((current) =>
        current.map((record) => (record.id === id ? updated : record)),
      );
      if (body?.ticketIssued) {
        setNotice(
          body.emailSent
            ? "Ticket issued and emailed."
            : "Ticket issued, but email delivery failed.",
        );
      }
      void refresh();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not update status.",
      );
    } finally {
      setUpdatingId(null);
    }
  }

  if (!token) {
    return (
      <main className="admin-login">
        <div className="admin-login__card">
          <p className="eyebrow">OMEGA 2.0 / RESTRICTED</p>
          <h1>Admin access</h1>
          <p className="admin__subtitle">
            Enter your credentials to view registration records.
          </p>

          <form className="admin-login__form" onSubmit={handleLogin}>
            <label htmlFor="admin-username">Username</label>
            <input
              id="admin-username"
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              required
            />

            <label htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />

            {error && (
              <p className="admin-error" role="alert">
                {error}
              </p>
            )}

            <button
              className="admin__button admin__button--primary"
              type="submit"
              disabled={loggingIn}
            >
              {loggingIn ? "Checking…" : "Unlock ↗"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const total =
    summary.INCOMPLETE +
    summary.PENDING +
    summary.SUCCESS +
    summary.FAILED;
  const { groups, unassigned } = groupByPass(records);

  return (
    <main className="admin">
      <div className="admin__shell">
        <header className="admin__header">
          <div>
            <p className="eyebrow">OMEGA 2.0 / CONTROL ROOM</p>
            <h1 className="admin__title">
              {view === "scanner"
                ? "Check-in"
                : view === "accounts"
                  ? "Accounts"
                  : view === "ambassadors"
                    ? "Ambassadors"
                    : "Registrations"}
            </h1>
            <p className="admin__subtitle">
              {view === "scanner"
                ? "Scan and verify tickets at the venue"
                : view === "accounts"
                  ? `${accounts.length} registered account${
                      accounts.length === 1 ? "" : "s"
                    } · stored in the server database`
                  : view === "ambassadors"
                    ? `${ambassadors.length} ambassador${
                        ambassadors.length === 1 ? "" : "s"
                      } · live records from the server database`
                    : `${records.length} shown · live records from the server database`}
            </p>
          </div>
          <div className="admin__actions">
            {view !== "scanner" && (
              <button
                className="admin__button admin__button--ghost"
                type="button"
                onClick={() =>
                  void (view === "accounts"
                    ? loadAccounts()
                    : view === "ambassadors"
                      ? loadAmbassadors()
                      : refresh())
                }
                disabled={loading}
              >
                {loading ? "Refreshing…" : "Refresh ↻"}
              </button>
            )}
            <button
              className="admin__button admin__button--ghost"
              type="button"
              onClick={() => void handleDownloadBackup()}
            >
              Download DB ⤓
            </button>
            <button
              className="admin__button admin__button--ghost"
              type="button"
              onClick={handleLogout}
            >
              Lock ✕
            </button>
          </div>
        </header>

        <div className="admin-tabs" role="tablist" aria-label="Admin views">
          <button
            type="button"
            role="tab"
            aria-selected={view === "registrations"}
            className={view === "registrations" ? "is-active" : ""}
            onClick={() => setView("registrations")}
          >
            Registrations
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "accounts"}
            className={view === "accounts" ? "is-active" : ""}
            onClick={() => setView("accounts")}
          >
            Accounts
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "ambassadors"}
            className={view === "ambassadors" ? "is-active" : ""}
            onClick={() => setView("ambassadors")}
          >
            Ambassadors
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "scanner"}
            className={view === "scanner" ? "is-active" : ""}
            onClick={() => setView("scanner")}
          >
            Check-in scanner
          </button>
        </div>

        {view === "scanner" ? (
          <Suspense
            fallback={<p className="admin-loading">Loading scanner…</p>}
          >
            <CheckInScanner token={token} onUnauthorized={handleLogout} />
          </Suspense>
        ) : view === "accounts" ? (
          <>
            {error && (
              <p className="admin-error" role="alert">
                {error}
              </p>
            )}

            <section className="admin-pass" aria-label="User accounts">
              <header className="admin-pass__head">
                <div className="admin-pass__title">
                  <p className="eyebrow">AUTH / ACCOUNTS</p>
                  <h2>Accounts</h2>
                  <p className="admin__subtitle">
                    Names and emails collected from the site login popup
                  </p>
                </div>
              </header>

              <div className="admin-table-wrap">
                <table className="admin-table admin-table--accounts">
                  <thead>
                    <tr>
                      <th>Created</th>
                      <th>Name</th>
                      <th>Email</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.length === 0 ? (
                      <tr>
                        <td className="admin-empty" colSpan={3}>
                          {loading ? "Loading accounts…" : "No accounts yet."}
                        </td>
                      </tr>
                    ) : (
                      accounts.map((account) => (
                        <tr key={account.id}>
                          <td className="admin-table__muted">
                            {formatTicketDate(account.createdAt)}
                          </td>
                          <td>{account.name}</td>
                          <td>{account.email}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : view === "ambassadors" ? (
          <>
            {error && (
              <p className="admin-error" role="alert">
                {error}
              </p>
            )}

            <section className="admin-pass" aria-label="Ambassador referrals">
              <header className="admin-pass__head">
                <div className="admin-pass__title">
                  <p className="eyebrow">AMBASSADORS / DATABASE</p>
                  <h2>Ambassadors</h2>
                  <p className="admin__subtitle">
                    Registered ambassadors, their counted teams, and every team
                    name using their code
                  </p>
                </div>
              </header>

              {ambassadors.length === 0 ? (
                <p className="admin-empty">
                  {loading ? "Loading ambassadors…" : "No ambassadors yet."}
                </p>
              ) : (
                <div className="admin-ambassadors">
                  {ambassadors.map((ambassador) => (
                    <article
                      className="admin-ambassador"
                      key={ambassador.id}
                    >
                      <header className="admin-ambassador__head">
                        <div>
                          <p className="eyebrow">AMBASSADOR / {ambassador.code}</p>
                          <h3>{ambassador.name}</h3>
                          <p className="admin-ambassador__meta">
                            {ambassador.college || "College not provided"} ·{" "}
                            {ambassador.mobileNumber ? (
                              <a href={`tel:${ambassador.mobileNumber}`}>
                                {ambassador.mobileNumber}
                              </a>
                            ) : (
                              "Phone not provided"
                            )}{" "}
                            · {ambassador.mail} · Registered{" "}
                            {formatTicketDate(ambassador.createdAt)}
                          </p>
                        </div>
                        <div className="admin-ambassador__stat">
                          <span>TEAMS REGISTERED</span>
                          <strong>{ambassador.stats.total}</strong>
                        </div>
                      </header>
                      <div className="admin-ambassador__body">
                        <div className="admin-ambassador__summary">
                          <span>CONFIRMED {ambassador.stats.success}</span>
                          <span>PENDING {ambassador.stats.pending}</span>
                          <span>
                            INCOMPLETE {ambassador.stats.incomplete}
                          </span>
                          <span>FAILED {ambassador.stats.failed}</span>
                          <span>
                            {ambassador.stats.eligible
                              ? "ELIGIBLE"
                              : "NOT ELIGIBLE"}
                          </span>
                        </div>
                        {ambassador.teams.length === 0 ? (
                          <p className="admin-ambassador__empty">
                            No teams have used this code yet.
                          </p>
                        ) : (
                          <ul className="admin-ambassador__teams">
                            {ambassador.teams.map((team) => (
                              <li key={team.id}>
                                <strong>{team.teamName}</strong>
                                <span>
                                  {team.name} · {team.eventTitle} /{" "}
                                  {team.passTitle} ·{" "}
                                  {formatTicketDate(team.createdAt)}
                                </span>
                                <span className={`dashboard-status ${
                                  team.paymentStatus === "SUCCESS"
                                    ? "is-accepted"
                                    : team.paymentStatus === "PENDING"
                                      ? "is-pending"
                                      : team.paymentStatus === "INCOMPLETE"
                                        ? "is-incomplete"
                                        : "is-failed"
                                }`}>
                                  {team.paymentStatus}
                                </span>
                                {!team.counted && (
                                  <span className="admin-ambassador__note">
                                    NOT COUNTED
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : (
          <>
            <section
              className="admin-stats"
              aria-label="Registration and dietary totals"
            >
              <div
                className="admin-stats__row"
                role="group"
                aria-label="Registration totals"
              >
                <article className="admin-stat">
                  <small>TOTAL</small>
                  <strong>{total}</strong>
                </article>
                <article className="admin-stat">
                  <small>INCOMPLETE</small>
                  <strong>{summary.INCOMPLETE}</strong>
                </article>
                <article className="admin-stat">
                  <small>PENDING</small>
                  <strong>{summary.PENDING}</strong>
                </article>
                <article className="admin-stat">
                  <small>SUCCESS</small>
                  <strong>{summary.SUCCESS}</strong>
                </article>
                <article className="admin-stat">
                  <small>FAILED</small>
                  <strong>{summary.FAILED}</strong>
                </article>
                <article className="admin-stat">
                  <small>CHECKED IN</small>
                  <strong>
                    {checkInSummary.checkedIn} / {checkInSummary.total}
                  </strong>
                </article>
              </div>
              <div
                className="admin-stats__row"
                role="group"
                aria-label="Dietary totals"
              >
                <article className="admin-stat">
                  <small>VEG MEMBERS</small>
                  <strong>{dietarySummary.veg}</strong>
                </article>
                <article className="admin-stat">
                  <small>NON-VEG MEMBERS</small>
                  <strong>{dietarySummary.nonVeg}</strong>
                </article>
                <article className="admin-stat">
                  <small>FASTING MEMBERS</small>
                  <strong>{dietarySummary.fasting}</strong>
                </article>
              </div>
            </section>

            <div className="admin-toolbar">
              <input
                type="search"
                placeholder="Search team, leader, member, mail, mobile, short code…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search registrations"
              />
              <select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as StatusFilter)
                }
                aria-label="Filter by payment status"
              >
                {STATUSES.map((option) => (
                  <option key={option} value={option}>
                    {option === "ALL" ? "ALL STATUSES" : option}
                  </option>
                ))}
              </select>
              {loading && <span className="admin-loading">LOADING…</span>}
            </div>

            {error && (
              <p className="admin-error" role="alert">
                {error}
              </p>
            )}

            {notice && (
              <p className="admin-notice" role="status">
                {notice}
              </p>
            )}

            {groups.map((group, index) => (
              <PassSection
                key={`${group.eventTitle}|${group.passTitle}`}
                eventTitle={group.eventTitle}
                passTitle={group.passTitle}
                index={index + 1}
                records={group.records}
                updatingId={updatingId}
                onUpdateStatus={(id, nextStatus) =>
                  void updateStatus(id, nextStatus)
                }
                expandedId={expandedId}
                onToggleRow={toggleRow}
              />
            ))}

            {unassigned.length > 0 && (
              <UnassignedSection
                records={unassigned}
                updatingId={updatingId}
                onUpdateStatus={(id, nextStatus) =>
                  void updateStatus(id, nextStatus)
                }
                expandedId={expandedId}
                onToggleRow={toggleRow}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}

export default AdminPage;
