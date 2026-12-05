import Link from "next/link";

/** "Cancel · Title" header from the Add medication mockup. */
export function FormHeader({ title, cancelHref }: { title: string; cancelHref: string }) {
  return (
    <header className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
      <Link href={cancelHref} className="flex min-h-11 items-center font-bold text-primary underline underline-offset-4">
        Cancel
      </Link>
      <h1 className="truncate text-center text-xl">{title}</h1>
      <span className="w-14" aria-hidden="true" />
    </header>
  );
}
