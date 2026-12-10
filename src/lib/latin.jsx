/* Términos en latín y nombres científicos en cursiva, como marca la
   convención (binomios en cursiva; locuciones latinas también). Se aplica al
   texto visible; los atributos (alt, aria-label) no admiten formato. */
const LATIN = /(Staphylococcus aureus|S\. aureus|in silico|in vitro|in vivo|ex vivo|de novo|et al\.)/g

export function latin(text) {
  if (typeof text !== 'string') return text
  const parts = text.split(LATIN)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 ? (
      <i key={i} lang="la">
        {part}
      </i>
    ) : (
      part
    ),
  )
}
