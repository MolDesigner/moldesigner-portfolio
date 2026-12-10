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
  id: 'dmpnn-molecular-gnn',
  index: '/05',
  title: 'Red Neuronal de Grafos · D-MPNN (Chemprop)',
  subtitle:
    'Capas verticales 3D en banco óptico (-X → +X) sobre Fluoresceína CPK (C₂₀H₁₂O₅: xanteno arriba, lactona abajo · 20 C gris · 5 O rojo): grafo G(V,E), 58 aristas dirigidas, mensajes sin retroceso + readout h_m, matrices FFN (W₁, W₂) y ruleta sigmoide 0/1.',
  domain: 'Inteligencia Artificial Molecular',
  placement: 'Soluciones /05 / Molecular GNN Core',
  description:
    'Arquitectura Chemprop D-MPNN (Directed Message Passing Neural Network) esculpida como seis capas verticales 3D sobre un banco óptico horizontal (-X → +X) para descubrimiento de antibacterianos frente a Staphylococcus aureus: parte de la fluoresceína volumétrica CPK (C₂₀H₁₂O₅ con núcleo xanteno arriba y anillo lactona espiro-ftálida abajo, 20 carbonos en gris y 5 oxígenos en rojo), proyecta su grafo matemático G=(V,E) con barras de características x_v (133-d), desdobla 58 aristas dirigidas antiparalelas en relieve 3D, propaga mensajes sin retroceso (k ≠ w) hacia el vector huella h_m, multiplica en los bloques matriciales FFN (W₁, ReLU, W₂ → z) y clasifica en una curva sigmoide 3D con ruleta dinámica 0/1 sobre 3 dianas reales de tesis (demo ilustrativo).',
  camera: {
    position: [11.2, 5.6, 14.2],
    target: [0.2, -0.02, 0.0],
    fov: 26,
  },
  modules: [
    {
      id: 'molecule-3d-source',
      code: 'MOD-01',
      shortTitle: 'Fluoresceína CPK',
      title: 'Molécula 3D de Fluoresceína (C₂₀H₁₂O₅ · CPK)',
      role: 'Capa vertical de entrada con esferas atómicas volumétricas CPK (20 carbonos en gris y 5 oxígenos en rojo) y enlaces cilíndricos neutros —núcleo xanteno arriba (+Y) y anillo lactona espiro-ftálida colgando abajo (-Y)— montada en un marco óptico DualShell.',
      importance:
        'Ancla el banco óptico en la estructura química tridimensional real de la fluoresceína antes de proyectar horizontalmente sus átomos y enlaces hacia el grafo neuronal.',
      mechanism: 'Fluoresceína CPK 3D (20 C gris · 5 O rojo) → Rayos +X → Grafo G(V, E)',
      metric: 'C₂₀H₁₂O₅ · 20 C gris · 5 O rojo',
    },
    {
      id: 'molecular-graph-2d',
      code: 'MOD-02',
      shortTitle: 'Grafo G(V, E)',
      title: 'Extracción a Grafo G(V, E) CPK + Features (x_v, e_{vw})',
      role: 'Marco vertical DualShell con placa trasera de vidrio óptico, 25 nodos CPK en relieve 3D (C gris, O rojo), 29 enlaces covalentes y barras de rasgos atómicos x_v (133-d) extruidas hacia +X.',
      importance:
        'Preserva la identidad elemental, los 5 anillos, el carbono espiro C9 y el doble enlace carbonilo C=O en tensores matriciales de entrada para el paso de mensajes.',
      mechanism: 'Proyección +X → RDKit → G=(25, 29) · x_v ∈ ℝ¹³³ · e_{vw} ∈ ℝ¹⁴',
      metric: '25 nodos CPK · 133-d / 14-d',
    },
    {
      id: 'directed-edges-init',
      code: 'MOD-03',
      shortTitle: '58 Aristas eᵈ_{vw}',
      title: '58 Aristas Dirigidas Antiparalelas en Relieve 3D',
      role: 'Desdobla cada uno de los 29 enlaces covalentes {v,w} en dos rieles antiparalelos v→w y w→v desplazados en YZ y en relieve ±X con 58 puntas direccionales 3D.',
      importance:
        'Separar ambos sentidos en profundidad permite que la red codifique mensajes asimétricos entre el xanteno superior y la lactona espiro inferior desde h⁰_{vw}.',
      mechanism: 'eᵈ_{vw} = [x_v ‖ e_{vw}] ∈ ℝ¹⁴⁷ → h⁰_{vw} = τ(W_i · eᵈ_{vw})',
      metric: '58 canales 3D (2|E| · ±X)',
    },
    {
      id: 'directed-message-passing',
      code: 'MOD-04',
      shortTitle: 'Mensajes + h_m',
      title: 'Paso de Mensajes Sin Retroceso (k ≠ w) + Readout h_m',
      role: 'Cámara vertical donde 63 cápsulas luminosas recorren los 5 anillos sin eco inverso (k ≠ w), cargan capacitores h^{t+1}_{vw} y proyectan en +X las barras 3D del vector huella molecular h_m = [h′_m ‖ x_m].',
      importance:
        'Suprimir k = w evita rebotes redundantes entre pares de átomos y condensa subestructuras locales junto con descriptores globales RDKit hacia las matrices FFN.',
      mechanism: 'h^{t+1}_{vw} = τ(h⁰_{vw} + W_h Σ_{k≠w} h^t_{kv}) → h_m = [Σh_v ‖ x_m]',
      metric: 'T pasos · k ≠ w · h′_m + x_m',
    },
    {
      id: 'molecular-readout-pool',
      code: 'MOD-05',
      shortTitle: 'Matrices FFN W₁·W₂',
      title: 'Bloques Matriciales FFN Volumétricos (W₁, ReLU, W₂)',
      role: 'Dos placas matriciales 3D translúcidas (W₁ de 6×5 y W₂ de 5×3 con vóxeles de activación extruidos en +X) flanqueadas por columnas de neuronas esféricas (h_m → ReLU → logits z) y sinapsis luminosas.',
      importance:
        'Visualiza explícitamente el álgebra matricial de la red neuronal feed-forward que transforma la huella molecular en logits multitarea para las dianas de S. aureus.',
      mechanism: 'h_m → [W₁] → a₁ = ReLU(W₁·h_m) → [W₂] → z = (z₁, z₂, z₃)',
      metric: 'W₁ (6×5) · ReLU · W₂ (5×3)',
    },
    {
      id: 'ffn-property-predictor',
      code: 'MOD-06',
      shortTitle: 'Ruleta Sigmoide 0/1',
      title: 'Curva Sigmoide 3D σ(z) y Ruleta Dinámica (0 / 1)',
      role: 'Curva sigmoide 3D σ(z) = 1/(1+e⁻ᶻ) recorrida por una esfera luminosa junto a una ruleta porcentual flotante sin marco que gira entre 0% y 100% hasta fijar 1 · ACTIVO o 0 · INACTIVO (demo ilustrativo sobre 3 dianas de S. aureus).',
      importance:
        'Convierte los logits continuos en probabilidades calibradas de bioactividad para priorizar compuestos frente a NadD (AID 602399), UgtP ΔugtP (AID 1259309) y UgtP WT (AID 1259311).',
      mechanism: 'ŷ = σ(z) = 1 / (1 + e⁻ᶻ) ∈ (0, 1) · Demo 3 dianas S. aureus',
      metric: '0 ↔ 1 · σ(z) % · 3 dianas',
    },
  ],
}

// -----------------------------------------------------------------------------
// Exact Molecular Graph Topology: Fluorescein (C20H12O5)
// SMILES: C1=CC=C2C(=C1)C(=O)OC23C4=C(C=C(C=C4)O)OC5=C3C=CC(=C5)O
// 25 Heavy Atoms (20 C, 5 O), 29 Covalent Bonds, 58 Antiparallel Directed Edges (2|E|)
// Upright vertical YZ-plane mapping:
//   x = 0,  y = -rawZ * MOL_SCALE  (Xanthene TOP +Y, Spiro-Phthalide Lactone BOTTOM -Y!),
//   z =  rawX * MOL_SCALE  (spans horizontally across the vertical layer)
// -----------------------------------------------------------------------------
const ATOMS_RAW = [
  [-0.5605, 0.9207, 'C', 'aromC'], // v0  (Phthalide benzene bottom C)
  [-0.7956, 0.6011, 'C', 'aromC'], // v1  (Phthalide benzene C)
  [-0.6329, 0.2402, 'C', 'aromC'], // v2  (Phthalide benzene C)
  [-0.2351, 0.1989, 'C', 'aromC'], // v3  (Phthalide-lactone fusion C)
  [0.0, 0.5185, 'C', 'aromC'], // v4  (Phthalide-lactone fusion C)
  [-0.1627, 0.8794, 'C', 'aromC'], // v5  (Phthalide benzene bottom C)
  [0.3804, 0.3964, 'C', 'lactoneC'], // v6  (Lactone carbonyl C)
  [0.6717, 0.6054, 'O', 'carbonylO'], // v7  (Carbonyl =O — bottom)
  [0.3804, 0.0014, 'O', 'lactoneO'], // v8  (Lactone ring -O-)
  [0.0, -0.1207, 'C', 'spiro'], // v9  (Spiro C — T=3 hop expansion pivot)
  [0.3464, -0.3207, 'C', 'aromC'], // v10 (Xanthene right fusion C)
  [0.3464, -0.7207, 'C', 'aromC'], // v11 (Xanthene right fusion C)
  [0.6928, -0.9207, 'C', 'aromC'], // v12 (Xanthene right C — top)
  [1.0392, -0.7207, 'C', 'aromC'], // v13 (Xanthene right phenolic C)
  [1.0392, -0.3207, 'C', 'aromC'], // v14 (Xanthene right C)
  [0.6928, -0.1207, 'C', 'aromC'], // v15 (Xanthene right C)
  [1.3856, -0.9207, 'O', 'phenolicO'], // v16 (Right phenolic -OH — top)
  [0.0, -0.9207, 'O', 'xantheneO'], // v17 (Xanthene pyran -O- — top center)
  [-0.3464, -0.7207, 'C', 'aromC'], // v18 (Xanthene left fusion C)
  [-0.3464, -0.3207, 'C', 'aromC'], // v19 (Xanthene left fusion C)
  [-0.6928, -0.1207, 'C', 'aromC'], // v20 (Xanthene left C)
  [-1.0392, -0.3207, 'C', 'aromC'], // v21 (Xanthene left C)
  [-1.0392, -0.7207, 'C', 'aromC'], // v22 (Xanthene left phenolic C)
  [-0.6928, -0.9207, 'C', 'aromC'], // v23 (Xanthene left C — top)
  [-1.3856, -0.9207, 'O', 'phenolicO'], // v24 (Left phenolic -OH — top)
]

// [u, v, bondOrder] — 29 exact covalent bonds matching RDKit SMILES
const BONDS = [
  [0, 1, 1.5],
  [1, 2, 1.5],
  [2, 3, 1.5],
  [3, 4, 1.5],
  [4, 5, 1.5],
  [4, 6, 1.0],
  [6, 7, 2.0], // Carbonyl C=O double bond
  [6, 8, 1.0],
  [8, 9, 1.0],
  [9, 10, 1.0],
  [10, 11, 1.5],
  [11, 12, 1.5],
  [12, 13, 1.5],
  [13, 14, 1.5],
  [14, 15, 1.5],
  [13, 16, 1.0], // Right phenolic C-OH
  [11, 17, 1.0], // Xanthene C-O
  [17, 18, 1.0], // Xanthene O-C
  [18, 19, 1.5],
  [19, 20, 1.5],
  [20, 21, 1.5],
  [21, 22, 1.5],
  [22, 23, 1.5],
  [22, 24, 1.0], // Left phenolic C-OH
  [5, 0, 1.5],
  [9, 3, 1.0], // Spiro C9-C3
  [19, 9, 1.0], // Spiro C19-C9
  [15, 10, 1.5],
  [23, 18, 1.5],
]

// Consistent vertical YZ scale across MOD-01..MOD-04 so all 4 molecular slices align 1:1
const MOL_SCALE = 0.82
const ATOMS_YZ = ATOMS_RAW.map(([rx, rz, el, role]) => [
  0,
  -rz * MOL_SCALE, // +Y = Xanthene 3-ring top; -Y = Spiro-Phthalide lactone bottom!
  rx * MOL_SCALE, // Z spans horizontally across each standing YZ optical layer
  el,
  role,
])

// 30 3D bond cylinder descriptors (29 covalent bonds + twin rod for C6=O7 double bond)
const BONDS_3D_SPECS = []
for (let b = 0; b < BONDS.length; b++) {
  const [u, v, order] = BONDS[b]
  if (order >= 2.0) {
    BONDS_3D_SPECS.push({ u, v, order, offsetSign: -1 })
    BONDS_3D_SPECS.push({ u, v, order, offsetSign: 1 })
  } else {
    BONDS_3D_SPECS.push({ u, v, order, offsetSign: 0 })
  }
}

const LATERAL_OFFSET_YZ = 0.032
const ANTIPARALLEL_RELIEF_X = 0.055 // ±X 3D relief separating v->w vs w->v in MOD-03
const HOP_PIVOT_ATOM = 9 // Spiro carbon C9
const HOP_CYCLE_SEC = 5.4
const RESIDUAL_BASE_SX = 0.45

// 13 Non-backtracking walk groups covering 100% of all 58 directed edges (k != w strictly)
const WALK_SPECS = [
  { nodes: [18, 19, 20, 21, 22, 23, 18], closed: true, speed: 0.145, packets: 5 },
  { nodes: [18, 23, 22, 21, 20, 19, 18], closed: true, speed: 0.138, packets: 5 },
  { nodes: [9, 10, 11, 17, 18, 19, 9], closed: true, speed: 0.148, packets: 5 },
  { nodes: [9, 19, 18, 17, 11, 10, 9], closed: true, speed: 0.14, packets: 5 },
  { nodes: [10, 11, 12, 13, 14, 15, 10], closed: true, speed: 0.143, packets: 5 },
  { nodes: [10, 15, 14, 13, 12, 11, 10], closed: true, speed: 0.136, packets: 5 },
  { nodes: [9, 8, 6, 4, 3, 9], closed: true, speed: 0.165, packets: 4 },
  { nodes: [9, 3, 4, 6, 8, 9], closed: true, speed: 0.158, packets: 4 },
  { nodes: [0, 1, 2, 3, 4, 5, 0], closed: true, speed: 0.142, packets: 5 },
  { nodes: [0, 5, 4, 3, 2, 1, 0], closed: true, speed: 0.135, packets: 5 },
  { nodes: [24, 22, 21, 20, 19, 9, 8, 6, 7], closed: false, speed: 0.118, packets: 5 },
  { nodes: [7, 6, 4, 3, 9, 10, 15, 14, 13, 16], closed: false, speed: 0.112, packets: 5 },
  { nodes: [16, 13, 12, 11, 17, 18, 23, 22, 24], closed: false, speed: 0.116, packets: 5 },
]

// 16 key atoms for glowing horizontal registration rays across MOD-02 -> MOD-03 -> MOD-04
const REG_ATOM_INDICES = [24, 22, 20, 18, 17, 1, 3, 5, 9, 8, 6, 7, 10, 12, 14, 16]

// MOD-04 Output Face: 16 raised 3D Molecular Fingerprint & RDKit Descriptor bars h_m = cat(h'_m, x_m)
const LEARNED_FP_COUNT = 12
const RDKIT_DESC_COUNT = 4
const FINGERPRINT_COUNT = LEARNED_FP_COUNT + RDKIT_DESC_COUNT // 16
const RDKIT_PROFILE = [0.84, 0.72, 0.9, 0.68]

