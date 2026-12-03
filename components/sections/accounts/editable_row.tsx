"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { message } from "antd";
import { EditIcon } from "@/components/icons/edit";
import { Button } from "@/components/reusable/button";
import { updateProfileField, EditableField } from "@/lib/actions/account";
import { FieldRow, inputClass, rowButtonClass } from "./field_row";

type Props = {
  label: string;
  field: EditableField;
  value: string | null;
  display?: string; // formatted value (e.g. dates)
  inputType?: "text" | "tel" | "date";
};

export const EditableRow = ({
  label,
  field,
  value,
  display,
  inputType = "text",
}: Props) => {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      const res = await updateProfileField(field, draft);
      if (!res.ok) {
        message.error(res.error);
        return;
      }
      message.success(`${label} updated`);
      setEditing(false);
      router.refresh();
    });

  const startEditing = () => {
    setDraft(value ?? "");
    setEditing(true);
  };

  const cancel = () => {
    setDraft(value ?? "");
    setEditing(false);
  };

  return (
    <FieldRow
      label={label}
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
              onClick={cancel}
              disabled={pending}
              className={rowButtonClass}
            />
          </>
        ) : (
          <Button
            label="Change"
            icon={<EditIcon />}
            onClick={startEditing}
            className={rowButtonClass}
          />
        )
      }
    >
      {editing ? (
        <input
          autoFocus
          type={inputType}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") cancel();
          }}
          className={`${inputClass} mt-1 md:max-w-md`}
        />
      ) : (
        <p className={`text-lg md:text-xl font-semibold wrap-break-word ${field === 'name' ? 'capitalize' : ''}`}>
          {display ?? value ?? "N/A"}
        </p>
      )}
    </FieldRow>
  );
};
