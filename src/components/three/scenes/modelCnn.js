import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  applyThemeToHierarchy,
  createDatumPlane,
  createDualShell,
  createRegistrationGuides,
  getPalette,
  updateModulesHighlight,
} from '../threeUtils.js'

export const MODEL_META = {
  id: 'cnn-vision',
  index: '/02',
  title: 'Red Neuronal Convolucional (CNN · Visión y Microscopía)',
  subtitle:
    'Del píxel al diagnóstico: kernel 3×3 deslizante, ReLU, MaxPool, vector 512-d y Softmax sobre microscopía de células sanguíneas.',
  domain: 'Visión Computacional',
  placement: 'Arquitecturas /02 / CNN Microscopía',
  description:
    'Una CNN entrenada desde cero (4.78 M parámetros) clasifica 13 tipos de células sanguíneas: filtros 3×3 extraen bordes, texturas y formas; ReLU y MaxPool las condensan; una capa densa y Softmax emiten la probabilidad por clase.',
  camera: {
    position: [10.77, 5.27, 13.52],
    target: [0.3, -0.08, 0],
    fov: 26,
  },
  modules: [
    {
      id: 'input-microscopy-matrix',
      code: 'MOD-01',
      shortTitle: 'Imagen',
      title: 'Tensor de entrada H×W×C',
      role: 'Recibe la imagen de microscopía como una cuadrícula de píxeles con 3 canales de color (RGB). Cada celda guarda un número entre 0 y 1; la red no ve "una célula", solo estos números.',
      importance:
        'Es la única fuente de información: si la imagen llega mal escalada o con poca resolución, ninguna capa posterior puede recuperar el detalle perdido del núcleo o los gránulos.',
      mechanism: 'X ∈ ℝ^{H×W×C},  x ∈ [0,1]',
      metric: '368×368×3 · RGB · 31 489 imgs',
    },
    {
      id: 'conv-sliding-kernel',
      code: 'MOD-02',
      shortTitle: 'Kernel 3×3',
      title: 'Convolución: kernel deslizante K×K',
      role: 'Una ventana de 3×3 pesos aprendidos se desliza por la imagen con paso (stride) 1. En cada posición multiplica los 9 píxeles por sus pesos, los suma y añade un sesgo para generar un valor del mapa.',
      importance:
        'Reutiliza los mismos pesos en toda la imagen para detectar un patrón esté donde esté con pocos parámetros. Sin convolución, una capa densa perdería la vecindad espacial y explotaría en peso.',
      mechanism: 'Y[i,j] = Σₘ Σₙ Σ_c W[m,n,c]·X[i+m, j+n, c] + b',
      metric: '3×3 · stride 1 · pad 1 · 32→512 filtros',
    },
    {
      id: 'feature-map-pyramid',
      code: 'MOD-03',
      shortTitle: 'Mapas + ReLU',
      title: 'Mapas de características con ReLU',
      role: 'Cada filtro genera un mapa; ReLU pone en cero todo valor negativo y deja pasar los positivos. Al apilar capas, los primeros mapas detectan bordes, luego texturas y al final formas completas (núcleo, gránulos).',
      importance:
        'ReLU aporta la no linealidad: sin ella, apilar capas equivaldría a una sola operación lineal incapaz de aprender formas complejas. La profundidad en canales convierte píxeles en rasgos morfológicos.',
      mechanism: 'A = ReLU(Y) = max(0, Y)',
      metric: '5 bloques · 32→512 canales · 368→11 px',
    },
    {
      id: 'pooling-flatten-funnel',
      code: 'MOD-04',
      shortTitle: 'Pooling',
      title: 'Pooling y vector de rasgos',
      role: 'MaxPool 2×2 recorre el mapa en parches y conserva solo el valor más alto de cada uno, reduciendo a la mitad alto y ancho. Al final, un pooling global promedia cada canal y entrega un vector compacto.',
      importance:
        'Reduce el cálculo, da tolerancia a desplazamientos o rotaciones de la célula y conserva el rasgo más fuerte. Sin este paso la capa final sobreajustaría la posición exacta de cada píxel.',
      mechanism: 'P[i,j] = max(A[2i:2i+2, 2j:2j+2])  →  h = GAP(P) ∈ ℝ⁵¹²',
      metric: 'MaxPool 2×2 · 184→11 px · vector 512-d',
    },
    {
      id: 'softmax-classification-head',
      code: 'MOD-05',
      shortTitle: 'Softmax',
      title: 'Capa densa y clasificador Softmax',
      role: 'Una capa totalmente conectada (512→128→clases) combina todos los rasgos y produce un puntaje (logit) por clase. Softmax los convierte en probabilidades que suman 1; la mayor es el diagnóstico.',
      importance:
        'Es donde los rasgos se vuelven una decisión: sin la capa densa nada combina la evidencia de todo el campo, y sin Softmax los puntajes no serían comparables ni interpretables como confianza.',
      mechanism: 'z = W·h + b;   p_c = e^{z_c} / Σⱼ e^{z_j}',
      metric: 'Exactitud 0.956 · F1 macro 0.832 · 13 clases',
    },
  ],
}

const PIXEL_GRID = 7
const PIXEL_PITCH = 0.215

// 16×16 Wright-Giemsa stained Neutrophil microscopy bitmap (16 rows × 16 cols)
// '.' slide, ',' corner tick, 'm' membrane, 'c' cytoplasm, 'g' granule,
// 'n' nucleus rim, 'N' nucleus deep core, 'b' chromatin bridge
const CELL_BITMAP_16 = [
  ',..............,',
  '.....mmmmmm.....',
  '...mmccccccmm...',
  '..mccgccccgccm..',
  '.mcgnnccccnnccm.',
  '.mcnNNnccnNNncm.',
  '.mcnNNnbbnNNncm.',
  '.mccnncccbnnccm.',
  '.mcgccnbbnccgcm.',
  '.mcccnNNNNncccm.',
  '.mccgnNNNNngccm.',
  '.mccccnnnnccccm.',
  '..mccgccccgccm..',
  '...mmccccccmm...',
  '.....mmmmmm.....',
  ',..............,',
]

const CELL_COLORS_DARK = {
  '.': [232, 238, 248],
  ',': [186, 198, 220],
  m: [212, 92, 122],
  c: [244, 178, 190],
  g: [216, 134, 176],
  n: [124, 58, 237],
  N: [67, 25, 130],
  b: [109, 40, 217],
}

const CELL_COLORS_LIGHT = {
  '.': [242, 246, 252],
  ',': [196, 206, 224],
  m: [198, 76, 108],
  c: [242, 168, 182],
  g: [204, 118, 166],
  n: [109, 40, 217],
  N: [56, 18, 114],
  b: [91, 33, 182],
}

const CELL_INTENSITY = {
  '.': 0.08,
  ',': 0.12,
  m: 0.62,
  c: 0.34,
  g: 0.56,
  n: 0.84,
  N: 1.0,
  b: 0.78,
}

const ROULETTE_CLASSES = [
  { label: 'Basófilo', pct: '0.2%', ratio: 0.002, winner: false },
  { label: 'Eosinófilo', pct: '1.4%', ratio: 0.014, winner: false },
  { label: 'Linfocito', pct: '3.8%', ratio: 0.038, winner: false },
  { label: 'Monocito', pct: '0.3%', ratio: 0.003, winner: false },
  { label: 'Neutrófilo', pct: '94.2%', ratio: 0.942, winner: true },
  { label: 'Eritroblasto', pct: '0.1%', ratio: 0.001, winner: false },
]
const ROULETTE_WINNER_IDX = 4
const ROULETTE_SPIN_START = 33.2
const ROULETTE_SPIN_END = 42.4
const ROULETTE_TOTAL_STEPS = 22
const ROULETTE_START_IDX =
  (((ROULETTE_WINNER_IDX - ROULETTE_TOTAL_STEPS) % ROULETTE_CLASSES.length) +
    ROULETTE_CLASSES.length) %
  ROULETTE_CLASSES.length
const ROULETTE_CUBIC_CAP = 0.78
const ROULETTE_CUBIC_NORM = 1 - (1 - ROULETTE_CUBIC_CAP) ** 3

// Sobel-x learned 3×3 kernel weights: negative left, zero center, positive right
const KERNEL_WEIGHTS = [-1, 0, 1, -2, 0, 2, -1, 0, 1]
const KERNEL_TILE_COUNT = 9

const CONV_LAYERS = [
  { grid: 5, baseX: -0.57, sx: 0.036, sy: 1.38, sz: 1.38, pitch: 0.225, voxYZ: 0.175 },
  { grid: 4, baseX: -0.19, sx: 0.046, sy: 1.18, sz: 1.18, pitch: 0.235, voxYZ: 0.18 },
  { grid: 4, baseX: 0.19, sx: 0.056, sy: 1.04, sz: 1.04, pitch: 0.21, voxYZ: 0.162 },
  { grid: 3, baseX: 0.57, sx: 0.068, sy: 0.88, sz: 0.88, pitch: 0.23, voxYZ: 0.178 },
]

// 2×2 MaxPool quadrants over Layer 2 (4×4 grid -> 4 quadrants of 2×2)
const POOL_QUADRANTS = [
  { r0: 0, c0: 0, qy: 0.24, qz: -0.24 },
  { r0: 0, c0: 2, qy: 0.24, qz: 0.24 },
  { r0: 2, c0: 0, qy: -0.24, qz: -0.24 },
  { r0: 2, c0: 2, qy: -0.24, qz: 0.24 },
]

const LATENT_NODE_COUNT = 8
const LATENT_Y = [-0.385, -0.275, -0.165, -0.055, 0.055, 0.165, 0.275, 0.385]

const SOFTMAX_Y = [0.44, 0.22, 0.0, -0.22, -0.44]
const SOFTMAX_LOGITS = [-0.45, 0.28, 3.12, -0.62, -1.05]
const SOFTMAX_PROBS = [0.038, 0.014, 0.942, 0.006, 0.004]
const SOFTMAX_WINNER_IDX = 2

const LANES = [
  { y: 0, z: 0, yOut: 0.0, strength: 1.0 },
  { y: 0.34, z: 0.34, yOut: 0.44, strength: 0.72 },
  { y: 0.34, z: -0.34, yOut: 0.22, strength: 0.58 },
  { y: -0.34, z: 0.34, yOut: -0.22, strength: 0.44 },
  { y: -0.34, z: -0.34, yOut: -0.44, strength: 0.35 },
]

const PACKETS_PER_LANE = 14
const FLOW_PACKET_COUNT = LANES.length * PACKETS_PER_LANE // 70
const FRUSTUM_PULSE_COUNT = 8 // 4 back gather + 4 forward converge pulses
const POOL_PULSE_COUNT = 4 // 4 MaxPool winner carrier pulses
const DENSE_PULSE_COUNT = 16 // 8 winning-class + 8 runner-up weighted Dense bursts
const TOTAL_PACKET_INSTANCES =
  FLOW_PACKET_COUNT +
  LATENT_NODE_COUNT +
  FRUSTUM_PULSE_COUNT +
  POOL_PULSE_COUNT +
  DENSE_PULSE_COUNT // 106 (0 DC extra)
const SAMPLES_PER_LANE = 32
const PATCH_FRAME_SEGMENTS = 4 // 3×3 active patch reticle on MOD-01
const FRUSTUM_RAY_COUNT = 8
const POOL_BOX_SEGMENTS = 16 // 4 quadrants × 4 edges
const POOL_RAY_SEGMENTS = 4
const FUNNEL_RAY_SEGMENTS = 8 // 4 quadrants × 2 internal funnel rays to GAP latent nodes
const DENSE_SEGMENTS = LATENT_NODE_COUNT * SOFTMAX_Y.length // 40

// 25 serpentine kernel positions (kr ∈ 0..4, kc ∈ 0..4)
const SCAN_PATH = []
const SCAN_ORDER_GRID = new Int8Array(25)
for (let i = 0; i < 25; i++) {
  const kr = Math.floor(i / 5)
  const stepCol = i % 5
  const kc = kr % 2 === 0 ? stepCol : 4 - stepCol
  SCAN_PATH.push({ kr, kc })
  SCAN_ORDER_GRID[kr * 5 + kc] = i
}
const SCAN_CYCLE_LEN = 48 // 0..24 forward scan, 25..47 pool -> dense -> softmax + continuous return
const SCAN_RATE = 4.0 // 4 steps/s -> 12 s full cycle, 6.25 s scan, 2.25 s pool, 1.25 s dense, 2.25 s softmax

const KERNEL_CORNER_SIGNS = [
  [-1, -1],
  [-1, 1],
  [1, 1],
  [1, -1],
]

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function seededUnit(seed) {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return s - Math.floor(s)
}

function positiveMod(val, mod) {
  return ((val % mod) + mod) % mod
}

function scanPosAt(stepIndex) {
  const idx = positiveMod(stepIndex, SCAN_CYCLE_LEN)
  return SCAN_PATH[idx < 25 ? idx : SCAN_CYCLE_LEN - idx]
}

function pulseWindow(x, start, end) {
  if (x <= start || x >= end) return 0
  const u = (x - start) / (end - start)
  return Math.sin(u * Math.PI)
}

