import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Asks before typing that was not saved is left behind: closing the tab, a link,
 * signing out (`data-leaves`), and one press of the browser's Back. For Back, one
 * more entry of the same page is put on the history, and Back takes that one off.
 * A jump of several entries at once is not caught: the page is gone by then.
 *
 * Returns a function to call once the typing is saved, before any navigation: it
 * takes that entry off again.
 */
export function useLeaveGuard(dirty: boolean, question: string) {
  const releasing = useRef(false)
  // the entry carries the name of its own form: another form's is not touched
  const [me] = useState(() => crypto.randomUUID())
  const marked = useCallback(
    () => (window.history.state as { guard?: string } | null)?.guard === me,
    [me],
  )

  useEffect(() => {
    if (!dirty) return
    const mark = () => {
      if (!marked()) window.history.pushState({ ...window.history.state, guard: me }, '')
    }
    const onClose = (e: BeforeUnloadEvent) => e.preventDefault()
    const onClick = (e: MouseEvent) => {
      const way = e.target instanceof Element ? e.target.closest('a[href], [data-leaves]') : null
      if (!way || way.getAttribute('target') === '_blank') return
      if (window.confirm(question)) return
      e.preventDefault()
      e.stopPropagation()
    }
    const onBack = () => {
      if (marked() || releasing.current) return
      if (!window.confirm(question)) return mark()
      window.removeEventListener('popstate', onBack)
      // asked already
      window.removeEventListener('beforeunload', onClose)
      window.history.back()
    }
    mark()
    window.addEventListener('beforeunload', onClose)
    window.addEventListener('popstate', onBack)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onClose)
      window.removeEventListener('popstate', onBack)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty, question, me, marked])

  return useCallback(
    () =>
      new Promise<void>((resolve) => {
        if (!marked()) return resolve()
        releasing.current = true
        const done = () => {
          releasing.current = false
          resolve()
        }
        window.addEventListener('popstate', done, { once: true })
        window.history.back()
      }),
    [marked],
  )
}
