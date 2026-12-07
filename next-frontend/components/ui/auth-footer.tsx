import Link from "next/link";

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
  className = "",
}: AuthFooterProps) {
  const classes = [
    "flex w-full flex-col items-center gap-2 text-center text-body-md",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes}>
      <p className="w-full text-muted-foreground">{question}</p>
      <Link
        href={href}
        className="text-link hover:underline focus-visible:outline-none focus-visible:underline"
      >
        {linkText}
      </Link>
    </div>
  );
}
