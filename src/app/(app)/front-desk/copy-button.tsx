"use client";
import { Copy } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { toast } from "@/components/toaster";

export function CopyButton({ text, label }: { text: string; label: string }) {
  return (
    <button
      type="button"
      className={buttonClass("secondary", "sm")}
      onClick={() => navigator.clipboard.writeText(text).then(() => toast("Copied.", "success"), () => toast("Couldn't copy. Select the text and copy it.", "error"))}
    >
      <Copy className="h-4 w-4" aria-hidden /> {label}
    </button>
  );
}
