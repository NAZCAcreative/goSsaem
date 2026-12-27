// The teacher app has no browser of its own to run Cloudflare's bot check, so it opens this page in a web view
// and waits for one message: { token } when the check passed, { off: true } when the site runs without the
// check, { error: true } when it could not be completed. The page holds nothing but the public site key.
export const dynamic = 'force-dynamic';

export function GET() {
  const key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Security check</title>
<style>html,body{margin:0;height:100%;background:#fff}body{display:flex;align-items:center;justify-content:center;font:600 14px/1.5 system-ui,sans-serif;color:#0f172a}</style>
</head><body><div id="check"></div><script>
var done=false;function send(m){if(done)return;done=true;var s=JSON.stringify(m);if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(s);}
var key=${JSON.stringify(key)};
function start(){if(!window.turnstile)return send({error:true});
turnstile.render('#check',{sitekey:key,action:'login',language:'auto',callback:function(t){send({token:t})},'error-callback':function(){send({error:true});return true},'timeout-callback':function(){send({error:true})},'unsupported-callback':function(){send({error:true})}});}
if(!key)send({off:true});
</script>${key ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=start" async defer onerror="send({error:true})"></script>' : ''}
</body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } });
}
