import { prisma } from "./prisma";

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
};

export async function getProfile(userId: string): Promise<Profile | null> {
  const u = await prisma.user.findUnique({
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
    },
  });
  if (!u) return null;

  const { password, dateOfBirth, ...rest } = u;
  return {
    ...rest,
    dateOfBirth: dateOfBirth?.toISOString().slice(0, 10) ?? null,
    hasPassword: !!password, // never send the hash to the client
  };
}
