import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { useLocationSearch } from "@/hooks/useLocations";
import { MapPin, ChevronsUpDown, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface LocationComboboxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export function LocationCombobox({ value, onChange, placeholder = "Search city...", className }: LocationComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { data: results } = useLocationSearch(search);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn("w-full justify-between font-normal", !value && "text-muted-foreground", className)}
        >
          {value ? (
            <span className="flex items-center gap-1.5 truncate">
              <MapPin className="h-3 w-3 shrink-0" />
              {value}
            </span>
          ) : placeholder}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Type a city name..." value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>
              {search.length < 2 ? "Type at least 2 characters..." : "No cities found."}
            </CommandEmpty>
            <CommandGroup>
              {(results ?? []).map((loc) => (
                <CommandItem
                  key={loc.label}
                  value={loc.label}
                  onSelect={() => {
                    onChange(loc.label);
                    setOpen(false);
                    setSearch("");
                  }}
                >
                  <MapPin className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                  <span>{loc.city}</span>
                  {loc.state ? <span className="text-muted-foreground ml-1">{loc.state}, {loc.country}</span> : <span className="text-muted-foreground ml-1">{loc.country}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

// Multi-select version for target locations
interface MultiLocationComboboxProps {
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  className?: string;
}

export function MultiLocationCombobox({ value, onChange, placeholder = "Add locations...", className }: MultiLocationComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { data: results } = useLocationSearch(search);

  const addLocation = (label: string) => {
    if (!value.includes(label)) {
      onChange([...value, label]);
    }
    setSearch("");
  };

  const removeLocation = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  return (
    <div className={className}>
      {value.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {value.map((loc, i) => (
            <Badge key={i} variant="secondary" className="gap-1 pr-1">
              <MapPin className="h-3 w-3" />
              {loc}
              <button
                type="button"
                onClick={() => removeLocation(i)}
                className="ml-0.5 rounded-full hover:bg-foreground/10 p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            className="w-full justify-between font-normal text-muted-foreground"
          >
            {placeholder}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput placeholder="Type a city name..." value={search} onValueChange={setSearch} />
            <CommandList>
              <CommandEmpty>
                {search.length < 2 ? "Type at least 2 characters..." : "No cities found."}
              </CommandEmpty>
              <CommandGroup>
                {(results ?? []).filter((r) => !value.includes(r.label)).map((loc) => (
                  <CommandItem
                    key={loc.label}
                    value={loc.label}
                    onSelect={() => addLocation(loc.label)}
                  >
                    <MapPin className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                    <span>{loc.city}</span>
                    {loc.state ? <span className="text-muted-foreground ml-1">{loc.state}, {loc.country}</span> : <span className="text-muted-foreground ml-1">{loc.country}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
