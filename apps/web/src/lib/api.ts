import type { Lang } from "./messages";
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  key?: string,
  token?: string,
): Promise<T> {
  const headers: Record<string, string> = {};
  if (method !== "GET")
    headers["X-CSRFToken"] = (await api<{ csrf: string }>("session")).csrf;
  if (key) headers["Idempotency-Key"] = key;
  if (token) headers["X-Order-Token"] = token;
  if (body && !(body instanceof FormData))
    headers["Content-Type"] = "application/json";
  const response = await fetch("/api/v1/" + path, {
    method,
    headers,
    body: body instanceof FormData ? body : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new ApiError(response.status, data?.code ?? "");
  return data;
}
export type Named = Record<Lang, string> & { slug: string };
export type Choice = Named & { available: boolean; extra: string };
export type Choices = {
  available: boolean;
  price: string;
  variants: Choice[];
  groups: (Named & { minimum: number; maximum: number; options: Choice[] })[];
};
export type Config = {
  branch: Named;
  open: boolean;
  pickup: boolean;
  delivery: boolean;
  pickup_note: string;
  instructions: boolean;
  checkout: boolean;
  accounts: boolean;
  mail: boolean;
  demo: boolean;
  whatsapp: boolean;
  minimum: string;
  zones: (Named & { fee: string })[];
};
export type Line = {
  product: string;
  quantity: number;
  variant?: string;
  options: string[];
};
export type Basket = {
  items: Line[];
  method: "pickup" | "delivery";
  zone?: string;
  branch: string;
  language: Lang;
};
export type Snapshot = {
  restaurant: string;
  branch: Named;
  method: "pickup" | "delivery";
  items: (Named & {
    quantity: number;
    variant?: Choice;
    options: Choice[];
    amount: string;
    unit: string;
  })[];
  subtotal: string;
  discount: string;
  delivery: string;
  total: string;
};
export type Quote = { snapshot: Snapshot; quote: string };
export type Order = {
  reference: string;
  status: string;
  payment_status: string;
  snapshot: Snapshot;
  created: string;
  token?: string;
};
export type Profile = {
  first: string;
  last: string;
  phone: string;
  email: string;
  addresses: string[];
  favorites: string[];
  username: string;
};
export type Share = { preview: string; url: string };
