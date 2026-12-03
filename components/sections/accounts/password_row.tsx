"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { message } from "antd";
import { EditIcon } from "@/components/icons/edit";
import { Button } from "@/components/reusable/button";
import { changePassword } from "@/lib/actions/account";
import { FieldRow, inputClass, rowButtonClass } from "./field_row";

export const PasswordRow = ({ hasPassword }: { hasPassword: boolean }) => {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, startTransition] = useTransition();

  const reset = () => {
    setEditing(false);
    setCurrent("");
    setNext("");
    setConfirm("");
  };

  const save = () => {
    if (next !== confirm) {
      message.error("Passwords don't match.");
      return;
    }
    startTransition(async () => {
      const res = await changePassword(current, next);
      if (!res.ok) {
        message.error(res.error);
        return;
      }
      message.success(hasPassword ? "Password updated" : "Password set");
      reset();
      router.refresh();
    });
  };

  return (
    <FieldRow
      label="password"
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
          <Button
            label={hasPassword ? "Change" : "Set password"}
            icon={<EditIcon />}
            onClick={() => setEditing(true)}
            className={rowButtonClass}
          />
        )
      }
    >
      {editing ? (
        <div className="mt-1 flex flex-col gap-2 md:max-w-md">
          {hasPassword && (
            <input
              autoFocus
              type="password"
              placeholder="Current password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              className={inputClass}
            />
          )}
          <input
            autoFocus={!hasPassword}
            type="password"
            placeholder="New password (min. 8 characters)"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            className={inputClass}
          />
          <input
            type="password"
            placeholder="Confirm new password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
            className={inputClass}
          />
        </div>
      ) : (
        <p className="text-lg md:text-xl font-semibold">
          {hasPassword ? "••••••••" : "Not set"}
        </p>
      )}
    </FieldRow>
  );
};
