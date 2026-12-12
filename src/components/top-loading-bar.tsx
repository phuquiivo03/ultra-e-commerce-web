"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import NextTopLoader, { useTopLoader } from "nextjs-toploader";

function NavigationComplete() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const { done } = useTopLoader();

  // Query-only navigation (search, filters, pagination) also completes the bar.
  useEffect(() => {
    done();
  }, [pathname, search, done]);

  useEffect(() => {
    function finishDownload(event: MouseEvent) {
      if (
        event.target instanceof Element &&
        event.target.closest("a[download]")
      ) {
        // Downloads don't change the route, so they have no navigation completion.
        queueMicrotask(() => done());
      }
    }

    document.addEventListener("click", finishDownload);
    return () => document.removeEventListener("click", finishDownload);
  }, [done]);

  return null;
}

export function TopLoadingBar() {
  return (
    <>
      <NextTopLoader
        color="var(--primary)"
        height={3}
        initialPosition={0.12}
        crawlSpeed={450}
        speed={360}
        easing="cubic-bezier(0.22, 1, 0.36, 1)"
        showSpinner={false}
        shadow={false}
        showForHashAnchor={false}
        zIndex={2000}
        template='<div class="bar" role="bar" aria-hidden="true"></div>'
      />
      <Suspense fallback={null}>
        <NavigationComplete />
      </Suspense>
    </>
  );
}
