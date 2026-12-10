import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  applyThemeToHierarchy,
  createDatumPlane,
  createDualShell,
  createRegistrationGuides,
  disposeSceneResources,
  getPalette,
  updateModulesHighlight,
} from '../threeUtils.js'

export const MODEL_META = {
  id: 'rnn-sequence',
  index: '/03',
  title: 'LSTM · Generador de Fármacos ChEMBL (SMILES + 3D)',
  subtitle:
    'Maquinaria LSTM de precisión: entrada x_t, válvulas ópticas f_t · i_t · o_t, autopista de vidrio c_t, bucle recurrente h_t y letras SMILES volando individualmente para ensamblar 5 fármacos ChEMBL en 3D.',
  domain: 'Secuencias y Química Generativa',
  placement: 'Arquitecturas /03 / LSTM · ChEMBL 3D',
  description:
    'Celda LSTM autoregresiva esculpida como instrumento óptico: los tokens x_t atraviesan tres compuertas (f_t, i_t, o_t) enlazadas a la autopista de vidrio c_t y al bucle h_t, liberando cada carácter SMILES en vuelo libre hacia una lista flotante de 5 fármacos ChEMBL mientras su conformación CPK 3D se ensambla átomo por átomo.',
  camera: {
    position: [9.31, 4.88, 11.88],
    target: [0.1, 0.18, 0.0],
    fov: 27,
  },
  modules: [
    {
      id: 'token-embedding-encoder',
      code: 'MOD-01',
      shortTitle: 'Entrada x_t',
      title: 'Inyector Secuencial de Tokens (x_t)',
      role: 'Introduce cada símbolo SMILES paso a paso (t-2, t-1, t) convirtiéndolo en un vector denso x_t sobre un riel óptico de precisión.',
      importance:
        'La LSTM lee la molécula en orden estricto para respetar valencias, ramificaciones y cierres de anillo aromático.',
      mechanism: 'x_t = E[w_t] ∈ ℝ^d · flujo secuencial t-2 → t-1 → t',
      metric: 'Entrada x_t · 64-d emb',
    },
    {
      id: 'lstm-gates-chamber',
      code: 'MOD-02',
      shortTitle: 'Compuertas',
      title: 'Válvulas Ópticas de Control (f_t · i_t · o_t)',
      role: 'Tres cámaras cilíndricas de vidrio con pistones luminosos que regulan qué olvidar (f_t), qué nueva subestructura guardar (i_t) y qué emitir (o_t).',
      importance:
        'Modulan dinámicamente la memoria en cada paso para coordinar grupos carbonilo, enlaces dobles y heterociclos sin perder coherencia química.',
      mechanism: 'f_t = σ(W_f[h,x]) · i_t = σ(W_i[h,x]) · o_t = σ(W_o[h,x])',
      metric: '3 válvulas · σ / tanh',
    },
    {
      id: 'cell-state-highway',
      code: 'MOD-03',
      shortTitle: 'Memoria c_t',
      title: 'Autopista de Vidrio de Memoria Larga (c_t)',
      role: 'Conducto superior transparente donde cápsulas cian transportan memoria de largo plazo casi sin atenuación a lo largo de toda la secuencia.',
      importance:
        'Resuelve el desvanecimiento del gradiente y permite recordar anillos abiertos ("1", "2") decenas de caracteres después para cerrarlos.',
      mechanism: 'c_t = f_t ⊙ c_{t-1} + i_t ⊙ c̃_t (ruta aditiva limpia)',
      metric: 'Memoria c_t · Largo plazo',
    },
    {
      id: 'recurrent-hidden-loop',
      code: 'MOD-04',
      shortTitle: 'Bucle h_t',
      title: 'Bucle Recurrente de Estado Oculto (h_t → h_{t+1})',
      role: 'Tubo curvo de retorno que realimenta el estado oculto h_t hacia la entrada de las compuertas cada vez que se libera un nuevo carácter.',
      importance:
        'Cierra el ciclo autoregresivo: cada símbolo SMILES emitido actualiza de inmediato la distribución del siguiente átomo o enlace.',
      mechanism: 'h_t = o_t ⊙ tanh(c_t) · realimentación h_t → h_{t+1}',
      metric: 'Bucle h_t · Autoregresivo',
    },
    {
      id: 'typewriter-text-output',
      code: 'MOD-05',
      shortTitle: 'ChEMBL + 3D',
      title: 'Lista ChEMBL Flotante y Ensamblaje Molecular 3D',
      role: 'Recibe cada carácter SMILES en vuelo libre desde la LSTM para construir 5 fármacos reales de ChEMBL mientras ensambla en vivo su modelo CPK 3D.',
      importance:
        'Conecta la sintaxis secuencial con la química tridimensional: cada letra C, O o N aterriza en la lista y hace brotar su esfera atómica y enlaces covalentes.',
      mechanism: 'P(w_{t+1}|h_t) = Softmax(W_y h_t) → letras en vuelo + CPK 3D',
      metric: '5 ChEMBL · MMFF94 3D',
    },
  ],
}

// Local X coordinates for the 3 sculptural optical valve towers inside MOD-02
const GATE_LOCAL_X = [-0.94, 0.0, 0.94]

// ---------------------------------------------------------------------------
// 5 Real ChEMBL Drugs with RDKit ETKDGv3 + MMFF94-Optimized 3D Coordinates
// Exact SMILES character indices (`ci`) & ring-closure triggers for live sync.
// ---------------------------------------------------------------------------
const RAW_MOLECULES = [
  {
    chemblId: 'CHEMBL25',
    name: 'Aspirina',
    smiles: 'CC(=O)Oc1ccccc1C(=O)O',
    targetRadius: 0.9,
    atoms: [
      { el: 'C', ci: 0, p: [-3.483, -0.69, -0.215] },
      { el: 'C', ci: 1, p: [-2.072, -0.722, 0.293] },
      { el: 'O', ci: 4, p: [-1.763, -0.775, 1.476] },
      { el: 'O', ci: 6, p: [-1.203, -0.707, -0.792] },
      { el: 'C', ci: 7, p: [0.139, -0.643, -0.405] },
      { el: 'C', ci: 9, p: [0.854, -1.846, -0.411] },
      { el: 'C', ci: 10, p: [2.203, -1.847, -0.063] },
      { el: 'C', ci: 11, p: [2.836, -0.652, 0.277] },
      { el: 'C', ci: 12, p: [2.123, 0.551, 0.264] },
      { el: 'C', ci: 13, p: [0.763, 0.571, -0.086] },
      { el: 'C', ci: 15, p: [0.006, 1.85, -0.13] },
      { el: 'O', ci: 18, p: [-1.145, 2.01, -0.492] },
      { el: 'O', ci: 20, p: [0.742, 2.9, 0.285] },
    ],
    bonds: [
      [0, 1, 1],
      [1, 2, 2],
      [1, 3, 1],
      [3, 4, 1],
      [4, 5, 2],
      [5, 6, 1],
      [6, 7, 2],
      [7, 8, 1],
      [8, 9, 2],
      [9, 10, 1],
      [10, 11, 2],
      [10, 12, 1],
      [9, 4, 1, 14],
    ],
  },
  {
    chemblId: 'CHEMBL112',
    name: 'Paracetamol',
    smiles: 'CC(=O)Nc1ccc(O)cc1',
    targetRadius: 0.88,
    atoms: [
      { el: 'C', ci: 0, p: [-3.986, -0.565, 0.005] },
      { el: 'C', ci: 1, p: [-2.667, 0.168, 0.004] },
      { el: 'O', ci: 4, p: [-2.633, 1.393, -0.021] },
      { el: 'N', ci: 6, p: [-1.589, -0.698, 0.006] },
      { el: 'C', ci: 7, p: [-0.218, -0.364, 0.003] },
      { el: 'C', ci: 9, p: [0.267, 0.945, 0.011] },
      { el: 'C', ci: 10, p: [1.644, 1.19, 0.009] },
      { el: 'C', ci: 11, p: [2.537, 0.127, -0.001] },
      { el: 'O', ci: 13, p: [3.869, 0.413, -0.003] },
      { el: 'C', ci: 15, p: [2.076, -1.183, -0.008] },
      { el: 'C', ci: 16, p: [0.699, -1.426, -0.006] },
    ],
    bonds: [
      [0, 1, 1],
      [1, 2, 2],
      [1, 3, 1],
      [3, 4, 1],
      [4, 5, 2],
      [5, 6, 1],
      [6, 7, 2],
      [7, 8, 1],
      [7, 9, 1],
      [9, 10, 2],
      [10, 4, 1, 17],
    ],
  },
  {
    chemblId: 'CHEMBL113',
    name: 'Cafeína',
    smiles: 'Cn1c(=O)c2c(ncn2C)n(C)c1=O',
    targetRadius: 0.88,
    atoms: [
      { el: 'C', ci: 0, p: [-2.338, 2.124, 0.0] },
      { el: 'N', ci: 1, p: [-1.358, 1.056, 0.0] },
      { el: 'C', ci: 3, p: [-0.004, 1.404, 0.0] },
      { el: 'O', ci: 6, p: [0.417, 2.557, 0.0] },
      { el: 'C', ci: 8, p: [0.855, 0.272, 0.0] },
      { el: 'C', ci: 10, p: [0.399, -1.011, 0.0] },
      { el: 'N', ci: 12, p: [1.419, -1.914, 0.0] },
      { el: 'C', ci: 13, p: [2.511, -1.176, 0.0] },
      { el: 'N', ci: 14, p: [2.216, 0.162, 0.0] },
      { el: 'C', ci: 16, p: [3.168, 1.243, 0.0] },
      { el: 'N', ci: 18, p: [-0.943, -1.303, 0.0] },
      { el: 'C', ci: 20, p: [-1.387, -2.685, 0.0] },
      { el: 'C', ci: 22, p: [-1.869, -0.259, 0.0] },
      { el: 'O', ci: 25, p: [-3.086, -0.467, 0.0] },
    ],
    bonds: [
      [0, 1, 1],
      [1, 2, 1],
      [2, 3, 2],
      [2, 4, 1],
      [4, 5, 2],
      [5, 6, 1],
      [6, 7, 2],
      [7, 8, 1],
      [8, 9, 1],
      [5, 10, 1],
      [10, 11, 1],
      [10, 12, 1],
      [12, 13, 2],
      [12, 1, 1, 23],
      [8, 4, 1, 15],
    ],
  },
  {
    chemblId: 'CHEMBL521',
    name: 'Ibuprofeno',
    smiles: 'CC(C)Cc1ccc(C(C)C(=O)O)cc1',
    targetRadius: 0.92,
    atoms: [
      { el: 'C', ci: 0, p: [-3.901, -1.552, -0.185] },
      { el: 'C', ci: 1, p: [-3.96, -0.024, -0.267] },
      { el: 'C', ci: 3, p: [-5.378, 0.455, 0.055] },
      { el: 'C', ci: 5, p: [-2.954, 0.645, 0.689] },
      { el: 'C', ci: 6, p: [-1.509, 0.405, 0.32] },
      { el: 'C', ci: 8, p: [-0.711, -0.454, 1.083] },
      { el: 'C', ci: 9, p: [0.624, -0.679, 0.738] },
      { el: 'C', ci: 10, p: [1.191, -0.051, -0.381] },
      { el: 'C', ci: 12, p: [2.641, -0.277, -0.768] },
      { el: 'C', ci: 14, p: [2.96, -1.753, -1.019] },
      { el: 'C', ci: 16, p: [3.592, 0.361, 0.228] },
      { el: 'O', ci: 19, p: [3.982, 1.519, 0.203] },
      { el: 'O', ci: 21, p: [3.978, -0.451, 1.234] },
      { el: 'C', ci: 23, p: [0.39, 0.816, -1.138] },
      { el: 'C', ci: 24, p: [-0.945, 1.039, -0.793] },
    ],
    bonds: [
      [0, 1, 1],
      [1, 2, 1],
      [1, 3, 1],
      [3, 4, 1],
      [4, 5, 2],
      [5, 6, 1],
      [6, 7, 2],
      [7, 8, 1],
      [8, 9, 1],
      [8, 10, 1],
      [10, 11, 2],
      [10, 12, 1],
      [7, 13, 1],
      [13, 14, 2],
      [14, 4, 1, 25],
    ],
  },
  {
    chemblId: 'CHEMBL64',
    name: 'Isoniazida',
    smiles: 'NNC(=O)c1ccncc1',
    targetRadius: 0.84,
    atoms: [
      { el: 'N', ci: 0, p: [-3.576, 0.572, 0.252] },
      { el: 'N', ci: 1, p: [-2.177, 0.765, 0.197] },
      { el: 'C', ci: 2, p: [-1.363, -0.32, -0.112] },
      { el: 'O', ci: 5, p: [-1.808, -1.429, -0.397] },
      { el: 'C', ci: 7, p: [0.104, -0.092, -0.046] },
      { el: 'C', ci: 9, p: [0.932, -1.193, 0.18] },
      { el: 'C', ci: 10, p: [2.296, -0.98, 0.237] },
      { el: 'N', ci: 11, p: [2.87, 0.231, 0.08] },
      { el: 'C', ci: 12, p: [2.049, 1.276, -0.158] },
      { el: 'C', ci: 13, p: [0.671, 1.17, -0.232] },
    ],
    bonds: [
      [0, 1, 1],
      [1, 2, 1],
      [2, 3, 2],
      [2, 4, 1],
      [4, 5, 2],
      [5, 6, 1],
      [6, 7, 2],
      [7, 8, 1],
      [8, 9, 2],
      [9, 4, 1, 14],
    ],
  },
]

