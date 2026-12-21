import { useCallback, useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

import { AuthModal } from "@/components/AuthModal";
import { TopBar } from "@/components/TopBar";
import { AuthProvider } from "@/context/AuthProvider";
import { useAuth } from "@/context/auth";
import { RULES } from "@/data/site";
import { apiUrl } from "@/lib/api";
import { formatTicketDate } from "@/lib/tickets";

type DashboardRegistration = {
  id: string;
  teamName: string;
  name: string;
  eventTitle: string;
  passTitle: string;
  paymentStatus: "INCOMPLETE" | "PENDING" | "SUCCESS" | "FAILED";
  ticketToken: string;
  shortCode: string;
  ticketAvailable: boolean;
  ticketUrl: string;
  checkedIn: boolean;
  checkedInAt: string | null;
  createdAt: string;
};

type DashboardResponse = {
  registrations?: DashboardRegistration[];
  error?: string;
};

const STATUS_LABELS = {
  SUCCESS: { label: "ACCEPTED", className: "is-accepted" },
  PENDING: { label: "PENDING", className: "is-pending" },
  INCOMPLETE: { label: "INCOMPLETE", className: "is-incomplete" },
  FAILED: { label: "PAYMENT FAILED", className: "is-failed" },
} as const;

function DashboardContent() {
  const { account, token, authOpen, openAuth, signOut } = useAuth();
  const [registrations, setRegistrations] = useState<DashboardRegistration[]>(
    [],
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    if (!token) {
      setRegistrations([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(apiUrl("/api/account/dashboard"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = (await response.json().catch(() => null)) as
        | DashboardResponse
        | null;

      if (response.status === 401) {
        signOut();
        return;
      }
      if (!response.ok) {
        throw new Error(
          body?.error ?? "Could not load your event dashboard.",
        );
      }

      setRegistrations(body?.registrations ?? []);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not load your event dashboard.",
      );
    } finally {
      setLoading(false);
    }
  }, [signOut, token]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const firstName = useMemo(
    () => account?.name.trim().split(/\s+/)[0] ?? "",
    [account],
  );

  return (
    <>
      <TopBar showBrand={false} />

      <main className="dashboard-page">
        <div className="dashboard-shell">
          <header className="dashboard-hero">
            <a className="dashboard-home" href="/">
              ← Back to home
            </a>
            <p className="eyebrow">OMEGA 2.0 / EVENT DASHBOARD</p>
            <h1>
              {account ? (
                <>
                  Welcome, <span>{firstName}.</span>
                </>
              ) : (
                <>
                  Your event <span>dashboard.</span>
                </>
              )}
            </h1>
            <p className="dashboard-hero__lede">
              Your registration status, event rulebook, and ticket — all in one
              place.
            </p>
          </header>

          {!account ? (
            <section className="dashboard-empty">
              <p className="eyebrow">ACCOUNT REQUIRED</p>
              <h2>Sign in to view your event dashboard.</h2>
              <p>
                Use the same account you registered with to see your event,
                status, rulebook, and ticket.
              </p>
              <button
                className="button button--register dashboard-cta"
                type="button"
                onClick={openAuth}
              >
                SIGN IN <strong aria-hidden="true">↗</strong>
              </button>
            </section>
          ) : loading ? (
            <section className="dashboard-empty">
              <p className="eyebrow">SYNCING / DASHBOARD</p>
              <h2>Loading your registrations…</h2>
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
          ) : registrations.length === 0 ? (
            <section className="dashboard-empty">
              <p className="eyebrow">DASHBOARD LOCKED</p>
              <h2>Event dashboard available after registration.</h2>
              <p>
                Complete the full registration process, including transaction
                ID submission, to unlock your event-specific rulebook,
                verification status, and ticket.
              </p>
              <a
                className="button button--register dashboard-cta"
                href="/#passes"
              >
                COMPLETE REGISTRATION <strong aria-hidden="true">↗</strong>
              </a>
            </section>
          ) : (
            <div className="dashboard-registrations">
              {registrations.map((registration) => {
                const status = STATUS_LABELS[registration.paymentStatus];
                const rulebook = RULES.find(
                  (rule) =>
                    rule.title.toLowerCase() ===
                    registration.eventTitle.toLowerCase(),
                );

                return (
                  <section
                    className="dashboard-card"
                    key={registration.id}
                    aria-label={`${registration.eventTitle} dashboard`}
                  >
                    <header className="dashboard-card__head">
                      <div>
                        <p className="eyebrow">
                          {registration.eventTitle} / {registration.passTitle}
                        </p>
                        <h2>{registration.teamName || registration.name}</h2>
                        <p className="dashboard-card__meta">
                          Registered {formatTicketDate(registration.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`dashboard-status ${status.className}`}
                      >
                        {status.label}
                      </span>
                    </header>

                    <div className="dashboard-card__grid">
                      <div className="dashboard-panel">
                        <p className="dashboard-panel__label">RULEBOOK</p>
                        {rulebook ? (
                          <>
                            <h3>{rulebook.title}</h3>
                            <p>{rulebook.description}</p>
                            <a
                              className="dashboard-download"
                              href={rulebook.fileUrl}
                              download={rulebook.fileName}
                            >
                              DOWNLOAD RULEBOOK{" "}
                              <strong aria-hidden="true">↗</strong>
                            </a>
                          </>
                        ) : (
                          <p>
                            Your event rulebook will be available here shortly.
                          </p>
                        )}
                      </div>

                      <div className="dashboard-panel dashboard-panel--ticket">
                        <p className="dashboard-panel__label">TICKET</p>
                        {registration.ticketAvailable ? (
                          <>
                            <div className="dashboard-ticket">
                              <div className="dashboard-ticket__qr">
                                <QRCodeSVG
                                  value={registration.ticketToken}
                                  size={172}
                                  level="M"
                                  bgColor="#ffffff"
                                  fgColor="#000000"
                                  marginSize={2}
                                  title={`Omega 2.0 ticket for ${registration.teamName}`}
                                />
                              </div>
                              <div className="dashboard-ticket__details">
                                <span>TICKET ID</span>
                                <strong>{registration.shortCode}</strong>
                                <span>REGISTRATION ID</span>
                                <code>{registration.id}</code>
                                {registration.checkedIn && (
                                  <p>
                                    Checked in{" "}
                                    {formatTicketDate(
                                      registration.checkedInAt,
                                    )}
                                  </p>
                                )}
                              </div>
                            </div>
                            {registration.ticketUrl && (
                              <a
                                className="dashboard-download"
                                href={registration.ticketUrl}
                              >
                                OPEN TICKET PAGE{" "}
                                <strong aria-hidden="true">↗</strong>
                              </a>
                            )}
                          </>
                        ) : (
                          <>
                            <h3>
                              {registration.paymentStatus === "INCOMPLETE"
                                ? "Registration incomplete."
                                : registration.paymentStatus === "PENDING"
                                  ? "Ticket pending verification."
                                  : "Ticket unavailable."}
                            </h3>
                            <p>
                              {registration.paymentStatus === "INCOMPLETE"
                                ? "Submit your transaction ID to complete your registration."
                                : registration.paymentStatus === "PENDING"
                                  ? "Your ticket will appear here once the organizers verify your payment."
                                  : "Your payment could not be confirmed. Please contact the organizers for help."}
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                  </section>
                );
              })}

              <section className="dashboard-coming">
                <p className="eyebrow">MORE / COMING SOON</p>
                <h2>More dashboard tools are on the way.</h2>
                <p>
                  Team management, schedules, updates, and more will be added
                  here later.
                </p>
              </section>
            </div>
          )}
        </div>
      </main>

      {authOpen && <AuthModal />}
    </>
  );
}

export function EventDashboardPage() {
  return (
    <AuthProvider>
      <DashboardContent />
    </AuthProvider>
  );
}

export default EventDashboardPage;
