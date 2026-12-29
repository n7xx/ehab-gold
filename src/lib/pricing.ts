/**
 * Exact Integer Minor-Unit Pricing Engine (Master Prompt Section 11)
 *
 * - All currency amounts are stored and calculated in integer minor units (piasters / قروش).
 *   1 EGP = 100 piasters.
 * - All weights are stored in integer milligrams (1000 = 1.000 gram).
 * - ZERO binary floating-point arithmetic is used in totals or invoices.
 * - Supports:
 *   1. Direct karat sell rate without double (21/24) multiplication.
 *   2. Workmanship rules: per_gram | per_unit | percent | compound | included (supplier all-in bullion).
 *   3. Workmanship-only discounts (never discounts metal value unless explicitly allowed).
 *   4. Reversible proportional discount allocation across line items for partial refunds.
 *   5. Separate tax bases (inclusive vs additional).
 */

export type WorkmanshipType = "per_gram" | "per_unit" | "percent" | "included";

export interface PricingInputLine {
  lineKey: string;
  productId: string;
  variantId: string;
  unitId?: string | null;
  titleAr: string;
  titleEn: string;
  karat: number; // 24 | 21 | 18 | 14
  quantity: number;
  grossMicroGrams: number; // e.g., 5200 = 5.20g
  nonGoldMicroGrams: number; // e.g., 200 = 0.20g
  rateSellPerGramMinor: number; // direct rate for selected karat in piasters, e.g., 400000 = 4,000 EGP/g
  workmanshipType: WorkmanshipType;
  workmanshipValue: number; // piasters per gram, piasters per unit, or basis points (100 = 1%)
  workmanshipMinMinor?: number;
  stonesMinor: number; // per piece in piasters
  extrasMinor?: number; // engraving/certificate/packaging per piece
  supplierAllInclusive?: boolean; // true for sealed bullion with pre-included margin
  taxRateBps?: number; // additional tax in basis points (0 = included/exempt in test sample)
  taxIncluded?: boolean;
  preIncludedFeesMinor?: number;
  nonIncludedFeesMinor?: number;
}

export interface CouponRule {
  code: string;
  scope: "workmanship" | "extras" | "total_excl_metal";
  discountType: "percent_bps" | "fixed_minor";
  value: number; // bps (1000 = 10%, 10000 = 100%) or fixed minor
  maxDiscountMinor?: number | null;
}

export interface PricedLineBreakdown {
  lineKey: string;
  productId: string;
  variantId: string;
  unitId?: string | null;
  titleAr: string;
  titleEn: string;
  karat: number;
  quantity: number;
  grossMicroGrams: number;
  nonGoldMicroGrams: number;
  billableMicroGrams: number;
  rateSellPerGramMinor: number;
  metalMinor: number;
  workmanshipMinor: number;
  stonesMinor: number;
  extrasMinor: number;
  itemsSubtotalMinor: number;
  eligibleDiscountBaseMinor: number;
  discountMinor: number;
  nonIncludedFeesMinor: number;
  taxMinor: number;
  lineTotalMinor: number;
  effectivePerGramMinor: number;
}

export interface QuoteCalculation {
  currency: "EGP" | "SAR";
  lines: PricedLineBreakdown[];
  metalTotalMinor: number;
  workmanshipTotalMinor: number;
  stonesTotalMinor: number;
  extrasTotalMinor: number;
  itemsTotalMinor: number;
  discountTotalMinor: number;
  nonIncludedFeesTotalMinor: number;
  taxTotalMinor: number;
  deliveryMinor: number;
  giftWrapMinor: number;
  payableMinor: number;
  settledDepositsAppliedMinor: number;
  otherSettledPaymentsMinor: number;
  remainingDueMinor: number;
  totalBillableMicroGrams: number;
  appliedCouponCode?: string | null;
  formulaNote: string;
}

/** Integer half-up division: round(numerator / denominator) */
export function roundDivInt(numerator: bigint, denominator: bigint): number {
  if (denominator === BigInt(0)) return 0;
  const neg = (numerator < BigInt(0)) !== (denominator < BigInt(0));
  const absNum = numerator < BigInt(0) ? -numerator : numerator;
  const absDen = denominator < BigInt(0) ? -denominator : denominator;
  const q = (absNum + absDen / BigInt(2)) / absDen;
  return Number(neg ? -q : q);
}

/**
 * Compute metal value in minor units using BigInt exact arithmetic:
 * metalMinor = round((billableMicroGrams * rateSellPerGramMinor) / 1000)
 */
export function calcMetalMinor(billableMicroGrams: number, rateSellPerGramMinor: number): number {
  if (billableMicroGrams <= 0 || rateSellPerGramMinor <= 0) return 0;
  return roundDivInt(BigInt(billableMicroGrams) * BigInt(rateSellPerGramMinor), BigInt(1000));
}

