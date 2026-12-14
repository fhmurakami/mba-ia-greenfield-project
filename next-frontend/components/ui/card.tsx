import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

export type CardProps = ComponentPropsWithRef<"div">;

export function Card({ className, children, ...props }: CardProps) {
  return (
    <div
      data-slot="card"
      className={cn(
        "min-w-[280px] overflow-clip rounded-2 border border-border bg-card text-card-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
