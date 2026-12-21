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
export const AMBASSADOR_MIN_TEAMS = 6;
export const AMBASSADOR_PRIZE_POOL = "₹6,000";

export const AMBASSADOR_RULES = [
  `Prize pool of ${AMBASSADOR_PRIZE_POOL} for campus ambassadors.`,
  "Register more than 5 teams to be eligible for ambassador rewards/recognition.",
  "If you are from MEC (Model Engineering College), only teams registered from outside MEC will be counted.",
  "Teams from MEC (Model Engineering College, including similar name formats) will not be counted toward an ambassador's total, even if they submit the ambassador code.",
  "The decision of the organizing team is final and binding on all participants, and no correspondence or appeals will be entertained.",
];

export function normalizeAmbassadorCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}
