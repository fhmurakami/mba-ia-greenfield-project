import type { ComponentPropsWithRef } from "react";

export interface TextFieldProps extends ComponentPropsWithRef<"input"> {
  supportingText?: string;
  error?: string;
}

export function TextField({
  id,
  supportingText,
  error,
  className = "",
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  ...props
}: TextFieldProps) {
  const hasError = Boolean(error) || ariaInvalid === true || ariaInvalid === "true";
  const helperMessage = error ?? supportingText;
  const helperId = id && helperMessage ? `${id}-helper-text` : undefined;
  const describedBy = [ariaDescribedBy, helperId].filter(Boolean).join(" ") || undefined;

  const inputClasses = [
    "h-9 w-full min-w-[200px] rounded-1 border bg-input-background pl-4 pr-2 py-1-5 text-body-lg text-foreground placeholder:text-muted-foreground transition-colors",
    "focus-visible:outline-none focus-visible:border-ring focus-visible:shadow-focus-ring",
    "disabled:cursor-not-allowed disabled:opacity-50",
    hasError ? "border-destructive" : "border-border",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex w-full flex-col gap-1">
      <input
        id={id}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy}
        className={inputClasses}
        {...props}
      />
      {helperMessage ? (
        <p
          id={helperId}
          role={hasError ? "alert" : undefined}
          className={`text-helper ${hasError ? "text-destructive-text" : "text-muted-foreground"}`}
        >
          {helperMessage}
        </p>
      ) : null}
    </div>
  );
}
