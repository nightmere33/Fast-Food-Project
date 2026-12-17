"use client";
import Image from "next/image";
import { useEffect, useRef } from "react";

export default function HeroImage({
  src,
  motion,
}: {
  src: string;
  motion: "slide" | "push" | "none";
}) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (
      motion === "none" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let animation: Animation | undefined;
    let disposed = false;
    import("./motion")
      .then(({ reveal }) => {
        if (!disposed && ref.current) animation = reveal(ref.current, motion);
      })
      .catch(() => {});
    return () => {
      disposed = true;
      animation?.cancel();
    };
  }, [motion]);
  return (
    <div className="visual">
      <Image
        ref={ref}
        alt=""
        src={src}
        fill
        sizes="(max-width: 700px) 100vw, 65vw"
        preload
        unoptimized
      />
    </div>
  );
}
