import { locale, type Route } from "@/lib/messages";
import { brand } from "@/lib/brand";
import Staff from "@/components/Staff";

export default async function Admin({ params }: Route) {
  const lang = await locale(params);
  return (
    <main className="staff">
      <a href={`/${lang}`}>← {brand().name}</a>
      <Staff lang={lang} />
    </main>
  );
}
