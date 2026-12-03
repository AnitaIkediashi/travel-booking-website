"use client";

import { SessionProvider, useSession } from "next-auth/react";
import { Session } from "next-auth";
import { createContext, useContext } from "react";
import type { Profile } from "@/lib/get_profile";

const ProfileContext = createContext<Profile | null>(null);

export function AuthProvider({
  children,
  session,
  profile,
}: {
  children: React.ReactNode;
  session: Session | null;
  profile: Profile | null;
}) {
  return (
    <SessionProvider session={session}>
      <ProfileContext.Provider value={profile}>
        {children}
      </ProfileContext.Provider>
    </SessionProvider>
  );
}

// Use this hook in any client component that needs the current user
export function useCurrentUser() {
  const { data: session, status } = useSession();
  const profile = useContext(ProfileContext);

  // The session decides who is signed in; the profile supplies the details.
  // The id check stops a stale profile showing after a sign-out/sign-in.
  const user =
    status === "authenticated" && profile && profile.id === session?.user?.id
      ? profile
      : null;

  return {
    user,
    userId: session?.user?.id ?? null,
    isAuthenticated: status === "authenticated",
    isLoading: status === "loading",
  };
}
