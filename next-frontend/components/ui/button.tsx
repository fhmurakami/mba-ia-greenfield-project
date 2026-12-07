import type { ComponentPropsWithRef } from "react";

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  variant?: "default" | "secondary" | "outline" | "destructive" | "ghost";
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps["variant"]>, string> = {
  default: "bg-primary text-primary-foreground hover:opacity-90 active:opacity-80",
  secondary:
    "bg-secondary text-secondary-foreground hover:opacity-90 active:opacity-80",
  outline:
    "border border-border bg-transparent text-foreground hover:bg-accent hover:text-accent-foreground",
  destructive:
    "bg-destructive text-destructive-foreground hover:opacity-90 active:opacity-80",
  ghost: "bg-transparent text-foreground hover:bg-accent hover:text-accent-foreground",
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "px-4 py-1-5 text-label-md rounded-3",
  md: "px-6 py-2 text-label-lg rounded-4",
  lg: "px-8 py-2-5 text-label-lg rounded-4",
};

export function Button({
  variant = "default",
  size = "md",
  fullWidth = false,
  type = "button",
  className = "",
  children,
  ...props
}: ButtonProps) {
  const classes = [
    "inline-flex min-w-[80px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap transition-opacity",
    "focus-visible:outline-none focus-visible:shadow-focus-ring",
    "disabled:pointer-events-none disabled:opacity-50",
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    fullWidth ? "w-full" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}
