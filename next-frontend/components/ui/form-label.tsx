import type { ComponentPropsWithRef } from "react";

export interface FormLabelProps extends ComponentPropsWithRef<"label"> {
  required?: boolean;
}

export function FormLabel({
  required = false,
  className = "",
  children,
  ...props
}: FormLabelProps) {
  const classes = [
    "inline-flex items-center gap-0-5 text-body-md text-foreground whitespace-nowrap",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <label className={classes} {...props}>
      <span>{children}</span>
      {required ? (
        <span aria-hidden="true" className="text-destructive">
          *
        </span>
      ) : null}
    </label>
  );
}
