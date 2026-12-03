import { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    coverImage?: string | null;
  }
  interface Session {
    user: {
      id: string;
      coverImage?: string | null;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    coverImage?: string | null;
  }
}
