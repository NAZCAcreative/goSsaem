/**
 * The sign that the window is on its way to another map (a classroom, a room). Going there loads a whole new page, which
 * can take a moment, so the press is answered at once: a veil over the window with a line of text and a moving bar.
 * It is plain DOM, so a page inside a layer can raise it on the window around it.
 */
const ID = 'gossaem-travel';

export function showTravel(target: Window, label: string) {
  const doc = target.document;
  if (doc.getElementById(ID)) return;
  const veil = doc.createElement('div');
  veil.id = ID; veil.setAttribute('role', 'status'); veil.setAttribute('aria-live', 'polite');
  veil.innerHTML = '<style>#' + ID + '{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:24px;background:rgb(20 35 27 / 78%);backdrop-filter:blur(3px);animation:' + ID + '-in .18s ease-out both}'
    + '#' + ID + ' div{display:grid;gap:14px;justify-items:center;width:min(320px,100%);padding:22px 24px;border-radius:20px;background:#fffdf7;color:#203f32;font:800 1.05rem/1.4 inherit;text-align:center;box-shadow:0 14px 40px rgb(0 0 0 / 35%)}'
    + '#' + ID + ' i{position:relative;display:block;width:100%;height:8px;overflow:hidden;border-radius:999px;background:#dfe9da}'
    + '#' + ID + ' i::after{content:"";position:absolute;inset:0 auto 0 0;width:40%;border-radius:inherit;background:#2f6a50;animation:' + ID + '-bar 1.1s ease-in-out infinite}'
    + '@keyframes ' + ID + '-in{from{opacity:0}}@keyframes ' + ID + '-bar{0%{left:-40%}100%{left:100%}}'
    + '@media (prefers-reduced-motion:reduce){#' + ID + ' i::after{animation:none;width:100%;opacity:.5}}</style><div><span></span><i aria-hidden="true"></i></div>';
  veil.querySelector('span')!.textContent = label;
  doc.body.appendChild(veil);
}

export function hideTravel(target: Window) { target.document.getElementById(ID)?.remove(); }

/** Whether this path is a map that takes the whole window. */
export function isMapPath(path: string) { return path.startsWith('/student/campus/class/') || path.startsWith('/student/campus/room/') || path.startsWith('/teacher/classroom/'); }
