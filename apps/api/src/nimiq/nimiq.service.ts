import { Injectable, Logger } from "@nestjs/common";
import * as nacl from "tweetnacl";
import * as bip39 from "bip39";

const NIMIQ_NETWORK_ID = 24; // mainnet
const LUNA_PER_NIM = 100_000;

// Nimiq base32 alphabet (RFC 4648 + standard)
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function decodeNimiqAddress(addr: string): Uint8Array {
  const clean = addr.replace(/\s/g, "");
  if (!clean.startsWith("NQ") || clean.length < 4) {
    throw new Error("Invalid Nimiq address: must start with NQ");
  }
  // Everything after NQ is base32-encoded address bytes
  const encoded = clean.substring(2);
  let bits = 0;
  let value = 0;
  const result: number[] = [];
  for (const ch of encoded) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error(`Invalid base32 character: ${ch}`);
    value = (value << 5) | idx;
    bits += 5;
    while (bits >= 8) {
      bits -= 8;
      result.push((value >>> bits) & 0xff);
    }
  }
  // The internal address is 20 bytes
  return new Uint8Array(result.slice(0, 20));
}

function encodeNimiqAddress(bytes20: Uint8Array): string {
  // Convert 20-byte address to Nimiq user-friendly format
  // Encode the full 20 bytes as base32
  let num = BigInt("0x" + Buffer.from(bytes20).toString("hex"));
  const base = BigInt(32);
  let encoded = "";
  while (num > 0n) {
    encoded = BASE32_ALPHABET[Number(num % base)] + encoded;
    num = num / base;
  }
  // Pad to 32 chars (20 bytes * 8 / 5 = 32)
  while (encoded.length < 32) encoded = "A" + encoded;
  return "NQ" + encoded;
}

function deriveKeyPairFromMnemonic(mnemonic: string) {
  const seed = bip39.mnemonicToSeedSync(mnemonic);
  // Nimiq uses first 32 bytes of BIP39 seed as ed25519 private key seed
  const keyPair = nacl.sign.keyPair.fromSeed(seed.slice(0, 32));
  return keyPair;
}

function writeUint8(buf: number[], val: number) {
  buf.push(val & 0xff);
}

function writeUint32LE(buf: number[], val: number) {
  buf.push(val & 0xff);
  buf.push((val >>> 8) & 0xff);
  buf.push((val >>> 16) & 0xff);
  buf.push((val >>> 24) & 0xff);
}

function writeUint64LE(buf: number[], val: number) {
  // JavaScript numbers are safe up to 2^53, so this works for typical amounts
  const lo = val & 0xffffffff;
  const hi = Math.floor(val / 0x100000000) & 0xffffffff;
  buf.push(lo & 0xff);
  buf.push((lo >>> 8) & 0xff);
  buf.push((lo >>> 16) & 0xff);
  buf.push((lo >>> 24) & 0xff);
  buf.push(hi & 0xff);
  buf.push((hi >>> 8) & 0xff);
  buf.push((hi >>> 16) & 0xff);
  buf.push((hi >>> 24) & 0xff);
}

function writeBytes(buf: number[], bytes: Uint8Array) {
  for (let i = 0; i < bytes.length; i++) buf.push(bytes[i]);
}

function buildBasicTransaction(
  recipientAddr: Uint8Array,
  valueLuna: number,
  feeLuna: number,
  validityHeight: number,
  networkId: number,
  senderPubKey: Uint8Array,
  signature: Uint8Array
): Uint8Array {
  // Nimiq BasicTransaction format:
  // senderPubKey (32) | recipient (20) | value (8) | fee (8) |
  // validityStartHeight (4) | networkId (1) | signature (64)
  const buf: number[] = [];
  writeBytes(buf, senderPubKey);     // 32 bytes
  writeBytes(buf, recipientAddr);    // 20 bytes
  writeUint64LE(buf, valueLuna);     // 8 bytes
  writeUint64LE(buf, feeLuna);       // 8 bytes
  writeUint32LE(buf, validityHeight);// 4 bytes
  writeUint8(buf, networkId);        // 1 byte
  writeBytes(buf, signature);        // 64 bytes
  return new Uint8Array(buf);
}

function getTransactionContent(
  recipientAddr: Uint8Array,
  valueLuna: number,
  feeLuna: number,
  validityHeight: number,
  networkId: number,
  senderPubKey: Uint8Array,
): Uint8Array {
  // Content without signature (what gets signed)
  const buf: number[] = [];
  writeBytes(buf, senderPubKey);      // 32 bytes
  writeBytes(buf, recipientAddr);     // 20 bytes
  writeUint64LE(buf, valueLuna);      // 8 bytes
  writeUint64LE(buf, feeLuna);        // 8 bytes
  writeUint32LE(buf, validityHeight); // 4 bytes
  writeUint8(buf, networkId);         // 1 byte
  return new Uint8Array(buf);
}

