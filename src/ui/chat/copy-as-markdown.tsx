import { useEffect, useRef, useState } from "react";
import { icons } from "../icons.tsx";

const COPIED_FOR_MS = 1500;
const ERROR_FOR_MS = 2000;
const COPY_LABEL = "Copy as markdown";
const COPIED_LABEL = "Copied";
const ERROR_LABEL = "Copy failed";

type CopyButtonOptions = {
  text: () => string;
  label?: string;
};

type CopyStatus = "idle" | "copying" | "copied" | "error";

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) {
    return false;
  }

  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function CopyButton(options: CopyButtonOptions) {
  const idleLabel = options.label ?? COPY_LABEL;
  const [status, setStatus] = useState<CopyStatus>("idle");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const label =
    status === "copied" ? COPIED_LABEL : status === "error" ? ERROR_LABEL : idleLabel;

  const handleClick = async () => {
    if (status === "copying") {
      return;
    }
    setStatus("copying");
    const copied = await copyTextToClipboard(options.text());
    if (!copied) {
      setStatus("error");
      timerRef.current = window.setTimeout(() => {
        setStatus("idle");
      }, ERROR_FOR_MS);
      return;
    }
    setStatus("copied");
    timerRef.current = window.setTimeout(() => {
      setStatus("idle");
    }, COPIED_FOR_MS);
  };

  return (
    <button
      className="chat-copy-btn"
      type="button"
      title={label}
      aria-label={label}
      aria-busy={status === "copying" ? "true" : undefined}
      disabled={status === "copying"}
      data-copying={status === "copying" ? "1" : undefined}
      data-copied={status === "copied" ? "1" : undefined}
      data-error={status === "error" ? "1" : undefined}
      onClick={handleClick}
    >
      <span className="chat-copy-btn__icon" aria-hidden="true">
        <span className="chat-copy-btn__icon-copy">{icons.copy}</span>
        <span className="chat-copy-btn__icon-check">{icons.check}</span>
      </span>
    </button>
  );
}

export function renderCopyAsMarkdownButton(markdown: string) {
  return <CopyButton text={() => markdown} label={COPY_LABEL} />;
}
