import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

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
  className,
}: BrandLogoProps) {
  const { iconSize, textClass } = SIZE_STYLES[size];
  const baseClasses = cn("inline-flex shrink-0 items-center gap-2", className);

  const content = (
    <>
      <Image
        src="/streamtube-logo.svg"
        alt=""
        aria-hidden="true"
        width={iconSize}
        height={iconSize}
        preload
        className="block shrink-0"
      />
      <span className={cn(textClass, "whitespace-nowrap text-foreground")}>
        StreamTube
      </span>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        data-slot="brand-logo"
        aria-label="StreamTube home"
        className={cn(
          baseClasses,
          "rounded-1 focus-visible:shadow-focus-ring focus-visible:outline-none",
        )}
      >
        {content}
      </Link>
    );
  }

  return (
    <div data-slot="brand-logo" className={baseClasses}>
      {content}
    </div>
  );
}
