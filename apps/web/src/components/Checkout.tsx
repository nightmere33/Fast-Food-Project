"use client";
import { useState, useRef, useEffect } from "react";
import {
  api,
  ApiError,
  type Basket,
  type Config,
  type Line,
  type Order,
  type Quote,
  type Profile,
  type Share,
} from "@/lib/api";
import { labels } from "@/lib/labels";
import { money, messages, type Lang } from "@/lib/messages";
import { Sheet, Summary } from "./Sheet";

export function Chat({ message, lang }: { message: Share; lang: Lang }) {
  const t = labels(lang);
  return (
    <div>
      <pre>{message.preview}</pre>
      {message.url.startsWith("https://wa.me/") && (
        <a
          target="_blank"
          rel="noreferrer"
          className="cta wide"
          href={message.url}
        >
          {t.openChat}
        </a>
      )}
    </div>
  );
}
export default function Checkout({
  config: c,
  lang,
  lines,
  back,
  done,
  profile,
}: {
  config: Config;
  lang: Lang;
  lines: Line[];
  back: () => void;
  done: (token: string) => void;
  profile?: Profile;
}) {
  const t = labels(lang),
    m = messages[lang];
  const [method, pick] = useState<Basket["method"]>(
    c.pickup ? "pickup" : "delivery",
  );
  const [zone, setZone] = useState(c.zones[0]?.slug ?? "");
  const [review, show] = useState<Quote>(),
    [share, preview] = useState<Share>();
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [uncertain, lock] = useState(false);
  const key = useRef(""),
    sending = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const cart: Basket = {
    items: lines,
    method,
    branch: c.branch.slug,
    language: lang,
    ...(method === "delivery" ? { zone } : {}),
  };
  async function submit() {
    if (sending.current) return;
    sending.current = true;
    wait(true);
    fail("");
    try {
      if (!c.checkout) {
        preview(await api<Share>("whatsapp", "POST", cart));
        return;
      }
      if (!review) {
        const q = await api<Quote>("checkout/quote", "POST", cart);
        key.current = crypto.randomUUID();
        show(q);
        return;
      }
      const contact = Object.fromEntries(new FormData(form.current!).entries());
      const order = await api<Order>(
        "orders",
        "POST",
        { ...cart, contact, quote: review.quote },
        key.current,
      );
      if (!order.token) throw Error();
      done(order.token);
    } catch (e) {
      if (
        review &&
        (!(e instanceof ApiError) || e.status >= 500 || e.status === 200)
      ) {
        lock(true);
        fail(t.uncertain);
      } else if (e instanceof ApiError && e.status === 409) {
        lock(false);
        show(undefined);
        fail(t.changed);
      } else {
        if (!uncertain) show(undefined);
        fail(uncertain ? t.uncertain : t.problem);
      }
    } finally {
      wait(false);
      sending.current = false;
    }
  }
  const fields = [
    "first",
    "last",
    "phone",
    "email",
    ...(method === "delivery" ? ["address"] : []),
    ...(c.instructions ? ["notes"] : []),
  ];
  return (
    <Sheet
      lang={lang}
      title={t.checkout}
      close={back}
      locked={busy || uncertain}
    >
      {c.demo && <p className="notice">{t.demo}</p>}
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div hidden={!!review || !!share}>
          <div className="switch">
            {(["pickup", "delivery"] as const)
              .filter((k) => c[k])
              .map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={method === k}
                  onClick={() => pick(k)}
                >
                  {t[k]}
                </button>
              ))}
          </div>
          {method === "delivery" ? (
            <label>
              {t.zone}
              <select
                required
                value={zone}
                onChange={(e) => setZone(e.target.value)}
              >
                {c.zones.map((z) => (
                  <option key={z.slug} value={z.slug}>
                    {z[lang]} · {money(z.fee, lang)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p>{c.pickup_note}</p>
          )}
          {Number(c.minimum) > 0 && (
            <p>
              {t.minimum} · {money(c.minimum, lang)}
            </p>
          )}
          {c.checkout &&
            fields.map((k) => (
              <label key={k}>
                {t[k]}{" "}
                {["notes", "email"].includes(k) && (
                  <small>({t.optional})</small>
                )}
                <input
                  name={k}
                  required={!["notes", "email"].includes(k)}
                  defaultValue={
                    k === "address"
                      ? profile?.addresses[0]
                      : profile?.[k as "first" | "last" | "phone" | "email"] ||
                        ""
                  }
                  type={
                    k === "phone" ? "tel" : k === "email" ? "email" : "text"
                  }
                  maxLength={
                    k === "address"
                      ? 300
                      : k === "notes"
                        ? 500
                        : k === "email"
                          ? 254
                          : 80
                  }
                  pattern={
                    k === "phone" ? "(?:0|\\+213)[567][0-9]{8}" : undefined
                  }
                  placeholder={k === "phone" ? "05XXXXXXXX" : undefined}
                />
              </label>
            ))}
        </div>
        {review && (
          <>
            <b>
              {t[method]} · {t.cash}
            </b>
            <Summary snapshot={review.snapshot} lang={lang} />
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {share ? (
          <>
            <p>{t.draft}</p>
            <Chat message={share} lang={lang} />
          </>
        ) : (
          <button
            className="cta wide"
            disabled={busy || !c.open || (!c.delivery && !c.pickup)}
          >
            {busy
              ? m.loading
              : uncertain
                ? m.retry
                : review
                  ? t.confirm
                  : c.checkout
                    ? t.review
                    : t.share}
          </button>
        )}
        {!uncertain && (
          <button
            type="button"
            disabled={busy}
            className="minor"
            onClick={() => {
              if (!review && !share) return back();
              show(undefined);
              preview(undefined);
              fail("");
            }}
          >
            {t.back}
          </button>
        )}
      </form>
    </Sheet>
  );
}

export function Tracking({
  lang,
  token,
  close,
  whatsapp,
}: {
  lang: Lang;
  token: string;
  close: () => void;
  whatsapp: boolean;
}) {
  const t = labels(lang);
  const [order, show] = useState<Order>(),
    [error, fail] = useState(false),
    [message, preview] = useState<Share>();
  useEffect(() => {
    let alive = true,
      timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const o = await api<Order>(
          "tracking",
          "GET",
          undefined,
          undefined,
          token,
        );
        if (!alive) return;
        show(o);
        fail(false);
        if (
          ["REJECTED", "CANCELLED"].includes(o.status) ||
          (o.status === "COMPLETED" && o.payment_status === "PAID")
        )
          return;
      } catch {
        if (!alive) return;
        fail(true);
      }
      timer = setTimeout(refresh, 5000);
    }
    void refresh();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [token]);
  async function receipt() {
    try {
      const r = await fetch("/api/v1/tracking/receipt?download=text", {
        headers: { "X-Order-Token": token },
      });
      if (!r.ok) throw Error();
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "receipt.txt";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      fail(true);
    }
  }
  return (
    <Sheet lang={lang} title={t.track} close={close}>
      {error && <p role="alert">{t.problem}</p>}
      {!order && !error && messages[lang].loading}
      {order && (
        <>
          <h3>
            <bdi>{order.reference}</bdi>
          </h3>
          <p className="notice" aria-live="polite">
            {t[order.status]} · {t[order.payment_status]}
          </p>
          <label>
            {t.link}
            <input
              dir="ltr"
              readOnly
              onFocus={(e) => e.currentTarget.select()}
              value={window.location.href}
            />
          </label>
          <Summary lang={lang} snapshot={order.snapshot} />
          {order.payment_status === "PAID" && (
            <button className="cta wide" onClick={receipt}>
              {t.receipt}
            </button>
          )}
          {whatsapp &&
            (message ? (
              <Chat message={message} lang={lang} />
            ) : (
              <button
                className="minor"
                onClick={() =>
                  api<Share>("whatsapp", "POST", {}, undefined, token)
                    .then(preview)
                    .catch(() => fail(true))
                }
              >
                {t.share}
              </button>
            ))}
        </>
      )}
    </Sheet>
  );
}
