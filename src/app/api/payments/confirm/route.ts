import { z } from "zod";
import { apiError, privateJson, readJson, HttpError } from "@/lib/server/http";
import {
  requirePayments,
  requireUser,
  paymentAdmin,
  providerRequest,
  reconcilePayment,
  assertOrderPaymentMode,
  ProviderRejectedError,
  SETTLED_PROVIDER_STATUSES,
} from "@/lib/server/payments";
export async function POST(request: Request) {
  try {
    requirePayments();
    const input = await readJson(
      request,
      z.object({
        orderId: z.string().uuid(),
        paymentKey: z.string().min(1).max(200),
        amount: z.number().int().positive(),
      }),
    );
    const { client } = await requireUser('confirm');
    const own = await client.rpc("my_checkout_order", {
      p_order: input.orderId,
    });
    if (own.error || !own.data)
      throw new HttpError(404, "주문을 찾을 수 없습니다.");
    if ((own.data as { amount: number }).amount !== input.amount)
      throw new HttpError(409, "결제 금액이 주문과 일치하지 않습니다.");
    assertOrderPaymentMode(own.data as { payment_environment?: string });
    const started = await paymentAdmin().rpc("begin_payment_confirmation", {
      p_order: input.orderId,
      p_key: input.paymentKey,
    });
    if (started.error)
      throw new HttpError(
        409,
        "예약을 확정할 수 없습니다. 결제 내역을 확인해주세요.",
      );
    // A lookup can succeed for an authenticated-but-unapproved payment (e.g. IN_PROGRESS);
    // only skip the confirm call when the provider already reports a final state.
    let payment = await providerRequest(encodeURIComponent(input.paymentKey)).catch(() => null);
    if (!payment || !SETTLED_PROVIDER_STATUSES.includes(payment.status)) {
      try {
        payment = await providerRequest(
          "confirm",
          {
            paymentKey: input.paymentKey,
            orderId: input.orderId,
            amount: started.data.amount,
          },
          // The key is per attempt: after a rejection the student retries with a new paymentKey.
          `confirm-${input.orderId}-${input.paymentKey}`,
        );
      } catch (error) {
        // Definitive refusal: free the order so the student can pay again. Timeouts stay
        // 'confirming' and are reconciled by the maintenance job, since money may have moved.
        if (error instanceof ProviderRejectedError) {
          await paymentAdmin().rpc("release_payment_confirmation", {
            p_order: input.orderId,
            p_key: input.paymentKey,
          });
          throw new HttpError(402, "결제가 승인되지 않았습니다. 결제 수단을 확인한 뒤 다시 시도해주세요.");
        }
        throw error;
      }
    }
    const result = await reconcilePayment(started.data, payment);
    if (result.status === "refund_pending") {
      const cancelled = await providerRequest(
        `${encodeURIComponent(payment.paymentKey)}/cancel`,
        { cancelReason: "예약 만료 후 승인된 결제 자동 취소" },
        `refund-${input.orderId}`,
      );
      return privateJson(await reconcilePayment(started.data, cancelled));
    }
    return privateJson(result);
  } catch (error) {
    return apiError(error);
  }
}
