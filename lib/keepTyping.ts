// Keeps the box being typed in where it can be seen. An iPhone's keyboard covers the bottom of the page without the page
// getting any shorter, so a box near the bottom can end up behind it, or behind a bar along the bottom.
const KEYBOARD_PX = 120;
const ROOM_PX = 16;
// Room above for its label.
const LABEL_PX = 44;
const isTypedIn = (el: Element | null): el is HTMLElement => Boolean(el?.matches("textarea, [contenteditable=true], input:not([type=checkbox], [type=radio], [type=file], [type=range], [type=button], [type=submit], [type=color])"));

function scrollerOf(el: Element): Element {
  for (let at = el.parentElement; at && at !== document.body; at = at.parentElement) {
    if (at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  // globals.css makes <body> the scroller on some browsers, not the window.
  return document.body.scrollHeight > document.body.clientHeight + 1 ? document.body : document.scrollingElement ?? document.documentElement;
}

// While the keyboard's up, <html> has data-typing, and --vf-keyboard is how tall it is. Returns a function that stops it.
export function keepTypingInView() {
  const view = window.visualViewport;
  if (!view) return () => {};
  const root = document.documentElement;
  // The tallest it's been at this width, for browsers that do make the page shorter.
  let tallest = { width: 0, height: 0 };
  let timers: number[] = [];
  const keyboard = () => {
    const width = Math.round(view.width * view.scale);
    const height = view.height * view.scale;
    tallest = tallest.width === width ? { width, height: Math.max(tallest.height, height, root.clientHeight) } : { width, height: Math.max(height, root.clientHeight) };
    return tallest.height - height;
  };
  const show = () => {
    const el = document.activeElement;
    const high = keyboard();
    const isUp = high > KEYBOARD_PX && isTypedIn(el);
    root.toggleAttribute("data-typing", isUp);
    root.style.setProperty("--vf-keyboard", isUp ? `${Math.round(high)}px` : "0px");
    if (!isUp) return;
    const box = el.getBoundingClientRect();
    const [top, bottom] = [view.offsetTop + LABEL_PX, view.offsetTop + view.height - ROOM_PX];
    // A tall box only has to start in view.
    const by = box.top < top ? box.top - top : box.bottom > bottom ? Math.min(box.bottom - bottom, box.top - top) : 0;
    if (Math.abs(by) > 1) scrollerOf(el).scrollTop += by;
  };
  const clear = () => {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
  };
  // The keyboard slides in, and the browser moves the page for it too, so it's checked again once that's done.
  const soon = () => {
    clear();
    timers = [0, 120, 350, 600].map((ms) => window.setTimeout(show, ms));
  };
  // Right after a letter goes in, and anything that changes the page because of it.
  const onInput = () => {
    window.requestAnimationFrame(show);
    soon();
  };
  document.addEventListener("focusin", soon);
  document.addEventListener("focusout", soon);
  document.addEventListener("input", onInput);
  view.addEventListener("resize", soon);
  // They're moving the page themselves.
  document.addEventListener("touchmove", clear, { passive: true });
  return () => {
    clear();
    document.removeEventListener("focusin", soon);
    document.removeEventListener("focusout", soon);
    document.removeEventListener("input", onInput);
    view.removeEventListener("resize", soon);
    document.removeEventListener("touchmove", clear);
    root.removeAttribute("data-typing");
    root.style.removeProperty("--vf-keyboard");
  };
}
