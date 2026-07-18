import { connectAndSign } from "./nimiq-wallet";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export async function login() {
  // 1. Get nonce
  const nonceRes = await fetch(`${API_URL}/auth/nonce`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!nonceRes.ok) throw new Error("Server not reachable");
  const { nonce } = await nonceRes.json();

  // 2. Sign message (one popup)
  const message = `Sign this message to authenticate with NimiqStake.\n\nNonce: ${nonce}`;
  const result = await connectAndSign(message);
  if (!result) throw new Error("Wallet connection was cancelled");

  // 3. Login
  const loginRes = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wallet: result.wallet, message, signature: result.signature }),
  });

  return await loginRes.json();
}
