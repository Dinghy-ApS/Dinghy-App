import {
  buildPaymentIntentInput,
  createStripePaymentIntent,
} from "../supabase/functions/_shared/payment-intent-core";

describe("payment intent core", () => {
  it("builds Stripe destination-charge params from an accepted price", () => {
    const result = buildPaymentIntentInput({
      serviceRequestId: "sr_123",
      payerId: "owner_123",
      payeeId: "provider_123",
      acceptedPriceMajor: 1000,
      stripeAccountId: "acct_123456",
    });

    expect(result.jobPriceMinor).toBe(100000);
    expect(result.serviceFeeMinor).toBe(1000);
    expect(result.amountMinor).toBe(101000);
    expect(result.breakdown).toEqual({
      jobPriceDKK: 1000,
      serviceFeeDKK: 10,
      totalDKK: 1010,
    });
    expect(result.stripeParams).toMatchObject({
      amount: 101000,
      currency: "dkk",
      application_fee_amount: 1000,
      transfer_data: { destination: "acct_123456" },
      metadata: {
        service_request_id: "sr_123",
        payer_id: "owner_123",
        payee_id: "provider_123",
        job_price_minor: "100000",
        service_fee_minor: "1000",
      },
    });
  });

  it("rejects invalid low payment amounts before calling Stripe", async () => {
    const stripe = {
      paymentIntents: {
        create: jest.fn(),
      },
    };

    await expect(
      createStripePaymentIntent({
        stripe,
        serviceRequestId: "sr_123",
        payerId: "owner_123",
        payeeId: "provider_123",
        acceptedPriceMajor: 0.49,
        stripeAccountId: "acct_123456",
      })
    ).rejects.toThrow("Payment validation failed: Beløb skal mindst være 50 øre");

    expect(stripe.paymentIntents.create).not.toHaveBeenCalled();
  });

  it("calls Stripe with the validated payload", async () => {
    const stripe = {
      paymentIntents: {
        create: jest.fn().mockResolvedValue({
          id: "pi_123",
          client_secret: "secret_123",
        }),
      },
    };

    const result = await createStripePaymentIntent({
      stripe,
      serviceRequestId: "sr_123",
      payerId: "owner_123",
      payeeId: "provider_123",
      acceptedPriceMajor: 500,
      stripeAccountId: "acct_123456",
    });

    expect(stripe.paymentIntents.create).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 50500,
        application_fee_amount: 500,
      })
    );
    expect(result.paymentIntent.id).toBe("pi_123");
  });
});