interface RpcAccount {
  address: string;
  balance: number;
  nonce: number;
  type: string;
}

@Injectable()
export class NimiqService {
  private readonly logger = new Logger(NimiqService.name);
  private readonly rpcUrl: string;
  private readonly mnemonic: string;
  private keyPair: nacl.SignKeyPair | null = null;

  constructor() {
    this.rpcUrl = process.env.NIMIQ_RPC_URL || "https://rpc.nimiq.com";
    this.mnemonic = process.env.PLATFORM_WALLET_MNEMONIC || "";

    if (this.mnemonic) {
      this.keyPair = deriveKeyPairFromMnemonic(this.mnemonic);
      this.logger.log("Nimiq keypair derived from mnemonic");
    } else {
      this.logger.warn("PLATFORM_WALLET_MNEMONIC not set - auto-unstake disabled");
    }
  }

  get isReady(): boolean {
    return !!this.keyPair && !!this.rpcUrl;
  }

  /**
   * Query account info from Nimiq RPC
   */
  async getAccountInfo(address: string): Promise<RpcAccount> {
    const res = await fetch(this.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccount",
        params: [address],
      }),
    });
    const data = await res.json();
    if (data.error) throw new Error(`RPC error: ${data.error.message}`);
    return data.result;
  }

  /**
   * Get current block height
   */
  async getCurrentHeight(): Promise<number> {
    const res = await fetch(this.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getBlockNumber",
        params: [],
      }),
    });
    const data = await res.json();
    if (data.error) throw new Error(`RPC error: ${data.error.message}`);
    return typeof data.result === "number" ? data.result : parseInt(data.result);
  }

  /**
   * Broadcast a raw signed transaction
   */
  async broadcastRawTx(hexTx: string): Promise<string> {
    const res = await fetch(this.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "sendRawTransaction",
        params: [hexTx],
      }),
    });
    const data = await res.json();
    if (data.error) throw new Error(`Broadcast failed: ${data.error.message}`);
    return data.result;
  }

  /**
   * Send NIM from platform wallet to recipient
   * @param recipientAddress - Nimiq address string (e.g. "NQ...")
   * @param amountNim - Amount in NIM (will be converted to Luna)
   * @returns transaction hash
   */
  async sendNim(recipientAddress: string, amountNim: number): Promise<string> {
    if (!this.isReady) {
      throw new Error("Nimiq service not configured: missing mnemonic or RPC URL");
    }

    const amountLuna = Math.floor(amountNim * LUNA_PER_NIM);
    const feeLuna = 1; // minimal fee (0.00001 NIM)

    // Platform wallet address (the sender)
    const platformWallet = "NQ27 9CG2 XP33 N5NH 29EP 2YUS LMKV 3EM0 R4DJ";

    // Get sender account info (nonce) and current height
    const [senderAccount, currentHeight] = await Promise.all([
      this.getAccountInfo(platformWallet),
      this.getCurrentHeight(),
    ]);

    this.logger.log(
      `Sending ${amountNim} NIM from ${platformWallet} to ${recipientAddress} ` +
      `(nonce: ${senderAccount.nonce}, height: ${currentHeight})`
    );

    // Decode recipient address to 20 bytes
    const recipientBytes = decodeNimiqAddress(recipientAddress);

    // Build the content to sign (without signature)
    const content = getTransactionContent(
      recipientBytes,
      amountLuna,
      feeLuna,
      currentHeight + 1, // validity starts at next block
      NIMIQ_NETWORK_ID,
      this.keyPair!.publicKey,
    );

    // Sign the content
    const signature = nacl.sign.detached(content, this.keyPair!.secretKey);

    // Build the full transaction
    const rawTx = buildBasicTransaction(
      recipientBytes,
      amountLuna,
      feeLuna,
      currentHeight + 1,
      NIMIQ_NETWORK_ID,
      this.keyPair!.publicKey,
      signature,
    );

    // Convert to hex and broadcast
    const hexTx = Buffer.from(rawTx).toString("hex");
    this.logger.log(`Broadcasting raw tx (${rawTx.length} bytes)`);

    const txHash = await this.broadcastRawTx(hexTx);
    this.logger.log(`Transaction sent: ${txHash}`);
    return txHash;
  }

  /**
   * Get platform wallet balance in NIM
   */
  async getPlatformBalance(): Promise<number> {
    const platformWallet = "NQ27 9CG2 XP33 N5NH 29EP 2YUS LMKV 3EM0 R4DJ";
    const account = await this.getAccountInfo(platformWallet);
    return account.balance / LUNA_PER_NIM;
  }
}
