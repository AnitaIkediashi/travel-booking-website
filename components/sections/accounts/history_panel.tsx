import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getFlightHistory, getStayHistory } from "@/lib/get_history";
import {
  HistoryType,
  HistoryWhen,
  VALID_HISTORY_WHEN,
} from "@/types/account_type";
import { FlightCard, StayCard } from "./history_cards";
import { FlightIcon } from "@/components/icons/flight";
import { BedIcon } from "@/components/icons/bed";

const TABS: { id: HistoryType; label: string; icon: React.ReactNode }[] = [
  { id: "flights", label: "Flights", icon: <FlightIcon/> },
  { id: "stays", label: "Stays", icon: <BedIcon/> },
];

const WHEN_LABELS: Record<HistoryWhen, string> = {
  upcoming: "Upcoming",
  past: "Past",
};

const hrefFor = (type: HistoryType, when: HistoryWhen) =>
  `/account-flow?tab=history&type=${type}&when=${when}`;

export const HistoryPanel = async ({
  type,
  when,
}: {
  type: HistoryType;
  when: HistoryWhen;
}) => {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return null;

  const flights =
    type === "flights" ? await getFlightHistory(userId, when) : [];
  const stays = type === "stays" ? await getStayHistory(userId, when) : [];
  const isEmpty =
    type === "flights" ? flights.length === 0 : stays.length === 0;

  return (
    <div className="md:pb-[120px] sm:pb-16 pb-10">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-bold md:text-[32px] sm:text-2xl text-xl">
          Tickets/Bookings
        </h3>

        <details className="relative text-sm">
          <summary className="cursor-pointer list-none font-semibold">
            {WHEN_LABELS[when]} ▾
          </summary>
          <ul className="absolute right-0 z-10 mt-2 w-32 rounded-sm bg-white shadow-light">
            {VALID_HISTORY_WHEN.map((w) => (
              <li key={w}>
                <Link
                  href={hrefFor(type, w)}
                  className="block px-4 py-2 hover:bg-mint-green-100"
                >
                  {WHEN_LABELS[w]}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      </div>

      <nav className="mb-6 flex rounded-sm bg-white shadow-light">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={hrefFor(t.id, when)}
            className={`flex-1 px-6 py-7 text-sm md:text-base font-semibold border-b-4 inline-flex item-center ${
              t.id === type ? "border-mint-green-100" : "border-transparent"
            }`}
          >
            <span>{t.icon}</span>
            <span className="ml-2">{t.label}</span>
          </Link>
        ))}
      </nav>

      {isEmpty ? (
        <p className="py-10 text-center text-sm opacity-75">
          No {WHEN_LABELS[when].toLowerCase()} {type} yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-y-4">
          {type === "flights"
            ? flights.map((b) => <FlightCard key={b.id} booking={b} />)
            : stays.map((b) => <StayCard key={b.id} booking={b} />)}
        </ul>
      )}
    </div>
  );
};