// Typing & Molecule Assembly Schedule (precomputed, zero per-frame allocations)
const CHAR_DURATION = 0.26 // comfortable pace to watch each individual flying letter land
const HOLD_DURATION = 2.0 // admire completed rotating CPK drug before next ChEMBL line starts
const END_CYCLE_PAUSE = 1.4

const MOL_SCHEDULE = []
let TOTAL_CYCLE_DURATION = 0
for (let i = 0; i < RAW_MOLECULES.length; i++) {
  const typeDur = RAW_MOLECULES[i].smiles.length * CHAR_DURATION
  const startTime = TOTAL_CYCLE_DURATION
  const endTypeTime = startTime + typeDur
  const endHoldTime = endTypeTime + HOLD_DURATION
  MOL_SCHEDULE.push({
    startTime,
    endTypeTime,
    endHoldTime,
    typeDur,
  })
  TOTAL_CYCLE_DURATION = endHoldTime
}
TOTAL_CYCLE_DURATION += END_CYCLE_PAUSE

// Start initial frame mid-Paracetamol (mol #2) with Aspirina completed above,
// a crystal-clear individual letter in flight, and Paracetamol assembling in 3D!
const INITIAL_TIME_OFFSET = MOL_SCHEDULE[1].startTime + 11.55 * CHAR_DURATION

// Floating SMILES list canvas & plane dimensions (EXACT 10:7 aspect ratio — zero distortion!)
const LIST_CANVAS_W = 1280
const LIST_CANVAS_H = 896
const LIST_PLANE_W = 3.5
const LIST_PLANE_H = 2.45
const LIST_ROW_START_Y = 170
const LIST_ROW_STEP_Y = 148
const LIST_SMILES_Y_OFFSET = 22
const LIST_TEXT_X = 68

// CPK InstancedMesh capacities (max 15 atoms & 19 bond cylinders across the 5 ChEMBL drugs)
const MAX_ATOMS = 16
const MAX_BOND_CYLS = 24

// Unified Flow Packets InstancedMesh allocation (1 DC total — machinery internals + tiny subtle synth sparks)
const INPUT_TOKEN_COUNT = 6 // amber x_t blocks gliding MOD-01 -> MOD-02
const GATE_LIFT_COUNT = 9 // vertical pulses between valves & c_t highway (3 per valve)
const HIGHWAY_CAPSULE_COUNT = 12 // cyan c_t memory capsules gliding inside glass tube
const LOOP_PACKET_COUNT = 14 // electric-blue h_t packets sweeping MOD-04 return loop
const SYNTH_SPARK_COUNT = 3 // delicate sparks linking cursor -> newly spawned CPK atom
const TOTAL_PACKETS =
  INPUT_TOKEN_COUNT +
  GATE_LIFT_COUNT +
  HIGHWAY_CAPSULE_COUNT +
  LOOP_PACKET_COUNT +
  SYNTH_SPARK_COUNT // 44

// Dynamic conduit line segments ONLY between LSTM machinery modules (NO solid jet beam to text!)
const SEG_IN_TO_GATE = 10
const SEG_GATE_TO_HIGHWAY = 3 * 6 // 18
const SEG_OUT_TO_LOOP = 10
const SEG_LOOP_TO_GATE = 10
const TOTAL_CONDUIT_SEGS =
  SEG_IN_TO_GATE + SEG_GATE_TO_HIGHWAY + SEG_OUT_TO_LOOP + SEG_LOOP_TO_GATE // 48

