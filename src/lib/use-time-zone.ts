"use client";
import { useEffect, useState } from "react";
import { DEFAULT_TIME_ZONE, validTimeZone } from "./time";
/** The saved time zone. With deviceFallback, a student who has not saved one sees their device's zone instead of Korea time. */
export function useTimeZone(deviceFallback = false) {
  const [zone, setZone] = useState(DEFAULT_TIME_ZONE);
  useEffect(() => {
    const read = () => {
      try {
        const value = localStorage.getItem("gossaem-timezone");
        const device = deviceFallback ? Intl.DateTimeFormat().resolvedOptions().timeZone : "";
        setZone(value && validTimeZone(value) ? value : device && validTimeZone(device) ? device : DEFAULT_TIME_ZONE);
      } catch {
        setZone(DEFAULT_TIME_ZONE);
      }
    };
    read();
    window.addEventListener("storage", read);
    window.addEventListener("focus", read);
    return () => {
      window.removeEventListener("storage", read);
      window.removeEventListener("focus", read);
    };
  }, [deviceFallback]);
  return zone;
}
