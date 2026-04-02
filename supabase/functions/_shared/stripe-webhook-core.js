export function getPaymentIntentContext(pi) {
  const amount = (pi?.amount_received ?? pi?.amount) ?? null;
  const feeMinor = pi?.application_fee_amount ?? null;

  return {
    srId: pi?.metadata?.service_request_id ?? null,
    payerId: pi?.metadata?.payer_id ?? null,
    payeeId: pi?.metadata?.payee_id ?? null,
    amount,
    currency: pi?.currency ?? "dkk",
    feeMinor,
    netMinor:
      feeMinor != null && amount != null ? Number(amount) - Number(feeMinor) : null,
  };
}

export function buildSucceededPaymentUpsert({ pi, eventId, paidAt }) {
  const { srId, payerId, payeeId, amount, currency, feeMinor, netMinor } =
    getPaymentIntentContext(pi);

  return {
    service_request_id: srId,
    payer_id: payerId,
    payee_id: payeeId,
    provider: "stripe",
    external_id: pi.id,
    amount,
    ...(feeMinor != null ? { fee_amount: feeMinor } : {}),
    ...(netMinor != null ? { net_amount: netMinor } : {}),
    currency,
    status: "succeeded",
    event_id: eventId,
    updated_at: paidAt,
  };
}

export function buildSucceededServiceRequestPatch({ pi, paidAt }) {
  const { payerId, payeeId, amount, currency } = getPaymentIntentContext(pi);

  return {
    status: "paid",
    paid_at: paidAt,
    flow_step: "completed",
    payment: {
      succeededAt: paidAt,
      paymentIntentId: pi.id,
      grossAmount: amount,
      currency,
      payerId,
      payeeId,
    },
    documentation_locked: false,
    documentation_released_at: paidAt,
    payment_completed_at: paidAt,
    updated_at: paidAt,
  };
}

export function buildFailedPaymentUpsert({ pi, eventId, now }) {
  const { srId, payerId, payeeId, amount, currency, feeMinor, netMinor } =
    getPaymentIntentContext(pi);

  return {
    service_request_id: srId,
    payer_id: payerId,
    payee_id: payeeId,
    provider: "stripe",
    external_id: pi.id,
    amount,
    ...(feeMinor != null ? { fee_amount: feeMinor } : {}),
    ...(netMinor != null ? { net_amount: netMinor } : {}),
    currency,
    status: "failed",
    event_id: eventId,
    updated_at: now,
  };
}

export function buildFailedServiceRequestPatch({ now }) {
  return {
    status: "payment_failed",
    updated_at: now,
  };
}

export async function persistPaymentIntentSucceeded({
  supabase,
  event,
  paidAt = new Date().toISOString(),
}) {
  const pi = event.data.object;
  const paymentUpsert = buildSucceededPaymentUpsert({
    pi,
    eventId: event.id,
    paidAt,
  });

  const { error: upsertErr } = await supabase
    .from("payments")
    .upsert(paymentUpsert, { onConflict: "provider,external_id" });

  if (upsertErr) {
    throw new Error(`payments upsert failed: ${upsertErr.message}`);
  }

  if (!paymentUpsert.service_request_id) {
    return { ...getPaymentIntentContext(pi), paidAt };
  }

  const { error: srErr } = await supabase
    .from("service_requests")
    .update(buildSucceededServiceRequestPatch({ pi, paidAt }))
    .eq("id", paymentUpsert.service_request_id);

  if (srErr) {
    throw new Error(`service_requests update failed: ${srErr.message}`);
  }

  return { ...getPaymentIntentContext(pi), paidAt };
}

export async function persistPaymentIntentFailed({
  supabase,
  event,
  now = new Date().toISOString(),
}) {
  const pi = event.data.object;
  const paymentUpsert = buildFailedPaymentUpsert({
    pi,
    eventId: event.id,
    now,
  });

  const { error: upsertErr } = await supabase
    .from("payments")
    .upsert(paymentUpsert, { onConflict: "provider,external_id" });

  if (upsertErr) {
    throw new Error(`payments upsert failed: ${upsertErr.message}`);
  }

  if (!paymentUpsert.service_request_id) {
    return { ...getPaymentIntentContext(pi), now };
  }

  const { error: srErr } = await supabase
    .from("service_requests")
    .update(buildFailedServiceRequestPatch({ now }))
    .eq("id", paymentUpsert.service_request_id)
    .in("status", ["completed", "payment_failed"]);

  if (srErr) {
    console.warn("[stripe-webhook] service_requests payment_failed update:", srErr.message);
  }

  return { ...getPaymentIntentContext(pi), now };
}
