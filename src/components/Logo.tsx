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
          dir="ltr"
          className={`mt-1 flex w-full justify-between text-[0.26em] font-bold uppercase leading-none ${
            onDark ? 'text-white/75' : 'text-teal-700/75'
          }`}
        >
          {/* each character spaced evenly so the line spans exactly the logo width */}
          {'Advanced Storage Solutions'.split('').map((ch, i) => (
            <span key={i}>{ch === ' ' ? ' ' : ch}</span>
          ))}
        </span>
      )}
    </span>
  )
}
