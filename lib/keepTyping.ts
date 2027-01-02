// Keeps the box being typed in where it can be seen. An iPhone's keyboard covers the bottom of the page without the page
// getting any shorter. Going by where it says the keyboard is didn't work on Nate's: it also slides the whole page by itself,
// and the two fought. So a tapped box goes to the top part of the screen right away, where no keyboard reaches and the
// phone has no reason to slide anything. Only then: moving the page while they type, delete or slide the cursor with the space
// bar fights the phone, which follows the cursor by itself.
const KEYBOARD_PX = 120;
// How far down the screen is always clear of a keyboard.
const CLEAR = 0.42;
// How far from the top it goes, with room for its label.
const TOP_PX = 56;
const isTypedIn = (el: Element | null): el is HTMLElement => Boolean(el?.matches("textarea, [contenteditable=true], input:not([type=checkbox], [type=radio], [type=file], [type=range], [type=button], [type=submit], [type=color])"));

// Null in a pop-up that doesn't scroll: moving the page behind it wouldn't move the box.
function scrollerOf(el: Element): Element | null {
  for (let at = el.parentElement; at && at !== document.body; at = at.parentElement) {
    if (at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
    if (getComputedStyle(at).position === "fixed") return null;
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
  const makeRoom = (full: number) => root.style.setProperty("--vf-keyboard", `${Math.round(full * (1 - CLEAR))}px`);
  // How far to move the page for a box, or 0 when it can already be seen. It goes near the top, so the boxes after it come up
  // with it and tapping those doesn't move anything.
  const moveFor = (el: HTMLElement, clear: number) => {
    const box = el.getBoundingClientRect();
    // A long note they're at the end of can start off the top.
    const isOffTop = box.top < 0 && box.height < clear - TOP_PX;
    return isOffTop || (box.bottom > clear && box.top > TOP_PX + 1) ? box.top - TOP_PX : 0;
  };
  const lift = () => {
    const el = document.activeElement;
    if (!isTouch || !isTypedIn(el)) return;
    const full = measure();
    const clear = full * CLEAR;
    makeRoom(full);
    const scroller = scrollerOf(el);
    if (!scroller) return;
    const by = moveFor(el, clear);
    if (by) scroller.scrollTop += by;
    // The phone slid the page anyway, which would now put the box off the top. Not when the page itself is what scrolls.
    if (view.offsetTop > 1 && scroller !== document.scrollingElement && el.getBoundingClientRect().bottom <= clear + 1) window.scrollTo(0, 0);
  };
  // A tap on a box that has to move: the page moves first and then the box is picked, so the phone finds it already in
  // view and doesn't slide the page too. Everything else is left to the phone.
  let tap: { el: HTMLElement; x: number; y: number; at: number } | null = null;
  const onTouchStart = (e: TouchEvent) => {
    const el = e.target as Element | null;
    const t = e.touches[0];
    tap = isTouch && e.touches.length === 1 && isTypedIn(el) && el !== document.activeElement && !el.matches(":disabled, [readonly], [type=date], [type=time], [type=month], [type=datetime-local]") ? { el, x: t.clientX, y: t.clientY, at: e.timeStamp } : null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const was = tap;
    tap = null;
    const t = e.changedTouches[0];
    // Not a scroll, or holding it down to paste.
    if (!was || !e.cancelable || e.defaultPrevented || e.timeStamp - was.at > 400 || Math.hypot(t.clientX - was.x, t.clientY - was.y) > 10) return;
    const { el } = was;
    const full = measure();
    makeRoom(full);
    const by = moveFor(el, full * CLEAR);
    const scroller = scrollerOf(el);
    if (!scroller) return;
    const room = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
    if (!by || el.getBoundingClientRect().bottom - Math.min(by, room) > full * CLEAR) return;
    e.preventDefault();
    scroller.scrollTop += by;
    el.focus({ preventScroll: true });
    if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && /^(text|tel|search|url|password)$/.test(el.type))) el.setSelectionRange(el.value.length, el.value.length);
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
  // The keyboard takes a moment to slide in, so it's checked again after. isLifting: only from the tap until it's up, or until
  // they type or move the page themselves.
  let isLifting = false;
  const check = (isLast: boolean) => {
    if (isLifting) lift();
    if (isLast) isLifting = false;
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
    isLifting = false;
  };
  const onMove = (e: TouchEvent) => {
    const t = e.touches[0];
    if (tap && t && Math.hypot(t.clientX - tap.x, t.clientY - tap.y) <= 10) return;
    tap = null;
    isLifting = false;
  };
  document.addEventListener("touchstart", onTouchStart, { passive: true });
  document.addEventListener("touchend", onTouchEnd, { passive: false });
  document.addEventListener("focusin", onFocus);
  document.addEventListener("focusout", soon);
  document.addEventListener("input", onInput);
  view.addEventListener("resize", soon);
  document.addEventListener("touchmove", onMove, { passive: true });
  return () => {
    clear();
    document.removeEventListener("touchstart", onTouchStart);
    document.removeEventListener("touchend", onTouchEnd);
    document.removeEventListener("focusin", onFocus);
    document.removeEventListener("focusout", soon);
    document.removeEventListener("input", onInput);
    view.removeEventListener("resize", soon);
    document.removeEventListener("touchmove", onMove);
    root.removeAttribute("data-typing");
    root.style.removeProperty("--vf-keyboard");
  };
}
