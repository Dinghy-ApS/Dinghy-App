const MINIMUM_DKK_AMOUNT_MINOR = 50;
export const SERVICE_FEE_RATE = 0.01;

function isInteger(value) {
  return Number.isInteger(value);
}

export function validatePaymentAmounts({
  amountMinor,
  serviceFeeMinor,
  jobPriceMinor,
  currency,
  stripeAccountId,
}) {
  if (!isInteger(amountMinor)) return "Beløb skal være et heltal i øre";
  if (amountMinor < MINIMUM_DKK_AMOUNT_MINOR) {
    return "Beløb skal mindst være 50 øre (Stripes minimum)";
  }

  if (!isInteger(serviceFeeMinor)) return "Servicegebyr skal være et heltal i øre";
  if (serviceFeeMinor < 0) return "Servicegebyr kan ikke være negativt";

  if (!isInteger(jobPriceMinor)) return "Jobpris skal være et heltal i øre";
  if (jobPriceMinor <= 0) return "Jobpris skal være positiv";

  if (currency !== "dkk") return "Kun DKK understøttes";
  if (!/^acct_/.test(String(stripeAccountId || ""))) {
    return "Ugyldig Stripe Connect-konto (skal starte med acct_)";
  }

  return null;
}

export function buildPaymentIntentInput({
  serviceRequestId,
  payerId,
  payeeId,
  acceptedPriceMajor,
  stripeAccountId,
}) {
  const jobPriceMajor = Number(acceptedPriceMajor);
  if (!Number.isFinite(jobPriceMajor) || jobPriceMajor <= 0) {
    throw new Error("Invalid accepted_price (expected DKK major number > 0)");
  }

  const jobPriceMinor = Math.round(jobPriceMajor * 100);
  const serviceFeeMinor = Math.round(jobPriceMinor * SERVICE_FEE_RATE);
  const amountMinor = jobPriceMinor + serviceFeeMinor;
  const currency = "dkk";

  const validationError = validatePaymentAmounts({
    amountMinor,
    serviceFeeMinor,
    jobPriceMinor,
    currency,
    stripeAccountId,
  });
  if (validationError) {
    throw new Error(`Payment validation failed: ${validationError}`);
  }

  return {
    amountMinor,
    serviceFeeMinor,
    jobPriceMinor,
    currency,
    breakdown: {
      jobPriceDKK: jobPriceMajor,
      serviceFeeDKK: serviceFeeMinor / 100,
      totalDKK: amountMinor / 100,
    },
    stripeParams: {
      amount: amountMinor,
      currency,
      automatic_payment_methods: { enabled: true },
      application_fee_amount: serviceFeeMinor,
      transfer_data: { destination: stripeAccountId },
      metadata: {
        service_request_id: String(serviceRequestId),
        payer_id: String(payerId),
        payee_id: String(payeeId),
        job_price_minor: String(jobPriceMinor),
        service_fee_minor: String(serviceFeeMinor),
      },
    },
  };
}

export async function createStripePaymentIntent({
  stripe,
  serviceRequestId,
  payerId,
  payeeId,
  acceptedPriceMajor,
  stripeAccountId,
}) {
  const paymentIntentInput = buildPaymentIntentInput({
    serviceRequestId,
    payerId,
    payeeId,
    acceptedPriceMajor,
    stripeAccountId,
  });

  const paymentIntent = await stripe.paymentIntents.create(paymentIntentInput.stripeParams);
  return { ...paymentIntentInput, paymentIntent };
}
