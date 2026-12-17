"use client";

import { useLinkStatus } from "next/link";

export const LinkArrow = () => {
  const { pending } = useLinkStatus();

  return pending ? (
    <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
  ) : (
    <span>›</span>
  );
};
