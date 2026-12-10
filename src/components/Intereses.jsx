import { lazy, Suspense, useRef } from 'react'
import { useReveal } from '../lib/motion.js'

const ThreeCover = lazy(() => import('./three/ThreeCover.jsx'))

export default function Intereses() {
  const revealRef = useRef(null)
  useReveal(revealRef)

  return (
    <section
      ref={revealRef}
      id="intereses"
      className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16 sm:px-8 md:py-20 2xl:max-w-7xl"
    >
      <header className="mb-10" data-reveal>
        <p className="eyebrow">
          <span className="text-accent">~/</span>intereses
        </p>
        <h2 className="text-gradient mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-[2.5rem] sm:leading-[1.1]">
          Intereses
        </h2>
        <p className="mt-3 max-w-xl text-pretty">
          Tengo interés en aprender a desarrollar arquitecturas de Transformers y actualmente me encuentro
          estudiándolas.
        </p>
      </header>

      <div data-reveal>
        <Suspense
          fallback={<div className="h-[460px] w-full rounded-xl border border-line bg-surface-2 sm:h-[500px]" />}
        >
          <ThreeCover scene="transformer" heightClass="h-[380px] sm:h-[440px]" />
        </Suspense>
      </div>
    </section>
  )
}
