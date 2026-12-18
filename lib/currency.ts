// All prices stay stored in USD. Conversion happens only for display and checkout.
export const BASE_CURRENCY = "USD";
export const DEFAULT_CURRENCY = "NGN";
export const CURRENCY_COOKIE = "currency";

export const CURRENCIES = [
  { code: "NGN", name: "Nigerian Naira", flag: "ng" },
  { code: "USD", name: "US Dollar", flag: "us" },
  { code: "GBP", name: "British Pound", flag: "gb" },
  { code: "EUR", name: "Euro", flag: "eu" },
  { code: "GHS", name: "Ghanaian Cedi", flag: "gh" },
  { code: "KES", name: "Kenyan Shilling", flag: "ke" },
  { code: "ZAR", name: "South African Rand", flag: "za" },
  { code: "AED", name: "UAE Dirham", flag: "ae" },
  { code: "CAD", name: "Canadian Dollar", flag: "ca" },
  { code: "CNY", name: "Chinese Yuan", flag: "cn" },
  { code: "JPY", name: "Japanese Yen", flag: "jp" },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];
export type Rates = Record<string, number>;

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return CURRENCIES.some((c) => c.code === value);
}

// Server side. Next.js caches the response, so the API is hit about twice a day.
export async function getRates(): Promise<Rates | null> {
  try {
    console.log(
      "currency url>>> ",
      `https://open.er-api.com/v6/latest/${BASE_CURRENCY}`,
    );
    
    const res = await fetch(
      `https://open.er-api.com/v6/latest/${BASE_CURRENCY}`,
      {
        next: { revalidate: 43200 },
      },
    );

    if (!res.ok) return null;
    const data: { result: string; rates: Rates } = await res.json();
    return data.result === "success" ? data.rates : null;
  } catch {
    return null;
  }
}

// If rates are unavailable, show the real USD price rather than a wrong one.
export function formatPrice(
  usd: number,
  code: CurrencyCode,
  rates: Rates | null,
) {
  const rate = rates?.[code];
  const currency = rate ? code : BASE_CURRENCY;
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
  }).format(usd * (rate ?? 1));
}
