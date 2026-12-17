"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { messages, money, type Lang } from "@/lib/messages";
import { staffText } from "@/lib/staffText";

type Entry = Record<string, string | boolean | number | number[] | null> & {
  id: number;
};
type Report = {
  orders: number;
  cash_collected: string;
  cash_due: string;
  completed_sales: string;
  top_products: [string, number][];
};
const resources: Record<string, string[]> = {
  products: [
    "slug",
    "fr",
    "ar",
    "description_fr",
    "description_ar",
    "category",
    "image",
    "groups",
    "price",
    "available",
    "featured",
    "position",
  ],
  categories: ["slug", "fr", "ar", "position"],
  groups: ["slug", "fr", "ar", "minimum", "maximum"],
  options: ["slug", "fr", "ar", "group", "extra", "available"],
  variants: ["slug", "fr", "ar", "product", "extra", "available"],
  zones: ["slug", "fr", "ar", "fee"],
  hours: ["weekday", "start", "end"],
  closures: ["date"],
  policy: [
    "restaurant_name",
    "contact_number",
    "paused",
    "pickup",
    "pickup_note",
    "delivery",
    "checkout",
    "minimum",
    "free_from",
    "discount",
    "discount_from",
    "instructions",
    "whatsapp",
    "emails",
    "receipt_width",
  ],
  team: ["username", "password", "role"],
};
const toggles = [
  "available",
  "featured",
  "paused",
  "pickup",
  "delivery",
  "checkout",
  "instructions",
  "emails",
];
const roles = ["owner", "manager", "cashier", "driver", "kitchen"];

