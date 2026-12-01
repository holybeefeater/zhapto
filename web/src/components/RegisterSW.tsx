"use client";

import { useEffect } from "react";

/** Registers the service worker that receives shared screenshots and keeps the scanner usable offline. */
export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator && (location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname))) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
