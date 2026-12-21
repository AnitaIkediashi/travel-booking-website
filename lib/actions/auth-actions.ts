"use server";

import crypto, { createHmac, randomInt, timingSafeEqual } from "crypto";
import bcrypt from "bcrypt";
import { prisma } from "../prisma";
import { z } from "zod";
import { ResetPasswordEmail } from "@/components/emails/reset_password_email";
import { signUpSchema } from "../zod_schema";
import { resend } from "../resend";
import { headers } from "next/headers";
import { rateLimit } from "../rate_limit";

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const RATE_WINDOW_MS = 15 * 60 * 1000;

const generateOtp = () => randomInt(0, 1_000_000).toString().padStart(6, "0");

const hashToken = (value: string) =>
  createHmac("sha256", process.env.AUTH_SECRET!).update(value).digest("hex");

// Tied to the email, so a code is useless for any other account
const hashOtp = (email: string, otp: string) =>
  hashToken(`${email.toLowerCase()}:${otp}`);

const sameHash = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));


async function clientIp() {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "unknown";
}

export async function signUpUser(rawData: unknown) {
  const validated = signUpSchema.safeParse(rawData);

  if (!validated.success) {
    return {
      success: false,
      errors: z.treeifyError(validated.error),
    };
  }

  const { firstName, lastName, email, phoneNo, password } = validated.data;

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    return {
      success: false,
      message: "An account with this email already exists",
    };
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  await prisma.user.create({
    data: {
      name: `${firstName} ${lastName}`,
      email,
      phoneNo,
      password: hashedPassword,
    },
  });

  return { success: true };
}

// forgot password
export async function forgotPassword(email: string) {
  const genericResponse = {
    success: true,
    message: "If that email exists, a reset code has been sent.",
  };

   const ip = await clientIp();
   if (
     !rateLimit(`forgot:email:${email}`, 5, RATE_WINDOW_MS).allowed ||
     !rateLimit(`forgot:ip:${ip}`, 20, RATE_WINDOW_MS).allowed
   ) {
     return {
       success: false,
       message: "Too many requests. Please try again later.",
     };
   }

  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || !user.password) return genericResponse;

  await prisma.otpToken.deleteMany({
    where: { email, used: false },
  });

  const rawOtp = generateOtp();
  const hashedOtp = hashOtp(email, rawOtp); 
  const expires = new Date(Date.now() + OTP_TTL_MS);

  await prisma.otpToken.create({
    data: {
      email,
      otp: hashedOtp,
      expires,
    },
  });

  try {
    const { data, error } = await resend.emails.send({
      // from: "onboarding@resend.dev",
      from: "delivered@golobe-booking-website.indevs.in",
      to: email,
      subject: "Your password reset code",
      react: ResetPasswordEmail({ rawOtp }),
    });

    if (error) {
      console.error("Email send failed:", error);
      // Don't expose the real error to the client
      // OTP is already saved in DB so user can retry
      return {
        success: false,
        message: "Failed to send email. Please try again.",
      };
    }

    console.log("Email sent:", data?.id);
  } catch (error) {
    console.error("Unexpected email error:", error);
    return {
      success: false,
      message: "Failed to send email. Please try again.",
    };
  }

  return genericResponse;
}

// ─── Verify OTP 
export async function verifyOtp(email: string, rawOtp: string) {
  const invalid = { valid: false, message: "Invalid code. Please try again." };

  const ip = await clientIp();
  if (
    !rateLimit(`verify:email:${email}`, 10, RATE_WINDOW_MS).allowed ||
    !rateLimit(`verify:ip:${ip}`, 30, RATE_WINDOW_MS).allowed
  ) {
    return { valid: false, message: "Too many attempts. Try again later." };
  }

  // Newest unused code for this email (we no longer search BY the code)
  const record = await prisma.otpToken.findFirst({
    where: { email, used: false },
    orderBy: { expires: "desc" },
  });

  if (!record || record.expires < new Date()) {
    return {
      valid: false,
      message: "This code has expired or is invalid. Request a new one.",
    };
  }
  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    return {
      valid: false,
      message: "Too many wrong attempts. Request a new code.",
    };
  }

  if (!sameHash(record.otp, hashOtp(email, rawOtp))) {
    await prisma.otpToken.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    return invalid;
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!user) return invalid;

  // Use the code exactly once, even if two requests arrive together
  const consumed = await prisma.otpToken.updateMany({
    where: { id: record.id, used: false },
    data: { used: true },
  });
  if (consumed.count === 0) return invalid;

  const resetToken = crypto.randomBytes(32).toString("hex");
  await prisma.passwordResetToken.create({
    data: {
      token: hashToken(resetToken),
      userId: user.id,
      expires: new Date(Date.now() + 10 * 60 * 1000),
    },
  });

  return { valid: true, resetToken };
}

// ─── Reset Password 
const resetSchema = z
  .object({
    token: z.string().min(1),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export async function resetPassword(rawData: unknown) {
  const validated = resetSchema.safeParse(rawData);

  if (!validated.success) {
    return { success: false, errors: z.treeifyError(validated.error) };
  }

  const { token: rawToken, password } = validated.data;
  const hashedToken = hashToken(rawToken);

  const record = await prisma.passwordResetToken.findUnique({
    where: { token: hashedToken },
  });

  if (!record || record.used || record.expires < new Date()) {
    return { success: false, message: "Invalid or expired reset token." };
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { password: hashedPassword },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { used: true },
    }),
  ]);

  return { success: true, message: "Password reset successfully." };
}
