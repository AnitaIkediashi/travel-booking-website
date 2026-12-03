"use client";

import { ReactNode } from "react";

export const rowButtonClass =
  "h-12 md:w-[140px] w-full flex items-center justify-center text-xs md:text-sm rounded-sm border border-mint-green-100 hover:bg-mint-green-50 disabled:opacity-60 disabled:cursor-not-allowed";

export const inputClass =
  "h-12 w-full border border-mint-green-100 rounded-sm px-3 outline-none focus:border-blackish-green";

type Props = {
  label: string;
  children: ReactNode; // the value, or the edit form
  actions: ReactNode; // the buttons on the right
};

export const FieldRow = ({ label, children, actions }: Props) => (
  <div className="flex md:items-center md:justify-between md:flex-row flex-col gap-3">
    <div className="flex-1 min-w-0">
      <p className="text-sm md:text-base opacity-75 capitalize">{label}</p>
      {children}
    </div>
    <div className="flex md:flex-row md:items-center gap-2 flex-col">
      {actions}
    </div>
  </div>
);
