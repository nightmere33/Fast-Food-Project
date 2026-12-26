"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, type Order, type Named, type Snapshot } from "@/lib/api";
import { staffText } from "@/lib/staffText";
import { orderSearch } from "@/lib/orderSearch";
import { messages, money, type Lang } from "@/lib/messages";
import { Summary } from "./Sheet";
import Management from "./Management";
import { Volume2, VolumeX, ChevronLeft, ChevronRight } from "lucide-react";

type Row = {
  id: string;
  reference: string;
  created: string;
  method: string;
  status: string;
  total?: string;
  payment__status?: string;
};
type Queue = { count: number; results: Row[] };
type Ticket = {
  reference: string;
  kind: string;
  branch: Named;
  issued: string;
  method: string;
  notes?: string;
  items?: (Named & { quantity: number; choices: Named[] })[];
  snapshot?: Snapshot;
  payment_status?: string;
};
type Detail = Partial<Order> & {
  ticket?: Ticket;
  address?: string;
  phone?: string;
  contact?: Record<string, string>;
  tickets?: string[];
};
type Attempt = { attempt: number; width: number; copy: boolean };
type Command = {
  action: string;
  status?: string;
  reason?: string;
  kind?: string;
  attempt?: number;
  state?: string;
};
export type Branch = Named & { membership__role: string };

function TicketBody({ ticket: r, lang }: { ticket: Ticket; lang: Lang }) {
  const t = staffText(lang);
  return (
    <div className="paper">
      <strong>
        {r.snapshot?.restaurant} · {r.branch[lang]}
      </strong>
      <h2>{t[r.kind]}</h2>
      <bdi>{r.reference}</bdi>
      <div>
        {new Date(r.issued).toLocaleString(lang + "-DZ", {
          timeZone: "Africa/Algiers",
        })}
      </div>
      <b>{t[r.method]}</b>
      {r.items?.map((i, j) => (
        <div key={j} className="foodLine">
          <b>
            {i.quantity} × {i[lang]}
          </b>
          <div>{i.choices.map((o) => o[lang]).join(" · ")}</div>
        </div>
      ))}
      <p>{r.notes}</p>
      {r.snapshot && (
        <>
          <Summary snapshot={r.snapshot} lang={lang} />
          <b>
            {t.cash} · {t[r.payment_status!]}
          </b>
        </>
      )}
    </div>
  );
}

