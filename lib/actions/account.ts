"use server";

import { z } from "zod";
import bcrypt from "bcrypt";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "../auth";
import { prisma } from "../prisma";
import { FIELD_SCHEMAS } from "../zod_schema";
import { Prisma } from "@/app/generated/prisma/client";

export type ActionResult = { ok: true } | { ok: false; error: string };

export type EditableField = keyof typeof FIELD_SCHEMAS;

const MAX_EXTRA_EMAILS = 5;

async function getUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.id ?? null;
}

export async function updateProfileField(
  field: EditableField,
  value: string,
): Promise<ActionResult> {
  const userId = await getUserId();
  if (!userId) return { ok: false, error: "Please sign in again." };

  // Whitelist: the client can't pick arbitrary columns
  if (!Object.hasOwn(FIELD_SCHEMAS, field)) {
    return { ok: false, error: "Invalid field." };
  }

  const parsed = FIELD_SCHEMAS[field].safeParse(value);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }
  const clean = parsed.data;

  try {
    switch (field) {
      case "name":
        await prisma.user.update({
          where: { id: userId },
          data: { name: clean },
        });
        break;
      case "phoneNo":
        await prisma.user.update({
          where: { id: userId },
          data: { phoneNo: clean },
        });
        break;
      case "address":
        await prisma.user.update({
          where: { id: userId },
          data: { address: clean },
        });
        break;
      case "dateOfBirth":
        await prisma.user.update({
          where: { id: userId },
          data: { dateOfBirth: new Date(clean) },
        });
        break;
    }
  } catch (e) {
    console.error("updateProfileField failed", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function changePassword(
  current: string,
  next: string,
): Promise<ActionResult> {
  const userId = await getUserId();
  if (!userId) return { ok: false, error: "Please sign in again." };

  if (next.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters." };
  }
  if (next.length > 72) {
    // bcrypt ignores everything after 72 bytes
    return { ok: false, error: "Password is too long." };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { password: true },
  });
  if (!user) return { ok: false, error: "User not found." };

  // Credentials users must prove they know the current password.
  // Google-only users (no password yet) are just setting one.
  if (user.password) {
    const match = await bcrypt.compare(current, user.password);
    if (!match) return { ok: false, error: "Current password is incorrect." };
  }

  try {
    await prisma.user.update({
      where: { id: userId },
      data: { password: await bcrypt.hash(next, 12) },
    });
  } catch (e) {
    console.error("changePassword failed", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function changeEmail(
  newEmail: string,
  password: string,
): Promise<ActionResult> {
  const userId = await getUserId();
  if (!userId) return { ok: false, error: "Please sign in again." };

  const parsed = z.string().trim().toLowerCase().email().safeParse(newEmail);
  if (!parsed.success) return { ok: false, error: "Enter a valid email." };

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { password: true },
  });
  if (!user?.password) {
    return { ok: false, error: "Set a password first to change your email." };
  }
  if (!(await bcrypt.compare(password, user.password))) {
    return { ok: false, error: "Password is incorrect." };
  }

  const taken = await prisma.user.findUnique({
    where: { email: parsed.data },
    select: { id: true },
  });
  if (taken) return { ok: false, error: "That email is already in use." };

  try {
    await prisma.user.update({
      where: { id: userId },
      data: { email: parsed.data, emailVerified: null },
    });
  } catch (e) {
    console.error("changeEmail failed", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function addEmail(rawEmail: string): Promise<ActionResult> {
  const userId = await getUserId();
  if (!userId) return { ok: false, error: "Please sign in again." };

  const parsed = z.email().safeParse(rawEmail.trim().toLowerCase());
  if (!parsed.success) return { ok: false, error: "Enter a valid email." };
  const email = parsed.data;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  if (!user) return { ok: false, error: "User not found." };

  if (email === user.email.toLowerCase()) {
    return { ok: false, error: "That is already your primary email." };
  }

  const [count, takenByUser] = await Promise.all([
    prisma.userEmail.count({ where: { userId } }),
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
  ]);

  if (count >= MAX_EXTRA_EMAILS) {
    return {
      ok: false,
      error: `You can add up to ${MAX_EXTRA_EMAILS} extra emails.`,
    };
  }
  if (takenByUser) {
    return { ok: false, error: "That email is already in use." };
  }

  try {
    await prisma.userEmail.create({ data: { userId, email } });
  } catch (e) {
    // unique constraint on UserEmail.email: someone else added it first
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return { ok: false, error: "That email is already in use." };
    }
    console.error("addEmail failed", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }

  // TODO: send a verification email and set `verified` when confirmed
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeEmail(id: string): Promise<ActionResult> {
  const userId = await getUserId();
  if (!userId) return { ok: false, error: "Please sign in again." };

  try {
    // scoped by userId so nobody can delete another user's email
    await prisma.userEmail.deleteMany({ where: { id, userId } });
  } catch (e) {
    console.error("removeEmail failed", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
