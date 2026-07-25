const LOGO_FONT = "'Montserrat', 'IBM Plex Sans Arabic', sans-serif"

/**
 * The official LinkMisr wordmark rebuilt in text (Montserrat ExtraBold, the
 * logo's geometric face) so it stays crisp at any size: "LINK" in corporate
 * navy, "MISR" in brand red, with the tagline tracked to the exact logo width.
 * On dark backgrounds the navy parts flip to white. Size follows the parent
 * font-size (pass e.g. `text-lg` / `text-4xl` via className).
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
    <span dir="ltr" className={`inline-flex flex-col leading-none ${className}`} style={{ fontFamily: LOGO_FONT }}>
      <span className="font-extrabold tracking-tight">
        <span className={onDark ? 'text-white' : 'text-teal-700'}>LINK</span>
        <span className="text-brand-red">MISR</span>
      </span>
      {showTagline && (
        <span
          dir="ltr"
          className={`mt-1 flex w-full justify-between text-[0.24em] font-bold uppercase leading-none ${
            onDark ? 'text-white/75' : 'text-teal-700'
          }`}
        >
          {/* each character spaced evenly so the line spans exactly the logo width */}
          {'Advanced Storage Solutions'.split('').map((ch, i) => (
            <span key={i}>{ch === ' ' ? ' ' : ch}</span>
          ))}
        </span>
      )}
    </span>
  )
}
