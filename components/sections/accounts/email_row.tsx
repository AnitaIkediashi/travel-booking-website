"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { message } from "antd";
import { EditIcon } from "@/components/icons/edit";
import { AddCircleSmallIcon } from "@/components/icons/add_circle_small";
import { Button } from "@/components/reusable/button";
import { addEmail, changeEmail, removeEmail } from "@/lib/actions/account";
import { FieldRow, inputClass, rowButtonClass } from "./field_row";
import { ExtraEmail } from "@/lib/get_profile";

type Mode = "idle" | "changing" | "adding";

export const EmailRow = ({
  email,
  hasPassword,
  extraEmails,
}: {
  email: string;
  hasPassword: boolean;
  extraEmails: ExtraEmail[];
}) => {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("idle");
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, startTransition] = useTransition();

  const reset = () => {
    setMode("idle");
    setNewEmail("");
    setPassword("");
  };

  const run = (
    action: () => Promise<{ ok: true } | { ok: false; error: string }>,
    successMsg: string,
  ) =>
    startTransition(async () => {
      const res = await action();
      if (!res.ok) {
        message.error(res.error);
        return;
      }
      message.success(successMsg);
      reset();
      router.refresh();
    });

  const save = () =>
    mode === "adding"
      ? run(() => addEmail(newEmail), "Email added")
      : run(() => changeEmail(newEmail, password), "Email updated");

  const remove = (id: string) => run(() => removeEmail(id), "Email removed");

  const editing = mode !== "idle";

  return (
    <FieldRow
      label="email"
      actions={
        editing ? (
          <>
            <Button
              label={pending ? "Saving…" : "Save"}
              onClick={save}
              disabled={pending}
              className={rowButtonClass}
            />
            <Button
              label="Cancel"
              onClick={reset}
              disabled={pending}
              className={rowButtonClass}
            />
          </>
        ) : (
          <>
            <Button
              label="Add another email"
              icon={<AddCircleSmallIcon />}
              onClick={() => setMode("adding")}
              className="h-12 md:w-[185px] w-full flex items-center justify-center gap-1 text-xs md:text-sm rounded-sm border border-mint-green-100"
            />
            <Button
              label="Change"
              icon={<EditIcon />}
              onClick={() => setMode("changing")}
              className={rowButtonClass}
            />
          </>
        )
      }
    >
      {mode === "adding" ? (
        <div className="mt-1 md:max-w-md">
          <input
            autoFocus
            type="email"
            placeholder="Additional email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
            className={inputClass}
          />
        </div>
      ) : mode === "changing" ? (
        hasPassword ? (
          <div className="mt-1 flex flex-col gap-2 md:max-w-md">
            <input
              autoFocus
              type="email"
              placeholder="New email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className={inputClass}
            />
            <input
              type="password"
              placeholder="Current password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
              className={inputClass}
            />
          </div>
        ) : (
          <p className="mt-1 text-sm opacity-75">
            Set a password first to change your email.
          </p>
        )
      ) : (
        <>
          <p className="text-lg md:text-xl font-semibold wrap-break-word">
            {email}
          </p>
          {extraEmails.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1">
              {extraEmails.map((e) => (
                <li
                  key={e.id}
                  className="flex items-center gap-3 text-sm md:text-base"
                >
                  <span className="wrap-break-word">{e.email}</span>
                  {/*{!e.verified && (
                    <span className="text-xs opacity-60">Unverified</span>
                  )} -- for now no verification email implemented */}
                  <Button
                    type="button"
                    onClick={() => remove(e.id)}
                    label="Remove"
                    disabled={pending}
                    className="text-xs underline opacity-75 hover:opacity-100"
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </FieldRow>
  );
};
