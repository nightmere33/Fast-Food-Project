import { ArrowDown, Globe2, MapPin, Flame } from "lucide-react";
import { brand } from "@/lib/brand";
import { locale, messages, money, type Route } from "@/lib/messages";
import { loadCatalog } from "@/lib/catalog";
import { Actions, Shop } from "@/components/Shop";
import Menu from "@/components/Menu";
import HeroImage from "@/components/HeroImage";

export default async function Store({ params }: Route) {
  const lang = await locale(params);
  const b = brand(),
    t = messages[lang];
  const categories = await loadCatalog();
  const star = categories
    ?.flatMap((c) => c.products)
    .find((p) => p.featured && p.available);
  const title = star?.[lang].split(" ") ?? [];
  const sections = {
    hero: star && (
      <section key="hero" className="hero">
        <div className="wrap scene">
          <HeroImage
            motion={b.motion}
            lang={lang}
            model={b.model && star.slug === "double" && !star.media_url}
            src={
              star.media_url ||
              (star.slug === "double" ? "/food/hero.webp" : star.image)
            }
          />
          <div className="copy">
            <div className="kicker">
              <Flame size={19} fill="currentColor" />
              {t.signature}
            </div>
            <h1>
              {title[0]} <span>{title.slice(1).join(" ")}</span>
            </h1>
            <p>{star[lang === "fr" ? "description_fr" : "description_ar"]}</p>
            <a className="cta" href="#menu">
              {t.cta}
              <ArrowDown size={20} />
            </a>
          </div>
          <div className="seal">
            <bdi>{money(star.price, lang)}</bdi>
          </div>
        </div>
      </section>
    ),
    menu: (
      <section key="menu" className="wrap catalog" id="menu">
        {categories ? (
          <Menu categories={categories} lang={lang} />
        ) : (
          <div role="alert">
            {t.error} <a href={`/${lang}`}>{t.retry}</a>
          </div>
        )}
      </section>
    ),
  };
  return (
    <Shop lang={lang} categories={categories ?? []} branch={b.branch}>
      <header id="home">
        <div className="wrap bar">
          <a className="logo" href="#home" dir="ltr">
            <svg
              viewBox="0 0 48 46"
              width="44"
              aria-hidden="true"
              fill="currentColor"
            >
              <path d="M4 25C5 14 15 14 13 5c5 1 7 6 7 8C25 10 26 4 24 0c11 3 11 14 10 16l5-5q6 5 5 14H4Z M3 29q4-3 10 0t10 0 10 0 12 0v5q-5-3-11 0t-11 0-10 0-10 0Z M5 38h38q-1 7-9 7H14q-8 0-9-7Z" />
            </svg>
            {b.name}
          </a>
          <nav>
            <a href="#home">{t.home}</a>
            <a href="#menu">{t.menu}</a>
            <a href="#info">{t.info}</a>
          </nav>
          <div className="headerControls">
            <a className="language" href={lang === "fr" ? "/ar" : "/fr"}>
              <Globe2 size={18} />
              {lang === "fr" ? "العربية" : "Français"}
            </a>
            <Actions lang={lang} />
          </div>
        </div>
      </header>
      <main>{b.sections.map((key) => sections[key])}</main>
      <footer id="info">
        <div className="wrap flex flex-wrap items-center gap-4 justify-between">
          <strong>{b.name}</strong>
          <span className="flex gap-2">
            <MapPin size={19} />
            {t.city}
          </span>
          {t.demo}
          <a href={`/${lang}/admin`}>{t.staff}</a>
        </div>
      </footer>
    </Shop>
  );
}
