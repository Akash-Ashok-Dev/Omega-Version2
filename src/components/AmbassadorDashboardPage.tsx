import { useCallback, useEffect, useMemo, useState } from "react";

import { AuthModal } from "@/components/AuthModal";
import { AmbassadorModal } from "@/components/AmbassadorModal";
import { TopBar } from "@/components/TopBar";
import { AuthProvider } from "@/context/AuthProvider";
import { useAuth } from "@/context/auth";
import {
  AMBASSADOR_MIN_TEAMS,
  AMBASSADOR_PRIZE_POOL,
  AMBASSADOR_RULES,
  type AmbassadorDashboard as AmbassadorDashboardData,
} from "@/lib/ambassadors";
import { apiUrl } from "@/lib/api";
import { formatTicketDate } from "@/lib/tickets";

const STATUS_LABELS = {
  SUCCESS: { label: "ACCEPTED", className: "is-accepted" },
  PENDING: { label: "PENDING", className: "is-pending" },
  INCOMPLETE: { label: "INCOMPLETE", className: "is-incomplete" },
  FAILED: { label: "PAYMENT FAILED", className: "is-failed" },
} as const;

function AmbassadorDashboardContent() {
  const {
    account,
    token,
    authOpen,
    ambassadorOpen,
    ambassador,
    openAuth,
    openAmbassador,
    signOut,
  } = useAuth();
  const [data, setData] = useState<AmbassadorDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!token) {
      setData(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(apiUrl("/api/ambassador/dashboard"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = (await response.json().catch(() => null)) as
        | (AmbassadorDashboardData & { error?: string })
        | null;

      if (response.status === 401) {
        signOut();
        return;
      }
      if (!response.ok) {
        throw new Error(
          body?.error ?? "Could not load your ambassador dashboard.",
        );
      }
      if (
        !body ||
        !body.stats ||
        !Array.isArray(body.teams) ||
        !Array.isArray(body.leaderboard)
      ) {
        throw new Error("Could not load your ambassador dashboard.");
      }

      setData(body);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not load your ambassador dashboard.",
      );
    } finally {
      setLoading(false);
    }
  }, [signOut, token]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, ambassador?.id]);

  const firstName = useMemo(
    () => account?.name.trim().split(/\s+/)[0] ?? "",
    [account],
  );

  async function copyCode() {
    if (!data?.ambassador) return;
    try {
      await navigator.clipboard.writeText(data.ambassador.code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const rules = data?.rules?.length ? data.rules : AMBASSADOR_RULES;
  const minTeams = data?.minTeams ?? AMBASSADOR_MIN_TEAMS;
  const eligible = data?.stats.eligible ?? (data?.stats.total ?? 0) >= minTeams;
  const teamsNeeded = Math.max(0, minTeams - (data?.stats.total ?? 0));

  return (
    <>
      <TopBar showBrand={false} />

      <main className="dashboard-page">
        <div className="dashboard-shell">
          <header className="dashboard-hero">
            <a className="dashboard-home" href="/">
              ← Back to home
            </a>
            <p className="eyebrow">OMEGA 2.0 / AMBASSADOR DASHBOARD</p>
            <h1>
              {account ? (
                <>
                  Welcome, <span>{firstName}.</span>
                </>
              ) : (
                <>
                  Your ambassador <span>dashboard.</span>
                </>
              )}
            </h1>
            <p className="dashboard-hero__lede">
              Your ambassador code, the teams you referred, and their
              registration status — all in one place.
            </p>
          </header>

          {!account ? (
            <section className="dashboard-empty">
              <p className="eyebrow">ACCOUNT REQUIRED</p>
              <h2>Sign in to view your ambassador dashboard.</h2>
              <p>
                Use the same account you registered with as a campus ambassador.
              </p>
              <button
                className="button button--register dashboard-cta"
                type="button"
                onClick={openAuth}
              >
                SIGN IN <strong aria-hidden="true">↗</strong>
              </button>
            </section>
          ) : loading && !data ? (
            <section className="dashboard-empty">
              <p className="eyebrow">SYNCING / DASHBOARD</p>
              <h2>Loading your ambassador dashboard…</h2>
            </section>
          ) : error ? (
            <section className="dashboard-empty">
              <p className="eyebrow">DASHBOARD / ERROR</p>
              <h2>Could not open your dashboard.</h2>
              <p>{error}</p>
              <button
                className="button button--register dashboard-cta"
                type="button"
                onClick={() => void loadDashboard()}
              >
                TRY AGAIN <strong aria-hidden="true">↻</strong>
              </button>
            </section>
          ) : !data?.ambassador ? (
            <section className="dashboard-empty">
              <p className="eyebrow">DASHBOARD LOCKED</p>
              <h2>Ambassador dashboard available after registration.</h2>
              <p>
                Register as a campus ambassador to get your personal code,
                track the teams you bring in, and follow their payment status.
              </p>
              <button
                className="button button--register dashboard-cta"
                type="button"
                onClick={openAmbassador}
              >
                REGISTER AS AMBASSADOR <strong aria-hidden="true">↗</strong>
              </button>
            </section>
          ) : (
            <div className="dashboard-registrations">
              <section className="dashboard-card ambassador-code-card">
                <header className="dashboard-card__head">
                  <div>
                    <p className="eyebrow">YOUR REFERRAL CODE</p>
                    <h2 className="ambassador-code">{data.ambassador.code}</h2>
                    <p className="dashboard-card__meta">
                      Registered{" "}
                      {formatTicketDate(data.ambassador.createdAt ?? null)}
                    </p>
                  </div>
                  <button
                    className="dashboard-download"
                    type="button"
                    onClick={() => void copyCode()}
                  >
                    {copied ? "COPIED ✓" : "COPY CODE ↗"}
                  </button>
                </header>
                <div className="ambassador-stats">
                  <div className="ambassador-stat">
                    <span>COUNTED TEAMS</span>
                    <strong>{data.stats.total}</strong>
                  </div>
                  <div className="ambassador-stat is-accepted">
                    <span>CONFIRMED</span>
                    <strong>{data.stats.success}</strong>
                  </div>
                  <div className="ambassador-stat is-pending">
                    <span>PENDING</span>
                    <strong>{data.stats.pending}</strong>
                  </div>
                  <div className="ambassador-stat is-incomplete">
                    <span>INCOMPLETE</span>
                    <strong>{data.stats.incomplete}</strong>
                  </div>
                  <div className="ambassador-stat is-failed">
                    <span>PAYMENT FAILED</span>
                    <strong>{data.stats.failed}</strong>
                  </div>
                </div>
                <p className={`ambassador-eligibility ${eligible ? "is-eligible" : "is-pending"}`}>
                  {eligible
                    ? `Eligible: you have ${data.stats.total} counted team${data.stats.total === 1 ? "" : "s"} (minimum ${minTeams}).`
                    : `Not eligible yet: ${teamsNeeded} more counted team${teamsNeeded === 1 ? "" : "s"} needed (minimum ${minTeams} required).`}
                </p>
                <p className="ambassador-note">
                  MEC teams are not counted for MEC ambassadors. Only teams from outside MEC count.
                </p>
              </section>

              <section className="dashboard-card ambassador-rules-card">
                <header className="dashboard-card__head">
                  <div>
                    <p className="eyebrow">GUIDELINES / ELIGIBILITY</p>
                    <h2>Ambassador guidelines</h2>
                  </div>
                </header>
                <div className="ambassador-prize ambassador-prize--dashboard" aria-label={`Prize pool ${AMBASSADOR_PRIZE_POOL}`}>
                  <span className="ambassador-prize__label">PRIZE POOL</span>
                  <strong className="ambassador-prize__value">{AMBASSADOR_PRIZE_POOL}</strong>
                  <span className="ambassador-prize__note">for campus ambassadors</span>
                </div>
                <ul className="ambassador-rules__list ambassador-rules__list--dashboard">
                  {rules.map((rule) => {
                    const isPrize = rule.toLowerCase().includes("prize pool");
                    return (
                      <li key={rule} className={isPrize ? "is-prize" : undefined}>
                        {rule}
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section className="dashboard-card">
                <header className="dashboard-card__head">
                  <div>
                    <p className="eyebrow">REFERRALS / TEAMS</p>
                    <h2>Teams using your code</h2>
                  </div>
                </header>
                {data.teams.length === 0 ? (
                  <div className="ambassador-empty">
                    <p>
                      No teams have used your code yet. Share it with teams you
                      bring to Omega.
                    </p>
                  </div>
                ) : (
                  <div className="ambassador-teams">
                    <div className="ambassador-teams__head">
                      <span>TEAM</span>
                      <span>EVENT / PASS</span>
                      <span>STATUS</span>
                    </div>
                    {data.teams.map((team) => {
                      const status = STATUS_LABELS[team.paymentStatus];
                      const counted = team.counted !== false;
                      return (
                        <div className={`ambassador-team${counted ? "" : " is-not-counted"}`} key={team.id}>
                          <div>
                            <strong>{team.teamName}</strong>
                            <span>
                              {team.name} ·{" "}
                              {formatTicketDate(team.createdAt)}
                            </span>
                            {team.college && <span className="ambassador-team__college">{team.college}</span>}
                          </div>
                          <div>
                            <span>{team.eventTitle || "Omega 2.0"}</span>
                            <span>{team.passTitle}</span>
                          </div>
                          <div className="ambassador-team__status">
                            <span className={`dashboard-status ${status.className}`}>
                              {status.label}
                            </span>
                            {!counted && <span className="ambassador-team__note">NOT COUNTED (MEC)</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="dashboard-card">
                <header className="dashboard-card__head">
                  <div>
                    <p className="eyebrow">LEADERBOARD / AMBASSADORS</p>
                    <h2>Top ambassadors</h2>
                    <p className="dashboard-card__meta">Counted teams only (MEC teams excluded for MEC ambassadors).</p>
                  </div>
                </header>
                {data.leaderboard.length === 0 ? (
                  <div className="ambassador-empty">
                    <p>No ambassadors have registered yet.</p>
                  </div>
                ) : (
                  <div className="ambassador-leaderboard">
                    <div className="ambassador-leaderboard__head">
                      <span>#</span>
                      <span>AMBASSADOR</span>
                      <span>TEAMS</span>
                    </div>
                    {data.leaderboard.map((entry) => (
                      <div
                        className={`ambassador-leaderboard__row${
                          entry.isYou ? " is-you" : ""
                        }`}
                        key={entry.id}
                      >
                        <span className="ambassador-leaderboard__rank">
                          {String(entry.rank).padStart(2, "0")}
                        </span>
                        <div>
                          <strong>
                            {entry.name}
                            {entry.isYou && <em>YOU</em>}
                          </strong>
                          <span>
                            {entry.department} · {entry.college}
                          </span>
                        </div>
                        <strong className="ambassador-leaderboard__count">
                          {entry.teamCount}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </main>

      {authOpen && <AuthModal />}
      {ambassadorOpen && <AmbassadorModal />}
    </>
  );
}

export function AmbassadorDashboardPage() {
  return (
    <AuthProvider>
      <AmbassadorDashboardContent />
    </AuthProvider>
  );
}

export default AmbassadorDashboardPage;
