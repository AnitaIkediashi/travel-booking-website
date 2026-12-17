"use client";

import { useState } from "react";

type Props = {
  href: string;
  fileName: string;
  className?: string;
};

export const DownloadTicketButton = ({
  href,
  fileName,
  className = "",
}: Props) => {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleDownload = async () => {
    setPending(true);
    setFailed(false);

    try {
      const res = await fetch(href);
      // a redirect here usually means the session expired
      if (!res.ok || res.redirected) throw new Error("Download failed");

      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={pending}
      aria-busy={pending}
      className={`${className} gap-2 cursor-pointer hover:opacity-80 disabled:cursor-wait disabled:opacity-60`}
    >
      {pending
        ? "Downloading..."
        : failed
          ? "Retry download"
          : "Download Ticket"}
    </button>
  );
};
