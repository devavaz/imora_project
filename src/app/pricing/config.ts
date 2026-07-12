export type ModalPlan = "1month" | "3month" | "6month";

export const BASE_MONTHLY_PRICE = 59000;
export const USD_EXCHANGE_RATE = 12500;

export function formatCurrency(amount: number) {
  return amount.toLocaleString("uz-UZ").replace(/,/g, " ");
}

export const PLAN_PRICES: Record<ModalPlan, { months: number; totalPrice: number }> = {
  "1month": { months: 1, totalPrice: 59000 },
  "3month": { months: 3, totalPrice: 149000 },
  "6month": { months: 6, totalPrice: 249000 },
};

export function calculatePlanMetrics(planId: ModalPlan) {
  const { months, totalPrice } = PLAN_PRICES[planId];
  const regularPrice = BASE_MONTHLY_PRICE * months;
  const savings = regularPrice - totalPrice;
  const monthlyEquivalent = Math.round(totalPrice / months);
  const usdAmount = Math.round(totalPrice / USD_EXCHANGE_RATE);

  return {
    months,
    totalPrice,
    regularPrice,
    savings,
    monthlyEquivalent,
    usdAmount,
    formattedPrice: formatCurrency(totalPrice),
    formattedMonthly: formatCurrency(monthlyEquivalent),
    formattedSavings: formatCurrency(savings),
  };
}
