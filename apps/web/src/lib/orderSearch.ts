export function orderSearch(role: string, query: string) {
  const sales = ["owner", "manager", "cashier"].includes(role);
  const key = sales ? "q" : "reference";
  const term = query.trim();
  return {
    label: sales ? "customerSearch" : "search",
    maxLength: sales ? 80 : 40,
    suffix: term ? `&${key}=${encodeURIComponent(term)}` : "",
  };
}
