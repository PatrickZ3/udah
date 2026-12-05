import { Pill } from "lucide-react";

/** The 40px icon tile in front of a medication name (decorative). */
export function PillTile({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-control bg-primary-tint text-primary ${size === "lg" ? "size-12" : "size-10"}`}
    >
      {/* Turned level, like the capsule in the mockups. */}
      <Pill className="size-5 rotate-45" />
    </span>
  );
}
