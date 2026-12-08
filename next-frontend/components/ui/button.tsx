import type { ComponentPropsWithRef, ReactNode } from "react";
import Image from "next/image";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  [
    "inline-flex shrink-0 cursor-pointer items-center justify-center overflow-clip whitespace-nowrap select-none",
    "transition-[opacity,border-radius,box-shadow]",
    "hover:opacity-90 active:opacity-80",
    "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-red-700/50",
    "data-[loading=true]:pointer-events-none data-[loading=true]:opacity-70",
    "data-[disabled=true]:pointer-events-none data-[disabled=true]:bg-muted data-[disabled=true]:text-muted-foreground/38 data-[disabled=true]:opacity-50 data-[disabled=true]:[&_img]:opacity-38",
    "aria-invalid:inset-ring aria-invalid:inset-ring-destructive",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        outline:
          "bg-transparent text-foreground inset-ring inset-ring-foreground data-[disabled=true]:inset-ring-border",
        secondary:
          "bg-secondary text-secondary-foreground inset-ring inset-ring-border",
        ghost: "bg-transparent text-foreground",
        destructive: "bg-destructive text-destructive-foreground",
        link: "bg-transparent text-link",
      },
      size: {
        sm: "min-w-20 gap-2 rounded-3 px-4 py-2 text-label-md active:rounded-2 [&_svg:not([class*='size-'])]:size-5",
        md: "min-w-20 gap-2 rounded-4 px-6 py-2 text-label-lg active:rounded-3 [&_svg:not([class*='size-'])]:size-6",
        default:
          "min-w-20 gap-2 rounded-4 px-6 py-2 text-label-lg active:rounded-3 [&_svg:not([class*='size-'])]:size-6",
        lg: "min-w-20 gap-3 rounded-full px-12 py-1-5 text-label-xl active:rounded-4 [&_svg:not([class*='size-'])]:size-8",
        "icon-sm":
          "size-9 rounded-3 active:rounded-2 [&_svg:not([class*='size-'])]:size-5",
        icon: "size-10 rounded-4 active:rounded-3 [&_svg:not([class*='size-'])]:size-6",
        "icon-lg":
          "size-11 rounded-full active:rounded-4 [&_svg:not([class*='size-'])]:size-8",
      },
      fullWidth: {
        true: "w-full",
        false: "",
      },
    },
    compoundVariants: [
      {
        variant: "outline",
        size: ["lg", "icon-lg"],
        className: "inset-ring-2",
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "md",
      fullWidth: false,
    },
  },
);

export interface ButtonProps
  extends ComponentPropsWithRef<"button">,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  icon?: ReactNode;
  loading?: boolean;
}

export function Button({
  className,
  variant = "default",
  size = "md",
  fullWidth = false,
  asChild = false,
  icon,
  loading = false,
  disabled,
  tabIndex,
  type,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  const isDisabled = Boolean(disabled);
  const isInteractionDisabled = isDisabled || loading;
  const isMutedDisabled = isDisabled && !loading;

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-loading={loading ? "true" : undefined}
      data-disabled={isMutedDisabled ? "true" : undefined}
      aria-busy={loading || undefined}
      aria-disabled={asChild && isInteractionDisabled ? true : undefined}
      disabled={asChild ? undefined : isInteractionDisabled}
      tabIndex={asChild && isInteractionDisabled ? -1 : tabIndex}
      type={type ?? (asChild ? undefined : "button")}
      className={cn(buttonVariants({ variant, size, fullWidth, className }))}
      {...props}
    >
      {icon}
      {loading ? (
        <Image
          src="/button-spinner.svg"
          alt=""
          aria-hidden="true"
          width={24}
          height={24}
          className="block shrink-0 animate-spin"
        />
      ) : null}
      <Slot.Slottable>{children}</Slot.Slottable>
    </Comp>
  );
}

export { buttonVariants };
