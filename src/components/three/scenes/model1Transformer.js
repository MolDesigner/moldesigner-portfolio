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
  id: 'transformer-llm',
  index: '/01',
  title: 'Transformer · ¿Qué es un LLM?',
  subtitle:
    'Arquitectura Transformer auténtica de 5 etapas: embeddings + onda posicional sinusoidal, 4 cabezas paralelas Multi-Head Self-Attention (Q·K·V) con Add & Norm 1, red Feed-Forward MLP (W₁→GELU→W₂) con Add & Norm 2, proyección lineal Softmax y respuesta flotante palabra a palabra.',
  domain: 'Transformers · LLM',
  placement: 'Soluciones /01 / Transformer LLM',
  description:
    'Bloque Transformer decodificador en 3D: transforma la pregunta "¿Qué es un LLM?" en vectores de embedding con codificación posicional sinusoidal PE(pos,2i), cruza el contexto en 4 cabezas paralelas Q·K·V con puente residual Add & Norm 1, procesa cada representación en una red MLP de expansión 4× con Add & Norm 2, selecciona el siguiente token mediante proyección lineal y Softmax, y lanza cada palabra al aire en tipografía 3D flotante realimentada al inicio.',
  camera: {
    position: [11.11, 5.58, 13.8],
    target: [0.42, 0.12, 0],
    fov: 26,
  },
  modules: [
    {
      id: 'token-positional-embedding',
      code: 'MOD-01',
      shortTitle: 'Embeddings + PE',
      title: 'Tokenización, Embeddings y Codificación Posicional',
      role: 'Convierte los tokens de entrada ("¿Qué", "es", "un", "LLM?") en columnas vectoriales densas y superpone ondas sinusoidales PE(pos, 2i) que codifican su posición exacta en la secuencia.',
      importance:
        'El Transformer procesa todos los tokens en paralelo; la onda posicional sinusoidal inyecta orden sintáctico y distancias relativas sin depender de recurrencia secuencial.',
      mechanism: 'X_i = E[w_i] + PE(pos, 2i) = sin(pos / 10000^(2i/d))',
      metric: '4 tokens · PE sinusoidal',
    },
    {
      id: 'multi-head-attention',
      code: 'MOD-02',
      shortTitle: '4× Attention QKV',
      title: 'Multi-Head Self-Attention (4 Cabezas Q·K·V) + Add & Norm 1',
      role: 'Divide el espacio en 4 cabezas paralelas con matrices de pesos Q, K y V, traza arcos dinámicos softmax(QKᵀ/√d_k)V entre posiciones y suma la señal directa por el puente residual Add & Norm 1.',
      importance:
        'Cada cabeza atiende un patrón lingüístico distinto en paralelo (sintaxis, sujeto, núcleo verbal y contexto global) mientras la conexión residual preserva la señal intacta.',
      mechanism: 'LN₁(x + Concat(head₁…head₄)Wᴼ) · softmax(QKᵀ/√d_k)V',
      metric: '4 cabezas · Add & Norm 1',
    },
    {
      id: 'ffn-residual-block',
      code: 'MOD-03',
      shortTitle: 'MLP + Add & Norm 2',
      title: 'Feed-Forward MLP (W₁ → GELU → W₂) + Add & Norm 2',
      role: 'Aplica una red neuronal de dos capas que expande cada vector a una matriz oculta 4× con activación GELU y lo comprime con W₂, flanqueada por el segundo puente residual Add & Norm 2.',
      importance:
        'Transforma y enriquece no linealmente la información sintetizada por la atención; los puentes Add & Norm estabilizan gradientes al apilar decenas de capas.',
      mechanism: 'y = LayerNorm₂(h + W₂ · GELU(W₁h + b₁) + b₂)',
      metric: 'Expansión 4× · GELU · LN₂',
    },
    {
      id: 'logits-softmax-head',
      code: 'MOD-04',
      shortTitle: 'Linear + Softmax',
      title: 'Proyección Lineal al Vocabulario y Softmax',
      role: 'Multiplica el estado oculto por la matriz W_vocab hacia logits candidatos y calcula la distribución Softmax donde la palabra ganadora despunta en verde esmeralda/cian.',
      importance:
        'Convierte representaciones internas en probabilidades calibradas sobre todo el vocabulario para muestrear la siguiente palabra más coherente.',
      mechanism: 'P(w_t | w_<t) = softmax(W_vocab · h_t / T)',
      metric: 'W_vocab · Softmax Top-p',
    },
    {
      id: 'autoregressive-text-screen',
      code: 'MOD-05',
      shortTitle: 'Texto Flotante',
      title: 'Tipografía Flotante Autoregresiva',
      role: 'Cada palabra predicha despega desde el pico Softmax, vuela en arco 3D hasta su posición exacta respondiendo "¿Qué es un LLM?" y dispara un pulso de retorno hacia MOD-01.',
      importance:
        'El ciclo autoregresivo construye respuestas fluidas palabra a palabra condicionando cada nuevo token a todo el texto previamente generado.',
      mechanism: 'w_t ~ P(· | w_1…w_{t-1}) → arco 3D + bucle ŷ_t→MOD-01',
      metric: 'Autoregresivo · Sin marco',
    },
  ],
}

// -----------------------------------------------------------------------------
// Static Transformer Architecture Constants (0 allocations inside update loop)
// -----------------------------------------------------------------------------
const PROMPT_TOKENS = ['¿Qué', 'es', 'un', 'LLM?']
const TOKEN_LANES_Z = [-0.48, -0.16, 0.16, 0.48]
const TOKEN_COUNT = TOKEN_LANES_Z.length // 4

// MOD-02: 4 parallel Attention Head slices along Z + 3 Q/K/V weight matrices along X
const HEAD_Z = [-0.57, -0.19, 0.19, 0.57]
const HEAD_COUNT = HEAD_Z.length // 4
const QKV_X = [-0.48, 0, 0.48]
const QKV_GRID_OFF_X = [-0.11, 0, 0.11]
const QKV_GRID_OFF_Y = [-0.22, 0, 0.22]
const HEAD_TOK_Y = [-0.27, -0.09, 0.09, 0.27]
// Each head attends to a distinct pair of key token indices (syntax, subject, verb, global)
const HEAD_KEY_TARGETS = [
  [0, 3], // Head 1: links to "¿Qué" & "LLM?"
  [3, 1], // Head 2: focuses on "LLM?" & "es"
  [1, 2], // Head 3: focuses on "es" & "un"
  [0, 2], // Head 4: links global question structure
]

// MOD-03: Real 2-layer MLP (4 input -> 4x4=16 hidden expansion -> 4 output)
const FFN_IN_X = -0.52
const FFN_HID_X = 0
const FFN_OUT_X = 0.52
const FFN_IO_Y = [-0.33, -0.11, 0.11, 0.33]
const FFN_HID_Y = [-0.48, -0.16, 0.16, 0.48]
const FFN_HID_Z = [-0.42, -0.14, 0.14, 0.42]
const FFN_IO_COUNT = 4
const FFN_HID_COUNT = 16

// MOD-04: Linear projection matrix W_vocab (4x4) -> 8 competing Softmax bars
const PROJ_X = -0.34
const PROJ_Y = [-0.36, -0.12, 0.12, 0.36]
const PROJ_Z = [-0.36, -0.12, 0.12, 0.36]
const SOFTMAX_X = 0.14
const SOFTMAX_BAR_Z = [-0.56, -0.4, -0.24, -0.08, 0.08, 0.24, 0.4, 0.56]
const SOFTMAX_COUNT = SOFTMAX_BAR_Z.length // 8

// MOD-05: Frameless floating Spanish answer to "¿Qué es un LLM?"
const ANSWER_LINES = [
  ['Un', 'modelo', 'basado', 'en', 'Transformers'],
  ['que', 'atiende', 'el', 'contexto', 'global'],
  ['y', 'predice', 'texto', 'palabra', 'a', 'palabra.'],
]
const ANSWER_WORDS = ANSWER_LINES.flat() // 16 words
const ANSWER_WIN_BAR = [2, 5, 1, 6, 4, 0, 7, 3, 5, 2, 1, 6, 4, 7, 0, 3]
const ANSWER_PROBS = [
  '0.95',
  '0.93',
  '0.91',
  '0.97',
  '0.98',
  '0.94',
  '0.92',
  '0.96',
  '0.95',
  '0.93',
  '0.97',
  '0.94',
  '0.96',
  '0.92',
  '0.98',
  '0.97',
]

const STEP_DURATION = 1.18 // seconds per predicted word
const HOLD_STEPS = 3 // hold completed floating answer before cycling
const CYCLE_STEPS = ANSWER_WORDS.length + HOLD_STEPS

// Floating typography plane dimensions (pixel-matched 304 px/world-unit)
const FLOAT_CANVAS_W = 960
const FLOAT_CANVAS_H = 536
const FLOAT_PLANE_W = 3.16
const FLOAT_PLANE_H = 1.76
const FLY_CANVAS_W = 420
const FLY_CANVAS_H = 128
const FLY_PLANE_W = 1.38
const FLY_PLANE_H = 0.42
const TEXT_PIVOT_YAW = -0.2
const COS_YAW = Math.cos(TEXT_PIVOT_YAW)
const SIN_YAW = Math.sin(TEXT_PIVOT_YAW)

// LineSegments counts
const MAIN_RAIL_SAMPLES = 24
const PE_WAVE_HARMONICS = 3
const PE_WAVE_SAMPLES = 24
const RESIDUAL_ARCH_SAMPLES = 20
const FLY_TRAIL_SAMPLES = 20
const RETURN_CONDUIT_SAMPLES = 36

// 4 heads * (2 Q->K + 2 K->V) = 16 dynamic attention weight arcs
const ATTENTION_ARC_COUNT = HEAD_COUNT * 4 // 16
const ARC_SEGMENTS = 14

// InstancedMesh 1 (tokenRingsMesh):
// 0..7: MOD-01 sinusoidal positional rings (4 tokens * 2 rings)
// 8: MOD-02 Add & Norm 1 summation ring
// 9: MOD-03 Add & Norm 2 summation ring
const RINGS_PER_TOKEN = 2
const POS_RING_COUNT = TOKEN_COUNT * RINGS_PER_TOKEN // 8
const TOTAL_RINGS = POS_RING_COUNT + 2 // 10

// InstancedMesh 2 (barsMesh): 178 instances (1 DC)
// 0..3     (4):   MOD-01 input token blocks
// 4..19    (16):  MOD-01 embedding vector columns (4 tokens * 4 dims)
// 20..127  (108): MOD-02 4 heads * 3 QKV matrices * 3x3 cells
// 128..131 (4):   MOD-03 FFN input neurons
// 132..147 (16):  MOD-03 FFN 4x hidden expansion matrix neurons
// 148..151 (4):   MOD-03 FFN output compressed neurons
// 152..167 (16):  MOD-04 linear projection matrix W_vocab (4x4)
// 168..175 (8):   MOD-04 Softmax probability bars
// 176..177 (2):   MOD-05 tiny floating autoregressive pulse nodes (no stand/frame)
const BARS_TOTAL = 178

