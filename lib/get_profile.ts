import { prisma } from "./prisma";

export type ExtraEmail = { id: string; email: string; verified: boolean };

export type Profile = {
  id: string;
  name: string | null;
  email: string;
  phoneNo: string | null;
  address: string | null;
  dateOfBirth: string | null; // "YYYY-MM-DD"
  image: string | null;
  coverImage: string | null;
  hasPassword: boolean;
  emails: ExtraEmail[];
};

export async function getProfile(userId: string): Promise<Profile | null> {
  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      phoneNo: true,
      address: true,
      dateOfBirth: true,
      image: true,
      coverImage: true,
      password: true,
      emails: {
        select: { id: true, email: true, verified: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!dbUser) return null;

  const { dateOfBirth, ...rest } = dbUser;
  return {
    ...rest,
    dateOfBirth: dateOfBirth?.toISOString().slice(0, 10) ?? null,
    hasPassword: Boolean(dbUser.password),
    emails: dbUser.emails,
  };
}
