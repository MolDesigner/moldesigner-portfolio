import { useEffect, useRef, useState } from 'react'
import { MEDIA, useReveal } from '../lib/motion.js'

const QUOTE_ES =
  '«Química: compuestos, átomos, moléculas, enlaces, estructuras, modelos, reacciones. Estos son los conceptos básicos de la disciplina, al igual que los pinceles, los pigmentos y el lienzo del artista.»'

/* Ritmo de terminal: lento y con pausas en la puntuación. */
const CHAR_MS = 38
// Factor global de ritmo (0.9 = 10 % más rápido).
const SPEED = 0.9
const PAUSE_MS = { ',': 170, ':': 240, '.': 380 }
// Variación pequeña y determinista para que el tecleo no suene mecánico.
const jitter = (i) => ((i * 37) % 11) * 2

/* Cita de Roald Hoffmann, en español y en inglés. Cada idioma va en su propio
   blockquote con `lang`, para lectores de pantalla y buscadores.
   La versión en español se escribe sola, como en una terminal, la primera vez
   que la cita entra en pantalla. Las letras pendientes ya ocupan su lugar
   (transparentes), así el texto nunca se recoloca. Los lectores de pantalla
   leen la frase completa y, con movimiento reducido, se muestra entera. */
export default function Cita() {
  const revealRef = useRef(null)
  useReveal(revealRef)
  const total = [...QUOTE_ES].length
  const [shown, setShown] = useState(() => (window.matchMedia(MEDIA.reduce).matches ? total : 0))
  const [started, setStarted] = useState(false)

  useEffect(() => {
    if (shown >= total) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setStarted(true)
          io.disconnect()
        }
      },
      { threshold: 0.45 },
    )
    io.observe(revealRef.current)
    return () => io.disconnect()
    // Solo al montar: la escritura ocurre una vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!started || shown >= total) return
    const prev = [...QUOTE_ES][shown - 1]
    const delay = ((shown === 0 ? 450 : CHAR_MS + jitter(shown)) + (PAUSE_MS[prev] ?? 0)) * SPEED
    const timer = setTimeout(() => setShown((n) => n + 1), delay)
    return () => clearTimeout(timer)
  }, [started, shown, total])

  const typing = shown < total
  let index = 0

  const words = QUOTE_ES.split(' ')

  return (
    <section
      ref={revealRef}
      aria-label="Cita de Roald Hoffmann"
      className="section-band relative overflow-hidden py-12 md:py-16"
    >
      <div className="mx-auto max-w-4xl px-5 sm:px-8">
        <figure data-reveal className="relative text-center">
          <span aria-hidden="true" className="spectrum-line mx-auto mb-7 block w-28" />
          <blockquote lang="es">
            <p className="font-display text-2xl leading-snug font-normal text-balance text-zinc-100 italic sm:text-[2.1rem] sm:leading-[1.28]">
              <span className="sr-only">{QUOTE_ES}</span>
              <span aria-hidden="true">
                {shown === 0 && <Caret typing={false} />}
                {words.map((word, w) => (
                  <span key={w}>
                    <span className="whitespace-nowrap">
                      {[...word].map((char, c) => {
                        const i = index++
                        return (
                          <span key={c} className={i < shown ? '' : 'opacity-0'}>
                            {char}
                            {i === shown - 1 && <Caret typing={typing} />}
                          </span>
                        )
                      })}
                    </span>
                    {w < words.length - 1 &&
                      (() => {
                        const i = index++
                        return (
                          <span className={i < shown ? '' : 'opacity-0'}>
                            {' '}
                            {i === shown - 1 && <Caret typing={typing} />}
                          </span>
                        )
                      })()}
                  </span>
                ))}
              </span>
            </p>
          </blockquote>
          <blockquote lang="en" className="mt-5">
            <p className="mx-auto max-w-2xl font-display text-base leading-relaxed text-pretty text-zinc-500 italic sm:text-[1.0625rem]">
              “Chemistry: compounds, atoms, molecules, bonds, structures, models, reactions. These are the basic
              concepts of the discipline, just as brushes, pigments and canvas are to the artist.”
            </p>
          </blockquote>
          <figcaption className="mt-6 font-mono text-xs tracking-wide text-zinc-500">— Roald Hoffmann</figcaption>
        </figure>
      </div>
    </section>
  )
}

/* Cursor de ancho cero en el flujo del texto: se dibuja encima sin desplazar
   ninguna letra. Mientras teclea queda fijo; en reposo parpadea. */
function Caret({ typing }) {
  return (
    <span className="relative inline-block w-0">
      <span className="term-caret" data-typing={typing || undefined} />
    </span>
  )
}