function OrderDetail({
  row,
  base,
  lang,
  role,
  reload,
}: {
  row: Row;
  base: string;
  lang: Lang;
  role: string;
  reload: () => void;
}) {
  const t = staffText(lang);
  const [detail, set] = useState<Detail>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [print, setPrint] = useState<{ ticket: Ticket; attempt: Attempt }>();
  const url = base + "orders/" + row.id;
  const keys = useRef(new Map<string, string>());
  useEffect(() => {
    let live = true;
    api<Detail>(url)
      .then((data) => {
        if (live) set(data);
      })
      .catch(() => {
        if (live) fail(t.problem);
      });
    return () => {
      live = false;
    };
  }, [url, row.status, row.payment__status, t.problem]);
  async function command(data: Command) {
    const name = JSON.stringify(data);
    const key = keys.current.get(name) ?? crypto.randomUUID();
    keys.current.set(name, key);
    const result = await api<Attempt>(url + "/actions", "POST", data, key);
    keys.current.delete(name);
    return result;
  }
  async function act(data: Command) {
    if (busy) return;
    if (
      data.action === "payment" &&
      !confirm(t.payPrompt + " " + money(row.total!, lang))
    )
      return;
    if (["CANCELLED", "REJECTED"].includes(data.status ?? "")) {
      const reason = prompt(t.reason)?.trim();
      if (!reason) return;
      data.reason = reason;
    }
    wait(true);
    fail("");
    let accepted = false;
    try {
      if (data.action !== "print") await command(data);
      if (data.action === "accept" || data.action === "print") {
        accepted = true;
        const kind = data.kind ?? "kitchen";
        const ticket = await api<Ticket>(url + "/tickets/" + kind);
        const attempt = await command({ action: "print", kind });
        setPrint({ ticket, attempt });
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        window.print();
        await command({
          action: "print-result",
          attempt: attempt.attempt,
          state: "unknown",
        });
      }
      if (data.action === "print-result") setPrint(undefined);
      if (
        role !== "driver" &&
        !(role === "kitchen" && data.status !== "PREPARING")
      )
        set(await api<Detail>(url));
    } catch {
      fail(accepted ? t.attention : t.problem);
      try {
        set(await api<Detail>(url));
      } catch {}
    } finally {
      reload();
      wait(false);
    }
  }
  const state = detail?.status ?? row.status;
  const next: Record<string, string> = {
    ACCEPTED: "PREPARING",
    PREPARING:
      row.method === "pickup" ? "READY_FOR_PICKUP" : "OUT_FOR_DELIVERY",
    READY_FOR_PICKUP: "COMPLETED",
    OUT_FOR_DELIVERY: "COMPLETED",
  };
  const contact = detail?.contact;
  return (
    <section className="detail">
      <div className="pair">
        <h2>
          <bdi>{row.reference}</bdi>
        </h2>
        <span className="badge">{t[state]}</span>
      </div>
      {error && <p role="alert">{error}</p>}
      {!detail ? (
        messages[lang].loading
      ) : (
        <>
          <p>
            {t[row.method]} ·{" "}
            {new Date(row.created).toLocaleString(lang + "-DZ")}
          </p>
          {contact && (
            <div className="notice">
              <b>
                {contact.first} {contact.last}
              </b>{" "}
              · <bdi>{contact.phone}</bdi>
              <div>{contact.address}</div>
              <strong>{contact.notes}</strong>
            </div>
          )}
          {detail.address && (
            <p>
              {detail.address} · {detail.phone}
            </p>
          )}
          {detail.ticket && <TicketBody ticket={detail.ticket} lang={lang} />}
          {detail.snapshot && (
            <Summary snapshot={detail.snapshot} lang={lang} />
          )}
          {detail.payment_status && (
            <p>
              {t.cash} · {t[detail.payment_status]}
            </p>
          )}
          <fieldset disabled={busy} className="commands">
            {state === "PENDING" && (
              <>
                <button
                  className="cta"
                  onClick={() => act({ action: "accept" })}
                >
                  {t.accept}
                </button>
                <button
                  onClick={() =>
                    act({ action: "transition", status: "REJECTED" })
                  }
                >
                  {t.reject}
                </button>
              </>
            )}
            {next[state] && (
              <button
                className="cta"
                onClick={() =>
                  act({ action: "transition", status: next[state] })
                }
              >
                {t[next[state]]}
              </button>
            )}
            {detail.payment_status === "DUE" && state !== "PENDING" && (
              <button onClick={() => act({ action: "payment" })}>
                {t.pay}
              </button>
            )}
            {state === "ACCEPTED" &&
              ["owner", "manager"].includes(role) &&
              detail.payment_status === "DUE" && (
                <button
                  onClick={() =>
                    act({ action: "transition", status: "CANCELLED" })
                  }
                >
                  {t.cancel}
                </button>
              )}
            {state !== "CANCELLED" &&
              detail.tickets?.map((kind) => (
                <button
                  key={kind}
                  onClick={() => act({ action: "print", kind })}
                >
                  {t.print} · {t[kind]}
                </button>
              ))}
            {print && (
              <>
                <p>{t.unknown}</p>
                {["confirmed", "failed"].map((result) => (
                  <button
                    key={result}
                    onClick={() =>
                      act({
                        action: "print-result",
                        attempt: print.attempt.attempt,
                        state: result,
                      })
                    }
                  >
                    {result === "confirmed" ? t.confirmPrint : t.failed}
                  </button>
                ))}
              </>
            )}
          </fieldset>
        </>
      )}
      {print &&
        createPortal(
          <div
            id="thermal"
            style={{ width: print.attempt.width + "mm" }}
            dir={lang === "ar" ? "rtl" : "ltr"}
          >
            {print.attempt.copy && <b>{t.copy}</b>}
            <TicketBody ticket={print.ticket} lang={lang} />
          </div>,
          document.body,
        )}
    </section>
  );
}

