import { Cek } from "@/components/Cek";

/** Desktop sidebar logo: the whole Cek beside the "Udah?" wordmark (real text). */
export function SidebarLogo() {
  return (
    <span className="inline-flex items-center gap-3">
      <Cek mood="hello" crop="body" size={64} />
      <span className="text-[40px] leading-none font-bold tracking-tight text-ink">Udah?</span>
    </span>
  );
}
