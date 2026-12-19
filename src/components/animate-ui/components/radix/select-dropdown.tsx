import * as React from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/animate-ui/components/buttons/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/animate-ui/components/radix/dropdown-menu";
import { cn } from "@/lib/utils";

export interface AnimateSelectOption {
  value: string;
  label: string;
}

interface AnimateSelectProps {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: AnimateSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  contentClassName?: string;
}

export function AnimateSelect({
  id,
  value,
  onValueChange,
  options,
  placeholder = "Pilih...",
  ariaLabel,
  className,
  contentClassName,
}: AnimateSelectProps) {
  const selected = options.find((opt) => opt.value === value);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-label={ariaLabel}
          className={cn(
            "justify-between gap-2 font-normal text-foreground",
            !selected && "text-muted-foreground",
            className
          )}
        >
          <span className="truncate">{selected ? selected.label : placeholder}</span>
          <ChevronDown className="size-4 shrink-0 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className={cn(
          "min-w-[var(--radix-dropdown-menu-trigger-width)] max-h-72 overflow-y-auto",
          contentClassName
        )}
      >
        <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
          {options.map((opt) => (
            <DropdownMenuRadioItem key={opt.value} value={opt.value}>
              {opt.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
