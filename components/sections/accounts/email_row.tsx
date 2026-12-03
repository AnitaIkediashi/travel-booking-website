"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { message } from "antd";
import { EditIcon } from "@/components/icons/edit";
import { AddCircleSmallIcon } from "@/components/icons/add_circle_small";
import { Button } from "@/components/reusable/button";
import { changeEmail } from "@/lib/actions/account";
import { FieldRow, inputClass, rowButtonClass } from "./field_row";

export const EmailRow = ({
  email,
  hasPassword,
}: {
  email: string;
  hasPassword: boolean;
}) => {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, startTransition] = useTransition();

  const reset = () => {
    setEditing(false);
    setNewEmail("");
    setPassword("");
  };

  const save = () =>
    startTransition(async () => {
      const res = await changeEmail(newEmail, password);
      if (!res.ok) {
        message.error(res.error);
        return;
      }
      message.success("Email updated");
      reset();
      router.refresh();
    });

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
            {/* Needs a UserEmail table before it can work, so disabled for now */}
            <Button
              label="Add another email"
              icon={<AddCircleSmallIcon />}
              disabled
              className="h-12 md:w-[185px] w-full flex items-center justify-center gap-1 text-xs md:text-sm rounded-sm border border-mint-green-100 opacity-60 cursor-not-allowed"
            />
            <Button
              label="Change"
              icon={<EditIcon />}
              onClick={() => setEditing(true)}
              className={rowButtonClass}
            />
          </>
        )
      }
    >
      {editing ? (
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
        <p className="text-lg md:text-xl font-semibold wrap-break-word">{email}</p>
      )}
    </FieldRow>
  );
};
