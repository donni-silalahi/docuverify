import * as React from "react";
import { cn } from "@/lib/utils";

export type BadgeVariant = "touchless" | "hitl" | "high_risk" | "neutral";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  touchless: "bg-[#DCFCE7] text-[#15803D]",
  hitl: "bg-[#FEF3C7] text-[#B45309]",
  high_risk: "bg-[#FEE2E2] text-[#B91C1C]",
  neutral: "bg-[#F5F3EF] text-[#57534E]",
};

/** Pill status badge matching FigCraft Warm Editorial tokens. */
export function Badge({
  className,
  variant = "neutral",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none",
        BADGE_CLASSES[variant],
        className
      )}
      {...props}
    />
  );
}
