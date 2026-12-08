import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'

gsap.registerPlugin(useGSAP, ScrollTrigger, CustomEase)

/* Recalcular ScrollTrigger cuando el documento cambia de altura (imágenes
   diferidas, visor 3D, pestañas) o cuando terminan de cargar las fuentes. */
if (typeof window !== 'undefined') {
  if ('ResizeObserver' in window) {
    let pending = 0
    new ResizeObserver(() => {
      clearTimeout(pending)
      pending = setTimeout(() => ScrollTrigger.refresh(), 200)
    }).observe(document.body)
  }
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => ScrollTrigger.refresh())
  }
}

/* Curvas compartidas: alineadas con --ease-out, --ease-in-out y --ease-soft
   de index.css para que GSAP y CSS se sientan como un único sistema. */
export const EASE = {
  out: CustomEase.create('ui-out', '0.23,1,0.32,1'),
  inOut: CustomEase.create('ui-in-out', '0.77,0,0.175,1'),
  soft: CustomEase.create('ui-soft', '0.22,1,0.36,1'),
}

/* Duraciones en segundos: entradas firmes y contenidas, nunca pesadas. */
export const DUR = {
  exit: 0.16,
  swap: 0.42,
  enter: 0.52,
  reveal: 0.62,
  scroll: 0.64,
  fade: 0.15,
}

export const STAGGER = { tight: 0.045, base: 0.06 }

/* Fuente única de verdad para movimiento reducido. */
export const MEDIA = {
  motion: '(prefers-reduced-motion: no-preference)',
  reduce: '(prefers-reduced-motion: reduce)',
}

/* Entradas sutiles al hacer scroll para elementos con `data-reveal` dentro de
   `scope`. ScrollTrigger.batch agrupa elementos visibles simultáneamente con
   un escalonado corto (60 ms) que no retrasa la lectura. */
export function useReveal(scope) {
  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(MEDIA.motion, () => {
        const items = gsap.utils.toArray('[data-reveal]', scope.current)
        if (!items.length) return
        gsap.set(items, { y: 16, autoAlpha: 0 })
        ScrollTrigger.batch(items, {
          start: 'clamp(top 92%)',
          once: true,
          interval: 0.07,
          batchMax: 6,
          onEnter: (batch) =>
            gsap.to(batch, {
              y: 0,
              autoAlpha: 1,
              duration: DUR.scroll,
              ease: EASE.soft,
              stagger: STAGGER.base,
              overwrite: true,
              clearProps: 'transform',
            }),
        })
      })
      mm.add(MEDIA.reduce, () => {
        const items = gsap.utils.toArray('[data-reveal]', scope.current)
        if (items.length) gsap.set(items, { clearProps: 'all' })
      })
    },
    { scope },
  )
}

export { gsap, ScrollTrigger, useGSAP }
