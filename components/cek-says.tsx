import { Cek, type CekMood } from "@/components/Cek";

/** Cek's one line for a screen: one mood, always with words (Cek's rules). */
export function CekSays({ mood, children, className = "" }: { mood: CekMood; children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <Cek mood={mood} size={88} />
      <p className="flex-1 rounded-card rounded-bl-sm border border-border bg-surface px-4 py-3 text-lg">{children}</p>
    </div>
  );
}
