"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { describeRequest } from "./device";
import {
  registerUser,
  loginUser,
  logout,
  completeTwoFactorLogin,
  resolveTwoFactorChallenge,
  AuthFailure,
} from "./service";
import { verifyTotpForUser, consumeBackupCode } from "./totp";
import { sendVerificationEmail, sendPasswordResetEmail, resetPassword } from "./email";
import { EmailDeliveryError } from "./email-delivery";
import { getCurrentUser } from "./session";
import { isVerifiedHuman } from "@/lib/security/botid";
import {
  allowLogin,
  allowRegister,
  allowResetEmail,
  allowResetFromIp,
  allowTwoFactorAttempt,
  allowVerificationEmail,
} from "./rate-limits";

/** Shared bot-rejection result for the form actions below. */
const BOT_BLOCKED: ActionState = {
  status: "error",
  message: "Automated request blocked. Please try again.",
};

const TOO_MANY: ActionState = {
  status: "error",
  message: "Too many attempts. Try again later.",
};

export type ActionState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "twofa"; challengeId: string }
  | { status: "success" };

async function ctx() {
  return describeRequest(await headers());
}

const registerSchema = z.object({
  name: z.string().trim().max(120).optional(),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export async function registerAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!(await isVerifiedHuman())) return BOT_BLOCKED;
  const c = await ctx();
  if (!(await allowRegister(c.ip))) return TOO_MANY;

  const parsed = registerSchema.safeParse({
    name: formData.get("name") || undefined,
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  try {
    const user = await registerUser(parsed.data, c);
    await sendVerificationEmail(user.id, user.email);
    return { status: "success" };
  } catch (e) {
    if (e instanceof AuthFailure && e.code === "email_taken") {
      return { status: "error", message: "An account with this email already exists." };
    }
    if (e instanceof EmailDeliveryError) {
      console.error("Verification email delivery failed", {
        code: e.code,
        message: e.message,
        details: e.details,
      });
      return {
        status: "error",
        message:
          "Your account was created, but we couldn't send the verification email. Sign in and try Resend verification email.",
      };
    }
    return { status: "error", message: "Something went wrong. Please try again." };
  }
}

const loginSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

export async function loginAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!(await isVerifiedHuman())) return BOT_BLOCKED;
  const c = await ctx();

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const attempt = await allowLogin(c.ip, parsed.data.email);
  if (!attempt.ok) return TOO_MANY;

  try {
    const result = await loginUser(parsed.data, c);
    await attempt.succeeded();
    if (result.ok) return { status: "success" };
    return { status: "twofa", challengeId: result.challengeId };
  } catch {
    return { status: "error", message: "Invalid email or password." };
  }
}

const twoFaSchema = z.object({
  challengeId: z.string().min(1),
  code: z.string().trim().min(6).max(12),
});

export async function verifyLoginTwoFactorAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!(await isVerifiedHuman())) return BOT_BLOCKED;
  const c = await ctx();

  const parsed = twoFaSchema.safeParse({
    challengeId: formData.get("challengeId"),
    code: formData.get("code"),
  });
  if (!parsed.success) return { status: "error", message: "Enter the 6-digit code." };

  const userId = await resolveTwoFactorChallenge(parsed.data.challengeId);
  if (!userId) return { status: "error", message: "This login attempt expired. Start again." };
  if (!(await allowTwoFactorAttempt(c.ip, parsed.data.challengeId, userId))) return TOO_MANY;

  const code = parsed.data.code.replace(/\s/g, "");
  const valid =
    (await verifyTotpForUser(userId, code)) || (await consumeBackupCode(userId, code));
  if (!valid) return { status: "error", message: "Invalid code. Try again." };

  const done = await completeTwoFactorLogin(parsed.data.challengeId, c);
  if (!done) return { status: "error", message: "This login attempt expired. Start again." };
  return { status: "success" };
}

export async function logoutAction() {
  const user = await getCurrentUser();
  await logout(user?.sessionId);
}

// ---------------------------------------------------------------------------
// Password reset + email verification
// ---------------------------------------------------------------------------
export async function requestPasswordResetAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!(await isVerifiedHuman())) return BOT_BLOCKED;
  const c = await ctx();
  if (!(await allowResetFromIp(c.ip))) return TOO_MANY;

  const email = z.string().email().safeParse(formData.get("email"));
  if (!email.success) return { status: "error", message: "Enter a valid email." };

  // Over the per-address limit we still report success: saying otherwise would
  // reveal that someone has been asking about this address.
  if (!(await allowResetEmail(email.data))) return { status: "success" };

  try {
    await sendPasswordResetEmail(email.data);
  } catch (e) {
    if (e instanceof EmailDeliveryError) {
      console.error("Password reset email delivery failed", {
        code: e.code,
        message: e.message,
        details: e.details,
      });
      return {
        status: "error",
        message: "We couldn't send the reset email. Try again in a few minutes.",
      };
    }
    throw e;
  }
  // Always report success to avoid user enumeration.
  return { status: "success" };
}

const performResetSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export async function performPasswordResetAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!(await isVerifiedHuman())) return BOT_BLOCKED;
  const c = await ctx();
  if (!(await allowResetFromIp(c.ip))) return TOO_MANY;

  const parsed = performResetSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const ok = await resetPassword(parsed.data.token, parsed.data.password);
  if (!ok) return { status: "error", message: "This reset link is invalid or expired." };
  return { status: "success" };
}

export async function resendVerificationAction(): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "You must be signed in." };
  if (user.emailVerified) return { status: "success" };
  if (!(await allowVerificationEmail((await ctx()).ip, user.id))) {
    return { status: "error", message: "Please wait before requesting another email." };
  }
  try {
    await sendVerificationEmail(user.id, user.email);
  } catch (e) {
    if (e instanceof EmailDeliveryError) {
      console.error("Verification email resend failed", {
        code: e.code,
        message: e.message,
        details: e.details,
      });
      return {
        status: "error",
        message: "We couldn't send the verification email. Try again in a few minutes.",
      };
    }
    throw e;
  }
  return { status: "success" };
}
