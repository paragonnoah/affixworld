/** The listing rate is the host payout. Fees are added for the client, never deducted from the host. */
export function bookingPricing(
  rate: number | string,
  markup: number | string = 0,
  units = 1,
  driverRate: number | string = 0,
  discountPercent = 0
) {
  const cents = Math.round(Number(rate) * 100);
  const extra = Math.round(Number(markup) * 100);
  const driver = Math.round(Number(driverRate) * 100);
  if (
    !Number.isSafeInteger(driver) ||
    driver < 0 ||
    !Number.isSafeInteger(cents) ||
    cents < 0 ||
    !Number.isSafeInteger(extra) ||
    extra < 0 ||
    !Number.isSafeInteger(units) ||
    units < 1
  )
    throw new Error("Invalid booking price");
  const basePrice = ((cents + driver) * units) / 100;
  const clientFee =
    ((Math.round(cents * 0.05) + Math.round(driver * 0.05)) * units) / 100;
  const hostFee =
    ((Math.round(cents * 0.1) + Math.round(driver * 0.1)) * units) / 100;
  const platformMarkup = (extra * units) / 100;
  if (
    !Number.isFinite(discountPercent) ||
    discountPercent < 0 ||
    discountPercent > 100
  )
    throw new Error("Invalid discount");
  if (discountPercent > 0) {
    const factor = 1 - discountPercent / 100;
    const round = (n: number) => Math.round(n * 100) / 100;
    const totalPrice = round(
      (basePrice + hostFee + clientFee + platformMarkup) * factor
    );
    const discountedBase = round(basePrice * factor);
    const discountedHostFee = round(hostFee * factor);
    const discountedClientFee =
      platformMarkup === 0
        ? round(totalPrice - discountedBase - discountedHostFee)
        : Math.min(
            round(clientFee * factor),
            round(totalPrice - discountedBase - discountedHostFee)
          );
    // Reconcile fractional cents into markup so the displayed total always balances.
    const discountedMarkup = round(
      totalPrice - discountedBase - discountedHostFee - discountedClientFee
    );
    return {
      basePrice: discountedBase,
      clientFee: discountedClientFee,
      hostFee: discountedHostFee,
      platformMarkup: discountedMarkup,
      totalPrice,
      hostPayout: discountedBase,
      platformEarnings: round(
        discountedClientFee + discountedHostFee + discountedMarkup
      ),
    };
  }
  return {
    basePrice,
    clientFee,
    hostFee,
    platformMarkup,
    totalPrice:
      Math.round((basePrice + hostFee + clientFee + platformMarkup) * 100) / 100,
    hostPayout: Math.round(basePrice * 100) / 100,
    platformEarnings:
      Math.round((clientFee + hostFee + platformMarkup) * 100) / 100,
  };
}

export function customerListing(row: any, kind: "stay" | "ride") {
  if (!row) return row;
  const { platformMarkup, calendarToken, pricingModel, ...result } = row;
  const field = kind === "stay" ? "pricePerNight" : "pricePerDay";
  result[field] = bookingPricing(
    row[field],
    platformMarkup ?? 0
  ).totalPrice.toFixed(2);
  if (row.compareAtPrice)
    result.compareAtPrice = bookingPricing(
      row.compareAtPrice,
      platformMarkup ?? 0
    ).totalPrice.toFixed(2);
  if (kind === "ride" && row.withDriverPrice)
    result.withDriverPrice = bookingPricing(
      row.withDriverPrice
    ).totalPrice.toFixed(2);
  return result;
}
export function hostListing(row: any) {
  const { platformMarkup, pricingModel, ...result } = row;
  return result;
}
export function storedBookingHostPayout(row: any) {
  const base = Number(row?.basePrice ?? 0);
  if (row?.pricingModel === "net_rate") return Math.round(base * 100) / 100;
  return Math.round((base - Number(row?.hostFee ?? 0)) * 100) / 100;
}
export function customerBooking(row: any) {
  if (!row) return row;
  const { basePrice, clientFee, hostFee, platformMarkup, ...result } = row;
  return result;
}
export function hostBooking(row: any) {
  if (!row) return row;
  const { clientFee, platformMarkup, ...result } = row;
  // Host surfaces show only the agreed host rate, never the customer total.
  return { ...result, totalPrice: storedBookingHostPayout(row) };
}
