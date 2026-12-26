"use client";
import Image from "next/image";
import { useShop } from "./Shop";
import { menuItems } from "@/lib/menuItems";
import { useState } from "react";
import {
  ArrowUpRight,
  Search,
  LayoutGrid,
  Hamburger,
  Drumstick,
  GlassWater,
  Utensils,
} from "lucide-react";
import type { Categories } from "@/lib/catalog";
import { messages, money, type Lang } from "@/lib/messages";

const icons: Record<string, typeof Search> = {
  burgers: Hamburger,
  chicken: Drumstick,
  sides: Utensils,
  drinks: GlassWater,
};
export default function Menu({
  categories,
  lang,
}: {
  categories: Categories;
  lang: Lang;
}) {
  const t = messages[lang];
  const [filter, choose] = useState("");
  const [query, search] = useState("");
  const { open } = useShop();
  const items = menuItems(categories, lang, filter, query);
  return (
    <>
      <div className="tools">
        <h2>
          {t.menu}
          <span>.</span>
        </h2>
        <div className="filters" role="group" aria-label={t.menu}>
          {[{ slug: "", fr: t.all, ar: t.all }, ...categories].map((c) => {
            const Icon = icons[c.slug] ?? LayoutGrid;
            return (
              <button
                key={c.slug}
                aria-pressed={filter === c.slug}
                onClick={() => choose(c.slug)}
              >
                <Icon size={18} />
                {c[lang]}
              </button>
            );
          })}
        </div>
        <label>
          <Search size={19} />
          <input
            aria-label={t.search}
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder={t.search}
          />
        </label>
      </div>
      {!items.length && (
        <div className="emptyMenu">
          <p role="status">{t.empty}</p>
          {(filter || query) && (
            <button onClick={() => { choose(""); search(""); }}>
              {lang === "fr" ? "Voir toute la carte" : "عرض القائمة كاملة"}
            </button>
          )}
        </div>
      )}
      <div className="tiles">
        {items.map((p) => (
          <button
            key={p.slug}
            className="tile"
            data-available={p.available}
            onClick={() => {
              open({ product: p });
            }}
          >
            <Image
              src={p.media_url || p.image}
              alt=""
              width={312}
              height={312}
              unoptimized
            />
            {(!p.available || p.featured) && (
              <small>{p.available ? t.popular : t.sold}</small>
            )}
            <strong>{p[lang]}</strong>
            <span>
              {money(p.price, lang)} <ArrowUpRight aria-label={t.details} />
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
