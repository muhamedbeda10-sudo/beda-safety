/**
 * The LinkMisr wordmark, rebuilt in text so it stays crisp at any size:
 * "LINK" in corporate navy, "MISR" in brand red. On dark backgrounds the
 * "LINK" half flips to white. Size is controlled by the parent font-size
 * (pass e.g. `text-lg` / `text-4xl` via className).
 */
export function Logo({
  onDark = false,
  showTagline = false,
  className = '',
}: {
  onDark?: boolean
  showTagline?: boolean
  className?: string
}) {
  return (
    <span dir="ltr" className={`inline-flex flex-col leading-none ${className}`}>
      <span className="font-extrabold tracking-tight">
        <span className={onDark ? 'text-white' : 'text-teal-700'}>LINK</span>
        <span className="text-brand-red">MISR</span>
      </span>
      {showTagline && (
        <span
          className={`mt-1 text-[0.28em] font-bold uppercase tracking-[0.25em] ${
            onDark ? 'text-white/70' : 'text-teal-700/70'
          }`}
        >
          Advanced Storage Solutions
        </span>
      )}
    </span>
  )
}
