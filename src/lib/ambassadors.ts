export type AmbassadorProfile = {
  id: string;
  code: string;
  name: string;
  mobileNumber: string;
  mail: string;
  department: string;
  college: string;
  yearOfStudy: string;
  createdAt?: string;
};

export type AmbassadorTeam = {
  id: string;
  teamName: string;
  name: string;
  college?: string;
  eventTitle: string;
  passTitle: string;
  paymentStatus: "INCOMPLETE" | "PENDING" | "SUCCESS" | "FAILED";
  createdAt: string;
  counted?: boolean;
};

export type AmbassadorLeaderboardEntry = {
  rank: number;
  id: string;
  name: string;
  department: string;
  college: string;
  code: string;
  teamCount: number;
  isYou: boolean;
};

export type AmbassadorDashboard = {
  ambassador: AmbassadorProfile | null;
  rules?: string[];
  minTeams?: number;
  stats: {
    total: number;
    success: number;
    pending: number;
    incomplete: number;
    failed: number;
    eligible?: boolean;
  };
  teams: AmbassadorTeam[];
  leaderboard: AmbassadorLeaderboardEntry[];
};

export const AMBASSADOR_CODE_PATTERN = /^[A-Z0-9]{8}$/;
export const AMBASSADOR_MIN_TEAMS = 5;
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

export function normalizeAmbassadorCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}
