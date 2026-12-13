"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const DISMISSED_KEY = "volt.grand-opening.dismissed.v1";
const GrandOpeningPopup = dynamic(() => import("./grand-opening-popup"), {
  ssr: false,
});

export function GrandOpeningWelcome() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        if (sessionStorage.getItem(DISMISSED_KEY) === "1") return;
      } catch {
        // The welcome still works when browser storage is unavailable.
      }
      setOpen(true);
    });

    return () => window.cancelAnimationFrame(frame);
  }, []);

  function dismiss() {
    setOpen(false);
    try {
      sessionStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // React state keeps the popup dismissed for this storefront visit.
    }
  }

  return open ? <GrandOpeningPopup onClose={dismiss} /> : null;
}
