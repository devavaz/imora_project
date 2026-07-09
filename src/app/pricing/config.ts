export type ModalPlan = "monthly" | "fivemonth" | "yearly";
export const BASE_MONTHLY_PRICE = 59000;
export const USD_EXCHANGE_RATE = 12500;

export function formatCurrency(amount: number) {
  return amount.toLocaleString("uz-UZ").replace(/,/g, " ");
}

export const PLAN_PRICES: Record<ModalPlan, { months: number; totalPrice: number }> = {
  monthly:   { months: 1,  totalPrice: BASE_MONTHLY_PRICE },
  fivemonth: { months: 5,  totalPrice: 200000 },
  yearly:    { months: 12, totalPrice: 400000 },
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
