"use client";
import { useEffect } from "react";

export default function DevTools() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "development" ||
      process.env.NEXT_PUBLIC_INSPECT !== "1"
    )
      return;
    void import("react-grab");
    void import("react-scan").then(({ scan }) => scan({ enabled: true }));
  }, []);
  return null;
}
