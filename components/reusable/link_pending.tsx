"use client";

import { useLinkStatus } from "next/link";

export function LinkPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  return (
    <span
      role="status"
      aria-label="Loading"
      className="absolute inset-0 grid place-items-center rounded-lg bg-white/70"
    >
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-mint-green-100 border-t-transparent" />
    </span>
  );
}
