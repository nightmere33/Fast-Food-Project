import { notFound } from "next/navigation";
export type Lang = "fr" | "ar";
export type Route = { params: Promise<{ lang: string }> };
export async function locale(params: Route["params"]): Promise<Lang> {
  const { lang } = await params;
  if (lang !== "ar" && lang !== "fr") notFound();
  return lang;
}
export const messages = {
  fr: {
    home: "Accueil",
    menu: "La carte",
    info: "Le restaurant",
    cta: "Voir le menu",
    signature: "Le burger signature",
    all: "Tout",
    search: "Rechercher",
    empty: "Aucun produit trouvé",
    close: "Fermer",
    sold: "Indisponible",
    error: "La carte est indisponible.",
    retry: "Réessayer",
    demo: "Restaurant fictif · Commandes de démonstration uniquement",
    city: "Alger Centre",
    staff: "Espace équipe",
    user: "Identifiant",
    pass: "Mot de passe",
    login: "Connexion",
    logout: "Déconnexion",
    fail: "Accès refusé ou service indisponible.",
    count: "Produits",
    available: "Disponibles",
    loading: "Chargement…",
    unit: "DA",
    popular: "Signature",
    details: "Voir les détails",
  },
  ar: {
    home: "الرئيسية",
    menu: "القائمة",
    info: "المطعم",
    cta: "تصفّح القائمة",
    signature: "برغرنا المميز",
    all: "الكل",
    search: "بحث",
    empty: "لا توجد نتائج",
    close: "إغلاق",
    sold: "غير متوفر",
    error: "القائمة غير متاحة.",
    retry: "حاول مجدداً",
    demo: "مطعم افتراضي · طلبات تجريبية فقط",
    city: "الجزائر الوسطى",
    staff: "فضاء الفريق",
    user: "اسم المستخدم",
    pass: "كلمة المرور",
    login: "تسجيل الدخول",
    logout: "تسجيل الخروج",
    fail: "تعذّر الدخول أو الخدمة غير متوفرة.",
    count: "المنتجات",
    available: "المتوفر",
    loading: "جار التحميل…",
    unit: "دج",
    popular: "مميز",
    details: "عرض التفاصيل",
  },
};
export function money(price: string, lang: Lang) {
  return (
    new Intl.NumberFormat(lang + "-DZ", { maximumFractionDigits: 2 }).format(
      Number(price),
    ) +
    " " +
    messages[lang].unit
  );
}
