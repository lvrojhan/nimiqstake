"use client";

import HubApi from "@nimiq/hub-api";

const HUB_ENDPOINT = "https://hub.nimiq.com";

let hub: HubApi | null = null;

function getHub(): HubApi {
  if (!hub) {
    hub = new HubApi(HUB_ENDPOINT);
  }
  return hub;
}

export async function connectAndSign(message: string): Promise<{ wallet: string; signature: string } | null> {
  if (typeof window === "undefined") return null;

  try {
    const result = await getHub().signMessage({
      appName: "NimiqStake",
      message,
    });

    if (!result?.signer || !result?.signature) return null;

    const sigBytes = result.signature;
    const signature = Array.from(sigBytes instanceof Uint8Array ? sigBytes : new Uint8Array(sigBytes))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    return {
      wallet: result.signer,
      signature,
    };
  } catch (e) {
    console.error("Wallet connect/sign failed:", e);
    return null;
  }
}

export interface TxProof {
  hash: string;
  sender: string;
  recipient: string;
  value: number;
}

export async function stakeTransaction(recipient: string, value: number): Promise<TxProof> {
  if (typeof window === "undefined") throw new Error("Not in browser");

  const result = await getHub().checkout({
    appName: "NimiqStake",
    recipient,
    value: value * 100000,
  });

  if (!result?.hash || !result?.raw) {
    throw new Error("Transaction was cancelled or failed");
  }

  return {
    hash: result.hash,
    sender: result.raw.sender,
    recipient: result.raw.recipient,
    value: result.raw.value,
  };
}
