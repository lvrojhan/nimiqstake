import { authHeader } from "./api";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

// =========================
// GET USER PROFILE
// =========================
export async function getMe(wallet: string) {
  const res = await fetch(
    `${API_URL}/user/me?wallet=${wallet}`,
    {
      headers: authHeader(),
    }
  );

  return res.json();
}

// =========================
// LEADERBOARD
// =========================
export async function getLeaderboard() {
  const res = await fetch(
    `${API_URL}/user/leaderboard`
  );

  return res.json();
}