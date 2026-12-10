import { useRef } from 'react'
import { MEDIA, gsap, useGSAP, useReveal } from '../lib/motion.js'

const QUOTE_ES =
  '«Química: compuestos, átomos, moléculas, enlaces, estructuras, modelos, reacciones. Estos son los conceptos básicos de la disciplina, al igual que los pinceles, los pigmentos y el lienzo del artista.»'

/* Cita de Roald Hoffmann, en español y en inglés. Cada idioma va en su propio
   blockquote con `lang`, para lectores de pantalla y buscadores.
   La versión en español se escribe letra por letra al ritmo del scroll (al
   subir se «borra»). Los lectores de pantalla leen la frase completa y, con
   movimiento reducido, se muestra entera desde el principio. */
export default function Cita() {
  const revealRef = useRef(null)
  const typeRef = useRef(null)
  useReveal(revealRef)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(MEDIA.motion, () => {
        const chars = gsap.utils.toArray('[data-char]', typeRef.current)
        gsap.fromTo(
          chars,
          { opacity: 0 },
          {
            opacity: 1,
            duration: 0.35,
            stagger: 0.05,
            ease: 'none',
            scrollTrigger: {
              trigger: revealRef.current,
              start: 'top 85%',
              end: 'bottom 60%',
              scrub: 0.6,
            },
          },
        )
      })
    },
    { scope: revealRef },
  )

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
              <span ref={typeRef} aria-hidden="true">
                {words.map((word, w) => (
                  <span key={w}>
                    <span className="whitespace-nowrap">
                      {[...word].map((char, c) => (
                        <span key={c} data-char>
                          {char}
                        </span>
                      ))}
                    </span>
                    {w < words.length - 1 && ' '}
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