// -----------------------------------------------------------------------------
// MOD-05: Sculpted 3D Volumetric Neural Matrix Slabs (W1, W2) + 3D Neuron Columns
// Stacked sequentially along X as upright YZ slices just like CNN feature-map slabs!
// h_m (6) -> W1 (6x5 = 30) -> Hidden ReLU (5) -> W2 (5x3 = 15) -> Logit z (3)
// -----------------------------------------------------------------------------
const FFN_IN_COUNT = 6 // 4 learned h'_m + 2 RDKit descriptors x_m
const FFN_HID_COUNT = 5 // Hidden ReLU column
const FFN_OUT_COUNT = 3 // 3 S. aureus target logits z_0, z_1, z_2
const FFN_TOTAL_NEURONS = FFN_IN_COUNT + FFN_HID_COUNT + FFN_OUT_COUNT // 14

const W1_ROWS = FFN_IN_COUNT // 6 along Y
const W1_COLS = FFN_HID_COUNT // 5 along Z
const W1_CELLS = W1_ROWS * W1_COLS // 30
const W2_ROWS = FFN_HID_COUNT // 5 along Y
const W2_COLS = FFN_OUT_COUNT // 3 along Z
const W2_CELLS = W2_ROWS * W2_COLS // 15
const TOTAL_MATRIX_CELLS = W1_CELLS + W2_CELLS // 45

const FFN_IN_X = -0.66
const W1_X = -0.32
const FFN_HID_X = 0.0
const W2_X = 0.32
const FFN_OUT_X = 0.66

const W1_DY = 0.24
const W1_DZ = 0.22
const W2_DY = 0.27
const W2_DZ = 0.28

const FFN_IN_YS = [0.6, 0.36, 0.12, -0.12, -0.36, -0.6]
const FFN_HID_YS = [0.54, 0.27, 0.0, -0.27, -0.54]
const FFN_OUT_YS = [0.42, 0.0, -0.42]

// -----------------------------------------------------------------------------
// MOD-06: Upright 3D Sigmoid S-Curve & Dynamic 0/1 Roulette Targets
// Real S. aureus thesis targets — clearly labeled as illustrative prediction demo
// -----------------------------------------------------------------------------
const SIGMOID_Z_MIN = -5.0
const SIGMOID_Z_MAX = 5.0
const SIGMOID_X_HALF = 0.66
const SIGMOID_Y_BOTTOM = -0.78
const SIGMOID_Y_TOP = -0.02
const SIGMOID_CURVE_SEGMENTS = 48

const ROULETTE_CYCLE_SEC = 4.6
const ROULETTE_TARGETS = [
  {
    aid: 'AID 602399',
    targetName: 'NadD',
    prob: 0.924,
    logit: Math.log(0.924 / (1 - 0.924)), // +2.498
    active: true,
    logitIdx: 0,
  },
  {
    aid: 'AID 1259309',
    targetName: 'UgtP ΔugtP',
    prob: 0.142,
    logit: Math.log(0.142 / (1 - 0.142)), // -1.799
    active: false,
    logitIdx: 1,
  },
  {
    aid: 'AID 1259311',
    targetName: 'UgtP WT',
    prob: 0.847,
    logit: Math.log(0.847 / (1 - 0.847)), // +1.711
    active: true,
    logitIdx: 2,
  },
]

const PROJ_SAMPLES = 10
const FFN_OUT_SAMPLES = 10

const MSG_PACKET_COUNT = 63
const EXTRACT_PACKET_COUNT = ATOMS_RAW.length // 25
const REG_PACKET_COUNT = REG_ATOM_INDICES.length // 16
const READOUT_PACKET_COUNT = 12 // 2 per readout curve
const LOGIT_PACKET_COUNT = 9 // 3 per logit curve
const TOTAL_FLOW_PACKETS =
  MSG_PACKET_COUNT +
  EXTRACT_PACKET_COUNT +
  REG_PACKET_COUNT +
  READOUT_PACKET_COUNT +
  LOGIT_PACKET_COUNT // 125

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function wrapUnit(val) {
  return ((val % 1) + 1) % 1
}

function seededUnit(seed) {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return s - Math.floor(s)
}

function sigmoid(z) {
  return 1 / (1 + Math.exp(-z))
}

function normalizeForMerge(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (g !== geo) geo.dispose()
  return g
}

