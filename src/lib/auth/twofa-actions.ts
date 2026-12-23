"use server";

import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { requireUser } from "./session";
import {
  generateTotpSecret,
  totpAuthUrl,
  verifyTotp,
  enableTwoFactor,
  disableTwoFactor,
  regenerateBackupCodes,
} from "./totp";
import { isVerifiedHuman } from "@/lib/security/botid";
import { consumeValue, putValue, readValue, takeWithin } from "@/lib/counters";
import { decryptSecret, encryptSecret } from "./crypto";

const SETUP_TTL = 10 * 60;

export interface SetupData {
  secret: string;
  otpauthUrl: string;
  qrDataUrl: string;
}

/** Begin 2FA enrollment: generate a secret + QR and stash it (encrypted) for a few minutes. */
export async function startTwoFactorSetupAction(): Promise<SetupData> {
  const user = await requireUser();
  const secret = generateTotpSecret();
  const otpauthUrl = totpAuthUrl(user.email, secret);
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 220 });
  await putValue(`2fa-setup:${user.id}`, encryptSecret(secret), SETUP_TTL);
  return { secret, otpauthUrl, qrDataUrl };
}

export type TwoFaResult =
  | { ok: true; backupCodes?: string[] }
  | { ok: false; error: string };

/** Confirm enrollment with a valid TOTP code → enable 2FA + return backup codes. */
export async function confirmTwoFactorSetupAction(code: string): Promise<TwoFaResult> {
  if (!(await isVerifiedHuman())) {
    return { ok: false, error: "Automated request blocked. Please try again." };
  }
  const user = await requireUser();
  const attempt = await takeWithin(`2fa-user:${user.id}`, 10, 60 * 60);
  if (!attempt.ok) return { ok: false, error: "Too many attempts. Try again later." };
  const stored = await readValue(`2fa-setup:${user.id}`);
  if (!stored) return { ok: false, error: "Setup expired. Start again." };
  const secret = decryptSecret(stored);

  const valid = await verifyTotp(secret, code.replace(/\s/g, ""));
  if (!valid) return { ok: false, error: "Invalid code. Try again." };

  const backupCodes = await enableTwoFactor(user.id, secret);
  await consumeValue(`2fa-setup:${user.id}`);
  revalidatePath("/dashboard/security");
  return { ok: true, backupCodes };
}

export async function disableTwoFactorAction(): Promise<TwoFaResult> {
  const user = await requireUser();
  await disableTwoFactor(user.id);
  revalidatePath("/dashboard/security");
  return { ok: true };
}

export async function regenerateBackupCodesAction(): Promise<TwoFaResult> {
  const user = await requireUser();
  const backupCodes = await regenerateBackupCodes(user.id);
  revalidatePath("/dashboard/security");
  return { ok: true, backupCodes };
}
