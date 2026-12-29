const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** Shows cents only when there are any: $350, $212.50. */
export const formatMoney = (value: number): string =>
  (Math.round(value * 100) % 100 === 0 ? whole : exact).format(value);

export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;
