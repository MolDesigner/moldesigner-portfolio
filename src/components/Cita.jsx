import { useRef } from 'react'
import { useReveal } from '../lib/motion.js'

/* Cita de Roald Hoffmann, en español y en inglés. Cada idioma va en su propio
   blockquote con `lang`, para lectores de pantalla y buscadores. */
export default function Cita() {
  const revealRef = useRef(null)
  useReveal(revealRef)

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
              «Química: compuestos, átomos, moléculas, enlaces, estructuras, modelos, reacciones. Estos son los
              conceptos básicos de la disciplina, al igual que los pinceles, los pigmentos y el lienzo del artista.»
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
