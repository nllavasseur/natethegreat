// Keeps the box being typed in where it can be seen. An iPhone's keyboard covers the bottom of the page without the page
// getting any shorter. Going by where it says the keyboard is didn't work on Nate's: it also slides the whole page by itself,
// and the two fought. So a tapped box goes to the top part of the screen right away, where no keyboard reaches and the
// phone has no reason to slide anything.
const KEYBOARD_PX = 120;
// How far down the screen is always clear of a keyboard.
const CLEAR = 0.42;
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

// While the keyboard's up, <html> has data-typing. --vf-keyboard is room for a page to leave at its end, so the last box on
// it can come up too. Returns a function that stops it.
export function keepTypingInView() {
  const view = window.visualViewport;
  if (!view) return () => {};
  const root = document.documentElement;
  const isTouch = window.matchMedia("(any-pointer: coarse)").matches;
  // The tallest it's been at this width, for browsers that do make the page shorter.
  let tallest = { width: 0, height: 0 };
  let timers: number[] = [];
  const measure = () => {
    const width = Math.round(view.width * view.scale);
    const height = Math.max(view.height * view.scale, root.clientHeight);
    tallest = { width, height: tallest.width === width ? Math.max(tallest.height, height) : height };
    return tallest.height;
  };
  // Only moves the page up, since down can put the box under the keyboard. Unless it's off the top, like from the keyboard's
  // arrows, and short enough that it isn't a long note they're at the end of.
  const lift = () => {
    const el = document.activeElement;
    if (!isTouch || !isTypedIn(el)) return;
    const full = measure();
    const clear = full * CLEAR;
    root.style.setProperty("--vf-keyboard", `${Math.round(full * (1 - CLEAR))}px`);
    const scroller = scrollerOf(el);
    const box = el.getBoundingClientRect();
    const by = Math.min(box.bottom - clear, box.top - LABEL_PX);
    if (by > 1) scroller.scrollTop += by;
    else if (box.top < 0 && box.height < clear - LABEL_PX) scroller.scrollTop += box.top - LABEL_PX;
    // The phone slid the page anyway, which would now put the box off the top. Not when the page itself is what scrolls.
    if (view.offsetTop > 1 && scroller !== document.scrollingElement && el.getBoundingClientRect().bottom <= clear + 1) window.scrollTo(0, 0);
  };
  const mark = (isLast: boolean) => {
    const isTyping = isTypedIn(document.activeElement);
    root.toggleAttribute("data-typing", isTyping && measure() - view.height * view.scale > KEYBOARD_PX);
    // Kept a moment, so the page doesn't shift under a tap on something else.
    if (isLast && !isTyping) root.style.setProperty("--vf-keyboard", "0px");
  };
  const clear = () => {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
  };
  // The keyboard takes a moment to slide in, so it's checked again after. isLifting: false once they've moved the page themselves.
  let isLifting = true;
  const check = (isLast: boolean) => {
    if (isLifting) lift();
    mark(isLast);
  };
  const soon = () => {
    clear();
    timers = [120, 350, 700].map((ms, i) => window.setTimeout(() => check(i === 2), ms));
  };
  // Before the keyboard starts up.
  const onFocus = () => {
    isLifting = true;
    lift();
    soon();
  };
  const onInput = () => {
    isLifting = true;
    lift();
  };
  const onMove = () => {
    isLifting = false;
  };
  document.addEventListener("focusin", onFocus);
  document.addEventListener("focusout", soon);
  document.addEventListener("input", onInput);
  view.addEventListener("resize", soon);
  document.addEventListener("touchmove", onMove, { passive: true });
  return () => {
    clear();
    document.removeEventListener("focusin", onFocus);
    document.removeEventListener("focusout", soon);
    document.removeEventListener("input", onInput);
    view.removeEventListener("resize", soon);
    document.removeEventListener("touchmove", onMove);
    root.removeAttribute("data-typing");
    root.style.removeProperty("--vf-keyboard");
  };
}
