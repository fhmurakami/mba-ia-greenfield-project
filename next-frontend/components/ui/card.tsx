import type { ComponentPropsWithRef } from "react";

export type CardProps = ComponentPropsWithRef<"div">;

export function Card({ className = "", children, ...props }: CardProps) {
  const classes = [
    "bg-card text-card-foreground border border-border rounded-2 min-w-[280px]",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} {...props}>
      {children}
    </div>
  );
}
