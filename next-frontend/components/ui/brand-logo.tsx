import Image from "next/image";
import Link from "next/link";

export interface BrandLogoProps {
  size?: "md" | "lg";
  href?: string;
  className?: string;
}

const SIZE_STYLES = {
  md: {
    iconSize: 32,
    textClass: "text-h2",
  },
  lg: {
    iconSize: 40,
    textClass: "text-h1",
  },
} as const;

export function BrandLogo({
  size = "lg",
  href,
  className = "",
}: BrandLogoProps) {
  const { iconSize, textClass } = SIZE_STYLES[size];
  const classes = ["inline-flex items-center gap-2 shrink-0", className]
    .filter(Boolean)
    .join(" ");

  const content = (
    <>
      <Image
        src="/streamtube-logo.svg"
        alt=""
        aria-hidden="true"
        width={iconSize}
        height={iconSize}
        priority
        className="block shrink-0"
      />
      <span className={`${textClass} text-foreground whitespace-nowrap`}>
        StreamTube
      </span>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        aria-label="StreamTube home"
        className={`${classes} rounded-1 focus-visible:outline-none focus-visible:shadow-focus-ring`}
      >
        {content}
      </Link>
    );
  }

  return <div className={classes}>{content}</div>;
}