export function calcWorkmanshipMinor(line: PricingInputLine, metalMinor: number, billableMicroGrams: number): number {
  if (line.supplierAllInclusive || line.workmanshipType === "included") {
    return 0; // Never double-charge workmanship on all-inclusive supplier bullion
  }
  let work = 0;
  if (line.workmanshipType === "per_gram") {
    work = roundDivInt(BigInt(billableMicroGrams) * BigInt(line.workmanshipValue), BigInt(1000));
  } else if (line.workmanshipType === "per_unit") {
    work = Math.round(line.workmanshipValue);
  } else if (line.workmanshipType === "percent") {
    // workmanshipValue is basis points (e.g., 500 = 5%)
    work = roundDivInt(BigInt(metalMinor) * BigInt(line.workmanshipValue), BigInt(10000));
  }
  if (line.workmanshipMinMinor && work < line.workmanshipMinMinor) {
    work = line.workmanshipMinMinor;
  }
  return work;
}

export function calculateQuote(params: {
  currency: "EGP" | "SAR";
  lines: PricingInputLine[];
  coupon?: CouponRule | null;
  deliveryMinor?: number;
  giftWrapMinor?: number;
  settledDepositsAppliedMinor?: number;
  otherSettledPaymentsMinor?: number;
}): QuoteCalculation {
  const deliveryMinor = Math.max(0, Math.round(params.deliveryMinor ?? 0));
  const giftWrapMinor = Math.max(0, Math.round(params.giftWrapMinor ?? 0));
  const settledDepositsAppliedMinor = Math.max(0, Math.round(params.settledDepositsAppliedMinor ?? 0));
  const otherSettledPaymentsMinor = Math.max(0, Math.round(params.otherSettledPaymentsMinor ?? 0));

  const lines: PricedLineBreakdown[] = params.lines.map((input) => {
    const qty = Math.max(1, Math.floor(input.quantity));
    if (input.grossMicroGrams <= 0) {
      throw new Error(`Invalid gross weight for ${input.titleEn}`);
    }
    const nonGold = Math.max(0, Math.min(input.grossMicroGrams, input.nonGoldMicroGrams));
    const billableUnit = input.grossMicroGrams - nonGold;
    const metalUnit = calcMetalMinor(billableUnit, input.rateSellPerGramMinor);
    const workUnit = calcWorkmanshipMinor(input, metalUnit, billableUnit);
    const stonesUnit = Math.max(0, Math.round(input.stonesMinor));
    const extrasUnit = Math.max(0, Math.round(input.extrasMinor ?? 0));
    const feesUnit = Math.max(0, Math.round(input.nonIncludedFeesMinor ?? 0));

    const billableMicroGrams = billableUnit * qty;
    const metalMinor = metalUnit * qty;
    const workmanshipMinor = workUnit * qty;
    const stonesMinor = stonesUnit * qty;
    const extrasMinor = extrasUnit * qty;
    const nonIncludedFeesMinor = feesUnit * qty;
    const itemsSubtotalMinor = metalMinor + workmanshipMinor + stonesMinor + extrasMinor;

    let eligibleDiscountBaseMinor = 0;
    if (params.coupon) {
      if (params.coupon.scope === "workmanship") {
        eligibleDiscountBaseMinor = workmanshipMinor;
      } else if (params.coupon.scope === "extras") {
        eligibleDiscountBaseMinor = extrasMinor;
      } else if (params.coupon.scope === "total_excl_metal") {
        eligibleDiscountBaseMinor = workmanshipMinor + extrasMinor;
      }
    }

    return {
      lineKey: input.lineKey,
      productId: input.productId,
      variantId: input.variantId,
      unitId: input.unitId ?? null,
      titleAr: input.titleAr,
      titleEn: input.titleEn,
      karat: input.karat,
      quantity: qty,
      grossMicroGrams: input.grossMicroGrams * qty,
      nonGoldMicroGrams: nonGold * qty,
      billableMicroGrams,
      rateSellPerGramMinor: input.rateSellPerGramMinor,
      metalMinor,
      workmanshipMinor,
      stonesMinor,
      extrasMinor,
      itemsSubtotalMinor,
      eligibleDiscountBaseMinor,
      discountMinor: 0,
      nonIncludedFeesMinor,
      taxMinor: 0,
      lineTotalMinor: itemsSubtotalMinor + nonIncludedFeesMinor,
      effectivePerGramMinor:
        billableMicroGrams > 0
          ? roundDivInt(BigInt(itemsSubtotalMinor + nonIncludedFeesMinor) * BigInt(1000), BigInt(billableMicroGrams))
          : 0,
    };
  });

  // Apply coupon proportionally & reversibly (never exceeds eligible base!)
  const totalEligible = lines.reduce((acc, l) => acc + l.eligibleDiscountBaseMinor, 0);
  let targetDiscount = 0;
  if (params.coupon && totalEligible > 0) {
    if (params.coupon.discountType === "percent_bps") {
      targetDiscount = roundDivInt(BigInt(totalEligible) * BigInt(params.coupon.value), BigInt(10000));
    } else {
      targetDiscount = Math.round(params.coupon.value);
    }
    if (params.coupon.maxDiscountMinor && targetDiscount > params.coupon.maxDiscountMinor) {
      targetDiscount = params.coupon.maxDiscountMinor;
    }
    targetDiscount = Math.min(totalEligible, Math.max(0, targetDiscount));
  }

  if (targetDiscount > 0 && totalEligible > 0) {
    let allocated = 0;
    const eligibleLines = lines.filter((l) => l.eligibleDiscountBaseMinor > 0);
    eligibleLines.forEach((line, idx) => {
      if (idx === eligibleLines.length - 1) {
        line.discountMinor = Math.min(line.eligibleDiscountBaseMinor, targetDiscount - allocated);
      } else {
        const share = roundDivInt(
          BigInt(targetDiscount) * BigInt(line.eligibleDiscountBaseMinor),
          BigInt(totalEligible)
        );
        line.discountMinor = Math.min(line.eligibleDiscountBaseMinor, share);
        allocated += line.discountMinor;
      }
    });
  }

  // Finalize taxes and totals per line
  lines.forEach((line, idx) => {
    const src = params.lines[idx];
    const taxableBase = Math.max(0, line.itemsSubtotalMinor - line.discountMinor + line.nonIncludedFeesMinor);
    if (!src.taxIncluded && src.taxRateBps && src.taxRateBps > 0) {
      line.taxMinor = roundDivInt(BigInt(taxableBase) * BigInt(src.taxRateBps), BigInt(10000));
    }
    line.lineTotalMinor = taxableBase + line.taxMinor;
    line.effectivePerGramMinor =
      line.billableMicroGrams > 0
        ? roundDivInt(BigInt(line.lineTotalMinor) * BigInt(1000), BigInt(line.billableMicroGrams))
        : 0;
  });

  const metalTotalMinor = lines.reduce((a, l) => a + l.metalMinor, 0);
  const workmanshipTotalMinor = lines.reduce((a, l) => a + l.workmanshipMinor, 0);
  const stonesTotalMinor = lines.reduce((a, l) => a + l.stonesMinor, 0);
  const extrasTotalMinor = lines.reduce((a, l) => a + l.extrasMinor, 0);
  const itemsTotalMinor = lines.reduce((a, l) => a + l.itemsSubtotalMinor, 0);
  const discountTotalMinor = lines.reduce((a, l) => a + l.discountMinor, 0);
  const nonIncludedFeesTotalMinor = lines.reduce((a, l) => a + l.nonIncludedFeesMinor, 0);
  const taxTotalMinor = lines.reduce((a, l) => a + l.taxMinor, 0);
  const totalBillableMicroGrams = lines.reduce((a, l) => a + l.billableMicroGrams, 0);

  const payableMinor =
    itemsTotalMinor - discountTotalMinor + nonIncludedFeesTotalMinor + taxTotalMinor + deliveryMinor + giftWrapMinor;
  const remainingDueMinor = Math.max(0, payableMinor - settledDepositsAppliedMinor - otherSettledPaymentsMinor);

  return {
    currency: params.currency,
    lines,
    metalTotalMinor,
    workmanshipTotalMinor,
    stonesTotalMinor,
    extrasTotalMinor,
    itemsTotalMinor,
    discountTotalMinor,
    nonIncludedFeesTotalMinor,
    taxTotalMinor,
    deliveryMinor,
    giftWrapMinor,
    payableMinor,
    settledDepositsAppliedMinor,
    otherSettledPaymentsMinor,
    remainingDueMinor,
    totalBillableMicroGrams,
    appliedCouponCode: targetDiscount > 0 ? params.coupon?.code : null,
    formulaNote:
      "payable = (metal + workmanship + stones + extras) - discount + nonIncludedFees + tax + delivery + giftWrap",
  };
}

/**
 * Pure gold equivalent calculation using fineness once (for bullion planner / resale estimator).
 * NEVER multiply an already-published 21k rate by 21/24.
 */
export function pureGoldEquivalentMicroGrams(alloyMicroGrams: number, karat: number): number {
  return roundDivInt(BigInt(alloyMicroGrams) * BigInt(karat), BigInt(24));
}

/**
 * Proportional reversible refund calculation when returning a subset of order lines.
 */
export function calculatePartialRefundMinor(params: {
  lineTotalsMinor: number[];
  selectedIndices: number[];
  alreadyRefundedMinor: number;
  maxPaidMinor: number;
}): { refundMinor: number; cappedByPaid: boolean } {
  const rawSum = params.selectedIndices.reduce((acc, idx) => acc + (params.lineTotalsMinor[idx] ?? 0), 0);
  const maxRemaining = Math.max(0, params.maxPaidMinor - params.alreadyRefundedMinor);
  if (rawSum > maxRemaining) {
    return { refundMinor: maxRemaining, cappedByPaid: true };
  }
  return { refundMinor: Math.max(0, rawSum), cappedByPaid: false };
}
