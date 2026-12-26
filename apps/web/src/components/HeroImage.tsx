"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Box, Rotate3D, Layers, Camera } from "lucide-react";
import { labels } from "@/lib/labels";
import { messages, type Lang } from "@/lib/messages";

type Controller = ReturnType<typeof import("./burgerScene").mount>;
export default function HeroImage({
  src,
  motion,
  model,
  lang,
}: {
  src: string;
  motion: "slide" | "push" | "none";
  model: boolean;
  lang: Lang;
}) {
  const ref = useRef<HTMLImageElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    scene = useRef<Controller | null>(null);
  const [active, set] = useState(false),
    [ready, show] = useState(false),
    [expanded, expand] = useState(false),
    [error, fail] = useState(false);
  const t = labels(lang);
  useEffect(() => {
    if (motion === "none") return;
    const pref = matchMedia("(prefers-reduced-motion: reduce)");
    let cleanup: (() => void) | undefined,
      live = true;
    function update() {
      cleanup?.();
      if (!pref.matches)
        import("./motion")
          .then(({ reveal }) => {
            if (!live || pref.matches || !ref.current) return;
            const ctx = reveal(
              ref.current,
              motion === "slide" ? "slide" : "push",
            );
            cleanup = () => ctx.revert();
          })
          .catch(() => {});
    }
    update();
    pref.addEventListener("change", update);
    return () => {
      live = false;
      pref.removeEventListener("change", update);
      cleanup?.();
    };
  }, [motion]);
  useEffect(() => {
    if (!active) return;
    let live = true;
    function fallback() {
      if (live) {
        fail(true);
        show(false);
        set(false);
      }
    }
    import("./burgerScene")
      .then(({ mount }) => {
        if (!live || !canvas.current) return;
        scene.current = mount(
          canvas.current,
          motion === "none",
          fallback,
          () => { if (live) show(true); },
        );
      })
      .catch(fallback);
    return () => {
      live = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [active, motion]);
  return (
    <>
      <div data-motion={motion} className={"visual" + (ready ? " rendered" : "")}>
        <Image
          ref={ref}
          alt=""
          src={src}
          fill
          sizes="(max-width: 700px) 100vw, 65vw"
          preload
          unoptimized
        />
        {active && <canvas ref={canvas} aria-label={t.model} role="img" />}
      </div>
      {model && (
        <div className="modelTools" aria-live="polite">
          {error ? (
            <span>{t.no3d}</span>
          ) : !active ? (
            <button onClick={() => set(true)}>
              <Box size={17} />
              {t.preview}
            </button>
          ) : !ready ? (
            <>
              <span role="status">{messages[lang].loading}</span>
              <button onClick={() => set(false)}>
                <Camera size={17} />
                {t.photo}
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => {
                  set(false);
                  show(false);
                  expand(false);
                }}
              >
                <Camera size={17} />
                {t.photo}
              </button>
              <button
                aria-pressed={expanded}
                onClick={() => {
                  scene.current?.expand(!expanded);
                  expand(!expanded);
                }}
              >
                <Layers size={17} />
                {expanded ? t.assemble : t.layers}
              </button>
              <button
                aria-label={t.rotate}
                onClick={() => scene.current?.rotate()}
              >
                <Rotate3D size={19} />
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
