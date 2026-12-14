const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Charges for the selected services. Mirrors calculatePricing in
 * Backend/controllers/userControllers/bookingDraft.controller.js, so the
 * customer is shown the same total they are billed (before any coupon).
 */
export const calculateCharges = (itemsTotal, pricing) => {
  const { visitCharge = 0, platformFee = 0, gstPercent = 0, discount = 0 } = pricing;
  const taxable = itemsTotal + visitCharge + platformFee;
  const gst = round2((taxable * gstPercent) / 100);
  return {
    visitCharge,
    platformFee,
    gstPercent,
    gst,
    discount,
    total: Math.max(0, round2(taxable + gst - discount))
  };
};
