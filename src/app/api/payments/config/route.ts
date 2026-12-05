import { privateJson } from "@/lib/server/http";
import { paymentsEnabled, paymentMode, mockCheckoutAllowed } from "@/lib/server/payments";
import { createClient } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";
export async function GET() {
  const enabled = paymentsEnabled();
  let mockAvailable = false;
  if (mockCheckoutAllowed()) {
    try {
      const client = await createClient();
      const { data: { user } } = await client.auth.getUser();
      // Any signed-in student may use the temporary test payment; it needs the server's own database key.
      mockAvailable = Boolean(user && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL);
    } catch { /* Authentication failures never enable the test payment. */ }
  }
  return privateJson({
    enabled,
    mode: paymentMode(),
    mockAvailable,
    clientKey: enabled
      ? process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY
      : null,
  });
}
