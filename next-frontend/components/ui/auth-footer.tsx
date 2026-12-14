import Link from "next/link";
import { cn } from "@/lib/utils";

export interface AuthFooterProps {
  question: string;
  linkText: string;
  href: string;
  className?: string;
}

export function AuthFooter({
  question,
  linkText,
  href,
  className,
}: AuthFooterProps) {
  return (
    <div
      data-slot="auth-footer"
      className={cn(
        "flex w-full flex-col items-center gap-2 text-center text-body-md",
        className,
      )}
    >
      <p className="w-full text-muted-foreground">{question}</p>
      <Link
        href={href}
        className="rounded-0-5 text-link hover:underline focus-visible:shadow-focus-ring focus-visible:underline focus-visible:outline-none"
      >
        {linkText}
      </Link>
    </div>
  );
}