function wrapUnit(val) {
  return ((val % 1) + 1) % 1
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function mergeParts(parts) {
  const normalized = []
  for (let i = 0; i < parts.length; i++) {
    const src = parts[i]
    const g = src.index ? src.toNonIndexed() : src.clone()
    src.dispose()
    normalized.push(g)
  }
  const merged = mergeGeometries(normalized, false)
  for (let i = 0; i < normalized.length; i++) {
    normalized[i].dispose()
  }
  if (!merged) {
    throw new Error('modelRnn: mergeGeometries failed while building module geometry')
  }
  return merged
}

/**
 * Helper to create a safe high-DPI CanvasTexture (returns null in headless Node environments).
 */
function createSafeCanvas(THREE, width, height) {
  if (typeof document === 'undefined') {
    return { canvas: null, ctx: null, texture: null }
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { canvas, ctx, texture }
}

/**
 * Draws a sleek frameless Swiss architectural label with crisp typography and exact aspect ratio.
 */
function drawFramelessLabel(ctx, w, h, { title, subtitle, accentHex, isDark }) {
  if (!ctx) return
  ctx.clearRect(0, 0, w, h)

  const fg = isDark ? '#f8fafc' : '#0f172a'
  const subFg = isDark ? '#94a3b8' : '#475569'

  ctx.save()
  ctx.shadowColor = isDark ? 'rgba(2, 6, 23, 0.88)' : 'rgba(255, 255, 255, 0.94)'
  ctx.shadowBlur = 10

  // Precision left accent bar
  ctx.fillStyle = accentHex
  ctx.fillRect(14, h * 0.18, 8, h * 0.64)

  // Thin crisp underline rule
  ctx.fillStyle = accentHex
  ctx.globalAlpha = isDark ? 0.58 : 0.48
  ctx.fillRect(34, h * 0.88, w * 0.68, 3)
  ctx.globalAlpha = 1

  ctx.fillStyle = fg
  ctx.font = subtitle
    ? '700 42px ui-monospace, SFMono-Regular, Menlo, monospace'
    : '700 36px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(title, 36, subtitle ? h * 0.36 : h * 0.48)

  if (subtitle) {
    ctx.fillStyle = subFg
    ctx.font = '600 26px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText(subtitle, 36, h * 0.7)
  }
  ctx.restore()
}

/**
 * Draws the 3 sleek frameless valve headers atlas (960x240 -> 3 slices of 320x240 = exact 4:3).
 */
function drawGateHeadersAtlas(ctx, w, h, isDark) {
  if (!ctx) return
  ctx.clearRect(0, 0, w, h)
  const cols = [
    { top: 'OLVIDO', sym: 'f_t', color: '#f43f5e' },
    { top: 'ENTRADA', sym: 'i_t', color: '#f59e0b' },
    { top: 'SALIDA', sym: 'o_t', color: '#0ea5e9' },
  ]
  const segW = w / 3
  const fg = isDark ? '#f8fafc' : '#0f172a'

  ctx.save()
  ctx.shadowColor = isDark ? 'rgba(2, 6, 23, 0.9)' : 'rgba(255, 255, 255, 0.95)'
  ctx.shadowBlur = 10

  for (let i = 0; i < 3; i++) {
    const cx = i * segW + segW * 0.5
    const c = cols[i]

    ctx.fillStyle = c.color
    ctx.font = '800 36px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(c.top, cx, h * 0.28)

    ctx.fillStyle = fg
    ctx.font = '800 66px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText(c.sym, cx, h * 0.67)

    ctx.fillStyle = c.color
    ctx.fillRect(cx - 76, h * 0.9, 152, 7)
  }
  ctx.restore()
}

/**
 * Draws a single crisp glowing floating 3D SMILES character tile (256x256, 1:1 frameless).
 * Redrawn ONLY when the flying character or theme changes.
 */
function drawFlyingLetterTile(ctx, w, h, { ch, isDark }) {
  if (!ctx) return
  ctx.clearRect(0, 0, w, h)
  if (!ch) return

  let fg = isDark ? '#ecfdf5' : '#064e3b'
  let glow = isDark ? 'rgba(52, 211, 153, 0.95)' : 'rgba(16, 185, 129, 0.55)'
  let halo = isDark ? 'rgba(52, 211, 153, 0.26)' : 'rgba(16, 185, 129, 0.16)'

  if (ch === 'O' || ch === 'o') {
    fg = isDark ? '#fda4af' : '#dc2626'
    glow = isDark ? 'rgba(244, 63, 94, 0.95)' : 'rgba(220, 38, 38, 0.45)'
    halo = isDark ? 'rgba(244, 63, 94, 0.28)' : 'rgba(239, 68, 68, 0.16)'
  } else if (ch === 'N' || ch === 'n') {
    fg = isDark ? '#93c5fd' : '#2563eb'
    glow = isDark ? 'rgba(59, 130, 246, 0.95)' : 'rgba(37, 99, 235, 0.45)'
    halo = isDark ? 'rgba(59, 130, 246, 0.28)' : 'rgba(59, 130, 246, 0.16)'
  } else if (ch === 'C' || ch === 'c') {
    fg = isDark ? '#ffffff' : '#0f172a'
    glow = isDark ? 'rgba(52, 211, 153, 0.92)' : 'rgba(5, 150, 105, 0.4)'
    halo = isDark ? 'rgba(52, 211, 153, 0.24)' : 'rgba(16, 185, 129, 0.14)'
  } else {
    fg = isDark ? '#34d399' : '#059669'
  }

  ctx.save()
  // Soft radial light aura behind the floating letter (zero box/frame!)
  const radGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 14, w * 0.5, h * 0.5, w * 0.44)
  radGrad.addColorStop(0, halo)
  radGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = radGrad
  ctx.fillRect(0, 0, w, h)

  ctx.shadowColor = glow
  ctx.shadowBlur = isDark ? 26 : 10
  ctx.fillStyle = fg
  ctx.font = '800 154px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(ch, w * 0.5, h * 0.53)
  ctx.restore()
}

/**
 * Draws the large, razor-sharp, completely FRAMELESS transparent floating list of 5 ChEMBL drugs.
 * ZERO monitor box, ZERO background rectangle — pure glowing monospace typography in 3D space.
 * Redrawn ONLY when a new character lands, a molecule finishes, or the theme changes.
 */
function drawFloatingSmilesList(
  ctx,
  w,
  h,
  { activeMolIdx, visibleChars, isCompleted, isDark, charAdvance },
) {
  if (!ctx) return
  ctx.clearRect(0, 0, w, h)

  const headerCol = isDark ? '#34d399' : '#047857'
  const activeMetaCol = isDark ? '#6ee7b7' : '#047857'
  const doneMetaCol = isDark ? 'rgba(148, 163, 184, 0.78)' : 'rgba(71, 85, 105, 0.8)'
  const doneSmilesCol = isDark ? 'rgba(226, 252, 240, 0.72)' : 'rgba(15, 23, 42, 0.74)'
  const carbonCol = isDark ? '#f8fafc' : '#0f172a'
  const oxygenCol = isDark ? '#fb7185' : '#dc2626'
  const nitrogenCol = isDark ? '#60a5fa' : '#2563eb'
  const syntaxCol = isDark ? '#34d399' : '#059669'
  const cursorCol = isDark ? '#34d399' : '#059669'

  ctx.save()
  ctx.textBaseline = 'middle'

  // Crisp floating header (no box, just text + fading emerald hairline)
  ctx.shadowColor = isDark ? 'rgba(16, 185, 129, 0.5)' : 'rgba(255, 255, 255, 0.94)'
  ctx.shadowBlur = isDark ? 12 : 6

  ctx.beginPath()
  ctx.arc(36, 48, 9, 0, Math.PI * 2)
  ctx.fillStyle = headerCol
  ctx.fill()

  ctx.fillStyle = headerCol
  ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.textAlign = 'left'
  ctx.fillText('ChEMBL · SMILES EN VIVO', 62, 49)

  const curMol = RAW_MOLECULES[activeMolIdx]
  ctx.textAlign = 'right'
  ctx.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillStyle = activeMetaCol
  ctx.fillText(`0${activeMolIdx + 1}/05 · ${curMol.chemblId}`, w - 26, 49)

  const ruleGrad = ctx.createLinearGradient(26, 0, w - 26, 0)
  ruleGrad.addColorStop(0, isDark ? 'rgba(52, 211, 153, 0.82)' : 'rgba(5, 150, 105, 0.68)')
  ruleGrad.addColorStop(0.72, isDark ? 'rgba(52, 211, 153, 0.25)' : 'rgba(5, 150, 105, 0.22)')
  ruleGrad.addColorStop(1, 'rgba(52, 211, 153, 0)')
  ctx.fillStyle = ruleGrad
  ctx.fillRect(26, 84, w - 52, 3)

  // Render rows 01..05 progressively (future rows remain 100% transparent)
  for (let i = 0; i <= activeMolIdx; i++) {
    const mol = RAW_MOLECULES[i]
    const rowY = LIST_ROW_START_Y + i * LIST_ROW_STEP_Y
    const metaY = rowY - 34
    const smilesY = rowY + LIST_SMILES_Y_OFFSET
    const isActive = i === activeMolIdx

    if (!isActive) {
      // Completed ChEMBL drug row above the active typing head
      ctx.shadowColor = isDark ? 'rgba(16, 185, 129, 0.26)' : 'rgba(255, 255, 255, 0.88)'
      ctx.shadowBlur = isDark ? 6 : 4
      ctx.textAlign = 'left'

      ctx.font = '700 26px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.fillStyle = doneMetaCol
      ctx.fillText(`0${i + 1} · ${mol.chemblId} · ${mol.name}`, LIST_TEXT_X, metaY)

      ctx.font = '700 40px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.fillStyle = doneSmilesCol
      ctx.fillText(mol.smiles, LIST_TEXT_X, smilesY)
    } else {
      // Active ChEMBL drug typing letter by letter with HUGE crisp CPK-colored SMILES text!
      ctx.shadowColor = isDark ? 'rgba(52, 211, 153, 0.72)' : 'rgba(255, 255, 255, 0.96)'
      ctx.shadowBlur = isDark ? 14 : 6
      ctx.textAlign = 'left'

      // Active row pointer triangle + ChEMBL ID & drug name header
      ctx.fillStyle = cursorCol
      ctx.font = '800 36px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.fillText('▸', 18, smilesY)

      ctx.font = '800 30px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.fillStyle = activeMetaCol
      ctx.fillText(`0${i + 1} · ${mol.chemblId} · ${mol.name.toUpperCase()}`, LIST_TEXT_X, metaY)

      // Render each landed SMILES character in large bold monospace with CPK tint
      ctx.font = '800 50px ui-monospace, SFMono-Regular, Menlo, monospace'
      const count = Math.min(mol.smiles.length, visibleChars)
      let cx = LIST_TEXT_X
      for (let c = 0; c < count; c++) {
        const ch = mol.smiles[c]
        const isNewest = c === count - 1 && !isCompleted
        if (ch === 'O' || ch === 'o') {
          ctx.fillStyle = oxygenCol
          ctx.shadowColor = isDark ? 'rgba(244, 63, 94, 0.88)' : 'rgba(255, 255, 255, 0.96)'
        } else if (ch === 'N' || ch === 'n') {
          ctx.fillStyle = nitrogenCol
          ctx.shadowColor = isDark ? 'rgba(59, 130, 246, 0.88)' : 'rgba(255, 255, 255, 0.96)'
        } else if (ch === 'C' || ch === 'c') {
          ctx.fillStyle = isNewest ? (isDark ? '#ffffff' : '#047857') : carbonCol
          ctx.shadowColor = isDark ? 'rgba(52, 211, 153, 0.84)' : 'rgba(255, 255, 255, 0.96)'
        } else {
          ctx.fillStyle = syntaxCol
          ctx.shadowColor = isDark ? 'rgba(52, 211, 153, 0.72)' : 'rgba(255, 255, 255, 0.96)'
        }
        ctx.shadowBlur = isNewest ? (isDark ? 22 : 8) : isDark ? 10 : 5
        ctx.fillText(ch, cx, smilesY)
        cx += charAdvance
      }

      // Crisp emerald cursor slot waiting for the next flying letter (or check mark on completion)
      ctx.shadowColor = isDark ? 'rgba(52, 211, 153, 0.95)' : 'rgba(5, 150, 105, 0.45)'
      ctx.shadowBlur = isDark ? 16 : 6
      if (!isCompleted) {
        ctx.fillStyle = cursorCol
        ctx.fillRect(cx + 4, smilesY - 24, 14, 48)
      } else {
        ctx.fillStyle = cursorCol
        ctx.font = '800 42px ui-monospace, SFMono-Regular, Menlo, monospace'
        ctx.fillText('✓', cx + 10, smilesY)
      }
    }
  }

  ctx.restore()
}

/**
 * Precomputes centered, uniformly-scaled 3D atom positions & bond descriptors
 * for all 5 ChEMBL drugs (runs ONCE at scene creation — zero per-frame allocations).
 */
function buildPrecomputedMolecules(THREE) {
  const up = new THREE.Vector3(0, 1, 0)
  const dir = new THREE.Vector3()
  const perp = new THREE.Vector3()
  const zRef = new THREE.Vector3(0, 0, 1)
  const xRef = new THREE.Vector3(1, 0, 0)

  return RAW_MOLECULES.map((raw) => {
    let cx = 0
    let cy = 0
    let cz = 0
    for (let i = 0; i < raw.atoms.length; i++) {
      cx += raw.atoms[i].p[0]
      cy += raw.atoms[i].p[1]
      cz += raw.atoms[i].p[2]
    }
    cx /= raw.atoms.length
    cy /= raw.atoms.length
    cz /= raw.atoms.length

    let maxR = 0.001
    for (let i = 0; i < raw.atoms.length; i++) {
      const dx = raw.atoms[i].p[0] - cx
      const dy = raw.atoms[i].p[1] - cy
      const dz = raw.atoms[i].p[2] - cz
      const r = Math.hypot(dx, dy, dz)
      if (r > maxR) maxR = r
    }
    const scale = raw.targetRadius / maxR

    const atoms = raw.atoms.map((a) => ({
      el: a.el,
      ci: a.ci,
      pos: new THREE.Vector3((a.p[0] - cx) * scale, (a.p[1] - cy) * scale, (a.p[2] - cz) * scale),
      radius: (a.el === 'O' ? 0.106 : a.el === 'N' ? 0.112 : 0.116),
    }))

    const bondCyls = []
    const bondRadiusSingle = 0.032
    const bondRadiusDouble = 0.021
    const doubleOffsetDist = 0.038

    for (let i = 0; i < raw.bonds.length; i++) {
      const [ia, ib, order, explicitTrigger] = raw.bonds[i]
      const a = atoms[ia]
      const b = atoms[ib]
      const triggerChar = explicitTrigger !== undefined ? explicitTrigger : Math.max(a.ci, b.ci)

      const fromAtom = a.ci <= b.ci ? a : b
      const toAtom = a.ci <= b.ci ? b : a

      dir.subVectors(toAtom.pos, fromAtom.pos)
      const len = dir.length()
      if (len < 1e-5) continue
      dir.divideScalar(len)

      const quat = new THREE.Quaternion().setFromUnitVectors(up, dir)

      if (order === 2) {
        perp.crossVectors(dir, zRef)
        if (perp.lengthSq() < 1e-4) perp.crossVectors(dir, xRef)
        perp.normalize().multiplyScalar(doubleOffsetDist)

        for (let s = -1; s <= 1; s += 2) {
          bondCyls.push({
            from: fromAtom.pos.clone().addScaledVector(perp, s),
            to: toAtom.pos.clone().addScaledVector(perp, s),
            quat: quat.clone(),
            len,
            radius: bondRadiusDouble,
            triggerChar,
          })
        }
      } else {
        bondCyls.push({
          from: fromAtom.pos.clone(),
          to: toAtom.pos.clone(),
          quat,
          len,
          radius: bondRadiusSingle,
          triggerChar,
        })
      }
    }

    return {
      chemblId: raw.chemblId,
      name: raw.name,
      smiles: raw.smiles,
      atoms,
      bondCyls,
    }
  })
}

export function createSceneContent({ THREE, scene, theme = 'dark' }) {
  let currentTheme = theme
  const root = new THREE.Group()
  scene.add(root)

  const palInit = getPalette(theme)
  const ownedTextures = []
  const molecules3D = buildPrecomputedMolecules(THREE)

  // Swiss architectural blueprint datum plane (1 DC)
  const datum = createDatumPlane(-1.78, 19, theme)
  root.add(datum.mesh)

  const makeBox = (w, h, d, x, y, z) => {
    const g = new THREE.BoxGeometry(w, h, d)
    if (x !== 0 || y !== 0 || z !== 0) g.translate(x, y, z)
    return g
  }

  const makeCyl = (rTop, rBot, h, segs, x, y, z, rotAxis = null, rotAngle = 0) => {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, segs)
    if (rotAxis === 'x') g.rotateX(rotAngle)
    else if (rotAxis === 'z') g.rotateZ(rotAngle)
    if (x !== 0 || y !== 0 || z !== 0) g.translate(x, y, z)
    return g
  }

  // ---------------------------------------------------------------------------
  // MOD-01: Precision Sequential Token Injector (x_t) (DualShell 2 DC + Label 1 DC = 3 DC)
  // ---------------------------------------------------------------------------
  const mod1 = new THREE.Group()
  mod1.userData.moduleId = 'token-embedding-encoder'
  mod1.userData.homePos = new THREE.Vector3(-4.45, -0.08, 0)
  mod1.userData.explodeOffset = new THREE.Vector3(-0.62, -0.1, 0.22)
  mod1.userData.accent = 'amber'
  mod1.position.copy(mod1.userData.homePos)

  const mod1Geo = mergeParts([
    makeBox(1.5, 0.08, 0.42, 0, -0.22, 0),
    makeCyl(0.032, 0.032, 1.54, 12, 0, -0.12, 0.24, 'z', Math.PI / 2),
    makeCyl(0.032, 0.032, 1.54, 12, 0, -0.12, -0.24, 'z', Math.PI / 2),
    makeCyl(0.24, 0.24, 0.08, 16, -0.75, -0.1, 0, 'z', Math.PI / 2),
    makeCyl(0.22, 0.28, 0.14, 16, 0.77, -0.06, 0, 'z', Math.PI / 2),
    makeCyl(0.14, 0.16, 0.04, 16, -0.46, -0.17, 0),
    makeCyl(0.14, 0.16, 0.04, 16, 0.0, -0.17, 0),
    makeCyl(0.14, 0.16, 0.04, 16, 0.46, -0.17, 0),
  ])
  const mod1Shell = createDualShell(mod1Geo, {
    theme,
    variant: 'primary',
    edgeThreshold: 24,
    moduleId: 'token-embedding-encoder',
  })
  mod1.add(mod1Shell)

  // Exact 16:5 (3.2) aspect ratio: 512x160 -> 1.44 x 0.45
  const inBadge = createSafeCanvas(THREE, 512, 160)
  if (inBadge.texture) ownedTextures.push(inBadge.texture)
  const inBadgeMat = new THREE.MeshBasicMaterial({
    map: inBadge.texture || null,
    color: inBadge.texture ? 0xffffff : 0xf59e0b,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const inBadgeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.45), inBadgeMat)
  inBadgeMesh.position.set(0, -0.64, 0.28)
  inBadgeMesh.userData.moduleId = 'token-embedding-encoder'
  mod1.add(inBadgeMesh)
  root.add(mod1)

  // ---------------------------------------------------------------------------
  // MOD-02: Precision Optical Valve Towers (f_t · i_t · o_t)
  // (DualShell 2 DC + Glass Sleeves 1 DC + Glowing Pistons 1 DC + Headers 1 DC = 5 DC)
  // ---------------------------------------------------------------------------
  const mod2 = new THREE.Group()
  mod2.userData.moduleId = 'lstm-gates-chamber'
  mod2.userData.homePos = new THREE.Vector3(-2.22, 0.02, 0)
  mod2.userData.explodeOffset = new THREE.Vector3(-0.08, 0.0, 0.34)
  mod2.userData.accent = 'blue'
  mod2.position.copy(mod2.userData.homePos)

  const mod2Parts = [
    makeBox(2.68, 0.1, 0.54, 0, -0.62, 0),
    makeCyl(0.028, 0.028, 2.7, 12, 0, -0.52, 0.28, 'z', Math.PI / 2),
    makeCyl(0.028, 0.028, 2.7, 12, 0, -0.52, -0.28, 'z', Math.PI / 2),
  ]
  const gateGlassParts = []
  for (let g = 0; g < 3; g++) {
    const gx = GATE_LOCAL_X[g]
    mod2Parts.push(makeCyl(0.31, 0.33, 0.09, 20, gx, 0.54, 0))
    mod2Parts.push(makeCyl(0.33, 0.31, 0.09, 20, gx, -0.5, 0))
    mod2Parts.push(makeCyl(0.11, 0.19, 0.13, 16, gx, 0.65, 0))
    for (let k = 0; k < 3; k++) {
      const ang = Math.PI / 2 + (k * Math.PI * 2) / 3 + Math.PI / 3
      const rx = gx + Math.cos(ang) * 0.29
      const rz = Math.sin(ang) * 0.29
      mod2Parts.push(makeCyl(0.023, 0.023, 1.02, 8, rx, 0.02, rz))
    }
    const sleeve = new THREE.CylinderGeometry(0.245, 0.245, 0.94, 20, 1, true)
    sleeve.translate(gx, 0.02, 0)
    gateGlassParts.push(sleeve)
  }
  const mod2Geo = mergeParts(mod2Parts)
  const mod2Shell = createDualShell(mod2Geo, {
    theme,
    variant: 'primary',
    edgeThreshold: 24,
    moduleId: 'lstm-gates-chamber',
  })
  mod2.add(mod2Shell)

  const gateGlassGeo = mergeParts(gateGlassParts)
  const gateGlassMat = new THREE.MeshPhysicalMaterial({
    color: palInit.isDark ? 0xdbeafe : 0xbfdbfe,
    roughness: 0.1,
    metalness: 0.05,
    transparent: true,
    opacity: palInit.isDark ? 0.18 : 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  gateGlassMat.userData.origOpacity = gateGlassMat.opacity
  const gateGlassMesh = new THREE.Mesh(gateGlassGeo, gateGlassMat)
  gateGlassMesh.userData.moduleId = 'lstm-gates-chamber'
  mod2.add(gateGlassMesh)

  // 3 Glowing Cylindrical Optical Valve Pistons (1 InstancedMesh = 1 DC)
  const shutterGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.84, 20)
  const shutterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: palInit.isDark ? 0.48 : 0.24,
    roughness: 0.18,
    metalness: 0.22,
    transparent: true,
    opacity: 0.9,
  })
  shutterMat.userData.origOpacity = 0.9
  const gateShuttersMesh = new THREE.InstancedMesh(shutterGeo, shutterMat, 3)
  gateShuttersMesh.userData.moduleId = 'lstm-gates-chamber'
  gateShuttersMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  gateShuttersMesh.frustumCulled = false
  mod2.add(gateShuttersMesh)

  // Exact 4:3 per-slice aspect ratio: 960x240 (3 slices of 320x240) -> 0.56 x 0.42
  // Generous clearance below MOD-03 (y=1.64) so zero squashing or overlapping!
  const gateHeadersAtlas = createSafeCanvas(THREE, 960, 240)
  if (gateHeadersAtlas.texture) ownedTextures.push(gateHeadersAtlas.texture)
  const headerPlaneParts = []
  for (let g = 0; g < 3; g++) {
    const pGeo = new THREE.PlaneGeometry(0.56, 0.42)
    const uvAttr = pGeo.attributes.uv
    const u0 = g / 3
    const u1 = (g + 1) / 3
    for (let v = 0; v < uvAttr.count; v++) {
      uvAttr.setX(v, uvAttr.getX(v) > 0.5 ? u1 : u0)
    }
    pGeo.translate(GATE_LOCAL_X[g], 0.92, 0.36)
    headerPlaneParts.push(pGeo)
  }
  const gateHeadersGeo = mergeParts(headerPlaneParts)
  const gateHeadersMat = new THREE.MeshBasicMaterial({
    map: gateHeadersAtlas.texture || null,
    color: gateHeadersAtlas.texture ? 0xffffff : 0x3b82f6,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const gateHeadersMesh = new THREE.Mesh(gateHeadersGeo, gateHeadersMat)
  gateHeadersMesh.userData.moduleId = 'lstm-gates-chamber'
  mod2.add(gateHeadersMesh)
  root.add(mod2)

  // ---------------------------------------------------------------------------
  // MOD-03: Elevated Transparent Glass Memory Highway (c_t)
  // (Frame 2 DC + Glass Tube 1 DC + Label 1 DC = 4 DC)
  // ---------------------------------------------------------------------------
  const mod3 = new THREE.Group()
  mod3.userData.moduleId = 'cell-state-highway'
  mod3.userData.homePos = new THREE.Vector3(-2.22, 1.64, 0)
  mod3.userData.explodeOffset = new THREE.Vector3(-0.08, 0.56, -0.18)
  mod3.userData.accent = 'blue'
  mod3.position.copy(mod3.userData.homePos)

  const highwayFrameParts = [
    makeCyl(0.24, 0.24, 0.1, 20, -1.52, 0, 0, 'z', Math.PI / 2),
    makeCyl(0.24, 0.24, 0.1, 20, 1.52, 0, 0, 'z', Math.PI / 2),
    makeCyl(0.022, 0.022, 3.08, 10, 0, 0.2, 0.13, 'z', Math.PI / 2),
    makeCyl(0.022, 0.022, 3.08, 10, 0, 0.2, -0.13, 'z', Math.PI / 2),
    makeCyl(0.022, 0.022, 3.08, 10, 0, -0.2, 0.13, 'z', Math.PI / 2),
    makeCyl(0.022, 0.022, 3.08, 10, 0, -0.2, -0.13, 'z', Math.PI / 2),
  ]
  for (let g = 0; g < 3; g++) {
    highwayFrameParts.push(makeCyl(0.21, 0.21, 0.08, 20, GATE_LOCAL_X[g], 0, 0, 'z', Math.PI / 2))
    highwayFrameParts.push(makeCyl(0.11, 0.09, 0.14, 16, GATE_LOCAL_X[g], -0.24, 0))
  }
  const highwayFrameGeo = mergeParts(highwayFrameParts)
  const highwayFrameShell = createDualShell(highwayFrameGeo, {
    theme,
    variant: 'secondary',
    edgeThreshold: 24,
    moduleId: 'cell-state-highway',
  })
  mod3.add(highwayFrameShell)

  // Elevated Transparent Glass Conduit Tube (1 DC)
  const glassTubeGeo = new THREE.CylinderGeometry(0.165, 0.165, 3.02, 24, 1, true)
  glassTubeGeo.rotateZ(Math.PI / 2)
  const highwayGlassMat = new THREE.MeshPhysicalMaterial({
    color: palInit.isDark ? 0x67e8f9 : 0x06b6d4,
    emissive: 0x06b6d4,
    emissiveIntensity: palInit.isDark ? 0.18 : 0.08,
    roughness: 0.08,
    metalness: 0.04,
    transparent: true,
    opacity: palInit.isDark ? 0.22 : 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  highwayGlassMat.userData.origOpacity = highwayGlassMat.opacity
  const highwayGlassMesh = new THREE.Mesh(glassTubeGeo, highwayGlassMat)
  highwayGlassMesh.userData.moduleId = 'cell-state-highway'
  mod3.add(highwayGlassMesh)

  // Exact 5:1 aspect ratio: 640x128 -> 1.90 x 0.38
  const cBadge = createSafeCanvas(THREE, 640, 128)
  if (cBadge.texture) ownedTextures.push(cBadge.texture)
  const cBadgeMat = new THREE.MeshBasicMaterial({
    map: cBadge.texture || null,
    color: cBadge.texture ? 0xffffff : 0x06b6d4,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const cBadgeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.38), cBadgeMat)
  cBadgeMesh.position.set(0, 0.46, 0.18)
  cBadgeMesh.userData.moduleId = 'cell-state-highway'
  mod3.add(cBadgeMesh)
  root.add(mod3)

  // ---------------------------------------------------------------------------
  // MOD-04: Smooth Sweeping Recurrent Hidden Loop (h_t -> h_{t+1})
  // (Tube Shell 2 DC + Frameless Label 1 DC = 3 DC)
  // ---------------------------------------------------------------------------
  const mod4 = new THREE.Group()
  mod4.userData.moduleId = 'recurrent-hidden-loop'
  mod4.userData.homePos = new THREE.Vector3(-2.22, -1.06, 0.18)
  mod4.userData.explodeOffset = new THREE.Vector3(-0.08, -0.52, 0.42)
  mod4.userData.accent = 'blue'
  mod4.position.copy(mod4.userData.homePos)

  const loopLocalPts = [
    new THREE.Vector3(1.14, 0.38, -0.14),
    new THREE.Vector3(1.24, -0.02, 0.18),
    new THREE.Vector3(0.66, -0.22, 0.36),
    new THREE.Vector3(0.0, -0.27, 0.42),
    new THREE.Vector3(-0.66, -0.22, 0.36),
    new THREE.Vector3(-1.24, -0.02, 0.18),
    new THREE.Vector3(-1.14, 0.38, -0.14),
  ]
  const loopLocalCurve = new THREE.CatmullRomCurve3(loopLocalPts, false, 'catmullrom', 0.38)

  const loopRailGeo = mergeParts([
    new THREE.TubeGeometry(loopLocalCurve, 56, 0.052, 14, false),
    makeCyl(0.11, 0.11, 0.12, 16, 1.14, 0.38, -0.14),
    makeCyl(0.11, 0.11, 0.12, 16, -1.14, 0.38, -0.14),
  ])
  const loopRailShell = createDualShell(loopRailGeo, {
    theme,
    variant: 'blue',
    edgeThreshold: 28,
    moduleId: 'recurrent-hidden-loop',
  })
  mod4.add(loopRailShell)

  // Exact 5:1 aspect ratio: 640x128 -> 1.90 x 0.38
  const hBadge = createSafeCanvas(THREE, 640, 128)
  if (hBadge.texture) ownedTextures.push(hBadge.texture)
  const hBadgeMat = new THREE.MeshBasicMaterial({
    map: hBadge.texture || null,
    color: hBadge.texture ? 0xffffff : 0x3b82f6,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const hBadgeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.38), hBadgeMat)
  hBadgeMesh.position.set(0, -0.52, 0.5)
  hBadgeMesh.userData.moduleId = 'recurrent-hidden-loop'
  mod4.add(hBadgeMesh)
  root.add(mod4)

  // ---------------------------------------------------------------------------
  // MOD-05: Large FRAMELESS Floating 5-ChEMBL SMILES List + Live CPK 3D Drug Assembly
  // ZERO monitor frame, ZERO stand, ZERO background box!
  // (Floating List 1 DC + Flying Letter 1 DC + CPK Atoms 1 DC + Bonds 1 DC = 4 DC)
  // ---------------------------------------------------------------------------
  const mod5 = new THREE.Group()
  mod5.userData.moduleId = 'typewriter-text-output'
  mod5.userData.homePos = new THREE.Vector3(2.38, 0.14, 0.14)
  mod5.userData.explodeOffset = new THREE.Vector3(0.76, 0.16, 0.18)
  mod5.userData.accent = 'emerald'
  mod5.position.copy(mod5.userData.homePos)
  mod5.rotation.y = -0.07

  // 1) Large, Crisp, Frameless Transparent Floating SMILES List Plane (EXACT 10:7 aspect ratio, 1 DC)
  const smilesCanvas = createSafeCanvas(THREE, LIST_CANVAS_W, LIST_CANVAS_H)
  if (smilesCanvas.texture) ownedTextures.push(smilesCanvas.texture)

  let charAdvancePx = 30.2
  if (smilesCanvas.ctx) {
    smilesCanvas.ctx.font = '800 50px ui-monospace, SFMono-Regular, Menlo, monospace'
    const measured = smilesCanvas.ctx.measureText('M').width
    if (Number.isFinite(measured) && measured > 14) {
      charAdvancePx = measured
    }
  }

  const floatingListMat = new THREE.MeshBasicMaterial({
    map: smilesCanvas.texture || null,
    color: smilesCanvas.texture ? 0xffffff : 0x34d399,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  floatingListMat.userData.origOpacity = 1
  const floatingListGeo = new THREE.PlaneGeometry(LIST_PLANE_W, LIST_PLANE_H)
  const floatingListMesh = new THREE.Mesh(floatingListGeo, floatingListMat)
  floatingListMesh.position.set(-0.74, 0.06, 0.0)
  floatingListMesh.userData.moduleId = 'typewriter-text-output'
  mod5.add(floatingListMesh)

  // 2) Simultaneous Live 3D CPK Drug Assembly Right Beside the Floating List (2 DC total)
  const molGroup = new THREE.Group()
  molGroup.position.set(1.78, 0.08, 0.22)
  molGroup.userData.moduleId = 'typewriter-text-output'
  // Always include the full 3D drug envelope in MOD-05's focus Box3 regardless of current typing progress
  molGroup.userData.focusLocalBox = new THREE.Box3(
    new THREE.Vector3(-1.02, -1.02, -1.02),
    new THREE.Vector3(1.02, 1.02, 1.02),
  )
  mod5.add(molGroup)

  const atomGeo = new THREE.SphereGeometry(1, 22, 16)
  const atomMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.22,
  })
  const atomMesh = new THREE.InstancedMesh(atomGeo, atomMat, MAX_ATOMS)
  atomMesh.userData.moduleId = 'typewriter-text-output'
  atomMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  atomMesh.frustumCulled = false
  molGroup.add(atomMesh)

  const bondGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1)
  const bondMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.32,
    metalness: 0.26,
  })
  const bondMesh = new THREE.InstancedMesh(bondGeo, bondMat, MAX_BOND_CYLS)
  bondMesh.userData.moduleId = 'typewriter-text-output'
  bondMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  bondMesh.frustumCulled = false
  molGroup.add(bondMesh)

  root.add(mod5)

  // 3) Individual Glowing Flying 3D Letter Tile (1:1 aspect ratio, 256x256 -> 0.44x0.44, 1 DC)
  // Glides gracefully from LSTM output valve (MOD-02 o_t) directly to the active cursor!
  const flyingLetterCanvas = createSafeCanvas(THREE, 256, 256)
  if (flyingLetterCanvas.texture) ownedTextures.push(flyingLetterCanvas.texture)
  const flyingLetterMat = new THREE.MeshBasicMaterial({
    map: flyingLetterCanvas.texture || null,
    color: flyingLetterCanvas.texture ? 0xffffff : 0x34d399,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const flyingLetterGeo = new THREE.PlaneGeometry(0.44, 0.44)
  const flyingLetterMesh = new THREE.Mesh(flyingLetterGeo, flyingLetterMat)
  flyingLetterMesh.userData.moduleId = 'typewriter-text-output'
  flyingLetterMesh.userData.ignoreFocusBounds = true
  flyingLetterMesh.renderOrder = 4
  root.add(flyingLetterMesh)

  const modules = [mod1, mod2, mod3, mod4, mod5]

  // ---------------------------------------------------------------------------
  // Explode Registration Guides (1 DC) + Dynamic Machinery Conduit Lines (1 DC)
  // ---------------------------------------------------------------------------
  const explodeGuides = createRegistrationGuides(modules, theme)
  explodeGuides.lines.frustumCulled = false
  root.add(explodeGuides.lines)

  const conduitPositions = new Float32Array(TOTAL_CONDUIT_SEGS * 6)
  const conduitGeo = new THREE.BufferGeometry()
  conduitGeo.setAttribute('position', new THREE.BufferAttribute(conduitPositions, 3))
  const conduitMat = new THREE.LineBasicMaterial({
    color: palInit.conduit,
    transparent: true,
    opacity: palInit.conduitOpacity,
  })
  const conduitLines = new THREE.LineSegments(conduitGeo, conduitMat)
  conduitLines.frustumCulled = false
  root.add(conduitLines)

  // ---------------------------------------------------------------------------
  // Unified Flow Packets InstancedMesh (44 vivid packets, 1 DC)
  // ---------------------------------------------------------------------------
  const packetGeo = new THREE.BoxGeometry(1, 1, 1)
  const packetMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x000000,
    roughness: palInit.isDark ? 0.2 : 0.36,
    metalness: palInit.isDark ? 0.18 : 0.08,
  })
  const packetMesh = new THREE.InstancedMesh(packetGeo, packetMat, TOTAL_PACKETS)
  packetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  packetMesh.frustumCulled = false
  root.add(packetMesh)

  // ---------------------------------------------------------------------------
  // Pre-allocated Curves & Scratch Objects (ZERO per-frame allocations)
  // ---------------------------------------------------------------------------
  const makeCtrlPts = (n) => {
    const arr = []
    for (let i = 0; i < n; i++) arr.push(new THREE.Vector3())
    return arr
  }

  const inToGatePts = makeCtrlPts(3)
  const inToGateCurve = new THREE.CatmullRomCurve3(inToGatePts, false, 'catmullrom', 0.25)

  const letterArcPts = makeCtrlPts(4)
  const letterArcCurve = new THREE.CatmullRomCurve3(letterArcPts, false, 'catmullrom', 0.4)

  const worldLoopPts = makeCtrlPts(loopLocalPts.length)
  const worldLoopCurve = new THREE.CatmullRomCurve3(worldLoopPts, false, 'catmullrom', 0.38)

  const outToLoopPts = makeCtrlPts(3)
  const outToLoopCurve = new THREE.CatmullRomCurve3(outToLoopPts, false, 'catmullrom', 0.3)

  const loopToGatePts = makeCtrlPts(3)
  const loopToGateCurve = new THREE.CatmullRomCurve3(loopToGatePts, false, 'catmullrom', 0.3)

  const _dummy = new THREE.Object3D()
  const _tmpPos = new THREE.Vector3()
  const _tmpNext = new THREE.Vector3()
  const _tmpTan = new THREE.Vector3()
  const _tmpQuat = new THREE.Quaternion()
  const _xAxis = new THREE.Vector3(1, 0, 0)
  const _tmpColor = new THREE.Color()
  const _emitOriginWorld = new THREE.Vector3()
  const _cursorLocal = new THREE.Vector3()
  const _cursorWorld = new THREE.Vector3()
  const _latestAtomWorld = new THREE.Vector3()
  const _bondMid = new THREE.Vector3()
  const _bondEnd = new THREE.Vector3()

  // Semantic signal & CPK colors (pre-allocated, zero alloc/frame)
  const colAmber = new THREE.Color()
  const colRose = new THREE.Color()
  const colCyan = new THREE.Color()
  const colBlue = new THREE.Color()
  const colEmerald = new THREE.Color()
  const colBrightWhite = new THREE.Color(0xffffff)
  const colMuted = new THREE.Color()

  const colCpkC = new THREE.Color(0x71717a) // Carbon gray
  const colCpkO = new THREE.Color(0xef4444) // Oxygen red
  const colCpkN = new THREE.Color(0x3b82f6) // Nitrogen blue
  const colBond = new THREE.Color()

  const _pulseMap = {
    'token-embedding-encoder': 0,
    'lstm-gates-chamber': 0,
    'cell-state-highway': 0,
    'recurrent-hidden-loop': 0,
    'typewriter-text-output': 0,
  }

  const _highlightOpts = {
    explode: 0,
    activeModuleId: null,
    theme,
    pulseMap: _pulseMap,
  }

  const gateOpens = new Float32Array(3)

  // Dirty-flag state for zero-thrash canvas updates
  let lastMolIdx = -1
  let lastVisibleChars = -1
  let lastCompleted = null
  let lastListTheme = null
  let lastFlyingChar = null
  let lastFlyingTheme = null
  let lastTypedTime = -10

  const redrawAllStaticCanvases = (t) => {
    const isDark = t === 'dark'
    drawFramelessLabel(inBadge.ctx, 512, 160, {
      title: 'ENTRADA  x_t',
      subtitle: 't-2  ·  t-1  ·  t',
      accentHex: '#f59e0b',
      isDark,
    })
    if (inBadge.texture) inBadge.texture.needsUpdate = true

    drawGateHeadersAtlas(gateHeadersAtlas.ctx, 960, 240, isDark)
    if (gateHeadersAtlas.texture) gateHeadersAtlas.texture.needsUpdate = true

    drawFramelessLabel(cBadge.ctx, 640, 128, {
      title: 'MEMORIA LARGA  c_t →',
      subtitle: null,
      accentHex: '#06b6d4',
      isDark,
    })
    if (cBadge.texture) cBadge.texture.needsUpdate = true

    drawFramelessLabel(hBadge.ctx, 640, 128, {
      title: 'BUCLE RECURRENTE  h_t → h_{t+1}',
      subtitle: null,
      accentHex: '#3b82f6',
      isDark,
    })
    if (hBadge.texture) hBadge.texture.needsUpdate = true
  }

  const syncPaletteColors = (t) => {
    currentTheme = t
    const pal = getPalette(t)
    const isDark = pal.isDark

    colAmber.setHex(isDark ? 0xfbbf24 : 0xd97706)
    colRose.setHex(isDark ? 0xfb7185 : 0xe11d48)
    colCyan.setHex(isDark ? 0x22d3ee : 0x0891b2)
    colBlue.setHex(isDark ? 0x60a5fa : 0x2563eb)
    colEmerald.setHex(isDark ? 0x34d399 : 0x059669)
    colMuted.setHex(isDark ? 0x3f3f46 : 0xcbd5e1)

    colCpkC.setHex(0x71717a)
    colCpkO.setHex(0xef4444)
    colCpkN.setHex(0x3b82f6)
    colBond.setHex(isDark ? 0xa1a1aa : 0x94a3b8)

    packetMat.roughness = isDark ? 0.2 : 0.36
    packetMat.metalness = isDark ? 0.18 : 0.08
    shutterMat.emissiveIntensity = isDark ? 0.48 : 0.24

    gateGlassMat.color.setHex(isDark ? 0xdbeafe : 0xbfdbfe)
    gateGlassMat.userData.origOpacity = isDark ? 0.18 : 0.24

    highwayGlassMat.color.setHex(isDark ? 0x67e8f9 : 0x06b6d4)
    highwayGlassMat.emissiveIntensity = isDark ? 0.18 : 0.08
    highwayGlassMat.userData.origOpacity = isDark ? 0.22 : 0.26

    atomMat.roughness = isDark ? 0.22 : 0.3
    atomMat.metalness = isDark ? 0.24 : 0.12
    bondMat.roughness = isDark ? 0.3 : 0.4

    conduitMat.color.setHex(pal.conduit)
    conduitMat.opacity = pal.conduitOpacity

    redrawAllStaticCanvases(t)
    lastListTheme = null
    lastFlyingTheme = null
  }
  syncPaletteColors(theme)

  const writeSampledCurve = (posAttr, curve, samples, startIdx) => {
    let vIdx = startIdx
    for (let s = 0; s < samples; s++) {
      curve.getPoint(s / samples, _tmpPos)
      curve.getPoint((s + 1) / samples, _tmpNext)
      posAttr.setXYZ(vIdx++, _tmpPos.x, _tmpPos.y, _tmpPos.z)
      posAttr.setXYZ(vIdx++, _tmpNext.x, _tmpNext.y, _tmpNext.z)
    }
    return vIdx
  }

  const setTheme = (nextTheme) => {
    applyThemeToHierarchy(root, nextTheme)
    datum.setTheme(nextTheme)
    explodeGuides.setTheme(nextTheme)
    syncPaletteColors(nextTheme)
  }

  const update = ({
    elapsed = 0,
    explode = 0,
    activeModuleId = null,
    theme: frameTheme = currentTheme,
  } = {}) => {
    if (frameTheme && frameTheme !== currentTheme) {
      applyThemeToHierarchy(root, frameTheme)
      datum.setTheme(frameTheme)
      explodeGuides.setTheme(frameTheme)
      syncPaletteColors(frameTheme)
    }

    const exp = Number.isFinite(explode) ? Math.max(0, Math.min(1, explode)) : 0
    const tNow = Number.isFinite(elapsed) ? elapsed : 0
    const isDark = currentTheme === 'dark'

    // -------------------------------------------------------------------------
    // 1. 5-ChEMBL Drug SMILES Typewriter & Individual Flying Letter State Machine
    // -------------------------------------------------------------------------
    const rawCycleT = tNow + INITIAL_TIME_OFFSET
    const cycleT = ((rawCycleT % TOTAL_CYCLE_DURATION) + TOTAL_CYCLE_DURATION) % TOTAL_CYCLE_DURATION

    let activeMolIdx = RAW_MOLECULES.length - 1
    for (let i = 0; i < MOL_SCHEDULE.length; i++) {
      if (cycleT < MOL_SCHEDULE[i].endHoldTime) {
        activeMolIdx = i
        break
      }
    }

    const sched = MOL_SCHEDULE[activeMolIdx]
    const activeMol = molecules3D[activeMolIdx]
    const smilesLen = activeMol.smiles.length
    const localTime = Math.max(0, cycleT - sched.startTime)
    const isTyping = localTime < sched.typeDur
    const isCompleted = !isTyping

    // While charFloat ∈ [k, k+1), characters 0..k-1 are already landed in the list
    // and character k is actively flying in 3D from the LSTM output gate to the cursor!
    const charFloat = isTyping ? localTime / CHAR_DURATION : smilesLen
    const flyingCharIdx = isTyping ? Math.min(smilesLen - 1, Math.floor(charFloat)) : -1
    const visibleChars = isTyping ? flyingCharIdx : smilesLen
    const flightU = isTyping ? charFloat - Math.floor(charFloat) : 1
    const flyingChar = flyingCharIdx >= 0 ? activeMol.smiles[flyingCharIdx] : ''

    const holdElapsed = Math.max(0, localTime - sched.typeDur)
    const holdDuration =
      activeMolIdx === RAW_MOLECULES.length - 1 ? HOLD_DURATION + END_CYCLE_PAUSE : HOLD_DURATION
    const holdU = isCompleted ? Math.min(1, holdElapsed / holdDuration) : 0

    if (activeMolIdx !== lastMolIdx || visibleChars !== lastVisibleChars) {
      if (visibleChars > 0) {
        lastTypedTime = tNow
      }
    }

    // Redraw transparent floating SMILES list ONLY when a new character lands or theme changes
    if (
      activeMolIdx !== lastMolIdx ||
      visibleChars !== lastVisibleChars ||
      isCompleted !== lastCompleted ||
      currentTheme !== lastListTheme
    ) {
      drawFloatingSmilesList(smilesCanvas.ctx, LIST_CANVAS_W, LIST_CANVAS_H, {
        activeMolIdx,
        visibleChars,
        isCompleted,
        isDark,
        charAdvance: charAdvancePx,
      })
      if (smilesCanvas.texture) smilesCanvas.texture.needsUpdate = true
      lastMolIdx = activeMolIdx
      lastVisibleChars = visibleChars
      lastCompleted = isCompleted
      lastListTheme = currentTheme
    }

    // Redraw individual flying 3D letter tile ONLY when the in-flight character or theme changes
    if (flyingChar !== lastFlyingChar || currentTheme !== lastFlyingTheme) {
      drawFlyingLetterTile(flyingLetterCanvas.ctx, 256, 256, {
        ch: flyingChar,
        isDark,
      })
      if (flyingLetterCanvas.texture) flyingLetterCanvas.texture.needsUpdate = true
      lastFlyingChar = flyingChar
      lastFlyingTheme = currentTheme
    }

    const charAge = Math.max(0, tNow - lastTypedTime)
    const charStrikePulse = Math.exp(-charAge * 7.5)
    const completeGlow = isCompleted ? Math.sin(Math.min(1, holdU / 0.65) * Math.PI) : 0

    // -------------------------------------------------------------------------
    // 2. Module Pulse Choreography & Smooth Blueprint Ghosting
    // -------------------------------------------------------------------------
    const wavePhase = wrapUnit(tNow * 0.55)
    const gate0Open = 0.22 + 0.72 * smoothstep(0.0, 0.35, Math.sin(tNow * 2.1 + 0.2) * 0.5 + 0.5)
    const gate1Open = 0.18 + 0.78 * smoothstep(0.0, 0.35, Math.sin(tNow * 2.1 - 1.1) * 0.5 + 0.5)
    const gate2Open =
      0.24 +
      0.72 *
        Math.min(
          1,
          smoothstep(0.0, 0.35, Math.sin(tNow * 2.1 - 2.3) * 0.5 + 0.5) + 0.45 * charStrikePulse,
        )

    _pulseMap['token-embedding-encoder'] = 0.08 + 0.18 * (0.5 + 0.5 * Math.sin(tNow * 3.2))
    _pulseMap['lstm-gates-chamber'] = 0.08 + 0.2 * Math.max(gate0Open, gate1Open, gate2Open)
    _pulseMap['cell-state-highway'] = 0.1 + 0.18 * (0.5 + 0.5 * Math.sin(tNow * 2.4 - 0.8))
    _pulseMap['recurrent-hidden-loop'] = 0.1 + 0.26 * charStrikePulse
    _pulseMap['typewriter-text-output'] = 0.08 + 0.24 * charStrikePulse + 0.2 * completeGlow

    _highlightOpts.explode = exp
    _highlightOpts.activeModuleId = activeModuleId
    _highlightOpts.theme = currentTheme
    updateModulesHighlight(modules, _highlightOpts)
    explodeGuides.update(exp)

    const hasFocus = Boolean(activeModuleId)
    const mod1Dim = hasFocus && activeModuleId !== 'token-embedding-encoder'
    const mod2Dim = hasFocus && activeModuleId !== 'lstm-gates-chamber'
    const mod3Dim = hasFocus && activeModuleId !== 'cell-state-highway'
    const mod4Dim = hasFocus && activeModuleId !== 'recurrent-hidden-loop'
    const mod5Dim = hasFocus && activeModuleId !== 'typewriter-text-output'

    // -------------------------------------------------------------------------
    // 3. Update MOD-02 Glowing Cylindrical Optical Valve Pistons (f_t, i_t, o_t)
    // -------------------------------------------------------------------------
    gateOpens[0] = gate0Open
    gateOpens[1] = gate1Open
    gateOpens[2] = gate2Open
    for (let g = 0; g < 3; g++) {
      const openAmt = gateOpens[g]
      const scaleY = 0.92 - 0.64 * openAmt
      const posY = 0.42 - scaleY * 0.42
      _dummy.position.set(GATE_LOCAL_X[g], posY, 0.0)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(1, scaleY, 1)
      _dummy.updateMatrix()
      gateShuttersMesh.setMatrixAt(g, _dummy.matrix)

      if (g === 0) _tmpColor.copy(colRose)
      else if (g === 1) _tmpColor.copy(colAmber)
      else _tmpColor.copy(colBlue)

      if (mod2Dim) _tmpColor.lerp(colMuted, 0.7)
      else _tmpColor.lerp(colBrightWhite, openAmt * 0.25)
      gateShuttersMesh.setColorAt(g, _tmpColor)
    }
    gateShuttersMesh.instanceMatrix.needsUpdate = true
    if (gateShuttersMesh.instanceColor) gateShuttersMesh.instanceColor.needsUpdate = true

    // -------------------------------------------------------------------------
    // 4. Simultaneous Live CPK 3D Drug Assembly (pops right as each letter lands!)
    // -------------------------------------------------------------------------
    const spinExtra = isCompleted ? holdU * 1.2 : 0
    molGroup.rotation.y = tNow * 0.46 + activeMolIdx * 0.7 + spinExtra
    molGroup.rotation.x = 0.22 + Math.sin(tNow * 0.6) * 0.1
    molGroup.position.y = 0.08 + Math.sin(tNow * 1.4) * 0.045

    const transitionFade = isCompleted ? 1 - smoothstep(0.82, 1.0, holdU) : 1.0

    let latestAtomIdx = 0
    for (let i = 0; i < activeMol.atoms.length; i++) {
      if (activeMol.atoms[i].ci < visibleChars) {
        latestAtomIdx = i
      }
    }

    // Update CPK Atom Spheres (InstancedMesh, 1 DC)
    // Atom `ci` pops in right as its flying letter lands (`charFloat >= ci + 1`)
    for (let i = 0; i < MAX_ATOMS; i++) {
      if (i < activeMol.atoms.length) {
        const atom = activeMol.atoms[i]
        const atomAge = charFloat - (atom.ci + 1)
        if (atomAge >= 0 && transitionFade > 0.002) {
          const p = Math.min(1, atomAge / 1.2)
          const easeOut = 1 - (1 - p) * (1 - p) * (1 - p)
          const overshoot = Math.sin(p * Math.PI) * 0.28 * (1 - p * 0.45)
          const popScale = (easeOut + overshoot) * transitionFade
          const r = atom.radius * popScale

          _dummy.position.copy(atom.pos)
          _dummy.rotation.set(0, 0, 0)
          _dummy.scale.set(r, r, r)
          _dummy.updateMatrix()
          atomMesh.setMatrixAt(i, _dummy.matrix)

          if (atom.el === 'O') _tmpColor.copy(colCpkO)
          else if (atom.el === 'N') _tmpColor.copy(colCpkN)
          else _tmpColor.copy(colCpkC)

          const spawnFlash = Math.exp(-atomAge * 2.4)
          if (spawnFlash > 0.01) {
            _tmpColor.lerp(colBrightWhite, spawnFlash * 0.55)
          }
          if (completeGlow > 0.01) {
            _tmpColor.lerp(colEmerald, completeGlow * 0.42)
          }
          if (mod5Dim) {
            _tmpColor.lerp(colMuted, 0.55)
          }
          atomMesh.setColorAt(i, _tmpColor)
        } else {
          _dummy.position.set(0, 0, 0)
          _dummy.rotation.set(0, 0, 0)
          _dummy.scale.set(0, 0, 0)
          _dummy.updateMatrix()
          atomMesh.setMatrixAt(i, _dummy.matrix)
        }
      } else {
        _dummy.position.set(0, 0, 0)
        _dummy.rotation.set(0, 0, 0)
        _dummy.scale.set(0, 0, 0)
        _dummy.updateMatrix()
        atomMesh.setMatrixAt(i, _dummy.matrix)
      }
    }
    atomMesh.instanceMatrix.needsUpdate = true
    if (atomMesh.instanceColor) atomMesh.instanceColor.needsUpdate = true

    // Update Covalent Bond Cylinders (InstancedMesh, 1 DC)
    for (let i = 0; i < MAX_BOND_CYLS; i++) {
      if (i < activeMol.bondCyls.length) {
        const b = activeMol.bondCyls[i]
        const bondAge = charFloat - (b.triggerChar + 1)
        if (bondAge >= 0 && transitionFade > 0.002) {
          const grow = smoothstep(0.0, 0.95, bondAge)
          const curLen = b.len * grow * transitionFade
          const curRad = b.radius * transitionFade
          _bondEnd.lerpVectors(b.from, b.to, grow)
          _bondMid.addVectors(b.from, _bondEnd).multiplyScalar(0.5)

          _dummy.position.copy(_bondMid)
          _dummy.quaternion.copy(b.quat)
          _dummy.scale.set(curRad, curLen, curRad)
          _dummy.updateMatrix()
          bondMesh.setMatrixAt(i, _dummy.matrix)

          _tmpColor.copy(colBond)
          const bondFlash = Math.exp(-bondAge * 2.8)
          if (bondFlash > 0.01) {
            _tmpColor.lerp(colEmerald, bondFlash * 0.65)
          }
          if (completeGlow > 0.01) {
            _tmpColor.lerp(colEmerald, completeGlow * 0.6)
          }
          if (mod5Dim) {
            _tmpColor.lerp(colMuted, 0.55)
          }
          bondMesh.setColorAt(i, _tmpColor)
        } else {
          _dummy.position.set(0, 0, 0)
          _dummy.rotation.set(0, 0, 0)
          _dummy.scale.set(0, 0, 0)
          _dummy.updateMatrix()
          bondMesh.setMatrixAt(i, _dummy.matrix)
        }
      } else {
        _dummy.position.set(0, 0, 0)
        _dummy.rotation.set(0, 0, 0)
        _dummy.scale.set(0, 0, 0)
        _dummy.updateMatrix()
        bondMesh.setMatrixAt(i, _dummy.matrix)
      }
    }
    bondMesh.instanceMatrix.needsUpdate = true
    if (bondMesh.instanceColor) bondMesh.instanceColor.needsUpdate = true

    // -------------------------------------------------------------------------
    // 5. Exact World Coordinates & Graceful Individual Flying Letter Flight Arc
    // -------------------------------------------------------------------------
    mod2.updateMatrixWorld(true)
    mod5.updateMatrixWorld(true)

    // Origin right at MOD-02 o_t output valve exit (graceful lift out of LSTM!)
    _emitOriginWorld.set(
      mod2.position.x + GATE_LOCAL_X[2] + 0.34,
      mod2.position.y + 0.04,
      mod2.position.z + 0.14,
    )

    // Exact active cursor position on the large floating SMILES canvas plane
    const cursorPxX = LIST_TEXT_X + visibleChars * charAdvancePx + charAdvancePx * 0.45
    const cursorPxY = LIST_ROW_START_Y + activeMolIdx * LIST_ROW_STEP_Y + LIST_SMILES_Y_OFFSET
    const cursorU = cursorPxX / LIST_CANVAS_W
    const cursorV = 1 - cursorPxY / LIST_CANVAS_H
    _cursorLocal.set(
      (cursorU - 0.5) * LIST_PLANE_W,
      (cursorV - 0.5) * LIST_PLANE_H,
      0.04,
    )
    _cursorWorld.copy(_cursorLocal).applyMatrix4(floatingListMesh.matrixWorld)

    _latestAtomWorld.copy(activeMol.atoms[latestAtomIdx].pos).applyMatrix4(molGroup.matrixWorld)

    // Smooth curved flight path for the individual floating 3D letter tile
    letterArcPts[0].copy(_emitOriginWorld)
    letterArcPts[1].set(
      _emitOriginWorld.x + (_cursorWorld.x - _emitOriginWorld.x) * 0.32,
      Math.max(_emitOriginWorld.y, _cursorWorld.y) + 0.46,
      _emitOriginWorld.z + 0.42,
    )
    letterArcPts[2].set(
      _emitOriginWorld.x + (_cursorWorld.x - _emitOriginWorld.x) * 0.72,
      _cursorWorld.y + 0.24,
      _cursorWorld.z + 0.34,
    )
    letterArcPts[3].copy(_cursorWorld)

    if (isTyping && flyingChar) {
      // Smooth cubic ease-out glide so the letter accelerates out of o_t and settles cleanly into the cursor!
      const easedU = 1 - (1 - flightU) * (1 - flightU) * (1 - flightU * 0.35)
      letterArcCurve.getPoint(easedU, _tmpPos)
      flyingLetterMesh.position.copy(_tmpPos)
      flyingLetterMesh.rotation.set(0, -0.07, Math.sin(flightU * Math.PI) * 0.09)

      const scaleArc = 0.52 + Math.sin(flightU * Math.PI) * 0.68 + flightU * 0.32
      flyingLetterMesh.scale.set(scaleArc, scaleArc, 1)

      const alphaArc = smoothstep(0.0, 0.14, flightU) * (1 - smoothstep(0.92, 1.0, flightU))
      const ghostMul = mod5Dim && mod2Dim ? 0.15 : 1.0
      flyingLetterMat.opacity = alphaArc * ghostMul
      flyingLetterMesh.visible = alphaArc > 0.01
    } else {
      flyingLetterMesh.visible = false
      flyingLetterMat.opacity = 0
    }

    // -------------------------------------------------------------------------
    // 6. Update Dynamic Inter-Module Machinery Conduit Lines (NO output jet beam!)
    // -------------------------------------------------------------------------
    inToGatePts[0].set(mod1.position.x + 0.84, mod1.position.y - 0.06, mod1.position.z)
    inToGatePts[1].set(
      (mod1.position.x + 0.84 + mod2.position.x - 1.28) * 0.5,
      (mod1.position.y - 0.06 + mod2.position.y - 0.04) * 0.5,
      (mod1.position.z + mod2.position.z) * 0.5,
    )
    inToGatePts[2].set(mod2.position.x - 1.28, mod2.position.y - 0.04, mod2.position.z)

    for (let i = 0; i < loopLocalPts.length; i++) {
      worldLoopPts[i].copy(loopLocalPts[i]).add(mod4.position)
    }

    outToLoopPts[0].set(mod2.position.x + GATE_LOCAL_X[2], mod2.position.y - 0.6, mod2.position.z)
    outToLoopPts[1].set(
      (mod2.position.x + GATE_LOCAL_X[2] + worldLoopPts[0].x) * 0.5,
      (mod2.position.y - 0.6 + worldLoopPts[0].y) * 0.5,
      (mod2.position.z + worldLoopPts[0].z) * 0.5,
    )
    outToLoopPts[2].copy(worldLoopPts[0])

    const loopEnd = worldLoopPts[worldLoopPts.length - 1]
    loopToGatePts[0].copy(loopEnd)
    loopToGatePts[1].set(
      (loopEnd.x + mod2.position.x + GATE_LOCAL_X[0]) * 0.5,
      (loopEnd.y + mod2.position.y - 0.6) * 0.5,
      (loopEnd.z + mod2.position.z) * 0.5,
    )
    loopToGatePts[2].set(mod2.position.x + GATE_LOCAL_X[0], mod2.position.y - 0.6, mod2.position.z)

    const posAttr = conduitGeo.attributes.position
    let vIdx = 0
    vIdx = writeSampledCurve(posAttr, inToGateCurve, SEG_IN_TO_GATE, vIdx)

    // 3 vertical conduit risers connecting MOD-02 valve tops -> MOD-03 glass highway collars
    for (let g = 0; g < 3; g++) {
      const x0 = mod2.position.x + GATE_LOCAL_X[g]
      const y0 = mod2.position.y + 0.7
      const z0 = mod2.position.z
      const x1 = mod3.position.x + GATE_LOCAL_X[g]
      const y1 = mod3.position.y - 0.28
      const z1 = mod3.position.z
      for (let s = 0; s < 6; s++) {
        const a0 = s / 6
        const a1 = (s + 1) / 6
        posAttr.setXYZ(vIdx++, x0 + (x1 - x0) * a0, y0 + (y1 - y0) * a0, z0 + (z1 - z0) * a0)
        posAttr.setXYZ(vIdx++, x0 + (x1 - x0) * a1, y0 + (y1 - y0) * a1, z0 + (z1 - z0) * a1)
      }
    }

    vIdx = writeSampledCurve(posAttr, outToLoopCurve, SEG_OUT_TO_LOOP, vIdx)
    writeSampledCurve(posAttr, loopToGateCurve, SEG_LOOP_TO_GATE, vIdx)
    posAttr.needsUpdate = true

    // -------------------------------------------------------------------------
    // 7. Update Unified Vivid Flow Packets (44 packets, 1 DC)
    // -------------------------------------------------------------------------
    let pIdx = 0

    // Stream A: Input tokens x_t (Amber blocks gliding along MOD-01 -> MOD-02)
    const inScaleMul = mod1Dim ? 0.58 : 1.06
    for (let i = 0; i < INPUT_TOKEN_COUNT; i++) {
      const u = wrapUnit(tNow * 0.42 + i / INPUT_TOKEN_COUNT)
      if (u < 0.72) {
        const localU = u / 0.72
        _tmpPos.set(
          mod1.position.x - 0.68 + localU * 1.44,
          mod1.position.y - 0.06,
          mod1.position.z,
        )
        _tmpQuat.identity()
      } else {
        const bridgeU = (u - 0.72) / 0.28
        inToGateCurve.getPoint(bridgeU, _tmpPos)
        inToGateCurve.getTangent(bridgeU, _tmpTan).normalize()
        _tmpQuat.setFromUnitVectors(_xAxis, _tmpTan)
      }
      const env = smoothstep(0.0, 0.1, u) * (1 - smoothstep(0.9, 1.0, u))
      _dummy.position.copy(_tmpPos)
      _dummy.quaternion.copy(_tmpQuat)
      _dummy.scale.set(
        0.18 * env * inScaleMul,
        0.115 * env * inScaleMul,
        0.18 * env * inScaleMul,
      )
      _dummy.updateMatrix()
      packetMesh.setMatrixAt(pIdx, _dummy.matrix)

      _tmpColor.copy(colAmber)
      if (mod1Dim) _tmpColor.lerp(colMuted, 0.72)
      packetMesh.setColorAt(pIdx, _tmpColor)
      pIdx++
    }

    // Stream B: Vertical Valve <-> Glass Highway Pulses
    const liftDim = mod2Dim && mod3Dim
    const liftScaleMul = liftDim ? 0.56 : 1.05
    for (let g = 0; g < 3; g++) {
      const x0 = mod2.position.x + GATE_LOCAL_X[g]
      const y0 = mod2.position.y + 0.16
      const z0 = mod2.position.z
      const x1 = mod3.position.x + GATE_LOCAL_X[g]
      const y1 = mod3.position.y - 0.04
      const z1 = mod3.position.z
      for (let k = 0; k < 3; k++) {
        const rawU = wrapUnit(tNow * 0.65 + k / 3 + g * 0.22)
        const u = g === 2 ? 1 - rawU : rawU
        _dummy.position.set(
          x0 + (x1 - x0) * u,
          y0 + (y1 - y0) * u,
          z0 + (z1 - z0) * u,
        )
        _dummy.rotation.set(0, 0, 0)
        const env = smoothstep(0.0, 0.15, rawU) * (1 - smoothstep(0.85, 1.0, rawU))
        _dummy.scale.set(
          0.072 * env * liftScaleMul,
          0.16 * env * liftScaleMul,
          0.072 * env * liftScaleMul,
        )
        _dummy.updateMatrix()
        packetMesh.setMatrixAt(pIdx, _dummy.matrix)

        if (g === 0) _tmpColor.copy(colRose)
        else if (g === 1) _tmpColor.copy(colAmber)
        else _tmpColor.copy(colCyan)
        if (liftDim) _tmpColor.lerp(colMuted, 0.72)
        packetMesh.setColorAt(pIdx, _tmpColor)
        pIdx++
      }
    }

    // Stream C: Luminous Cyan Memory Capsules gliding smoothly inside MOD-03 Glass Highway (c_t)
    const hwScaleMul = mod3Dim ? 0.58 : 1.1
    for (let i = 0; i < HIGHWAY_CAPSULE_COUNT; i++) {
      const u = wrapUnit(tNow * 0.28 + i / HIGHWAY_CAPSULE_COUNT)
      const lx = -1.42 + u * 2.84
      const env = smoothstep(0.0, 0.08, u) * (1 - smoothstep(0.92, 1.0, u))
      const pulseBoost = 1 + 0.22 * Math.sin(u * Math.PI * 3 - wavePhase * Math.PI * 2)
      _dummy.position.set(mod3.position.x + lx, mod3.position.y, mod3.position.z)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(
        0.22 * env * hwScaleMul,
        0.11 * env * hwScaleMul * pulseBoost,
        0.11 * env * hwScaleMul * pulseBoost,
      )
      _dummy.updateMatrix()
      packetMesh.setMatrixAt(pIdx, _dummy.matrix)

      _tmpColor.copy(colCyan).lerp(colBrightWhite, 0.24 * Math.max(0, pulseBoost - 1))
      if (mod3Dim) _tmpColor.lerp(colMuted, 0.72)
      packetMesh.setColorAt(pIdx, _tmpColor)
      pIdx++
    }

    // Stream D: Electric-Blue Recurrent Hidden-State Packets (h_t -> h_{t+1}) sweeping MOD-04 Return Loop
    const loopScaleMul = mod4Dim ? 0.56 : 1.06 + 0.16 * charStrikePulse
    for (let i = 0; i < LOOP_PACKET_COUNT; i++) {
      const u = wrapUnit(tNow * 0.44 + i / LOOP_PACKET_COUNT)
      worldLoopCurve.getPoint(u, _tmpPos)
      worldLoopCurve.getTangent(u, _tmpTan).normalize()
      _tmpQuat.setFromUnitVectors(_xAxis, _tmpTan)
      const env = smoothstep(0.0, 0.08, u) * (1 - smoothstep(0.92, 1.0, u))
      const surgePos = Math.min(1, charAge * 1.45)
      const surgeDist = Math.abs(u - surgePos)
      const surgeBoost = Math.exp(-(surgeDist * surgeDist) / 0.018) * Math.exp(-charAge * 1.8)

      _dummy.position.copy(_tmpPos)
      _dummy.quaternion.copy(_tmpQuat)
      _dummy.scale.set(
        (0.18 + 0.08 * surgeBoost) * env * loopScaleMul,
        (0.095 + 0.05 * surgeBoost) * env * loopScaleMul,
        (0.095 + 0.05 * surgeBoost) * env * loopScaleMul,
      )
      _dummy.updateMatrix()
      packetMesh.setMatrixAt(pIdx, _dummy.matrix)

      _tmpColor.copy(colBlue).lerp(colCyan, 0.55 * surgeBoost)
      if (mod4Dim) _tmpColor.lerp(colMuted, 0.72)
      packetMesh.setColorAt(pIdx, _tmpColor)
      pIdx++
    }

    // Stream E: Delicate Synthesis Sparks drifting from active cursor -> newly assembled 3D atom
    const sparkGate = isTyping && visibleChars > 0 ? 1.0 : Math.max(0, 1 - holdU * 3.5)
    const sparkMul = (mod5Dim ? 0.4 : 1.0) * sparkGate
    for (let i = 0; i < SYNTH_SPARK_COUNT; i++) {
      const u = wrapUnit(tNow * 1.55 + i / SYNTH_SPARK_COUNT)
      _tmpPos.lerpVectors(_cursorWorld, _latestAtomWorld, u)
      _tmpPos.y += Math.sin(u * Math.PI) * 0.24
      _tmpPos.z += Math.sin(u * Math.PI) * 0.16
      const env = smoothstep(0.0, 0.16, u) * (1 - smoothstep(0.84, 1.0, u))

      _dummy.position.copy(_tmpPos)
      _dummy.rotation.set(tNow * 2.2 + i, tNow * 1.7, 0)
      const s = 0.068 * env * sparkMul
      _dummy.scale.set(s, s, s)
      _dummy.updateMatrix()
      packetMesh.setMatrixAt(pIdx, _dummy.matrix)

      const latestEl = activeMol.atoms[latestAtomIdx].el
      if (latestEl === 'O') _tmpColor.copy(colCpkO).lerp(colBrightWhite, 0.4)
      else if (latestEl === 'N') _tmpColor.copy(colCpkN).lerp(colBrightWhite, 0.4)
      else _tmpColor.copy(colEmerald).lerp(colBrightWhite, 0.4)

      if (mod5Dim) _tmpColor.lerp(colMuted, 0.72)
      packetMesh.setColorAt(pIdx, _tmpColor)
      pIdx++
    }

    packetMesh.instanceMatrix.needsUpdate = true
    if (packetMesh.instanceColor) packetMesh.instanceColor.needsUpdate = true
  }

  // Initialize buffers & instances before first render
  update({ dt: 0, elapsed: 0, explode: 0, speed: 1, paused: false, activeModuleId: null, theme })

  const dispose = () => {
    for (let i = 0; i < ownedTextures.length; i++) {
      ownedTextures[i].dispose()
    }
    gateShuttersMesh.dispose()
    atomMesh.dispose()
    bondMesh.dispose()
    packetMesh.dispose()
    disposeSceneResources(root)
  }

  return {
    setTheme,
    update,
    dispose,
  }
}
