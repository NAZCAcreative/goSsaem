import { useCallback, useRef, useState } from "react";
import { Modal, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import { trustedWebUrl } from "./lib/navigation";
import { colors } from "./ui";

// The bot check (Cloudflare Turnstile) runs in a page of our own site, opened here in a web view.
// The page answers once: { token }, { off: true } when the site runs without the check, or { error: true }.
const WAIT_MS = 120000;
type Answer = { token?: string; off?: boolean; error?: boolean };
type Pending = { resolve: (token: string | undefined) => void; reject: (error: Error) => void };

/** `check()` gives the token to send with a sign-in (undefined when the check is off); `layer` must be rendered. */
export function useSecurityCheck(origin: string) {
  const [url, setUrl] = useState<string | null>(null);
  const pending = useRef<Pending | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finish = useCallback((answer: Answer) => {
    const waiting = pending.current;
    pending.current = null;
    if (timer.current) clearTimeout(timer.current);
    setUrl(null);
    if (!waiting) return;
    if (answer.off) waiting.resolve(undefined);
    else if (answer.token) waiting.resolve(answer.token);
    else waiting.reject(new Error("security-check"));
  }, []);

  const check = useCallback(
    () =>
      new Promise<string | undefined>((resolve, reject) => {
        let page: string;
        try {
          page = trustedWebUrl("/api/mobile/captcha", origin);
        } catch {
          // No web address is set up: the app cannot run the check, and the server decides whether it is needed.
          resolve(undefined);
          return;
        }
        pending.current?.reject(new Error("security-check"));
        pending.current = { resolve, reject };
        timer.current = setTimeout(() => finish({ error: true }), WAIT_MS);
        setUrl(page);
      }),
    [origin, finish],
  );

  const layer = (
    <Modal visible={url !== null} transparent animationType="fade" onRequestClose={() => finish({ error: true })}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "rgba(15,23,42,0.55)" }}>
        <View style={{ width: "100%", maxWidth: 340, borderRadius: 16, padding: 16, backgroundColor: "#fff", gap: 12 }}>
          <Text accessibilityRole="header" style={{ fontSize: 16, fontWeight: "700", color: colors.ink, textAlign: "center" }}>
            보안 확인 중…
          </Text>
          <View style={{ height: 96 }}>
            {url && (
              <WebView
                source={{ uri: url }}
                originWhitelist={["https://*"]}
                javaScriptEnabled
                domStorageEnabled
                // Only our own page may speak for the check; nothing else is trusted to hand over a token.
                onMessage={(event) => {
                  if (!event.nativeEvent.url.startsWith(url)) return;
                  try {
                    finish(JSON.parse(event.nativeEvent.data) as Answer);
                  } catch {
                    finish({ error: true });
                  }
                }}
                onError={() => finish({ error: true })}
                onHttpError={() => finish({ error: true })}
                style={{ backgroundColor: "transparent" }}
              />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
  return { check, layer };
}
