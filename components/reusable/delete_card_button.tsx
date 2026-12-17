"use client";

import { useState } from "react";
import { toast } from "react-toastify";
import { deleteCard } from "@/lib/actions/card-actions";
import { Button } from "./button";
import { BinIcon } from "../icons/bin";
import { Popconfirm } from "antd";

type Props = { cardId: string; onDeleted: (id: string) => void };

export const DeleteCardButton = ({ cardId, onDeleted }: Props) => {
  const [pending, setPending] = useState(false);

  const handleDelete = async () => {
    setPending(true);
    const result = await deleteCard(cardId);
    setPending(false);

    if (result.success) onDeleted(cardId);
    else toast.error(result.message);
  };

  return (
    <span onClick={(e) => e.stopPropagation()}>
      <Popconfirm
        title="Remove this card?"
        okText="Remove"
        cancelText="Cancel"
        onConfirm={handleDelete}
      >
        <Button
          type="button"
          disabled={pending}
          aria-label="Delete card"
          className="cursor-pointer p-1 hover:opacity-70 disabled:cursor-wait disabled:opacity-40"
          icon={<BinIcon />}
        />
      </Popconfirm>
    </span>
  );
};
