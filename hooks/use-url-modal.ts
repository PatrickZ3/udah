"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { withParams } from "@/lib/url";

/**
 * A modal whose open state is the URL (?dose=…, ?add=1), so it can be deep-linked
 * (notification taps) and Back closes it. `extra` lists preset params to drop too.
 * Must be used under <Suspense> (search params are request data).
 */
export function useUrlModal(param: string, extra: string[] = []) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  const close = useCallback(() => {
    const changes = Object.fromEntries([param, ...extra].map((k) => [k, null]));
    router.replace(withParams(pathname, search.toString(), changes), { scroll: false });
  }, [router, pathname, search, param, extra]);

  return { close };
}
