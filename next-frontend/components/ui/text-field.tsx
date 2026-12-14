import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

export interface TextFieldProps extends ComponentPropsWithRef<"input"> {
  supportingText?: string;
  error?: string;
}

export function TextField({
  id,
  supportingText,
  error,
  className,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  ...props
}: TextFieldProps) {
  const hasError = Boolean(error) || ariaInvalid === true || ariaInvalid === "true";
  const helperMessage = error ?? supportingText;
  const helperId = id && helperMessage ? `${id}-helper-text` : undefined;
  const describedBy = [ariaDescribedBy, helperId].filter(Boolean).join(" ") || undefined;

  return (
    <div data-slot="text-field" className="flex w-full flex-col gap-1">
      <input
        id={id}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy}
        className={cn(
          "h-9 w-full min-w-[200px] rounded-1 border bg-input-background py-1-5 pr-2 pl-4 text-body-lg text-foreground transition-colors placeholder:text-muted-foreground",
          "focus-visible:border-ring focus-visible:shadow-focus-ring focus-visible:outline-none",
          "disabled:cursor-not-allowed disabled:opacity-50",
          hasError ? "border-destructive" : "border-border",
          className,
        )}
        {...props}
      />
      {helperMessage ? (
        <p
          id={helperId}
          role={hasError ? "alert" : undefined}
          className={cn(
            "px-4 text-helper",
            hasError ? "text-destructive-text" : "text-muted-foreground",
          )}
        >
          {helperMessage}
        </p>
      ) : null}
    </div>
  );
}
