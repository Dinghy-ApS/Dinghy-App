import {
  persistPaymentIntentFailed,
  persistPaymentIntentSucceeded,
} from "../supabase/functions/_shared/stripe-webhook-core";

function createMockSupabase() {
  const calls = [];

  const createThenable = (result, call) => {
    const chain = {
      eq(field, value) {
        call.filters.push({ op: "eq", field, value });
        return chain;
      },
      in(field, values) {
        call.filters.push({ op: "in", field, values });
        return chain;
      },
      then(resolve, reject) {
        return Promise.resolve(result).then(resolve, reject);
      },
    };

    return chain;
  };

  return {
    calls,
    from(table) {
      return {
        upsert(payload, options) {
          calls.push({ table, method: "upsert", payload, options });
          return Promise.resolve({ error: null });
        },
        update(payload) {
          const call = { table, method: "update", payload, filters: [] };
          calls.push(call);
          return createThenable({ error: null }, call);
        },
      };
    },
  };
}

function buildEvent(type, overrides = {}) {
  return {
    id: "evt_123",
    type,
    data: {
      object: {
        id: "pi_123",
        amount: 101000,
        amount_received: 101000,
        currency: "dkk",
        application_fee_amount: 1000,
        metadata: {
          service_request_id: "sr_123",
          payer_id: "owner_123",
          payee_id: "provider_123",
        },
        ...overrides,
      },
    },
  };
}

describe("stripe webhook core", () => {
  it("transitions succeeded payment intents to paid service requests", async () => {
    const supabase = createMockSupabase();
    const paidAt = "2026-04-02T12:00:00.000Z";

    const result = await persistPaymentIntentSucceeded({
      supabase,
      event: buildEvent("payment_intent.succeeded"),
      paidAt,
    });

    expect(result).toMatchObject({
      srId: "sr_123",
      payerId: "owner_123",
      payeeId: "provider_123",
      amount: 101000,
      currency: "dkk",
      paidAt,
    });

    expect(supabase.calls[0]).toMatchObject({
      table: "payments",
      method: "upsert",
      payload: expect.objectContaining({
        status: "succeeded",
        external_id: "pi_123",
        service_request_id: "sr_123",
        amount: 101000,
        fee_amount: 1000,
        net_amount: 100000,
        event_id: "evt_123",
        updated_at: paidAt,
      }),
    });

    expect(supabase.calls[1]).toMatchObject({
      table: "service_requests",
      method: "update",
      payload: expect.objectContaining({
        status: "paid",
        flow_step: "completed",
        paid_at: paidAt,
        documentation_locked: false,
        documentation_released_at: paidAt,
        payment_completed_at: paidAt,
        updated_at: paidAt,
      }),
      filters: [{ op: "eq", field: "id", value: "sr_123" }],
    });
  });

  it("transitions failed payment intents to payment_failed while keeping retryable scope", async () => {
    const supabase = createMockSupabase();
    const now = "2026-04-02T12:05:00.000Z";

    const result = await persistPaymentIntentFailed({
      supabase,
      event: buildEvent("payment_intent.payment_failed", {
        last_payment_error: { message: "Kortet blev afvist." },
      }),
      now,
    });

    expect(result).toMatchObject({
      srId: "sr_123",
      payerId: "owner_123",
      payeeId: "provider_123",
      amount: 101000,
      currency: "dkk",
      now,
    });

    expect(supabase.calls[0]).toMatchObject({
      table: "payments",
      method: "upsert",
      payload: expect.objectContaining({
        status: "failed",
        external_id: "pi_123",
        service_request_id: "sr_123",
        amount: 101000,
        fee_amount: 1000,
        net_amount: 100000,
        event_id: "evt_123",
        updated_at: now,
      }),
    });

    expect(supabase.calls[1]).toMatchObject({
      table: "service_requests",
      method: "update",
      payload: {
        status: "payment_failed",
        updated_at: now,
      },
      filters: [
        { op: "eq", field: "id", value: "sr_123" },
        { op: "in", field: "status", values: ["completed", "payment_failed"] },
      ],
    });
  });
});