export default function Desk({ branch, lang }: { branch: Branch; lang: Lang }) {
  const base = "admin/" + branch.slug + "/",
    role = branch.membership__role;
  const t = staffText(lang);
  const [view, change] = useState("orders"),
    [queue, set] = useState<Queue>(),
    [offline, fail] = useState(false);
  const [selected, pick] = useState(""),
    [pending, filter] = useState(false),
    [query, search] = useState(""),
    [page, go] = useState(1),
    [tick, refresh] = useState(0);
  const [sound, enable] = useState(false);
  const { label, maxLength, suffix } = orderSearch(role, query);
  const audio = useRef<AudioContext | null>(null),
    seen = useRef(new Set<string>());
  useEffect(
    () => () => {
      void audio.current?.close();
    },
    [],
  );
  useEffect(() => {
    if (view !== "orders") return;
    let live = true,
      timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const result = await api<Queue>(
          base +
            "orders?page=" +
            page +
            (pending ? "&status=PENDING" : "") +
            suffix,
        );
        if (!live) return;
        const incoming = result.results.filter(
          (r) => r.status === "PENDING" && !seen.current.has(r.id),
        );
        if (incoming.length && sound && audio.current) {
          const ctx = audio.current,
            osc = ctx.createOscillator(),
            gain = ctx.createGain();
          gain.gain.value = 0.07;
          osc.frequency.value = 660;
          osc.connect(gain).connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.18);
        }
        incoming.forEach((r) => seen.current.add(r.id));
        pick((prev) => prev || result.results[0]?.id || "");
        set(result);
        fail(false);
      } catch {
        if (live) fail(true);
      }
      if (live) timer = setTimeout(poll, 4000);
    }
    timer = setTimeout(poll, 120);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [base, pending, suffix, page, tick, view, sound]);
  const rows = queue?.results ?? [],
    active =
      rows.find((r) => r.id === selected) ?? (!selected ? rows[0] : undefined);
  const tabs = [
    "orders",
    ...(["manager", "owner"].includes(role)
      ? ["reports", "catalog", "settings", "zones"]
      : []),
    ...(role === "owner" ? ["team", "audit"] : []),
  ];
  return (
    <div className="console">
      <div className="tabs">
        {tabs.map((key) => (
          <button
            key={key}
            aria-pressed={key === view}
            onClick={() => change(key)}
          >
            {t[key]}
          </button>
        ))}
      </div>
      {view !== "orders" ? (
        <Management key={view} base={base} lang={lang} view={view} />
      ) : (
        <>
          {offline && <div role="alert">{t.offline}</div>}
          <div className="work">
            <section className="queue">
              <div className="pair">
                <h2>
                  {t.orders} · {queue?.count ?? "…"}
                </h2>
                <button
                  className="audio"
                  aria-label={t.sound}
                  aria-pressed={sound}
                  onClick={() => {
                    if (!audio.current) audio.current = new AudioContext();
                    void audio.current.resume();
                    enable(!sound);
                  }}
                >
                  {sound ? <Volume2 /> : <VolumeX />}
                </button>
              </div>
              <input
                type="search"
                aria-label={t[label]}
                placeholder={t[label]}
                maxLength={maxLength}
                autoComplete="off"
                value={query}
                onChange={(e) => {
                  pick("");
                  search(e.target.value);
                  go(1);
                }}
              />
              <div className="switch">
                {[false, true].map((value) => (
                  <button
                    key={String(value)}
                    aria-pressed={value === pending}
                    onClick={() => {
                      pick("");
                      filter(value);
                      go(1);
                    }}
                  >
                    {value ? t.new : t.all}
                  </button>
                ))}
              </div>
              {rows.map((r) => (
                <button
                  className="orderRow"
                  key={r.id}
                  aria-pressed={active?.id === r.id}
                  onClick={() => pick(r.id)}
                >
                  <div className="pair">
                    <bdi>{r.reference}</bdi>
                    <small>
                      {new Date(r.created).toLocaleTimeString(lang + "-DZ", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </small>
                  </div>
                  <div className="pair">
                    <span>
                      {r.status === "PENDING" && <i />}
                      {t[r.status]}
                    </span>
                    {r.total && <b>{money(r.total, lang)}</b>}
                  </div>
                </button>
              ))}
              {queue && !rows.length && <p>{t.none}</p>}
              {queue && queue.count > 40 && (
                <div className="pair">
                  <button
                    aria-label={t.previous}
                    disabled={page === 1}
                    onClick={() => {
                      pick("");
                      go(page - 1);
                    }}
                  >
                    <ChevronLeft />
                  </button>
                  {page}
                  <button
                    aria-label={t.next}
                    disabled={page * 40 >= queue.count}
                    onClick={() => {
                      pick("");
                      go(page + 1);
                    }}
                  >
                    <ChevronRight />
                  </button>
                </div>
              )}
            </section>
            {active ? (
              <OrderDetail
                key={active.id}
                row={active}
                role={role}
                base={base}
                lang={lang}
                reload={() => {
                  if (pending) filter(false);
                  refresh((n) => n + 1);
                }}
              />
            ) : (
              <section className="blank">
                {queue
                  ? rows.length
                    ? t.choose
                    : t.none
                  : messages[lang].loading}
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}