function createMicroscopyTexture(THREE, initTheme) {
  const fillRgba = (buf, t) => {
    const map = t === 'dark' ? CELL_COLORS_DARK : CELL_COLORS_LIGHT
    for (let r = 0; r < 16; r++) {
      const row = CELL_BITMAP_16[r]
      for (let c = 0; c < 16; c++) {
        const rgb = map[row[c]] || map['.']
        const idx = (r * 16 + c) * 4
        buf[idx] = rgb[0]
        buf[idx + 1] = rgb[1]
        buf[idx + 2] = rgb[2]
        buf[idx + 3] = 255
      }
    }
  }

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = 16
    canvas.height = 16
    const ctx = canvas.getContext('2d')
    const paint = (t) => {
      const map = t === 'dark' ? CELL_COLORS_DARK : CELL_COLORS_LIGHT
      for (let r = 0; r < 16; r++) {
        const row = CELL_BITMAP_16[r]
        for (let c = 0; c < 16; c++) {
          const rgb = map[row[c]] || map['.']
          ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
          ctx.fillRect(c, r, 1, 1)
        }
      }
    }
    paint(initTheme)
    const texture = new THREE.CanvasTexture(canvas)
    texture.magFilter = THREE.NearestFilter
    texture.minFilter = THREE.NearestFilter
    texture.generateMipmaps = false
    texture.colorSpace = THREE.SRGBColorSpace
    texture.needsUpdate = true
    return {
      texture,
      updateTheme(nextTheme) {
        paint(nextTheme)
        texture.needsUpdate = true
      },
    }
  }

  const data = new Uint8Array(16 * 16 * 4)
  fillRgba(data, initTheme)
  const texture = new THREE.DataTexture(data, 16, 16, THREE.RGBAFormat)
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  texture.flipY = true
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return {
    texture,
    updateTheme(nextTheme) {
      fillRgba(data, nextTheme)
      texture.needsUpdate = true
    },
  }
}

function createRouletteTexture(THREE, initTheme) {
  let curTheme = initTheme
  let curPhase = 'lock'
  let curActiveIdx = ROULETTE_WINNER_IDX
  let curLockFlash = false

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 540
    const ctx = canvas.getContext('2d')

    const paint = (t, phase, activeIdx, lockFlash) => {
      const isDark = t === 'dark'
      const isSpin = phase === 'spin'
      const winFg = isDark ? '#34d399' : '#059669'
      const winBright = isDark ? '#6ee7b7' : '#10b981'
      const winText = isDark ? '#ecfdf5' : '#065f46'
      const spinFg = isDark ? '#38bdf8' : '#1d4ed8'
      const spinText = isDark ? '#f8fafc' : '#0f172a'
      const spinMuted = isDark ? '#7dd3fc' : '#1d4ed8'
      const headerFg = isDark ? 'rgba(148,163,184,0.72)' : 'rgba(71,85,105,0.78)'
      const railFg = isDark ? 'rgba(148,163,184,0.22)' : 'rgba(15,23,42,0.16)'
      const textMuted = isDark ? 'rgba(148,163,184,0.48)' : 'rgba(51,65,85,0.56)'
      const textTrail = isDark ? 'rgba(203,213,225,0.72)' : 'rgba(30,41,59,0.72)'
      const trackFg = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.10)'
      const barMuted = isDark ? 'rgba(148,163,184,0.34)' : 'rgba(71,85,105,0.30)'

      // Pure transparent frameless canvas (ZERO monitor housing or box border)
      ctx.clearRect(0, 0, 512, 540)

      // Minimalist floating header
      ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      ctx.fillStyle = headerFg
      ctx.fillText('SOFTMAX · RULETA', 22, 24)

      if (isSpin) {
        ctx.fillStyle = spinFg
        ctx.beginPath()
        ctx.arc(372, 24, 4, 0, Math.PI * 2)
        ctx.fill()
        ctx.textAlign = 'right'
        ctx.fillText('EVALUANDO', 488, 24)
      } else {
        ctx.fillStyle = winFg
        ctx.beginPath()
        ctx.arc(406, 24, 4, 0, Math.PI * 2)
        ctx.fill()
        ctx.textAlign = 'right'
        ctx.fillText('Σp = 1.0', 488, 24)
      }

      // Delicate vertical architectural index hairline
      ctx.fillStyle = railFg
      ctx.fillRect(21, 56, 2, 456)

      const count = ROULETTE_CLASSES.length
      const trailIdx = (activeIdx - 1 + count) % count
      const rowStart = 52
      const rowStep = 78
      const rowH = 66
      const barX = 52
      const barW = 434

      for (let i = 0; i < count; i++) {
        const row = ROULETTE_CLASSES[i]
        const yTop = rowStart + i * rowStep
        const yMid = yTop + 26
        const barY = yTop + 52
        const isLockedWinner = !isSpin && i === ROULETTE_WINNER_IDX
        const isSpinCursor = isSpin && i === activeIdx
        const isSpinTrail = isSpin && i === trailIdx

        if (isLockedWinner) {
          // Soft frameless horizontal emerald glow fading cleanly to transparent
          const grad = ctx.createLinearGradient(20, 0, 496, 0)
          grad.addColorStop(
            0,
            isDark
              ? lockFlash
                ? 'rgba(52,211,153,0.28)'
                : 'rgba(52,211,153,0.17)'
              : lockFlash
                ? 'rgba(5,150,105,0.20)'
                : 'rgba(5,150,105,0.12)',
          )
          grad.addColorStop(0.76, isDark ? 'rgba(52,211,153,0.05)' : 'rgba(5,150,105,0.04)')
          grad.addColorStop(1, 'rgba(52,211,153,0)')
          ctx.fillStyle = grad
          ctx.fillRect(20, yTop, 476, rowH)

          // Glowing minimalist Synthesis Emerald indicator bar
          ctx.save()
          ctx.shadowColor = winFg
          ctx.shadowBlur = isDark ? (lockFlash ? 22 : 14) : lockFlash ? 10 : 5
          ctx.fillStyle = lockFlash && isDark ? winBright : winFg
          ctx.fillRect(19, yTop + 6, 6, rowH - 12)
          ctx.restore()

          // Pointer chevron
          ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace'
          ctx.textAlign = 'left'
          ctx.fillStyle = winFg
          ctx.fillText('▸', 32, yMid + 1)

          // Winner class name in Synthesis Emerald
          ctx.save()
          ctx.font = '700 31px ui-sans-serif, system-ui, -apple-system, sans-serif'
          ctx.textAlign = 'left'
          ctx.fillStyle = lockFlash && isDark ? winBright : winFg
          if (isDark) {
            ctx.shadowColor = winFg
            ctx.shadowBlur = lockFlash ? 16 : 9
          }
          ctx.fillText(row.label, barX, yMid)
          ctx.restore()

          // Winner probability readout
          ctx.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace'
          ctx.textAlign = 'right'
          ctx.fillStyle = winText
          ctx.fillText(row.pct, 486, yMid)

          // Clean minimalist glowing probability bar beside winner
          ctx.fillStyle = trackFg
          ctx.fillRect(barX, barY, barW, 6)

          const fillW = Math.round(barW * row.ratio)
          ctx.save()
          ctx.shadowColor = winFg
          ctx.shadowBlur = isDark ? (lockFlash ? 16 : 10) : 5
          ctx.fillStyle = lockFlash && isDark ? winBright : winFg
          ctx.fillRect(barX, barY, fillW, 6)
          ctx.fillStyle = isDark ? '#a7f3d0' : winBright
          ctx.fillRect(barX + fillW - 4, barY - 1, 6, 8)
          ctx.restore()
        } else if (isSpinCursor) {
          // Active spinning roulette cursor with luminous trailing wash
          const grad = ctx.createLinearGradient(20, 0, 496, 0)
          grad.addColorStop(0, isDark ? 'rgba(56,189,248,0.20)' : 'rgba(29,78,216,0.12)')
          grad.addColorStop(0.76, isDark ? 'rgba(56,189,248,0.05)' : 'rgba(29,78,216,0.03)')
          grad.addColorStop(1, 'rgba(56,189,248,0)')
          ctx.fillStyle = grad
          ctx.fillRect(20, yTop + 2, 476, rowH - 4)

          ctx.save()
          ctx.shadowColor = spinFg
          ctx.shadowBlur = isDark ? 16 : 7
          ctx.fillStyle = spinFg
          ctx.fillRect(19, yTop + 8, 6, rowH - 16)
          ctx.restore()

          ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace'
          ctx.textAlign = 'left'
          ctx.fillStyle = spinFg
          ctx.fillText('▸', 32, yMid + 1)

          ctx.font = '700 29px ui-sans-serif, system-ui, -apple-system, sans-serif'
          ctx.textAlign = 'left'
          ctx.fillStyle = spinText
          ctx.fillText(row.label, barX, yMid)

          ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace'
          ctx.textAlign = 'right'
          ctx.fillStyle = spinMuted
          ctx.fillText('···', 486, yMid)

          ctx.fillStyle = trackFg
          ctx.fillRect(barX, barY, barW, 4)
          ctx.save()
          ctx.shadowColor = spinFg
          ctx.shadowBlur = isDark ? 10 : 4
          ctx.fillStyle = spinFg
          ctx.fillRect(barX, barY, Math.round(barW * 0.42), 4)
          ctx.restore()
        } else if (isSpinTrail) {
          // Subtle motion-trail whisper one slot behind cursor
          const grad = ctx.createLinearGradient(20, 0, 420, 0)
          grad.addColorStop(0, isDark ? 'rgba(56,189,248,0.07)' : 'rgba(29,78,216,0.05)')
          grad.addColorStop(1, 'rgba(56,189,248,0)')
          ctx.fillStyle = grad
          ctx.fillRect(20, yTop + 6, 400, rowH - 12)

          ctx.fillStyle = spinFg
          ctx.fillRect(20, yMid - 10, 4, 20)

          ctx.font = '600 25px ui-sans-serif, system-ui, -apple-system, sans-serif'
          ctx.textAlign = 'left'
          ctx.fillStyle = textTrail
          ctx.fillText(row.label, barX, yMid)

          ctx.fillStyle = trackFg
          ctx.fillRect(barX, barY + 1, barW, 2)
        } else {
          // Subtly muted non-winning class row
          ctx.fillStyle = railFg
          ctx.fillRect(20, yMid - 4, 4, 8)

          ctx.font = '500 24px ui-sans-serif, system-ui, -apple-system, sans-serif'
          ctx.textAlign = 'left'
          ctx.fillStyle = textMuted
          ctx.fillText(row.label, barX, yMid)

          if (!isSpin) {
            ctx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace'
            ctx.textAlign = 'right'
            ctx.fillStyle = textMuted
            ctx.fillText(row.pct, 486, yMid)

            ctx.fillStyle = trackFg
            ctx.fillRect(barX, barY + 1, barW, 3)
            const fillW = Math.max(4, Math.round(barW * row.ratio))
            ctx.fillStyle = barMuted
            ctx.fillRect(barX, barY + 1, fillW, 3)
          } else {
            ctx.fillStyle = trackFg
            ctx.fillRect(barX, barY + 1, barW, 2)
          }
        }
      }
    }

    paint(curTheme, curPhase, curActiveIdx, curLockFlash)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    texture.needsUpdate = true
    return {
      texture,
      updateState(nextTheme, nextPhase, nextActiveIdx, nextLockFlash) {
        if (
          nextTheme === curTheme &&
          nextPhase === curPhase &&
          nextActiveIdx === curActiveIdx &&
          nextLockFlash === curLockFlash
        ) {
          return
        }
        curTheme = nextTheme
        curPhase = nextPhase
        curActiveIdx = nextActiveIdx
        curLockFlash = nextLockFlash
        paint(curTheme, curPhase, curActiveIdx, curLockFlash)
        texture.needsUpdate = true
      },
      updateTheme(nextTheme) {
        if (nextTheme === curTheme) return
        curTheme = nextTheme
        paint(curTheme, curPhase, curActiveIdx, curLockFlash)
        texture.needsUpdate = true
      },
    }
  }

  // Headless Node fallback
  const data = new Uint8Array(4 * 4 * 4)
  const fillFallback = (t, phase) => {
    const isDark = t === 'dark'
    const isSpin = phase === 'spin'
    for (let i = 0; i < 16; i++) {
      const idx = i * 4
      data[idx] = isSpin ? 56 : isDark ? 52 : 5
      data[idx + 1] = isSpin ? 189 : isDark ? 211 : 150
      data[idx + 2] = isSpin ? 248 : isDark ? 153 : 105
      data[idx + 3] = 255
    }
  }
  fillFallback(curTheme, curPhase)
  const texture = new THREE.DataTexture(data, 4, 4, THREE.RGBAFormat)
  texture.flipY = true
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return {
    texture,
    updateState(nextTheme, nextPhase, nextActiveIdx, nextLockFlash) {
      if (
        nextTheme === curTheme &&
        nextPhase === curPhase &&
        nextActiveIdx === curActiveIdx &&
        nextLockFlash === curLockFlash
      ) {
        return
      }
      curTheme = nextTheme
      curPhase = nextPhase
      curActiveIdx = nextActiveIdx
      curLockFlash = nextLockFlash
      fillFallback(curTheme, curPhase)
      texture.needsUpdate = true
    },
    updateTheme(nextTheme) {
      if (nextTheme === curTheme) return
      curTheme = nextTheme
      fillFallback(curTheme, curPhase)
      texture.needsUpdate = true
    },
  }
}

