const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export async function getNonce(wallet: string) {
  const res = await fetch(`${API_URL}/auth/nonce`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wallet }),
  });

  return res.json();
}

export async function getMessage(wallet: string, nonce: string) {
  const res = await fetch(`${API_URL}/auth/message`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wallet, nonce }),
  });

  return res.json();
}

export async function login(wallet: string, message: string, signature: string) {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wallet, message, signature }),
  });

  return res.json();
}

export function authHeader() {
  const token = localStorage.getItem("token");

  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}