export function createSceneContent({ THREE, scene, theme = 'dark' }) {
  const root = new THREE.Group()
  scene.add(root)

  const palInit = getPalette(theme)

  // ---------------------------------------------------------------------------
  // Static Build-time Geometry Helpers
  // ---------------------------------------------------------------------------
  const _buildMat = new THREE.Matrix4()
  const _buildQuat = new THREE.Quaternion()
  const _buildScale = new THREE.Vector3(1, 1, 1)
  const _buildY = new THREE.Vector3(0, 1, 0)
  const _buildX = new THREE.Vector3(1, 0, 0)

  const buildMergedGeometry = (parts) => {
    const normalized = parts.map(normalizeForMerge)
    const merged = mergeGeometries(normalized, false)
    for (let i = 0; i < normalized.length; i++) {
      normalized[i].dispose()
    }
    return merged
  }

  const buildMergedShell = (parts, opts) => {
    const merged = buildMergedGeometry(parts)
    return createDualShell(merged, { theme, edgeThreshold: 16, ...opts })
  }

  const makeBox = (w, h, d, x, y, z) => {
    const g = new THREE.BoxGeometry(w, h, d)
    if (x !== 0 || y !== 0 || z !== 0) g.translate(x, y, z)
    return g
  }

  // Oriented 3D strut in the YZ plane whose local +Y aligns with dirInYZ
  const makeYZStrut = (thicknessX, length, widthYZ, midPos, dirInYZ) => {
    const g = new THREE.BoxGeometry(thicknessX, length, widthYZ)
    _buildQuat.setFromUnitVectors(_buildY, dirInYZ)
    _buildMat.compose(midPos, _buildQuat, _buildScale)
    g.applyMatrix4(_buildMat)
    return g
  }

  // ---------------------------------------------------------------------------
  // Precompute Upright YZ Molecular Vectors, 58 Antiparallel Directed Edges & Walks
  // ---------------------------------------------------------------------------
  const atomVecs = ATOMS_YZ.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  const dirEdges = []
  const edgeIndexByKey = new Map()

  for (let b = 0; b < BONDS.length; b++) {
    const [u, v, order] = BONDS[b]
    const pairs = [
      [u, v],
      [v, u],
    ]
    for (let p = 0; p < 2; p++) {
      const from = pairs[p][0]
      const to = pairs[p][1]
      const aPos = atomVecs[from]
      const bPos = atomVecs[to]
      const dir = new THREE.Vector3().subVectors(bPos, aPos)
      const len = dir.length()
      dir.divideScalar(len)

      // In-plane YZ perpendicular for antiparallel twin channel separation
      const perp = new THREE.Vector3(0, -dir.z, dir.y)
      const offsetYZ = perp.clone().multiplyScalar(LATERAL_OFFSET_YZ)
      const reliefX = p === 0 ? ANTIPARALLEL_RELIEF_X : -ANTIPARALLEL_RELIEF_X

      const startPos = aPos.clone().add(offsetYZ)
      const endPos = bPos.clone().add(offsetYZ)
      const midPos = startPos.clone().add(endPos).multiplyScalar(0.5)
      const chevronPos = startPos.clone().lerp(endPos, 0.65)
      const chevronQuat = new THREE.Quaternion().setFromUnitVectors(_buildY, dir)
      const angleYZ = Math.atan2(dir.z, dir.y)

      const edgeIdx = dirEdges.length
      dirEdges.push({
        index: edgeIdx,
        reverseIdx: edgeIdx ^ 1,
        polarity: p,
        reliefX,
        bondIdx: b,
        order,
        from,
        to,
        len,
        dir,
        startPos,
        endPos,
        midPos,
        chevronPos,
        chevronQuat,
        angleYZ,
      })
      edgeIndexByKey.set(`${from}->${to}`, edgeIdx)
    }
  }

  // Precompute strict non-backtracking T=3 hop expansion tree from spiro pivot atom C9
  const atomHop = new Int8Array(ATOMS_RAW.length)
  atomHop.fill(99)
  atomHop[HOP_PIVOT_ATOM] = 0
  const edgeHop = new Int8Array(dirEdges.length)
  const bfsQueue = [HOP_PIVOT_ATOM]
  for (let head = 0; head < bfsQueue.length; head++) {
    const u = bfsQueue[head]
    const depth = atomHop[u]
    if (depth >= 3) continue
    for (let i = 0; i < dirEdges.length; i++) {
      const e = dirEdges[i]
      if (e.from !== u) continue
      const v = e.to
      if (atomHop[v] > depth) {
        edgeHop[i] = depth + 1
        if (atomHop[v] === 99) {
          atomHop[v] = depth + 1
          bfsQueue.push(v)
        }
      }
    }
  }

  // Build C1-continuous corner-blended walk segments for all 13 non-backtracking walks in YZ
  const walks = WALK_SPECS.map((spec) => {
    const edgeIds = []
    for (let i = 0; i < spec.nodes.length - 1; i++) {
      const key = `${spec.nodes[i]}->${spec.nodes[i + 1]}`
      edgeIds.push(edgeIndexByKey.get(key))
    }
    const segCount = edgeIds.length
    const segments = edgeIds.map((edgeIdx, s) => {
      const e = dirEdges[edgeIdx]
      const prevIdx = s > 0 ? edgeIds[s - 1] : spec.closed ? edgeIds[segCount - 1] : -1
      const nextIdx = s < segCount - 1 ? edgeIds[s + 1] : spec.closed ? edgeIds[0] : -1

      const cornerStart =
        prevIdx >= 0
          ? dirEdges[prevIdx].endPos.clone().add(e.startPos).multiplyScalar(0.5)
          : e.startPos.clone()
      const cornerEnd =
        nextIdx >= 0
          ? e.endPos.clone().add(dirEdges[nextIdx].startPos).multiplyScalar(0.5)
          : e.endPos.clone()
      const pA = e.startPos.clone().lerp(e.endPos, 0.22)
      const pB = e.startPos.clone().lerp(e.endPos, 0.78)

      return {
        edgeIdx,
        from: e.from,
        to: e.to,
        dir: e.dir,
        reliefX: e.reliefX * 0.6,
        startPos: e.startPos,
        endPos: e.endPos,
        cornerStart,
        cornerEnd,
        pA,
        pB,
        hasPrev: prevIdx >= 0,
        hasNext: nextIdx >= 0,
      }
    })
    return {
      closed: spec.closed,
      speed: spec.speed,
      packets: spec.packets,
      segCount,
      segments,
    }
  })

  // Precompute deterministic descriptors for all flow packets
  const msgPackets = []
  for (let w = 0; w < walks.length; w++) {
    const walk = walks[w]
    for (let p = 0; p < walk.packets; p++) {
      const idx = msgPackets.length
      const jitter = seededUnit(idx * 4.17 + 1.3) * 0.032
      msgPackets.push({
        walkIdx: w,
        phase: wrapUnit(p / walk.packets + w * 0.071 + jitter),
        speedMul: 0.94 + seededUnit(idx * 7.23 + 3.1) * 0.12,
      })
    }
  }

  const extractPackets = []
  for (let i = 0; i < EXTRACT_PACKET_COUNT; i++) {
    extractPackets.push({
      atomIdx: i,
      phase: wrapUnit(i / EXTRACT_PACKET_COUNT + seededUnit(i * 5.19 + 0.7) * 0.07),
      speed: 0.36 + seededUnit(i * 2.77 + 4.1) * 0.07,
    })
  }

  const regPackets = []
  for (let i = 0; i < REG_PACKET_COUNT; i++) {
    regPackets.push({
      atomIdx: REG_ATOM_INDICES[i],
      phase: wrapUnit(i / REG_PACKET_COUNT + seededUnit(i * 4.37 + 1.9) * 0.09),
      speed: 0.34 + seededUnit(i * 2.41 + 6.3) * 0.06,
    })
  }

  const readoutPackets = []
  for (let i = 0; i < READOUT_PACKET_COUNT; i++) {
    const curveIdx = i % FFN_IN_COUNT
    const slot = Math.floor(i / FFN_IN_COUNT)
    readoutPackets.push({
      curveIdx,
      phase: wrapUnit(slot * 0.5 + curveIdx * 0.14 + seededUnit(i * 5.71 + 2.1) * 0.06),
      speed: 0.34 + seededUnit(i * 3.13 + 8.9) * 0.05,
    })
  }

  const logitPackets = []
  for (let i = 0; i < LOGIT_PACKET_COUNT; i++) {
    const curveIdx = i % FFN_OUT_COUNT
    const slot = Math.floor(i / FFN_OUT_COUNT)
    logitPackets.push({
      curveIdx,
      phase: wrapUnit(slot * 0.333 + curveIdx * 0.11 + seededUnit(i * 6.41 + 4.7) * 0.04),
      speed: 0.38 + seededUnit(i * 2.89 + 5.5) * 0.05,
    })
  }

  // Deterministic weight tables for W1 (6x5) and W2 (5x3)
  const w1Weights = new Float32Array(W1_CELLS)
  for (let i = 0; i < W1_CELLS; i++) {
    w1Weights[i] = seededUnit(i * 9.13 + 2.7) * 2 - 1
  }
  const w2Weights = new Float32Array(W2_CELLS)
  for (let i = 0; i < W2_CELLS; i++) {
    w2Weights[i] = seededUnit(i * 13.71 + 5.3) * 2 - 1
  }

  // ---------------------------------------------------------------------------
  // 0. Swiss Architectural Datum Plane & Sleek Horizontal Optical Bench Rail (2 DC)
  // ---------------------------------------------------------------------------
  const datum = createDatumPlane(-1.35, 18, theme)
  root.add(datum.mesh)

  const benchParts = [
    makeBox(9.2, 0.08, 0.44, 0.05, -1.14, 0),
    makeBox(9.0, 0.035, 0.24, 0.05, -1.08, 0),
  ]
  const benchGeo = buildMergedGeometry(benchParts)
  const benchMat = new THREE.MeshStandardMaterial({
    color: palInit.bodyMuted,
    roughness: palInit.metalRoughness,
    metalness: palInit.metalness,
  })
  benchMat.userData.shellVariant = 'muted'
  const benchRailMesh = new THREE.Mesh(benchGeo, benchMat)
  root.add(benchRailMesh)

  // ---------------------------------------------------------------------------
  // 1. MOD-01: Standing Vertical 3D CPK Fluorescein Layer (Xanthene TOP, Lactone BOTTOM)
  // (4 DC = Thick 0.22 DualShell Optical Frame [2 DC] + Volumetric 3D CPK Spheres + Thick 3D Bonds)
  // ---------------------------------------------------------------------------
  const mod1 = new THREE.Group()
  mod1.userData.moduleId = 'molecule-3d-source'
  mod1.userData.homePos = new THREE.Vector3(-3.95, 0.0, 0.0)
  mod1.userData.explodeOffset = new THREE.Vector3(-1.05, 0.08, 0.0)
  mod1.userData.accent = 'blue'
  mod1.position.copy(mod1.userData.homePos)

  const mod1FrameParts = [
    // Thick sculpted 0.22 X-depth perimeter rails framing the vertical YZ Fluorescein molecule
    makeBox(0.22, 0.12, 2.72, 0, 0.98, 0),
    makeBox(0.22, 0.12, 2.72, 0, -0.98, 0),
    makeBox(0.22, 1.84, 0.12, 0, 0, 1.3),
    makeBox(0.22, 1.84, 0.12, 0, 0, -1.3),
    // 4 chunky machined corner clamping blocks + optical bench pedestal foot
    makeBox(0.28, 0.22, 0.22, 0, 0.94, 1.26),
    makeBox(0.28, 0.22, 0.22, 0, 0.94, -1.26),
    makeBox(0.28, 0.22, 0.22, 0, -0.94, 1.26),
    makeBox(0.28, 0.22, 0.22, 0, -0.94, -1.26),
    makeBox(0.26, 0.14, 0.54, 0, -1.04, 0),
  ]
  mod1.add(
    buildMergedShell(mod1FrameParts, {
      variant: 'primary',
      moduleId: 'molecule-3d-source',
    }),
  )

  // Chunky Volumetric 3D CPK Atoms (SphereGeometry r=0.112, glossy/satin PBR, 20 C gray + 5 O red, 1 DC)
  const mol3dAtomGeo = new THREE.SphereGeometry(0.112, 24, 18)
  const mol3dAtomMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.18 : 0.26,
    metalness: palInit.isDark ? 0.2 : 0.08,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  })
  const mol3dAtomsMesh = new THREE.InstancedMesh(mol3dAtomGeo, mol3dAtomMat, ATOMS_YZ.length)
  mol3dAtomsMesh.userData.moduleId = 'molecule-3d-source'
  mol3dAtomsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod1.add(mol3dAtomsMesh)

  // Thick Volumetric 3D Cylindrical Covalent Bond Rods (r=0.036, twin rods for C6=O7, 1 DC)
  const mol3dBondGeo = new THREE.CylinderGeometry(0.036, 0.036, 1.0, 12)
  const mol3dBondMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.24 : 0.36,
    metalness: palInit.isDark ? 0.48 : 0.24,
  })
  const mol3dBondsMesh = new THREE.InstancedMesh(mol3dBondGeo, mol3dBondMat, BONDS_3D_SPECS.length)
  mol3dBondsMesh.userData.moduleId = 'molecule-3d-source'
  mol3dBondsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod1.add(mol3dBondsMesh)
  root.add(mod1)

  // ---------------------------------------------------------------------------
  // 2. MOD-02: Standing Vertical 3D Graph Layer G(V, E) CPK + Optical Glass + Extruded x_v Bars
  // (4 DC = DualShell Frame+Bonds+Extruded x_v Bars [2 DC] + Optical Glass Backplate + CPK Nodes)
  // ---------------------------------------------------------------------------
  const mod2 = new THREE.Group()
  mod2.userData.moduleId = 'molecular-graph-2d'
  mod2.userData.homePos = new THREE.Vector3(-2.42, 0.0, 0.0)
  mod2.userData.explodeOffset = new THREE.Vector3(-0.62, -0.06, 0.0)
  mod2.userData.accent = 'blue'
  mod2.position.copy(mod2.userData.homePos)

  const mod2Parts = [
    // Thick 0.18 X-depth machined vertical perimeter frame + bench pedestal foot
    makeBox(0.18, 0.1, 2.7, 0, 0.98, 0),
    makeBox(0.18, 0.1, 2.7, 0, -0.98, 0),
    makeBox(0.18, 1.86, 0.1, 0, 0, 1.3),
    makeBox(0.18, 1.86, 0.1, 0, 0, -1.3),
    makeBox(0.22, 0.12, 0.48, 0, -1.04, 0),
  ]

  // 29 Covalent Bond Struts in YZ plane + Extruded 3D Feature Bars (x_v 133-d) protruding forward in +X
  const _bMid = new THREE.Vector3()
  const _bDir = new THREE.Vector3()
  const _bPerp = new THREE.Vector3()
  const _bOff = new THREE.Vector3()

  for (let b = 0; b < BONDS.length; b++) {
    const [u, v, order] = BONDS[b]
    const aPos = atomVecs[u]
    const bPos = atomVecs[v]
    _bMid.addVectors(aPos, bPos).multiplyScalar(0.5)
    _bMid.x = 0.02
    _bDir.subVectors(bPos, aPos)
    const len = _bDir.length()
    _bDir.divideScalar(len)
    const strutLen = Math.max(0.05, len - 0.11)

    if (order >= 2.0) {
      _bPerp.set(0, -_bDir.z, _bDir.y)
      for (const side of [-1, 1]) {
        _bOff.copy(_bMid).addScaledVector(_bPerp, side * 0.025)
        mod2Parts.push(makeYZStrut(0.036, strutLen, 0.022, _bOff, _bDir))
      }
    } else {
      mod2Parts.push(makeYZStrut(0.036, strutLen, 0.034, _bMid, _bDir))
      if (order === 1.5) {
        for (const off of [-0.048, 0.048]) {
          _bOff.copy(_bMid).addScaledVector(_bDir, off)
          mod2Parts.push(makeYZStrut(0.048, 0.018, 0.052, _bOff, _bDir))
        }
      }
    }
  }

  // Extruded 3D Feature Bars (x_v 133-d) protruding forward along +X around every graph node
  for (let i = 0; i < ATOMS_YZ.length; i++) {
    const [, ay, az, el, role] = ATOMS_YZ[i]
    const isKey = el === 'O' || role === 'spiro'
    for (let f = 0; f < 3; f++) {
      const ang = (f * Math.PI * 2) / 3 + 0.35
      const barLenX = (isKey ? 0.12 : 0.075) + seededUnit(i * 11.3 + f * 3.7) * 0.055
      const bar = new THREE.BoxGeometry(barLenX, 0.02, 0.02)
      bar.translate(
        0.04 + barLenX * 0.5,
        ay + Math.cos(ang) * 0.088,
        az + Math.sin(ang) * 0.088,
      )
      mod2Parts.push(bar)
    }
  }

  mod2.add(
    buildMergedShell(mod2Parts, {
      variant: 'primary',
      moduleId: 'molecular-graph-2d',
    }),
  )

  // Recessed Optical Glass Backplate (1 DC)
  const mod2GlassGeo = makeBox(0.028, 1.82, 2.48, -0.05, 0, 0)
  const mod2GlassMat = new THREE.MeshPhysicalMaterial({
    color: palInit.glass,
    roughness: 0.12,
    metalness: 0.05,
    transparent: true,
    opacity: palInit.isDark ? 0.16 : 0.28,
    depthWrite: false,
  })
  mod2GlassMat.userData.shellVariant = 'glass'
  const mod2GlassMesh = new THREE.Mesh(mod2GlassGeo, mod2GlassMat)
  mod2GlassMesh.userData.moduleId = 'molecular-graph-2d'
  mod2.add(mod2GlassMesh)

  // 25 Raised 3D CPK Octagonal Graph Node Rings/Cylinders protruding along +X (20 C gray + 5 O red, 1 DC)
  const mod2AtomGeo = new THREE.CylinderGeometry(0.074, 0.084, 0.11, 10)
  mod2AtomGeo.rotateZ(Math.PI / 2)
  const mod2AtomMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.24 : 0.34,
    metalness: palInit.isDark ? 0.26 : 0.12,
  })
  const mod2GraphAtomsMesh = new THREE.InstancedMesh(mod2AtomGeo, mod2AtomMat, ATOMS_YZ.length)
  mod2GraphAtomsMesh.userData.moduleId = 'molecular-graph-2d'
  mod2GraphAtomsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod2.add(mod2GraphAtomsMesh)
  root.add(mod2)

  // ---------------------------------------------------------------------------
  // 3. MOD-03: Standing Vertical 3D Layer — 58 Antiparallel Directed Edges e^d_{vw}
  // (2 DC = Sculpted 3D Frame + 58 Twin Offset ±X Relief Rails + 58 3D Arrowheads)
  // ---------------------------------------------------------------------------
  const mod3 = new THREE.Group()
  mod3.userData.moduleId = 'directed-edges-init'
  mod3.userData.homePos = new THREE.Vector3(-0.92, 0.0, 0.0)
  mod3.userData.explodeOffset = new THREE.Vector3(-0.2, 0.06, 0.0)
  mod3.userData.accent = 'blue'
  mod3.position.copy(mod3.userData.homePos)

  const mod3PrimaryParts = [
    makeBox(0.18, 0.09, 2.7, 0, 0.98, 0),
    makeBox(0.18, 0.09, 2.7, 0, -0.98, 0),
    makeBox(0.18, 1.86, 0.09, 0, 0, 1.3),
    makeBox(0.18, 1.86, 0.09, 0, 0, -1.3),
    makeBox(0.22, 0.12, 0.48, 0, -1.04, 0),
  ]
  const _railPos = new THREE.Vector3()
  for (let i = 0; i < dirEdges.length; i++) {
    const e = dirEdges[i]
    _railPos.set(e.reliefX, e.midPos.y, e.midPos.z)
    mod3PrimaryParts.push(
      makeYZStrut(0.022, Math.max(0.06, e.len - 0.1), 0.018, _railPos, e.dir),
    )
  }
  const mod3RailsGeo = buildMergedGeometry(mod3PrimaryParts)
  const mod3RailsMat = new THREE.MeshStandardMaterial({
    color: palInit.bodyPrimary,
    emissive: palInit.blue,
    emissiveIntensity: 0,
    roughness: palInit.metalRoughness,
    metalness: palInit.metalness,
  })
  mod3RailsMat.userData.shellVariant = 'primary'
  const mod3RailsMesh = new THREE.Mesh(mod3RailsGeo, mod3RailsMat)
  mod3RailsMesh.userData.moduleId = 'directed-edges-init'
  mod3.add(mod3RailsMesh)

  // 58 Sculpted 3D Antiparallel Directional Arrowheads offset at ±0.055 X (1 DC)
  const chevronGeo = new THREE.ConeGeometry(0.052, 0.13, 12)
  const chevronMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.24 : 0.4,
    metalness: palInit.isDark ? 0.26 : 0.1,
  })
  const chevronMesh = new THREE.InstancedMesh(chevronGeo, chevronMat, dirEdges.length)
  chevronMesh.userData.moduleId = 'directed-edges-init'
  chevronMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod3.add(chevronMesh)
  root.add(mod3)

  // ---------------------------------------------------------------------------
  // 4. MOD-04: Standing Vertical 3D Directed Message Chamber (k != w) + Readout h_m Bars
  // (2 DC = Sculpted 3D Chamber Calipers & Readout Rack + Unified 99-Instance State/Readout Mesh)
  // ---------------------------------------------------------------------------
  const mod4 = new THREE.Group()
  mod4.userData.moduleId = 'directed-message-passing'
  mod4.userData.homePos = new THREE.Vector3(0.62, 0.0, 0.0)
  mod4.userData.explodeOffset = new THREE.Vector3(0.22, -0.06, 0.0)
  mod4.userData.accent = 'blue'
  mod4.position.copy(mod4.userData.homePos)

  const mod4ChamberParts = [
    makeBox(0.24, 0.12, 0.5, 0, -1.04, 0),
    // Vertical readout carrier spine on +X face mounting the 16 h_m = [h'_m || x_m] bars
    makeBox(0.06, 1.56, 0.08, 0.24, 0, 0),
    makeBox(0.14, 0.03, 0.26, 0.24, -0.34, 0), // h'_m | RDKit x_m divider collar
  ]
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) {
      mod4ChamberParts.push(makeBox(0.22, 0.08, 0.38, 0, sy * 0.98, sz * (1.3 - 0.19)))
      mod4ChamberParts.push(makeBox(0.22, 0.36, 0.08, 0, sy * (0.98 - 0.18), sz * 1.3))
      mod4ChamberParts.push(makeBox(0.32, 0.06, 0.06, 0.05, sy * 0.98, sz * 1.3))
    }
  }
  const mod4ChamberGeo = buildMergedGeometry(mod4ChamberParts)
  const mod4ChamberMat = new THREE.MeshStandardMaterial({
    color: palInit.bodyPrimary,
    emissive: palInit.blue,
    emissiveIntensity: 0,
    roughness: palInit.metalRoughness,
    metalness: palInit.metalness,
  })
  mod4ChamberMat.userData.shellVariant = 'primary'
  const mod4ChamberMesh = new THREE.Mesh(mod4ChamberGeo, mod4ChamberMat)
  mod4ChamberMesh.userData.moduleId = 'directed-message-passing'
  mod4.add(mod4ChamberMesh)

  // Unified MOD-04 State & Readout InstancedMesh (1 DC, count = 58 + 25 + 16 = 99):
  //   0..57:  58 Extruded 3D Hidden-State Capacitors h_{vw}^{(t)} pulsing along +X
  //   58..82: 25 Raised 3D Atom Aggregator Collars h_v
  //   83..98: 16 Raised 3D Molecular Fingerprint & RDKit Vector Bars (h_m) projecting in +X!
  const MOD4_STATE_COUNT = dirEdges.length + ATOMS_YZ.length + FINGERPRINT_COUNT
  const mod4StateGeo = new THREE.BoxGeometry(1, 1, 1)
  const mod4StateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.22 : 0.38,
    metalness: palInit.isDark ? 0.28 : 0.1,
  })
  const mod4StateMesh = new THREE.InstancedMesh(mod4StateGeo, mod4StateMat, MOD4_STATE_COUNT)
  mod4StateMesh.userData.moduleId = 'directed-message-passing'
  mod4StateMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod4.add(mod4StateMesh)
  root.add(mod4)

  // ---------------------------------------------------------------------------
  // 5. MOD-05: Sculpted 3D Volumetric FFN Matrix Slabs (W1, W2) + 3D Neuron Columns
  // (4 DC = Matrix Rack Frame + 45 Extruded 3D Activation Voxels + 14 3D Spheres + Glowing Synapses)
  // ---------------------------------------------------------------------------
  const mod5 = new THREE.Group()
  mod5.userData.moduleId = 'molecular-readout-pool'
  mod5.userData.homePos = new THREE.Vector3(2.34, 0.0, 0.0)
  mod5.userData.explodeOffset = new THREE.Vector3(0.64, 0.06, 0.0)
  mod5.userData.accent = 'blue'
  mod5.position.copy(mod5.userData.homePos)

  // Sculpted 3D Upright Matrix Slab Housings `[ W1 ]` & `[ W2 ]` + Column Spines + Bench Mount (1 DC)
  const mod5FrameParts = [
    // Sleek lower optical carrier linking h_m -> W1 -> Hidden -> W2 -> z onto the bench
    makeBox(1.52, 0.09, 0.48, 0, -1.04, 0),
    // Vertical neuron column spines (h_m, Hidden, Logit z)
    makeBox(0.032, 1.48, 0.036, FFN_IN_X, 0, 0),
    makeBox(0.06, 0.026, 0.14, FFN_IN_X, -0.24, 0), // h'_m | RDKit x_m divider
    makeBox(0.032, 1.36, 0.036, FFN_HID_X, 0, 0),
    makeBox(0.032, 1.12, 0.036, FFN_OUT_X, 0, 0),
  ]

  const addYZMatrixFrame = (cx, halfY, halfZ) => {
    const dx = 0.12
    const rim = 0.055
    mod5FrameParts.push(makeBox(dx, rim, halfZ * 2 + rim * 2, cx, halfY + rim * 0.5, 0))
    mod5FrameParts.push(makeBox(dx, rim, halfZ * 2 + rim * 2, cx, -halfY - rim * 0.5, 0))
    mod5FrameParts.push(makeBox(dx, halfY * 2, rim, cx, 0, halfZ + rim * 0.5))
    mod5FrameParts.push(makeBox(dx, halfY * 2, rim, cx, 0, -halfZ - rim * 0.5))
    // Support strut down to lower carrier
    const footH = Math.max(0.06, 1.0 - halfY - rim)
    mod5FrameParts.push(makeBox(0.09, footH, 0.24, cx, -halfY - rim - footH * 0.5, 0))
  }
  addYZMatrixFrame(W1_X, 0.78, 0.62)
  addYZMatrixFrame(W2_X, 0.72, 0.46)

  const mod5FrameGeo = buildMergedGeometry(mod5FrameParts)
  const mod5FrameMat = new THREE.MeshStandardMaterial({
    color: palInit.bodyPrimary,
    emissive: palInit.blue,
    emissiveIntensity: 0,
    roughness: palInit.metalRoughness,
    metalness: palInit.metalness,
  })
  mod5FrameMat.userData.shellVariant = 'primary'
  const mod5FrameMesh = new THREE.Mesh(mod5FrameGeo, mod5FrameMat)
  mod5FrameMesh.userData.moduleId = 'molecular-readout-pool'
  mod5.add(mod5FrameMesh)

  // 45 Extruded 3D Volumetric Matrix Activation Voxels: W1 (6x5 = 30) + W2 (5x3 = 15) (1 DC)
  const matrixCellGeo = new THREE.BoxGeometry(0.11, 0.165, 0.155)
  const matrixCellMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.18 : 0.34,
    metalness: palInit.isDark ? 0.24 : 0.08,
    transparent: true,
    opacity: palInit.isDark ? 0.88 : 0.92,
  })
  const mod5MatrixCellsMesh = new THREE.InstancedMesh(
    matrixCellGeo,
    matrixCellMat,
    TOTAL_MATRIX_CELLS,
  )
  mod5MatrixCellsMesh.userData.moduleId = 'molecular-readout-pool'
  mod5MatrixCellsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod5.add(mod5MatrixCellsMesh)

  // 14 Chunky 3D Spherical Neurons: Input h_m (6) + Hidden ReLU (5) + Output Logits z (3) (1 DC)
  const neuronGeo = new THREE.SphereGeometry(0.072, 18, 14)
  const neuronMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.18 : 0.32,
    metalness: palInit.isDark ? 0.3 : 0.12,
  })
  const mod5NeuronsMesh = new THREE.InstancedMesh(neuronGeo, neuronMat, FFN_TOTAL_NEURONS)
  mod5NeuronsMesh.userData.moduleId = 'molecular-readout-pool'
  mod5NeuronsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod5.add(mod5NeuronsMesh)

  // Glowing Weighted Synaptic Connections (LineSegments, 1 DC): h_m -> W1 -> Hidden -> W2 -> z
  const ffnSynapseSegCount = FFN_IN_COUNT * FFN_HID_COUNT * 2 + FFN_HID_COUNT * FFN_OUT_COUNT * 2
  const ffnSynapsePositions = new Float32Array(ffnSynapseSegCount * 2 * 3)
  const ffnSynapseColors = new Float32Array(ffnSynapseSegCount * 2 * 3)
  {
    let ptr = 0
    for (let r = 0; r < FFN_IN_COUNT; r++) {
      for (let c = 0; c < FFN_HID_COUNT; c++) {
        const yIn = FFN_IN_YS[r]
        const yHid = FFN_HID_YS[c]
        const wy = (W1_ROWS * 0.5 - 0.5 - r) * W1_DY
        const wz = (c - (W1_COLS - 1) * 0.5) * W1_DZ
        // Input neuron -> W1 voxel (r, c)
        ffnSynapsePositions[ptr++] = FFN_IN_X + 0.065
        ffnSynapsePositions[ptr++] = yIn
        ffnSynapsePositions[ptr++] = 0
        ffnSynapsePositions[ptr++] = W1_X
        ffnSynapsePositions[ptr++] = wy
        ffnSynapsePositions[ptr++] = wz
        // W1 voxel (r, c) -> Hidden neuron c
        ffnSynapsePositions[ptr++] = W1_X
        ffnSynapsePositions[ptr++] = wy
        ffnSynapsePositions[ptr++] = wz
        ffnSynapsePositions[ptr++] = FFN_HID_X - 0.065
        ffnSynapsePositions[ptr++] = yHid
        ffnSynapsePositions[ptr++] = 0
      }
    }
    for (let r = 0; r < FFN_HID_COUNT; r++) {
      for (let c = 0; c < FFN_OUT_COUNT; c++) {
        const yHid = FFN_HID_YS[r]
        const yOut = FFN_OUT_YS[c]
        const wy = (W2_ROWS * 0.5 - 0.5 - r) * W2_DY
        const wz = (c - (W2_COLS - 1) * 0.5) * W2_DZ
        // Hidden neuron -> W2 voxel (r, c)
        ffnSynapsePositions[ptr++] = FFN_HID_X + 0.065
        ffnSynapsePositions[ptr++] = yHid
        ffnSynapsePositions[ptr++] = 0
        ffnSynapsePositions[ptr++] = W2_X
        ffnSynapsePositions[ptr++] = wy
        ffnSynapsePositions[ptr++] = wz
        // W2 voxel (r, c) -> Output logit c
        ffnSynapsePositions[ptr++] = W2_X
        ffnSynapsePositions[ptr++] = wy
        ffnSynapsePositions[ptr++] = wz
        ffnSynapsePositions[ptr++] = FFN_OUT_X - 0.065
        ffnSynapsePositions[ptr++] = yOut
        ffnSynapsePositions[ptr++] = 0
      }
    }
  }
  const ffnSynapseGeo = new THREE.BufferGeometry()
  ffnSynapseGeo.setAttribute('position', new THREE.BufferAttribute(ffnSynapsePositions, 3))
  ffnSynapseGeo.setAttribute('color', new THREE.BufferAttribute(ffnSynapseColors, 3))
  const ffnSynapseMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: palInit.isDark ? 0.68 : 0.54,
  })
  const mod5SynapsesLines = new THREE.LineSegments(ffnSynapseGeo, ffnSynapseMat)
  mod5SynapsesLines.userData.moduleId = 'molecular-readout-pool'
  mod5.add(mod5SynapsesLines)
  root.add(mod5)

  // ---------------------------------------------------------------------------
  // 6. MOD-06: Upright 3D Sigmoid S-Curve + Glowing 3D Bead + Frameless Percentage Roulette
  // (4 DC = Minimalist Axes + 3D Sigmoid Tube + Glowing 3D Bead + Frameless Transparent HUD)
  // ---------------------------------------------------------------------------
  const mod6 = new THREE.Group()
  mod6.userData.moduleId = 'ffn-property-predictor'
  mod6.userData.homePos = new THREE.Vector3(4.12, 0.0, 0.0)
  mod6.userData.explodeOffset = new THREE.Vector3(1.08, 0.0, 0.0)
  mod6.userData.accent = 'emerald'
  mod6.position.copy(mod6.userData.homePos)

  const sigmoidPoint = (zVal, outVec) => {
    const zClamped = Math.max(SIGMOID_Z_MIN, Math.min(SIGMOID_Z_MAX, zVal))
    const u = (zClamped - SIGMOID_Z_MIN) / (SIGMOID_Z_MAX - SIGMOID_Z_MIN)
    const x = -SIGMOID_X_HALF + u * (SIGMOID_X_HALF * 2)
    const p = sigmoid(zClamped)
    const y = SIGMOID_Y_BOTTOM + p * (SIGMOID_Y_TOP - SIGMOID_Y_BOTTOM)
    outVec.set(x, y, 0.04)
    return p
  }

  // 6a. Crisp Upright 3D Sigmoid S-Curve TubeGeometry (1 DC)
  const sigCurvePts = []
  for (let i = 0; i <= SIGMOID_CURVE_SEGMENTS; i++) {
    const zVal = SIGMOID_Z_MIN + (i / SIGMOID_CURVE_SEGMENTS) * (SIGMOID_Z_MAX - SIGMOID_Z_MIN)
    const pt = new THREE.Vector3()
    sigmoidPoint(zVal, pt)
    sigCurvePts.push(pt)
  }
  const sigSpline = new THREE.CatmullRomCurve3(sigCurvePts)
  const sigmoidTubeGeo = new THREE.TubeGeometry(sigSpline, SIGMOID_CURVE_SEGMENTS, 0.032, 10, false)
  {
    const pos = sigmoidTubeGeo.attributes.position
    const cols = new Float32Array(pos.count * 3)
    const cLow = new THREE.Color(0xf43f5e)
    const cMid = new THREE.Color(0x38bdf8)
    const cHigh = new THREE.Color(0x34d399)
    const cTmp = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i)
      const norm = Math.max(
        0,
        Math.min(1, (py - SIGMOID_Y_BOTTOM) / (SIGMOID_Y_TOP - SIGMOID_Y_BOTTOM)),
      )
      if (norm < 0.5) {
        cTmp.copy(cLow).lerp(cMid, norm * 2)
      } else {
        cTmp.copy(cMid).lerp(cHigh, (norm - 0.5) * 2)
      }
      cols[i * 3] = cTmp.r
      cols[i * 3 + 1] = cTmp.g
      cols[i * 3 + 2] = cTmp.b
    }
    sigmoidTubeGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  }
  const sigmoidCurveMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.2,
    metalness: 0.16,
    emissive: new THREE.Color(palInit.isDark ? 0x10b981 : 0x047857),
    emissiveIntensity: palInit.isDark ? 0.32 : 0.1,
  })
  const sigmoidCurveMesh = new THREE.Mesh(sigmoidTubeGeo, sigmoidCurveMat)
  sigmoidCurveMesh.userData.moduleId = 'ffn-property-predictor'
  mod6.add(sigmoidCurveMesh)

  // 6b. Minimalist Sigmoid Hairline Axes + Dynamic Bead Projection Drop-Lines (1 DC)
  const SIG_AXES_STATIC_SEGS = 13
  const SIG_AXES_TOTAL_SEGS = SIG_AXES_STATIC_SEGS + 2
  const sigAxesPositions = new Float32Array(SIG_AXES_TOTAL_SEGS * 2 * 3)
  const sigAxesColors = new Float32Array(SIG_AXES_TOTAL_SEGS * 2 * 3)
  {
    let idx = 0
    const pushSeg = (x0, y0, x1, y1) => {
      sigAxesPositions[idx++] = x0
      sigAxesPositions[idx++] = y0
      sigAxesPositions[idx++] = 0.02
      sigAxesPositions[idx++] = x1
      sigAxesPositions[idx++] = y1
      sigAxesPositions[idx++] = 0.02
    }
    const yMid = (SIGMOID_Y_BOTTOM + SIGMOID_Y_TOP) * 0.5
    pushSeg(-SIGMOID_X_HALF - 0.08, SIGMOID_Y_BOTTOM, SIGMOID_X_HALF + 0.08, SIGMOID_Y_BOTTOM)
    pushSeg(-SIGMOID_X_HALF - 0.08, SIGMOID_Y_TOP, SIGMOID_X_HALF + 0.08, SIGMOID_Y_TOP)
    pushSeg(0, SIGMOID_Y_BOTTOM - 0.06, 0, SIGMOID_Y_TOP + 0.06)
    for (let d = 0; d < 6; d++) {
      const u0 = d / 6 + 0.03
      const u1 = (d + 1) / 6 - 0.03
      const x0 = -SIGMOID_X_HALF + u0 * SIGMOID_X_HALF * 2
      const x1 = -SIGMOID_X_HALF + u1 * SIGMOID_X_HALF * 2
      pushSeg(x0, yMid, x1, yMid)
    }
    pushSeg(-SIGMOID_X_HALF - 0.08, SIGMOID_Y_BOTTOM - 0.035, -SIGMOID_X_HALF - 0.08, SIGMOID_Y_BOTTOM + 0.035)
    pushSeg(-SIGMOID_X_HALF - 0.08, SIGMOID_Y_TOP - 0.035, -SIGMOID_X_HALF - 0.08, SIGMOID_Y_TOP + 0.035)
    pushSeg(SIGMOID_X_HALF + 0.08, SIGMOID_Y_BOTTOM - 0.035, SIGMOID_X_HALF + 0.08, SIGMOID_Y_BOTTOM + 0.035)
    pushSeg(SIGMOID_X_HALF + 0.08, SIGMOID_Y_TOP - 0.035, SIGMOID_X_HALF + 0.08, SIGMOID_Y_TOP + 0.035)
  }
  const sigAxesGeo = new THREE.BufferGeometry()
  sigAxesGeo.setAttribute('position', new THREE.BufferAttribute(sigAxesPositions, 3))
  sigAxesGeo.setAttribute('color', new THREE.BufferAttribute(sigAxesColors, 3))
  const sigAxesMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: palInit.isDark ? 0.68 : 0.58,
  })
  const sigmoidAxesLines = new THREE.LineSegments(sigAxesGeo, sigAxesMat)
  sigmoidAxesLines.userData.moduleId = 'ffn-property-predictor'
  mod6.add(sigmoidAxesLines)

  // 6c. Bright Glowing 3D Spherical Sigmoid Bead racing along σ(z) (1 DC)
  const sigmoidBeadGeo = new THREE.SphereGeometry(0.076, 20, 16)
  const sigmoidBeadMat = new THREE.MeshStandardMaterial({
    color: palInit.emerald,
    emissive: palInit.emerald,
    emissiveIntensity: palInit.isDark ? 0.95 : 0.4,
    roughness: 0.16,
    metalness: 0.15,
  })
  const sigmoidBeadMesh = new THREE.Mesh(sigmoidBeadGeo, sigmoidBeadMat)
  sigmoidBeadMesh.userData.moduleId = 'ffn-property-predictor'
  mod6.add(sigmoidBeadMesh)

  // 6d. Frameless Transparent Floating CanvasTexture Percentage Roulette (1 DC, NO monitor box!)
  let rouletteCanvas = null
  let rouletteCtx = null
  let rouletteTex = null
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    rouletteCanvas = document.createElement('canvas')
    rouletteCanvas.width = 512
    rouletteCanvas.height = 256
    rouletteCtx = rouletteCanvas.getContext('2d')
    rouletteTex = new THREE.CanvasTexture(rouletteCanvas)
    rouletteTex.colorSpace = THREE.SRGBColorSpace
    rouletteTex.anisotropy = 4
  }

  const rouletteGeo = new THREE.PlaneGeometry(1.84, 0.92)
  const rouletteMat = new THREE.MeshBasicMaterial({
    map: rouletteTex,
    transparent: true,
    opacity: 1.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const rouletteReadoutMesh = new THREE.Mesh(rouletteGeo, rouletteMat)
  rouletteReadoutMesh.position.set(0.06, 0.62, 0.08)
  rouletteReadoutMesh.rotation.y = 0.34
  rouletteReadoutMesh.renderOrder = 2
  rouletteReadoutMesh.userData.moduleId = 'ffn-property-predictor'
  mod6.add(rouletteReadoutMesh)
  root.add(mod6)

  const modules = [mod1, mod2, mod3, mod4, mod5, mod6]

  // ---------------------------------------------------------------------------
  // 7. Explode Registration Guides (1 DC)
  // ---------------------------------------------------------------------------
  const explodeGuides = createRegistrationGuides(modules, theme)
  root.add(explodeGuides.lines)

  // ---------------------------------------------------------------------------
  // 8. Unified Vertex-Colored Horizontal 3D Conduits & Extraction Rays (1 DC)
  // - 25 glowing 3D horizontal extraction rays (MOD-01 CPK -> MOD-02 CPK Graph)
  // - 16*2 horizontal registration rays (MOD-02 -> MOD-03 -> MOD-04)
  // - 6 smooth readout curves (MOD-04 h_m vector bars -> MOD-05 input neurons)
  // - 3 smooth logit curves (MOD-05 logits z -> MOD-06 Sigmoid S-curve entry)
  // ---------------------------------------------------------------------------
  const projControlPts = FFN_IN_YS.map(() => [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ])
  const projCurves = projControlPts.map(
    (pts) => new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35),
  )

  const logitControlPts = FFN_OUT_YS.map(() => [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ])
  const logitCurves = logitControlPts.map(
    (pts) => new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35),
  )

  const totalConduitSegments =
    ATOMS_YZ.length +
    REG_ATOM_INDICES.length * 2 +
    FFN_IN_COUNT * PROJ_SAMPLES +
    FFN_OUT_COUNT * FFN_OUT_SAMPLES
  const conduitPositions = new Float32Array(totalConduitSegments * 2 * 3)
  const conduitColors = new Float32Array(totalConduitSegments * 2 * 3)
  const conduitGeo = new THREE.BufferGeometry()
  conduitGeo.setAttribute('position', new THREE.BufferAttribute(conduitPositions, 3))
  conduitGeo.setAttribute('color', new THREE.BufferAttribute(conduitColors, 3))
  const conduitMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: palInit.isDark ? 0.6 : 0.54,
  })
  const conduitLines = new THREE.LineSegments(conduitGeo, conduitMat)
  root.add(conduitLines)

  // ---------------------------------------------------------------------------
  // 9. Unified 3D Flow Capsules & Pulses InstancedMesh (count = 125, 1 DC)
  // ---------------------------------------------------------------------------
  const flowGeo = new THREE.BoxGeometry(1, 1, 1)
  const flowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.18 : 0.34,
    metalness: palInit.isDark ? 0.24 : 0.08,
  })
  const flowMesh = new THREE.InstancedMesh(flowGeo, flowMat, TOTAL_FLOW_PACKETS)
  flowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  root.add(flowMesh)

  // ---------------------------------------------------------------------------
  // Pre-allocated Scratch Objects & Theme-Cached Colors (ZERO per-frame allocs)
  // ---------------------------------------------------------------------------
  const _dummy = new THREE.Object3D()
  const _tmpPos = new THREE.Vector3()
  const _tmpNext = new THREE.Vector3()
  const _tmpTan = new THREE.Vector3()
  const _tmpVecA = new THREE.Vector3()
  const _tmpVecB = new THREE.Vector3()
  const _tmpPerp = new THREE.Vector3()
  const _tmpQuat = new THREE.Quaternion()
  const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ')
  const _yAxis = new THREE.Vector3(0, 1, 0)
  const _tmpColor = new THREE.Color()
  const _tmpColor2 = new THREE.Color()
  const _beadLocalPos = new THREE.Vector3()

  // Classic CPK Colors (Carbon = Gray, Oxygen = Red, Neutral Metallic Bonds)
  const colCpkCarbon = new THREE.Color()
  const colCpkCarbonHi = new THREE.Color()
  const colCpkOxygen = new THREE.Color()
  const colCpkOxygenHi = new THREE.Color()
  const colCpkBond = new THREE.Color()

  // Signal & Neural Palette
  const colEdgeBase = new THREE.Color()
  const colSuppressed = new THREE.Color()
  const colBlue = new THREE.Color()
  const colCyan = new THREE.Color()
  const colAmber = new THREE.Color()
  const colEmerald = new THREE.Color()
  const colEmeraldBright = new THREE.Color()
  const colRose = new THREE.Color()
  const colRevChannel = new THREE.Color()
  const colRdkit = new THREE.Color()
  const colConduitBase = new THREE.Color()
  const colConduitDim = new THREE.Color()
  const colMatrixNeg = new THREE.Color()
  const colAxesBase = new THREE.Color()

  const edgeEnergy = new Float32Array(dirEdges.length)
  const atomEnergy = new Float32Array(ATOMS_YZ.length)
  const inNeuronEnergy = new Float32Array(FFN_IN_COUNT)
  const hidNeuronEnergy = new Float32Array(FFN_HID_COUNT)
  const outNeuronEnergy = new Float32Array(FFN_OUT_COUNT)

  const _pulseMap = {
    'molecule-3d-source': 0,
    'molecular-graph-2d': 0,
    'directed-edges-init': 0,
    'directed-message-passing': 0,
    'molecular-readout-pool': 0,
    'ffn-property-predictor': 0,
  }

  let currentIsDark = palInit.isDark
  let lastRouletteKey = ''

  const syncPaletteColors = (t) => {
    const pal = getPalette(t)
    currentIsDark = pal.isDark

    // Classic CPK Element Colors: Carbon = Gray, Oxygen = Red, Neutral Metallic Bonds
    colCpkCarbon.setHex(pal.isDark ? 0x6b7280 : 0x52525b)
    colCpkCarbonHi.setHex(pal.isDark ? 0x9ca3af : 0x71717a)
    colCpkOxygen.setHex(pal.isDark ? 0xef4444 : 0xdc2626)
    colCpkOxygenHi.setHex(pal.isDark ? 0xf87171 : 0xef4444)
    colCpkBond.setHex(pal.isDark ? 0xa1a1aa : 0x71717a)

    colEdgeBase.setHex(pal.isDark ? 0x34343c : 0xd4d4da)
    colSuppressed.setHex(pal.isDark ? 0x1f1f25 : 0xb2b2ba)
    colBlue.setHex(pal.blue)
    colCyan.setHex(pal.isDark ? 0x22d3ee : 0x0284c7)
    colAmber.setHex(pal.isDark ? 0xfbbf24 : 0xd97706)
    colEmerald.setHex(pal.emerald)
    colEmeraldBright.setHex(pal.isDark ? 0x34d399 : 0x059669)
    colRose.setHex(pal.isDark ? 0xf43f5e : 0xe11d48)
    colRevChannel.copy(colBlue).lerp(colAmber, 0.48)
    colRdkit.copy(colAmber).lerp(colEmerald, 0.45)
    colConduitBase.setHex(pal.conduit)
    colConduitDim.setHex(pal.isDark ? 0x1e2028 : 0xd4d4d8)
    colMatrixNeg.setHex(pal.isDark ? 0x475569 : 0x94a3b8)
    colAxesBase.setHex(pal.isDark ? 0x71717a : 0x52525b)

    const instRough = pal.isDark ? 0.22 : 0.36
    const instMetal = pal.isDark ? 0.26 : 0.1
    mol3dAtomMat.roughness = pal.isDark ? 0.18 : 0.26
    mol3dAtomMat.metalness = pal.isDark ? 0.2 : 0.08
    mol3dBondMat.roughness = pal.isDark ? 0.24 : 0.36
    mol3dBondMat.metalness = pal.isDark ? 0.48 : 0.24
    mod2AtomMat.roughness = pal.isDark ? 0.24 : 0.34
    mod2AtomMat.metalness = pal.isDark ? 0.26 : 0.12
    chevronMat.roughness = instRough
    chevronMat.metalness = instMetal
    mod4StateMat.roughness = instRough
    mod4StateMat.metalness = instMetal
    matrixCellMat.roughness = pal.isDark ? 0.18 : 0.34
    matrixCellMat.metalness = pal.isDark ? 0.24 : 0.08
    neuronMat.roughness = pal.isDark ? 0.18 : 0.32
    neuronMat.metalness = pal.isDark ? 0.3 : 0.12
    flowMat.roughness = pal.isDark ? 0.18 : 0.34
    flowMat.metalness = instMetal

    sigmoidCurveMat.emissive.setHex(pal.isDark ? 0x10b981 : 0x047857)
    sigmoidCurveMat.emissiveIntensity = pal.isDark ? 0.32 : 0.1
    conduitMat.opacity = pal.isDark ? 0.6 : 0.54
    ffnSynapseMat.opacity = pal.isDark ? 0.68 : 0.54
    sigAxesMat.opacity = pal.isDark ? 0.68 : 0.58

    const axCol = sigAxesGeo.attributes.color
    for (let s = 0; s < SIG_AXES_STATIC_SEGS; s++) {
      const isMid = s >= 3 && s < 9
      _tmpColor.copy(isMid ? colCyan : colAxesBase)
      axCol.setXYZ(s * 2, _tmpColor.r, _tmpColor.g, _tmpColor.b)
      axCol.setXYZ(s * 2 + 1, _tmpColor.r, _tmpColor.g, _tmpColor.b)
    }
    axCol.needsUpdate = true

    lastRouletteKey = ''
  }
  syncPaletteColors(theme)

  // Frameless Transparent Floating Roulette HUD Renderer (ZERO monitor box!)
  const drawRouletteCanvas = (target, prob, isLocked) => {
    if (!rouletteCtx || !rouletteTex) return
    const pct = Math.max(0, Math.min(100, prob * 100))
    const pctTenths = Math.round(pct * 10)
    const isAct = prob >= 0.5
    const key = `${currentIsDark ? 'D' : 'L'}|${target.aid}|${pctTenths}|${isLocked ? 1 : 0}|${isAct ? 1 : 0}`
    if (key === lastRouletteKey) return
    lastRouletteKey = key

    const ctx = rouletteCtx
    const W = 512
    const H = 256
    ctx.clearRect(0, 0, W, H)

    const primaryText = currentIsDark ? '#f4f4f5' : '#18181b'
    const mutedText = currentIsDark ? 'rgba(212, 212, 216, 0.8)' : 'rgba(63, 63, 70, 0.84)'
    const accentColor = isAct
      ? currentIsDark
        ? '#34d399'
        : '#059669'
      : currentIsDark
        ? '#fb7185'
        : '#dc2626'
    const trackBg = currentIsDark ? 'rgba(113, 113, 122, 0.34)' : 'rgba(113, 113, 122, 0.24)'
    const pillBg = isAct
      ? currentIsDark
        ? 'rgba(16, 185, 129, 0.18)'
        : 'rgba(5, 150, 105, 0.12)'
      : currentIsDark
        ? 'rgba(244, 63, 94, 0.18)'
        : 'rgba(220, 38, 38, 0.12)'

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = primaryText
    ctx.fillText(`${target.aid} · ${target.targetName}`, W * 0.5, 28)

    ctx.font = '500 15px ui-sans-serif, system-ui, -apple-system, sans-serif'
    ctx.fillStyle = mutedText
    ctx.fillText(
      isLocked ? 'S. aureus · Demo ilustrativo σ(z)' : 'S. aureus · Evaluando σ(z)...',
      W * 0.5,
      54,
    )

    ctx.font = '700 84px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = accentColor
    ctx.fillText(`${(pctTenths / 10).toFixed(1)}%`, W * 0.5, 118)

    const badgeW = 266
    const badgeH = 40
    const bx = (W - badgeW) * 0.5
    const by = 166
    ctx.beginPath()
    const r = 20
    ctx.moveTo(bx + r, by)
    ctx.lineTo(bx + badgeW - r, by)
    ctx.quadraticCurveTo(bx + badgeW, by, bx + badgeW, by + r)
    ctx.lineTo(bx + badgeW, by + badgeH - r)
    ctx.quadraticCurveTo(bx + badgeW, by + badgeH, bx + badgeW - r, by + badgeH)
    ctx.lineTo(bx + r, by + badgeH)
    ctx.quadraticCurveTo(bx, by + badgeH, bx, by + badgeH - r)
    ctx.lineTo(bx, by + r)
    ctx.quadraticCurveTo(bx, by, bx + r, by)
    ctx.closePath()
    ctx.fillStyle = pillBg
    ctx.fill()
    ctx.lineWidth = isLocked ? 2.4 : 1.4
    ctx.strokeStyle = accentColor
    ctx.stroke()

    ctx.font = '700 23px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = accentColor
    ctx.fillText(isAct ? 'ACTIVO · 1' : 'INACTIVO · 0', W * 0.5, by + badgeH * 0.5 + 1)

    const barX0 = 96
    const barX1 = W - 96
    const barY = 232
    ctx.strokeStyle = trackBg
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(barX0, barY)
    ctx.lineTo(barX1, barY)
    ctx.stroke()

    const fillX = barX0 + (barX1 - barX0) * Math.max(0, Math.min(1, prob))
    ctx.strokeStyle = accentColor
    ctx.beginPath()
    ctx.moveTo(barX0, barY)
    ctx.lineTo(fillX, barY)
    ctx.stroke()

    ctx.strokeStyle = mutedText
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(W * 0.5, barY - 7)
    ctx.lineTo(W * 0.5, barY + 7)
    ctx.stroke()

    ctx.fillStyle = accentColor
    ctx.beginPath()
    ctx.arc(fillX, barY, 7, 0, Math.PI * 2)
    ctx.fill()

    ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = mutedText
    ctx.textAlign = 'right'
    ctx.fillText('0', barX0 - 14, barY + 1)
    ctx.textAlign = 'left'
    ctx.fillText('1', barX1 + 14, barY + 1)

    rouletteTex.needsUpdate = true
  }

  // Deterministic ghosting helper for custom materials when another module is focused
  const applyGhosting = (mat, isDimmed, baseOpacity = 1.0, forceTransparent = false) => {
    const targetOpacity = isDimmed ? 0.16 : baseOpacity
    const needTrans = forceTransparent || isDimmed || baseOpacity < 1.0
    if (mat.transparent !== needTrans) {
      mat.transparent = needTrans
      mat.needsUpdate = true
    }
    mat.opacity = targetOpacity
    mat.depthWrite = !needTrans
  }

  // Evaluates C1-smooth corner-blended point on a non-backtracking walk in upright YZ plane
  const _walkEvalResult = { segIdx: 0, localT: 0 }
  const evalWalkPoint = (walk, uClamped, outPos) => {
    const s = uClamped * walk.segCount
    let segIdx = Math.floor(s)
    if (segIdx >= walk.segCount) segIdx = walk.segCount - 1
    if (segIdx < 0) segIdx = 0
    const localT = s - segIdx
    const seg = walk.segments[segIdx]

    if (localT < 0.22 && seg.hasPrev) {
      const q = localT / 0.22
      const inv = 1 - q
      const w0 = inv * inv
      const w1 = 2 * inv * q
      const w2 = q * q
      outPos.set(
        seg.reliefX,
        seg.cornerStart.y * w0 + seg.startPos.y * w1 + seg.pA.y * w2,
        seg.cornerStart.z * w0 + seg.startPos.z * w1 + seg.pA.z * w2,
      )
    } else if (localT > 0.78 && seg.hasNext) {
      const q = (localT - 0.78) / 0.22
      const inv = 1 - q
      const w0 = inv * inv
      const w1 = 2 * inv * q
      const w2 = q * q
      outPos.set(
        seg.reliefX,
        seg.pB.y * w0 + seg.endPos.y * w1 + seg.cornerEnd.y * w2,
        seg.pB.z * w0 + seg.endPos.z * w1 + seg.cornerEnd.z * w2,
      )
    } else {
      outPos.lerpVectors(seg.startPos, seg.endPos, localT)
      outPos.x = seg.reliefX
    }

    _walkEvalResult.segIdx = segIdx
    _walkEvalResult.localT = localT
    return _walkEvalResult
  }

  const updateConduits = (activeModuleId, activeLogitIdx) => {
    const posAttr = conduitGeo.attributes.position
    const colAttr = conduitGeo.attributes.color
    let vIdx = 0

    const extractBright =
      !activeModuleId ||
      activeModuleId === 'molecule-3d-source' ||
      activeModuleId === 'molecular-graph-2d'
    const regBright =
      !activeModuleId ||
      activeModuleId === 'molecular-graph-2d' ||
      activeModuleId === 'directed-edges-init' ||
      activeModuleId === 'directed-message-passing'
    const readoutBright =
      !activeModuleId ||
      activeModuleId === 'directed-message-passing' ||
      activeModuleId === 'molecular-readout-pool'
    const logitBright =
      !activeModuleId ||
      activeModuleId === 'molecular-readout-pool' ||
      activeModuleId === 'ffn-property-predictor'

    // 1. 25 Glowing 3D Horizontal Extraction Rays: MOD-01 CPK atoms -> MOD-02 CPK graph nodes
    for (let i = 0; i < ATOMS_YZ.length; i++) {
      const [, ay, az, el] = ATOMS_YZ[i]
      posAttr.setXYZ(vIdx, mod1.position.x + 0.11, mod1.position.y + ay, mod1.position.z + az)
      if (extractBright) {
        _tmpColor.copy(el === 'O' ? colCpkOxygen : colAmber).lerp(colCyan, el === 'O' ? 0.15 : 0.45)
      } else {
        _tmpColor.copy(colConduitDim)
      }
      colAttr.setXYZ(vIdx, _tmpColor.r, _tmpColor.g, _tmpColor.b)
      vIdx++

      posAttr.setXYZ(vIdx, mod2.position.x - 0.04, mod2.position.y + ay, mod2.position.z + az)
      _tmpColor.copy(extractBright ? colCyan : colConduitDim)
      colAttr.setXYZ(vIdx, _tmpColor.r, _tmpColor.g, _tmpColor.b)
      vIdx++
    }

    // 2. 16 Horizontal Registration Rays linking MOD-02 -> MOD-03 -> MOD-04
    const regCol = regBright ? colConduitBase : colConduitDim
    for (let i = 0; i < REG_ATOM_INDICES.length; i++) {
      const [, ay, az] = ATOMS_YZ[REG_ATOM_INDICES[i]]
      posAttr.setXYZ(vIdx, mod2.position.x + 0.14, mod2.position.y + ay, mod2.position.z + az)
      colAttr.setXYZ(vIdx, regCol.r, regCol.g, regCol.b)
      vIdx++
      posAttr.setXYZ(vIdx, mod3.position.x - 0.07, mod3.position.y + ay, mod3.position.z + az)
      colAttr.setXYZ(vIdx, regCol.r, regCol.g, regCol.b)
      vIdx++

      posAttr.setXYZ(vIdx, mod3.position.x + 0.07, mod3.position.y + ay, mod3.position.z + az)
      colAttr.setXYZ(vIdx, regCol.r, regCol.g, regCol.b)
      vIdx++
      posAttr.setXYZ(vIdx, mod4.position.x - 0.07, mod4.position.y + ay, mod4.position.z + az)
      colAttr.setXYZ(vIdx, regCol.r, regCol.g, regCol.b)
      vIdx++
    }

    // 3. 6 Smooth Readout Curves: MOD-04 raised h_m bars -> MOD-05 input column h_m
    for (let i = 0; i < FFN_IN_COUNT; i++) {
      const x0 = mod4.position.x + 0.42
      const y0 = mod4.position.y + FFN_IN_YS[i]
      const z0 = mod4.position.z

      const x3 = mod5.position.x + FFN_IN_X - 0.07
      const y3 = mod5.position.y + FFN_IN_YS[i]
      const z3 = mod5.position.z

      const pts = projControlPts[i]
      pts[0].set(x0, y0, z0)
      pts[1].set(x0 + (x3 - x0) * 0.34, y0, z0)
      pts[2].set(x0 + (x3 - x0) * 0.68, y3, z3)
      pts[3].set(x3, y3, z3)

      const isRdkit = i >= 4
      const curve = projCurves[i]
      for (let s = 0; s < PROJ_SAMPLES; s++) {
        const u0 = s / PROJ_SAMPLES
        const u1 = (s + 1) / PROJ_SAMPLES
        curve.getPoint(u0, _tmpPos)
        curve.getPoint(u1, _tmpNext)

        if (readoutBright) {
          _tmpColor.copy(isRdkit ? colAmber : colCyan).lerp(isRdkit ? colRdkit : colBlue, u0 * 0.65)
          _tmpColor2.copy(isRdkit ? colAmber : colCyan).lerp(isRdkit ? colRdkit : colBlue, u1 * 0.65)
        } else {
          _tmpColor.copy(colConduitDim)
          _tmpColor2.copy(colConduitDim)
        }

        posAttr.setXYZ(vIdx, _tmpPos.x, _tmpPos.y, _tmpPos.z)
        colAttr.setXYZ(vIdx, _tmpColor.r, _tmpColor.g, _tmpColor.b)
        vIdx++
        posAttr.setXYZ(vIdx, _tmpNext.x, _tmpNext.y, _tmpNext.z)
        colAttr.setXYZ(vIdx, _tmpColor2.r, _tmpColor2.g, _tmpColor2.b)
        vIdx++
      }
    }

    // 4. 3 Smooth Logit Curves: MOD-05 output logits z -> MOD-06 Sigmoid S-curve entry
    const sigInX = mod6.position.x - SIGMOID_X_HALF - 0.08
    const sigInY = mod6.position.y + (SIGMOID_Y_BOTTOM + SIGMOID_Y_TOP) * 0.5
    const sigInZ = mod6.position.z + 0.04

    for (let i = 0; i < FFN_OUT_COUNT; i++) {
      const x0 = mod5.position.x + FFN_OUT_X + 0.07
      const y0 = mod5.position.y + FFN_OUT_YS[i]
      const z0 = mod5.position.z

      const pts = logitControlPts[i]
      pts[0].set(x0, y0, z0)
      pts[1].set(x0 + (sigInX - x0) * 0.34, y0 + (sigInY - y0) * 0.16, z0 + (sigInZ - z0) * 0.34)
      pts[2].set(x0 + (sigInX - x0) * 0.7, y0 + (sigInY - y0) * 0.86, z0 + (sigInZ - z0) * 0.7)
      pts[3].set(sigInX, sigInY, sigInZ)

      const isSelected = i === activeLogitIdx
      const curve = logitCurves[i]
      for (let s = 0; s < FFN_OUT_SAMPLES; s++) {
        const u0 = s / FFN_OUT_SAMPLES
        const u1 = (s + 1) / FFN_OUT_SAMPLES
        curve.getPoint(u0, _tmpPos)
        curve.getPoint(u1, _tmpNext)

        if (logitBright) {
          if (isSelected) {
            _tmpColor.copy(colCyan).lerp(colEmeraldBright, u0)
            _tmpColor2.copy(colCyan).lerp(colEmeraldBright, u1)
          } else {
            _tmpColor.copy(colConduitBase)
            _tmpColor2.copy(colConduitBase)
          }
        } else {
          _tmpColor.copy(colConduitDim)
          _tmpColor2.copy(colConduitDim)
        }

        posAttr.setXYZ(vIdx, _tmpPos.x, _tmpPos.y, _tmpPos.z)
        colAttr.setXYZ(vIdx, _tmpColor.r, _tmpColor.g, _tmpColor.b)
        vIdx++
        posAttr.setXYZ(vIdx, _tmpNext.x, _tmpNext.y, _tmpNext.z)
        colAttr.setXYZ(vIdx, _tmpColor2.r, _tmpColor2.g, _tmpColor2.b)
        vIdx++
      }
    }

    posAttr.needsUpdate = true
    colAttr.needsUpdate = true
  }

  const setTheme = (nextTheme) => {
    applyThemeToHierarchy(root, nextTheme)
    datum.setTheme(nextTheme)
    explodeGuides.setTheme(nextTheme)
    syncPaletteColors(nextTheme)
  }

  const update = ({ elapsed, explode, activeModuleId, theme: frameTheme }) => {
    const t = Number.isFinite(elapsed) ? elapsed : 0
    const ex = Number.isFinite(explode) ? explode : 0

    // 0. Synchronized Sigmoid Roulette & FFN Forward-Pass Wave
    const totalCycle = ROULETTE_CYCLE_SEC * ROULETTE_TARGETS.length
    const cycleT = ((t % totalCycle) + totalCycle) % totalCycle
    const targetIdx = Math.min(
      ROULETTE_TARGETS.length - 1,
      Math.floor(cycleT / ROULETTE_CYCLE_SEC),
    )
    const target = ROULETTE_TARGETS[targetIdx]
    const stagePhase = (cycleT - targetIdx * ROULETTE_CYCLE_SEC) / ROULETTE_CYCLE_SEC

    let liveZ = target.logit
    let isLocked = true
    if (stagePhase < 0.44) {
      isLocked = false
      const u = stagePhase / 0.44
      const decay = 1 - smoothstep(0.45, 1.0, u)
      const spinWave = Math.sin(u * Math.PI * 5.5 + targetIdx * 1.9) * 3.8 * decay
      liveZ = target.logit * smoothstep(0.15, 0.95, u) + spinWave
    } else if (stagePhase < 0.56) {
      isLocked = false
      const u = (stagePhase - 0.44) / 0.12
      const settle = 1 - smoothstep(0.0, 1.0, u)
      liveZ = target.logit + Math.sin(u * Math.PI * 1.5) * 0.42 * settle
    }
    const liveProb = sigmoid(liveZ)

    const ffnWave = wrapUnit(t * 0.46)
    const hopCycle = wrapUnit(t / HOP_CYCLE_SEC)
    const hopRadius = hopCycle * 4.2
    const hopFade = 1 - smoothstep(3.35, 4.1, hopRadius)
    const hopActive = hopFade * smoothstep(0.0, 0.6, hopRadius)

    _pulseMap['molecule-3d-source'] = 0.08 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.8))
    _pulseMap['molecular-graph-2d'] = 0.07 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.8 - 0.7))
    _pulseMap['directed-edges-init'] = 0.07 + 0.13 * (0.5 + 0.5 * Math.sin(t * 2.2 - 1.2))
    _pulseMap['directed-message-passing'] = 0.08 + 0.15 * hopActive
    _pulseMap['molecular-readout-pool'] = 0.07 + 0.16 * Math.exp(-Math.pow((ffnWave - 0.5) / 0.28, 2))
    _pulseMap['ffn-property-predictor'] = isLocked ? 0.18 : 0.09 + 0.12 * Math.abs(liveProb - 0.5) * 2

    // 1. Update module positions for explode, hover lift, and DualShell highlights
    updateModulesHighlight(modules, {
      explode: ex,
      activeModuleId,
      theme: frameTheme,
      pulseMap: _pulseMap,
    })

    // Deterministic ghosting for all modules when activeModuleId is set
    for (let mIdx = 0; mIdx < modules.length; mIdx++) {
      const mod = modules[mIdx]
      const isDimmed = Boolean(activeModuleId && mod.userData.moduleId !== activeModuleId)
      mod.traverse((child) => {
        const mat = child.material
        if (!mat || !mat.userData?.shellVariant) return
        const v = mat.userData.shellVariant
        if (mat.userData.isCadEdge) return
        if (v === 'glass') {
          const baseGlass = currentIsDark ? 0.16 : 0.28
          mat.opacity = isDimmed ? 0.05 : baseGlass
        } else {
          applyGhosting(mat, isDimmed, mat.userData.baseOpacity ?? 1.0)
        }
      })
    }

    const m1Focused = activeModuleId === 'molecule-3d-source'
    const m1Dimmed = Boolean(activeModuleId && !m1Focused)
    const m2Focused = activeModuleId === 'molecular-graph-2d'
    const m2Dimmed = Boolean(activeModuleId && !m2Focused)
    const chFocused = activeModuleId === 'directed-edges-init'
    const chDimmed = Boolean(activeModuleId && !chFocused)
    const mpFocused = activeModuleId === 'directed-message-passing'
    const mpDimmed = Boolean(activeModuleId && !mpFocused)
    const roFocused = activeModuleId === 'molecular-readout-pool'
    const roDimmed = Boolean(activeModuleId && !roFocused)
    const ffnFocused = activeModuleId === 'ffn-property-predictor'
    const ffnDimmed = Boolean(activeModuleId && !ffnFocused)

    applyGhosting(mol3dAtomMat, m1Dimmed)
    applyGhosting(mol3dBondMat, m1Dimmed)
    applyGhosting(mod2AtomMat, m2Dimmed)
    applyGhosting(chevronMat, chDimmed)
    applyGhosting(mod4StateMat, mpDimmed)
    applyGhosting(matrixCellMat, roDimmed, currentIsDark ? 0.88 : 0.92, true)
    applyGhosting(neuronMat, roDimmed)
    applyGhosting(ffnSynapseMat, roDimmed, currentIsDark ? 0.68 : 0.54, true)
    applyGhosting(sigmoidCurveMat, ffnDimmed)
    applyGhosting(sigAxesMat, ffnDimmed, currentIsDark ? 0.68 : 0.58, true)
    applyGhosting(sigmoidBeadMat, ffnDimmed)
    applyGhosting(rouletteMat, ffnDimmed, 1.0, true)

    // 2. Animate MOD-01 Chunky Volumetric 3D CPK Fluorescein (Xanthene TOP +Y, Lactone BOTTOM -Y)
    const breathX = Math.sin(t * 1.4) * 0.018
    for (let i = 0; i < ATOMS_YZ.length; i++) {
      const [, ay, az, el, role] = ATOMS_YZ[i]
      const isOxygen = el === 'O'
      const isSpiro = role === 'spiro'
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.0 - i * 0.32)

      const rScale = (isSpiro ? 1.14 : isOxygen ? 1.08 : 0.96) + 0.045 * pulse
      _dummy.position.set(breathX, ay, az)
      _dummy.quaternion.identity()
      _dummy.scale.setScalar(rScale)
      _dummy.updateMatrix()
      mol3dAtomsMesh.setMatrixAt(i, _dummy.matrix)

      // Classic CPK palette: Carbon = Gray, Oxygen = Red
      if (isOxygen) {
        _tmpColor.copy(colCpkOxygen).lerp(colCpkOxygenHi, 0.22 * pulse)
      } else {
        _tmpColor.copy(colCpkCarbon).lerp(colCpkCarbonHi, (isSpiro ? 0.2 : 0.14) * pulse)
      }
      mol3dAtomsMesh.setColorAt(i, _tmpColor)
    }
    mol3dAtomsMesh.instanceMatrix.needsUpdate = true
    if (mol3dAtomsMesh.instanceColor) mol3dAtomsMesh.instanceColor.needsUpdate = true

    for (let b = 0; b < BONDS_3D_SPECS.length; b++) {
      const spec = BONDS_3D_SPECS[b]
      _tmpVecA.copy(atomVecs[spec.u])
      _tmpVecB.copy(atomVecs[spec.v])
      _tmpVecA.x = breathX
      _tmpVecB.x = breathX

      _tmpPos.addVectors(_tmpVecA, _tmpVecB).multiplyScalar(0.5)
      _tmpTan.subVectors(_tmpVecB, _tmpVecA)
      const len = _tmpTan.length()
      if (len > 1e-6) _tmpTan.divideScalar(len)
      else _tmpTan.copy(_yAxis)

      if (spec.offsetSign !== 0) {
        _tmpPerp.crossVectors(_tmpTan, _buildX)
        if (_tmpPerp.lengthSq() < 1e-6) _tmpPerp.set(0, 0, 1)
        else _tmpPerp.normalize()
        _tmpPos.addScaledVector(_tmpPerp, spec.offsetSign * 0.03)
      }

      _dummy.position.copy(_tmpPos)
      _tmpQuat.setFromUnitVectors(_yAxis, _tmpTan)
      _dummy.quaternion.copy(_tmpQuat)
      const rad = spec.offsetSign !== 0 ? 0.72 : 1.0
      _dummy.scale.set(rad, Math.max(0.05, len - 0.12), rad)
      _dummy.updateMatrix()
      mol3dBondsMesh.setMatrixAt(b, _dummy.matrix)

      mol3dBondsMesh.setColorAt(b, colCpkBond)
    }
    mol3dBondsMesh.instanceMatrix.needsUpdate = true
    if (mol3dBondsMesh.instanceColor) mol3dBondsMesh.instanceColor.needsUpdate = true

    // 3. Update MOD-02 Raised 3D CPK Graph Nodes protruding in +X (Gray C / Red O)
    for (let i = 0; i < ATOMS_YZ.length; i++) {
      const [, ay, az, el, role] = ATOMS_YZ[i]
      const isOxygen = el === 'O'
      const isSpiro = role === 'spiro'
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.1 - i * 0.28)
      const scYZ = (isSpiro ? 1.14 : isOxygen ? 1.08 : 0.96) + 0.04 * pulse
      const scX = (m2Focused ? 1.2 : 1.0) + 0.16 * pulse

      _dummy.position.set(0.035 + 0.015 * scX, ay, az)
      _dummy.quaternion.identity()
      _dummy.scale.set(scX, scYZ, scYZ)
      _dummy.updateMatrix()
      mod2GraphAtomsMesh.setMatrixAt(i, _dummy.matrix)

      if (isOxygen) {
        _tmpColor.copy(colCpkOxygen).lerp(colCpkOxygenHi, 0.2 * pulse)
      } else {
        _tmpColor.copy(colCpkCarbon).lerp(colCpkCarbonHi, (isSpiro ? 0.22 : 0.12) * pulse)
      }
      mod2GraphAtomsMesh.setColorAt(i, _tmpColor)
    }
    mod2GraphAtomsMesh.instanceMatrix.needsUpdate = true
    if (mod2GraphAtomsMesh.instanceColor) mod2GraphAtomsMesh.instanceColor.needsUpdate = true

    // 4. Update explode guides and all horizontal 3D conduits & extraction rays
    explodeGuides.update(ex)
    updateConduits(activeModuleId, target.logitIdx)

    // 5. Reset zero-allocated per-edge and per-atom activation energy arrays
    edgeEnergy.fill(0)
    atomEnergy.fill(0)

    for (let i = 0; i < dirEdges.length; i++) {
      const hop = edgeHop[i]
      if (hop > 0) {
        const d = hopRadius - hop
        const wave = Math.exp(-(d * d) * 2.8) * hopFade
        edgeEnergy[i] = Math.min(1, edgeEnergy[i] + wave * 0.78)
      }
    }
    for (let a = 0; a < ATOMS_YZ.length; a++) {
      const hop = atomHop[a]
      if (hop <= 3) {
        const d = hopRadius - hop
        const wave = Math.exp(-(d * d) * 2.6) * hopFade
        atomEnergy[a] = Math.min(1, atomEnergy[a] + wave * 0.72)
      }
    }

    const msgFlowDim = Boolean(activeModuleId && !mpFocused)
    const extractFlowDim = Boolean(activeModuleId && !m1Focused && !m2Focused)
    const regFlowDim = Boolean(activeModuleId && !m2Focused && !chFocused && !mpFocused)
    const readoutFlowDim = Boolean(activeModuleId && !mpFocused && !roFocused)
    const logitFlowDim = Boolean(activeModuleId && !roFocused && !ffnFocused)

    // 6a. Flow Stream 0..62: 63 Vivid 3D Directed Message Capsules inside MOD-04 YZ chamber
    for (let i = 0; i < MSG_PACKET_COUNT; i++) {
      const desc = msgPackets[i]
      const walk = walks[desc.walkIdx]
      const u = wrapUnit(t * walk.speed * desc.speedMul + desc.phase)

      const res = evalWalkPoint(walk, u, _tmpPos)
      const seg = walk.segments[res.segIdx]

      const uNext = walk.closed ? wrapUnit(u + 0.008) : Math.min(0.9999, u + 0.008)
      evalWalkPoint(walk, uNext, _tmpNext)
      _tmpTan.subVectors(_tmpNext, _tmpPos)
      if (_tmpTan.lengthSq() > 1e-8) _tmpTan.normalize()
      else _tmpTan.copy(seg.dir)

      const env =
        (walk.closed ? 1.0 : smoothstep(0.0, 0.075, u) * (1 - smoothstep(0.925, 1.0, u))) *
        (msgFlowDim ? 0.28 : 1.0)

      const midDist = (res.localT - 0.5) / 0.28
      const eBoost = Math.exp(-(midDist * midDist))
      edgeEnergy[seg.edgeIdx] = Math.min(1, edgeEnergy[seg.edgeIdx] + eBoost)

      const arriveBoost = smoothstep(0.55, 0.98, res.localT)
      atomEnergy[seg.to] = Math.min(1, atomEnergy[seg.to] + arriveBoost * 0.85)
      const departBoost = 1 - smoothstep(0.02, 0.34, res.localT)
      atomEnergy[seg.from] = Math.min(1, atomEnergy[seg.from] + departBoost * 0.45)

      _dummy.position.set(
        mod4.position.x + _tmpPos.x,
        mod4.position.y + _tmpPos.y,
        mod4.position.z + _tmpPos.z,
      )
      _tmpQuat.setFromUnitVectors(_yAxis, _tmpTan)
      _dummy.quaternion.copy(_tmpQuat)
      _dummy.scale.set(0.042 * env, 0.125 * env, 0.042 * env)
      _dummy.updateMatrix()
      flowMesh.setMatrixAt(i, _dummy.matrix)

      _tmpColor.copy(desc.walkIdx >= 10 ? colAmber : colCyan).lerp(colBlue, 0.24)
      if (msgFlowDim) _tmpColor.lerp(colEdgeBase, 0.65)
      flowMesh.setColorAt(i, _tmpColor)
    }

    // 6b. Flow Stream 63..87: 25 Glowing 3D Horizontal Extraction Pulses (MOD-01 -> MOD-02)
    let flowCursor = MSG_PACKET_COUNT
    for (let i = 0; i < EXTRACT_PACKET_COUNT; i++) {
      const desc = extractPackets[i]
      const [, ay, az, el] = ATOMS_YZ[desc.atomIdx]
      const u = wrapUnit(t * desc.speed + desc.phase)
      const env =
        smoothstep(0.0, 0.1, u) * (1 - smoothstep(0.9, 1.0, u)) * (extractFlowDim ? 0.28 : 1.0)

      _tmpVecA.set(mod1.position.x + 0.12, mod1.position.y + ay, mod1.position.z + az)
      _tmpVecB.set(mod2.position.x - 0.04, mod2.position.y + ay, mod2.position.z + az)
      _tmpPos.lerpVectors(_tmpVecA, _tmpVecB, u)

      _dummy.position.copy(_tmpPos)
      _dummy.quaternion.identity()
      _dummy.scale.set(0.11 * env, 0.032 * env, 0.032 * env)
      _dummy.updateMatrix()
      flowMesh.setMatrixAt(flowCursor + i, _dummy.matrix)

      _tmpColor.copy(el === 'O' ? colCpkOxygen : colAmber).lerp(colCyan, smoothstep(0.35, 0.9, u))
      if (extractFlowDim) _tmpColor.lerp(colEdgeBase, 0.65)
      flowMesh.setColorAt(flowCursor + i, _tmpColor)
    }

    // 6c. Flow Stream 88..103: 16 Horizontal Registration Pulses (MOD-02 -> MOD-03 -> MOD-04)
    flowCursor += EXTRACT_PACKET_COUNT
    for (let i = 0; i < REG_PACKET_COUNT; i++) {
      const desc = regPackets[i]
      const [, ay, az] = ATOMS_YZ[desc.atomIdx]
      const u = wrapUnit(t * desc.speed + desc.phase)
      const env =
        smoothstep(0.0, 0.1, u) * (1 - smoothstep(0.9, 1.0, u)) * (regFlowDim ? 0.28 : 1.0)

      if (u < 0.5) {
        const lu = u * 2
        _tmpVecA.set(mod2.position.x + 0.14, mod2.position.y + ay, mod2.position.z + az)
        _tmpVecB.set(mod3.position.x - 0.07, mod3.position.y + ay, mod3.position.z + az)
        _tmpPos.lerpVectors(_tmpVecA, _tmpVecB, lu)
      } else {
        const lu = (u - 0.5) * 2
        _tmpVecA.set(mod3.position.x + 0.07, mod3.position.y + ay, mod3.position.z + az)
        _tmpVecB.set(mod4.position.x - 0.07, mod4.position.y + ay, mod4.position.z + az)
        _tmpPos.lerpVectors(_tmpVecA, _tmpVecB, lu)
      }

      _dummy.position.copy(_tmpPos)
      _dummy.quaternion.identity()
      _dummy.scale.set(0.105 * env, 0.03 * env, 0.03 * env)
      _dummy.updateMatrix()
      flowMesh.setMatrixAt(flowCursor + i, _dummy.matrix)

      _tmpColor.copy(colCyan).lerp(colBlue, smoothstep(0.2, 0.85, u))
      if (regFlowDim) _tmpColor.lerp(colEdgeBase, 0.65)
      flowMesh.setColorAt(flowCursor + i, _tmpColor)
    }

    // 6d. Flow Stream 104..115: 12 Readout Pulses (MOD-04 h_m bars -> MOD-05 input column)
    flowCursor += REG_PACKET_COUNT
    inNeuronEnergy.fill(0)
    for (let i = 0; i < READOUT_PACKET_COUNT; i++) {
      const desc = readoutPackets[i]
      const u = wrapUnit(t * desc.speed + desc.phase)
      const uNext = Math.min(1, u + 0.015)
      const curve = projCurves[desc.curveIdx]

      curve.getPoint(u, _tmpPos)
      curve.getPoint(uNext, _tmpNext)
      _tmpTan.subVectors(_tmpNext, _tmpPos)
      if (_tmpTan.lengthSq() > 1e-8) _tmpTan.normalize()
      else _tmpTan.set(1, 0, 0)

      const env =
        smoothstep(0.0, 0.09, u) * (1 - smoothstep(0.91, 1.0, u)) * (readoutFlowDim ? 0.28 : 1.0)
      const arrive = smoothstep(0.6, 0.96, u)
      inNeuronEnergy[desc.curveIdx] = Math.min(1, inNeuronEnergy[desc.curveIdx] + arrive * 0.8)

      _dummy.position.copy(_tmpPos)
      _tmpQuat.setFromUnitVectors(_yAxis, _tmpTan)
      _dummy.quaternion.copy(_tmpQuat)
      _dummy.scale.set(0.036 * env, 0.11 * env, 0.036 * env)
      _dummy.updateMatrix()
      flowMesh.setMatrixAt(flowCursor + i, _dummy.matrix)

      const isRdkit = desc.curveIdx >= 4
      _tmpColor.copy(isRdkit ? colAmber : colCyan).lerp(isRdkit ? colRdkit : colEmeraldBright, u * 0.5)
      if (readoutFlowDim) _tmpColor.lerp(colEdgeBase, 0.65)
      flowMesh.setColorAt(flowCursor + i, _tmpColor)
    }

    // 6e. Flow Stream 116..124: 9 Logit Pulses (MOD-05 z -> MOD-06 Sigmoid S-Curve)
    flowCursor += READOUT_PACKET_COUNT
    for (let i = 0; i < LOGIT_PACKET_COUNT; i++) {
      const desc = logitPackets[i]
      const u = wrapUnit(t * desc.speed + desc.phase)
      const uNext = Math.min(1, u + 0.018)
      const curve = logitCurves[desc.curveIdx]

      curve.getPoint(u, _tmpPos)
      curve.getPoint(uNext, _tmpNext)
      _tmpTan.subVectors(_tmpNext, _tmpPos)
      if (_tmpTan.lengthSq() > 1e-8) _tmpTan.normalize()
      else _tmpTan.set(1, 0, 0)

      const isSelected = desc.curveIdx === target.logitIdx
      const scaleMul = isSelected ? 1.18 : 0.62
      const env =
        smoothstep(0.0, 0.1, u) *
        (1 - smoothstep(0.9, 1.0, u)) *
        (logitFlowDim ? 0.28 : 1.0) *
        scaleMul

      _dummy.position.copy(_tmpPos)
      _tmpQuat.setFromUnitVectors(_yAxis, _tmpTan)
      _dummy.quaternion.copy(_tmpQuat)
      _dummy.scale.set(0.038 * env, 0.11 * env, 0.038 * env)
      _dummy.updateMatrix()
      flowMesh.setMatrixAt(flowCursor + i, _dummy.matrix)

      _tmpColor.copy(isSelected ? (liveProb >= 0.5 ? colEmeraldBright : colRose) : colConduitBase)
      if (logitFlowDim) _tmpColor.lerp(colEdgeBase, 0.65)
      flowMesh.setColorAt(flowCursor + i, _tmpColor)
    }

    flowMesh.instanceMatrix.needsUpdate = true
    if (flowMesh.instanceColor) flowMesh.instanceColor.needsUpdate = true

    // 7. Update MOD-03 chevronMesh (58 Sculpted 3D Antiparallel Arrowheads offset at ±0.055 X)
    for (let i = 0; i < dirEdges.length; i++) {
      const e = dirEdges[i]
      const phaseShift = e.polarity === 0 ? 0 : Math.PI
      const wave = 0.5 + 0.5 * Math.sin(t * 2.4 - e.bondIdx * 0.42 + phaseShift)
      const scXZ = 0.94 + 0.18 * wave
      const scY = 0.94 + 0.3 * wave

      _dummy.position.set(e.reliefX, e.chevronPos.y, e.chevronPos.z)
      _dummy.quaternion.copy(e.chevronQuat)
      _dummy.scale.set(scXZ, scY, scXZ)
      _dummy.updateMatrix()
      chevronMesh.setMatrixAt(i, _dummy.matrix)

      // Color siempre saturado: el pulso solo aviva, nunca lo lava hacia el gris.
      let mix = 0.8 + 0.2 * wave
      if (chFocused) mix = 1
      _tmpColor.copy(colEdgeBase).lerp(e.polarity === 0 ? colCyan : colRevChannel, mix)
      chevronMesh.setColorAt(i, _tmpColor)
    }
    chevronMesh.instanceMatrix.needsUpdate = true
    if (chevronMesh.instanceColor) chevronMesh.instanceColor.needsUpdate = true

    // 8. Update MOD-04 Unified State & Readout Mesh (58 Capacitors + 25 Collars + 16 h_m Vector Bars)
    // 8a. 0..57: 58 Extruded 3D Hidden-State Capacitors pulsing along +X
    for (let i = 0; i < dirEdges.length; i++) {
      const e = dirEdges[i]
      const fwd = edgeEnergy[i]
      const rev = edgeEnergy[e.reverseIdx]
      const suppressed = smoothstep(0.14, 0.72, rev - fwd)
      const sx = RESIDUAL_BASE_SX + 1.1 * fwd * (1 - 0.35 * suppressed)

      _dummy.position.set(e.reliefX * 0.5, e.midPos.y, e.midPos.z)
      _tmpEuler.set(e.angleYZ, 0, 0, 'XYZ')
      _dummy.quaternion.setFromEuler(_tmpEuler)
      _dummy.scale.set(0.11 * sx, 0.032, 0.032)
      _dummy.updateMatrix()
      mod4StateMesh.setMatrixAt(i, _dummy.matrix)

      let mix = 0.22 + 0.78 * fwd
      if (mpFocused) mix = Math.min(1, mix + 0.18)
      _tmpColor2.copy(colBlue).lerp(colCyan, fwd)
      _tmpColor.copy(colEdgeBase).lerp(_tmpColor2, mix)
      if (suppressed > 0.01) {
        _tmpColor.lerp(colSuppressed, suppressed * 0.78)
      }
      mod4StateMesh.setColorAt(i, _tmpColor)
    }

    // 8b. 58..82: 25 Raised 3D Atom Aggregator Collars h_v
    const atomStart = dirEdges.length
    for (let i = 0; i < ATOMS_YZ.length; i++) {
      const [, ay, az, el, role] = ATOMS_YZ[i]
      const energy = atomEnergy[i]
      const isKey = el === 'O' || role === 'spiro'
      const sz = (isKey ? 0.088 : 0.072) * (1 + 0.18 * energy)
      const sx = 0.042 + 0.065 * energy

      _dummy.position.set(0.02 + sx * 0.3, ay, az)
      _dummy.quaternion.identity()
      _dummy.scale.set(sx, sz, sz)
      _dummy.updateMatrix()
      mod4StateMesh.setMatrixAt(atomStart + i, _dummy.matrix)

      let mix = (isKey ? 0.28 : 0.16) + 0.84 * energy
      if (mpFocused) mix = Math.min(1, mix + 0.18)
      _tmpColor2.copy(role === 'spiro' ? colAmber : colCyan)
      _tmpColor.copy(colEdgeBase).lerp(_tmpColor2, Math.min(1, mix))
      mod4StateMesh.setColorAt(atomStart + i, _tmpColor)
    }

    // 8c. 83..98: 16 Raised 3D Molecular Fingerprint & RDKit Descriptor Vector Bars h_m projecting +X
    const fpStart = atomStart + ATOMS_YZ.length
    for (let i = 0; i < FINGERPRINT_COUNT; i++) {
      const isRdkit = i >= LEARNED_FP_COUNT
      const norm = i / (FINGERPRINT_COUNT - 1)
      const yPos = 0.72 - norm * 1.44
      const barWave = 0.5 + 0.5 * Math.sin(t * 2.5 - i * 0.45)
      const barLen = isRdkit
        ? 0.16 + 0.14 * RDKIT_PROFILE[i - LEARNED_FP_COUNT] + 0.03 * barWave
        : 0.12 + 0.2 * (0.35 + 0.65 * barWave * (0.5 + 0.5 * hopActive))

      _dummy.position.set(0.26 + barLen * 0.5, yPos, 0)
      _dummy.quaternion.identity()
      _dummy.scale.set(barLen, 0.056, 0.14)
      _dummy.updateMatrix()
      mod4StateMesh.setMatrixAt(fpStart + i, _dummy.matrix)

      if (isRdkit) {
        _tmpColor.copy(colEdgeBase).lerp(colRdkit, mpFocused ? 0.96 : 0.82)
      } else {
        _tmpColor2.copy(colCyan).lerp(colEmeraldBright, 0.35 + 0.55 * barWave)
        _tmpColor.copy(colEdgeBase).lerp(_tmpColor2, mpFocused ? 0.95 : 0.52 + 0.48 * barWave)
      }
      mod4StateMesh.setColorAt(fpStart + i, _tmpColor)
    }
    mod4StateMesh.instanceMatrix.needsUpdate = true
    if (mod4StateMesh.instanceColor) mod4StateMesh.instanceColor.needsUpdate = true

    // 9. Update MOD-05 Volumetric 3D Neural Matrix Slabs (W1, W2), 3D Neurons & Weighted Synapses
    const inWave = Math.exp(-Math.pow((ffnWave - 0.1) / 0.12, 2))
    const hidWave = Math.exp(-Math.pow((ffnWave - 0.5) / 0.12, 2))
    const outWave = Math.exp(-Math.pow((ffnWave - 0.88) / 0.14, 2))

    // 9a. Matrix Slab W1 (6x5 = 30 extruded 3D activation voxels in YZ plane at W1_X)
    hidNeuronEnergy.fill(0)
    let cellIdx = 0
    for (let r = 0; r < W1_ROWS; r++) {
      const wy = (W1_ROWS * 0.5 - 0.5 - r) * W1_DY
      for (let c = 0; c < W1_COLS; c++) {
        const wz = (c - (W1_COLS - 1) * 0.5) * W1_DZ
        const wVal = w1Weights[cellIdx]
        const colTargetPhase = 0.16 + (c / (W1_COLS - 1)) * 0.28
        const multFire = Math.exp(-Math.pow((ffnWave - colTargetPhase) / 0.085, 2))
        const rowBoost = 0.45 + 0.55 * inNeuronEnergy[r]
        const act = Math.min(1, multFire * rowBoost * (0.55 + 0.45 * Math.abs(wVal)))
        hidNeuronEnergy[c] = Math.min(1, hidNeuronEnergy[c] + act * 0.24)

        const scX = 0.65 + 1.45 * act
        const scYZ = 0.9 + 0.14 * act
        _dummy.position.set(W1_X + 0.03 * act, wy, wz)
        _dummy.quaternion.identity()
        _dummy.scale.set(scX, scYZ, scYZ)
        _dummy.updateMatrix()
        mod5MatrixCellsMesh.setMatrixAt(cellIdx, _dummy.matrix)

        const baseCol = wVal >= 0 ? (r >= 4 ? colRdkit : colCyan) : colMatrixNeg
        let mix = 0.28 + 0.72 * act
        if (roFocused) mix = Math.min(1, mix + 0.16)
        _tmpColor.copy(colEdgeBase).lerp(baseCol, mix)
        if (act > 0.45 && wVal >= 0) {
          _tmpColor.lerp(colEmeraldBright, (act - 0.45) * 0.72)
        }
        mod5MatrixCellsMesh.setColorAt(cellIdx, _tmpColor)
        cellIdx++
      }
    }

    // 9b. Matrix Slab W2 (5x3 = 15 extruded 3D activation voxels in YZ plane at W2_X)
    outNeuronEnergy.fill(0)
    for (let r = 0; r < W2_ROWS; r++) {
      const wy = (W2_ROWS * 0.5 - 0.5 - r) * W2_DY
      for (let c = 0; c < W2_COLS; c++) {
        const wz = (c - (W2_COLS - 1) * 0.5) * W2_DZ
        const wVal = w2Weights[r * W2_COLS + c]
        const colTargetPhase = 0.56 + (c / (W2_COLS - 1)) * 0.26
        const multFire = Math.exp(-Math.pow((ffnWave - colTargetPhase) / 0.09, 2))
        const isTargetCol = c === target.logitIdx
        const act = Math.min(
          1,
          multFire * (isTargetCol ? 1.12 : 0.68) * (0.5 + 0.5 * Math.abs(wVal)),
        )
        outNeuronEnergy[c] = Math.min(1, outNeuronEnergy[c] + act * 0.28)

        const scX = 0.68 + 1.5 * act
        const scYZ = 0.9 + 0.16 * act
        _dummy.position.set(W2_X + 0.032 * act, wy, wz)
        _dummy.quaternion.identity()
        _dummy.scale.set(scX, scYZ, scYZ)
        _dummy.updateMatrix()
        mod5MatrixCellsMesh.setMatrixAt(cellIdx, _dummy.matrix)

        const baseCol = isTargetCol
          ? liveProb >= 0.5
            ? colEmeraldBright
            : colRose
          : wVal >= 0
            ? colBlue
            : colMatrixNeg
        let mix = (isTargetCol ? 0.38 : 0.24) + 0.72 * act
        if (roFocused) mix = Math.min(1, mix + 0.16)
        _tmpColor.copy(colEdgeBase).lerp(baseCol, Math.min(1, mix))
        mod5MatrixCellsMesh.setColorAt(cellIdx, _tmpColor)
        cellIdx++
      }
    }
    mod5MatrixCellsMesh.instanceMatrix.needsUpdate = true
    if (mod5MatrixCellsMesh.instanceColor) mod5MatrixCellsMesh.instanceColor.needsUpdate = true

    // 9c. 14 Chunky 3D Spherical Neurons (6 Input h_m + 5 Hidden ReLU + 3 Output Logits z)
    let nIdx = 0
    for (let i = 0; i < FFN_IN_COUNT; i++) {
      const isRdkit = i >= 4
      const e = Math.min(1, 0.25 + 0.45 * inNeuronEnergy[i] + 0.5 * inWave)
      const sc = 0.92 + 0.26 * e
      _dummy.position.set(FFN_IN_X, FFN_IN_YS[i], 0)
      _dummy.quaternion.identity()
      _dummy.scale.setScalar(sc)
      _dummy.updateMatrix()
      mod5NeuronsMesh.setMatrixAt(nIdx, _dummy.matrix)

      _tmpColor.copy(colEdgeBase).lerp(isRdkit ? colAmber : colCyan, 0.42 + 0.58 * e)
      mod5NeuronsMesh.setColorAt(nIdx, _tmpColor)
      nIdx++
    }
    for (let i = 0; i < FFN_HID_COUNT; i++) {
      const e = Math.min(1, 0.22 + 0.55 * hidNeuronEnergy[i] + 0.5 * hidWave)
      const sc = 0.94 + 0.28 * e
      _dummy.position.set(FFN_HID_X, FFN_HID_YS[i], 0)
      _dummy.quaternion.identity()
      _dummy.scale.setScalar(sc)
      _dummy.updateMatrix()
      mod5NeuronsMesh.setMatrixAt(nIdx, _dummy.matrix)

      _tmpColor.copy(colBlue).lerp(colEmeraldBright, e * 0.72)
      mod5NeuronsMesh.setColorAt(nIdx, _tmpColor)
      nIdx++
    }
    for (let i = 0; i < FFN_OUT_COUNT; i++) {
      const isSelected = i === target.logitIdx
      const e = Math.min(1, (isSelected ? 0.55 : 0.2) + 0.5 * outNeuronEnergy[i] + 0.45 * outWave)
      const sc = (isSelected ? 1.1 : 0.88) + 0.25 * e
      _dummy.position.set(FFN_OUT_X, FFN_OUT_YS[i], 0)
      _dummy.quaternion.identity()
      _dummy.scale.setScalar(sc)
      _dummy.updateMatrix()
      mod5NeuronsMesh.setMatrixAt(nIdx, _dummy.matrix)

      if (isSelected) {
        _tmpColor.copy(liveProb >= 0.5 ? colEmeraldBright : colRose)
      } else {
        _tmpColor.copy(colEdgeBase).lerp(colCyan, 0.35 + 0.4 * e)
      }
      mod5NeuronsMesh.setColorAt(nIdx, _tmpColor)
      nIdx++
    }
    mod5NeuronsMesh.instanceMatrix.needsUpdate = true
    if (mod5NeuronsMesh.instanceColor) mod5NeuronsMesh.instanceColor.needsUpdate = true

    // 9d. Glowing Weighted Synapses firing in a crisp left-to-right wave
    const synCol = ffnSynapseGeo.attributes.color
    let sVert = 0
    for (let r = 0; r < FFN_IN_COUNT; r++) {
      for (let c = 0; c < FFN_HID_COUNT; c++) {
        const wVal = w1Weights[r * W1_COLS + c]
        const wStrength = 0.35 + 0.65 * Math.abs(wVal)
        const waveIn = Math.exp(-Math.pow((ffnWave - (0.14 + c * 0.04)) / 0.11, 2))
        const waveOut = Math.exp(-Math.pow((ffnWave - (0.34 + c * 0.04)) / 0.11, 2))
        const sigCol = wVal >= 0 ? (r >= 4 ? colAmber : colCyan) : colMatrixNeg

        _tmpColor.copy(colConduitDim).lerp(sigCol, Math.min(1, (0.22 + 0.78 * waveIn) * wStrength))
        synCol.setXYZ(sVert++, _tmpColor.r, _tmpColor.g, _tmpColor.b)
        synCol.setXYZ(sVert++, _tmpColor.r, _tmpColor.g, _tmpColor.b)

        _tmpColor.copy(colConduitDim).lerp(colBlue, Math.min(1, (0.22 + 0.78 * waveOut) * wStrength))
        synCol.setXYZ(sVert++, _tmpColor.r, _tmpColor.g, _tmpColor.b)
        synCol.setXYZ(sVert++, _tmpColor.r, _tmpColor.g, _tmpColor.b)
      }
    }
    for (let r = 0; r < FFN_HID_COUNT; r++) {
      for (let c = 0; c < FFN_OUT_COUNT; c++) {
        const wVal = w2Weights[r * W2_COLS + c]
        const wStrength = 0.4 + 0.6 * Math.abs(wVal)
        const isSelected = c === target.logitIdx
        const waveIn = Math.exp(-Math.pow((ffnWave - (0.58 + c * 0.06)) / 0.11, 2))
        const waveOut = Math.exp(-Math.pow((ffnWave - (0.76 + c * 0.06)) / 0.11, 2))
        const sigCol = isSelected
          ? liveProb >= 0.5
            ? colEmeraldBright
            : colRose
          : colBlue

        _tmpColor.copy(colConduitDim).lerp(
          sigCol,
          Math.min(1, ((isSelected ? 0.38 : 0.18) + 0.72 * waveIn) * wStrength),
        )
        synCol.setXYZ(sVert++, _tmpColor.r, _tmpColor.g, _tmpColor.b)
        synCol.setXYZ(sVert++, _tmpColor.r, _tmpColor.g, _tmpColor.b)

        _tmpColor.copy(colConduitDim).lerp(
          sigCol,
          Math.min(1, ((isSelected ? 0.42 : 0.18) + 0.75 * waveOut) * wStrength),
        )
        synCol.setXYZ(sVert++, _tmpColor.r, _tmpColor.g, _tmpColor.b)
        synCol.setXYZ(sVert++, _tmpColor.r, _tmpColor.g, _tmpColor.b)
      }
    }
    synCol.needsUpdate = true

    // 10. Update MOD-06 Sigmoid S-Curve Bead, Dynamic Drop-Lines & Floating Roulette Readout
    sigmoidPoint(liveZ, _beadLocalPos)
    sigmoidBeadMesh.position.set(_beadLocalPos.x, _beadLocalPos.y, 0.05)
    const beadPulse = isLocked ? 1.12 + 0.08 * Math.sin(t * 5.0) : 1.0 + 0.1 * Math.sin(t * 14.0)
    sigmoidBeadMesh.scale.setScalar(ffnFocused ? beadPulse * 1.1 : beadPulse)

    if (liveProb >= 0.5) {
      _tmpColor.copy(colCyan).lerp(colEmeraldBright, smoothstep(0.5, 0.78, liveProb))
    } else {
      _tmpColor.copy(colRose).lerp(colCyan, smoothstep(0.22, 0.5, liveProb))
    }
    sigmoidBeadMat.color.copy(_tmpColor)
    sigmoidBeadMat.emissive.copy(_tmpColor)
    sigmoidBeadMat.emissiveIntensity = currentIsDark
      ? isLocked
        ? 0.95
        : 0.75
      : isLocked
        ? 0.42
        : 0.28

    const axPos = sigAxesGeo.attributes.position
    const axCol = sigAxesGeo.attributes.color
    const dropStart = SIG_AXES_STATIC_SEGS * 2
    axPos.setXYZ(dropStart, _beadLocalPos.x, _beadLocalPos.y, 0.025)
    axPos.setXYZ(dropStart + 1, _beadLocalPos.x, SIGMOID_Y_BOTTOM, 0.025)
    axPos.setXYZ(dropStart + 2, _beadLocalPos.x, _beadLocalPos.y, 0.025)
    axPos.setXYZ(dropStart + 3, -SIGMOID_X_HALF - 0.08, _beadLocalPos.y, 0.025)
    for (let k = 0; k < 4; k++) {
      axCol.setXYZ(dropStart + k, _tmpColor.r, _tmpColor.g, _tmpColor.b)
    }
    axPos.needsUpdate = true
    axCol.needsUpdate = true

    drawRouletteCanvas(target, liveProb, isLocked)
  }

  // Initialize geometry buffers & instances before first frame
  update({ dt: 0, elapsed: 0, explode: 0, speed: 1, paused: false, activeModuleId: null, theme })

  const dispose = () => {
    mol3dAtomsMesh.dispose()
    mol3dBondsMesh.dispose()
    mod2GraphAtomsMesh.dispose()
    chevronMesh.dispose()
    mod4StateMesh.dispose()
    mod5MatrixCellsMesh.dispose()
    mod5NeuronsMesh.dispose()
    flowMesh.dispose()
    if (rouletteTex) rouletteTex.dispose()
    disposeSceneResources(root)
  }

  return {
    setTheme,
    update,
    dispose,
  }
}
