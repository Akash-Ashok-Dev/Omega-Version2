export type AmbassadorProfile = {
  id: string;
  code: string;
  name: string;
  mobileNumber: string;
  mail: string;
  department: string;
  college: string;
  createdAt?: string;
};

export type AmbassadorTeam = {
  id: string;
  teamName: string;
  name: string;
  eventTitle: string;
  passTitle: string;
  paymentStatus: "PENDING" | "SUCCESS" | "FAILED";
  createdAt: string;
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
  stats: {
    total: number;
    success: number;
    pending: number;
    failed: number;
  };
  teams: AmbassadorTeam[];
  leaderboard: AmbassadorLeaderboardEntry[];
};

export const AMBASSADOR_CODE_PATTERN = /^[A-Z0-9]{8}$/;

export function normalizeAmbassadorCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}