export default function Management({
  view,
  base,
  lang,
}: {
  view: string;
  base: string;
  lang: Lang;
}) {
  const t = staffText(lang),
    m = messages[lang];
  const tabs =
    view === "catalog"
      ? ["products", "categories", "groups", "options", "variants"]
      : view === "settings"
        ? ["policy", "hours", "closures"]
        : [view];
  const [resource, select] = useState(tabs[0]);
  const [rows, show] = useState<Entry[]>([]),
    [report, stats] = useState<Report>(),
    [message, notify] = useState(""),
    [editing, edit] = useState<number>(),
    [busy, wait] = useState(false),
    [tick, refresh] = useState(0);
  const [dates, filter] = useState("");
  const url =
    base +
    (["team", "audit", "reports"].includes(resource)
      ? resource
      : "manage/" + resource);
  useEffect(() => {
    let live = true;
    api<Entry[] | Report>(url + dates)
      .then((data) => {
        if (!live) return;
        if (Array.isArray(data)) show(data);
        else stats(data);
      })
      .catch(() => {
        if (live) notify(t.problem);
      });
    return () => {
      live = false;
    };
  }, [url, dates, tick, t.problem]);
  async function save(id: number, form?: FormData) {
    if (!form && !confirm(t.deletePrompt)) return;
    wait(true);
    notify("");
    try {
      const data: Record<string, unknown> = {};
      if (form) {
        for (const k of resources[resource]) {
          if (id && resource === "team" && k !== "role") continue;
          const v = String(form.get(k) ?? "").trim();
          data[k] = toggles.includes(k)
            ? form.has(k)
            : k === "groups"
              ? v.split(",").filter(Boolean).map(Number)
              : k === "free_from" && !v
                ? null
                : v;
        }
      }
      const result = await api<Entry>(
        url + (id ? "/" + id : ""),
        !form ? "DELETE" : id ? "PATCH" : "POST",
        form ? data : undefined,
      );
      const photo = form?.get("file");
      if (photo instanceof File && photo.size) {
        const upload = new FormData();
        upload.set("file", photo);
        await api(
          base + "products/" + (id || result.id) + "/photo",
          "POST",
          upload,
        );
      }
      notify(t.saved);
      edit(undefined);
      refresh((n) => n + 1);
    } catch {
      notify(t.problem);
    } finally {
      wait(false);
    }
  }
  function editor(row: Entry) {
    return (
      <form
        className="editor"
        key={row.id}
        onSubmit={(e) => {
          e.preventDefault();
          void save(row.id, new FormData(e.currentTarget));
        }}
      >
        {resources[resource]
          .filter((k) => resource !== "team" || !row.id || k === "role")
          .map((k) => (
            <label key={k}>
              {t[k === "checkout" ? "checkoutEnabled" : k] ??
                m[k as keyof typeof m] ??
                k}
              {toggles.includes(k) ? (
                <input
                  name={k}
                  type="checkbox"
                  defaultChecked={Boolean(row[k] ?? k === "available")}
                />
              ) : k === "role" ? (
                <select name={k} defaultValue={String(row[k] ?? "cashier")}>
                  {roles.map((role) => (
                    <option key={role} value={role}>
                      {t[role]}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  name={k}
                  type={
                    k === "date"
                      ? "date"
                      : k === "password"
                        ? "password"
                        : ["start", "end"].includes(k)
                          ? "time"
                          : "text"
                  }
                  defaultValue={String(row[k] ?? "")}
                />
              )}
            </label>
          ))}
        {resource === "products" && (
          <label>
            {t.photo}
            <input
              type="file"
              name="file"
              accept="image/jpeg,image/png,image/webp"
            />
          </label>
        )}
        <div className="commands">
          <button className="cta" disabled={busy}>
            {t.save}
          </button>
          {row.id > 0 && resource !== "policy" && (
            <button type="button" disabled={busy} onClick={() => save(row.id)}>
              {t.remove}
            </button>
          )}
        </div>
      </form>
    );
  }
  return (
    <section className="manager">
      {tabs.length > 1 && (
        <div className="tabs">
          {tabs.map((k) => (
            <button
              key={k}
              aria-pressed={resource === k}
              onClick={() => {
                show([]);
                edit(undefined);
                notify("");
                select(k);
              }}
            >
              {t[k] ?? k}
            </button>
          ))}
        </div>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {view === "reports" ? (
        <>
          <form
            className="commands"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              filter("?start=" + d.get("start") + "&end=" + d.get("end"));
            }}
          >
            {["start", "end"].map((k) => (
              <label key={k}>
                {t[k]}
                <input name={k} required type="date" />
              </label>
            ))}
            <button>{t.reports}</button>
            <a className="minor" href={"/api/v1/" + base + "export" + dates}>
              {t.export}
            </a>
          </form>
          {report && (
            <>
              <h2>{dates ? report.orders : t.today + " · " + report.orders}</h2>
              {(["cash_collected", "cash_due", "completed_sales"] as const).map(
                (k) => (
                  <p className="pair" key={k}>
                    {t[k]}
                    <b>{money(report[k], lang)}</b>
                  </p>
                ),
              )}
              {report.top_products.map(([slug, count]) => (
                <p className="pair" key={slug}>
                  {slug}
                  <strong>× {count}</strong>
                </p>
              ))}
            </>
          )}
        </>
      ) : resource === "audit" ? (
        rows.map((r, i) => (
          <p className="pair" key={i}>
            <b>
              {String(r.action)} · #{r.actor_id}
            </b>
            <span>{String(r.target)}</span>
            <small>
              {new Date(String(r.created)).toLocaleString(lang + "-DZ")}
            </small>
          </p>
        ))
      ) : (
        <>
          {resource !== "policy" && (
            <button
              className="minor"
              onClick={() => edit(editing === 0 ? undefined : 0)}
            >
              + {t[resource] ?? resource}
            </button>
          )}
          {editing === 0 && editor({ id: 0 })}
          {rows.map((row) => (
            <div key={row.id} className="entry">
              {resource !== "policy" && (
                <button
                  className="pair"
                  onClick={() => edit(editing === row.id ? undefined : row.id)}
                >
                  <strong>
                    #{row.id} ·{" "}
                    {String(
                      row[lang] ??
                        row.user__username ??
                        row.date ??
                        row.weekday + " · " + row.start + "–" + row.end,
                    )}
                  </strong>
                  <span>
                    {row.available === false
                      ? m.sold
                      : row.price
                        ? money(String(row.price), lang)
                        : row.role
                          ? t[String(row.role)]
                          : t.edit}
                  </span>
                </button>
              )}
              {(editing === row.id || resource === "policy") && editor(row)}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
