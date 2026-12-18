"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  CURRENCIES,
  CURRENCY_COOKIE,
  formatPrice,
  type CurrencyCode,
  type Rates,
} from "@/lib/currency";
import Image from "next/image";

type Ctx = {
  currency: CurrencyCode;
  setCurrency: (code: CurrencyCode) => void;
  format: (usd: number) => string;
};

const CurrencyContext = createContext<Ctx | null>(null);

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error("useCurrency must be used inside CurrencyProvider");
  return ctx;
}

export function CurrencyProvider({
  initial,
  rates,
  children,
}: {
  initial: CurrencyCode;
  rates: Rates | null;
  children: ReactNode;
}) {
  const [currency, setState] = useState<CurrencyCode>(initial);
  const router = useRouter();

  const setCurrency = (code: CurrencyCode) => {
    setState(code);
    document.cookie = `${CURRENCY_COOKIE}=${code}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };

  const format = (usd: number) => formatPrice(usd, currency, rates);

  return (
    <CurrencyContext.Provider value={{ currency, setCurrency, format }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function Price({
  amount,
  className,
}: {
  amount: number;
  className?: string;
}) {
  return <p className={className}>{useCurrency().format(amount)}</p>;
}

function Flag({ code }: { code: string }) {
  return (
    <Image
      src={`https://flagcdn.com/w40/${code}.png`}
      alt=""
      className="h-4 w-6 rounded-sm object-cover"
      width={24}
      height={16}
    />
  );
}

export function CurrencySelector() {
  const { currency, setCurrency } = useCurrency();
  const [open, setOpen] = useState(false);
  const active = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0];

  return (
    <div
      className="relative"
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      onBlur={(e) =>
        !e.currentTarget.contains(e.relatedTarget) && setOpen(false)
      }
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium hover:bg-black/5"
      >
        <Flag code={active.flag} />
        {active.code}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border bg-white p-2 text-gray-900 shadow-lg">
          <ul className="max-h-80 overflow-y-auto">
            {CURRENCIES.map((c) => (
              <li key={c.code}>
                <button
                  type="button"
                  aria-pressed={c.code === currency}
                  onClick={() => {
                    setCurrency(c.code);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-gray-100 aria-pressed:bg-blue-50 aria-pressed:text-blue-700"
                >
                  <Flag code={c.flag} />
                  <span className="flex-1">{c.name}</span>
                  <span className="text-gray-500">{c.code}</span>
                </button>
              </li>
            ))}
          </ul>
          <a
            href="https://www.exchangerate-api.com"
            target="_blank"
            rel="noreferrer"
            className="block px-3 pt-2 text-xs text-gray-500"
          >
            Rates by Exchange Rate API
          </a>
        </div>
      )}
    </div>
  );
}
