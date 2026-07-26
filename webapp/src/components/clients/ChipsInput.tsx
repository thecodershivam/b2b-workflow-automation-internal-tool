import { useState, type KeyboardEvent } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  className?: string;
}

// Minimal chip input: type a phrase, hit Enter or comma to add, click × to
// remove. Duplicates (case-insensitive) are silently ignored.
export function ChipsInput({ values, onChange, placeholder, className }: Props) {
  const [draft, setDraft] = useState("");

  const commit = () => {
    const v = draft.trim().replace(/,$/, "").trim();
    if (!v) {
      setDraft("");
      return;
    }
    if (values.some((x) => x.toLowerCase() === v.toLowerCase())) {
      setDraft("");
      return;
    }
    onChange([...values, v]);
    setDraft("");
  };

  const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commit();
    } else if (e.key === "Backspace" && draft === "" && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1.5 rounded-md border bg-background px-2 py-1.5 min-h-9 focus-within:ring-2 focus-within:ring-ring",
        className,
      )}
    >
      {values.map((v) => (
        <Badge
          key={v}
          variant="secondary"
          className="gap-1 pl-2 pr-1 text-[11px] font-medium"
        >
          {v}
          <button
            type="button"
            className="rounded-full hover:bg-foreground/10 p-0.5 -mr-0.5"
            onClick={() => onChange(values.filter((x) => x !== v))}
            aria-label={`Remove ${v}`}
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </Badge>
      ))}
      <Input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKey}
        onBlur={commit}
        placeholder={values.length === 0 ? placeholder : ""}
        className="flex-1 min-w-[8rem] h-7 border-0 px-1 shadow-none focus-visible:ring-0 text-sm"
      />
    </div>
  );
}