export function createSceneContent({ THREE, scene, theme = 'dark' }) {
  const root = new THREE.Group()
  scene.add(root)

  const palInit = getPalette(theme)

  const makeBox = (w, h, d, x = 0, y = 0, z = 0) => {
    const geo = new THREE.BoxGeometry(w, h, d)
    if (x !== 0 || y !== 0 || z !== 0) geo.translate(x, y, z)
    return geo
  }

  const mergeParts = (parts) => {
    const merged = mergeGeometries(parts, false)
    for (let i = 0; i < parts.length; i++) {
      parts[i].dispose()
    }
    return merged
  }

  // ---------------------------------------------------------------------------
  // Swiss Architectural Blueprint Datum Plane (1 DC)
  // ---------------------------------------------------------------------------
  const datum = createDatumPlane(-1.35, 17, theme)
  root.add(datum.mesh)

  // ---------------------------------------------------------------------------
  // MOD-01: Input Microscopy Image (3 DC: 2 DualShell frame + 1 crisp 16×16 pixel-art plane)
  // ---------------------------------------------------------------------------
  const mod1 = new THREE.Group()
  mod1.userData.moduleId = 'input-microscopy-matrix'
  mod1.userData.homePos = new THREE.Vector3(-2.55, 0, 0)
  mod1.userData.explodeOffset = new THREE.Vector3(-0.92, 0.12, 0)
  mod1.userData.accent = 'blue'
  mod1.userData.bottomOffset = 0.94
  mod1.position.copy(mod1.userData.homePos)

  const mod1FrameGeo = mergeParts([
    makeBox(0.14, 0.12, 1.88, 0, 0.88, 0),
    makeBox(0.14, 0.12, 1.88, 0, -0.88, 0),
    makeBox(0.14, 1.64, 0.12, 0, 0, 0.88),
    makeBox(0.14, 1.64, 0.12, 0, 0, -0.88),
    makeBox(0.08, 0.16, 0.16, -0.1, 0.82, 0.82),
    makeBox(0.08, 0.16, 0.16, -0.1, 0.82, -0.82),
    makeBox(0.08, 0.16, 0.16, -0.1, -0.82, 0.82),
    makeBox(0.08, 0.16, 0.16, -0.1, -0.82, -0.82),
  ])
  const mod1Frame = createDualShell(mod1FrameGeo, {
    theme,
    variant: 'primary',
    edgeThreshold: 15,
    moduleId: 'input-microscopy-matrix',
  })
  mod1.add(mod1Frame)

  // Crisp 16×16 Wright-Giemsa Neutrophil pixel-art CanvasTexture (NearestFilter)
  const microscopyTexHandle = createMicroscopyTexture(THREE, theme)
  const inputImageGeo = new THREE.PlaneGeometry(1.56, 1.56)
  inputImageGeo.rotateY(Math.PI / 2)
  const inputImageMat = new THREE.MeshBasicMaterial({
    map: microscopyTexHandle.texture,
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
  })
  const inputImageMesh = new THREE.Mesh(inputImageGeo, inputImageMat)
  inputImageMesh.position.set(0.045, 0, 0)
  inputImageMesh.userData.moduleId = 'input-microscopy-matrix'
  mod1.add(inputImageMesh)

  // Sample 7×7 luminance intensity grid directly from the 16×16 cell bitmap for true Sobel-x L0
  const pixelMeta = []
  for (let r = 0; r < PIXEL_GRID; r++) {
    const r0 = Math.floor((r / PIXEL_GRID) * 16)
    const r1 = Math.min(16, Math.ceil(((r + 1) / PIXEL_GRID) * 16))
    for (let c = 0; c < PIXEL_GRID; c++) {
      const c0 = Math.floor((c / PIXEL_GRID) * 16)
      const c1 = Math.min(16, Math.ceil(((c + 1) / PIXEL_GRID) * 16))
      let sum = 0
      let count = 0
      for (let br = r0; br < r1; br++) {
        const rowStr = CELL_BITMAP_16[br]
        for (let bc = c0; bc < c1; bc++) {
          sum += CELL_INTENSITY[rowStr[bc]] ?? 0.1
          count++
        }
      }
      const intensity = count > 0 ? sum / count : 0.1
      pixelMeta.push({
        r,
        c,
        y: (3 - r) * PIXEL_PITCH,
        z: (c - 3) * PIXEL_PITCH,
        intensity,
      })
    }
  }
  root.add(mod1)

  // ---------------------------------------------------------------------------
  // MOD-02: Conv Sliding Kernel 3×3 (4 DC: 2 gantry DualShell + 1 frame Mesh + 1 9-tile InstancedMesh)
  // ---------------------------------------------------------------------------
  const mod2 = new THREE.Group()
  mod2.userData.moduleId = 'conv-sliding-kernel'
  mod2.userData.homePos = new THREE.Vector3(-1.42, 0, 0)
  mod2.userData.explodeOffset = new THREE.Vector3(-0.45, -0.1, 0.16)
  mod2.userData.accent = 'blue'
  mod2.userData.bottomOffset = 0.94
  mod2.position.copy(mod2.userData.homePos)

  const mod2GantryGeo = mergeParts([
    makeBox(0.18, 0.1, 1.88, 0, 0.89, 0),
    makeBox(0.18, 0.1, 1.88, 0, -0.89, 0),
    makeBox(0.18, 1.68, 0.1, 0, 0, 0.89),
    makeBox(0.18, 1.68, 0.1, 0, 0, -0.89),
    makeBox(0.04, 0.04, 1.68, 0, 0.81, 0),
    makeBox(0.04, 0.04, 1.68, 0, -0.81, 0),
  ])
  const mod2Gantry = createDualShell(mod2GantryGeo, {
    theme,
    variant: 'primary',
    edgeThreshold: 15,
    moduleId: 'conv-sliding-kernel',
  })
  mod2.add(mod2Gantry)

  // Animated 3×3 Sliding Kernel Carriage (1 DC frame + 1 DC 9 learned weight tiles)
  const kernelGroup = new THREE.Group()
  kernelGroup.userData.moduleId = 'conv-sliding-kernel'

  const kernelGeo = mergeParts([
    makeBox(0.15, 0.045, 0.66, 0, 0.3075, 0),
    makeBox(0.15, 0.045, 0.66, 0, -0.3075, 0),
    makeBox(0.15, 0.57, 0.045, 0, 0, 0.3075),
    makeBox(0.15, 0.57, 0.045, 0, 0, -0.3075),
    makeBox(0.04, 0.018, 0.57, 0, 0.1075, 0),
    makeBox(0.04, 0.018, 0.57, 0, -0.1075, 0),
    makeBox(0.04, 0.57, 0.018, 0, 0, 0.1075),
    makeBox(0.04, 0.57, 0.018, 0, 0, -0.1075),
  ])
  const kernelFrameMat = new THREE.MeshStandardMaterial({
    color: palInit.isDark ? 0xfbbf24 : 0xd97706,
    emissive: palInit.isDark ? 0xfbbf24 : 0xd97706,
    emissiveIntensity: palInit.isDark ? 0.48 : 0.22,
    roughness: 0.32,
    metalness: 0.22,
  })
  const kernelFrameMesh = new THREE.Mesh(kernelGeo, kernelFrameMat)
  kernelFrameMesh.userData.moduleId = 'conv-sliding-kernel'
  kernelGroup.add(kernelFrameMesh)

  // 9 Visible Sobel-x Weight Tiles inside the 3×3 Kernel Window (1 DC)
  const kernelTileGeo = new THREE.BoxGeometry(1, 1, 1)
  const kernelTileMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.26 : 0.44,
    metalness: palInit.isDark ? 0.24 : 0.08,
  })
  const kernelWeightsMesh = new THREE.InstancedMesh(kernelTileGeo, kernelTileMat, KERNEL_TILE_COUNT)
  kernelWeightsMesh.userData.moduleId = 'conv-sliding-kernel'
  kernelWeightsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  kernelGroup.add(kernelWeightsMesh)

  mod2.add(kernelGroup)
  root.add(mod2)

  // ---------------------------------------------------------------------------
  // MOD-03: Feature Map Pyramid (3 DC: 1 plateMesh [8 stacked sub-plates] + 1 plateEdges + 1 voxelMesh)
  // ---------------------------------------------------------------------------
  const mod3 = new THREE.Group()
  mod3.userData.moduleId = 'feature-map-pyramid'
  mod3.userData.homePos = new THREE.Vector3(0.05, 0, 0)
  mod3.userData.explodeOffset = new THREE.Vector3(0.02, 0.16, 0)
  mod3.userData.accent = 'blue'
  mod3.userData.bottomOffset = 0.78
  mod3.position.copy(mod3.userData.homePos)

  const plateGeo = new THREE.BoxGeometry(1, 1, 1)
  const plateMat = new THREE.MeshStandardMaterial({
    color: palInit.bodySecondary,
    roughness: palInit.metalRoughness,
    metalness: palInit.metalness,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
  plateMat.userData.shellVariant = 'secondary'
  // 8 instances: 4 primary Conv plates + 4 offset sub-plates showing multi-channel depth (0 extra DC)
  const plateMesh = new THREE.InstancedMesh(plateGeo, plateMat, CONV_LAYERS.length * 2)
  plateMesh.userData.moduleId = 'feature-map-pyramid'
  plateMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod3.add(plateMesh)

  // Dynamic CAD edges for the 4 primary Conv2D substrate planes (1 DC)
  const tplBoxEdges = new THREE.EdgesGeometry(plateGeo, 15)
  const basePlateEdgeArr = new Float32Array(tplBoxEdges.attributes.position.array)
  tplBoxEdges.dispose()

  const plateEdgePositions = new Float32Array(CONV_LAYERS.length * basePlateEdgeArr.length)
  const plateEdgeGeo = new THREE.BufferGeometry()
  plateEdgeGeo.setAttribute('position', new THREE.BufferAttribute(plateEdgePositions, 3))
  const plateEdgeMat = new THREE.LineBasicMaterial({
    color: palInit.edge,
    transparent: true,
    opacity: palInit.edgeOpacity,
  })
  plateEdgeMat.userData.shellVariant = 'primary'
  plateEdgeMat.userData.isCadEdge = true
  const plateEdges = new THREE.LineSegments(plateEdgeGeo, plateEdgeMat)
  plateEdges.userData.moduleId = 'feature-map-pyramid'
  mod3.add(plateEdges)

  // 66 Hierarchical Feature-Map Voxels across Layers 0..3 (25 + 16 + 16 + 9 = 66)
  // L0 = Sobel edges, L1 = membrane ring textures, L2 = organelle blobs, L3 = 3 semantic motif peaks
  const voxelMeta = []
  let voxelSeedIdx = 0
  for (let k = 0; k < CONV_LAYERS.length; k++) {
    const layer = CONV_LAYERS[k]
    const halfSpan = (layer.grid - 1) * 0.5
    for (let r = 0; r < layer.grid; r++) {
      for (let c = 0; c < layer.grid; c++) {
        const y = (halfSpan - r) * layer.pitch
        const z = (c - halfSpan) * layer.pitch
        const dr = r - halfSpan
        const dc = c - halfSpan
        const radial = Math.hypot(dr, dc)
        const theta = Math.atan2(dr, dc)
        const noise = seededUnit(voxelSeedIdx * 7.13 + k * 19.7 + 3.1) - 0.5

        let preAct = 0
        if (k === 0) {
          // L0 (5×5): True Sobel-x edge response on the input 7×7 microscopy matrix
          let sobelSum = 0
          for (let wr = 0; wr < 3; wr++) {
            for (let wc = 0; wc < 3; wc++) {
              const px = pixelMeta[(r + wr) * PIXEL_GRID + (c + wc)]
              sobelSum += KERNEL_WEIGHTS[wr * 3 + wc] * px.intensity
            }
          }
          const diagEdge = Math.cos(2 * theta + 0.55) * 0.25
          preAct = Math.max(-0.75, Math.min(1.0, sobelSum * 0.72 + diagEdge + noise * 0.28 + 0.08))
        } else if (k === 1) {
          // L1 (4×4): Membrane ring & cellular texture clusters
          const ring = Math.exp(-((radial - 1.25) * (radial - 1.25)) / (2 * 0.52 * 0.52))
          preAct = Math.max(-0.65, Math.min(1.0, ring * 1.15 - 0.42 + noise * 0.22))
        } else if (k === 2) {
          // L2 (4×4): Off-center Gaussian organelle/nucleus blobs (fed into 2×2 MaxPool)
          const b1 = Math.exp(-((r - 0.8) * (r - 0.8) + (c - 0.7) * (c - 0.7)) / 1.4)
          const b2 = Math.exp(-((r - 2.6) * (r - 2.6) + (c - 2.3) * (c - 2.3)) / 1.2)
          const b3 = 0.75 * Math.exp(-((r - 0.9) * (r - 0.9) + (c - 2.8) * (c - 2.8)) / 1.1)
          const b4 = 0.68 * Math.exp(-((r - 2.7) * (r - 2.7) + (c - 0.6) * (c - 0.6)) / 1.1)
          preAct = Math.max(-0.6, Math.min(1.0, Math.max(b1, b2, b3, b4) * 1.12 - 0.36 + noise * 0.16))
        } else {
          // L3 (3×3): 3 strong semantic motif peaks (lobed nucleus, granulation, N/C ratio)
          const isMotifPeak = (r === 0 && c === 1) || (r === 1 && c === 1) || (r === 2 && c === 0)
          preAct = isMotifPeak ? 0.72 + 0.25 * seededUnit(voxelSeedIdx * 5.3) : -0.45 + noise * 0.35
        }

        const act = Math.max(0, preAct)
        const scanOrder = k === 0 ? SCAN_ORDER_GRID[r * 5 + c] : r * layer.grid + c
        voxelMeta.push({
          layerIndex: k,
          r,
          c,
          y,
          z,
          radial,
          voxYZ: layer.voxYZ,
          plateHalfX: layer.sx * 0.5,
          preAct,
          act,
          scanOrder,
          quadrant: k === 2 ? (r < 2 ? 0 : 2) + (c < 2 ? 0 : 1) : -1,
          isPoolMax: false,
        })
        voxelSeedIdx++
      }
    }
  }
  const VOXEL_COUNT = voxelMeta.length // 66

  // Identify exact 2×2 MaxPool winner inside each of the 4 quadrants of Layer 2
  const poolWinnerVoxelIdx = new Int32Array(4)
  for (let q = 0; q < 4; q++) {
    let bestIdx = -1
    let bestAct = -1
    for (let i = 0; i < VOXEL_COUNT; i++) {
      const v = voxelMeta[i]
      if (v.layerIndex === 2 && v.quadrant === q && v.act > bestAct) {
        bestAct = v.act
        bestIdx = i
      }
    }
    poolWinnerVoxelIdx[q] = bestIdx
    if (bestIdx >= 0) voxelMeta[bestIdx].isPoolMax = true
  }

  const voxelGeo = new THREE.BoxGeometry(1, 1, 1)
  const voxelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.28 : 0.46,
    metalness: palInit.isDark ? 0.24 : 0.08,
  })
  const voxelMesh = new THREE.InstancedMesh(voxelGeo, voxelMat, VOXEL_COUNT)
  voxelMesh.userData.moduleId = 'feature-map-pyramid'
  voxelMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod3.add(voxelMesh)
  root.add(mod3)

  // ---------------------------------------------------------------------------
  // MOD-04: Pooling & Flatten Funnel (4 DC: 2 primary DualShell + 2 glass DualShell)
  // ---------------------------------------------------------------------------
  const mod4 = new THREE.Group()
  mod4.userData.moduleId = 'pooling-flatten-funnel'
  mod4.userData.homePos = new THREE.Vector3(1.52, 0, 0)
  mod4.userData.explodeOffset = new THREE.Vector3(0.48, -0.1, -0.14)
  mod4.userData.accent = 'blue'
  mod4.userData.bottomOffset = 0.62
  mod4.position.copy(mod4.userData.homePos)

  const mod4Parts = [
    // Front 2D pooling frame at x = -0.28 (0.10 × 1.16 × 1.16, rim 0.10)
    makeBox(0.1, 0.1, 1.16, -0.28, 0.53, 0),
    makeBox(0.1, 0.1, 1.16, -0.28, -0.53, 0),
    makeBox(0.1, 0.96, 0.1, -0.28, 0, 0.53),
    makeBox(0.1, 0.96, 0.1, -0.28, 0, -0.53),
    // Internal 2×2 cross-divider
    makeBox(0.05, 0.036, 0.96, -0.28, 0, 0),
    makeBox(0.05, 0.96, 0.036, -0.28, 0, 0),
    // Rear 1D flattened dense slot frame at x = +0.28 (0.12 × 1.10 × 0.40, rim 0.09)
    makeBox(0.12, 0.09, 0.4, 0.28, 0.505, 0),
    makeBox(0.12, 0.09, 0.4, 0.28, -0.505, 0),
    makeBox(0.12, 0.92, 0.09, 0.28, 0, 0.155),
    makeBox(0.12, 0.92, 0.09, 0.28, 0, -0.155),
  ]

  // 4 tapered compression bridge struts connecting front z=±0.50 to rear z=±0.16 at y=±0.51
  const strutAngle = Math.atan2(0.34, 0.56)
  const strutSigns = [-1, 1]
  for (let iy = 0; iy < 2; iy++) {
    const sy = strutSigns[iy]
    for (let iz = 0; iz < 2; iz++) {
      const sz = strutSigns[iz]
      const strut = new THREE.BoxGeometry(0.62, 0.06, 0.06)
      strut.rotateY(sz * strutAngle)
      strut.translate(0, sy * 0.51, sz * 0.33)
      mod4Parts.push(strut)
    }
  }

  const mod4HousingGeo = mergeParts(mod4Parts)
  const mod4Housing = createDualShell(mod4HousingGeo, {
    theme,
    variant: 'primary',
    edgeThreshold: 15,
    moduleId: 'pooling-flatten-funnel',
  })
  mod4.add(mod4Housing)

  // Optical MaxPool separator glass plate at (-0.08, 0, 0)
  const mod4GlassGeo = makeBox(0.038, 0.92, 0.92, -0.08, 0, 0)
  const mod4Glass = createDualShell(mod4GlassGeo, {
    theme,
    variant: 'glass',
    edgeThreshold: 15,
    moduleId: 'pooling-flatten-funnel',
  })
  mod4.add(mod4Glass)
  root.add(mod4)

  // ---------------------------------------------------------------------------
  // MOD-05: Softmax Classification Head + Minimalist Vertical Roulette (4 DC)
  // (2 primary DualShell + 1 Softmax InstancedMesh + 1 Frameless Floating Roulette Plane)
  // ---------------------------------------------------------------------------
  const mod5 = new THREE.Group()
  mod5.userData.moduleId = 'softmax-classification-head'
  mod5.userData.homePos = new THREE.Vector3(2.58, 0, 0)
  mod5.userData.explodeOffset = new THREE.Vector3(0.82, 0.12, 0)
  mod5.userData.accent = 'emerald'
  mod5.userData.bottomOffset = 0.68
  mod5.position.copy(mod5.userData.homePos)

  const finYs = [-0.55, -0.33, -0.11, 0.11, 0.33, 0.55]
  const mod5Parts = [makeBox(0.42, 1.36, 0.82, -0.08, 0, 0)]
  for (let f = 0; f < finYs.length; f++) {
    mod5Parts.push(makeBox(0.08, 0.022, 0.58, 0.16, finYs[f], 0))
  }
  const mod5ChassisGeo = mergeParts(mod5Parts)
  const mod5Chassis = createDualShell(mod5ChassisGeo, {
    theme,
    variant: 'primary',
    edgeThreshold: 15,
    moduleId: 'softmax-classification-head',
  })
  mod5.add(mod5Chassis)

  // 5 Softmax Probability Bars + 1 Crown Σ=1.0 Verification Reference Strip (count = 6)
  const softmaxGeo = new THREE.BoxGeometry(1, 1, 1)
  const softmaxMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.28 : 0.46,
    metalness: palInit.isDark ? 0.24 : 0.08,
  })
  const softmaxBars = new THREE.InstancedMesh(softmaxGeo, softmaxMat, 6)
  softmaxBars.userData.moduleId = 'softmax-classification-head'
  softmaxBars.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod5.add(softmaxBars)

  // Sleek frameless floating vertical roulette classifier list (1 DC, zero screen box/border)
  const rouletteTexHandle = createRouletteTexture(THREE, theme)
  const rouletteGeo = new THREE.PlaneGeometry(1.48, 1.56)
  const rouletteMat = new THREE.MeshBasicMaterial({
    map: rouletteTexHandle.texture,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const rouletteMesh = new THREE.Mesh(rouletteGeo, rouletteMat)
  rouletteMesh.position.set(1.36, 0.02, 0.08)
  rouletteMesh.rotation.y = 0.12
  rouletteMesh.renderOrder = 2
  rouletteMesh.userData.moduleId = 'softmax-classification-head'
  mod5.add(rouletteMesh)
  root.add(mod5)

  const modules = [mod1, mod2, mod3, mod4, mod5]

  // ---------------------------------------------------------------------------
  // Optical Bench Rail (2 DC), CAD Registration Ticks + Centerline (1 DC), Explode Guides (1 DC)
  // ---------------------------------------------------------------------------
  const benchGeo = new THREE.BoxGeometry(7.2, 0.08, 0.42)
  const benchRail = createDualShell(benchGeo, { theme, variant: 'muted' })
  benchRail.position.set(0.15, -1.14, 0)
  root.add(benchRail)

  // 5 modules × 2 segments (drop + Z-tie) + 1 centerline segment = 11 segments (22 vertices)
  const tickPositions = new Float32Array((modules.length * 2 + 1) * 6)
  const tickGeo = new THREE.BufferGeometry()
  tickGeo.setAttribute('position', new THREE.BufferAttribute(tickPositions, 3))
  const tickMat = new THREE.LineDashedMaterial({
    color: palInit.guide,
    dashSize: 0.07,
    gapSize: 0.055,
    transparent: true,
    opacity: 0.42,
  })
  const tickLines = new THREE.LineSegments(tickGeo, tickMat)
  root.add(tickLines)

  const explodeGuides = createRegistrationGuides(modules, theme)
  root.add(explodeGuides.lines)

  // ---------------------------------------------------------------------------
  // Dynamic Conduits + Receptive-Field Frustum + MaxPool 2×2 Boxes + Dense Web (1 DC, vertexColors)
  // ---------------------------------------------------------------------------
  const laneControlPts = LANES.map(() => [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ])
  const laneCurves = laneControlPts.map(
    (pts) => new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.25),
  )

  const conduitSegCount =
    LANES.length * SAMPLES_PER_LANE +
    PATCH_FRAME_SEGMENTS +
    FRUSTUM_RAY_COUNT +
    POOL_BOX_SEGMENTS +
    POOL_RAY_SEGMENTS +
    FUNNEL_RAY_SEGMENTS +
    DENSE_SEGMENTS
  const conduitPositions = new Float32Array(conduitSegCount * 6)
  const conduitColors = new Float32Array(conduitSegCount * 6)
  const conduitGeo = new THREE.BufferGeometry()
  conduitGeo.setAttribute('position', new THREE.BufferAttribute(conduitPositions, 3))
  conduitGeo.setAttribute('color', new THREE.BufferAttribute(conduitColors, 3))
  const conduitMat = new THREE.LineBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: palInit.isDark ? 0.66 : 0.72,
  })
  const conduitLines = new THREE.LineSegments(conduitGeo, conduitMat)
  root.add(conduitLines)

  // Precomputed fixed Dense weight magnitudes (8 latent nodes × 5 classes)
  const denseWeightMag = new Float32Array(DENSE_SEGMENTS)
  for (let n = 0; n < LATENT_NODE_COUNT; n++) {
    for (let c = 0; c < SOFTMAX_Y.length; c++) {
      const idx = n * SOFTMAX_Y.length + c
      const baseW = seededUnit(idx * 9.37 + 2.1)
      denseWeightMag[idx] = c === SOFTMAX_WINNER_IDX ? 0.58 + baseW * 0.42 : 0.16 + baseW * 0.48
    }
  }

  // Precomputed latent vector node base strengths (8 nodes representing 512-d GAP vector)
  const latentStrength = new Float32Array(LATENT_NODE_COUNT)
  for (let n = 0; n < LATENT_NODE_COUNT; n++) {
    latentStrength[n] = 0.28 + 0.72 * seededUnit(n * 11.7 + 4.3)
  }

  // Precomputed 16 traveling Dense signal bursts (8 winning-class + 8 strongest runner-up paths)
  const denseBurstMeta = []
  for (let n = 0; n < LATENT_NODE_COUNT; n++) {
    const wWin = denseWeightMag[n * SOFTMAX_Y.length + SOFTMAX_WINNER_IDX]
    denseBurstMeta.push({
      n,
      c: SOFTMAX_WINNER_IDX,
      weight: wWin,
      delay: (n % 4) * 0.085 + (n >= 4 ? 0.04 : 0),
      isWin: true,
    })
  }
  const nonWinClasses = [0, 1, 3, 4]
  for (let n = 0; n < LATENT_NODE_COUNT; n++) {
    let bestC = nonWinClasses[0]
    let bestW = -1
    for (let k = 0; k < nonWinClasses.length; k++) {
      const candC = nonWinClasses[k]
      const candW = denseWeightMag[n * SOFTMAX_Y.length + candC]
      if (candW > bestW) {
        bestW = candW
        bestC = candC
      }
    }
    denseBurstMeta.push({
      n,
      c: bestC,
      weight: bestW,
      delay: 0.06 + (n % 4) * 0.095,
      isWin: false,
    })
  }

  // ---------------------------------------------------------------------------
  // Unified Flow Packets (70) + Latent Nodes (8) + Causal Signal Pulses (28) = 106 (1 DC)
  // ---------------------------------------------------------------------------
  const packetGeo = new THREE.BoxGeometry(1, 1, 1)
  const packetMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.28 : 0.46,
    metalness: palInit.isDark ? 0.24 : 0.08,
  })
  const packetMesh = new THREE.InstancedMesh(packetGeo, packetMat, TOTAL_PACKET_INSTANCES)
  packetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  root.add(packetMesh)

  const packetMeta = []
  for (let l = 0; l < LANES.length; l++) {
    for (let p = 0; p < PACKETS_PER_LANE; p++) {
      const idx = l * PACKETS_PER_LANE + p
      const s1 = seededUnit(idx * 3.71 + 1.3)
      const s2 = seededUnit(idx * 6.17 + 4.9)
      packetMeta.push({
        laneIndex: l,
        phase: (p / PACKETS_PER_LANE + l * 0.047 + s1 * 0.018) % 1,
        speedMul: 0.95 + s2 * 0.1,
        strength: LANES[l].strength,
      })
    }
  }

  // ---------------------------------------------------------------------------
  // Pre-allocated Scratch Objects & Theme-Cached Colors (ZERO per-frame allocs)
  // ---------------------------------------------------------------------------
  const _dummy = new THREE.Object3D()
  const _tmpPos = new THREE.Vector3()
  const _tmpNext = new THREE.Vector3()
  const _tmpTan = new THREE.Vector3()
  const _tmpQuat = new THREE.Quaternion()
  const _xAxis = new THREE.Vector3(1, 0, 0)
  const _tmpColor = new THREE.Color()
  const _tmpColor2 = new THREE.Color()

  const colBase = new THREE.Color()
  const colDim = new THREE.Color()
  const colNeutral = new THREE.Color()
  const colConduit = new THREE.Color()
  const colBlue = new THREE.Color()
  const colBlueBright = new THREE.Color()
  const colAmber = new THREE.Color()
  const colAmberBright = new THREE.Color()
  const colEmerald = new THREE.Color()
  const colEmeraldBright = new THREE.Color()
  const colNeg = new THREE.Color()

  const _layerX = new Float32Array(CONV_LAYERS.length)
  const _latentCharge = new Float32Array(LATENT_NODE_COUNT)
  const _pulseMap = {
    'input-microscopy-matrix': 0,
    'conv-sliding-kernel': 0,
    'feature-map-pyramid': 0,
    'pooling-flatten-funnel': 0,
    'softmax-classification-head': 0,
  }
  const _highlightOpts = {
    explode: 0,
    activeModuleId: null,
    theme,
    pulseMap: _pulseMap,
  }

  let prevExplode = -1
  let cachedEdgeOpacity = palInit.edgeOpacity
  let currentTheme = theme

  const syncPaletteColors = (t) => {
    const pal = getPalette(t)
    cachedEdgeOpacity = pal.edgeOpacity
    colBase.setHex(pal.isDark ? 0x34343c : 0xd8d8de)
    colDim.setHex(pal.isDark ? 0x25252b : 0xe4e4e8)
    colNeg.setHex(pal.isDark ? 0xf43f5e : 0xe11d48)
    colNeutral.setHex(pal.neutralPacket)
    colConduit.setHex(pal.conduit)
    colBlue.setHex(pal.isDark ? 0x38bdf8 : 0x1d4ed8)
    colBlueBright.setHex(pal.isDark ? 0x7dd3fc : 0x2563eb)
    colAmber.setHex(pal.isDark ? 0xfbbf24 : 0xd97706)
    colAmberBright.setHex(pal.isDark ? 0xfde68a : 0xf59e0b)
    colEmerald.setHex(pal.isDark ? 0x34d399 : 0x059669)
    colEmeraldBright.setHex(pal.isDark ? 0x6ee7b7 : 0x10b981)

    const instRough = pal.isDark ? 0.28 : 0.46
    const instMetal = pal.isDark ? 0.24 : 0.08
    kernelTileMat.roughness = instRough
    kernelTileMat.metalness = instMetal
    voxelMat.roughness = instRough
    voxelMat.metalness = instMetal
    softmaxMat.roughness = instRough
    softmaxMat.metalness = instMetal
    packetMat.roughness = instRough
    packetMat.metalness = instMetal

    kernelFrameMat.color.copy(colAmber)
    kernelFrameMat.emissive.copy(colAmber)
    kernelFrameMat.emissiveIntensity = pal.isDark ? 0.48 : 0.22

    conduitMat.opacity = pal.isDark ? 0.78 : 0.8
    tickMat.color.setHex(pal.guide)
  }
  syncPaletteColors(theme)

  const updatePlateGeometry = (explode) => {
    for (let k = 0; k < CONV_LAYERS.length; k++) {
      const layer = CONV_LAYERS[k]
      const lx = layer.baseX + (k - 1.5) * 0.24 * explode
      _layerX[k] = lx

      // Primary Conv2D plate
      _dummy.position.set(lx, 0, 0)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(layer.sx, layer.sy, layer.sz)
      _dummy.updateMatrix()
      plateMesh.setMatrixAt(k, _dummy.matrix)

      // Offset back sub-plate showing multi-channel depth stack (indices 4..7)
      _dummy.position.set(lx - layer.sx * 0.72, 0.032, -0.032)
      _dummy.scale.set(layer.sx * 0.46, layer.sy * 0.96, layer.sz * 0.96)
      _dummy.updateMatrix()
      plateMesh.setMatrixAt(CONV_LAYERS.length + k, _dummy.matrix)
    }
    plateMesh.instanceMatrix.needsUpdate = true

    if (Math.abs(explode - prevExplode) > 1e-5) {
      prevExplode = explode
      const posAttr = plateEdgeGeo.attributes.position
      const arr = posAttr.array
      const stride = basePlateEdgeArr.length

      for (let k = 0; k < CONV_LAYERS.length; k++) {
        const layer = CONV_LAYERS[k]
        const lx = _layerX[k]
        const offset = k * stride
        for (let i = 0; i < stride; i += 3) {
          arr[offset + i] = lx + basePlateEdgeArr[i] * layer.sx
          arr[offset + i + 1] = basePlateEdgeArr[i + 1] * layer.sy
          arr[offset + i + 2] = basePlateEdgeArr[i + 2] * layer.sz
        }
      }
      posAttr.needsUpdate = true
    }
  }

  const updateBenchAndTicks = (explode) => {
    const scaleX = 1 + explode * 0.26
    benchRail.scale.x = scaleX

    const tickAttr = tickGeo.attributes.position
    const railTopY = -1.1
    for (let i = 0; i < modules.length; i++) {
      const m = modules[i]
      const bottomY = m.position.y - m.userData.bottomOffset
      const base = i * 4
      tickAttr.setXYZ(base, m.position.x, bottomY, m.position.z)
      tickAttr.setXYZ(base + 1, m.position.x, railTopY, m.position.z)
      tickAttr.setXYZ(base + 2, m.position.x, railTopY, m.position.z)
      tickAttr.setXYZ(base + 3, m.position.x, railTopY, 0)
    }

    const halfTrack = 3.6 * scaleX
    const centerBase = modules.length * 4
    tickAttr.setXYZ(centerBase, 0.15 - halfTrack, -1.098, 0)
    tickAttr.setXYZ(centerBase + 1, 0.15 + halfTrack, -1.098, 0)

    tickAttr.needsUpdate = true
    tickLines.computeLineDistances()
    tickMat.opacity = 0.36 + explode * 0.24
  }

  const writeSeg = (posAttr, colAttr, vIdx, x0, y0, z0, x1, y1, z1, c0, c1) => {
    posAttr.setXYZ(vIdx, x0, y0, z0)
    posAttr.setXYZ(vIdx + 1, x1, y1, z1)
    colAttr.setXYZ(vIdx, c0.r, c0.g, c0.b)
    colAttr.setXYZ(vIdx + 1, c1.r, c1.g, c1.b)
    return vIdx + 2
  }

  const setOrientedPulse = (idx, x0, y0, z0, x1, y1, z1, u, sx, sy, sz, color) => {
    if (sx <= 1e-4 || sy <= 1e-4 || sz <= 1e-4) {
      _dummy.position.set(0, -100, 0)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(0, 0, 0)
      _dummy.updateMatrix()
      packetMesh.setMatrixAt(idx, _dummy.matrix)
      packetMesh.setColorAt(idx, color)
      return
    }
    _tmpPos.set(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z0 + (z1 - z0) * u)
    _tmpTan.set(x1 - x0, y1 - y0, z1 - z0)
    if (_tmpTan.lengthSq() > 1e-8) {
      _tmpTan.normalize()
    } else {
      _tmpTan.set(1, 0, 0)
    }
    if (_tmpTan.x < -0.999) {
      _tmpQuat.set(0, 1, 0, 0)
    } else {
      _tmpQuat.setFromUnitVectors(_xAxis, _tmpTan)
    }
    _dummy.position.copy(_tmpPos)
    _dummy.quaternion.copy(_tmpQuat)
    _dummy.scale.set(sx, sy, sz)
    _dummy.updateMatrix()
    packetMesh.setMatrixAt(idx, _dummy.matrix)
    packetMesh.setColorAt(idx, color)
  }

  const stageFocusGain = (u, focusIdx) => {
    if (focusIdx < 0) return 1.0
    if (focusIdx === 0) return 0.48 + 0.68 * (1 - smoothstep(0.18, 0.34, u))
    if (focusIdx === 1) return 0.48 + 0.68 * smoothstep(0.02, 0.12, u) * (1 - smoothstep(0.32, 0.48, u))
    if (focusIdx === 2) return 0.48 + 0.68 * smoothstep(0.18, 0.3, u) * (1 - smoothstep(0.62, 0.76, u))
    if (focusIdx === 3) return 0.48 + 0.68 * smoothstep(0.42, 0.56, u) * (1 - smoothstep(0.84, 0.94, u))
    return 0.48 + 0.68 * smoothstep(0.64, 0.78, u)
  }

  const updateConduitsAndWebs = (
    kernelY,
    kernelZ,
    kfRow,
    kfCol,
    targetIsPos,
    backFlash,
    fwdFlash,
    activePoolQ,
    poolActive,
    poolEmphasis,
    densePulse,
    softmaxLock,
    focusIdx,
  ) => {
    const posAttr = conduitGeo.attributes.position
    const colAttr = conduitGeo.attributes.color
    let vIdx = 0

    const frustumBackFocus =
      focusIdx < 0 ? 1.0 : focusIdx === 0 || focusIdx === 1 ? 1.25 : 0.42
    const frustumFwdFocus =
      focusIdx < 0 ? 1.0 : focusIdx === 1 || focusIdx === 2 ? 1.25 : focusIdx === 0 ? 0.65 : 0.42
    const poolFocus =
      focusIdx < 0 ? 1.0 : focusIdx === 2 || focusIdx === 3 ? 1.25 : 0.45
    const denseFocus =
      focusIdx < 0 ? 1.0 : focusIdx === 3 || focusIdx === 4 ? 1.25 : 0.42

    // 1) 5 dynamic CatmullRomCurve3 channel flow rails (160 segments)
    for (let l = 0; l < LANES.length; l++) {
      const lane = LANES[l]
      const pts = laneControlPts[l]
      pts[0].set(mod1.position.x + 0.08, mod1.position.y + lane.y, mod1.position.z + lane.z)
      pts[1].set(mod2.position.x, mod2.position.y + lane.y, mod2.position.z + lane.z)
      pts[2].set(
        mod3.position.x + _layerX[0],
        mod3.position.y + lane.y * 0.92,
        mod3.position.z + lane.z * 0.92,
      )
      pts[3].set(
        mod3.position.x + _layerX[3],
        mod3.position.y + lane.y * 0.58,
        mod3.position.z + lane.z * 0.58,
      )
      pts[4].set(mod4.position.x + 0.28, mod4.position.y + lane.yOut, mod4.position.z)
      pts[5].set(mod5.position.x - 0.25, mod5.position.y + lane.yOut, mod5.position.z)
      pts[6].set(mod5.position.x + 0.3, mod5.position.y + lane.yOut, mod5.position.z)

      const curve = laneCurves[l]
      for (let s = 0; s < SAMPLES_PER_LANE; s++) {
        const u0 = s / SAMPLES_PER_LANE
        const u1 = (s + 1) / SAMPLES_PER_LANE
        const gain = stageFocusGain((u0 + u1) * 0.5, focusIdx)
        _tmpColor.copy(colConduit).lerp(colBlue, Math.min(1, lane.strength * 0.18 * gain))
        if (focusIdx >= 0 && gain < 0.7) {
          _tmpColor.lerp(colDim, 0.38)
        }
        curve.getPoint(u0, _tmpPos)
        curve.getPoint(u1, _tmpNext)
        vIdx = writeSeg(
          posAttr,
          colAttr,
          vIdx,
          _tmpPos.x,
          _tmpPos.y,
          _tmpPos.z,
          _tmpNext.x,
          _tmpNext.y,
          _tmpNext.z,
          _tmpColor,
          _tmpColor,
        )
      }
    }

    // 2) Active 3×3 pixel patch reticle on MOD-01 (4 segments, vivid amber) + 8 live receptive-field pyramid rays
    const patchX = mod1.position.x + 0.068
    const kernelBackX = mod2.position.x - 0.075
    const kernelFrontX = mod2.position.x + 0.075
    const targetX = mod3.position.x + _layerX[0] + CONV_LAYERS[0].sx * 0.5 + 0.018
    const targetY = mod3.position.y + (2 - kfRow) * CONV_LAYERS[0].pitch
    const targetZ = mod3.position.z + (kfCol - 2) * CONV_LAYERS[0].pitch
    const halfAperture = 0.305

    const patchMix = Math.min(1, (0.65 + 0.35 * backFlash) * frustumBackFocus)
    _tmpColor.copy(colConduit).lerp(colAmber, patchMix)
    if (backFlash > 0.3 && frustumBackFocus >= 1) {
      _tmpColor.lerp(colAmberBright, (backFlash - 0.3) * 0.55)
    }
    const py0 = mod1.position.y + kernelY - halfAperture
    const py1 = mod1.position.y + kernelY + halfAperture
    const pz0 = mod1.position.z + kernelZ - halfAperture
    const pz1 = mod1.position.z + kernelZ + halfAperture
    vIdx = writeSeg(posAttr, colAttr, vIdx, patchX, py0, pz0, patchX, py0, pz1, _tmpColor, _tmpColor)
    vIdx = writeSeg(posAttr, colAttr, vIdx, patchX, py0, pz1, patchX, py1, pz1, _tmpColor, _tmpColor)
    vIdx = writeSeg(posAttr, colAttr, vIdx, patchX, py1, pz1, patchX, py1, pz0, _tmpColor, _tmpColor)
    vIdx = writeSeg(posAttr, colAttr, vIdx, patchX, py1, pz0, patchX, py0, pz0, _tmpColor, _tmpColor)

    // Back rays: amber reticle -> bright cyan-blue kernel intake
    const backStartMix = Math.min(1, (0.45 + 0.55 * backFlash) * frustumBackFocus)
    const backEndMix = Math.min(1, (0.5 + 0.5 * backFlash) * frustumBackFocus)
    _tmpColor.copy(colConduit).lerp(colAmber, backStartMix)
    _tmpColor2.copy(colConduit).lerp(colBlueBright, backEndMix)

    for (let c = 0; c < 4; c++) {
      const sy = KERNEL_CORNER_SIGNS[c][0]
      const sz = KERNEL_CORNER_SIGNS[c][1]
      const pY = mod1.position.y + kernelY + sy * halfAperture
      const pZ = mod1.position.z + kernelZ + sz * halfAperture
      const kY = mod2.position.y + kernelY + sy * halfAperture
      const kZ = mod2.position.z + kernelZ + sz * halfAperture

      vIdx = writeSeg(posAttr, colAttr, vIdx, patchX, pY, pZ, kernelBackX, kY, kZ, _tmpColor, _tmpColor2)
    }

    // Forward rays: gradient from kernel output -> exact target voxel in MOD-03 L0
    const fwdStartMix = Math.min(1, (0.24 + 0.66 * fwdFlash) * frustumFwdFocus)
    const fwdEndMix = Math.min(1, (0.36 + 0.64 * fwdFlash) * frustumFwdFocus)
    if (targetIsPos) {
      _tmpColor.copy(colConduit).lerp(colBlue, fwdStartMix)
      _tmpColor2.copy(colConduit).lerp(colBlueBright, fwdEndMix)
    } else {
      _tmpColor.copy(colConduit).lerp(colNeg, fwdStartMix * 0.9)
      _tmpColor2.copy(colConduit).lerp(colNeg, fwdEndMix)
    }

    for (let c = 0; c < 4; c++) {
      const sy = KERNEL_CORNER_SIGNS[c][0]
      const sz = KERNEL_CORNER_SIGNS[c][1]
      const kY = mod2.position.y + kernelY + sy * halfAperture
      const kZ = mod2.position.z + kernelZ + sz * halfAperture

      vIdx = writeSeg(
        posAttr,
        colAttr,
        vIdx,
        kernelFrontX,
        kY,
        kZ,
        targetX,
        targetY,
        targetZ,
        _tmpColor,
        _tmpColor2,
      )
    }

    // 3) 4 MaxPool 2×2 window boxes on MOD-03 Layer 2 (16 seg) + 4 winner rays (4 seg) + 8 internal funnel rays (8 seg)
    const l2 = CONV_LAYERS[2]
    const l2X = mod3.position.x + _layerX[2] + l2.sx * 0.5 + 0.032
    const boxHalf = l2.pitch * 0.94
    const mod4FrontX = mod4.position.x - 0.08
    const mod4RearX = mod4.position.x + 0.28

    for (let q = 0; q < 4; q++) {
      const pq = POOL_QUADRANTS[q]
      const cy = mod3.position.y + (1.5 - (pq.r0 + 0.5)) * l2.pitch
      const cz = mod3.position.z + (pq.c0 + 0.5 - 1.5) * l2.pitch
      const isCurQ = poolActive && activePoolQ === q
      const isDoneQ = poolActive && q < activePoolQ
      const boxMix = Math.min(1, (isCurQ ? 1.0 : isDoneQ ? 0.52 : 0.16) * poolEmphasis * poolFocus)
      _tmpColor.copy(colConduit).lerp(isCurQ ? colBlueBright : colBlue, boxMix)

      const y0 = cy - boxHalf
      const y1 = cy + boxHalf
      const z0 = cz - boxHalf
      const z1 = cz + boxHalf
      vIdx = writeSeg(posAttr, colAttr, vIdx, l2X, y0, z0, l2X, y0, z1, _tmpColor, _tmpColor)
      vIdx = writeSeg(posAttr, colAttr, vIdx, l2X, y0, z1, l2X, y1, z1, _tmpColor, _tmpColor)
      vIdx = writeSeg(posAttr, colAttr, vIdx, l2X, y1, z1, l2X, y1, z0, _tmpColor, _tmpColor)
      vIdx = writeSeg(posAttr, colAttr, vIdx, l2X, y1, z0, l2X, y0, z0, _tmpColor, _tmpColor)

      // Projection ray from winning max voxel in quadrant q to MOD-04 quadrant
      const winVox = voxelMeta[poolWinnerVoxelIdx[q]]
      const wx = mod3.position.x + _layerX[2] + l2.sx * 0.5 + 0.06
      const wy = mod3.position.y + winVox.y
      const wz = mod3.position.z + winVox.z
      const qx = mod4FrontX
      const qy = mod4.position.y + pq.qy
      const qz = mod4.position.z + pq.qz

      const rayMix = Math.min(1, (isCurQ ? 1.0 : isDoneQ ? 0.62 : 0.14) * poolEmphasis * poolFocus)
      _tmpColor.copy(colConduit).lerp(colBlue, rayMix)
      _tmpColor2.copy(colConduit).lerp(colBlueBright, isCurQ ? rayMix : rayMix * 0.7)
      vIdx = writeSeg(posAttr, colAttr, vIdx, wx, wy, wz, qx, qy, qz, _tmpColor, _tmpColor2)

      // 2 internal funnel rays connecting quadrant q to its pair of GAP 512-d latent nodes (2*q, 2*q+1)
      for (let sub = 0; sub < 2; sub++) {
        const nodeIdx = q * 2 + sub
        const charge = _latentCharge[nodeIdx]
        const fMix = Math.min(1, (0.14 + 0.86 * charge) * poolFocus)
        _tmpColor.copy(colConduit).lerp(colBlue, fMix)
        _tmpColor2.copy(colConduit).lerp(colBlueBright, fMix * (0.45 + 0.55 * charge))
        vIdx = writeSeg(
          posAttr,
          colAttr,
          vIdx,
          qx,
          qy,
          qz,
          mod4RearX,
          mod4.position.y + LATENT_Y[nodeIdx],
          mod4.position.z,
          _tmpColor,
          _tmpColor2,
        )
      }
    }

    // 4) 40 Dense fully-connected weight lines (8 latent nodes in MOD-04 -> 5 class inputs in MOD-05)
    const denseStartX = mod4.position.x + 0.34
    const denseEndX = mod5.position.x - 0.29
    for (let n = 0; n < LATENT_NODE_COUNT; n++) {
      const ny = mod4.position.y + LATENT_Y[n]
      const nz = mod4.position.z
      const nodeBoost = 0.5 + 0.5 * _latentCharge[n]
      for (let c = 0; c < SOFTMAX_Y.length; c++) {
        const w = denseWeightMag[n * SOFTMAX_Y.length + c]
        const cy = mod5.position.y + SOFTMAX_Y[c]
        const cz = mod5.position.z
        const isWinClass = c === SOFTMAX_WINNER_IDX
        if (isWinClass) {
          const lineMix = Math.min(1, (0.34 + 0.66 * densePulse * w * nodeBoost) * denseFocus)
          _tmpColor.copy(colConduit).lerp(colAmber, lineMix)
          _tmpColor2
            .copy(_tmpColor)
            .lerp(colEmerald, Math.min(1, (0.42 + softmaxLock * 0.58 + densePulse * 0.3) * denseFocus))
        } else {
          const lineMix = Math.min(1, (0.12 + 0.42 * densePulse * w * nodeBoost) * denseFocus)
          _tmpColor.copy(colConduit).lerp(colBlue, lineMix)
          _tmpColor2.copy(_tmpColor)
        }
        vIdx = writeSeg(
          posAttr,
          colAttr,
          vIdx,
          denseStartX,
          ny,
          nz,
          denseEndX,
          cy,
          cz,
          _tmpColor,
          _tmpColor2,
        )
      }
    }

    posAttr.needsUpdate = true
    colAttr.needsUpdate = true
  }

  const setTheme = (nextTheme) => {
    currentTheme = nextTheme
    applyThemeToHierarchy(root, nextTheme)
    datum.setTheme(nextTheme)
    explodeGuides.setTheme(nextTheme)
    microscopyTexHandle.updateTheme(nextTheme)
    rouletteTexHandle.updateTheme(nextTheme)
    syncPaletteColors(nextTheme)
  }

  const update = ({ elapsed, explode, activeModuleId, theme: frameTheme }) => {
    const t = Number.isFinite(elapsed) ? elapsed : 0
    const ex = Number.isFinite(explode) ? Math.max(0, Math.min(1, explode)) : 0

    // Determine focus index (-1 = full synchronized overview, 0..4 = MOD-01..MOD-05)
    let focusIdx = -1
    if (activeModuleId === 'input-microscopy-matrix') focusIdx = 0
    else if (activeModuleId === 'conv-sliding-kernel') focusIdx = 1
    else if (activeModuleId === 'feature-map-pyramid') focusIdx = 2
    else if (activeModuleId === 'pooling-flatten-funnel') focusIdx = 3
    else if (activeModuleId === 'softmax-classification-head') focusIdx = 4

    // Unified cause->effect cycle (offset +18 steps so frame 0 is mid-scan and rich)
    const scanClock = t * SCAN_RATE + 18.0
    const cycleStep = positiveMod(scanClock, SCAN_CYCLE_LEN)
    const stepFloor = Math.floor(scanClock)
    const stepFrac = scanClock - stepFloor
    const stepEase = smoothstep(0.18, 0.82, stepFrac)

    const isForwardScan = cycleStep < 25
    const poolWindowActive = cycleStep >= 25 && cycleStep < 34
    const poolFocusPreview = !poolWindowActive && (focusIdx === 2 || focusIdx === 3)
    const poolActive = poolWindowActive || poolFocusPreview
    const poolEmphasis = poolWindowActive ? 1.0 : poolFocusPreview ? 0.72 : 1.0
    const activePoolQ = poolWindowActive
      ? Math.min(3, Math.floor((cycleStep - 25) / 2.25))
      : poolFocusPreview
        ? Math.floor(positiveMod(t * 1.15, 4))
        : -1
    const activePoolLocal = poolWindowActive
      ? positiveMod(cycleStep - 25, 2.25) / 2.25
      : poolFocusPreview
        ? positiveMod(t * 1.15, 1)
        : 0

    const rawDensePulse = pulseWindow(cycleStep, 32.5, 42.5)
    const denseFocusPreview = rawDensePulse < 0.05 && (focusIdx === 3 || focusIdx === 4)
    const densePulse = denseFocusPreview
      ? 0.45 + 0.3 * Math.sin(t * 3.2) * 0.5 + 0.15
      : rawDensePulse

    const logitPhase = smoothstep(38.5, 40.0, cycleStep) * (1 - smoothstep(41.8, 43.2, cycleStep))
    const rawSoftmaxLock =
      smoothstep(42.2, 43.8, cycleStep) * (1 - smoothstep(47.2, 48.0, cycleStep))
    const softmaxLock = focusIdx === 4 ? Math.max(rawSoftmaxLock, 0.55) : rawSoftmaxLock
    const resetFade = 1 - smoothstep(44.5, 47.9, cycleStep)

    // Compute per-node GAP 512-d latent charge synchronized with each MaxPool 2×2 quadrant arrival
    for (let n = 0; n < LATENT_NODE_COUNT; n++) {
      const q = Math.floor(n / 2)
      const qArriveStep = 25 + q * 2.25 + 1.15
      let charge = smoothstep(qArriveStep, qArriveStep + 0.85, cycleStep) * resetFade
      if (poolFocusPreview) {
        const previewCharge = activePoolQ === q ? smoothstep(0.35, 0.8, activePoolLocal) * 0.8 : 0.25
        charge = Math.max(charge, previewCharge)
      } else if (focusIdx === 4) {
        charge = Math.max(charge, 0.45)
      }
      _latentCharge[n] = charge
    }

    // Event-driven telemetry pulses following the data wavefront MOD-01 -> MOD-05
    _pulseMap['input-microscopy-matrix'] = isForwardScan ? 0.12 + 0.08 * (1 - stepFrac) : 0.02
    _pulseMap['conv-sliding-kernel'] = isForwardScan ? 0.16 + 0.08 * Math.sin(stepFrac * Math.PI) : 0.02
    _pulseMap['feature-map-pyramid'] = 0.2 * pulseWindow(cycleStep, 2, 30)
    _pulseMap['pooling-flatten-funnel'] = 0.22 * pulseWindow(cycleStep, 24.5, 38)
    _pulseMap['softmax-classification-head'] = 0.24 * pulseWindow(cycleStep, 36, 48)

    // 1. Update module positions, hover lift, and CAD edge emphasis
    _highlightOpts.explode = ex
    _highlightOpts.activeModuleId = activeModuleId
    _highlightOpts.theme = frameTheme
    updateModulesHighlight(modules, _highlightOpts)

    // 2. Serpentine 3×3 sliding kernel scan choreography (zero teleport)
    const p0 = scanPosAt(stepFloor)
    const p1 = scanPosAt(stepFloor + 1)
    const kfRow = p0.kr + (p1.kr - p0.kr) * stepEase
    const kfCol = p0.kc + (p1.kc - p0.kc) * stepEase
    const kernelY = (2 - kfRow) * PIXEL_PITCH
    const kernelZ = (kfCol - 2) * PIXEL_PITCH
    kernelGroup.position.set(0, kernelY, kernelZ)

    const targetVox = voxelMeta[p0.kr * 5 + p0.kc]
    const targetIsPos = targetVox.preAct >= 0
    const targetEnergy = Math.min(1, Math.abs(targetVox.preAct))

    const backFlash = isForwardScan
      ? 1 - smoothstep(0.34, 0.6, stepFrac)
      : focusIdx === 0 || focusIdx === 1
        ? 0.55 * (1 - smoothstep(0.38, 0.68, stepFrac))
        : 0.14
    const fwdFlash = isForwardScan
      ? smoothstep(0.42, 0.72, stepFrac)
      : focusIdx === 1 || focusIdx === 2
        ? 0.52 * smoothstep(0.38, 0.72, stepFrac)
        : 0.12

    // 2b. Update 9 visible Sobel-x weight tiles inside the sliding kernel (MOD-02)
    const dotPulse = isForwardScan
      ? pulseWindow(stepFrac, 0.05, 0.58)
      : focusIdx === 0 || focusIdx === 1
        ? 0.55 * pulseWindow(stepFrac, 0.05, 0.58)
        : 0
    const mod2Dimmed = Boolean(activeModuleId && activeModuleId !== 'conv-sliding-kernel')
    for (let i = 0; i < KERNEL_TILE_COUNT; i++) {
      const r = Math.floor(i / 3)
      const c = i % 3
      const w = KERNEL_WEIGHTS[i]
      const absW = Math.abs(w)
      const sx = 0.022 + absW * 0.026 + (absW > 0 ? dotPulse * 0.018 : 0)
      _dummy.position.set(0, (1 - r) * PIXEL_PITCH, (c - 1) * PIXEL_PITCH)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(sx, 0.142, 0.142)
      _dummy.updateMatrix()
      kernelWeightsMesh.setMatrixAt(i, _dummy.matrix)

      if (w > 0) {
        const mix = (w === 2 ? 0.96 : 0.72) * (mod2Dimmed ? 0.55 : 1)
        _tmpColor.copy(colBase).lerp(colBlue, Math.min(1, mix + dotPulse * 0.2))
        if (dotPulse > 0.2 && !mod2Dimmed) _tmpColor.lerp(colBlueBright, dotPulse * 0.32)
      } else if (w < 0) {
        _tmpColor.copy(colBase).lerp(colNeg, (w === -2 ? 0.85 : 0.6) * (mod2Dimmed ? 0.5 : 1))
      } else {
        _tmpColor.copy(colDim)
      }
      kernelWeightsMesh.setColorAt(i, _tmpColor)
    }
    kernelWeightsMesh.instanceMatrix.needsUpdate = true
    if (kernelWeightsMesh.instanceColor) kernelWeightsMesh.instanceColor.needsUpdate = true

    // 3. Update MOD-03 fanning Conv2D plates (4 primary + 4 channel-depth sub-plates) & dynamic CAD outlines
    updatePlateGeometry(ex)

    // 4. Update bench rail, registration ticks, explode guides, conduits, frustum, MaxPool & Dense web
    updateBenchAndTicks(ex)
    explodeGuides.update(ex)
    updateConduitsAndWebs(
      kernelY,
      kernelZ,
      kfRow,
      kfCol,
      targetIsPos,
      backFlash,
      fwdFlash,
      activePoolQ,
      poolActive,
      poolEmphasis,
      densePulse,
      softmaxLock,
      focusIdx,
    )

    // 5. Ghosting for custom InstancedMeshes & textures when activeModuleId is set (opacity ~0.16)
    const ghostAlpha = 0.16
    const hasFocus = Boolean(activeModuleId)
    const mod1Ghost = hasFocus && focusIdx !== 0
    const mod2Ghost = hasFocus && focusIdx !== 1
    const mod3Ghost = hasFocus && focusIdx !== 2
    const mod5Ghost = hasFocus && focusIdx !== 4

    inputImageMat.opacity = mod1Ghost ? ghostAlpha : 1
    inputImageMat.depthWrite = !mod1Ghost

    kernelFrameMat.transparent = mod2Ghost
    kernelFrameMat.opacity = mod2Ghost ? ghostAlpha : 1
    kernelFrameMat.depthWrite = !mod2Ghost
    kernelTileMat.transparent = mod2Ghost
    kernelTileMat.opacity = mod2Ghost ? ghostAlpha : 1
    kernelTileMat.depthWrite = !mod2Ghost

    plateMat.transparent = mod3Ghost
    plateMat.opacity = mod3Ghost ? ghostAlpha : 1
    plateMat.depthWrite = !mod3Ghost
    plateEdgeMat.opacity = mod3Ghost ? ghostAlpha : focusIdx === 2 ? 0.96 : cachedEdgeOpacity
    voxelMat.transparent = mod3Ghost
    voxelMat.opacity = mod3Ghost ? ghostAlpha : 1
    voxelMat.depthWrite = !mod3Ghost

    softmaxMat.transparent = mod5Ghost
    softmaxMat.opacity = mod5Ghost ? ghostAlpha : 1
    softmaxMat.depthWrite = !mod5Ghost
    rouletteMat.opacity = mod5Ghost ? ghostAlpha : 1
    rouletteMat.depthWrite = false

    // 6. Update MOD-03 66 Progressive Feature-Map Voxels + Crisp ReLU Negative-Collapse vs Positive-Retention
    const mod3Focused = focusIdx === 2
    const mod3Dimmed = Boolean(activeModuleId && !mod3Focused && focusIdx !== 1 && focusIdx !== 3)

    for (let i = 0; i < VOXEL_COUNT; i++) {
      const v = voxelMeta[i]

      // Determine when this voxel gets written during the forward wave
      let writeStep = 0
      if (v.layerIndex === 0) {
        writeStep = v.scanOrder + 0.45
      } else if (v.layerIndex === 1) {
        writeStep = 6.0 + (v.scanOrder / 16) * 12.0
      } else if (v.layerIndex === 2) {
        writeStep = 12.0 + (v.scanOrder / 16) * 10.0
      } else {
        writeStep = 17.0 + (v.scanOrder / 9) * 7.5
      }

      const age = cycleStep - writeStep
      const isWritten = age >= 0
      const growIn = isWritten ? smoothstep(0, 0.42, age) * resetFade : 0
      const reluGate = isWritten ? smoothstep(0.68, 1.48, age) : 0

      // Active kernel write flash on L0 right as the forward frustum pulses converge
      let kernelSpike = 0
      if (v.layerIndex === 0 && (isForwardScan || focusIdx === 1 || focusIdx === 2)) {
        const dr0 = Math.abs(v.r - kfRow)
        const dc0 = Math.abs(v.c - kfCol)
        const spikeAmp = isForwardScan ? 1.0 : 0.55
        kernelSpike =
          (1 - smoothstep(0.12, 0.85, dr0)) *
          (1 - smoothstep(0.12, 0.85, dc0)) *
          smoothstep(0.5, 0.84, stepFrac) *
          spikeAmp
      }

      // MaxPool 2×2 highlight on Layer 2 during poolActive
      const inActivePoolQ = poolActive && v.layerIndex === 2 && v.quadrant === activePoolQ
      const poolBoost = inActivePoolQ && v.isPoolMax ? 0.075 * poolEmphasis : 0
      const poolSuppressed = inActivePoolQ && !v.isPoolMax

      let vx = 0.008
      let vScaleYZ = v.voxYZ
      let posX = _layerX[v.layerIndex] + v.plateHalfX + vx * 0.5

      if (!isWritten || growIn < 0.01) {
        // Unscanned cell: flat dim stub awaiting the kernel wave
        _tmpColor.copy(colDim)
      } else if (v.preAct < 0) {
        // Negative pre-activation z < 0: visibly flares in muted rose-crimson, then ReLU clamps flat to 0!
        const negAmt = Math.abs(v.preAct) * growIn * (1 - reluGate)
        if (negAmt > 0.01 || kernelSpike > 0.05) {
          vx = 0.012 + negAmt * 0.074 + kernelSpike * 0.025
          vScaleYZ = v.voxYZ * (0.72 + 0.28 * (1 - reluGate))
          posX = _layerX[v.layerIndex] + v.plateHalfX + vx * 0.5
          _tmpColor.copy(colDim).lerp(colNeg, Math.min(1, negAmt * 1.45 + kernelSpike * 0.5))
        } else {
          // Clamped to zero by ReLU: flat dim cell
          vx = 0.005
          vScaleYZ = v.voxYZ * 0.82
          posX = _layerX[v.layerIndex] + v.plateHalfX + vx * 0.5
          _tmpColor.copy(colDim)
        }
      } else {
        // Positive activation z >= 0: survives ReLU and locks elevated in crisp Signal Blue
        const targetRelief = 0.03 + v.act * 0.115
        vx =
          (0.008 + (targetRelief - 0.008) * growIn) * (poolSuppressed ? 0.36 : 1) +
          0.055 * kernelSpike +
          poolBoost
        posX = _layerX[v.layerIndex] + v.plateHalfX + vx * 0.5

        let mixAmt = (0.28 + 0.72 * v.act) * growIn
        if (poolSuppressed) mixAmt *= 0.18
        else if (inActivePoolQ && v.isPoolMax) mixAmt = 1.0
        if (mod3Dimmed) mixAmt *= 0.48
        else if (mod3Focused) mixAmt = Math.min(1, mixAmt + 0.18)
        mixAmt = Math.min(1, mixAmt + kernelSpike * 0.85)
        _tmpColor.copy(colBase).lerp(colBlue, mixAmt)
        if (kernelSpike > 0.2 || (inActivePoolQ && v.isPoolMax)) {
          const tipFlash = Math.max(kernelSpike * 0.65, inActivePoolQ && v.isPoolMax ? 0.55 * poolEmphasis : 0)
          _tmpColor.lerp(colBlueBright, tipFlash)
        }
      }

      _dummy.position.set(posX, v.y, v.z)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(vx, vScaleYZ, vScaleYZ)
      _dummy.updateMatrix()
      voxelMesh.setMatrixAt(i, _dummy.matrix)
      voxelMesh.setColorAt(i, _tmpColor)
    }
    voxelMesh.instanceMatrix.needsUpdate = true
    if (voxelMesh.instanceColor) voxelMesh.instanceColor.needsUpdate = true

    // 7. Update MOD-05 Minimalist Vertical Roulette Spin -> Cubic Ease-Out -> Emerald Lock
    const mod5Focused = focusIdx === 4
    const mod5Dimmed = Boolean(activeModuleId && !mod5Focused && focusIdx !== 3)
    const lockArrivalFlash = pulseWindow(cycleStep, 42.2, 44.6)

    let roulettePhase = 'lock'
    let rouletteIdx = ROULETTE_WINNER_IDX
    let rouletteLockFlash = cycleStep >= ROULETTE_SPIN_END && cycleStep < 44.6

    if (cycleStep >= ROULETTE_SPIN_START && cycleStep < ROULETTE_SPIN_END) {
      const spinU = (cycleStep - ROULETTE_SPIN_START) / (ROULETTE_SPIN_END - ROULETTE_SPIN_START)
      const uMapped = spinU * ROULETTE_CUBIC_CAP
      const eased = (1 - (1 - uMapped) ** 3) / ROULETTE_CUBIC_NORM
      const tick = Math.min(ROULETTE_TOTAL_STEPS - 1, Math.floor(eased * ROULETTE_TOTAL_STEPS))
      roulettePhase = 'spin'
      rouletteIdx = (ROULETTE_START_IDX + tick) % ROULETTE_CLASSES.length
      rouletteLockFlash = false
    } else if (mod5Focused && cycleStep < ROULETTE_SPIN_START) {
      // Dedicated MOD-05 focus preview loop: 2.2s cubic ease-out spin -> 2.4s emerald lock
      const previewT = positiveMod(t, 4.6)
      if (previewT < 2.2) {
        const spinU = previewT / 2.2
        const uMapped = spinU * ROULETTE_CUBIC_CAP
        const eased = (1 - (1 - uMapped) ** 3) / ROULETTE_CUBIC_NORM
        const tick = Math.min(ROULETTE_TOTAL_STEPS - 1, Math.floor(eased * ROULETTE_TOTAL_STEPS))
        roulettePhase = 'spin'
        rouletteIdx = (ROULETTE_START_IDX + tick) % ROULETTE_CLASSES.length
        rouletteLockFlash = false
      } else {
        roulettePhase = 'lock'
        rouletteIdx = ROULETTE_WINNER_IDX
        rouletteLockFlash = previewT < 2.68
      }
    }

    // Zero per-frame canvas thrash: redraws ONLY on discrete row/phase/theme change
    rouletteTexHandle.updateState(
      frameTheme || currentTheme,
      roulettePhase,
      rouletteIdx,
      rouletteLockFlash,
    )

    // 7b. Update MOD-05 Compact Softmax Bars (0..4) + Crown Σ=1.0 Reference Strip (5)
    const isRouletteSpin = roulettePhase === 'spin'
    const spinBarIdx = rouletteIdx % 5
    const effectiveLockFlash = rouletteLockFlash ? Math.max(lockArrivalFlash, 0.72) : lockArrivalFlash

    for (let c = 0; c < 5; c++) {
      // Compact logit/probability emitter bars feeding into the frameless floating roulette list
      const logitLen = Math.max(0.05, 0.14 + SOFTMAX_LOGITS[c] * 0.09)
      const isWin = c === SOFTMAX_WINNER_IDX
      const isSpinLit = isRouletteSpin && c === spinBarIdx
      const probLen =
        0.06 + SOFTMAX_PROBS[c] * 0.34 + (isWin ? 0.05 * softmaxLock : -0.01 * softmaxLock)
      const spinLen = isSpinLit ? 0.28 : 0.09
      const len = isRouletteSpin ? spinLen : probLen + (logitLen - probLen) * logitPhase

      _dummy.position.set(0.13 + len * 0.5, SOFTMAX_Y[c], 0)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(
        len,
        isWin && !isRouletteSpin ? 0.115 + 0.018 * softmaxLock : isSpinLit ? 0.125 : 0.11,
        0.42,
      )
      _dummy.updateMatrix()
      softmaxBars.setMatrixAt(c, _dummy.matrix)

      if (isRouletteSpin) {
        if (isSpinLit) {
          _tmpColor.copy(colBlue).lerp(colBlueBright, 0.65)
        } else {
          _tmpColor.copy(colBase).lerp(colDim, 0.55)
        }
        if (mod5Dimmed) _tmpColor.lerp(colBase, 0.35)
      } else if (isWin) {
        _tmpColor.copy(colEmerald)
        if (effectiveLockFlash > 0.01) {
          _tmpColor.lerp(colEmeraldBright, effectiveLockFlash * 0.6)
        }
        if (logitPhase > 0.01) {
          _tmpColor2.copy(colBase).lerp(colBlue, 0.65)
          _tmpColor.lerp(_tmpColor2, logitPhase)
        }
        if (mod5Dimmed) _tmpColor.lerp(colBase, 0.35)
      } else {
        const isNegLogit = SOFTMAX_LOGITS[c] < 0
        if (logitPhase > 0.01 && isNegLogit) {
          _tmpColor.copy(colBase).lerp(colDim, logitPhase * 0.85)
        } else {
          const dimFactor = softmaxLock > 0.1 ? 0.1 : 0.24
          const tint = (mod5Dimmed ? 0.1 : dimFactor) * (1 - logitPhase * 0.5)
          _tmpColor.copy(colBase).lerp(colBlue, tint)
          if (softmaxLock > 0.01) {
            _tmpColor.lerp(colDim, softmaxLock * 0.5)
          }
        }
      }
      softmaxBars.setColorAt(c, _tmpColor)
    }

    // Index 5: Top Σ=1.0 verification keyline bar
    _dummy.position.set(-0.08, 0.696, 0)
    _dummy.rotation.set(0, 0, 0)
    _dummy.scale.set(0.44, 0.032 + 0.008 * softmaxLock, 0.84)
    _dummy.updateMatrix()
    softmaxBars.setMatrixAt(5, _dummy.matrix)
    if (isRouletteSpin) {
      _tmpColor.copy(colBlue).lerp(colBlueBright, 0.35)
    } else {
      _tmpColor.copy(colEmerald)
      if (effectiveLockFlash > 0.01) _tmpColor.lerp(colEmeraldBright, effectiveLockFlash * 0.55)
      if (logitPhase > 0.01) _tmpColor.lerp(colBase, logitPhase * 0.7)
    }
    softmaxBars.setColorAt(5, _tmpColor)

    softmaxBars.instanceMatrix.needsUpdate = true
    if (softmaxBars.instanceColor) softmaxBars.instanceColor.needsUpdate = true

    // 8. Update 70 Channel-Tinted Flow Packets (0..69)
    const baseFlowRate = 0.17
    for (let i = 0; i < FLOW_PACKET_COUNT; i++) {
      const p = packetMeta[i]
      const u = positiveMod(t * baseFlowRate * p.speedMul + p.phase, 1)
      const curve = laneCurves[p.laneIndex]

      curve.getPoint(u, _tmpPos)
      if (u <= 0.992) {
        curve.getPoint(u + 0.008, _tmpNext)
        _tmpTan.subVectors(_tmpNext, _tmpPos)
      } else {
        curve.getPoint(Math.max(0, u - 0.008), _tmpNext)
        _tmpTan.subVectors(_tmpPos, _tmpNext)
      }

      if (_tmpTan.lengthSq() > 1e-8) {
        _tmpTan.normalize()
      } else {
        _tmpTan.set(1, 0, 0)
      }

      if (_tmpTan.x < -0.999) {
        _tmpQuat.set(0, 1, 0, 0)
      } else {
        _tmpQuat.setFromUnitVectors(_xAxis, _tmpTan)
      }

      // Morph: flat pixel tile -> activation voxel -> pooled bar -> softmax output
      const tAct = smoothstep(0.18, 0.28, u)
      const tPool = smoothstep(0.6, 0.72, u)
      const tOut = smoothstep(0.8, 0.9, u)
      const env = smoothstep(0.0, 0.05, u) * (1 - smoothstep(0.93, 1.0, u))
      const focusScale = 0.78 + 0.28 * stageFocusGain(u, focusIdx)

      let sx = 0.04 + (0.08 - 0.04) * tAct
      let sy = 0.09 + (0.08 - 0.09) * tAct
      let sz = 0.09 + (0.08 - 0.09) * tAct

      sx += (0.14 - sx) * tPool
      sy += (0.055 - sy) * tPool
      sz += (0.055 - sz) * tPool

      const isWinnerLane = p.laneIndex === 0
      if (isWinnerLane) {
        sx += (0.22 - sx) * tOut
        sy += (0.055 - sy) * tOut
        sz += (0.055 - sz) * tOut
      } else {
        sx += (0.11 - sx) * tOut
        sy += (0.04 - sy) * tOut
        sz += (0.04 - sz) * tOut
      }

      _dummy.position.copy(_tmpPos)
      _dummy.quaternion.copy(_tmpQuat)
      _dummy.scale.set(sx * env * focusScale, sy * env * focusScale, sz * env * focusScale)
      _dummy.updateMatrix()
      packetMesh.setMatrixAt(i, _dummy.matrix)

      // Channel-differentiated tint: neutral -> channel-weighted Blue -> Emerald on winning lane
      _tmpColor.copy(colNeutral).lerp(colBlue, tAct * (0.45 + 0.55 * p.strength))
      if (tOut > 0.001) {
        if (isWinnerLane) {
          _tmpColor.lerp(colEmerald, tOut)
        } else {
          _tmpColor2.copy(colBlue).lerp(colNeutral, 0.55)
          _tmpColor.lerp(_tmpColor2, tOut)
        }
      }
      if (focusIdx >= 0 && focusScale < 0.95) {
        _tmpColor.lerp(colBase, 0.35)
      }
      packetMesh.setColorAt(i, _tmpColor)
    }

    // 8b. Latent 512-d GAP vector nodes inside MOD-04 rear slot (indices 70..77)
    // Synchronized per-quadrant with MaxPool 2×2 winners, then firing into Dense web
    const mod4Dimmed = Boolean(activeModuleId && focusIdx !== 3 && focusIdx !== 2 && focusIdx !== 4)
    for (let n = 0; n < LATENT_NODE_COUNT; n++) {
      const idx = FLOW_PACKET_COUNT + n
      const str = latentStrength[n]
      const charge = _latentCharge[n]
      const fireBoost = densePulse * (0.4 + 0.6 * str)
      const nodeDepth = 0.055 + (0.055 + 0.055 * charge + 0.03 * fireBoost) * str
      _dummy.position.set(mod4.position.x + 0.28, mod4.position.y + LATENT_Y[n], mod4.position.z)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(nodeDepth, 0.074 + 0.012 * charge, 0.165)
      _dummy.updateMatrix()
      packetMesh.setMatrixAt(idx, _dummy.matrix)

      let blueMix = (0.24 + 0.76 * str) * (0.35 + 0.65 * Math.max(charge, fireBoost))
      if (mod4Dimmed) blueMix *= 0.45
      _tmpColor.copy(colBase).lerp(colBlue, Math.min(1, blueMix))
      if ((charge > 0.6 || fireBoost > 0.35) && !mod4Dimmed) {
        _tmpColor.lerp(colBlueBright, Math.min(0.65, charge * 0.35 + fireBoost * 0.45))
      }
      packetMesh.setColorAt(idx, _tmpColor)
    }

    // 8c. 8 Traveling Frustum Gather & Converge Signals (indices 78..85): MOD-01 -> MOD-02 -> MOD-03
    const patchX = mod1.position.x + 0.068
    const kernelBackX = mod2.position.x - 0.075
    const kernelFrontX = mod2.position.x + 0.075
    const targetX = mod3.position.x + _layerX[0] + CONV_LAYERS[0].sx * 0.5 + 0.018
    const targetY = mod3.position.y + (2 - kfRow) * CONV_LAYERS[0].pitch
    const targetZ = mod3.position.z + (kfCol - 2) * CONV_LAYERS[0].pitch
    const halfAperture = 0.305

    const uBack = Math.min(1, stepFrac / 0.52)
    const backAmp = isForwardScan ? 1.0 : focusIdx === 0 || focusIdx === 1 ? 0.65 : 0
    const backFocusMul = focusIdx < 0 ? 1.0 : focusIdx === 0 || focusIdx === 1 ? 1.2 : 0.45
    const backEnv = Math.sin(uBack * Math.PI) * backAmp * backFocusMul

    const uFwd = Math.max(0, Math.min(1, (stepFrac - 0.38) / 0.54))
    const fwdAmp = isForwardScan ? 1.0 : focusIdx === 1 || focusIdx === 2 ? 0.62 : 0
    const fwdFocusMul = focusIdx < 0 ? 1.0 : focusIdx === 1 || focusIdx === 2 ? 1.2 : 0.45
    const fwdEnv = Math.sin(uFwd * Math.PI) * fwdAmp * fwdFocusMul

    const frustumBaseIdx = FLOW_PACKET_COUNT + LATENT_NODE_COUNT // 78
    _tmpColor.copy(colAmber).lerp(colAmberBright, 0.55)
    if (targetIsPos) {
      _tmpColor2.copy(colBlue).lerp(colBlueBright, 0.4 + 0.55 * targetEnergy)
    } else {
      _tmpColor2.copy(colNeg).lerp(colBase, 0.15)
    }

    for (let c = 0; c < 4; c++) {
      const sy = KERNEL_CORNER_SIGNS[c][0]
      const sz = KERNEL_CORNER_SIGNS[c][1]
      const pY = mod1.position.y + kernelY + sy * halfAperture
      const pZ = mod1.position.z + kernelZ + sz * halfAperture
      const kY = mod2.position.y + kernelY + sy * halfAperture
      const kZ = mod2.position.z + kernelZ + sz * halfAperture

      setOrientedPulse(
        frustumBaseIdx + c,
        patchX,
        pY,
        pZ,
        kernelBackX,
        kY,
        kZ,
        uBack,
        0.1 * backEnv,
        0.032 * backEnv,
        0.032 * backEnv,
        _tmpColor,
      )
      setOrientedPulse(
        frustumBaseIdx + 4 + c,
        kernelFrontX,
        kY,
        kZ,
        targetX,
        targetY,
        targetZ,
        uFwd,
        0.1 * fwdEnv,
        0.032 * fwdEnv,
        0.032 * fwdEnv,
        _tmpColor2,
      )
    }

    // 8d. 4 MaxPool 2×2 Winner Carrier Pulses (indices 86..89): MOD-03 L2 max voxel -> MOD-04 -> GAP latent pair
    const poolBaseIdx = frustumBaseIdx + FRUSTUM_PULSE_COUNT // 86
    const l2 = CONV_LAYERS[2]
    const mod4FrontX = mod4.position.x - 0.08
    const mod4RearX = mod4.position.x + 0.28
    const poolPulseFocus = focusIdx < 0 ? 1.0 : focusIdx === 2 || focusIdx === 3 ? 1.2 : 0.45

    _tmpColor.copy(colBlue).lerp(colBlueBright, 0.72)
    for (let q = 0; q < POOL_PULSE_COUNT; q++) {
      const isCurQ = poolActive && activePoolQ === q
      const uPool = isCurQ ? Math.max(0, Math.min(1, (activePoolLocal - 0.1) / 0.82)) : 0
      const pEnv = isCurQ ? Math.sin(uPool * Math.PI) * poolEmphasis * poolPulseFocus : 0

      const pq = POOL_QUADRANTS[q]
      const winVox = voxelMeta[poolWinnerVoxelIdx[q]]
      const wx = mod3.position.x + _layerX[2] + l2.sx * 0.5 + 0.06
      const wy = mod3.position.y + winVox.y
      const wz = mod3.position.z + winVox.z
      const qx = mod4FrontX
      const qy = mod4.position.y + pq.qy
      const qz = mod4.position.z + pq.qz
      const lyMid = mod4.position.y + 0.5 * (LATENT_Y[q * 2] + LATENT_Y[q * 2 + 1])

      if (uPool <= 0.58) {
        const segU = uPool / 0.58
        setOrientedPulse(
          poolBaseIdx + q,
          wx,
          wy,
          wz,
          qx,
          qy,
          qz,
          segU,
          0.125 * pEnv,
          0.044 * pEnv,
          0.044 * pEnv,
          _tmpColor,
        )
      } else {
        const segU = (uPool - 0.58) / 0.42
        setOrientedPulse(
          poolBaseIdx + q,
          qx,
          qy,
          qz,
          mod4RearX,
          lyMid,
          mod4.position.z,
          segU,
          0.115 * pEnv,
          0.038 * pEnv,
          0.038 * pEnv,
          _tmpColor,
        )
      }
    }

    // 8e. 16 Traveling Weighted Dense Signal Bursts (indices 90..105): MOD-04 -> MOD-05
    const denseBaseIdx = poolBaseIdx + POOL_PULSE_COUNT // 90
    const denseStartX = mod4.position.x + 0.34
    const denseEndX = mod5.position.x - 0.29
    const denseBurstFocus = focusIdx < 0 ? 1.0 : focusIdx === 3 || focusIdx === 4 ? 1.22 : 0.45
    const denseWindowU =
      cycleStep >= 32.5 && cycleStep <= 42.6
        ? (cycleStep - 32.5) / 10.1
        : denseFocusPreview
          ? positiveMod(t * 0.65, 1)
          : -1

    for (let b = 0; b < DENSE_PULSE_COUNT; b++) {
      const bm = denseBurstMeta[b]
      let bU = -1
      let bEnv = 0
      if (denseWindowU >= 0) {
        const localU = (denseWindowU - bm.delay) / 0.58
        if (localU > 0 && localU < 1) {
          bU = localU
          const weightScale = 0.55 + 0.65 * bm.weight * latentStrength[bm.n]
          const previewMul = denseFocusPreview ? 0.72 : 1.0
          bEnv = Math.sin(localU * Math.PI) * weightScale * previewMul * denseBurstFocus
        }
      }

      if (bm.isWin) {
        _tmpColor.copy(colAmber).lerp(colEmeraldBright, Math.max(0, bU))
      } else {
        _tmpColor.copy(colBlue).lerp(colBlueBright, 0.35)
      }

      const ny = mod4.position.y + LATENT_Y[bm.n]
      const cy = mod5.position.y + SOFTMAX_Y[bm.c]
      const thickness = bm.isWin ? 0.036 : 0.024
      const length = bm.isWin ? 0.13 : 0.09
      setOrientedPulse(
        denseBaseIdx + b,
        denseStartX,
        ny,
        mod4.position.z,
        denseEndX,
        cy,
        mod5.position.z,
        Math.max(0, bU),
        length * bEnv,
        thickness * bEnv,
        thickness * bEnv,
        _tmpColor,
      )
    }

    packetMesh.instanceMatrix.needsUpdate = true
    if (packetMesh.instanceColor) packetMesh.instanceColor.needsUpdate = true
  }

  // Initialize buffers & instances before first render
  update({ dt: 0, elapsed: 0, explode: 0, speed: 1, paused: false, activeModuleId: null, theme })

  const dispose = () => {
    microscopyTexHandle.texture.dispose()
    rouletteTexHandle.texture.dispose()
    inputImageGeo.dispose()
    inputImageMat.dispose()
    rouletteGeo.dispose()
    rouletteMat.dispose()
    kernelGeo.dispose()
    kernelFrameMat.dispose()
    kernelTileGeo.dispose()
    kernelTileMat.dispose()
    kernelWeightsMesh.dispose()
    plateGeo.dispose()
    plateMat.dispose()
    plateEdgeGeo.dispose()
    plateEdgeMat.dispose()
    voxelGeo.dispose()
    voxelMat.dispose()
    voxelMesh.dispose()
    softmaxGeo.dispose()
    softmaxMat.dispose()
    softmaxBars.dispose()
    tickGeo.dispose()
    tickMat.dispose()
    conduitGeo.dispose()
    conduitMat.dispose()
    packetGeo.dispose()
    packetMat.dispose()
    packetMesh.dispose()
  }

  return {
    setTheme,
    update,
    dispose,
  }
}
