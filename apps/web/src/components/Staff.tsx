"use client";
import { useEffect, useState } from "react";
import { messages, type Lang } from "@/lib/messages";

type Stats = {
  branches: Record<Lang, string>[];
  products: number;
  available: number;
};
async function request(
  path: string,
  method = "GET",
  csrf = "",
  data?: FormData,
) {
  const response = await fetch("/api/v1/" + path, {
    method,
    cache: "no-store",
    headers: { "X-CSRFToken": csrf },
    body: data,
  });
  if (!response.ok) throw Error();
  return response.json();
}

export default function Staff({ lang }: { lang: Lang }) {
  const t = messages[lang];
  const [stats, show] = useState<Stats>();
  const [busy, setBusy] = useState(true);
  const [error, fail] = useState(false);

  useEffect(() => {
    let live = true;
    request("session")
      .then(async (session) => {
        if (session.staff) {
          const stats = await request("admin/summary");
          if (live) show(stats);
        }
      })
      .catch(() => {
        if (live) fail(true);
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, []);

  async function change(form?: FormData) {
    setBusy(true);
    fail(false);
    try {
      const { csrf } = await request("session");
      const session = await request(
        "session",
        form ? "POST" : "DELETE",
        csrf,
        form,
      );
      show(session.staff ? await request("admin/summary") : undefined);
    } catch {
      fail(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>{t.staff}</h1>
      {error && <p role="alert">{t.fail}</p>}
      {busy ? (
        <p>{t.loading}</p>
      ) : stats ? (
        <div>
          {stats.branches.map((b, i) => (
            <strong key={i}>{b[lang]}</strong>
          ))}
          <p>
            {t.count} · {stats.products}
          </p>
          <p>
            {t.available} · {stats.available}
          </p>
          <button className="cta" onClick={() => change()}>
            {t.logout}
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            change(new FormData(e.currentTarget));
          }}
        >
          <label>
            {t.user}
            <input required name="username" autoComplete="username" />
          </label>
          <label>
            {t.pass}
            <input
              required
              name="password"
              type="password"
              autoComplete="current-password"
            />
          </label>
          <button className="cta">{t.login}</button>
        </form>
      )}
    </section>
  );
}
