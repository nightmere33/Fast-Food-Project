"use client";
import { useState, useEffect } from "react";
import { api, type Profile, type Line, type Order } from "@/lib/api";
import { messages, money, type Lang } from "@/lib/messages";
import { labels } from "@/lib/labels";
import { Sheet } from "./Sheet";

export default function Account({
  mail,
  profile,
  update,
  close,
  lang,
  repeat,
}: {
  mail: boolean;
  profile?: Profile;
  update: (p?: Profile) => void;
  close: () => void;
  lang: Lang;
  repeat: (items: Line[]) => void;
}) {
  const t = labels(lang),
    m = messages[lang];
  const [register, toggle] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [history, show] = useState<(Order & { total: string })[]>([]);
  useEffect(() => {
    if (profile)
      api<typeof history>("account/orders")
        .then(show)
        .catch(() => fail(t.problem));
  }, [profile, t.problem]);
  async function run(task: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await task();
    } catch {
      fail(t.problem);
    } finally {
      wait(false);
    }
  }
  return (
    <Sheet title={t.account} lang={lang} close={close}>
      {error && <p role="alert">{error}</p>}
      {profile ? (
        <>
          <div className="pair">
            <strong>{profile.username}</strong>
            <button
              disabled={busy}
              className="minor"
              onClick={() =>
                run(async () => {
                  await api("account/logout", "DELETE");
                  update();
                  close();
                })
              }
            >
              {m.logout}
            </button>
          </div>
          <details>
            <summary>{t.profile}</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fields = Object.fromEntries(
                  new FormData(e.currentTarget),
                );
                void run(async () => {
                  const { address, ...values } = fields;
                  update(
                    await api<Profile>("account", "PUT", {
                      ...values,
                      addresses: address
                        ? [address, ...profile.addresses.slice(1)]
                        : profile.addresses.slice(1),
                      favorites: profile.favorites,
                    }),
                  );
                  fail(t.saved);
                });
              }}
            >
              {(["first", "last", "phone", "address"] as const).map((k) => (
                <label key={k}>
                  {t[k]}
                  <input
                    required={k !== "address"}
                    name={k}
                    defaultValue={
                      k === "address" ? profile.addresses[0] : profile[k]
                    }
                  />
                </label>
              ))}
              <button className="cta" disabled={busy}>
                {t.save}
              </button>
            </form>
          </details>
          <h3>{t.history}</h3>
          {history.map((o) => (
            <div className="pair" key={o.reference}>
              <div>
                <bdi>{o.reference}</bdi>
                <small>
                  {t[o.status]} · {money(o.total, lang)}
                </small>
              </div>
              <button
                className="minor"
                disabled={busy}
                onClick={() =>
                  run(async () =>
                    repeat(
                      (
                        await api<{ repeat_cart: { items: Line[] } }>(
                          "account/orders/" + o.reference,
                        )
                      ).repeat_cart.items,
                    ),
                  )
                }
              >
                {t.repeat}
              </button>
            </div>
          ))}
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fields = Object.fromEntries(new FormData(e.currentTarget));
            void run(async () => {
              await api(
                "account/" + (register ? "register" : "login"),
                "POST",
                fields,
              );
              update(await api<Profile>("account"));
            });
          }}
        >
          <label>
            {m.user}
            <input required name="username" autoComplete="username" />
          </label>
          <label>
            {m.pass}
            <input
              required
              minLength={register ? 12 : 1}
              type="password"
              name="password"
              autoComplete={register ? "new-password" : "current-password"}
            />
          </label>
          {register && <small>{t.passwordHint}</small>}
          <button disabled={busy} className="cta wide">
            {register ? t.register : m.login}
          </button>
          <button
            type="button"
            className="minor"
            onClick={() => toggle(!register)}
          >
            {register ? m.login : t.register}
          </button>
        </form>
      )}
      {mail && <Recovery lang={lang} loggedIn={!!profile} />}
    </Sheet>
  );
}

function Recovery({ lang, loggedIn }: { lang: Lang; loggedIn: boolean }) {
  const [sent, set] = useState(false),
    [feedback, notify] = useState(""),
    [busy, wait] = useState(false);
  const t = labels(lang),
    m = messages[lang];
  async function send(form: FormData) {
    wait(true);
    notify("");
    try {
      await api(
        "account/mail/" +
          (sent ? "confirm-" : "") +
          (loggedIn ? "verify" : "reset"),
        "POST",
        Object.fromEntries(form),
      );
      if (sent) notify(t.saved);
      set(!sent);
    } catch {
      notify(t.problem);
    } finally {
      wait(false);
    }
  }
  return (
    <details>
      <summary>{loggedIn ? t.verify : t.recover}</summary>
      <form
        key={String(sent)}
        onSubmit={(e) => {
          e.preventDefault();
          void send(new FormData(e.currentTarget));
        }}
      >
        <label>
          {sent ? t.code : loggedIn ? t.email : m.user}
          <input
            name={sent ? "code" : loggedIn ? "email" : "username"}
            type={!sent && loggedIn ? "email" : "text"}
            required
          />
        </label>
        {sent && !loggedIn && (
          <label>
            {m.pass}
            <input
              type="password"
              minLength={12}
              required
              autoComplete="new-password"
              name="password"
            />
          </label>
        )}
        <button className="minor" disabled={busy}>
          {sent ? t.save : t.sendCode}
        </button>
        {feedback && <p role="status">{feedback}</p>}
      </form>
    </details>
  );
}
