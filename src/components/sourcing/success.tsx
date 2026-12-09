"use client";
import { useEffect } from "react";
export function SourcingReceiptConfirmed() {
  useEffect(() => {
    try {
      sessionStorage.removeItem("machmo.sourcing.submission.v1");
    } catch {}
  }, []);
  return null;
}
