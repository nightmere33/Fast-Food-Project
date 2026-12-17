"use client";
import {
  useEffect,
  useState,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import { ShoppingBag, UserRound, Pencil, Trash2 } from "lucide-react";
import { z } from "zod";
import { api, type Line, type Config, type Profile } from "@/lib/api";
import type {Quote} from "@/lib/api";
import { labels } from "@/lib/labels";
import { messages, money, type Lang } from "@/lib/messages";
import type { Categories, Product } from "@/lib/catalog";
import { Counter, Sheet } from "./Sheet";
import Builder from "./Builder";
import Checkout, { Tracking } from "./Checkout";
import Account from "./Account";

const saved = z
  .array(
    z.object({
      product: z.string(),
      quantity: z.number().int().min(1).max(25),
      options: z.array(z.string()),
      variant: z.string().optional(),
    }),
  )
  .max(40);
type Panel =
  | "bag"
  | "checkout"
  | "account"
  | "tracking"
  | { product: Product; index?: number };
const Context = createContext<{
  open: (p: Panel) => void;
  count: number;
  account: boolean;
}>({ open: () => {}, count: 0, account: false });
export const useShop = () => useContext(Context);
export function Actions({ lang }: { lang: Lang }) {
  const { open, count, account } = useShop();
  const t = labels(lang);
  return (
    <div className="shopActions">
      {account && (
        <button aria-label={t.account} onClick={() => open("account")}>
          <UserRound size={20} />
        </button>
      )}
      <button
        className="bagButton"
        aria-label={t.bag + " " + count}
        onClick={() => open("bag")}
      >
        <ShoppingBag size={19} />
        {count}
      </button>
    </div>
  );
}
export function Shop({
  children,
  categories,
  lang,
  branch,
}: {
  children: ReactNode;
  categories: Categories;
  lang: Lang;
  branch: string;
}) {
  const t = labels(lang),
    m = messages[lang],
    storage = "cart-v1-" + branch;
  const [lines, set] = useState<Line[]>([]),
    [panel, open] = useState<Panel>(),
    [config, load] = useState<Config>(),
    [profile, update] = useState<Profile>(),
    [token, track] = useState("");
  const products = categories.flatMap((c) => c.products);
  const count = lines.reduce((sum, i) => sum + i.quantity, 0);
  useEffect(() => {
    let live = true;
    function link() {
      const code = location.hash.match(/^#track=([a-f0-9]{64})$/)?.[1];
      if (code) {
        track(code);
        open("tracking");
      } else open((prev) => (prev === "tracking" ? undefined : prev));
    }
    window.addEventListener("hashchange", link);
    void Promise.resolve().then(() => {
      if (!live) return;
      link();
      try {
        set(saved.parse(JSON.parse(localStorage.getItem(storage) ?? "[]")));
      } catch {}
    });
    api<Config>("storefront/" + branch)
      .then((c) => {
        if (live) load(c);
        if (c.accounts)
          return api<Profile>("account").then((p) => {
            if (live) update(p);
          });
      })
      .catch(() => {});
    return () => {
      live = false;
      window.removeEventListener("hashchange", link);
    };
  }, [branch, storage]);
  const [estimate,estimateAs]=useState<{lines:Line[];quote:Quote}>();
  const snapshot=estimate?.lines===lines?estimate.quote.snapshot:undefined;
  useEffect(()=>{
   if(panel!=="bag"||!config?.open||!lines.length)return;
   let active=true;
   const timer=setTimeout(()=>api<Quote>("checkout/quote","POST",{items:lines,branch,language:lang,...config.pickup?{method:"pickup"}:{method:"delivery",zone:config.zones[0]?.slug}}).then(quote=>{if(active)estimateAs({lines,quote})}).catch(()=>{}),180);
   return()=>{active=false;clearTimeout(timer)};
  },[panel,config,lang,lines,branch]);
  function change(next: Line[]) {
    set(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
    } catch {}
  }
  function close() {
    if (panel === "tracking")
      window.history.replaceState(null, "", location.pathname);
    open(undefined);
  }
  function complete(code: string) {
    change([]);
    location.hash = "track=" + code;
    track(code);
    open("tracking");
  }
  function replace(index: number, line: Line) {
    change(lines.map((v, i) => (i === index ? line : v)));
  }
  return (
    <Context.Provider value={{ open, count, account: !!config?.accounts }}>
      {children}
      {count > 0 && !panel && (
        <button className="floating cta" onClick={() => open("bag")}>
          <ShoppingBag size={20} />
          {t.bag} · {count}
        </button>
      )}
      {panel === "account" && (
        <Account
          profile={profile}
          update={update}
          lang={lang}
          close={close}
          repeat={(items) => {
            change([...lines, ...items].slice(0, 40));
            open("bag");
          }}
        />
      )}
      {typeof panel === "object" && (
        <Builder
          product={panel.product}
          initial={panel.index === undefined ? undefined : lines[panel.index]}
          lang={lang}
          close={() => (panel.index === undefined ? close() : open("bag"))}
          save={(line) => {
            if (panel.index === undefined) change([...lines, line]);
            else replace(panel.index, line);
            open("bag");
          }}
        />
      )}
      {panel === "bag" && (
        <Sheet lang={lang} title={t.bag + " · " + count} close={close}>
          {!count ? (
            <p>{t.emptyBag}</p>
          ) : (
            <>
              {lines.map((line, i) => {
                const p = products.find((x) => x.slug === line.product);
                return (
                  <div className="cartRow" key={i}>
                    <div className="pair">
                      <b>{p?.[lang] ?? line.product}</b>
                      <span>
                        {!p?.available ? m.sold : snapshot?money(snapshot.items[i].amount,lang):"…"}
                      </span>
                    </div>
                    <small>
                      {snapshot&&[snapshot.items[i].variant,...snapshot.items[i].options].filter(Boolean).map(o=>o?.[lang]).join(" · ")}
                    </small>
                    <div className="pair">
                      <Counter
                        value={line.quantity}
                        lang={lang}
                        set={(quantity) => replace(i, { ...line, quantity })}
                      />
                      <div className="icons">
                        {p?.available && (
                          <button
                            aria-label={t.edit}
                            onClick={() => open({ product: p, index: i })}
                          >
                            <Pencil size={18} />
                          </button>
                        )}
                        <button
                          aria-label={t.remove}
                          onClick={() =>
                            change(lines.filter((_, n) => i !== n))
                          }
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              {snapshot&&<div className="pair"><b>{t.subtotal}</b><b>{money(snapshot.subtotal,lang)}</b></div>}
              {!config ? (
                <p role="alert">{t.problem}</p>
              ) : (
                <>
                  <button
                    className="cta wide"
                    disabled={
                      !config.open ||
                      (!config.checkout && !config.whatsapp) ||
                      lines.some(
                        (l) =>
                          !products.find((p) => p.slug === l.product)
                            ?.available,
                      )
                    }
                    onClick={() => open("checkout")}
                  >
                    {config.open ? t.checkout : t.closed}
                  </button>
                  {config.accounts && !profile && (
                    <button className="minor" onClick={() => open("account")}>
                      {t.signIn}
                    </button>
                  )}
                </>
              )}
            </>
          )}
          <a href="#menu" className="minor" onClick={close}>
            {t.continue}
          </a>
        </Sheet>
      )}
      {panel === "checkout" && config && (
        <Checkout
          lang={lang}
          profile={profile}
          config={config}
          lines={lines}
          back={() => open("bag")}
          done={complete}
        />
      )}
      {panel === "tracking" && (
        <Tracking
          token={token}
          lang={lang}
          close={close}
          whatsapp={!!config?.whatsapp}
        />
      )}
    </Context.Provider>
  );
}
