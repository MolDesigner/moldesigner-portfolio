import { useEffect, useRef, useState } from 'react'
import { Award, Download, Volume2 } from 'lucide-react'
import { useReveal } from '../lib/motion.js'
import ZoomCanvas from './ZoomCanvas.jsx'
import {
  FACEBOOK_URL,
  FacebookIcon,
  INSTAGRAM_HANDLE,
  INSTAGRAM_URL,
  InstagramIcon,
  TIKTOK_URL,
  TikTokIcon,
} from './Instagram.jsx'

// Volumen inicial: 20 %. El usuario lo puede subir con los controles.
const START_VOLUME = 0.2

const AWARD = {
  scan: '/images/premios/amqo-divulgacion.jpg',
  preview: '/images/premios/amqo-divulgacion-sm.jpg',
  pdf: '/docs/premios/amqo-divulgacion.pdf',
  ratio: 2199 / 1647,
}

const VIDEOS = [
  {
    id: 'bioluminiscencia',
    index: '01',
    date: 'Dic 2023',
    duration: '1:01',
    tag: '1.er lugar · AMQO',
    awarded: true,
    title: '¿Qué es la bioluminiscencia?',
    summary:
      'Por qué las luciérnagas y otros seres vivos producen luz. Ganó el primer lugar del concurso de divulgación «La química en la vida cotidiana» de la Academia Mexicana de Química Orgánica.',
    src: '/media/divulgacion-bioluminiscencia.mp4',
    poster: '/media/divulgacion-bioluminiscencia.webp',
    width: 810,
    height: 1280,
    links: [
      { label: 'Instagram', href: 'https://www.instagram.com/woler_c6h6/reel/C0PFSM1LHe8/', Icon: InstagramIcon },
      { label: 'TikTok', href: 'https://www.tiktok.com/@woler_c6h6/video/7306910696539819269', Icon: TikTokIcon },
      { label: 'Facebook', href: 'https://www.facebook.com/reel/1539964593419423', Icon: FacebookIcon },
    ],
  },
  {
    id: 'alphafold',
    index: '02',
    date: 'Dic 2026',
    duration: '1:05',
    tag: 'IA + Biología estructural',
    awarded: false,
    title: 'AlphaFold y el rompecabezas de las proteínas',
    summary:
      'Las proteínas solo funcionan si se pliegan en su forma 3D exacta. Lo que en el laboratorio tomaba años, AlphaFold lo predice en minutos: más de 200 millones de estructuras y el Nobel de Química 2024.',
    src: '/media/divulgacion-alphafold.mp4',
    poster: '/media/divulgacion-alphafold.webp',
    width: 720,
    height: 1280,
    links: [
      { label: 'Instagram', href: 'https://www.instagram.com/reel/DhMW0eWh3c-/', Icon: InstagramIcon },
      { label: 'TikTok', href: 'https://tiktok.com/@woler_c6h6/video/7721571420374928658', Icon: TikTokIcon },
      { label: 'Facebook', href: 'https://www.facebook.com/reel/1136222412575914/', Icon: FacebookIcon },
    ],
  },
  {
    id: 'betalactamicos',
    index: '03',
    date: 'Dic 2026',
    duration: '1:09',
    tag: 'Resistencia a antibióticos',
    awarded: false,
    title: 'Betalactámicos y β-lactamasas',
    summary:
      'Cómo la penicilina bloquea las enzimas PBP de la pared celular bacteriana y cómo las bacterias contraatacan con β-lactamasas o PBP modificadas, una de las mayores amenazas para la salud mundial.',
    src: '/media/divulgacion-betalactamicos.mp4',
    poster: '/media/divulgacion-betalactamicos.webp',
    width: 720,
    height: 1280,
    links: [
      { label: 'Instagram', href: 'https://www.instagram.com/reel/DhKAOduBAw_/', Icon: InstagramIcon },
      { label: 'TikTok', href: 'https://tiktok.com/@woler_c6h6/video/7721232365128912129', Icon: TikTokIcon },
      { label: 'Facebook', href: 'https://www.facebook.com/reel/1697326035229406/', Icon: FacebookIcon },
    ],
  },
]

/* Sección de divulgación científica: primero el video premiado de
   bioluminiscencia (luciérnagas) junto con las cápsulas más recientes de
   @woler_c6h6 y la constancia interactiva de la AMQO debajo. */
