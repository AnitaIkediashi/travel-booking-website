import { cookies } from "next/headers";
import {
  BASE_CURRENCY,
  CURRENCY_COOKIE,
  DEFAULT_CURRENCY,
  getRates,
  isCurrencyCode,
  type Rates,
} from "@/lib/currency";

// Stripe wants amounts in the smallest unit (cents, kobo, pence...).
// These currencies have no smaller unit, so the amount is the whole number.
const ZERO_DECIMAL = new Set(["JPY"]);

export const toMinorUnits = (major: number, currency: string): number =>
  Math.round(major * (ZERO_DECIMAL.has(currency.toUpperCase()) ? 1 : 100));

export type Charge = {
  currency: string; // lower-case, e.g. "ngn"
  amountMinor: number; // e.g. kobo
  fxRate: number; // units of `currency` per 1 unit of the booking currency
};

// Pure maths, easy to unit test. Rates are "units per 1 USD" like lib/currency.ts
export function buildCharge(
  baseCents: number,
  baseCurrency: string,
  targetCurrency: string,
  rates: Rates | null,
): Charge {
  const base = baseCurrency.toUpperCase();
  const target = targetCurrency.toUpperCase();
  const baseMajor = baseCents / 100;

  if (base === target) {
    return {
      currency: target.toLowerCase(),
      amountMinor: toMinorUnits(baseMajor, target),
      fxRate: 1,
    };
  }

  const fromRate = base === BASE_CURRENCY ? 1 : rates?.[base];
  const toRate = target === BASE_CURRENCY ? 1 : rates?.[target];

  // No rate available: charge in the booking's own currency instead of guessing
  if (!fromRate || !toRate) {
    return { currency: base.toLowerCase(), amountMinor: baseCents, fxRate: 1 };
  }

  const fxRate = toRate / fromRate;
  return {
    currency: target.toLowerCase(),
    amountMinor: toMinorUnits(baseMajor * fxRate, target),
    fxRate,
  };
}

// Server only: uses the currency the customer picked in the navbar
export async function chargeFor(
  baseCents: number,
  baseCurrency: string,
): Promise<Charge> {
  const saved = (await cookies()).get(CURRENCY_COOKIE)?.value;
  const target = isCurrencyCode(saved) ? saved : DEFAULT_CURRENCY;
  return buildCharge(baseCents, baseCurrency, target, await getRates());
}
