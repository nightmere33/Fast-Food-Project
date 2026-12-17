"use client";
import { useRef, useEffect, type ReactNode } from "react";
import { X, Minus, Plus } from "lucide-react";
import { messages, money, type Lang } from "@/lib/messages";
import { labels } from "@/lib/labels";
import type { Snapshot } from "@/lib/api";

export function Sheet({
  lang,
  title,
  close,
  children,
  locked = false,
}: {
  lang: Lang;
  title: string;
  close: () => void;
  children: ReactNode;
  locked?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!locked) close();
      }}
    >
      <div className="sheetHead">
        <h2>{title}</h2>
        <button
          type="button"
          disabled={locked}
          aria-label={messages[lang].close}
          onClick={close}
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Counter({
  value,
  set,
  lang,
}: {
  value: number;
  set: (n: number) => void;
  lang: Lang;
}) {
  const t = labels(lang);
  return (
    <div className="counter" dir="ltr">
      <button
        type="button"
        aria-label={"− " + t.quantity}
        disabled={value <= 1}
        onClick={() => set(value - 1)}
      >
        <Minus size={16} />
      </button>
      <b>{value}</b>
      <button
        type="button"
        aria-label={"+ " + t.quantity}
        disabled={value >= 25}
        onClick={() => set(value + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}
export function Summary({
  snapshot: s,
  lang,
}: {
  snapshot: Snapshot;
  lang: Lang;
}) {
  const t = labels(lang);
  return (
    <div className="summary">
      {s.items.map((p, i) => (
        <div className="pair" key={i}>
          <div>
            {p.quantity} × {p[lang]} <small>{money(p.unit, lang)} / 1</small>
            <small>
              {[p.variant, ...p.options]
                .filter(Boolean)
                .map((o) => o?.[lang])
                .join(" · ")}
            </small>
          </div>
          <bdi>{money(p.amount, lang)}</bdi>
        </div>
      ))}
      <hr />
      {(["subtotal", "discount", "delivery", "total"] as const).map((k) => (
        <div key={k} className="pair">
          <span>{t[k]}</span>
          <bdi>
            {k === "discount" ? "− " : ""}
            {money(s[k], lang)}
          </bdi>
        </div>
      ))}
    </div>
  );
}