export default function Divulgacion() {
  const revealRef = useRef(null)
  useReveal(revealRef)

  const [playingId, setPlayingId] = useState(null)
  // true cuando el navegador bloqueó el sonido y el primer video arrancó silenciado.
  const [needsSound, setNeedsSound] = useState(false)

  const videoRefs = useRef({})
  const pausedByScrollRef = useRef(null)

  /* Comportamiento al hacer scroll:
     - El primer video (bioluminiscencia / luciérnagas) arranca solo una única
       vez al llegar a la sección (mitad del video a la vista), intentando con
       sonido al 20 % y cayendo a silenciado con «Activar sonido» si el navegador
       lo bloquea. Con movimiento reducido no arranca solo.
     - Si cualquier video está sonando y sale de vista, se pausa; al volver a
       verse, se reanuda. Lo que la persona pausó manualmente queda en pausa. */
  useEffect(() => {
    const firstId = VIDEOS[0].id
    const firstVideo = videoRefs.current[firstId]
    if (!firstVideo) return

    for (const v of Object.values(videoRefs.current)) {
      if (v) v.volume = START_VOLUME
    }

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let autoStarted = false

    const anyOtherPlaying = (id) =>
      Object.entries(videoRefs.current).some(([otherId, el]) => otherId !== id && el && !el.paused)

    const autoStartFirst = () => {
      if (anyOtherPlaying(firstId)) return
      autoStarted = true
      firstVideo.muted = false
      firstVideo.volume = START_VOLUME
      firstVideo.play().catch(() => {
        firstVideo.muted = true
        setNeedsSound(true)
        firstVideo.play().catch(() => {})
      })
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const video = entry.target
          const id = video.dataset.videoId
          const ratio = entry.isIntersecting ? entry.intersectionRatio : 0

          if (ratio < 0.25) {
            if (!video.paused) {
              pausedByScrollRef.current = id
              video.pause()
            }
            continue
          }

          if (pausedByScrollRef.current === id && !anyOtherPlaying(id)) {
            pausedByScrollRef.current = null
            video.play().catch(() => {})
            continue
          }

          if (id === firstId && !autoStarted && !reduce && ratio >= 0.5) {
            autoStartFirst()
          }
        }
      },
      { threshold: [0, 0.25, 0.5] },
    )

    for (const v of Object.values(videoRefs.current)) {
      if (v) io.observe(v)
    }

    // Si la persona activa el sonido desde los controles, se oculta el botón.
    const onVolume = () => !firstVideo.muted && setNeedsSound(false)
    firstVideo.addEventListener('volumechange', onVolume)

    return () => {
      io.disconnect()
      firstVideo.removeEventListener('volumechange', onVolume)
    }
  }, [])

  const handlePlay = (id) => {
    pausedByScrollRef.current = null
    setPlayingId(id)
    for (const [otherId, el] of Object.entries(videoRefs.current)) {
      if (otherId !== id && el && !el.paused) {
        el.pause()
      }
    }
  }

  const handlePauseOrEnd = (id) => {
    setPlayingId((current) => (current === id ? null : current))
  }

  const enableSound = () => {
    const firstVideo = videoRefs.current[VIDEOS[0].id]
    if (!firstVideo) return
    firstVideo.muted = false
    firstVideo.volume = START_VOLUME
    setNeedsSound(false)
  }

  const awardHighlighted = playingId === VIDEOS[0].id

  return (
    <section ref={revealRef} id="divulgacion" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16 sm:px-8 md:py-20 2xl:max-w-7xl">
      <header className="mb-10" data-reveal>
        <p className="eyebrow">
          <span className="text-accent">~/</span>divulgacion
        </p>
        <h2 className="text-gradient mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-[2.5rem] sm:leading-[1.1]">
          Divulgación científica
        </h2>
        <p className="mt-3 max-w-2xl text-pretty">
          Videos cortos de química, biología e inteligencia artificial hechos por pasión científica, con el propósito de
          impulsar la divulgación en México y Latinoamérica. Desde la bioluminiscencia —primer lugar del concurso de la
          AMQO— hasta las cápsulas más recientes de{' '}
          <span className="font-mono text-[0.95em] text-zinc-200">{INSTAGRAM_HANDLE}</span>.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-[13px] font-medium text-zinc-100 shadow-xs transition-ui can-hover:hover:border-accent/45 can-hover:hover:bg-accent/[0.06]"
          >
            <InstagramIcon className="size-4 text-accent" />
            Instagram · {INSTAGRAM_HANDLE}
          </a>
          <a
            href={TIKTOK_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-[13px] font-medium text-zinc-100 shadow-xs transition-ui can-hover:hover:border-accent/45 can-hover:hover:bg-accent/[0.06]"
          >
            <TikTokIcon className="size-4 text-accent" />
            TikTok · {INSTAGRAM_HANDLE}
          </a>
          <a
            href={FACEBOOK_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-[13px] font-medium text-zinc-100 shadow-xs transition-ui can-hover:hover:border-accent/45 can-hover:hover:bg-accent/[0.06]"
          >
            <FacebookIcon className="size-4 text-accent" />
            Facebook · WOLER
          </a>
        </div>
      </header>

      {/* Los tres videos verticales en orden: luciérnagas primero, luego los dos más recientes. */}
      <div className="grid gap-6 md:grid-cols-3 lg:gap-7">
        {VIDEOS.map((item) => {
          const isPlaying = playingId === item.id
          const isFirst = item.id === VIDEOS[0].id

          return (
            <article
              key={item.id}
              data-reveal
              className={`hud mx-auto flex w-full max-w-[380px] min-w-0 flex-col overflow-hidden rounded-2xl border bg-surface transition-[border-color,box-shadow] duration-200 ease-[var(--ease-out)] md:max-w-none ${
                isPlaying ? 'border-accent/55 ring-4 ring-accent/12' : 'border-line'
              }`}
            >
              <div className="relative bg-black">
                <video
                  ref={(el) => {
                    videoRefs.current[item.id] = el
                  }}
                  data-video-id={item.id}
                  onLoadedMetadata={(event) => {
                    event.currentTarget.volume = START_VOLUME
                  }}
                  src={item.src}
                  poster={item.poster}
                  controls
                  playsInline
                  preload="metadata"
                  width={item.width}
                  height={item.height}
                  onPlay={() => handlePlay(item.id)}
                  onPause={() => handlePauseOrEnd(item.id)}
                  onEnded={() => handlePauseOrEnd(item.id)}
                  className="aspect-[9/16] w-full bg-black object-contain"
                >
                  Tu navegador no puede reproducir este video.
                </video>
                {isFirst && needsSound && (
                  <button
                    type="button"
                    onClick={enableSound}
                    className="absolute top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/75 px-4 py-2 text-sm font-medium text-white backdrop-blur-md transition-ui can-hover:hover:bg-black/90"
                  >
                    <Volume2 className="size-4" aria-hidden="true" />
                    Activar sonido
                  </button>
                )}
              </div>

              <div className="flex flex-1 flex-col p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                    {item.index} · {item.date} · {item.duration}
                  </span>
                  {item.awarded ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-400/[0.09] px-2 py-0.5 text-[11px] font-medium text-amber-800">
                      <Award className="size-3" aria-hidden="true" />
                      {item.tag}
                    </span>
                  ) : (
                    <span className="rounded-md border border-line bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
                      {item.tag}
                    </span>
                  )}
                </div>

                <h3 className="mt-3 text-xl leading-snug font-semibold text-balance text-zinc-100">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-pretty text-zinc-400">{item.summary}</p>

                <div className="mt-auto flex flex-col gap-2 pt-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.links.map(({ label, href, Icon }) => (
                      <a
                        key={label}
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Ver «${item.title}» en ${label}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-ui can-hover:hover:border-accent/45 can-hover:hover:bg-accent/[0.06] can-hover:hover:text-zinc-100"
                      >
                        <Icon className="size-3.5 text-accent" />
                        {label}
                      </a>
                    ))}
                  </div>
                  {item.awarded && (
                    <a
                      href="#constancia-divulgacion"
                      className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-amber-500/25 bg-amber-400/[0.07] px-3 py-1.5 text-xs font-medium text-amber-800 transition-ui can-hover:hover:border-amber-500/45 can-hover:hover:bg-amber-400/[0.12]"
                    >
                      <Award className="size-3.5" aria-hidden="true" />
                      Ver reconocimiento AMQO
                    </a>
                  )}
                </div>
              </div>
            </article>
          )
        })}
      </div>

      {/* Reconocimiento del primer video (bioluminiscencia): se ilumina al reproducirlo. */}
      <div
        id="constancia-divulgacion"
        data-reveal
        className={`hud mt-8 grid scroll-mt-24 items-center gap-6 rounded-2xl border bg-surface p-4 transition-[border-color,box-shadow] duration-200 ease-[var(--ease-out)] sm:p-5 lg:mt-10 lg:grid-cols-12 ${
          awardHighlighted ? 'border-accent/55 ring-4 ring-accent/12' : 'border-line'
        }`}
      >
        <div className="flex flex-col items-start lg:col-span-5">
          <p className="inline-flex items-center gap-2 rounded-md border border-amber-500/25 bg-amber-400/[0.09] px-2.5 py-1 text-xs font-medium text-amber-800">
            <Award className="size-3.5" aria-hidden="true" />
            Primer lugar, concurso de divulgación científica
          </p>
          <h3 className="mt-3 text-2xl leading-tight font-semibold text-balance text-zinc-100">
            Constancia · ¿Qué es la bioluminiscencia?
          </h3>
          <p className="mt-2 text-sm text-zinc-300">
            Academia Mexicana de Química Orgánica · 1 de diciembre de 2023
          </p>
          <p className="mt-3 text-sm leading-relaxed text-pretty text-zinc-400">
            Reconocimiento otorgado al primer video de esta sección en el concurso «La química en la vida cotidiana».
            Acércala para leer cualquier detalle o ábrela en PDF.
          </p>
          <a
            href={AWARD.pdf}
            target="_blank"
            rel="noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3.5 py-2 text-[13px] font-medium text-zinc-100 transition-ui can-hover:hover:border-accent/45 can-hover:hover:bg-accent/[0.06]"
          >
            <Download className="size-4" aria-hidden="true" />
            Abrir la constancia
          </a>
        </div>

        <div className="min-w-0 lg:col-span-7">
          <div className="aspect-[4/3] max-h-[380px] w-full min-w-0 overflow-hidden">
            <ZoomCanvas
              src={AWARD.scan}
              preview={AWARD.preview}
              alt="Constancia del primer lugar en el concurso de divulgación de la AMQO"
              ratio={AWARD.ratio}
            />
          </div>
        </div>
      </div>
    </section>
  )
}
