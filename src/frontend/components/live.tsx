"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const SECONDS = 3;

// Asks the server for the page again while the tab is visible. Typed text and open tabs are kept.
export function Live() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(refresh, SECONDS * 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return null;
}
