import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css"
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { AuthProvider } from "@/lib/auth-context";
import "react-phone-number-input/style.css";
import { getProfile } from "@/lib/get_profile";
import { cookies } from "next/headers";
import { CURRENCY_COOKIE, DEFAULT_CURRENCY, getRates, isCurrencyCode } from "@/lib/currency";
import { CurrencyProvider } from "@/components/currency/currency";

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Golobe Booking Website",
  description:
    "Travel Guide and booking website for Golobe developed using a full-stack framework, featuring Next.js, Typescript, Prisma ORM, PostgreSQL, REST API, OAuth, NextAuth, Tailwind CSS, Zod, React Hook Form, Stripe payment, Cloudinary, Context API, Ant Design, and optimized for SEO.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
    const [session, cookieStore, rates] = await Promise.all([
      getServerSession(authOptions),
      cookies(),
      getRates(),
    ]);
    const profile = session?.user?.id
      ? await getProfile(session.user.id)
      : null;
    const saved = cookieStore.get(CURRENCY_COOKIE)?.value;
    const initial = isCurrencyCode(saved) ? saved : DEFAULT_CURRENCY;;
  return (
    <html lang="en">
      <body className={`${montserrat.variable}  antialiased min-h-screen`}>
        <AntdRegistry>
          <AuthProvider session={session} profile={profile}>
            <CurrencyProvider initial={initial} rates={rates}>
              {children}
            </CurrencyProvider>
          </AuthProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
