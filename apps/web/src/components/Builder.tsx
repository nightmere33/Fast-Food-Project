"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import type { Product } from "@/lib/catalog";
import { api, type Choices, type Line } from "@/lib/api";
import { labels } from "@/lib/labels";
import { messages, money, type Lang } from "@/lib/messages";
import { Counter, Sheet } from "./Sheet";

export default function Builder({
  favorite,
  full,
  toggleFavorite,
  product: p,
  initial,
  lang,
  save,
  close,
}: {
  product: Product;
  initial?: Line;
  favorite?: boolean;
  full: boolean;
  toggleFavorite: () => Promise<void>;
  lang: Lang;
  save: (line: Line) => void;
  close: () => void;
}) {
  const t = labels(lang),
    m = messages[lang];
  const [choices, load] = useState<Choices>(),
    [error, fail] = useState(false);
  const [favoriteError, warn] = useState(false);
  const [quantity, set] = useState(initial?.quantity ?? 1);
  const [variant, choose] = useState(initial?.variant);
  const [options, select] = useState(initial?.options ?? []);
  useEffect(() => {
    let live = true;
    api<Choices>("catalog/" + p.slug + "/choices")
      .then((data) => {
        if (!live) return;
        load(data);
        const available = data.groups.flatMap((g) =>
          g.options.filter((o) => o.available).map((o) => o.slug),
        );
        select((prev) => prev.filter((key) => available.includes(key)));
        choose((v) =>
          data.variants.some((o) => o.available && o.slug === v)
            ? v
            : undefined,
        );
      })
      .catch(() => fail(true));
    return () => {
      live = false;
    };
  }, [p.slug]);
  const valid =
    choices &&
    choices.available &&
    (!choices.variants.length || variant) &&
    choices.groups.every((g) => {
      const n = g.options.filter((o) => options.includes(o.slug)).length;
      return n >= g.minimum && n <= g.maximum;
    });
  const selected = choices
    ? [
        ...choices.variants.filter((o) => o.slug === variant),
        ...choices.groups.flatMap((g) =>
          g.options.filter((o) => options.includes(o.slug)),
        ),
      ]
    : [];
  const amount =
    (Number(choices?.price ?? p.price) +
      selected.reduce((n, o) => n + Number(o.extra), 0)) *
    quantity;
  return (
    <Sheet title={p[lang]} close={close} lang={lang}>
      <Image
        className="dish"
        src={p.media_url || p.image}
        alt=""
        width={300}
        height={240}
        unoptimized
      />
      <p>{p[lang === "ar" ? "description_ar" : "description_fr"]}</p>
      {error ? (
        <p role="alert">{t.problem}</p>
      ) : !choices ? (
        <p>{m.loading}</p>
      ) : !choices.available ? (
        <strong>{m.sold}</strong>
      ) : (
        <>
          {[
            ...(choices.variants.length
              ? [
                  {
                    slug: "",
                    minimum: 1,
                    maximum: 1,
                    options: choices.variants,
                    fr: t.variant,
                    ar: t.variant,
                  },
                ]
              : []),
            ...choices.groups,
          ].map((g) => (
            <fieldset key={g.slug}>
              <legend>
                {g[lang]}{" "}
                <small>
                  {g.minimum ? t.required : t.optional} · {g.minimum}–
                  {g.maximum}
                </small>
              </legend>
              {g.options.map((o) => {
                const checked = g.slug
                  ? options.includes(o.slug)
                  : variant === o.slug;
                const single = g.maximum === 1;
                return (
                  <label className="option" key={o.slug}>
                    <input
                      type={single && g.minimum ? "radio" : "checkbox"}
                      name={g.slug || "variant"}
                      disabled={
                        !o.available ||
                        (!single &&
                          !checked &&
                          g.options.filter((x) => options.includes(x.slug))
                            .length >= g.maximum)
                      }
                      checked={checked}
                      onChange={() => {
                        if (!g.slug) return choose(o.slug);
                        const kept = options.filter((k) =>
                          single
                            ? !g.options.some((x) => x.slug === k)
                            : k !== o.slug,
                        );
                        select(checked ? kept : [...kept, o.slug]);
                      }}
                    />
                    <span>{o[lang]}</span>
                    <small>
                      {!o.available
                        ? m.sold
                        : Number(o.extra) > 0
                          ? "+ " + money(o.extra, lang)
                          : ""}
                    </small>
                  </label>
                );
              })}
            </fieldset>
          ))}
          {favorite !== undefined && (
            <button
              className="minor"
              aria-pressed={favorite}
              onClick={() =>
                toggleFavorite()
                  .then(() => warn(false))
                  .catch(() => warn(true))
              }
            >
              {favorite ? "♥" : "♡"} {t.favorite}
            </button>
          )}
          {favoriteError && <p role="alert">{t.completeProfile}</p>}
          {full && <p role="alert">{t.full}</p>}
          <div className="pair">
            <Counter lang={lang} value={quantity} set={set} />
            <strong>{money(String(amount), lang)}</strong>
          </div>
          <button
            className="cta wide"
            disabled={!valid || full}
            onClick={() =>
              save({ product: p.slug, quantity, variant, options })
            }
          >
            {initial ? t.save : t.add}
          </button>
        </>
      )}
    </Sheet>
  );
}
