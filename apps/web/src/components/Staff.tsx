"use client";
import { useEffect, useState } from "react";
import { messages, type Lang } from "@/lib/messages";

import Desk, { type Branch } from "./Desk";
type Stats = {
  branches: Branch[];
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
  const [branch, choose] = useState(0);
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
      choose(0);
      show(session.staff ? await request("admin/summary") : undefined);
    } catch {
      fail(true);
    } finally {
      setBusy(false);
    }
  }

  if (stats && !busy)
    return (
      <div className="office">
        <div className="staffTop">
          <h1>
            {t.staff} ·{" "}
            {stats.branches.length === 1 ? (
              stats.branches[0][lang]
            ) : (
              <select
                aria-label={t.info}
                value={branch}
                onChange={(e) => choose(Number(e.target.value))}
              >
                {stats.branches.map((b, i) => (
                  <option key={b.slug} value={i}>
                    {b[lang]}
                  </option>
                ))}
              </select>
            )}
          </h1>
          <span>
            {t.count} · {stats.products}
          </span>
          <button className="minor" onClick={() => change()}>
            {t.logout}
          </button>
        </div>
        {error && <p role="alert">{t.fail}</p>}
        <Desk key={branch} branch={stats.branches[branch]} lang={lang} />
      </div>
    );
  return (
    <section>
      <h1>{t.staff}</h1>
      {error && <p role="alert">{t.fail}</p>}
      {busy ? (
        <p>{t.loading}</p>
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
