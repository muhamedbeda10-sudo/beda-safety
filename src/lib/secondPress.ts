/**
 * The second press of a double one stays with the window the first was made in.
 *
 * A window closes on the first press, and the second then falls on whatever
 * lies under it: "Approve" or "Reject" on the page, pressed unread. Such a
 * press does nothing. It is one that follows within half a second, on the same
 * spot, when the window or menu of the first press is gone. Anywhere else, or
 * any later, a press counts as always, and the keyboard is never touched. A row
 * of quick presses on that spot is held for a second at most.
 *
 * Hadi's own windows have this rule since 0.17.4; the Modal here is the app's.
 */
const OVER = '.hd-dialog, .hd-scrim, .hd-float'
/** ms after the press before it */
const SOON = 500
/** ms after the first press of a row */
const ROW = 1000
/** px from the press before it */
const NEAR = 30

const EVENTS = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'touchend',
  'click',
  'dblclick',
] as const

interface Press {
  first: number
  at: number
  x: number
  y: number
  over: Element | null
}
let last: Press | null = null
let held = false

const windowOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest(OVER) : null

function hear(e: Event) {
  if (e instanceof PointerEvent && e.type === 'pointerdown') {
    if (!e.isPrimary) return
    held =
      !!last?.over &&
      !last.over.isConnected &&
      e.timeStamp - last.at < SOON &&
      e.timeStamp - last.first < ROW &&
      Math.hypot(e.clientX - last.x, e.clientY - last.y) < NEAR
    // a third press goes on from the one before
    last = held
      ? { ...last!, at: e.timeStamp }
      : {
          first: e.timeStamp,
          at: e.timeStamp,
          x: e.clientX,
          y: e.clientY,
          over: windowOf(e.target),
        }
  }

  // Enter, a screen reader and click() have no press behind them
  if (e.type === 'click' && (e as MouseEvent).detail === 0) return

  // the window went while the finger was still down
  const slipped = e.type === 'click' && !!last?.over && !last.over.isConnected

  if (held || slipped) {
    if (e.cancelable) e.preventDefault()
    e.stopImmediatePropagation()
  }
  // counted from the end of a press: one may be held for long
  if (e.type === 'click' && last) {
    last.at = e.timeStamp
    if (!held) last.first = e.timeStamp
  }
}

/** Call once, before the app is drawn. */
export function keepSecondPress() {
  for (const name of EVENTS) {
    window.addEventListener(name, hear, { capture: true, passive: false })
  }
}
