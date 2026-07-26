import { useState, useRef, type KeyboardEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { X, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

interface ChipInputProps {
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  suggestions?: string[];
  className?: string;
}

export function ChipInput({ value, onChange, placeholder, suggestions, className }: ChipInputProps) {
  const [input, setInput] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const addChip = (text: string) => {
    const trimmed = text.trim();
    if (trimmed && !value.includes(trimmed)) {
      onChange([...value, trimmed]);
    }
    setInput("");
    setShowSuggestions(false);
    setHighlightIndex(-1);
  };

  const removeChip = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  const filtered = suggestions
    ? suggestions.filter(
        (s) => s.toLowerCase().includes(input.toLowerCase()) && !value.includes(s)
      ).slice(0, 8)
    : [];

  const hasExactMatch = filtered.some((s) => s.toLowerCase() === input.trim().toLowerCase());
  const showCustomOption = input.trim() && !hasExactMatch;
  const totalOptions = filtered.length + (showCustomOption ? 1 : 0);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setShowSuggestions(true);
      setHighlightIndex((prev) => (prev < totalOptions - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((prev) => (prev > 0 ? prev - 1 : totalOptions - 1));
    } else if ((e.key === "Enter" || e.key === ",") && input.trim()) {
      e.preventDefault();
      if (highlightIndex >= 0 && highlightIndex < filtered.length) {
        addChip(filtered[highlightIndex]);
      } else {
        addChip(input);
      }
    } else if (e.key === "Backspace" && !input && value.length > 0) {
      removeChip(value.length - 1);
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
      setHighlightIndex(-1);
    }
  };

  const shouldShowDropdown = showSuggestions && (filtered.length > 0 || showCustomOption);

  return (
    <div className={cn("relative", className)}>
      <div
        className="flex flex-wrap items-center gap-1.5 min-h-[44px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 cursor-text"
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((chip, i) => (
          <Badge key={i} variant="secondary" className="gap-1 pr-1 shrink-0">
            {chip}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); removeChip(i); }}
              className="ml-0.5 rounded-full hover:bg-foreground/10 p-0.5"
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setShowSuggestions(e.target.value.length > 0);
            setHighlightIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (input.trim()) addChip(input);
            setTimeout(() => setShowSuggestions(false), 150);
          }}
          placeholder={value.length === 0 ? placeholder : ""}
          className="flex-1 min-w-[80px] bg-transparent outline-none placeholder:text-muted-foreground text-sm"
        />
        {input.trim() ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => addChip(input)}
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 min-h-[32px] rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        ) : null}
      </div>

      {shouldShowDropdown ? (
        <div ref={listRef} className="absolute z-50 mt-1 w-full rounded-md border border-border bg-popover shadow-md max-h-48 overflow-y-auto">
          {filtered.map((s, i) => (
            <button
              key={s}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => addChip(s)}
              className={cn(
                "w-full text-left px-3 py-2.5 min-h-[44px] text-sm transition-colors",
                i === highlightIndex ? "bg-accent" : "hover:bg-accent"
              )}
            >
              {s}
            </button>
          ))}
          {showCustomOption ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => addChip(input)}
              className={cn(
                "w-full text-left px-3 py-2.5 min-h-[44px] text-sm transition-colors border-t border-border text-muted-foreground",
                highlightIndex === filtered.length ? "bg-accent" : "hover:bg-accent"
              )}
            >
              <Plus className="h-3.5 w-3.5 inline mr-1.5" />
              Add &ldquo;{input.trim()}&rdquo;
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
