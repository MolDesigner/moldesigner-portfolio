import { useEffect, useState } from 'react'
import ThreeStage from './ThreeStage.jsx'

/* Cada escena se descarga solo cuando se muestra su proyecto. */
const SCENES = {
  dmpnn: () => import('./scenes/modelDmpnn.js'),
  cnn: () => import('./scenes/modelCnn.js'),
  rnn: () => import('./scenes/modelRnn.js'),
  screening: () => import('./scenes/modelVirtualScreening.js'),
  transformer: () => import('./scenes/model1Transformer.js'),
}

/* Tema del portafolio: lo fija `data-theme` en <html> (ver Navbar). */
function useDocTheme() {
  const read = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
  const [theme, setTheme] = useState(read)
  useEffect(() => {
    const mo = new MutationObserver(() => setTheme(read()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
  }, [])
  return theme
}

export default function ThreeCover({ scene, heightClass = 'h-[340px] sm:h-[380px]', showControls = true, showDetails = true, onTourComplete }) {
  const theme = useDocTheme()
  const [loaded, setLoaded] = useState(null)
  const mod = loaded?.scene === scene ? loaded.mod : null

  useEffect(() => {
    let alive = true
    SCENES[scene]?.().then((m) => alive && setLoaded({ scene, mod: m }))
    return () => {
      alive = false
    }
  }, [scene])

  if (!mod) {
    return (
      <div
        className={`flex w-full items-center justify-center rounded-xl border border-line bg-surface-2 font-mono text-[11px] text-zinc-500 ${heightClass}`}
      >
        Cargando modelo 3D…
      </div>
    )
  }

  return (
    <ThreeStage
      key={mod.MODEL_META.id}
      meta={mod.MODEL_META}
      createSceneContent={mod.createSceneContent}
      theme={theme}
      heightClass={heightClass}
      showControls={showControls}
      showDetails={showDetails}
      onTourComplete={onTourComplete}
    />
  )
}
