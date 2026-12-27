// Bot check (Cloudflare Turnstile) for the requests Supabase Auth guards: sign-in with a password, sign-up,
// and the mails for a password reset or a confirmation. Google sign-in does not use it.
//
// Nothing is drawn in the forms. A token is asked for when the form is sent; most people pass without seeing
// anything, and the widget shows itself over the page only when Cloudflare wants a click.
// Without NEXT_PUBLIC_TURNSTILE_SITE_KEY the check is off and every request goes out as before.

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const WAIT_MS = 120_000;

export const CAPTCHA_FAILED = '보안 확인을 완료하지 못했습니다. 페이지를 새로 고친 뒤 다시 시도해주세요.';

type Turnstile = {
  render(host: HTMLElement, options: Record<string, unknown>): string;
  execute(host: HTMLElement | string): void;
  remove(id: string): void;
};

let loading: Promise<Turnstile> | null = null;

function load(): Promise<Turnstile> {
  const ready = () => (window as unknown as { turnstile?: Turnstile }).turnstile;
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    if (ready()) return resolve(ready()!);
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => (ready() ? resolve(ready()!) : reject(new Error(CAPTCHA_FAILED)));
    script.onerror = () => reject(new Error(CAPTCHA_FAILED));
    document.head.appendChild(script);
  }).catch((error) => {
    // A blocked or failed download can be tried again on the next send.
    loading = null;
    throw error;
  });
  return loading;
}

/** A fresh one-time token for one auth request, or undefined when the check is off. */
export async function captchaToken(action: 'login' | 'signup' | 'recover' | 'resend'): Promise<string | undefined> {
  if (!SITE_KEY || typeof window === 'undefined') return undefined;
  const turnstile = await load();

  // The layer stays out of sight and out of the way until Cloudflare asks for a click.
  const layer = document.createElement('div');
  layer.setAttribute('data-captcha-layer', '');
  layer.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,.55)';
  const box = document.createElement('div');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  const korean = document.documentElement.lang.toLowerCase().startsWith('ko');
  const title = korean ? '보안 확인' : 'Security check';
  box.setAttribute('aria-label', title);
  box.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:12px;max-width:100%;padding:20px;border-radius:16px;background:#fff;color:#0f172a;font:600 14px/1.5 system-ui,sans-serif;text-align:center;box-shadow:0 12px 40px rgba(15,23,42,.25)';
  const label = document.createElement('p');
  label.style.margin = '0';
  label.textContent = title;
  const host = document.createElement('div');
  box.append(label, host);
  layer.appendChild(box);
  document.body.appendChild(layer);

  let id: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new Error(CAPTCHA_FAILED));
      timer = setTimeout(fail, WAIT_MS);
      id = turnstile.render(host, {
        sitekey: SITE_KEY,
        action,
        execution: 'execute',
        appearance: 'interaction-only',
        language: 'auto',
        callback: (token: string) => resolve(token),
        'error-callback': () => { fail(); return true; },
        'timeout-callback': fail,
        'unsupported-callback': fail,
        'before-interactive-callback': () => { layer.style.display = 'flex'; },
        'after-interactive-callback': () => { layer.style.display = 'none'; },
      });
      turnstile.execute(host);
    });
  } finally {
    clearTimeout(timer);
    try { if (id) turnstile.remove(id); } catch { /* the widget is already gone */ }
    layer.remove();
  }
}