// InstancedMesh 3 (packetsMesh): 100 instances (1 DC)
const INPUT_PKT_START = 0
const INPUT_PKT_COUNT = 12 // 4 lanes * 3
const ATTN_PKT_START = 12
const ATTN_PKT_COUNT = 32 // 16 arcs * 2
const RES1_PKT_START = 44
const RES1_PKT_COUNT = 8 // Add & Norm 1 skip packets
const FFN_PKT_START = 52
const FFN_PKT_COUNT = 16 // MLP W1->GELU->W2 pulses
const RES2_PKT_START = 68
const RES2_PKT_COUNT = 8 // Add & Norm 2 skip packets
const FLY_PKT_START = 76
const FLY_PKT_COUNT = 8 // Flying word glowing wake sparks
const RET_PKT_START = 84
const RET_PKT_COUNT = 16 // Autoregressive return conduit packets
const TOTAL_PACKETS = 100

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function easeOutCubic(t) {
  const inv = 1 - Math.max(0, Math.min(1, t))
  return 1 - inv * inv * inv
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function evalQuadBezier(p0, p1, p2, t, out) {
  const mt = 1 - t
  const a = mt * mt
  const b = 2 * mt * t
  const c = t * t
  out.set(
    a * p0.x + b * p1.x + c * p2.x,
    a * p0.y + b * p1.y + c * p2.y,
    a * p0.z + b * p1.z + c * p2.z,
  )
  return out
}

function evalCubicBezier(p0, p1, p2, p3, t, out) {
  const mt = 1 - t
  const mt2 = mt * mt
  const t2 = t * t
  const a = mt2 * mt
  const b = 3 * mt2 * t
  const c = 3 * mt * t2
  const d = t2 * t
  out.set(
    a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    a * p0.y + b * p1.y + c * p2.y + d * p3.y,
    a * p0.z + b * p1.z + c * p2.z + d * p3.z,
  )
  return out
}

export function createSceneContent({ THREE, scene, theme = 'dark' }) {
  const root = new THREE.Group()
  scene.add(root)

  let activeTheme = theme
  const palInit = getPalette(theme)

  const hasDomCanvas =
    typeof document !== 'undefined' && typeof document.createElement === 'function'

  const createdTextures = []

  const createCanvasSurface = (width, height) => {
    if (!hasDomCanvas) return { canvas: null, ctx: null, texture: null }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext ? canvas.getContext('2d') : null
    if (!ctx) return { canvas: null, ctx: null, texture: null }
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    texture.minFilter = THREE.LinearFilter
    texture.magFilter = THREE.LinearFilter
    createdTextures.push(texture)
    return { canvas, ctx, texture }
  }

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
  // 1. Swiss Architectural Blueprint Datum Plane (1 DC)
  // ---------------------------------------------------------------------------
  const datum = createDatumPlane(-1.44, 18.5, theme)
  root.add(datum.mesh)

  // ---------------------------------------------------------------------------
  // 2. MOD-01: Tokenización + Embeddings + Codificación Posicional (2 DC + 1 DC label)
  // ---------------------------------------------------------------------------
  const mod1 = new THREE.Group()
  mod1.userData.moduleId = 'token-positional-embedding'
  mod1.userData.homePos = new THREE.Vector3(-3.95, 0, 0)
  mod1.userData.explodeOffset = new THREE.Vector3(-1.22, 0.14, 0)
  mod1.userData.accent = 'blue'
  mod1.position.copy(mod1.userData.homePos)

  const mod1Parts = [
    // Plinth deck
    makeBox(1.24, 0.1, 1.38, 0, -0.68, 0),
    // Upper calibration lintel
    makeBox(1.12, 0.06, 1.34, 0.04, 0.66, 0),
    // 4 slender architectural corner posts
    makeBox(0.08, 1.28, 0.08, -0.52, -0.01, -0.62),
    makeBox(0.08, 1.28, 0.08, -0.52, -0.01, 0.62),
    makeBox(0.08, 1.28, 0.08, 0.52, -0.01, -0.62),
    makeBox(0.08, 1.28, 0.08, 0.52, -0.01, 0.62),
    // 3 separator rails framing the 4 token channels ("¿Qué", "es", "un", "LLM?")
    makeBox(0.92, 0.05, 0.025, 0.02, -0.6, -0.32),
    makeBox(0.92, 0.05, 0.025, 0.02, -0.6, 0),
    makeBox(0.92, 0.05, 0.025, 0.02, -0.6, 0.32),
    // Positional encoder calibration bridge at X=+0.34
    makeBox(0.12, 0.06, 1.32, 0.36, -0.6, 0),
  ]
  const mod1Shell = createDualShell(mergeParts(mod1Parts), {
    theme,
    variant: 'primary',
    moduleId: mod1.userData.moduleId,
  })
  mod1.add(mod1Shell)

  // MOD-01 Frameless floating token legend ("¿Qué" "es" "un" "LLM?" + PE(pos,2i))
  const mod1LabelSurf = createCanvasSurface(512, 160)
  const mod1LabelGeo = new THREE.PlaneGeometry(1.52, 0.48)
  const mod1LabelMat = new THREE.MeshBasicMaterial({
    map: mod1LabelSurf.texture,
    color: mod1LabelSurf.texture ? 0xffffff : palInit.blue,
    transparent: true,
    opacity: mod1LabelSurf.texture ? 1 : 0,
    alphaTest: 0.01,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const mod1LabelMesh = new THREE.Mesh(mod1LabelGeo, mod1LabelMat)
  mod1LabelMesh.position.set(0.02, 0.98, 0.04)
  mod1LabelMesh.rotation.y = 0.08
  mod1LabelMesh.userData.moduleId = mod1.userData.moduleId
  mod1.add(mod1LabelMesh)

  let lastMod1Query = -1
  let lastMod1Theme = ''
  const redrawMod1Label = (queryIdx, curTheme) => {
    const { canvas, ctx, texture } = mod1LabelSurf
    if (!ctx || !texture) return
    if (queryIdx === lastMod1Query && curTheme === lastMod1Theme) return
    lastMod1Query = queryIdx
    lastMod1Theme = curTheme

    const isDark = curTheme === 'dark'
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    // Top row: 4 input tokens
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const slotW = canvas.width / TOKEN_COUNT
    for (let i = 0; i < TOKEN_COUNT; i++) {
      const cx = slotW * (i + 0.5)
      const isActive = i === queryIdx
      ctx.font = isActive
        ? '700 32px system-ui, -apple-system, sans-serif'
        : '600 28px system-ui, -apple-system, sans-serif'
      ctx.fillStyle = isActive
        ? isDark
          ? '#38bdf8'
          : '#1d4ed8'
        : isDark
          ? 'rgba(241, 245, 249, 0.85)'
          : 'rgba(15, 23, 42, 0.82)'
      if (isActive) {
        ctx.shadowColor = isDark ? 'rgba(56, 189, 248, 0.75)' : 'rgba(29, 78, 216, 0.25)'
        ctx.shadowBlur = 12
      } else {
        ctx.shadowBlur = 0
      }
      ctx.fillText(PROMPT_TOKENS[i], cx, 52)
      // Delicate active underline
      ctx.shadowBlur = 0
      ctx.fillStyle = isActive
        ? isDark
          ? '#22d3ee'
          : '#1d4ed8'
        : isDark
          ? 'rgba(148, 163, 184, 0.28)'
          : 'rgba(15, 23, 42, 0.18)'
      ctx.fillRect(cx - 38, 78, 76, isActive ? 3.5 : 1.5)
    }

    // Bottom formula caption
    ctx.font = '600 21px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = isDark ? '#7dd3fc' : '#0369a1'
    ctx.fillText('E[wᵢ] + PE(pos, 2i)', canvas.width * 0.5, 122)

    texture.needsUpdate = true
  }

  root.add(mod1)

  // ---------------------------------------------------------------------------
  // 3. MOD-02: Multi-Head Self-Attention (4 Parallel Heads Q·K·V + Add & Norm 1)
  //    (2 DC shell + 1 DC 4 Head plates + 1 DC Head edges + 1 DC micro-label)
  // ---------------------------------------------------------------------------
  const mod2 = new THREE.Group()
  mod2.userData.moduleId = 'multi-head-attention'
  mod2.userData.homePos = new THREE.Vector3(-1.82, 0, 0)
  mod2.userData.explodeOffset = new THREE.Vector3(-0.46, 0.22, 0)
  mod2.userData.accent = 'blue'
  mod2.position.copy(mod2.userData.homePos)

  const mod2Parts = [
    // Open lower cradle bed spanning all 4 heads
    makeBox(1.86, 0.1, 1.56, 0, -0.68, 0),
    // 4 mounting rails supporting the 4 parallel Attention Head slices
    makeBox(1.58, 0.06, 0.08, 0, -0.6, HEAD_Z[0]),
    makeBox(1.58, 0.06, 0.08, 0, -0.6, HEAD_Z[1]),
    makeBox(1.58, 0.06, 0.08, 0, -0.6, HEAD_Z[2]),
    makeBox(1.58, 0.06, 0.08, 0, -0.6, HEAD_Z[3]),
    // Input & Concat/W_O side distribution bars
    makeBox(0.08, 0.14, 1.48, -0.84, -0.58, 0),
    makeBox(0.08, 0.14, 1.48, 0.84, -0.58, 0),
    // Add & Norm 1 Elevated Residual Skip Bridge (pylons + top rail + summation collar)
    makeBox(0.08, 1.06, 0.14, -0.86, 0.44, 0),
    makeBox(0.08, 1.06, 0.14, 0.86, 0.44, 0),
    makeBox(1.8, 0.07, 0.16, 0, 0.96, 0),
    // Add & Norm 1 summation node collar on right exit
    makeBox(0.16, 0.22, 0.24, 0.86, 0.24, 0),
  ]
  const mod2Shell = createDualShell(mergeParts(mod2Parts), {
    theme,
    variant: 'secondary',
    moduleId: mod2.userData.moduleId,
  })
  mod2.add(mod2Shell)

  // 4 distinct parallel translucent Attention Head glass slices (1 InstancedMesh DC)
  const headPlateGeo = new THREE.BoxGeometry(1.5, 0.96, 0.055)
  const headPlatesMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.16,
    metalness: 0.08,
    transparent: true,
    opacity: palInit.isDark ? 0.18 : 0.24,
    depthWrite: false,
  })
  const headPlatesMesh = new THREE.InstancedMesh(headPlateGeo, headPlatesMat, HEAD_COUNT)
  headPlatesMesh.userData.moduleId = mod2.userData.moduleId
  headPlatesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod2.add(headPlatesMesh)

  // Crisp wireframe outlines for all 4 parallel Attention Head slices (merged 1 DC)
  const headEdgeParts = [
    makeBox(1.51, 0.97, 0.06, 0, -0.05, HEAD_Z[0]),
    makeBox(1.51, 0.97, 0.06, 0, -0.05, HEAD_Z[1]),
    makeBox(1.51, 0.97, 0.06, 0, -0.05, HEAD_Z[2]),
    makeBox(1.51, 0.97, 0.06, 0, -0.05, HEAD_Z[3]),
  ]
  const headEdgeMerged = mergeParts(headEdgeParts)
  const headEdgesGeo = new THREE.EdgesGeometry(headEdgeMerged, 15)
  headEdgeMerged.dispose()
  const headEdgesMat = new THREE.LineBasicMaterial({
    color: palInit.blue,
    transparent: true,
    opacity: 0.72,
  })
  const headEdgesLines = new THREE.LineSegments(headEdgesGeo, headEdgesMat)
  headEdgesLines.userData.moduleId = mod2.userData.moduleId
  mod2.add(headEdgesLines)

  // MOD-02 Frameless micro-label ("4× HEADS · Q · K · V" & "⊕ Add & Norm 1")
  const mod2LabelSurf = createCanvasSurface(560, 140)
  const mod2LabelGeo = new THREE.PlaneGeometry(1.76, 0.44)
  const mod2LabelMat = new THREE.MeshBasicMaterial({
    map: mod2LabelSurf.texture,
    color: mod2LabelSurf.texture ? 0xffffff : palInit.blue,
    transparent: true,
    opacity: mod2LabelSurf.texture ? 1 : 0,
    alphaTest: 0.01,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const mod2LabelMesh = new THREE.Mesh(mod2LabelGeo, mod2LabelMat)
  mod2LabelMesh.position.set(0, 1.24, 0.04)
  mod2LabelMesh.userData.moduleId = mod2.userData.moduleId
  mod2.add(mod2LabelMesh)

  let lastMod2Theme = ''
  const redrawMod2Label = (curTheme) => {
    const { canvas, ctx, texture } = mod2LabelSurf
    if (!ctx || !texture || curTheme === lastMod2Theme) return
    lastMod2Theme = curTheme
    const isDark = curTheme === 'dark'
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = isDark ? '#67e8f9' : '#0284c7'
    ctx.fillText('⊕ ADD & NORM 1 · RESIDUAL', canvas.width * 0.5, 36)

    // Color-coded Q, K, V legend
    ctx.font = '700 26px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = isDark ? '#22d3ee' : '#0891b2'
    ctx.fillText('W_Q', canvas.width * 0.22, 92)
    ctx.fillStyle = isDark ? '#fbbf24' : '#d97706'
    ctx.fillText('W_K', canvas.width * 0.5, 92)
    ctx.fillStyle = isDark ? '#38bdf8' : '#1d4ed8'
    ctx.fillText('W_V', canvas.width * 0.78, 92)

    ctx.font = '600 17px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = isDark ? 'rgba(226, 232, 240, 0.72)' : 'rgba(30, 41, 59, 0.72)'
    ctx.fillText('4 HEADS · softmax(QKᵀ/√d_k)V', canvas.width * 0.5, 126)

    texture.needsUpdate = true
  }

  root.add(mod2)

  // ---------------------------------------------------------------------------
  // 4. MOD-03: Feed-Forward MLP (W₁ → GELU → W₂) + Add & Norm 2 (2 DC + 1 DC label)
  // ---------------------------------------------------------------------------
  const mod3 = new THREE.Group()
  mod3.userData.moduleId = 'ffn-residual-block'
  mod3.userData.homePos = new THREE.Vector3(0.24, 0, 0)
  mod3.userData.explodeOffset = new THREE.Vector3(0.1, 0.08, 0)
  mod3.userData.accent = 'blue'
  mod3.position.copy(mod3.userData.homePos)

  const mod3Parts = [
    // Open plinth
    makeBox(1.52, 0.1, 1.38, 0, -0.68, 0),
    // Input layer slim stanchions (d_model)
    makeBox(0.06, 0.88, 0.06, FFN_IN_X, -0.18, -0.22),
    makeBox(0.06, 0.88, 0.06, FFN_IN_X, -0.18, 0.22),
    // Wider 4x hidden expansion chamber rails (open so 16 hidden neurons & W1/W2 lines shine)
    makeBox(0.22, 0.07, 1.24, FFN_HID_X, 0.68, 0),
    makeBox(0.22, 0.07, 1.24, FFN_HID_X, -0.6, 0),
    makeBox(0.07, 1.24, 0.07, FFN_HID_X, 0.04, -0.6),
    makeBox(0.07, 1.24, 0.07, FFN_HID_X, 0.04, 0.6),
    // Output layer slim stanchions (d_model)
    makeBox(0.06, 0.88, 0.06, FFN_OUT_X, -0.18, -0.22),
    makeBox(0.06, 0.88, 0.06, FFN_OUT_X, -0.18, 0.22),
    // Add & Norm 2 Elevated Residual Skip Bridge
    makeBox(0.08, 1.06, 0.14, -0.68, 0.44, 0),
    makeBox(0.08, 1.06, 0.14, 0.68, 0.44, 0),
    makeBox(1.44, 0.07, 0.16, 0, 0.96, 0),
    // Add & Norm 2 summation node collar on right exit
    makeBox(0.16, 0.22, 0.24, 0.68, 0.24, 0),
  ]
  const mod3Shell = createDualShell(mergeParts(mod3Parts), {
    theme,
    variant: 'primary',
    moduleId: mod3.userData.moduleId,
  })
  mod3.add(mod3Shell)

  // MOD-03 Frameless micro-label ("⊕ ADD & NORM 2" & "W₁ → GELU (4×) → W₂")
  const mod3LabelSurf = createCanvasSurface(520, 128)
  const mod3LabelGeo = new THREE.PlaneGeometry(1.62, 0.4)
  const mod3LabelMat = new THREE.MeshBasicMaterial({
    map: mod3LabelSurf.texture,
    color: mod3LabelSurf.texture ? 0xffffff : palInit.blue,
    transparent: true,
    opacity: mod3LabelSurf.texture ? 1 : 0,
    alphaTest: 0.01,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const mod3LabelMesh = new THREE.Mesh(mod3LabelGeo, mod3LabelMat)
  mod3LabelMesh.position.set(0, 1.24, 0.04)
  mod3LabelMesh.userData.moduleId = mod3.userData.moduleId
  mod3.add(mod3LabelMesh)

  let lastMod3Theme = ''
  const redrawMod3Label = (curTheme) => {
    const { canvas, ctx, texture } = mod3LabelSurf
    if (!ctx || !texture || curTheme === lastMod3Theme) return
    lastMod3Theme = curTheme
    const isDark = curTheme === 'dark'
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = isDark ? '#67e8f9' : '#0284c7'
    ctx.fillText('⊕ ADD & NORM 2 · RESIDUAL', canvas.width * 0.5, 36)

    ctx.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = isDark ? '#e2e8f0' : '#0f172a'
    ctx.fillText('MLP · W₁ → GELU (4×) → W₂', canvas.width * 0.5, 92)

    texture.needsUpdate = true
  }

  root.add(mod3)

  // ---------------------------------------------------------------------------
  // 5. MOD-04: Linear Projection (W_vocab) + Softmax Vocabulary Head (2 DC)
  // ---------------------------------------------------------------------------
  const mod4 = new THREE.Group()
  mod4.userData.moduleId = 'logits-softmax-head'
  mod4.userData.homePos = new THREE.Vector3(1.88, 0, 0)
  mod4.userData.explodeOffset = new THREE.Vector3(0.58, -0.06, 0)
  mod4.userData.accent = 'blue'
  mod4.position.copy(mod4.userData.homePos)

  const mod4Parts = [
    // Metering base deck
    makeBox(1.16, 0.12, 1.54, 0, -0.67, 0),
    // Left linear projection matrix frame (W_vocab)
    makeBox(0.1, 1.06, 0.06, PROJ_X, -0.08, -0.56),
    makeBox(0.1, 1.06, 0.06, PROJ_X, -0.08, 0.56),
    makeBox(0.1, 0.06, 1.18, PROJ_X, 0.44, 0),
    // Rear Softmax calibration scale frame
    makeBox(0.07, 1.28, 0.07, 0.44, -0.02, -0.7),
    makeBox(0.07, 1.28, 0.07, 0.44, -0.02, 0.7),
    makeBox(0.12, 0.06, 1.48, 0.44, 0.62, 0),
    // 8 Softmax candidate bar pedestals
    makeBox(0.2, 0.05, 0.09, SOFTMAX_X, -0.58, SOFTMAX_BAR_Z[0]),
    makeBox(0.2, 0.05, 0.09, SOFTMAX_X, -0.58, SOFTMAX_BAR_Z[1]),
    makeBox(0.2, 0.05, 0.09, SOFTMAX_X, -0.58, SOFTMAX_BAR_Z[2]),
    makeBox(0.2, 0.05, 0.09, SOFTMAX_X, -0.58, SOFTMAX_BAR_Z[3]),
    makeBox(0.2, 0.05, 0.09, SOFTMAX_X, -0.58, SOFTMAX_BAR_Z[4]),
    makeBox(0.2, 0.05, 0.09, SOFTMAX_X, -0.58, SOFTMAX_BAR_Z[5]),
    makeBox(0.2, 0.05, 0.09, SOFTMAX_X, -0.58, SOFTMAX_BAR_Z[6]),
    makeBox(0.2, 0.05, 0.09, SOFTMAX_X, -0.58, SOFTMAX_BAR_Z[7]),
  ]
  const mod4Shell = createDualShell(mergeParts(mod4Parts), {
    theme,
    variant: 'secondary',
    moduleId: mod4.userData.moduleId,
  })
  mod4.add(mod4Shell)
  root.add(mod4)

  // ---------------------------------------------------------------------------
  // 6. MOD-05: Frameless Floating 3D Typography (ZERO Monitor / Bezel / Stand!)
  //    1 DC settled floating text plane + 1 DC flying glowing word tile
  // ---------------------------------------------------------------------------
  const mod5 = new THREE.Group()
  mod5.userData.moduleId = 'autoregressive-text-screen'
  mod5.userData.homePos = new THREE.Vector3(3.96, 0.14, 0)
  mod5.userData.explodeOffset = new THREE.Vector3(1.14, 0.12, 0)
  mod5.userData.accent = 'emerald'
  mod5.position.copy(mod5.userData.homePos)

  const textPivot = new THREE.Group()
  textPivot.rotation.y = TEXT_PIVOT_YAW
  textPivot.userData.moduleId = mod5.userData.moduleId
  mod5.add(textPivot)

  const floatTextSurf = createCanvasSurface(FLOAT_CANVAS_W, FLOAT_CANVAS_H)
  const flyWordSurf = createCanvasSurface(FLY_CANVAS_W, FLY_CANVAS_H)

  // Precompute exact pixel & local-3D slot coordinates for every word in ANSWER_WORDS
  const ANSWER_FONT = "600 42px system-ui, -apple-system, 'Segoe UI', sans-serif"
  const ANSWER_LINE_Y = [226, 304, 382]
  const ANSWER_MARGIN_X = 48
  const wordSlots = new Array(ANSWER_WORDS.length)

  {
    const ctx = floatTextSurf.ctx
    if (ctx) ctx.font = ANSWER_FONT
    let idx = 0
    for (let l = 0; l < ANSWER_LINES.length; l++) {
      const line = ANSWER_LINES[l]
      const yPx = ANSWER_LINE_Y[l]
      let xCursor = ANSWER_MARGIN_X
      for (let w = 0; w < line.length; w++) {
        const word = line[w]
        const wordW = ctx ? ctx.measureText(word).width : word.length * 22
        const spaceW = ctx ? ctx.measureText(' ').width : 12
        const cx = xCursor + wordW * 0.5
        const localX = (cx / FLOAT_CANVAS_W - 0.5) * FLOAT_PLANE_W
        const localY = (0.5 - yPx / FLOAT_CANVAS_H) * FLOAT_PLANE_H
        wordSlots[idx] = {
          word,
          lineIdx: l,
          xPx: xCursor,
          cxPx: cx,
          yPx,
          wordW,
          localX,
          localY,
        }
        xCursor += wordW + spaceW
        idx++
      }
    }
  }

  let lastDrawnSettled = -1
  let lastDrawnBlink = false
  let lastDrawnTextTheme = ''

  const redrawFloatingText = (settledCount, cursorOn, curTheme) => {
    const { canvas, ctx, texture } = floatTextSurf
    if (!ctx || !texture) return
    if (
      settledCount === lastDrawnSettled &&
      cursorOn === lastDrawnBlink &&
      curTheme === lastDrawnTextTheme
    ) {
      return
    }
    lastDrawnSettled = settledCount
    lastDrawnBlink = cursorOn
    lastDrawnTextTheme = curTheme

    const isDark = curTheme === 'dark'
    const W = canvas.width
    const H = canvas.height

    // 100% transparent frameless canvas — ZERO monitor box or background rectangle!
    ctx.clearRect(0, 0, W, H)

    const textShadowCol = isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(247, 247, 245, 0.92)'
    const emeraldHex = isDark ? '#34d399' : '#047857'
    const cyanHex = isDark ? '#38bdf8' : '#1d4ed8'
    const primaryHex = isDark ? '#f8fafc' : '#0f172a'
    const mutedHex = isDark ? 'rgba(148, 163, 184, 0.82)' : 'rgba(51, 65, 85, 0.78)'

    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'

    // Subtle eyebrow tag (frameless)
    ctx.shadowColor = textShadowCol
    ctx.shadowBlur = isDark ? 8 : 4
    ctx.fillStyle = emeraldHex
    ctx.beginPath()
    ctx.arc(ANSWER_MARGIN_X + 7, 56, 6, 0, Math.PI * 2)
    ctx.fill()

    ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = cyanHex
    ctx.fillText('TRANSFORMER · GENERACIÓN AUTOREGRESIVA', ANSWER_MARGIN_X + 24, 57)

    // Floating Question Header: "¿Qué es un LLM?"
    ctx.font = "700 50px system-ui, -apple-system, 'Segoe UI', sans-serif"
    ctx.fillStyle = primaryHex
    ctx.shadowBlur = isDark ? 14 : 5
    ctx.fillText('¿Qué es un LLM?', ANSWER_MARGIN_X, 118)

    // Delicate floating gradient accent hairline (no box!)
    ctx.shadowBlur = 0
    const grad = ctx.createLinearGradient(ANSWER_MARGIN_X, 0, W - 120, 0)
    grad.addColorStop(0, isDark ? 'rgba(56, 189, 248, 0.85)' : 'rgba(29, 78, 216, 0.65)')
    grad.addColorStop(0.55, isDark ? 'rgba(52, 211, 153, 0.65)' : 'rgba(5, 150, 105, 0.45)')
    grad.addColorStop(1, 'rgba(52, 211, 153, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(ANSWER_MARGIN_X, 158, W - ANSWER_MARGIN_X - 100, 3)

    // Floating multi-line Spanish answer (only settled words)
    const clamped = Math.min(settledCount, ANSWER_WORDS.length)
    ctx.font = ANSWER_FONT
    let lastEndX = ANSWER_MARGIN_X
    let lastLineY = ANSWER_LINE_Y[0]

    for (let i = 0; i < clamped; i++) {
      const slot = wordSlots[i]
      const isNewest = i === clamped - 1
      ctx.fillStyle = isNewest ? emeraldHex : primaryHex
      ctx.shadowColor = isNewest
        ? isDark
          ? 'rgba(52, 211, 153, 0.7)'
          : 'rgba(4, 120, 87, 0.25)'
        : textShadowCol
      ctx.shadowBlur = isNewest ? (isDark ? 16 : 6) : isDark ? 10 : 4
      ctx.fillText(slot.word, slot.xPx, slot.yPx)
      lastEndX = slot.xPx + slot.wordW + 10
      lastLineY = slot.yPx
    }

    // Sleek floating blinking cursor right after the latest settled word
    if (cursorOn) {
      ctx.shadowColor = isDark ? 'rgba(52, 211, 153, 0.85)' : 'rgba(4, 120, 87, 0.35)'
      ctx.shadowBlur = isDark ? 12 : 4
      ctx.fillStyle = emeraldHex
      ctx.fillRect(lastEndX + 2, lastLineY - 20, 5, 40)
    }

    // Subtle frameless autoregressive telemetry caption below the answer
    ctx.shadowColor = textShadowCol
    ctx.shadowBlur = isDark ? 6 : 3
    ctx.font = '600 19px ui-monospace, SFMono-Regular, Menlo, monospace'
    const probText = clamped > 0 ? `P=${ANSWER_PROBS[clamped - 1]}` : 'SOFTMAX LISTO'
    ctx.fillStyle = emeraldHex
    ctx.fillText(`↺ ŷ_t → MOD-01`, ANSWER_MARGIN_X, 464)
    ctx.fillStyle = mutedHex
    ctx.fillText(
      `·  TOKEN ${String(clamped).padStart(2, '0')}/${ANSWER_WORDS.length}  ·  ${probText}`,
      ANSWER_MARGIN_X + 188,
      464,
    )

    ctx.shadowBlur = 0
    texture.needsUpdate = true
  }

  let lastFlyWordIdx = -1
  let lastFlyTheme = ''

  const redrawFlyingWord = (wordIdx, curTheme) => {
    const { canvas, ctx, texture } = flyWordSurf
    if (!ctx || !texture) return
    if (wordIdx === lastFlyWordIdx && curTheme === lastFlyTheme) return
    lastFlyWordIdx = wordIdx
    lastFlyTheme = curTheme

    const isDark = curTheme === 'dark'
    const W = canvas.width
    const H = canvas.height
    ctx.clearRect(0, 0, W, H)

    const word = ANSWER_WORDS[wordIdx] || ''

    // Soft floating radial emerald/cyan aura behind the flying word (NO hard frame/box!)
    const aura = ctx.createRadialGradient(W * 0.5, H * 0.5, 8, W * 0.5, H * 0.5, W * 0.42)
    if (isDark) {
      aura.addColorStop(0, 'rgba(52, 211, 153, 0.34)')
      aura.addColorStop(0.5, 'rgba(34, 211, 238, 0.14)')
      aura.addColorStop(1, 'rgba(34, 211, 238, 0)')
    } else {
      aura.addColorStop(0, 'rgba(5, 150, 105, 0.22)')
      aura.addColorStop(0.55, 'rgba(2, 132, 199, 0.08)')
      aura.addColorStop(1, 'rgba(2, 132, 199, 0)')
    }
    ctx.fillStyle = aura
    ctx.fillRect(0, 0, W, H)

    // Crisp floating flying word matching the exact settled typography scale
    ctx.font = ANSWER_FONT
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = isDark ? 'rgba(52, 211, 153, 0.95)' : 'rgba(4, 120, 87, 0.38)'
    ctx.shadowBlur = isDark ? 18 : 6
    ctx.fillStyle = isDark ? '#6ee7b7' : '#047857'
    ctx.fillText(word, W * 0.5, H * 0.5)
    ctx.shadowBlur = 0

    texture.needsUpdate = true
  }

  const floatingTextGeo = new THREE.PlaneGeometry(FLOAT_PLANE_W, FLOAT_PLANE_H)
  const floatingTextMat = new THREE.MeshBasicMaterial({
    map: floatTextSurf.texture,
    color: floatTextSurf.texture ? 0xffffff : palInit.emerald,
    transparent: true,
    opacity: 1,
    alphaTest: 0.01,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const floatingTextMesh = new THREE.Mesh(floatingTextGeo, floatingTextMat)
  floatingTextMesh.userData.moduleId = mod5.userData.moduleId
  textPivot.add(floatingTextMesh)
  root.add(mod5)

  // Flying word tile mesh attached to root so it arcs freely in world space MOD-04 -> MOD-05
  const flyingWordGeo = new THREE.PlaneGeometry(FLY_PLANE_W, FLY_PLANE_H)
  const flyingWordMat = new THREE.MeshBasicMaterial({
    map: flyWordSurf.texture,
    color: flyWordSurf.texture ? 0xffffff : palInit.emerald,
    transparent: true,
    opacity: 1,
    alphaTest: 0.01,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const flyingWordMesh = new THREE.Mesh(flyingWordGeo, flyingWordMat)
  flyingWordMesh.renderOrder = 3
  root.add(flyingWordMesh)

  const modules = [mod1, mod2, mod3, mod4, mod5]

  // ---------------------------------------------------------------------------
  // 7. CAD Registration Guides (1 DC)
  // ---------------------------------------------------------------------------
  const guides = createRegistrationGuides(modules, theme)
  root.add(guides.lines)

  // ---------------------------------------------------------------------------
  // 8. Unified Conduit Lines: Token Rails, PE(pos,2i) Sinusoidal Waves,
  //    Add & Norm 1 & 2 Residual Rails, Flying-Word Arc Trail, Return Loop (1 DC)
  // ---------------------------------------------------------------------------
  const totalConduitSegments =
    TOKEN_COUNT * MAIN_RAIL_SAMPLES +
    PE_WAVE_HARMONICS * PE_WAVE_SAMPLES +
    RESIDUAL_ARCH_SAMPLES * 2 +
    FLY_TRAIL_SAMPLES +
    RETURN_CONDUIT_SAMPLES
  const conduitPosArr = new Float32Array(totalConduitSegments * 6)
  const conduitColArr = new Float32Array(totalConduitSegments * 6)
  const conduitGeo = new THREE.BufferGeometry()
  conduitGeo.setAttribute('position', new THREE.BufferAttribute(conduitPosArr, 3))
  conduitGeo.setAttribute('color', new THREE.BufferAttribute(conduitColArr, 3))
  const conduitMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
  })
  const conduitLines = new THREE.LineSegments(conduitGeo, conduitMat)
  root.add(conduitLines)

  // ---------------------------------------------------------------------------
  // 9. Dynamic 3D Multi-Head Attention Weight Arcs softmax(QKᵀ/√d_k)V (1 DC)
  // ---------------------------------------------------------------------------
  const totalArcSegments = ATTENTION_ARC_COUNT * ARC_SEGMENTS
  const arcPosArr = new Float32Array(totalArcSegments * 6)
  const arcColArr = new Float32Array(totalArcSegments * 6)
  const arcGeo = new THREE.BufferGeometry()
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPosArr, 3))
  arcGeo.setAttribute('color', new THREE.BufferAttribute(arcColArr, 3))
  const arcMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
  })
  const attentionArcLines = new THREE.LineSegments(arcGeo, arcMat)
  root.add(attentionArcLines)

  // ---------------------------------------------------------------------------
  // 10. Neural Synaptic Weight Lines: MOD-03 (W₁ & W₂) + MOD-04 (W_vocab) (1 DC)
  // ---------------------------------------------------------------------------
  const ffnW1Count = FFN_IO_COUNT * FFN_HID_COUNT // 64
  const ffnW2Count = FFN_HID_COUNT * FFN_IO_COUNT // 64
  const projLineCount = PROJ_Y.length * SOFTMAX_COUNT // 32
  const totalWeightLines = ffnW1Count + ffnW2Count + projLineCount // 160
  const weightPosArr = new Float32Array(totalWeightLines * 6)
  const weightColArr = new Float32Array(totalWeightLines * 6)
  const weightGeo = new THREE.BufferGeometry()
  weightGeo.setAttribute('position', new THREE.BufferAttribute(weightPosArr, 3))
  weightGeo.setAttribute('color', new THREE.BufferAttribute(weightColArr, 3))
  const weightMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.56,
  })
  const ffnWeightLines = new THREE.LineSegments(weightGeo, weightMat)
  root.add(ffnWeightLines)

  // ---------------------------------------------------------------------------
  // 11. InstancedMesh: Sinusoidal Positional Wave Rings + Add&Norm 1 & 2 Rings (1 DC)
  // ---------------------------------------------------------------------------
  const ringGeo = new THREE.TorusGeometry(0.105, 0.014, 8, 18)
  ringGeo.rotateX(Math.PI / 2)
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: palInit.blue,
    emissiveIntensity: palInit.isDark ? 0.52 : 0.24,
    roughness: 0.25,
    metalness: 0.35,
  })
  const tokenRingsMesh = new THREE.InstancedMesh(ringGeo, ringMat, TOTAL_RINGS)
  tokenRingsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  root.add(tokenRingsMesh)

  // ---------------------------------------------------------------------------
  // 12. InstancedMesh: Embeddings, 4-Head QKV Matrices, MLP Neurons, Softmax Bars (1 DC)
  // ---------------------------------------------------------------------------
  const barGeo = new THREE.BoxGeometry(1, 1, 1)
  const barMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x102030,
    emissiveIntensity: palInit.isDark ? 0.38 : 0.14,
    roughness: 0.28,
    metalness: 0.25,
  })
  const barsMesh = new THREE.InstancedMesh(barGeo, barMat, BARS_TOTAL)
  barsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  root.add(barsMesh)

  // ---------------------------------------------------------------------------
  // 13. InstancedMesh: Signal, Attention, Residual, Flying Wake & Return Pulses (1 DC)
  // ---------------------------------------------------------------------------
  const packetGeo = new THREE.OctahedronGeometry(0.052, 0)
  const packetMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: palInit.blue,
    emissiveIntensity: palInit.isDark ? 0.62 : 0.26,
    roughness: 0.22,
    metalness: 0.2,
  })
  const packetsMesh = new THREE.InstancedMesh(packetGeo, packetMat, TOTAL_PACKETS)
  packetsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  root.add(packetsMesh)

  // ---------------------------------------------------------------------------
  // Pre-allocated Scratch Objects (strictly 0 alloc/frame inside update)
  // ---------------------------------------------------------------------------
  const _dummy = new THREE.Object3D()
  const _p0 = new THREE.Vector3()
  const _p1 = new THREE.Vector3()
  const _p2 = new THREE.Vector3()
  const _p3 = new THREE.Vector3()
  const _flyP0 = new THREE.Vector3()
  const _flyP1 = new THREE.Vector3()
  const _flyP2 = new THREE.Vector3()
  const _flyP3 = new THREE.Vector3()
  const _retP0 = new THREE.Vector3()
  const _retP1 = new THREE.Vector3()
  const _retP2 = new THREE.Vector3()
  const _retP3 = new THREE.Vector3()
  const _ptA = new THREE.Vector3()
  const _ptB = new THREE.Vector3()
  const _tmpCol = new THREE.Color()
  const _tmpCol2 = new THREE.Color()

  const _pulseMap = {
    'token-positional-embedding': 0,
    'multi-head-attention': 0,
    'ffn-residual-block': 0,
    'logits-softmax-head': 0,
    'autoregressive-text-screen': 0,
  }

  // Palette color instances (mutated in-place on setTheme)
  const colCyan = new THREE.Color(0x22d3ee)
  const colAmber = new THREE.Color(0xf59e0b)
  const colBlue = new THREE.Color(palInit.blue)
  const colEmerald = new THREE.Color(palInit.emerald)
  const colEmeraldBright = new THREE.Color(0x34d399)
  const colRail = new THREE.Color(palInit.conduit)
  const colDim = new THREE.Color(palInit.isDark ? 0x27272a : 0xd4d4d8)
  const colWhiteHi = new THREE.Color(0xf8fafc)

  // Pre-allocated attention arc endpoints & weights
  const arcStart = Array.from({ length: ATTENTION_ARC_COUNT }, () => new THREE.Vector3())
  const arcCtrl = Array.from({ length: ATTENTION_ARC_COUNT }, () => new THREE.Vector3())
  const arcEnd = Array.from({ length: ATTENTION_ARC_COUNT }, () => new THREE.Vector3())
  const arcWeight = new Float32Array(ATTENTION_ARC_COUNT)

  // Pre-allocated MLP activation buffer (16 hidden neurons)
  const ffnHiddenAct = new Float32Array(FFN_HID_COUNT)

  const syncThemeColors = (t) => {
    const p = getPalette(t)
    const dark = p.isDark
    colCyan.setHex(dark ? 0x22d3ee : 0x0891b2)
    colAmber.setHex(dark ? 0xfbbf24 : 0xd97706)
    colBlue.setHex(p.blue)
    colEmerald.setHex(p.emerald)
    colEmeraldBright.setHex(dark ? 0x34d399 : 0x059669)
    colRail.setHex(p.conduit)
    colDim.setHex(dark ? 0x27272a : 0xd4d4d8)
    colWhiteHi.setHex(dark ? 0xf8fafc : 0x1e293b)

    ringMat.emissive.setHex(p.blue)
    ringMat.emissiveIntensity = dark ? 0.5 : 0.22
    barMat.emissiveIntensity = dark ? 0.36 : 0.14
    packetMat.emissive.setHex(p.blue)
    packetMat.emissiveIntensity = dark ? 0.62 : 0.24
  }

  const setTheme = (nextTheme) => {
    activeTheme = nextTheme
    applyThemeToHierarchy(root, nextTheme)
    datum.setTheme(nextTheme)
    guides.setTheme(nextTheme)
    syncThemeColors(nextTheme)
    redrawMod1Label(Math.max(0, lastMod1Query), nextTheme)
    redrawMod2Label(nextTheme)
    redrawMod3Label(nextTheme)
    redrawFloatingText(Math.max(0, lastDrawnSettled), lastDrawnBlink, nextTheme)
    redrawFlyingWord(Math.max(0, lastFlyWordIdx), nextTheme)
  }

  syncThemeColors(theme)
  redrawMod2Label(theme)
  redrawMod3Label(theme)

  // ---------------------------------------------------------------------------
  // Frame Update Loop (strictly 0 allocations per frame)
  // ---------------------------------------------------------------------------
  const update = ({ elapsed, explode, activeModuleId, theme: frameTheme }) => {
    if (frameTheme && frameTheme !== activeTheme) {
      setTheme(frameTheme)
    }
    const isDark = activeTheme === 'dark'
    const hasFocus = Boolean(activeModuleId)

    const mod1Focus = activeModuleId === 'token-positional-embedding'
    const mod2Focus = activeModuleId === 'multi-head-attention'
    const mod3Focus = activeModuleId === 'ffn-residual-block'
    const mod4Focus = activeModuleId === 'logits-softmax-head'
    const mod5Focus = activeModuleId === 'autoregressive-text-screen'

    const mod1Dim = hasFocus && !mod1Focus
    const mod2Dim = hasFocus && !mod2Focus
    const mod3Dim = hasFocus && !mod3Focus
    const mod4Dim = hasFocus && !mod4Focus
    const mod5Dim = hasFocus && !mod5Focus

    // 1. Update module explode positions & DualShell highlights (also smoothly ghosts floatingTextMat)
    updateModulesHighlight(modules, {
      explode,
      activeModuleId,
      theme: activeTheme,
      pulseMap: _pulseMap,
    })
    guides.update(explode)

    // 2. Autoregressive clock synchronized across all 5 Transformer stages
    const cycleTime = elapsed % (CYCLE_STEPS * STEP_DURATION)
    const rawStep = Math.floor(cycleTime / STEP_DURATION)
    const stepPhase = (cycleTime - rawStep * STEP_DURATION) / STEP_DURATION // 0..1
    const isGenerating = rawStep < ANSWER_WORDS.length
    const activeWordIdx = isGenerating ? rawStep : ANSWER_WORDS.length - 1
    const winBarIdx = ANSWER_WIN_BAR[activeWordIdx]
    const activeQueryIdx = rawStep % TOKEN_COUNT
    const cursorOn = Math.floor(elapsed * 2.2) % 2 === 0

    // Word lands smoothly into its floating slot at stepPhase >= 0.80
    const settledCount = isGenerating
      ? stepPhase >= 0.8
        ? rawStep + 1
        : rawStep
      : ANSWER_WORDS.length

    redrawMod1Label(activeQueryIdx, activeTheme)
    redrawFloatingText(settledCount, cursorOn, activeTheme)
    redrawFlyingWord(activeWordIdx, activeTheme)

    // Ghosting & opacity tuning for custom materials
    headPlatesMat.opacity = mod2Dim
      ? 0.07
      : mod2Focus
        ? isDark
          ? 0.28
          : 0.34
        : isDark
          ? 0.18
          : 0.24
    headEdgesMat.opacity = mod2Dim ? 0.15 : mod2Focus ? 0.96 : 0.72
    headEdgesMat.color.copy(mod2Focus ? colCyan : colBlue)
    arcMat.opacity = mod2Dim ? 0.15 : mod2Focus ? 0.96 : 0.88
    weightMat.opacity =
      hasFocus && !mod3Focus && !mod4Focus ? 0.12 : mod3Focus || mod4Focus ? 0.78 : 0.54
    conduitMat.opacity = hasFocus ? 0.28 : 0.72

    // 3. Position the 4 parallel translucent Attention Head slices in MOD-02
    for (let h = 0; h < HEAD_COUNT; h++) {
      const headPulse = 0.5 + 0.5 * Math.sin(elapsed * 2.5 - h * 0.9)
      _dummy.position.set(0, -0.05 + headPulse * 0.012, HEAD_Z[h])
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(1, 1, 1)
      _dummy.updateMatrix()
      headPlatesMesh.setMatrixAt(h, _dummy.matrix)

      // Subtle architectural tint progression across the 4 heads
      if (h === 0) _tmpCol.copy(colCyan)
      else if (h === 1) _tmpCol.copy(colBlue)
      else if (h === 2) _tmpCol.copy(colAmber)
      else _tmpCol.copy(colEmerald)

      if (mod2Dim) _tmpCol.lerp(colDim, 0.78)
      headPlatesMesh.setColorAt(h, _tmpCol)
    }
    headPlatesMesh.instanceMatrix.needsUpdate = true
    if (headPlatesMesh.instanceColor) headPlatesMesh.instanceColor.needsUpdate = true

    // 4. Compute exact Flying-Word 3D Curved Trajectory (MOD-04 winning Softmax peak -> MOD-05 exact word slot)
    const lockCurve = isGenerating ? smoothstep(0.05, 0.28, stepPhase) : 0.85
    const winBarHeight = 0.36 + lockCurve * 0.8
    const slot = wordSlots[activeWordIdx]

    // Start right atop the winning Softmax bar in MOD-04
    _flyP0.set(
      mod4.position.x + SOFTMAX_X,
      mod4.position.y - 0.55 + winBarHeight + 0.12,
      SOFTMAX_BAR_Z[winBarIdx],
    )
    // Exact world-space target slot on MOD-05 floating typography plane
    const targetZOff = 0.018
    _flyP3.set(
      mod5.position.x + slot.localX * COS_YAW + targetZOff * SIN_YAW,
      mod5.position.y + slot.localY,
      mod5.position.z - slot.localX * SIN_YAW + targetZOff * COS_YAW,
    )
    // Graceful soaring 3D arc control points arching upward (+Y) and gently forward (+Z)
    const midX = (_flyP0.x + _flyP3.x) * 0.5
    const peakY = Math.max(_flyP0.y, _flyP3.y) + 0.62
    _flyP1.set(_flyP0.x + (midX - _flyP0.x) * 0.75, peakY, _flyP0.z * 0.5 + 0.46)
    _flyP2.set(_flyP3.x - (_flyP3.x - midX) * 0.65, peakY * 0.82 + _flyP3.y * 0.18, _flyP3.z + 0.42)

    // Update Flying-Word Tile transform & smooth crossfade handoff
    const flightNorm = clamp01((stepPhase - 0.12) / 0.68)
    const flightEase = easeOutCubic(flightNorm)
    if (isGenerating && stepPhase >= 0.06 && stepPhase <= 0.88) {
      evalCubicBezier(_flyP0, _flyP1, _flyP2, _flyP3, flightEase, _ptA)
      const appear = smoothstep(0.06, 0.16, stepPhase)
      const settleFade = 1 - smoothstep(0.79, 0.87, stepPhase)
      const sc =
        stepPhase < 0.16
          ? 0.28 + appear * 0.78
          : 1.0 + Math.sin(flightEase * Math.PI) * 0.16
      flyingWordMesh.visible = true
      flyingWordMesh.position.copy(_ptA)
      flyingWordMesh.rotation.set(
        Math.sin(flightEase * Math.PI) * 0.06,
        TEXT_PIVOT_YAW * flightEase,
        Math.sin(flightEase * Math.PI) * -0.04,
      )
      flyingWordMesh.scale.set(sc, sc, 1)
      const dimMul = hasFocus && !mod4Focus && !mod5Focus ? 0.16 : 1.0
      flyingWordMat.opacity = appear * settleFade * dimMul
    } else {
      flyingWordMesh.visible = false
      flyingWordMat.opacity = 0
    }

    // Autoregressive return conduit endpoints (from below floating text back to MOD-01 intake)
    _retP0.set(mod5.position.x - 0.55, mod5.position.y - 0.84, 0.16)
    _retP1.set(mod5.position.x - 1.15, -1.28, 0.48)
    _retP2.set(mod1.position.x + 0.65, -1.28, 0.48)
    _retP3.set(mod1.position.x - 0.58, mod1.position.y - 0.58, 0.16)

    // 5. Rebuild Unified Conduit Lines (1 DC)
    const posAttr = conduitGeo.attributes.position
    const colAttr = conduitGeo.attributes.color
    let vIdx = 0

    // 5a. 4 horizontal token rails (MOD-01 -> MOD-04)
    const railStartX = mod1.position.x - 0.72
    const railEndX = mod4.position.x - 0.36
    const railY = mod1.position.y * 0.25 - 0.52
    for (let l = 0; l < TOKEN_COUNT; l++) {
      const z = TOKEN_LANES_Z[l]
      const isQueryLane = l === activeQueryIdx
      _tmpCol.copy(colRail).lerp(colBlue, isQueryLane ? 0.6 : 0.18)
      if (hasFocus && !mod1Focus && !mod2Focus && !mod3Focus && !mod4Focus) {
        _tmpCol.lerp(colDim, 0.65)
      }
      for (let s = 0; s < MAIN_RAIL_SAMPLES; s++) {
        const x0 = railStartX + ((railEndX - railStartX) * s) / MAIN_RAIL_SAMPLES
        const x1 = railStartX + ((railEndX - railStartX) * (s + 1)) / MAIN_RAIL_SAMPLES
        posAttr.setXYZ(vIdx, x0, railY, z)
        colAttr.setXYZ(vIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
        vIdx++
        posAttr.setXYZ(vIdx, x1, railY, z)
        colAttr.setXYZ(vIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
        vIdx++
      }
    }

    // 5b. Visible 3D Sinusoidal Positional Encoding Wave PE(pos, 2i) inside MOD-01
    const peBaseX = mod1.position.x + 0.36
    const peBaseY = mod1.position.y
    for (let h = 0; h < PE_WAVE_HARMONICS; h++) {
      const freq = 1.6 + h * 1.45
      const yOffset = -0.26 + h * 0.26
      const ampY = 0.12 - h * 0.02
      const ampX = 0.065
      _tmpCol.copy(colCyan).lerp(colBlue, h / (PE_WAVE_HARMONICS - 1))
      if (mod1Dim) _tmpCol.lerp(colDim, 0.76)

      for (let s = 0; s < PE_WAVE_SAMPLES; s++) {
        const u0 = s / PE_WAVE_SAMPLES
        const u1 = (s + 1) / PE_WAVE_SAMPLES
        const z0 = -0.58 + 1.16 * u0
        const z1 = -0.58 + 1.16 * u1
        const ph0 = u0 * Math.PI * 2 * freq - elapsed * (2.2 + h * 0.45)
        const ph1 = u1 * Math.PI * 2 * freq - elapsed * (2.2 + h * 0.45)

        posAttr.setXYZ(
          vIdx,
          peBaseX + Math.cos(ph0) * ampX,
          peBaseY + yOffset + Math.sin(ph0) * ampY,
          z0,
        )
        colAttr.setXYZ(vIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
        vIdx++
        posAttr.setXYZ(
          vIdx,
          peBaseX + Math.cos(ph1) * ampX,
          peBaseY + yOffset + Math.sin(ph1) * ampY,
          z1,
        )
        colAttr.setXYZ(vIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
        vIdx++
      }
    }

    // 5c. Add & Norm 1 Residual Bypass Rail arching over MOD-02
    _p0.set(mod2.position.x - 0.86, mod2.position.y + 0.08, 0)
    _p1.set(mod2.position.x - 0.74, mod2.position.y + 1.14, 0)
    _p2.set(mod2.position.x + 0.74, mod2.position.y + 1.14, 0)
    _p3.set(mod2.position.x + 0.86, mod2.position.y + 0.24, 0)
    _tmpCol.copy(colCyan).lerp(colWhiteHi, 0.35)
    if (mod2Dim) _tmpCol.lerp(colDim, 0.76)

    for (let s = 0; s < RESIDUAL_ARCH_SAMPLES; s++) {
      evalCubicBezier(_p0, _p1, _p2, _p3, s / RESIDUAL_ARCH_SAMPLES, _ptA)
      evalCubicBezier(_p0, _p1, _p2, _p3, (s + 1) / RESIDUAL_ARCH_SAMPLES, _ptB)
      posAttr.setXYZ(vIdx, _ptA.x, _ptA.y, _ptA.z)
      colAttr.setXYZ(vIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
      vIdx++
      posAttr.setXYZ(vIdx, _ptB.x, _ptB.y, _ptB.z)
      colAttr.setXYZ(vIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
      vIdx++
    }

    // 5d. Add & Norm 2 Residual Skip Rail arching over MOD-03
    _p0.set(mod3.position.x - 0.68, mod3.position.y + 0.08, 0)
    _p1.set(mod3.position.x - 0.56, mod3.position.y + 1.14, 0)
    _p2.set(mod3.position.x + 0.56, mod3.position.y + 1.14, 0)
    _p3.set(mod3.position.x + 0.68, mod3.position.y + 0.24, 0)
    _tmpCol.copy(colCyan).lerp(colWhiteHi, 0.35)
    if (mod3Dim) _tmpCol.lerp(colDim, 0.76)

    for (let s = 0; s < RESIDUAL_ARCH_SAMPLES; s++) {
      evalCubicBezier(_p0, _p1, _p2, _p3, s / RESIDUAL_ARCH_SAMPLES, _ptA)
      evalCubicBezier(_p0, _p1, _p2, _p3, (s + 1) / RESIDUAL_ARCH_SAMPLES, _ptB)
      posAttr.setXYZ(vIdx, _ptA.x, _ptA.y, _ptA.z)
      colAttr.setXYZ(vIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
      vIdx++
      posAttr.setXYZ(vIdx, _ptB.x, _ptB.y, _ptB.z)
      colAttr.setXYZ(vIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
      vIdx++
    }

    // 5e. Flying-Word Live Curved Trajectory Trail (MOD-04 -> MOD-05)
    const trailHead = isGenerating ? clamp01(flightEase) : 0
    const trailTail = isGenerating ? Math.max(0, trailHead - 0.45) : 0
    for (let s = 0; s < FLY_TRAIL_SAMPLES; s++) {
      const f0 = s / FLY_TRAIL_SAMPLES
      const f1 = (s + 1) / FLY_TRAIL_SAMPLES
      const u0 = trailTail + (trailHead - trailTail) * f0
      const u1 = trailTail + (trailHead - trailTail) * f1
      evalCubicBezier(_flyP0, _flyP1, _flyP2, _flyP3, u0, _ptA)
      evalCubicBezier(_flyP0, _flyP1, _flyP2, _flyP3, u1, _ptB)
      _tmpCol.copy(colCyan).lerp(colEmeraldBright, f1)
      if (!isGenerating) _tmpCol.copy(colDim)
      else if (hasFocus && !mod4Focus && !mod5Focus) _tmpCol.lerp(colDim, 0.78)
      posAttr.setXYZ(vIdx, _ptA.x, _ptA.y, _ptA.z)
      colAttr.setXYZ(vIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
      vIdx++
      posAttr.setXYZ(vIdx, _ptB.x, _ptB.y, _ptB.z)
      colAttr.setXYZ(vIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
      vIdx++
    }

    // 5f. Autoregressive Return Conduit underneath (MOD-05 -> MOD-01)
    _tmpCol.copy(colEmeraldBright)
    if (hasFocus && !mod5Focus && !mod1Focus) _tmpCol.lerp(colDim, 0.74)
    for (let s = 0; s < RETURN_CONDUIT_SAMPLES; s++) {
      evalCubicBezier(_retP0, _retP1, _retP2, _retP3, s / RETURN_CONDUIT_SAMPLES, _ptA)
      evalCubicBezier(_retP0, _retP1, _retP2, _retP3, (s + 1) / RETURN_CONDUIT_SAMPLES, _ptB)
      posAttr.setXYZ(vIdx, _ptA.x, _ptA.y, _ptA.z)
      colAttr.setXYZ(vIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
      vIdx++
      posAttr.setXYZ(vIdx, _ptB.x, _ptB.y, _ptB.z)
      colAttr.setXYZ(vIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
      vIdx++
    }

    posAttr.needsUpdate = true
    colAttr.needsUpdate = true

    // 6. Rebuild Dynamic 4-Head Attention Weight Arcs softmax(QKᵀ/√d_k)V (MOD-02, 1 DC)
    const arcPos = arcGeo.attributes.position
    const arcCol = arcGeo.attributes.color
    const qWorldX = mod2.position.x + QKV_X[0]
    const kWorldX = mod2.position.x + QKV_X[1]
    const vWorldX = mod2.position.x + QKV_X[2]
    const m2Y = mod2.position.y

    let aIdx = 0
    for (let h = 0; h < HEAD_COUNT; h++) {
      const hz = mod2.position.z + HEAD_Z[h]
      const qRow = (activeQueryIdx + h) % TOKEN_COUNT
      const qY = m2Y + HEAD_TOK_Y[qRow]
      const targets = HEAD_KEY_TARGETS[h]

      for (let t = 0; t < 2; t++) {
        const kRow = targets[t]
        const kY = m2Y + HEAD_TOK_Y[kRow]
        const w = clamp01(
          (t === 0 ? 0.86 : 0.56) + 0.14 * Math.sin(elapsed * 2.6 + h * 1.4 + t * 1.9),
        )

        // Q -> K arc arching cleanly above/across the head slice
        const qkIdx = h * 4 + t
        arcWeight[qkIdx] = w
        arcStart[qkIdx].set(qWorldX, qY, hz + 0.04)
        arcEnd[qkIdx].set(kWorldX, kY, hz + 0.04)
        arcCtrl[qkIdx].set(
          (qWorldX + kWorldX) * 0.5,
          Math.max(qY, kY) + 0.28 + w * 0.24,
          hz + 0.12 + t * 0.05,
        )

        // K -> V weighted value synthesis arc
        const kvIdx = h * 4 + 2 + t
        arcWeight[kvIdx] = w
        arcStart[kvIdx].set(kWorldX, kY, hz + 0.04)
        arcEnd[kvIdx].set(vWorldX, qY, hz + 0.04)
        arcCtrl[kvIdx].set(
          (kWorldX + vWorldX) * 0.5,
          Math.max(qY, kY) + 0.24 + w * 0.2,
          hz + 0.12 + t * 0.05,
        )
      }
    }

    for (let a = 0; a < ATTENTION_ARC_COUNT; a++) {
      const isQK = a % 4 < 2
      const w = arcWeight[a]
      if (isQK) _tmpCol.copy(colCyan).lerp(colAmber, 0.52)
      else _tmpCol.copy(colAmber).lerp(colBlue, 0.58)
      _tmpCol.lerp(colDim, (1 - w) * 0.55)
      if (mod2Dim) _tmpCol.lerp(colDim, 0.78)

      for (let s = 0; s < ARC_SEGMENTS; s++) {
        evalQuadBezier(arcStart[a], arcCtrl[a], arcEnd[a], s / ARC_SEGMENTS, _ptA)
        evalQuadBezier(arcStart[a], arcCtrl[a], arcEnd[a], (s + 1) / ARC_SEGMENTS, _ptB)
        arcPos.setXYZ(aIdx, _ptA.x, _ptA.y, _ptA.z)
        arcCol.setXYZ(aIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
        aIdx++
        arcPos.setXYZ(aIdx, _ptB.x, _ptB.y, _ptB.z)
        arcCol.setXYZ(aIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
        aIdx++
      }
    }
    arcPos.needsUpdate = true
    arcCol.needsUpdate = true

    // 7. Compute FFN Hidden GELU Activations & Rebuild Neural Weight Lines (MOD-03 W₁/W₂ + MOD-04 W_vocab)
    for (let h = 0; h < FFN_HID_COUNT; h++) {
      const raw = Math.sin(elapsed * 3.1 - h * 0.58 + activeQueryIdx * 0.8)
      // Smooth GELU-like asymmetric activation (suppresses negatives, highlights strong positives)
      ffnHiddenAct[h] = smoothstep(-0.35, 0.92, raw)
    }

    const wPos = weightGeo.attributes.position
    const wCol = weightGeo.attributes.color
    let wIdx = 0
    const m3X = mod3.position.x
    const m3Y = mod3.position.y
    const m3Z = mod3.position.z

    // 7a. MOD-03 W₁ (4 input neurons -> 16 hidden neurons)
    for (let i = 0; i < FFN_IO_COUNT; i++) {
      const y0 = m3Y + FFN_IO_Y[i]
      for (let h = 0; h < FFN_HID_COUNT; h++) {
        const hy = m3Y + FFN_HID_Y[h >> 2]
        const hz = m3Z + FFN_HID_Z[h & 3]
        const act = ffnHiddenAct[h] * (0.45 + 0.55 * (((i + h) % 3) / 2))
        _tmpCol.copy(colBlue).lerp(colCyan, act)
        _tmpCol.lerp(colDim, (1 - act) * 0.72)
        if (mod3Dim) _tmpCol.lerp(colDim, 0.8)

        wPos.setXYZ(wIdx, m3X + FFN_IN_X, y0, m3Z)
        wCol.setXYZ(wIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
        wIdx++
        wPos.setXYZ(wIdx, m3X + FFN_HID_X, hy, hz)
        wCol.setXYZ(wIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
        wIdx++
      }
    }

    // 7b. MOD-03 W₂ (16 hidden neurons -> 4 compressed output neurons)
    for (let h = 0; h < FFN_HID_COUNT; h++) {
      const hy = m3Y + FFN_HID_Y[h >> 2]
      const hz = m3Z + FFN_HID_Z[h & 3]
      for (let o = 0; o < FFN_IO_COUNT; o++) {
        const y1 = m3Y + FFN_IO_Y[o]
        const act = ffnHiddenAct[h] * (0.5 + 0.5 * (((o + h * 2) % 3) / 2))
        _tmpCol.copy(colCyan).lerp(colBlue, 1 - act * 0.65)
        _tmpCol.lerp(colDim, (1 - act) * 0.7)
        if (mod3Dim) _tmpCol.lerp(colDim, 0.8)

        wPos.setXYZ(wIdx, m3X + FFN_HID_X, hy, hz)
        wCol.setXYZ(wIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
        wIdx++
        wPos.setXYZ(wIdx, m3X + FFN_OUT_X, y1, m3Z)
        wCol.setXYZ(wIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
        wIdx++
      }
    }

    // 7c. MOD-04 Linear Projection Fan-Out (W_vocab rows -> 8 Softmax bars)
    const m4X = mod4.position.x
    const m4Y = mod4.position.y
    for (let r = 0; r < PROJ_Y.length; r++) {
      const py = m4Y + PROJ_Y[r]
      for (let b = 0; b < SOFTMAX_COUNT; b++) {
        const isWin = b === winBarIdx
        const bh = isWin ? winBarHeight : 0.22
        _tmpCol.copy(isWin ? colEmeraldBright : colBlue)
        if (!isWin) _tmpCol.lerp(colDim, 0.62)
        if (mod4Dim) _tmpCol.lerp(colDim, 0.8)

        wPos.setXYZ(wIdx, m4X + PROJ_X + 0.05, py, PROJ_Z[r])
        wCol.setXYZ(wIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
        wIdx++
        wPos.setXYZ(wIdx, m4X + SOFTMAX_X - 0.06, m4Y - 0.55 + bh * 0.5, SOFTMAX_BAR_Z[b])
        wCol.setXYZ(wIdx, _tmpCol.r, _tmpCol.g, _tmpCol.b)
        wIdx++
      }
    }

    wPos.needsUpdate = true
    wCol.needsUpdate = true

    // 8. Update Sinusoidal Positional Rings (MOD-01) + Add & Norm 1 & 2 Rings (10 instances, 1 DC)
    for (let t = 0; t < TOKEN_COUNT; t++) {
      const z = TOKEN_LANES_Z[t]
      const isActiveTok = t === activeQueryIdx
      for (let r = 0; r < RINGS_PER_TOKEN; r++) {
        const idx = t * RINGS_PER_TOKEN + r
        const phase = elapsed * 2.5 - t * 0.85 + r * 1.6
        const sinWave = Math.sin(phase)
        const ringY = mod1.position.y - 0.22 + r * 0.42 + sinWave * 0.055
        const sc = (0.82 + 0.14 * Math.cos(phase)) * (isActiveTok ? 1.12 : 0.94)

        _dummy.position.set(mod1.position.x + 0.02, ringY, z)
        _dummy.rotation.set(sinWave * 0.14, elapsed * 0.5 + t, 0)
        _dummy.scale.set(sc, sc, sc)
        _dummy.updateMatrix()
        tokenRingsMesh.setMatrixAt(idx, _dummy.matrix)

        _tmpCol.copy(colCyan).lerp(colBlue, r)
        if (isActiveTok) _tmpCol.lerp(colWhiteHi, 0.3)
        if (mod1Dim) _tmpCol.lerp(colDim, 0.78)
        tokenRingsMesh.setColorAt(idx, _tmpCol)
      }
    }

    // Ring 8: MOD-02 Add & Norm 1 summation ring
    const norm1Pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.2)
    _dummy.position.set(mod2.position.x + 0.86, mod2.position.y + 0.24, 0)
    _dummy.rotation.set(0, 0, Math.PI / 2)
    const norm1Sc = 1.2 + norm1Pulse * 0.15
    _dummy.scale.set(norm1Sc, norm1Sc, norm1Sc)
    _dummy.updateMatrix()
    tokenRingsMesh.setMatrixAt(POS_RING_COUNT, _dummy.matrix)
    _tmpCol.copy(colCyan).lerp(colWhiteHi, 0.32 * norm1Pulse)
    if (mod2Dim) _tmpCol.lerp(colDim, 0.78)
    tokenRingsMesh.setColorAt(POS_RING_COUNT, _tmpCol)

    // Ring 9: MOD-03 Add & Norm 2 summation ring
    const norm2Pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.2 + 1.1)
    _dummy.position.set(mod3.position.x + 0.68, mod3.position.y + 0.24, 0)
    _dummy.rotation.set(0, 0, Math.PI / 2)
    const norm2Sc = 1.2 + norm2Pulse * 0.15
    _dummy.scale.set(norm2Sc, norm2Sc, norm2Sc)
    _dummy.updateMatrix()
    tokenRingsMesh.setMatrixAt(POS_RING_COUNT + 1, _dummy.matrix)
    _tmpCol.copy(colCyan).lerp(colEmeraldBright, 0.42 * norm2Pulse)
    if (mod3Dim) _tmpCol.lerp(colDim, 0.78)
    tokenRingsMesh.setColorAt(POS_RING_COUNT + 1, _tmpCol)

    tokenRingsMesh.instanceMatrix.needsUpdate = true
    if (tokenRingsMesh.instanceColor) tokenRingsMesh.instanceColor.needsUpdate = true

    // 9. Update Bars, Matrices & Neural Nodes (178 instances, 1 DC)
    let bIdx = 0

    // 9a. MOD-01: 4 input token intake blocks ("¿Qué", "es", "un", "LLM?")
    for (let t = 0; t < TOKEN_COUNT; t++) {
      const slide = 0.5 + 0.5 * Math.sin(elapsed * 2.1 - t * 0.7)
      _dummy.position.set(
        mod1.position.x - 0.42 + slide * 0.1,
        mod1.position.y - 0.36,
        TOKEN_LANES_Z[t],
      )
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(0.2, 0.18, 0.18)
      _dummy.updateMatrix()
      barsMesh.setMatrixAt(bIdx, _dummy.matrix)
      _tmpCol.copy(t === activeQueryIdx ? colCyan : colBlue)
      if (mod1Dim) _tmpCol.lerp(colDim, 0.78)
      barsMesh.setColorAt(bIdx, _tmpCol)
      bIdx++
    }

    // 9b. MOD-01: 16 embedding vector column bars (4 tokens * 4 vector dims)
    for (let t = 0; t < TOKEN_COUNT; t++) {
      for (let d = 0; d < 4; d++) {
        const mag = 0.5 + 0.5 * Math.sin(elapsed * 2.6 + t * 1.1 + d * 1.35)
        const h = 0.13 + mag * 0.08
        _dummy.position.set(
          mod1.position.x + 0.02,
          mod1.position.y - 0.42 + d * 0.25,
          TOKEN_LANES_Z[t],
        )
        _dummy.rotation.set(0, 0, 0)
        _dummy.scale.set(0.11 + mag * 0.03, h, 0.12)
        _dummy.updateMatrix()
        barsMesh.setMatrixAt(bIdx, _dummy.matrix)
        _tmpCol.copy(colBlue).lerp(colCyan, d / 3)
        if (t === activeQueryIdx) _tmpCol.lerp(colWhiteHi, 0.22)
        if (mod1Dim) _tmpCol.lerp(colDim, 0.78)
        barsMesh.setColorAt(bIdx, _tmpCol)
        bIdx++
      }
    }

    // 9c. MOD-02: 4 Parallel Attention Heads * 3 Q/K/V Weight-Matrix Grids (3x3 = 108 cells)
    for (let h = 0; h < HEAD_COUNT; h++) {
      const hz = mod2.position.z + HEAD_Z[h]
      const headWeight = arcWeight[h * 4]
      for (let m = 0; m < 3; m++) {
        const mx = mod2.position.x + QKV_X[m]
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            const cellWave =
              0.5 + 0.5 * Math.sin(elapsed * 3.0 + h * 1.3 + m * 0.9 + r * 0.8 + c * 1.1)
            const intensity = clamp01(0.35 + cellWave * 0.45 + headWeight * 0.2)
            _dummy.position.set(
              mx + QKV_GRID_OFF_X[c],
              mod2.position.y - 0.05 + QKV_GRID_OFF_Y[r],
              hz,
            )
            _dummy.rotation.set(0, 0, 0)
            _dummy.scale.set(0.075, 0.145 * (0.65 + intensity * 0.4), 0.072)
            _dummy.updateMatrix()
            barsMesh.setMatrixAt(bIdx, _dummy.matrix)

            if (m === 0) _tmpCol.copy(colCyan)
            else if (m === 1) _tmpCol.copy(colAmber)
            else _tmpCol.copy(colBlue)

            _tmpCol.lerp(colWhiteHi, intensity * 0.28)
            if (mod2Dim) _tmpCol.lerp(colDim, 0.82)
            barsMesh.setColorAt(bIdx, _tmpCol)
            bIdx++
          }
        }
      }
    }

    // 9d. MOD-03: 4 FFN Input neurons (d_model)
    for (let i = 0; i < FFN_IO_COUNT; i++) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.0 - i * 0.7)
      _dummy.position.set(m3X + FFN_IN_X, m3Y + FFN_IO_Y[i], m3Z)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(0.09, 0.09 + pulse * 0.03, 0.16)
      _dummy.updateMatrix()
      barsMesh.setMatrixAt(bIdx, _dummy.matrix)
      _tmpCol.copy(colBlue).lerp(colCyan, pulse * 0.55)
      if (mod3Dim) _tmpCol.lerp(colDim, 0.8)
      barsMesh.setColorAt(bIdx, _tmpCol)
      bIdx++
    }

    // 9e. MOD-03: 16 FFN 4x Hidden Expansion Matrix neurons (GELU activated)
    for (let h = 0; h < FFN_HID_COUNT; h++) {
      const act = ffnHiddenAct[h]
      const sc = 0.085 + act * 0.045
      _dummy.position.set(m3X + FFN_HID_X, m3Y + FFN_HID_Y[h >> 2], m3Z + FFN_HID_Z[h & 3])
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(sc, sc * 1.18, sc)
      _dummy.updateMatrix()
      barsMesh.setMatrixAt(bIdx, _dummy.matrix)
      _tmpCol.copy(colBlue).lerp(colCyan, act * 0.85)
      if (act > 0.75) _tmpCol.lerp(colWhiteHi, 0.25)
      if (mod3Dim) _tmpCol.lerp(colDim, 0.8)
      barsMesh.setColorAt(bIdx, _tmpCol)
      bIdx++
    }

    // 9f. MOD-03: 4 FFN Compressed Output neurons (W₂ -> d_model)
    for (let o = 0; o < FFN_IO_COUNT; o++) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.0 - o * 0.7 + 1.2)
      _dummy.position.set(m3X + FFN_OUT_X, m3Y + FFN_IO_Y[o], m3Z)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(0.09, 0.09 + pulse * 0.03, 0.16)
      _dummy.updateMatrix()
      barsMesh.setMatrixAt(bIdx, _dummy.matrix)
      _tmpCol.copy(colCyan).lerp(colBlue, 0.45)
      if (mod3Dim) _tmpCol.lerp(colDim, 0.8)
      barsMesh.setColorAt(bIdx, _tmpCol)
      bIdx++
    }

    // 9g. MOD-04: 16 Linear Projection Matrix cells (W_vocab 4x4)
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const wCell = 0.5 + 0.5 * Math.sin(elapsed * 3.4 + r * 0.9 + c * 1.1)
        _dummy.position.set(m4X + PROJ_X, m4Y + PROJ_Y[r], PROJ_Z[c])
        _dummy.rotation.set(0, 0, 0)
        _dummy.scale.set(0.065, 0.14 * (0.7 + wCell * 0.35), 0.14 * (0.7 + wCell * 0.35))
        _dummy.updateMatrix()
        barsMesh.setMatrixAt(bIdx, _dummy.matrix)
        _tmpCol.copy(colBlue).lerp(colCyan, wCell * 0.65)
        if (mod4Dim) _tmpCol.lerp(colDim, 0.8)
        barsMesh.setColorAt(bIdx, _tmpCol)
        bIdx++
      }
    }

    // 9h. MOD-04: 8 competing Vocabulary Softmax probability bars (winner surges tall emerald/cyan!)
    for (let i = 0; i < SOFTMAX_COUNT; i++) {
      const isWinner = i === winBarIdx
      const osc = 0.5 + 0.5 * Math.sin(elapsed * 4.0 + i * 1.5)
      const h = isWinner
        ? winBarHeight
        : 0.12 + osc * 0.26 * (1 - lockCurve * 0.48)

      _dummy.position.set(m4X + SOFTMAX_X, m4Y - 0.55 + h * 0.5, SOFTMAX_BAR_Z[i])
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(0.14, h, 0.085)
      _dummy.updateMatrix()
      barsMesh.setMatrixAt(bIdx, _dummy.matrix)

      if (isWinner) {
        _tmpCol.copy(colCyan).lerp(colEmeraldBright, lockCurve)
      } else {
        _tmpCol.copy(colBlue).lerp(colCyan, osc * 0.4)
      }
      if (mod4Dim) _tmpCol.lerp(colDim, 0.8)
      barsMesh.setColorAt(bIdx, _tmpCol)
      bIdx++
    }

    // 9i. MOD-05: 2 tiny floating autoregressive feedback pulse emitters (no frame/stand)
    const landFlash = isGenerating ? smoothstep(0.76, 0.84, stepPhase) * (1 - smoothstep(0.84, 1.0, stepPhase)) : 0
    for (let k = 0; k < 2; k++) {
      const sc = 0.055 + landFlash * 0.04
      _dummy.position.set(
        _retP0.x + k * 0.22,
        _retP0.y + 0.04,
        _retP0.z,
      )
      _dummy.rotation.set(0, TEXT_PIVOT_YAW, 0)
      _dummy.scale.set(sc * 2.2, sc * 0.55, sc * 0.55)
      _dummy.updateMatrix()
      barsMesh.setMatrixAt(bIdx, _dummy.matrix)
      _tmpCol.copy(colEmerald).lerp(colEmeraldBright, 0.5 + landFlash * 0.5)
      if (mod5Dim) _tmpCol.lerp(colDim, 0.8)
      barsMesh.setColorAt(bIdx, _tmpCol)
      bIdx++
    }

    barsMesh.instanceMatrix.needsUpdate = true
    if (barsMesh.instanceColor) barsMesh.instanceColor.needsUpdate = true

    // 10. Update Traveling Signal, Attention, Residual, Flying Wake & Return Pulses (100 instances, 1 DC)
    // 10a. 12 Input -> Attention token packets (MOD-01 -> MOD-02)
    for (let i = 0; i < INPUT_PKT_COUNT; i++) {
      const lane = i % TOKEN_COUNT
      const slotIdx = Math.floor(i / TOKEN_COUNT)
      const u = (elapsed * 0.55 + slotIdx / 3 + lane * 0.14) % 1
      const x0 = mod1.position.x - 0.62
      const x1 = mod2.position.x - 0.78
      _dummy.position.set(x0 + (x1 - x0) * u, railY + 0.02, TOKEN_LANES_Z[lane])
      _dummy.rotation.set(elapsed * 2 + i, elapsed * 1.5, 0)
      const sc = lane === activeQueryIdx ? 1.04 : 0.76
      _dummy.scale.set(sc, sc, sc)
      _dummy.updateMatrix()
      packetsMesh.setMatrixAt(INPUT_PKT_START + i, _dummy.matrix)

      _tmpCol.copy(lane === activeQueryIdx ? colCyan : colBlue)
      if (hasFocus && !mod1Focus && !mod2Focus) _tmpCol.lerp(colDim, 0.78)
      packetsMesh.setColorAt(INPUT_PKT_START + i, _tmpCol)
    }

    // 10b. 32 Multi-Head Attention Arc Pulses (16 arcs * 2)
    for (let i = 0; i < ATTN_PKT_COUNT; i++) {
      const a = i % ATTENTION_ARC_COUNT
      const half = i >= ATTENTION_ARC_COUNT ? 0.5 : 0
      const w = arcWeight[a]
      const u = (elapsed * (0.72 + w * 0.34) + half + a * 0.13) % 1
      evalQuadBezier(arcStart[a], arcCtrl[a], arcEnd[a], u, _ptA)

      const sc = (0.48 + w * 0.58) * (mod2Dim ? 0.62 : 1.0)
      _dummy.position.copy(_ptA)
      _dummy.rotation.set(elapsed * 3, elapsed * 2 + a, 0)
      _dummy.scale.set(sc, sc, sc)
      _dummy.updateMatrix()
      packetsMesh.setMatrixAt(ATTN_PKT_START + i, _dummy.matrix)

      if (a % 4 < 2) _tmpCol.copy(colCyan).lerp(colAmber, u)
      else _tmpCol.copy(colAmber).lerp(colBlue, u)
      _tmpCol.lerp(colWhiteHi, w * 0.3)
      if (mod2Dim) _tmpCol.lerp(colDim, 0.82)
      packetsMesh.setColorAt(ATTN_PKT_START + i, _tmpCol)
    }

    // 10c. 8 Add & Norm 1 Residual Skip Packets arching over MOD-02
    _p0.set(mod2.position.x - 0.86, mod2.position.y + 0.08, 0)
    _p1.set(mod2.position.x - 0.74, mod2.position.y + 1.14, 0)
    _p2.set(mod2.position.x + 0.74, mod2.position.y + 1.14, 0)
    _p3.set(mod2.position.x + 0.86, mod2.position.y + 0.24, 0)
    for (let i = 0; i < RES1_PKT_COUNT; i++) {
      const u = (elapsed * 0.56 + i / RES1_PKT_COUNT) % 1
      evalCubicBezier(_p0, _p1, _p2, _p3, u, _ptA)
      _dummy.position.copy(_ptA)
      _dummy.rotation.set(elapsed * 2.5, u * Math.PI, 0)
      const sc = mod2Focus ? 1.15 : 0.92
      _dummy.scale.set(sc, sc, sc)
      _dummy.updateMatrix()
      packetsMesh.setMatrixAt(RES1_PKT_START + i, _dummy.matrix)

      _tmpCol.copy(colCyan).lerp(colWhiteHi, 0.45)
      if (mod2Dim) _tmpCol.lerp(colDim, 0.82)
      packetsMesh.setColorAt(RES1_PKT_START + i, _tmpCol)
    }

    // 10d. 16 FFN Neural Flow Packets (W₁ -> GELU -> W₂ through MOD-03)
    for (let i = 0; i < FFN_PKT_COUNT; i++) {
      const u = (elapsed * 0.58 + i / FFN_PKT_COUNT) % 1
      const inIdx = i % FFN_IO_COUNT
      const hidIdx = i % FFN_HID_COUNT
      const outIdx = (i + 1) % FFN_IO_COUNT
      if (u < 0.5) {
        const k = u * 2
        _ptA.set(
          m3X + FFN_IN_X + (FFN_HID_X - FFN_IN_X) * k,
          m3Y + FFN_IO_Y[inIdx] + (FFN_HID_Y[hidIdx >> 2] - FFN_IO_Y[inIdx]) * k,
          m3Z + FFN_HID_Z[hidIdx & 3] * k,
        )
      } else {
        const k = (u - 0.5) * 2
        _ptA.set(
          m3X + FFN_HID_X + (FFN_OUT_X - FFN_HID_X) * k,
          m3Y + FFN_HID_Y[hidIdx >> 2] + (FFN_IO_Y[outIdx] - FFN_HID_Y[hidIdx >> 2]) * k,
          m3Z + FFN_HID_Z[hidIdx & 3] * (1 - k),
        )
      }
      _dummy.position.copy(_ptA)
      _dummy.rotation.set(elapsed * 2.4, i, 0)
      const sc = 0.72 + ffnHiddenAct[hidIdx] * 0.38
      _dummy.scale.set(sc, sc, sc)
      _dummy.updateMatrix()
      packetsMesh.setMatrixAt(FFN_PKT_START + i, _dummy.matrix)

      _tmpCol.copy(colBlue).lerp(colCyan, ffnHiddenAct[hidIdx])
      if (mod3Dim) _tmpCol.lerp(colDim, 0.82)
      packetsMesh.setColorAt(FFN_PKT_START + i, _tmpCol)
    }

    // 10e. 8 Add & Norm 2 Residual Skip Packets arching over MOD-03
    _p0.set(mod3.position.x - 0.68, mod3.position.y + 0.08, 0)
    _p1.set(mod3.position.x - 0.56, mod3.position.y + 1.14, 0)
    _p2.set(mod3.position.x + 0.56, mod3.position.y + 1.14, 0)
    _p3.set(mod3.position.x + 0.68, mod3.position.y + 0.24, 0)
    for (let i = 0; i < RES2_PKT_COUNT; i++) {
      const u = (elapsed * 0.56 + 0.25 + i / RES2_PKT_COUNT) % 1
      evalCubicBezier(_p0, _p1, _p2, _p3, u, _ptA)
      _dummy.position.copy(_ptA)
      _dummy.rotation.set(elapsed * 2.5, u * Math.PI, 0)
      const sc = mod3Focus ? 1.15 : 0.92
      _dummy.scale.set(sc, sc, sc)
      _dummy.updateMatrix()
      packetsMesh.setMatrixAt(RES2_PKT_START + i, _dummy.matrix)

      _tmpCol.copy(colCyan).lerp(colWhiteHi, 0.45)
      if (mod3Dim) _tmpCol.lerp(colDim, 0.82)
      packetsMesh.setColorAt(RES2_PKT_START + i, _tmpCol)
    }

    // 10f. 8 Flying-Word Wake Spark Pulses trailing behind the soaring word (MOD-04 -> MOD-05)
    for (let i = 0; i < FLY_PKT_COUNT; i++) {
      const lag = (i + 1) * 0.055
      const u = clamp01(flightEase - lag)
      evalCubicBezier(_flyP0, _flyP1, _flyP2, _flyP3, u, _ptA)
      const visibleFade = isGenerating
        ? smoothstep(0.08, 0.18, stepPhase) * (1 - smoothstep(0.78, 0.92, stepPhase))
        : 0
      const sc = visibleFade * (1.0 - i / (FLY_PKT_COUNT + 1)) * 0.95
      _dummy.position.copy(_ptA)
      _dummy.rotation.set(elapsed * 3.5 + i, elapsed * 2.2, 0)
      _dummy.scale.set(sc, sc, sc)
      _dummy.updateMatrix()
      packetsMesh.setMatrixAt(FLY_PKT_START + i, _dummy.matrix)

      _tmpCol.copy(colEmeraldBright).lerp(colCyan, i / FLY_PKT_COUNT)
      if (hasFocus && !mod4Focus && !mod5Focus) _tmpCol.lerp(colDim, 0.8)
      packetsMesh.setColorAt(FLY_PKT_START + i, _tmpCol)
    }

    // 10g. 16 Autoregressive Return Conduit Pulses (MOD-05 -> MOD-01)
    for (let i = 0; i < RET_PKT_COUNT; i++) {
      const u = (elapsed * 0.44 + i / RET_PKT_COUNT) % 1
      evalCubicBezier(_retP0, _retP1, _retP2, _retP3, u, _ptA)
      _dummy.position.copy(_ptA)
      _dummy.rotation.set(elapsed * 2.4, elapsed * 1.8, 0)
      const surge = i === 0 ? 1 + landFlash * 0.45 : 1
      const sc = (mod5Focus || mod1Focus ? 1.12 : 0.92) * surge
      _dummy.scale.set(sc, sc, sc)
      _dummy.updateMatrix()
      packetsMesh.setMatrixAt(RET_PKT_START + i, _dummy.matrix)

      _tmpCol2.copy(colEmeraldBright).lerp(colCyan, smoothstep(0.62, 1.0, u))
      if (hasFocus && !mod5Focus && !mod1Focus) _tmpCol2.lerp(colDim, 0.8)
      packetsMesh.setColorAt(RET_PKT_START + i, _tmpCol2)
    }

    packetsMesh.instanceMatrix.needsUpdate = true
    if (packetsMesh.instanceColor) packetsMesh.instanceColor.needsUpdate = true

    // 11. Update per-module causal pulse map
    _pulseMap['token-positional-embedding'] = 0.22 + 0.14 * Math.sin(elapsed * 2.6)
    _pulseMap['multi-head-attention'] = 0.26 + 0.16 * norm1Pulse
    _pulseMap['ffn-residual-block'] = 0.24 + 0.16 * norm2Pulse
    _pulseMap['logits-softmax-head'] = 0.18 + 0.28 * lockCurve
    _pulseMap['autoregressive-text-screen'] = 0.2 + 0.3 * landFlash
  }

  // Initial synchronous layout & canvas texture render before first WebGL frame
  update({ dt: 0, elapsed: 0, explode: 0, speed: 1, paused: false, activeModuleId: null, theme })

  const dispose = () => {
    headPlatesMesh.dispose()
    tokenRingsMesh.dispose()
    barsMesh.dispose()
    packetsMesh.dispose()
    for (let i = 0; i < createdTextures.length; i++) {
      createdTextures[i].dispose()
    }
    createdTextures.length = 0
  }

  return {
    setTheme,
    update,
    dispose,
  }
}
