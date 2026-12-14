import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

export interface FormLabelProps extends ComponentPropsWithRef<"label"> {
  required?: boolean;
}

export function FormLabel({
  required = false,
  className,
  children,
  ...props
}: FormLabelProps) {
  return (
    <label
      data-slot="form-label"
      className={cn(
        "inline-flex items-center gap-0-5 whitespace-nowrap text-body-md text-foreground",
        className,
      )}
      {...props}
    >
      <span>{children}</span>
      {required ? (
        <span aria-hidden="true" className="text-destructive">
          *
        </span>
      ) : null}
    </label>
  );
}
