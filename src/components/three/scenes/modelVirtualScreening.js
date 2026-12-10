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
  id: 'virtual-screening',
  index: '/04',
  title: 'Cribado Virtual Molecular Completo',
  subtitle:
    'Base de datos → Docking → Dinámica Molecular → Metadinámica → Selección de leads.',
  domain: 'Química Computacional / Descubrimiento de Fármacos',
  placement: 'Soluciones /04 / Drug Discovery Core',
  description:
    'Embudo de cribado virtual de cinco etapas: cada filtro es más costoso y más físico que el anterior. Se parte de millones de moléculas y se termina con pocos leads con afinidad (ΔG_bind), estabilidad dinámica y cinética calculadas.',
  camera: {
    position: [12.66, 6.23, 15.85],
    target: [0.38, -0.04, 0],
    fov: 26,
  },
  modules: [
    {
      id: 'chemical-library-filters',
      code: 'MOD-01',
      shortTitle: 'Base de datos',
      title: 'Base de Datos Química y Filtrado Inicial',
      role: 'Reúne millones de moléculas (ZINC, ChEMBL) y descarta las que no parecen fármaco: reglas de Lipinski (Ro5), alertas PAINS y predicciones ADMET.',
      importance:
        'Gastar cómputo pesado en moléculas tóxicas, insolubles o promiscuas es inútil. Este filtro barato elimina ≈80–95 % del universo antes de las etapas costosas.',
      mechanism: 'Ro5: PM ≤ 500 · logP ≤ 5 · HBD ≤ 5 · HBA ≤ 10',
      metric: '~10⁶ → ~10⁵ moléculas · Ro5/PAINS/ADMET',
    },
    {
      id: 'molecular-docking-chamber',
      code: 'MOD-02',
      shortTitle: 'Docking',
      title: 'Docking Molecular (Acoplamiento)',
      role: 'Explora rápidamente posiciones y orientaciones (poses) de cada ligando dentro del sitio activo de la proteína y las puntúa con una función de scoring empírica.',
      importance:
        'Reduce miles de moléculas a decenas de complejos plausibles en horas. Pero es una foto estática: ignora el agua y el movimiento, por eso necesita las etapas siguientes.',
      mechanism: 'ΔG_dock ≈ ΣE_vdW + E_elec + E_H-bond + E_desolv (scoring empírico)',
      metric: '10³ → ~50 complejos · ΔG_dock ≤ −8 kcal/mol',
    },
    {
      id: 'md-water-box',
      code: 'MOD-03',
      shortTitle: 'Dinámica molecular',
      title: 'Dinámica Molecular (MD)',
      role: 'Integra las ecuaciones de Newton para todos los átomos del complejo en una caja de agua explícita a 310 K, de nanosegundos a microsegundos.',
      importance:
        'Comprueba si la pose del docking resiste la agitación térmica real. Los falsos positivos se desprenden del bolsillo; los verdaderos mantienen contactos y puentes de hidrógeno.',
      mechanism: 'F = m·a · paso 2 fs · NPT 310 K · RMSD(t), RMSF(i), H-bonds(t)',
      metric: '100 ns–1 µs · RMSD < 2–3 Å · H-bond > 70 %',
    },
    {
      id: 'metadynamics-fes',
      code: 'MOD-04',
      shortTitle: 'Metadinámica',
      title: 'Metadinámica (Well-Tempered)',
      role: 'Deposita colinas gaussianas de potencial sesgado V(s,t) sobre una variable colectiva s (p. ej. distancia ligando–bolsillo) hasta rellenar el pozo de energía libre y forzar el cruce de barreras.',
      importance:
        'La MD simple rara vez observa el desacoplamiento. La metadinámica lo acelera y reconstruye el paisaje F(s): da ΔG_bind, la altura de barrera y el tiempo de residencia, que predicen eficacia mejor que un score.',
      mechanism: 'V(s,t)=Σ h·e^(−V/kBΔT)·e^(−(s−s_i)²/2σ²) · F(s)=−γ/(γ−1)·V(s,t→∞)',
      metric: 'ΔG_bind ≈ −9 kcal/mol · barrera ΔG‡ · k_off ≈ 1/τ_res',
    },
    {
      id: 'lead-selection-vault',
      code: 'MOD-05',
      shortTitle: 'Leads',
      title: 'Selección de Leads Verificados',
      role: 'Entrega los candidatos finales que pasaron todo el embudo: afinidad ΔG_bind calculada, complejo estable en MD y perfil cinético/ADMET favorable.',
      importance:
        'Cada lead llega con evidencia triple (docking, MD, MetaD): se priorizan para síntesis y ensayo in vitro, evitando ensayos caros con moléculas que solo parecían buenas en papel.',
      mechanism: 'Lead = ΔG_bind bajo ∧ MD estable ∧ τ_res largo ∧ ADMET OK',
      metric: '3–5 leads · listos para síntesis e in vitro (IC50/MIC)',
    },
  ],
}

// -----------------------------------------------------------------------------
// Realistic 3D Drug-Like Small Molecule Templates (CPK-inspired atom types)
// Types: 'C' (carbon), 'N' (nitrogen), 'O' (oxygen), 'F' (fluorine/lead accent)
// -----------------------------------------------------------------------------
const HERO_DRUG = {
  // Pyrimidine-phenyl-amide inhibitor scaffold (13 atoms, 13 bonds)
  atoms: [
    // 6-membered aromatic pyrimidine ring (indices 0..5)
    { p: [0.065, 0.0, 0.0], r: 0.036, el: 'C' },
    { p: [0.008, 0.098, 0.008], r: 0.038, el: 'N' },
    { p: [-0.106, 0.098, 0.004], r: 0.036, el: 'C' },
    { p: [-0.163, 0.0, -0.006], r: 0.038, el: 'N' },
    { p: [-0.106, -0.098, -0.008], r: 0.036, el: 'C' },
    { p: [0.008, -0.098, -0.002], r: 0.036, el: 'C' },
    // Amide linker & carbonyl pharmacophore (indices 6..9)
    { p: [0.165, 0.022, 0.022], r: 0.035, el: 'C' },
    { p: [0.195, 0.118, 0.048], r: 0.04, el: 'O' }, // H-bond acceptor 1
    { p: [0.238, -0.056, -0.008], r: 0.038, el: 'N' }, // H-bond donor 2
    { p: [0.326, -0.022, -0.036], r: 0.034, el: 'C' },
    // Hydroxyl, fluorine & ortho-methyl substituents (indices 10..12)
    { p: [-0.165, 0.184, 0.026], r: 0.04, el: 'O' }, // H-bond donor/acceptor 0
    { p: [-0.165, -0.182, -0.028], r: 0.04, el: 'F' }, // H-bond/halogen anchor 3
    { p: [-0.264, -0.008, 0.034], r: 0.032, el: 'C' },
  ],
  bonds: [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 0],
    [0, 6],
    [6, 7],
    [6, 8],
    [8, 9],
    [2, 10],
    [4, 11],
    [3, 12],
  ],
  // Atom indices forming H-bonds with Asp(0), His(1), Lys(2), Tyr(3)
  hBondAtoms: [10, 7, 8, 11],
}

// Decoy / false-positive fragment for MOD-03 (9 atoms, 9 bonds)
const DECOY_DRUG = {
  atoms: [
    { p: [0.08, 0.0, 0.0], r: 0.033, el: 'C' },
    { p: [0.04, 0.072, 0.01], r: 0.033, el: 'C' },
    { p: [-0.04, 0.072, 0.0], r: 0.035, el: 'N' },
    { p: [-0.08, 0.0, -0.01], r: 0.033, el: 'C' },
    { p: [-0.04, -0.072, -0.01], r: 0.033, el: 'C' },
    { p: [0.04, -0.072, 0.0], r: 0.033, el: 'C' },
    { p: [0.165, 0.028, 0.02], r: 0.034, el: 'O' },
    { p: [-0.165, -0.02, 0.02], r: 0.032, el: 'C' },
    { p: [0.08, -0.142, -0.02], r: 0.032, el: 'C' },
  ],
  bonds: [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 0],
    [0, 6],
    [3, 7],
    [5, 8],
  ],
}

// Winner's Podium Lead #2: Fused 6+5 Indole-Sulfonamide scaffold (11 atoms, 12 bonds)
const LEAD_2_DRUG = {
  atoms: [
    { p: [-0.12, 0.052, 0.0], r: 0.034, el: 'C' },
    { p: [-0.03, 0.098, 0.008], r: 0.034, el: 'C' },
    { p: [0.058, 0.052, 0.0], r: 0.034, el: 'C' },
    { p: [0.058, -0.052, -0.008], r: 0.034, el: 'C' },
    { p: [-0.03, -0.098, 0.0], r: 0.034, el: 'C' },
    { p: [-0.12, -0.052, 0.006], r: 0.034, el: 'C' },
    // Fused 5-ring
    { p: [0.148, 0.078, 0.012], r: 0.037, el: 'N' },
    { p: [0.205, 0.0, 0.004], r: 0.034, el: 'C' },
    { p: [0.148, -0.078, -0.012], r: 0.034, el: 'C' },
    // Emerald & oxygen substituents
    { p: [-0.208, 0.095, 0.024], r: 0.039, el: 'F' },
    { p: [0.292, 0.012, -0.018], r: 0.038, el: 'O' },
  ],
  bonds: [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 0],
    [2, 6],
    [6, 7],
    [7, 8],
    [8, 3],
    [0, 9],
    [7, 10],
  ],
}

// Winner's Podium Lead #3: Triazine-Amine branched scaffold (10 atoms, 10 bonds)
const LEAD_3_DRUG = {
  atoms: [
    { p: [0.092, 0.0, 0.0], r: 0.036, el: 'N' },
    { p: [0.046, 0.08, 0.008], r: 0.034, el: 'C' },
    { p: [-0.046, 0.08, 0.004], r: 0.036, el: 'N' },
    { p: [-0.092, 0.0, -0.008], r: 0.034, el: 'C' },
    { p: [-0.046, -0.08, -0.006], r: 0.036, el: 'N' },
    { p: [0.046, -0.08, 0.0], r: 0.034, el: 'C' },
    { p: [0.11, 0.155, 0.026], r: 0.038, el: 'F' },
    { p: [-0.185, 0.012, 0.02], r: 0.037, el: 'O' },
    { p: [0.105, -0.158, -0.024], r: 0.035, el: 'C' },
    { p: [0.195, -0.142, -0.01], r: 0.038, el: 'F' },
  ],
  bonds: [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 0],
    [1, 6],
    [3, 7],
    [5, 8],
    [8, 9],
  ],
}

// -----------------------------------------------------------------------------
// 5 Protein Active-Site Amino-Acid Side-Chain Residues (Asp, His, Lys, Tyr, Ser)
// Mounted inside MOD-02 (Docking) and MOD-03 (MD) around the alpha-helix cavity
// -----------------------------------------------------------------------------
const M2_RESIDUES = [
  // Asp (upper-left, coral-red carboxylate)
  { root: [-0.28, 0.34, -0.36], tip: [-0.18, 0.21, -0.18], type: 'Asp', r: 0.048 },
  // His (upper-right, indigo-blue imidazole)
  { root: [0.3, 0.32, -0.34], tip: [0.2, 0.18, -0.17], type: 'His', r: 0.048 },
  // Lys (right-mid, electric-cyan amine)
  { root: [0.42, -0.04, -0.28], tip: [0.27, -0.04, -0.14], type: 'Lys', r: 0.046 },
  // Tyr (lower-left, warm-amber phenol)
  { root: [-0.28, -0.32, -0.34], tip: [-0.17, -0.2, -0.17], type: 'Tyr', r: 0.048 },
  // Ser (lower-right, emerald-teal hydroxyl)
  { root: [0.26, -0.32, -0.34], tip: [0.16, -0.19, -0.19], type: 'Ser', r: 0.044 },
]

const M3_RESIDUES = [
  { root: [-0.24, 0.25, -0.33], tip: [-0.15, 0.17, -0.17], type: 'Asp', r: 0.042 },
  { root: [0.24, 0.23, -0.32], tip: [0.16, 0.15, -0.16], type: 'His', r: 0.042 },
  { root: [0.32, -0.02, -0.27], tip: [0.21, -0.02, -0.14], type: 'Lys', r: 0.04 },
  { root: [-0.23, -0.23, -0.32], tip: [-0.15, -0.15, -0.16], type: 'Tyr', r: 0.042 },
  { root: [0.2, -0.23, -0.31], tip: [0.12, -0.15, -0.18], type: 'Ser', r: 0.038 },
]

// MOD-05 Winner's Podium Step Coordinates (2° Left, 1° Center Tallest, 3° Right)
const PODIUM_SLOTS = [
  // Index 0 = Rank 1° (Center, tallest)
  { x: 0.0, topY: 0.1, hoverY: 0.41, z: 0.02, scale: 0.88, drug: HERO_DRUG },
  // Index 1 = Rank 2° (Left, medium)
  { x: -0.45, topY: -0.1, hoverY: 0.2, z: 0.02, scale: 0.78, drug: LEAD_2_DRUG },
  // Index 2 = Rank 3° (Right, lower)
  { x: 0.45, topY: -0.24, hoverY: 0.05, z: 0.02, scale: 0.76, drug: LEAD_3_DRUG },
]

// 3 streamlined funneling lanes
const LANES = [
  { inY: 0.0, inZ: 0.0, midY: 0.0, midZ: 0.0, mdY: 0.04, mdZ: 0.0, podiumIdx: 0 },
  { inY: 0.34, inZ: 0.3, midY: 0.16, midZ: 0.16, mdY: 0.22, mdZ: 0.12, podiumIdx: 1 },
  { inY: -0.34, inZ: -0.3, midY: -0.16, midZ: -0.16, mdY: -0.18, mdZ: -0.12, podiumIdx: 2 },
]

const PLATE_TAPER = [0.96, 0.82, 0.68]

// Unified compoundMesh instance ranges (129 total, 1 DC)
const PASSING_PER_LANE = 4
const PASSING_COUNT = LANES.length * PASSING_PER_LANE // 12 (0..11)
const REJECTED_COUNT = 48 // 12..59
const RESERVOIR_COUNT = 20 // 60..79
const WATER_COUNT = 48 // 80..127 (H2O triatomic micro-clusters in MOD-03)
const METAD_LEAD_COUNT = 1 // 128 (synchronized MOD-04 -> MOD-05 barrier-crossing lead transfer)
const TOTAL_COMPOUNDS =
  PASSING_COUNT + REJECTED_COUNT + RESERVOIR_COUNT + WATER_COUNT + METAD_LEAD_COUNT // 129

// Unified Realistic 3D Molecule + Amino-Acid InstancedMeshes (2 DC total: atoms + bonds)
// Atoms: M2 hero(13) + M3 stable(13) + M3 decoy(9) + M5 leads(13+11+10=34) + M2 residues(5) + M3 residues(5) = 79
const TOTAL_ATOMS =
  HERO_DRUG.atoms.length * 2 +
  DECOY_DRUG.atoms.length +
  HERO_DRUG.atoms.length +
  LEAD_2_DRUG.atoms.length +
  LEAD_3_DRUG.atoms.length +
  M2_RESIDUES.length +
  M3_RESIDUES.length

// Bonds: M2 hero(13) + M3 stable(13) + M3 decoy(9) + M5 leads(13+12+10=35) + M2 res stems(5) + M3 res stems(5) + 3 podium emerald discs = 83
const TOTAL_BONDS =
  HERO_DRUG.bonds.length * 2 +
  DECOY_DRUG.bonds.length +
  HERO_DRUG.bonds.length +
  LEAD_2_DRUG.bonds.length +
  LEAD_3_DRUG.bonds.length +
  M2_RESIDUES.length +
  M3_RESIDUES.length +
  PODIUM_SLOTS.length

// MOD-03 MD telemetry bars (8 RMSF + 24 RMSD = 32, 1 DC)
const RMSF_COUNT = 8
const RMSD_COUNT = 24
const MD_BAR_COUNT = RMSF_COUNT + RMSD_COUNT

// MOD-04 Well-Tempered Metadynamics constants (kept intact!)
const FES_NS = 48
const FES_NZ = 5
const FES_WIDTH = 1.48
const FES_DEPTH = 0.5
const FES_Y_BASE = 0.02
const FES_Y_SCALE = 0.56
const N_HILLS = 40
const HILL_SIGMA = 0.045
const HILL_DT = 0.22
const METAD_CYCLE = 14.0
const METAD_GAMMA = 8.0

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function wrap01(val) {
  return ((val % 1) + 1) % 1
}

function clamp01(val) {
  return Math.max(0, Math.min(1, val))
}

function seededUnit(seed) {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return s - Math.floor(s)
}

function bareFES(s) {
  const d1 = (s - 0.22) / 0.09
  const d2 = (s - 0.68) / 0.08
  const d3 = (s - 0.46) / 0.06
  return (
    -1.0 * Math.exp(-0.5 * d1 * d1) -
    0.22 * Math.exp(-0.5 * d2 * d2) +
    0.45 * Math.exp(-0.5 * d3 * d3) +
    0.08 * s
  )
}

/**
 * Draws the crisp 3-panel Winner's Podium rank plate texture (2° | 1° | 3°).
 */
function paintPodiumPlatesCanvas(canvas, theme) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const isDark = theme === 'dark'
  const w = canvas.width
  const h = canvas.height
  const panelW = w / 3

  ctx.clearRect(0, 0, w, h)

  const panels = [
    { rank: '2°', sub: 'LEAD B', accent: isDark ? '#38bdf8' : '#0284c7', isFirst: false },
    { rank: '1°', sub: 'TOP LEAD', accent: isDark ? '#10b981' : '#047857', isFirst: true },
    { rank: '3°', sub: 'LEAD C', accent: isDark ? '#60a5fa' : '#1d4ed8', isFirst: false },
  ]

  for (let i = 0; i < 3; i++) {
    const p = panels[i]
    const x0 = i * panelW
    // Architectural plate background
    ctx.fillStyle = isDark ? (p.isFirst ? '#13201b' : '#18181b') : p.isFirst ? '#ecfdf5' : '#f4f4f0'
    ctx.fillRect(x0 + 4, 4, panelW - 8, h - 8)

    // Crisp outer border
    ctx.strokeStyle = p.accent
    ctx.lineWidth = p.isFirst ? 5 : 3
    ctx.strokeRect(x0 + 6, 6, panelW - 12, h - 12)

    // Top accent bar
    ctx.fillStyle = p.accent
    ctx.fillRect(x0 + 6, 6, panelW - 12, p.isFirst ? 14 : 9)

    // Rank numeral
    ctx.fillStyle = isDark ? '#f8fafc' : '#18181b'
    ctx.font = `700 ${p.isFirst ? 76 : 66}px system-ui, -apple-system, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(p.rank, x0 + panelW * 0.5, h * 0.52)

    // Sub-label
    ctx.fillStyle = p.accent
    ctx.font = '700 20px system-ui, -apple-system, sans-serif'
    ctx.fillText(p.sub, x0 + panelW * 0.5, h * 0.82)
  }
}

export function createSceneContent({ THREE, scene, theme = 'dark' }) {
  let currentTheme = theme
  const root = new THREE.Group()
  scene.add(root)

  const palInit = getPalette(theme)

  // Static geometry helpers (normalize -> merge -> immediately dispose sources)
  const makeBox = (w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const g = new THREE.BoxGeometry(w, h, d)
    if (rx) g.rotateX(rx)
    if (ry) g.rotateY(ry)
    if (rz) g.rotateZ(rz)
    if (x || y || z) g.translate(x, y, z)
    return g
  }

  // Sculpted curved 3D protein alpha-helix ribbon arc (C-shaped helix wrapping active site)
  const makeHelixRibbon = (radiusArc, coilRad, turns, zBack, tubeRad) => {
    const pts = []
    const steps = 42
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      // Arc from upper-front (+115 deg) around rear-right to lower-front (-115 deg)
      const arcAng = (0.64 - u * 1.28) * Math.PI
      const coilAng = u * turns * Math.PI * 2
      const baseX = Math.cos(arcAng) * radiusArc * 0.85 + 0.08
      const baseY = Math.sin(arcAng) * radiusArc
      const baseZ = zBack + (1 - Math.abs(u - 0.5) * 1.4) * -0.06
      const cx = baseX + Math.cos(coilAng) * coilRad * 0.72
      const cy = baseY + Math.sin(coilAng) * coilRad * 0.45
      const cz = baseZ + Math.sin(coilAng) * coilRad
      pts.push(new THREE.Vector3(cx, cy, cz))
    }
    const curve = new THREE.CatmullRomCurve3(pts)
    return new THREE.TubeGeometry(curve, 44, tubeRad, 6, false)
  }

  const normalizeAndMerge = (geometries) => {
    const normalized = []
    for (let i = 0; i < geometries.length; i++) {
      const raw = geometries[i]
      if (raw.index) {
        const nonIdx = raw.toNonIndexed()
        raw.dispose()
        normalized.push(nonIdx)
      } else {
        normalized.push(raw)
      }
    }
    const merged = mergeGeometries(normalized, false)
    for (let i = 0; i < normalized.length; i++) {
      normalized[i].dispose()
    }
    return merged
  }

  const buildMergedShell = (geometries, opts) => {
    const merged = normalizeAndMerge(geometries)
    return createDualShell(merged, { theme, edgeThreshold: 18, ...opts })
  }

  // ---------------------------------------------------------------------------
  // Architectural Base Datum Plane (1 DC)
  // ---------------------------------------------------------------------------
  const datum = createDatumPlane(-1.32, 18, theme)
  root.add(datum.mesh)

  // ---------------------------------------------------------------------------
  // MOD-01: Base de Datos Química y Filtrado Inicial (4 DC)
  // ---------------------------------------------------------------------------
  const mod1 = new THREE.Group()
  mod1.userData.moduleId = 'chemical-library-filters'
  mod1.userData.homePos = new THREE.Vector3(-3.05, 0.04, 0)
  mod1.userData.explodeOffset = new THREE.Vector3(-0.9, 0.14, 0)
  mod1.userData.accent = 'blue'
  mod1.position.copy(mod1.userData.homePos)

  const mod1Shell = buildMergedShell(
    [
      makeBox(0.86, 0.09, 1.44, -0.45, 0.68, 0),
      makeBox(0.86, 0.09, 1.44, -0.45, -0.68, 0),
      makeBox(0.22, 0.1, 1.26, -0.12, 0.59, 0),
      makeBox(0.22, 0.1, 1.26, -0.12, -0.59, 0),
      makeBox(0.86, 1.28, 0.09, -0.45, 0, -0.68),
      makeBox(0.1, 1.28, 0.1, -0.83, 0, 0.67),
      makeBox(0.1, 1.28, 0.1, -0.07, 0, 0.67),
      makeBox(0.76, 0.032, 0.045, -0.45, 0.32, -0.61),
      makeBox(0.76, 0.032, 0.045, -0.45, 0.0, -0.61),
      makeBox(0.76, 0.032, 0.045, -0.45, -0.32, -0.61),
      makeBox(0.92, 0.05, 0.18, 0.46, -0.7, 0),
    ],
    { variant: 'primary', moduleId: 'chemical-library-filters' },
  )
  mod1.add(mod1Shell) // 2 DC

  const plateGeo = normalizeAndMerge([
    makeBox(0.055, 0.2, 1.32, 0, 0.56, 0),
    makeBox(0.055, 0.2, 1.32, 0, -0.56, 0),
    makeBox(0.055, 0.92, 0.2, 0, 0, 0.56),
    makeBox(0.055, 0.92, 0.2, 0, 0, -0.56),
    makeBox(0.032, 0.032, 0.92, 0, 0, 0),
    makeBox(0.028, 0.92, 0.032, 0, 0, 0),
  ])

  const plateInstMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.metalRoughness,
    metalness: palInit.metalness,
    transparent: true,
    opacity: 1.0,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
  const plateInstMesh = new THREE.InstancedMesh(plateGeo, plateInstMat, 3)
  plateInstMesh.userData.moduleId = 'chemical-library-filters'
  plateInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod1.add(plateInstMesh) // 1 DC

  const basePlateEdgesGeo = new THREE.EdgesGeometry(plateGeo, 15)
  const baseEdgeArray = new Float32Array(basePlateEdgesGeo.attributes.position.array)
  const baseEdgeVertCount = baseEdgeArray.length / 3
  basePlateEdgesGeo.dispose()

  const plateEdgePositions = new Float32Array(baseEdgeVertCount * 3 * 3)
  const plateEdgeGeo = new THREE.BufferGeometry()
  plateEdgeGeo.setAttribute('position', new THREE.BufferAttribute(plateEdgePositions, 3))
  const plateEdgeMat = new THREE.LineBasicMaterial({
    color: palInit.edge,
    transparent: true,
    opacity: palInit.edgeOpacity,
  })
  plateEdgeMat.userData.shellVariant = 'primary'
  plateEdgeMat.userData.isCadEdge = true

  const plateEdgeLines = new THREE.LineSegments(plateEdgeGeo, plateEdgeMat)
  plateEdgeLines.userData.moduleId = 'chemical-library-filters'
  mod1.add(plateEdgeLines) // 1 DC
  root.add(mod1)

  // ---------------------------------------------------------------------------
  // MOD-02: Docking Molecular — Sculpted Protein Alpha-Helix Pocket (2 DC)
  // ---------------------------------------------------------------------------
  const mod2 = new THREE.Group()
  mod2.userData.moduleId = 'molecular-docking-chamber'
  mod2.userData.homePos = new THREE.Vector3(-1.25, 0.02, 0)
  mod2.userData.explodeOffset = new THREE.Vector3(-0.4, -0.12, 0.12)
  mod2.userData.accent = 'blue'
  mod2.position.copy(mod2.userData.homePos)

  const pocketShell = buildMergedShell(
    [
      // Upper & lower architectural protein domain caps
      makeBox(1.16, 0.11, 1.24, 0, 0.61, -0.06),
      makeBox(0.92, 0.11, 0.98, 0.06, 0.49, -0.14),
      makeBox(1.16, 0.11, 1.24, 0, -0.61, -0.06),
      makeBox(0.92, 0.11, 0.98, 0.06, -0.49, -0.14),
      // Rear catalytic pocket wall & right rear flank (-X and +Z wide open for clear ligand view)
      makeBox(1.14, 1.1, 0.12, 0, 0, -0.56),
      makeBox(0.14, 0.88, 0.44, 0.51, 0, -0.28),
      // Sculpted 3D protein alpha-helix backbone ribbon wrapping the binding pocket
      makeHelixRibbon(0.42, 0.068, 3.5, -0.34, 0.044),
    ],
    { variant: 'primary', moduleId: 'molecular-docking-chamber' },
  )
  mod2.add(pocketShell) // 2 DC
  root.add(mod2)

  // ---------------------------------------------------------------------------
  // MOD-03: Dinámica Molecular (MD) — Explicit Water Box + Protein Helix (3 DC)
  // ---------------------------------------------------------------------------
  const mod3 = new THREE.Group()
  mod3.userData.moduleId = 'md-water-box'
  mod3.userData.homePos = new THREE.Vector3(0.35, 0.02, 0)
  mod3.userData.explodeOffset = new THREE.Vector3(0.0, 0.18, 0)
  mod3.userData.accent = 'blue'
  mod3.position.copy(mod3.userData.homePos)

  const bx = 0.58
  const by = 0.6
  const bz = 0.56
  const rail = 0.042
  const mdBoxShell = buildMergedShell(
    [
      makeBox(rail, by * 2, rail, -bx, 0, -bz),
      makeBox(rail, by * 2, rail, bx, 0, -bz),
      makeBox(rail, by * 2, rail, -bx, 0, bz),
      makeBox(rail, by * 2, rail, bx, 0, bz),
      makeBox(bx * 2, rail, rail, 0, by, -bz),
      makeBox(bx * 2, rail, rail, 0, by, bz),
      makeBox(rail, rail, bz * 2, -bx, by, 0),
      makeBox(rail, rail, bz * 2, bx, by, 0),
      makeBox(bx * 2, rail, rail, 0, -by, -bz),
      makeBox(bx * 2, rail, rail, 0, -by, bz),
      makeBox(rail, rail, bz * 2, -bx, -by, 0),
      makeBox(rail, rail, bz * 2, bx, -by, 0),
      makeBox(bx * 1.92, 0.036, 0.22, 0, -by + 0.02, bz - 0.12),
      // Rear protein pocket support + sculpted alpha-helix ribbon inside water box
      makeBox(0.72, 0.58, 0.09, -0.02, 0.02, -0.44),
      makeHelixRibbon(0.31, 0.052, 3.0, -0.32, 0.036),
    ],
    { variant: 'primary', moduleId: 'md-water-box' },
  )
  mod3.add(mdBoxShell) // 2 DC

  const mdBarGeo = new THREE.BoxGeometry(0.026, 0.28, 0.032)
  mdBarGeo.translate(0, 0.14, 0)
  const mdBarMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.28 : 0.46,
    metalness: palInit.isDark ? 0.26 : 0.08,
    transparent: true,
    opacity: 1.0,
  })
  const mdBarsMesh = new THREE.InstancedMesh(mdBarGeo, mdBarMat, MD_BAR_COUNT)
  mdBarsMesh.userData.moduleId = 'md-water-box'
  mdBarsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod3.add(mdBarsMesh) // 1 DC
  root.add(mod3)

  // ---------------------------------------------------------------------------
  // MOD-04: Metadinámica (Well-Tempered) — KEPT VISUALLY INTACT (6 DC)
  // ---------------------------------------------------------------------------
  const mod4 = new THREE.Group()
  mod4.userData.moduleId = 'metadynamics-fes'
  mod4.userData.homePos = new THREE.Vector3(2.18, 0.0, 0)
  mod4.userData.explodeOffset = new THREE.Vector3(0.5, -0.1, -0.1)
  mod4.userData.accent = 'blue'
  mod4.position.copy(mod4.userData.homePos)

  const m4Parts = [
    makeBox(0.08, 1.38, 0.66, -0.82, 0, 0),
    makeBox(0.08, 1.38, 0.66, 0.82, 0, 0),
    makeBox(1.72, 0.07, 0.66, 0, -0.66, 0),
    makeBox(1.72, 0.045, 0.14, 0, 0.66, -0.24),
    makeBox(1.56, 0.036, 0.05, 0, 0.02, -0.3),
  ]
  for (let t = 0; t <= 8; t++) {
    const tx = -FES_WIDTH * 0.5 + (t / 8) * FES_WIDTH
    const isMajor = t % 2 === 0
    m4Parts.push(makeBox(0.016, isMajor ? 0.065 : 0.038, 0.04, tx, -0.605, 0.31))
  }
  const mod4Frame = buildMergedShell(m4Parts, { variant: 'primary', moduleId: 'metadynamics-fes' })
  mod4.add(mod4Frame) // 2 DC

  const bareF = new Float32Array(FES_NS)
  const sGrid = new Float32Array(FES_NS)
  for (let j = 0; j < FES_NS; j++) {
    const s = j / (FES_NS - 1)
    sGrid[j] = s
    bareF[j] = bareFES(s)
  }

  const Vsnap = new Array(N_HILLS + 1)
  Vsnap[0] = new Float32Array(FES_NS)
  const hillS = new Float32Array(N_HILLS)
  const hillH = new Float32Array(N_HILLS)
  const hillBaseF = new Float32Array(N_HILLS)
  const hillBaseV = new Float32Array(N_HILLS)
  const walkerS = new Float32Array(N_HILLS + 1)
  walkerS[0] = 0.22

  const invTwoSigma2 = 1 / (2 * HILL_SIGMA * HILL_SIGMA)
  const h0 = 0.175
  const dTvis = 1.45

  for (let i = 0; i < N_HILLS; i++) {
    const prevV = Vsnap[i]
    let bestJ = 0
    let bestE = Infinity
    const prevS = walkerS[i]
    const barrierIdx = Math.round(0.46 * (FES_NS - 1))
    const wellFloorE = bareF[10] + prevV[10]
    const barrierE = bareF[barrierIdx] + prevV[barrierIdx]
    const canCross = i >= 24 || wellFloorE >= barrierE - 0.14

    const jMax = canCross ? FES_NS - 4 : barrierIdx - 2
    for (let j = 3; j <= jMax; j++) {
      const e = bareF[j] + prevV[j]
      const distPenalty =
        canCross && i >= 26 && i <= 32
          ? -0.35 * (sGrid[j] > 0.46 ? 1 : 0)
          : Math.abs(sGrid[j] - prevS) * 0.18
      const score = e + distPenalty
      if (score < bestE) {
        bestE = score
        bestJ = j
      }
    }

    const kickMag = 0.032 + 0.075 * (i / (N_HILLS - 1))
    const kickSign = i % 2 === 0 ? 1 : -1
    const jitter = (seededUnit(i * 11.3 + 4.7) - 0.5) * 0.035
    let si = clamp01(
      sGrid[bestJ] + kickSign * kickMag * (0.45 + 0.55 * seededUnit(i * 7.1 + 1.9)) + jitter,
    )
    if (i === 27) si = 0.41
    else if (i === 28) si = 0.46
    else if (i === 29) si = 0.52
    else if (i === 30) si = 0.64
    si = Math.max(0.06, Math.min(0.94, si))

    const sIdxF = si * (FES_NS - 1)
    const idx0 = Math.min(FES_NS - 2, Math.floor(sIdxF))
    const frac = sIdxF - idx0
    const vAtS = prevV[idx0] * (1 - frac) + prevV[idx0 + 1] * frac
    const fAtS = bareF[idx0] * (1 - frac) + bareF[idx0 + 1] * frac
    const hi = h0 * Math.exp(-vAtS / dTvis)

    hillS[i] = si
    hillH[i] = hi
    hillBaseF[i] = fAtS
    hillBaseV[i] = vAtS
    walkerS[i + 1] = si

    const nextV = new Float32Array(FES_NS)
    for (let j = 0; j < FES_NS; j++) {
      const ds = sGrid[j] - si
      nextV[j] = prevV[j] + hi * Math.exp(-ds * ds * invTwoSigma2)
    }
    Vsnap[i + 1] = nextV
  }

  const reconF = new Float32Array(FES_NS)
  const finalV = Vsnap[N_HILLS]
  const wtFactor = METAD_GAMMA / (METAD_GAMMA - 1)
  const rawMin = Math.min(...bareF)
  let reconMin = Infinity
  for (let j = 0; j < FES_NS; j++) {
    const val = -wtFactor * finalV[j]
    reconF[j] = val
    if (val < reconMin) reconMin = val
  }
  const reconShift = rawMin - reconMin
  for (let j = 0; j < FES_NS; j++) {
    reconF[j] += reconShift
  }

  const wellIdx = Math.round(0.22 * (FES_NS - 1))
  const barrierIdx = Math.round(0.46 * (FES_NS - 1))
  const fWell = bareF[wellIdx]
  const fBarrier = bareF[barrierIdx]
  const fUnbound = bareF[FES_NS - 1]

  const fesGeo = new THREE.PlaneGeometry(FES_WIDTH, FES_DEPTH, FES_NS - 1, FES_NZ - 1)
  fesGeo.rotateX(-Math.PI / 2)
  const fesVertCount = fesGeo.attributes.position.count
  const fesColors = new Float32Array(fesVertCount * 3)
  fesGeo.setAttribute('color', new THREE.BufferAttribute(fesColors, 3))
  fesGeo.attributes.position.setUsage(THREE.DynamicDrawUsage)
  fesGeo.attributes.color.setUsage(THREE.DynamicDrawUsage)

  const fesMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.35,
    metalness: 0.14,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const fesSurfaceMesh = new THREE.Mesh(fesGeo, fesMat)
  fesSurfaceMesh.userData.moduleId = 'metadynamics-fes'
  mod4.add(fesSurfaceMesh) // 1 DC

  const buildGaussianHillGeo = () => {
    const pts = 17
    const halfW = HILL_SIGMA * 2.6 * FES_WIDTH
    const halfD = FES_DEPTH * 0.44
    const shape = new THREE.Shape()
    shape.moveTo(-halfW, 0)
    for (let k = 0; k < pts; k++) {
      const u = (k / (pts - 1)) * 2 - 1
      const x = u * halfW
      const y = Math.exp(-0.5 * (u * 2.6) * (u * 2.6))
      shape.lineTo(x, y)
    }
    shape.lineTo(halfW, 0)
    shape.closePath()

    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: halfD * 2,
      bevelEnabled: false,
      steps: 1,
    })
    extrude.translate(0, 0, -halfD)
    return extrude
  }
  const hillGeo = buildGaussianHillGeo()
  const hillMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: palInit.blue,
    emissiveIntensity: palInit.isDark ? 0.34 : 0.14,
    roughness: 0.32,
    metalness: 0.16,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  })
  const hillsInstMesh = new THREE.InstancedMesh(hillGeo, hillMat, N_HILLS)
  hillsInstMesh.userData.moduleId = 'metadynamics-fes'
  hillsInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mod4.add(hillsInstMesh) // 1 DC

  const beadGeo = new THREE.SphereGeometry(0.056, 16, 12)
  const beadMat = new THREE.MeshStandardMaterial({
    color: palInit.blue,
    emissive: palInit.blue,
    emissiveIntensity: palInit.isDark ? 0.72 : 0.32,
    roughness: 0.22,
    metalness: 0.18,
    transparent: true,
    opacity: 1.0,
  })
  const beadMesh = new THREE.Mesh(beadGeo, beadMat)
  beadMesh.userData.moduleId = 'metadynamics-fes'
  mod4.add(beadMesh) // 1 DC

  const haloGeo = new THREE.TorusGeometry(0.105, 0.012, 8, 24)
  const haloMat = new THREE.MeshStandardMaterial({
    color: palInit.emerald,
    emissive: palInit.emerald,
    emissiveIntensity: palInit.isDark ? 0.85 : 0.4,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  })
  const haloMesh = new THREE.Mesh(haloGeo, haloMat)
  haloMesh.userData.moduleId = 'metadynamics-fes'
  mod4.add(haloMesh) // 1 DC
  root.add(mod4)

  // ---------------------------------------------------------------------------
  // MOD-05: Selección de Leads Verificados — 3-Step Winner's Podium (3 DC)
  // ---------------------------------------------------------------------------
  const mod5 = new THREE.Group()
  mod5.userData.moduleId = 'lead-selection-vault'
  mod5.userData.homePos = new THREE.Vector3(3.92, 0.02, 0)
  mod5.userData.explodeOffset = new THREE.Vector3(0.92, 0.14, 0)
  mod5.userData.accent = 'emerald'
  mod5.position.copy(mod5.userData.homePos)

  // Architectural 3-Step Winner's Podium: 2° (left), 1° (center tallest), 3° (right)
  const podiumShell = buildMergedShell(
    [
      // Stepped architectural base plinth
      makeBox(1.46, 0.09, 0.72, 0, -0.59, 0),
      makeBox(1.36, 0.05, 0.62, 0, -0.52, 0),
      // 1° Center Tallest Pedestal (top at y = +0.10)
      makeBox(0.42, 0.6, 0.46, 0.0, -0.2, 0.02),
      makeBox(0.46, 0.035, 0.5, 0.0, 0.085, 0.02),
      // 2° Left Medium Pedestal (top at y = -0.10)
      makeBox(0.38, 0.4, 0.44, -0.45, -0.3, 0.02),
      makeBox(0.42, 0.032, 0.48, -0.45, -0.115, 0.02),
      // 3° Right Lower Pedestal (top at y = -0.24)
      makeBox(0.38, 0.26, 0.44, 0.45, -0.37, 0.02),
      makeBox(0.42, 0.032, 0.48, 0.45, -0.255, 0.02),
      // Sleek rear architectural fin framing the 3 hovering lead molecules
      makeBox(1.34, 0.04, 0.07, 0, 0.66, -0.28),
      makeBox(0.05, 1.24, 0.08, -0.64, 0.04, -0.28),
      makeBox(0.05, 1.24, 0.08, 0.64, 0.04, -0.28),
    ],
    { variant: 'primary', moduleId: 'lead-selection-vault' },
  )
  mod5.add(podiumShell) // 2 DC

  // Crisp 1° · 2° · 3° Rank Plates (1 merged mesh with 3-panel CanvasTexture, 1 DC)
  const makeRankPlatePlane = (w, h, x, y, z, u0, u1) => {
    const g = new THREE.PlaneGeometry(w, h)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const origU = uv.getX(i)
      uv.setX(i, u0 + origU * (u1 - u0))
    }
    g.translate(x, y, z)
    return g
  }
  const podiumPlatesGeo = normalizeAndMerge([
    // 2° Left plate -> panel 0 (u: 0..1/3)
    makeRankPlatePlane(0.3, 0.22, -0.45, -0.29, 0.246, 0.0, 1 / 3),
    // 1° Center plate -> panel 1 (u: 1/3..2/3)
    makeRankPlatePlane(0.34, 0.26, 0.0, -0.16, 0.256, 1 / 3, 2 / 3),
    // 3° Right plate -> panel 2 (u: 2/3..1)
    makeRankPlatePlane(0.3, 0.19, 0.45, -0.365, 0.246, 2 / 3, 1.0),
  ])

  let podiumCanvas = null
  let podiumTex = null
  if (typeof document !== 'undefined') {
    podiumCanvas = document.createElement('canvas')
    podiumCanvas.width = 512
    podiumCanvas.height = 192
    paintPodiumPlatesCanvas(podiumCanvas, theme)
    podiumTex = new THREE.CanvasTexture(podiumCanvas)
    podiumTex.colorSpace = THREE.SRGBColorSpace
    podiumTex.needsUpdate = true
  } else {
    // Headless Node smoke-test fallback
    podiumTex = new THREE.DataTexture(new Uint8Array([16, 185, 129, 255]), 1, 1)
    podiumTex.needsUpdate = true
  }

  const podiumPlatesMat = new THREE.MeshStandardMaterial({
    map: podiumTex,
    roughness: 0.38,
    metalness: 0.1,
    transparent: true,
    opacity: 1.0,
  })
  const podiumPlatesMesh = new THREE.Mesh(podiumPlatesGeo, podiumPlatesMat)
  podiumPlatesMesh.userData.moduleId = 'lead-selection-vault'
  mod5.add(podiumPlatesMesh) // 1 DC
  root.add(mod5)

  const modules = [mod1, mod2, mod3, mod4, mod5]

  // ---------------------------------------------------------------------------
  // Root-Level Unified LineSegments & InstancedMeshes (5 DC total):
  // 1) fesCurvesLines: MOD-04 FES curves + MOD-02/03 luminous H-bond dashes + decoy snap + 4 conduits
  // 2) explodeGuides.lines
  // 3) compoundMesh (129: passing + rejected + reservoir + 48 H2O clusters + MetaD lead transfer)
  // 4) atomInstMesh (79: all realistic 3D drug atoms + protein amino-acid residue heads)
  // 5) bondInstMesh (83: all covalent bonds + amino-acid stems + 3 emerald podium discs)
  // ---------------------------------------------------------------------------
  const BARE_SEGS = 24
  const RECON_SEGS = FES_NS - 1 // 47
  const DG_SEGS = 6
  const BARRIER_SEGS = 6
  const M2_HBOND_DASHES = 4 * 5 // 4 H-bonds × 5 luminous dashes = 20
  const M3_HBOND_DASHES = 4 * 5 // 4 persistent MD H-bonds × 5 dashes = 20
  const DECOY_HBOND_SEGS = 2
  const CONDUIT_SUBSEGS = 6
  const CONDUIT_TOTAL_SEGS = (3 + 2 + 2 + 3) * CONDUIT_SUBSEGS // 60
  const TOTAL_CURVE_SEGS =
    BARE_SEGS +
    RECON_SEGS +
    DG_SEGS +
    BARRIER_SEGS +
    M2_HBOND_DASHES +
    M3_HBOND_DASHES +
    DECOY_HBOND_SEGS +
    CONDUIT_TOTAL_SEGS // 185

  const fesCurvePos = new Float32Array(TOTAL_CURVE_SEGS * 2 * 3)
  const fesCurveCol = new Float32Array(TOTAL_CURVE_SEGS * 2 * 3)
  const fesCurveGeo = new THREE.BufferGeometry()
  fesCurveGeo.setAttribute('position', new THREE.BufferAttribute(fesCurvePos, 3))
  fesCurveGeo.setAttribute('color', new THREE.BufferAttribute(fesCurveCol, 3))
  fesCurveGeo.attributes.position.setUsage(THREE.DynamicDrawUsage)
  fesCurveGeo.attributes.color.setUsage(THREE.DynamicDrawUsage)

  const fesCurveMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.94,
  })
  const fesCurvesLines = new THREE.LineSegments(fesCurveGeo, fesCurveMat)
  fesCurvesLines.frustumCulled = false
  root.add(fesCurvesLines) // 1 DC

  const explodeGuides = createRegistrationGuides(modules, theme)
  root.add(explodeGuides.lines) // 1 DC

  // Stylized triatomic micro-molecule cluster geometry (resembles H2O & small molecules)
  const cMain = new THREE.OctahedronGeometry(0.056, 1)
  const cSat1 = new THREE.OctahedronGeometry(0.03, 0)
  cSat1.translate(0.046, 0.036, 0.01)
  const cSat2 = new THREE.OctahedronGeometry(0.03, 0)
  cSat2.translate(-0.046, 0.036, -0.01)
  const compoundGeo = normalizeAndMerge([cMain, cSat1, cSat2])
  const compoundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.24 : 0.42,
    metalness: palInit.isDark ? 0.22 : 0.08,
  })
  const compoundMesh = new THREE.InstancedMesh(compoundGeo, compoundMat, TOTAL_COMPOUNDS)
  compoundMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  root.add(compoundMesh) // 1 DC

  // Realistic 3D Molecule Atoms & Amino-Acid Residue Heads (1 DC)
  const atomGeo = new THREE.SphereGeometry(1, 14, 10)
  const atomMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.24 : 0.36,
    metalness: palInit.isDark ? 0.22 : 0.1,
  })
  const atomInstMesh = new THREE.InstancedMesh(atomGeo, atomMat, TOTAL_ATOMS)
  atomInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  root.add(atomInstMesh) // 1 DC

  // Realistic 3D Covalent Bonds, Amino-Acid Stems & Podium Emerald Discs (1 DC)
  const bondGeo = new THREE.CylinderGeometry(1, 1, 1, 8)
  const bondMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: palInit.isDark ? 0.28 : 0.4,
    metalness: palInit.isDark ? 0.35 : 0.15,
  })
  const bondInstMesh = new THREE.InstancedMesh(bondGeo, bondMat, TOTAL_BONDS)
  bondInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  root.add(bondInstMesh) // 1 DC

  // 3 CatmullRomCurve3 lanes for passing compounds
  const laneControlPts = LANES.map(() => [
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

  // ---------------------------------------------------------------------------
  // Precomputed deterministic descriptors (ZERO per-frame allocations)
  // ---------------------------------------------------------------------------
  const passingMeta = []
  for (let l = 0; l < LANES.length; l++) {
    for (let k = 0; k < PASSING_PER_LANE; k++) {
      const idx = l * PASSING_PER_LANE + k
      const s1 = seededUnit(idx * 3.17 + 1.3)
      const s2 = seededUnit(idx * 5.71 + 2.9)
      const s3 = seededUnit(idx * 7.43 + 4.7)
      passingMeta.push({
        laneIndex: l,
        phase: (k / PASSING_PER_LANE + l * 0.083 + s1 * 0.03) % 1,
        speedMul: 0.94 + s2 * 0.12,
        chaosY: (s1 - 0.5) * 0.28,
        chaosZ: (s2 - 0.5) * 0.34,
        chaosFreq: 2.6 + s3 * 2.8,
        chaosPhase: s1 * Math.PI * 2,
        sxRaw: 0.78 + s1 * 0.42,
        syRaw: 0.78 + s2 * 0.42,
        szRaw: 0.78 + s3 * 0.42,
        spinX: 2.0 + s1 * 3.0,
        spinY: 1.8 + s2 * 3.2,
        spinZ: 2.2 + s3 * 2.6,
      })
    }
  }

  const rejectedMeta = []
  for (let r = 0; r < REJECTED_COUNT; r++) {
    const s1 = seededUnit(r * 9.13 + 11.7)
    const s2 = seededUnit(r * 4.67 + 19.3)
    const s3 = seededUnit(r * 6.31 + 27.1)
    const s4 = seededUnit(r * 8.29 + 33.9)
    const targetPlate = r < 22 ? 0 : r < 36 ? 1 : 2
    rejectedMeta.push({
      targetPlate,
      phase: (r / REJECTED_COUNT + s1 * 0.025) % 1,
      speed: 0.22 + s2 * 0.09,
      entryY: (s1 - 0.5) * 1.0,
      entryZ: (s2 - 0.5) * 1.0,
      jitterFreq: 3.2 + s3 * 3.0,
      jitterPhase: s4 * Math.PI * 2,
      bounceX: -(0.16 + s1 * 0.28),
      bounceY: 0.1 + s2 * 0.18,
      bounceZ: 0.24 + s3 * 0.46,
      gravity: 2.5,
      spinX: (s1 - 0.5) * 9.0,
      spinY: (s2 - 0.5) * 9.0,
      spinZ: (s3 - 0.5) * 9.0,
      sx: 0.72 + s1 * 0.36,
      sy: 0.72 + s2 * 0.36,
      sz: 0.72 + s4 * 0.36,
    })
  }

  const reservoirMeta = []
  for (let i = 0; i < RESERVOIR_COUNT; i++) {
    const s1 = seededUnit(i * 5.23 + 41.1)
    const s2 = seededUnit(i * 7.61 + 53.7)
    const s3 = seededUnit(i * 3.89 + 67.3)
    const s4 = seededUnit(i * 9.47 + 79.9)
    reservoirMeta.push({
      baseX: -0.78 + s1 * 0.62,
      baseY: (s2 - 0.5) * 0.98,
      baseZ: -0.46 + s3 * 0.94,
      ampX: 0.035 + s4 * 0.05,
      ampY: 0.045 + s1 * 0.07,
      ampZ: 0.045 + s2 * 0.07,
      freq: 0.9 + s3 * 1.4,
      phase: s4 * Math.PI * 2,
      sx: 0.68 + s1 * 0.4,
      sy: 0.68 + s2 * 0.4,
      sz: 0.68 + s3 * 0.4,
      spinX: (s1 - 0.5) * 2.4,
      spinY: (s2 - 0.5) * 2.4,
      spinZ: (s3 - 0.5) * 2.4,
    })
  }

  const waterMeta = []
  for (let w = 0; w < WATER_COUNT; w++) {
    const s1 = seededUnit(w * 3.73 + 101.1)
    const s2 = seededUnit(w * 6.19 + 113.7)
    const s3 = seededUnit(w * 8.41 + 127.3)
    const s4 = seededUnit(w * 4.97 + 139.9)
    let wx = (s1 - 0.5) * 0.96
    let wy = (s2 - 0.5) * 0.94
    let wz = (s3 - 0.5) * 0.88
    if (Math.abs(wx) < 0.24 && Math.abs(wy) < 0.22 && wz < 0.14 && wz > -0.28) {
      wz = wz >= -0.07 ? 0.26 + s4 * 0.2 : -0.34 - s4 * 0.12
    }
    waterMeta.push({
      baseX: wx,
      baseY: wy,
      baseZ: wz,
      amp: 0.042 + s4 * 0.03,
      f1: 2.4 + s1 * 3.2,
      f2: 4.1 + s2 * 3.8,
      p1: s3 * Math.PI * 2,
      p2: s4 * Math.PI * 2,
      scale: 0.42 + s1 * 0.1,
    })
  }

  const currV = new Float32Array(FES_NS)

  // Pre-allocated world positions for ligand atoms (max 13) & residue tips (5) to avoid per-frame allocs
  const m2AtomWorld = Array.from({ length: HERO_DRUG.atoms.length }, () => new THREE.Vector3())
  const m3AtomWorld = Array.from({ length: HERO_DRUG.atoms.length }, () => new THREE.Vector3())
  const m2ResTipWorld = Array.from({ length: M2_RESIDUES.length }, () => new THREE.Vector3())
  const m3ResTipWorld = Array.from({ length: M3_RESIDUES.length }, () => new THREE.Vector3())
  const tmpAtomWorld = Array.from({ length: HERO_DRUG.atoms.length }, () => new THREE.Vector3())

  // ---------------------------------------------------------------------------
  // Pre-allocated scratch objects & vivid theme-cached colors (ZERO alloc/frame)
  // ---------------------------------------------------------------------------
  const _dummy = new THREE.Object3D()
  const _tmpPos = new THREE.Vector3()
  const _tmpNext = new THREE.Vector3()
  const _tmpTan = new THREE.Vector3()
  const _tmpQuat = new THREE.Quaternion()
  const _tmpQuat2 = new THREE.Quaternion()
  const _tmpEuler = new THREE.Euler()
  const _tmpVec = new THREE.Vector3()
  const _tmpVec2 = new THREE.Vector3()
  const _xAxis = new THREE.Vector3(1, 0, 0)
  const _yAxis = new THREE.Vector3(0, 1, 0)
  const _tmpColor = new THREE.Color()
  const _tmpColor2 = new THREE.Color()

  const colAmber = new THREE.Color()
  const colCyan = new THREE.Color()
  const colReject = new THREE.Color()
  const colBlue = new THREE.Color()
  const colEmerald = new THREE.Color()
  const colWater = new THREE.Color()
  const colGhost = new THREE.Color()
  const colGhostDim = new THREE.Color()
  const colBodyPrimary = new THREE.Color()
  const colConduitBase = new THREE.Color()
  const colHillFresh = new THREE.Color()
  const colDim = new THREE.Color()

  // CPK-inspired molecule & amino-acid colors
  const colCarbon = new THREE.Color()
  const colNitrogen = new THREE.Color()
  const colOxygen = new THREE.Color()
  const colFluorine = new THREE.Color()
  const colBond = new THREE.Color()
  const colResAsp = new THREE.Color()
  const colResHis = new THREE.Color()
  const colResLys = new THREE.Color()
  const colResTyr = new THREE.Color()
  const colResSer = new THREE.Color()

  const _pulseMap = {
    'chemical-library-filters': 0,
    'molecular-docking-chamber': 0,
    'md-water-box': 0,
    'metadynamics-fes': 0,
    'lead-selection-vault': 0,
  }

  const syncPaletteColors = (t) => {
    const pal = getPalette(t)
    const isDark = pal.isDark

    // Vivid flow palette
    colAmber.setHex(isDark ? 0xf59e0b : 0xd97706)
    colCyan.setHex(isDark ? 0x38bdf8 : 0x0284c7)
    colReject.setHex(isDark ? 0x52525b : 0x94a3b8)
    colBlue.setHex(pal.blue)
    colEmerald.setHex(isDark ? 0x10b981 : 0x059669)
    colBodyPrimary.setHex(pal.bodyPrimary)
    colWater.setHex(isDark ? 0x67e8f9 : 0x0ea5e9)
    colGhost.setHex(isDark ? 0xd4d4d8 : 0x3f3f46)
    colGhostDim.setHex(isDark ? 0x1f2228 : 0xd6d8dc)
    colConduitBase.setHex(pal.conduit)
    colHillFresh.copy(colBlue).lerp(colGhost, isDark ? 0.42 : 0.16)
    colDim.setHex(isDark ? 0x27272a : 0xd4d4d8)

    // CPK & amino-acid residue colors
    colCarbon.setHex(isDark ? 0xd4d4d8 : 0x334155)
    colNitrogen.setHex(isDark ? 0x38bdf8 : 0x1d4ed8)
    colOxygen.setHex(isDark ? 0xf87171 : 0xdc2626)
    colFluorine.setHex(isDark ? 0x34d399 : 0x059669)
    colBond.setHex(isDark ? 0x94a3b8 : 0x64748b)

    colResAsp.setHex(isDark ? 0xfb7185 : 0xe11d48)
    colResHis.setHex(isDark ? 0x818cf8 : 0x4f46e5)
    colResLys.setHex(isDark ? 0x22d3ee : 0x0284c7)
    colResTyr.setHex(isDark ? 0xfbbf24 : 0xd97706)
    colResSer.setHex(isDark ? 0x34d399 : 0x059669)

    compoundMat.roughness = isDark ? 0.24 : 0.42
    compoundMat.metalness = isDark ? 0.22 : 0.08
    atomMat.roughness = isDark ? 0.24 : 0.36
    atomMat.metalness = isDark ? 0.22 : 0.1
    bondMat.roughness = isDark ? 0.28 : 0.4
    bondMat.metalness = isDark ? 0.35 : 0.15
    mdBarMat.roughness = isDark ? 0.28 : 0.46
    mdBarMat.metalness = isDark ? 0.26 : 0.08

    plateInstMat.roughness = pal.metalRoughness
    plateInstMat.metalness = pal.metalness
    for (let s = 0; s < 3; s++) {
      _tmpColor.copy(colBodyPrimary).lerp(colBlue, s * (isDark ? 0.14 : 0.09))
      plateInstMesh.setColorAt(s, _tmpColor)
    }
    if (plateInstMesh.instanceColor) plateInstMesh.instanceColor.needsUpdate = true

    plateEdgeMat.color.setHex(pal.edge)
    plateEdgeMat.opacity = pal.edgeOpacity

    hillMat.emissive.setHex(pal.blue)
    hillMat.emissiveIntensity = isDark ? 0.36 : 0.16

    beadMat.color.setHex(pal.blue)
    beadMat.emissive.setHex(pal.blue)
    beadMat.emissiveIntensity = isDark ? 0.78 : 0.34

    haloMat.color.setHex(pal.emerald)
    haloMat.emissive.setHex(pal.emerald)
    haloMat.emissiveIntensity = isDark ? 0.88 : 0.42

    if (podiumCanvas && podiumTex) {
      paintPodiumPlatesCanvas(podiumCanvas, t)
      podiumTex.needsUpdate = true
    }
  }
  syncPaletteColors(theme)

  const getAtomColor = (el, out) => {
    if (el === 'N') out.copy(colNitrogen)
    else if (el === 'O') out.copy(colOxygen)
    else if (el === 'F') out.copy(colFluorine)
    else out.copy(colCarbon)
  }

  const getResColor = (type, out) => {
    if (type === 'Asp') out.copy(colResAsp)
    else if (type === 'His') out.copy(colResHis)
    else if (type === 'Lys') out.copy(colResLys)
    else if (type === 'Tyr') out.copy(colResTyr)
    else out.copy(colResSer)
  }

  // Writes a full 3D ball-and-stick molecule into atomInstMesh + bondInstMesh (zero alloc)
  const writeMolecule = (
    template,
    atomStart,
    bondStart,
    cx,
    cy,
    cz,
    quat,
    scale,
    emeraldTint,
    dimFactor,
    outWorldAtoms,
  ) => {
    const atoms = template.atoms
    const bonds = template.bonds
    const effScale = scale * (1 - dimFactor * 0.2)

    for (let i = 0; i < atoms.length; i++) {
      const a = atoms[i]
      _tmpVec.set(a.p[0] * effScale, a.p[1] * effScale, a.p[2] * effScale).applyQuaternion(quat)
      _tmpVec.x += cx
      _tmpVec.y += cy
      _tmpVec.z += cz
      if (outWorldAtoms) outWorldAtoms[i].copy(_tmpVec)
      tmpAtomWorld[i].copy(_tmpVec)

      _dummy.position.copy(_tmpVec)
      _dummy.quaternion.identity()
      _dummy.scale.setScalar(a.r * effScale)
      _dummy.updateMatrix()
      atomInstMesh.setMatrixAt(atomStart + i, _dummy.matrix)

      getAtomColor(a.el, _tmpColor)
      if (emeraldTint > 0.001) _tmpColor.lerp(colEmerald, emeraldTint * (a.el === 'C' ? 0.35 : 0.55))
      if (dimFactor > 0.001) _tmpColor.lerp(colGhostDim, dimFactor * 0.78)
      atomInstMesh.setColorAt(atomStart + i, _tmpColor)
    }

    const bondRad = 0.0135 * effScale
    for (let b = 0; b < bonds.length; b++) {
      const i0 = bonds[b][0]
      const i1 = bonds[b][1]
      const p0 = tmpAtomWorld[i0]
      const p1 = tmpAtomWorld[i1]
      _tmpPos.addVectors(p0, p1).multiplyScalar(0.5)
      _tmpTan.subVectors(p1, p0)
      const len = _tmpTan.length()
      if (len > 1e-5) {
        _tmpTan.divideScalar(len)
        _tmpQuat2.setFromUnitVectors(_yAxis, _tmpTan)
      } else {
        _tmpQuat2.identity()
      }
      _dummy.position.copy(_tmpPos)
      _dummy.quaternion.copy(_tmpQuat2)
      _dummy.scale.set(bondRad, len, bondRad)
      _dummy.updateMatrix()
      bondInstMesh.setMatrixAt(bondStart + b, _dummy.matrix)

      _tmpColor.copy(colBond)
      if (emeraldTint > 0.001) _tmpColor.lerp(colEmerald, emeraldTint * 0.45)
      if (dimFactor > 0.001) _tmpColor.lerp(colGhostDim, dimFactor * 0.8)
      bondInstMesh.setColorAt(bondStart + b, _tmpColor)
    }
  }

  const updateLaneCurves = () => {
    for (let l = 0; l < LANES.length; l++) {
      const lane = LANES[l]
      const pts = laneControlPts[l]
      const slot = PODIUM_SLOTS[lane.podiumIdx]
      pts[0].set(mod1.position.x - 0.82, mod1.position.y + lane.inY, mod1.position.z + lane.inZ)
      pts[1].set(mod1.position.x + 0.52, mod1.position.y + lane.midY, mod1.position.z + lane.midZ)
      pts[2].set(mod2.position.x + 0.02, mod2.position.y, mod2.position.z - 0.06)
      pts[3].set(mod3.position.x, mod3.position.y + lane.mdY, mod3.position.z + lane.mdZ)
      pts[4].set(mod4.position.x, mod4.position.y + 0.08, mod4.position.z)
      pts[5].set(mod5.position.x + slot.x, mod5.position.y + slot.hoverY, mod5.position.z + slot.z)
    }
  }

  let lastPlateExplode = -1
  const updateFilterPlates = (explode) => {
    if (Math.abs(explode - lastPlateExplode) < 1e-5) return
    lastPlateExplode = explode

    const edgeAttr = plateEdgeGeo.attributes.position
    const baseX = 0.2
    const stride = 0.3 + 0.12 * explode
    let dst = 0

    for (let s = 0; s < 3; s++) {
      const px = baseX + s * stride
      const tap = PLATE_TAPER[s]
      _dummy.position.set(px, 0, 0)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(1, tap, tap)
      _dummy.updateMatrix()
      plateInstMesh.setMatrixAt(s, _dummy.matrix)

      for (let v = 0; v < baseEdgeVertCount; v++) {
        const bi = v * 3
        plateEdgePositions[dst++] = baseEdgeArray[bi] + px
        plateEdgePositions[dst++] = baseEdgeArray[bi + 1] * tap
        plateEdgePositions[dst++] = baseEdgeArray[bi + 2] * tap
      }
    }
    plateInstMesh.instanceMatrix.needsUpdate = true
    edgeAttr.needsUpdate = true
  }

  const writeSeg = (posArr, colArr, segIdx, x0, y0, z0, x1, y1, z1, col) => {
    const p = segIdx * 6
    posArr[p] = x0
    posArr[p + 1] = y0
    posArr[p + 2] = z0
    posArr[p + 3] = x1
    posArr[p + 4] = y1
    posArr[p + 5] = z1
    colArr[p] = col.r
    colArr[p + 1] = col.g
    colArr[p + 2] = col.b
    colArr[p + 3] = col.r
    colArr[p + 4] = col.g
    colArr[p + 5] = col.b
  }

  const writeDashedHBond = (posArr, colArr, startSeg, p0, p1, dashes, strength, col) => {
    let seg = startSeg
    if (strength <= 0.02) {
      for (let d = 0; d < dashes; d++) {
        writeSeg(posArr, colArr, seg++, 0, 0, 0, 0, 0, 0, col)
      }
      return seg
    }
    for (let d = 0; d < dashes; d++) {
      const u0 = (d + 0.14) / dashes
      const u1 = (d + 0.72) / dashes
      const ax = p0.x + (p1.x - p0.x) * u0
      const ay = p0.y + (p1.y - p0.y) * u0
      const az = p0.z + (p1.z - p0.z) * u0
      const bx = p0.x + (p1.x - p0.x) * u1
      const by = p0.y + (p1.y - p0.y) * u1
      const bz = p0.z + (p1.z - p0.z) * u1
      writeSeg(posArr, colArr, seg++, ax, ay, az, bx, by, bz, col)
    }
    return seg
  }

  const writeConduitRail = (
    posArr,
    colArr,
    startSeg,
    x0,
    y0,
    z0,
    x1,
    y1,
    z1,
    pulseU,
    baseCol,
    pulseCol,
    emphasis,
  ) => {
    let seg = startSeg
    const invN = 1 / CONDUIT_SUBSEGS
    for (let k = 0; k < CONDUIT_SUBSEGS; k++) {
      const u0 = k * invN
      const u1 = (k + 1) * invN
      const s0 = u0 * u0 * (3 - 2 * u0)
      const s1 = u1 * u1 * (3 - 2 * u1)
      const ax = x0 + (x1 - x0) * u0
      const ay = y0 + (y1 - y0) * s0
      const az = z0 + (z1 - z0) * s0
      const bx = x0 + (x1 - x0) * u1
      const by = y0 + (y1 - y0) * s1
      const bz = z0 + (z1 - z0) * s1

      const uMid = (u0 + u1) * 0.5
      let d = Math.abs(uMid - pulseU)
      if (d > 0.5) d = 1 - d
      const wave = Math.max(0, 1 - d * 3.8)
      const mix = clamp01(emphasis * 0.42 + wave * (0.4 + 0.6 * emphasis))
      _tmpColor.copy(colDim).lerp(baseCol, clamp01(0.25 + emphasis * 0.75))
      _tmpColor.lerp(pulseCol, mix)
      writeSeg(posArr, colArr, seg++, ax, ay, az, bx, by, bz, _tmpColor)
    }
    return seg
  }

  const applyModuleGhosting = (activeModuleId) => {
    for (let i = 0; i < modules.length; i++) {
      const mod = modules[i]
      const isDimmed = Boolean(activeModuleId && mod.userData.moduleId !== activeModuleId)
      mod.traverse((child) => {
        const m = child.material
        if (!m || !m.userData?.shellVariant || m.userData.isCadEdge) return
        const baseOp = m.userData.baseOpacity ?? 1
        if (isDimmed) {
          m.transparent = true
          m.opacity = Math.min(baseOp, 0.16)
          m.depthWrite = false
        } else {
          m.transparent = baseOp < 1
          m.opacity = baseOp
          m.depthWrite = baseOp >= 1
        }
      })
    }
  }

  const setTheme = (nextTheme) => {
    currentTheme = nextTheme
    applyThemeToHierarchy(root, nextTheme)
    datum.setTheme(nextTheme)
    explodeGuides.setTheme(nextTheme)
    syncPaletteColors(nextTheme)
  }

  const update = ({ elapsed, explode, activeModuleId, theme: frameTheme }) => {
    if (frameTheme && frameTheme !== currentTheme) {
      setTheme(frameTheme)
    }
    const safeExplode = Number.isFinite(explode) ? Math.max(0, Math.min(1, explode)) : 0
    const safeElapsed = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0
    const isDark = currentTheme === 'dark'

    const f1 = activeModuleId === 'chemical-library-filters'
    const f2 = activeModuleId === 'molecular-docking-chamber'
    const f3 = activeModuleId === 'md-water-box'
    const f4 = activeModuleId === 'metadynamics-fes'
    const f5 = activeModuleId === 'lead-selection-vault'
    const isOverview = !activeModuleId

    const dim1 = activeModuleId && !f1 ? 1 : 0
    const dim2 = activeModuleId && !f2 ? 1 : 0
    const dim3 = activeModuleId && !f3 ? 1 : 0
    const dim4 = activeModuleId && !f4 ? 1 : 0
    const dim5 = activeModuleId && !f5 ? 1 : 0

    // Timers for synchronized hero cycles
    const dockU = wrap01(safeElapsed * 0.21)
    const lockFactor = smoothstep(0.54, 0.62, dockU) * (1 - smoothstep(0.8, 0.87, dockU))
    const dockTransferT = smoothstep(0.8, 0.97, dockU)
    const mdArrivePulse = clamp01(
      smoothstep(0.89, 0.97, dockU) + (1 - smoothstep(0.0, 0.14, dockU)),
    )

    const tCycle = safeElapsed % METAD_CYCLE
    const cyclePodium = Math.floor(safeElapsed / METAD_CYCLE) % PODIUM_SLOTS.length
    const depositPhase = Math.min(N_HILLS, tCycle / HILL_DT)
    const hillN = Math.min(N_HILLS - 1, Math.floor(depositPhase))
    const hillFrac = depositPhase < N_HILLS ? depositPhase - hillN : 1.0
    const hillDepositPulse =
      depositPhase < N_HILLS
        ? smoothstep(0.0, 0.25, hillFrac) * (1 - smoothstep(0.25, 0.9, hillFrac))
        : 0
    const fadeOut = smoothstep(12.8, 13.92, tCycle)
    const biasVis = 1 - fadeOut
    const reconAlpha =
      smoothstep(7.8, 9.0, tCycle) * (1 - smoothstep(12.7, 13.6, tCycle))
    const reconSweep = smoothstep(7.8, 10.0, tCycle)
    const barrierMarkerAlpha = Math.max(smoothstep(5.6, 6.4, tCycle) * biasVis, reconAlpha)
    const metaTransferActive = tCycle >= 9.1 && tCycle <= 11.45
    const metaTransferU = smoothstep(9.1, 11.2, tCycle)
    const leadDeliveryPulse =
      smoothstep(10.8, 11.55, tCycle) * (1 - smoothstep(12.4, 13.45, tCycle))

    _pulseMap['chemical-library-filters'] =
      (f1 ? 0.18 : 0.08) * (0.5 + 0.5 * Math.sin(safeElapsed * 2.6))
    _pulseMap['molecular-docking-chamber'] = 0.08 + 0.26 * lockFactor
    _pulseMap['md-water-box'] = 0.08 + 0.24 * mdArrivePulse
    _pulseMap['metadynamics-fes'] = 0.08 + 0.18 * hillDepositPulse + 0.22 * reconAlpha
    _pulseMap['lead-selection-vault'] = 0.1 + 0.34 * leadDeliveryPulse

    // 1. Update module transforms, CAD edges & architectural ghosting
    updateModulesHighlight(modules, {
      explode: safeExplode,
      activeModuleId,
      theme: currentTheme,
      pulseMap: _pulseMap,
    })
    applyModuleGhosting(activeModuleId)

    // Custom module material ghosting (~0.16 opacity when another module is focused)
    plateInstMat.opacity = dim1 ? 0.16 : 1.0
    plateInstMat.depthWrite = !dim1
    mdBarMat.opacity = dim3 ? 0.16 : 1.0
    mdBarMat.depthWrite = !dim3
    podiumPlatesMat.opacity = dim5 ? 0.16 : 1.0
    podiumPlatesMat.depthWrite = !dim5

    // 2. Update MOD-01 3 progressive Ro5/PAINS/ADMET plates + explode guides + flow curves
    updateFilterPlates(safeExplode)
    for (let s = 0; s < 3; s++) {
      const wave = 0.5 + 0.5 * Math.sin(safeElapsed * 3.0 - s * 1.1)
      const tint = s * (isDark ? 0.14 : 0.09) + (f1 ? 0.16 : 0.06) * wave
      _tmpColor.copy(colBodyPrimary).lerp(colCyan, tint)
      plateInstMesh.setColorAt(s, _tmpColor)
    }
    if (plateInstMesh.instanceColor) plateInstMesh.instanceColor.needsUpdate = true

    explodeGuides.update(safeExplode)
    updateLaneCurves()

    // 3. Realistic 3D Drug Molecules + Protein Amino-Acid Residues (atomInstMesh & bondInstMesh)
    let atomCursor = 0
    let bondCursor = 0

    // 3a. MOD-02 Hero Docking Ligand -> MOD-03 physical handoff
    let ligWorldX = mod2.position.x + 0.02
    let ligWorldY = mod2.position.y
    let ligWorldZ = mod2.position.z - 0.04
    let ligRx = 0.18
    let ligRy = 0.22
    let ligRz = 0.0
    let ligScale = 1.0

    if (dockU < 0.22) {
      const a = smoothstep(0.0, 0.22, dockU)
      ligWorldX = mod2.position.x - 0.64 + 0.62 * a
      ligWorldY = mod2.position.y + Math.sin(a * Math.PI) * 0.06
      ligWorldZ = mod2.position.z + 0.04 - 0.08 * a
      ligRx = 0.52 * (1 - a) + 0.18 * a
      ligRy = -0.72 * (1 - a) + 0.22 * a
      ligRz = 0.34 * (1 - a)
      ligScale = smoothstep(0.0, 0.07, dockU)
    } else if (dockU < 0.58) {
      const s = (dockU - 0.22) / 0.36
      const damp = 1 - smoothstep(0.55, 1.0, s)
      const poseWave = Math.sin(s * Math.PI * 3.0)
      const poseWave2 = Math.cos(s * Math.PI * 4.5)
      ligWorldX = mod2.position.x - 0.02 + 0.04 * s + poseWave2 * 0.055 * damp
      ligWorldY = mod2.position.y + poseWave * 0.06 * damp
      ligWorldZ = mod2.position.z - 0.04 + Math.sin(s * Math.PI * 2.0) * 0.045 * damp
      ligRx = 0.18 + poseWave * 0.44 * damp
      ligRy = 0.22 + poseWave2 * 0.76 * damp
      ligRz = Math.sin(s * Math.PI * 6.0) * 0.38 * damp
    } else if (dockU < 0.8) {
      ligWorldX = mod2.position.x + 0.02
      ligWorldY = mod2.position.y + Math.sin(safeElapsed * 5.0) * 0.005
      ligWorldZ = mod2.position.z - 0.04
      ligScale = f2 ? 1.08 : 1.02
    } else {
      const easeR = dockTransferT
      const startX = mod2.position.x + 0.02
      const startY = mod2.position.y
      const startZ = mod2.position.z - 0.04
      const endX = mod3.position.x - 0.01
      const endY = mod3.position.y + 0.02
      const endZ = mod3.position.z - 0.04
      ligWorldX = startX + (endX - startX) * easeR
      ligWorldY = startY + (endY - startY) * easeR + Math.sin(easeR * Math.PI) * 0.05
      ligWorldZ = startZ + (endZ - startZ) * easeR
      ligRx = 0.18 * (1 - easeR) + 0.16 * easeR
      ligRy = 0.22 + 0.28 * Math.sin(easeR * Math.PI)
      ligRz = 0.0
      ligScale = 1.0 - smoothstep(0.76, 1.0, easeR)
    }

    _tmpEuler.set(ligRx, ligRy, ligRz)
    _tmpQuat.setFromEuler(_tmpEuler)
    writeMolecule(
      HERO_DRUG,
      atomCursor,
      bondCursor,
      ligWorldX,
      ligWorldY,
      ligWorldZ,
      _tmpQuat,
      ligScale,
      Math.max(lockFactor * 0.48, dockTransferT * 0.65),
      dim2 && !f3 ? 1 : 0,
      m2AtomWorld,
    )
    atomCursor += HERO_DRUG.atoms.length
    bondCursor += HERO_DRUG.bonds.length

    // 3b. MOD-03 Stable MD Ligand (thermal 310 K jitter inside amino-acid pocket)
    const stabJitX = Math.sin(safeElapsed * 7.3) * 0.011 + Math.cos(safeElapsed * 11.7) * 0.004
    const stabJitY = Math.cos(safeElapsed * 8.1) * 0.012 + Math.sin(safeElapsed * 13.1) * 0.004
    const stabJitZ = Math.sin(safeElapsed * 6.7 + 1.2) * 0.01
    _tmpEuler.set(
      0.16 + Math.sin(safeElapsed * 6.2) * 0.05,
      0.22 + Math.cos(safeElapsed * 5.4) * 0.06,
      Math.sin(safeElapsed * 7.8) * 0.04,
    )
    _tmpQuat.setFromEuler(_tmpEuler)
    writeMolecule(
      HERO_DRUG,
      atomCursor,
      bondCursor,
      mod3.position.x - 0.01 + stabJitX,
      mod3.position.y + 0.02 + stabJitY,
      mod3.position.z - 0.04 + stabJitZ,
      _tmpQuat,
      (f3 ? 0.88 : 0.82) + mdArrivePulse * 0.06,
      0.28 + mdArrivePulse * 0.35,
      dim3,
      m3AtomWorld,
    )
    atomCursor += HERO_DRUG.atoms.length
    bondCursor += HERO_DRUG.bonds.length

    // 3c. MOD-03 Decoy / False-Positive Fragment (unbinding & tumbling out)
    const decoyU = wrap01(safeElapsed / 7.2)
    const driftT = smoothstep(0.18, 0.88, decoyU)
    const decoyAppear = smoothstep(0.0, 0.07, decoyU)
    const decoyFade = 1 - smoothstep(0.76, 0.95, decoyU)
    const decoyScale = (f3 ? 0.72 : 0.66) * decoyAppear * decoyFade
    const decoyX =
      mod3.position.x + 0.04 + driftT * 0.4 + Math.sin(safeElapsed * 6.8) * (0.014 + 0.016 * driftT)
    const decoyY =
      mod3.position.y -
      0.04 +
      driftT * 0.26 -
      driftT * driftT * 0.14 +
      Math.cos(safeElapsed * 7.4) * 0.018
    const decoyZ = mod3.position.z + 0.02 + driftT * 0.44
    _tmpEuler.set(
      0.28 + driftT * 2.8 + Math.sin(safeElapsed * 5.2) * 0.16,
      -0.35 + driftT * 3.4,
      driftT * 2.2,
    )
    _tmpQuat.setFromEuler(_tmpEuler)
    writeMolecule(
      DECOY_DRUG,
      atomCursor,
      bondCursor,
      decoyX,
      decoyY,
      decoyZ,
      _tmpQuat,
      decoyScale,
      0.0,
      Math.max(dim3, smoothstep(0.2, 0.55, decoyU) * 0.55),
      null,
    )
    atomCursor += DECOY_DRUG.atoms.length
    bondCursor += DECOY_DRUG.bonds.length

    // 3d. MOD-05 Winner's Podium: 3 Distinct Realistic 3D Lead Molecules hovering above pedestals
    for (let s = 0; s < PODIUM_SLOTS.length; s++) {
      const slot = PODIUM_SLOTS[s]
      const hover = Math.sin(safeElapsed * 2.0 + s * 2.1) * 0.026
      const slotPulse = s === cyclePodium ? leadDeliveryPulse : leadDeliveryPulse * 0.3
      const sc = slot.scale * (f5 ? 1.12 : 1.0) * (1 + slotPulse * 0.12)
      _tmpEuler.set(0.24 + Math.sin(safeElapsed * 1.1 + s) * 0.1, safeElapsed * 0.85 + s * 1.4, 0.08)
      _tmpQuat.setFromEuler(_tmpEuler)
      writeMolecule(
        slot.drug,
        atomCursor,
        bondCursor,
        mod5.position.x + slot.x,
        mod5.position.y + slot.hoverY + hover,
        mod5.position.z + slot.z,
        _tmpQuat,
        sc,
        0.42 + slotPulse * 0.4,
        dim5,
        null,
      )
      atomCursor += slot.drug.atoms.length
      bondCursor += slot.drug.bonds.length
    }

    // 3e. MOD-02 Protein Active-Site Amino-Acid Side-Chain Residues (5 residues)
    for (let r = 0; r < M2_RESIDUES.length; r++) {
      const res = M2_RESIDUES[r]
      const breathe = Math.sin(safeElapsed * 2.4 + r * 1.3) * 0.006 * (1 - lockFactor * 0.6)
      _tmpVec.set(mod2.position.x + res.root[0], mod2.position.y + res.root[1], mod2.position.z + res.root[2])
      _tmpVec2.set(
        mod2.position.x + res.tip[0] + breathe,
        mod2.position.y + res.tip[1] + breathe,
        mod2.position.z + res.tip[2],
      )
      m2ResTipWorld[r].copy(_tmpVec2)

      // Functional side-chain head sphere
      _dummy.position.copy(_tmpVec2)
      _dummy.quaternion.identity()
      _dummy.scale.setScalar(res.r * (1 + lockFactor * 0.12) * (1 - dim2 * 0.25))
      _dummy.updateMatrix()
      atomInstMesh.setMatrixAt(atomCursor, _dummy.matrix)
      getResColor(res.type, _tmpColor)
      if (dim2) _tmpColor.lerp(colGhostDim, 0.78)
      atomInstMesh.setColorAt(atomCursor, _tmpColor)
      atomCursor++

      // Side-chain stem cylinder from alpha-helix backbone to functional head
      _tmpPos.addVectors(_tmpVec, _tmpVec2).multiplyScalar(0.5)
      _tmpTan.subVectors(_tmpVec2, _tmpVec)
      const len = _tmpTan.length()
      if (len > 1e-5) {
        _tmpTan.divideScalar(len)
        _tmpQuat2.setFromUnitVectors(_yAxis, _tmpTan)
      } else {
        _tmpQuat2.identity()
      }
      _dummy.position.copy(_tmpPos)
      _dummy.quaternion.copy(_tmpQuat2)
      _dummy.scale.set(0.017 * (1 - dim2 * 0.25), len, 0.017 * (1 - dim2 * 0.25))
      _dummy.updateMatrix()
      bondInstMesh.setMatrixAt(bondCursor, _dummy.matrix)
      _tmpColor.copy(colBond).lerp(colBodyPrimary, 0.25)
      if (dim2) _tmpColor.lerp(colGhostDim, 0.8)
      bondInstMesh.setColorAt(bondCursor, _tmpColor)
      bondCursor++
    }

    // 3f. MOD-03 Thermally Oscillating Protein Amino-Acid Residues (5 residues at 310 K)
    for (let r = 0; r < M3_RESIDUES.length; r++) {
      const res = M3_RESIDUES[r]
      const jx = Math.sin(safeElapsed * (6.2 + r * 0.9) + r * 1.7) * 0.012
      const jy = Math.cos(safeElapsed * (5.8 + r * 1.1) + r * 2.3) * 0.012
      const jz = Math.sin(safeElapsed * (7.1 + r * 0.7) + r * 0.9) * 0.01
      _tmpVec.set(mod3.position.x + res.root[0], mod3.position.y + res.root[1], mod3.position.z + res.root[2])
      _tmpVec2.set(
        mod3.position.x + res.tip[0] + jx,
        mod3.position.y + res.tip[1] + jy,
        mod3.position.z + res.tip[2] + jz,
      )
      m3ResTipWorld[r].copy(_tmpVec2)

      _dummy.position.copy(_tmpVec2)
      _dummy.quaternion.identity()
      _dummy.scale.setScalar(res.r * (1 - dim3 * 0.25))
      _dummy.updateMatrix()
      atomInstMesh.setMatrixAt(atomCursor, _dummy.matrix)
      getResColor(res.type, _tmpColor)
      if (dim3) _tmpColor.lerp(colGhostDim, 0.78)
      atomInstMesh.setColorAt(atomCursor, _tmpColor)
      atomCursor++

      _tmpPos.addVectors(_tmpVec, _tmpVec2).multiplyScalar(0.5)
      _tmpTan.subVectors(_tmpVec2, _tmpVec)
      const len = _tmpTan.length()
      if (len > 1e-5) {
        _tmpTan.divideScalar(len)
        _tmpQuat2.setFromUnitVectors(_yAxis, _tmpTan)
      } else {
        _tmpQuat2.identity()
      }
      _dummy.position.copy(_tmpPos)
      _dummy.quaternion.copy(_tmpQuat2)
      _dummy.scale.set(0.015 * (1 - dim3 * 0.25), len, 0.015 * (1 - dim3 * 0.25))
      _dummy.updateMatrix()
      bondInstMesh.setMatrixAt(bondCursor, _dummy.matrix)
      _tmpColor.copy(colBond).lerp(colBodyPrimary, 0.25)
      if (dim3) _tmpColor.lerp(colGhostDim, 0.8)
      bondInstMesh.setColorAt(bondCursor, _tmpColor)
      bondCursor++
    }

    // 3g. MOD-05 3 Glowing Emerald Pedestal Top Discs (inside bondInstMesh, 0 extra DC)
    for (let s = 0; s < PODIUM_SLOTS.length; s++) {
      const slot = PODIUM_SLOTS[s]
      const isWinner = s === 0
      const slotPulse = s === cyclePodium ? leadDeliveryPulse : leadDeliveryPulse * 0.25
      const discRad = (isWinner ? 0.175 : 0.145) * (1 + slotPulse * 0.08) * (1 - dim5 * 0.15)
      _dummy.position.set(mod5.position.x + slot.x, mod5.position.y + slot.topY + 0.008, mod5.position.z + slot.z)
      _dummy.quaternion.identity()
      _dummy.scale.set(discRad, 0.016, discRad)
      _dummy.updateMatrix()
      bondInstMesh.setMatrixAt(bondCursor, _dummy.matrix)
      _tmpColor.copy(isWinner ? colEmerald : colCyan).lerp(colEmerald, isWinner ? 0.2 : 0.45 + slotPulse * 0.5)
      if (dim5) _tmpColor.lerp(colGhostDim, 0.8)
      bondInstMesh.setColorAt(bondCursor, _tmpColor)
      bondCursor++
    }

    atomInstMesh.instanceMatrix.needsUpdate = true
    if (atomInstMesh.instanceColor) atomInstMesh.instanceColor.needsUpdate = true
    bondInstMesh.instanceMatrix.needsUpdate = true
    if (bondInstMesh.instanceColor) bondInstMesh.instanceColor.needsUpdate = true

    // 4. Update MOD-03 32 Live MD Telemetry Bars (8 RMSF + 24 RMSD scrolling plateau)
    const barBaseY = -0.56
    for (let i = 0; i < RMSF_COUNT; i++) {
      const loopProfile = 0.35 + 0.55 * Math.exp(-Math.pow((i - 3.5) / 1.9, 2))
      const thermal = 0.14 * Math.sin(safeElapsed * (4.2 + i * 0.5) + i * 1.3)
      const hScale = Math.max(0.18, (loopProfile + thermal) * (f3 ? 1.14 : 1.0))
      _dummy.position.set(-0.48 + i * 0.044, barBaseY, 0.47)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(1, hScale, 1)
      _dummy.updateMatrix()
      mdBarsMesh.setMatrixAt(i, _dummy.matrix)

      _tmpColor.copy(colCyan).lerp(colEmerald, 1 - Math.min(1, loopProfile * 0.7))
      if (dim3) _tmpColor.lerp(colGhostDim, 0.55)
      mdBarsMesh.setColorAt(i, _tmpColor)
    }
    const rmsdScroll = safeElapsed * 2.2
    for (let k = 0; k < RMSD_COUNT; k++) {
      const u = k / (RMSD_COUNT - 1)
      const plateau = 0.18 + 0.38 * (1 - Math.exp(-u * 4.2))
      const noise =
        0.065 * Math.sin(rmsdScroll - k * 0.65) + 0.035 * Math.cos(rmsdScroll * 1.7 - k * 1.1)
      const hScale = Math.max(0.14, (plateau + noise) * (f3 ? 1.12 : 1.0))
      _dummy.position.set(-0.08 + k * 0.025, barBaseY, 0.47)
      _dummy.rotation.set(0, 0, 0)
      _dummy.scale.set(0.76, hScale, 0.9)
      _dummy.updateMatrix()
      mdBarsMesh.setMatrixAt(RMSF_COUNT + k, _dummy.matrix)

      const stabT = smoothstep(0.22, 0.78, u)
      _tmpColor.copy(colCyan).lerp(colEmerald, stabT)
      if (dim3) _tmpColor.lerp(colGhostDim, 0.55)
      mdBarsMesh.setColorAt(RMSF_COUNT + k, _tmpColor)
    }
    mdBarsMesh.instanceMatrix.needsUpdate = true
    if (mdBarsMesh.instanceColor) mdBarsMesh.instanceColor.needsUpdate = true

    // 5. Update MOD-04 Well-Tempered Metadynamics (KEPT VISUALLY INTACT + clean Box3!)
    fesMat.opacity = dim4 ? 0.14 : f4 ? 0.68 : 0.56
    hillMat.opacity = dim4 ? 0.14 : f4 ? 0.76 : 0.62
    hillMat.emissiveIntensity = (isDark ? 0.36 : 0.16) + (f4 ? (isDark ? 0.14 : 0.08) : 0)

    const landBlend = smoothstep(0.0, 0.85, hillFrac)
    const prevSnap = Vsnap[hillN]
    const nextSnap = Vsnap[Math.min(N_HILLS, hillN + 1)]
    for (let j = 0; j < FES_NS; j++) {
      const vVal =
        depositPhase < N_HILLS ? prevSnap[j] + (nextSnap[j] - prevSnap[j]) * landBlend : nextSnap[j]
      currV[j] = vVal * biasVis
    }

    const fesPosAttr = fesGeo.attributes.position
    const fesColAttr = fesGeo.attributes.color
    for (let iz = 0; iz < FES_NZ; iz++) {
      const zNorm = (iz / (FES_NZ - 1)) * 2 - 1
      const zLip = zNorm * zNorm * 0.055
      for (let ix = 0; ix < FES_NS; ix++) {
        const vIdx = iz * FES_NS + ix
        const energy = bareF[ix] + currV[ix]
        const y = FES_Y_BASE + energy * FES_Y_SCALE + zLip
        fesPosAttr.setY(vIdx, y)

        const basinT = smoothstep(-0.95, 0.16, energy)
        const biasT = Math.min(1, currV[ix] * 1.2)
        _tmpColor.copy(colEmerald).lerp(colBlue, Math.max(basinT * 0.85, biasT * 0.78))
        fesColAttr.setXYZ(vIdx, _tmpColor.r, _tmpColor.g, _tmpColor.b)
      }
    }
    fesPosAttr.needsUpdate = true
    fesColAttr.needsUpdate = true

    // 5b. 40 Stacked Gaussian Hills — hidden instances stay at local (0,0,0) so Box3 NEVER drifts!
    for (let i = 0; i < N_HILLS; i++) {
      const age = depositPhase - i
      if (age <= 0 || biasVis <= 0.01) {
        _dummy.position.set(0, 0, 0)
        _dummy.rotation.set(0, 0, 0)
        _dummy.scale.set(0, 0, 0)
        _dummy.updateMatrix()
        hillsInstMesh.setMatrixAt(i, _dummy.matrix)
      } else {
        const dropT = smoothstep(0.0, 0.85, age)
        const dropOffset = (1 - dropT) * 0.36
        const hx = (hillS[i] - 0.5) * FES_WIDTH
        const hy = FES_Y_BASE + (hillBaseF[i] + hillBaseV[i] * biasVis) * FES_Y_SCALE + dropOffset
        const hScaleY = hillH[i] * FES_Y_SCALE * (f4 ? 1.08 : 1.0) * dropT * biasVis
        _dummy.position.set(hx, hy, 0)
        _dummy.rotation.set(0, 0, 0)
        _dummy.scale.set(1, Math.max(0.001, hScaleY), 1)
        _dummy.updateMatrix()
        hillsInstMesh.setMatrixAt(i, _dummy.matrix)

        const fresh = 1 - smoothstep(0.25, 2.2, age)
        const layerTone = i % 2 === 0 ? 0.62 : 0.76
        _tmpColor.copy(colBlue).multiplyScalar(layerTone).lerp(colHillFresh, fresh * 0.85)
        hillsInstMesh.setColorAt(i, _tmpColor)
      }
    }
    hillsInstMesh.instanceMatrix.needsUpdate = true
    if (hillsInstMesh.instanceColor) hillsInstMesh.instanceColor.needsUpdate = true

    // 5c. Trajectory State Bead & Barrier-Crossing Halo
    let beadS
    if (depositPhase < N_HILLS) {
      const s0 = walkerS[hillN]
      const s1 = walkerS[Math.min(N_HILLS, hillN + 1)]
      beadS =
        s0 + (s1 - s0) * smoothstep(0.0, 1.0, hillFrac) + Math.sin(safeElapsed * 10.0) * 0.004
    } else if (fadeOut > 0.01) {
      beadS = walkerS[N_HILLS] * (1 - fadeOut) + 0.22 * fadeOut
    } else {
      beadS = walkerS[N_HILLS] + Math.sin(safeElapsed * 4.2) * 0.02
    }
    beadS = clamp01(beadS)
    const bIdxF = beadS * (FES_NS - 1)
    const b0 = Math.min(FES_NS - 2, Math.floor(bIdxF))
    const bf = bIdxF - b0
    const bF = bareF[b0] * (1 - bf) + bareF[b0 + 1] * bf
    const bV = currV[b0] * (1 - bf) + currV[b0 + 1] * bf
    const beadX = (beadS - 0.5) * FES_WIDTH
    const beadY = FES_Y_BASE + (bF + bV) * FES_Y_SCALE + 0.068

    beadMesh.position.set(beadX, beadY, 0.02)
    haloMesh.position.set(beadX, beadY, 0.02)
    haloMesh.rotation.set(safeElapsed * 1.4, safeElapsed * 1.9, 0)

    const atBarrier =
      smoothstep(0.35, 0.45, beadS) * (1 - smoothstep(0.49, 0.59, beadS)) * biasVis
    const haloScale =
      (f4 ? 0.95 : 0.85) + 0.18 * Math.sin(safeElapsed * 5.0) + atBarrier * 1.25 + reconAlpha * 0.38
    haloMesh.scale.setScalar(haloScale)
    beadMat.opacity = dim4 ? 0.16 : 1.0
    beadMat.depthWrite = !dim4
    haloMat.opacity = dim4 ? 0.12 : clamp01(0.36 + atBarrier * 0.62 + reconAlpha * 0.32)
    beadMat.emissiveIntensity =
      (isDark ? 0.78 : 0.34) + atBarrier * (isDark ? 0.45 : 0.24) + (f4 ? 0.15 : 0)
    _tmpColor.copy(colBlue).lerp(colEmerald, Math.max(atBarrier * 0.9, reconAlpha))
    beadMat.color.copy(_tmpColor)
    beadMat.emissive.copy(_tmpColor)

    // 5d. Unified Root-Level LineSegments: MOD-04 FES Curves + Luminous H-Bonds + Conduits
    const m4x = mod4.position.x
    const m4y = mod4.position.y
    const m4z = mod4.position.z
    const zCurve = m4z + FES_DEPTH * 0.5 + 0.035
    let segIdx = 0

    // 24 dashed bare F(s) reference segments
    _tmpColor2.copy(colGhost)
    if (dim4) _tmpColor2.lerp(colGhostDim, 0.78)
    for (let j = 0; j < FES_NS - 1; j += 2) {
      const x0 = m4x + (sGrid[j] - 0.5) * FES_WIDTH
      const y0 = m4y + FES_Y_BASE + bareF[j] * FES_Y_SCALE + 0.055
      const x1 = m4x + (sGrid[j + 1] - 0.5) * FES_WIDTH
      const y1 = m4y + FES_Y_BASE + bareF[j + 1] * FES_Y_SCALE + 0.055
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, x0, y0, zCurve, x1, y1, zCurve, _tmpColor2)
    }

    // 47 reconstructed F_rec(s) segments
    const showRecon = reconAlpha > 0.01
    for (let j = 0; j < FES_NS - 1; j++) {
      const sFrac = j / (FES_NS - 2)
      if (showRecon && sFrac <= reconSweep) {
        const segAlpha = clamp01((reconSweep - sFrac) * 8.0) * reconAlpha
        const x0 = m4x + (sGrid[j] - 0.5) * FES_WIDTH
        const y0 = m4y + FES_Y_BASE + reconF[j] * FES_Y_SCALE + 0.068
        const x1 = m4x + (sGrid[j + 1] - 0.5) * FES_WIDTH
        const y1 = m4y + FES_Y_BASE + reconF[j + 1] * FES_Y_SCALE + 0.068
        _tmpColor.copy(colGhost).lerp(colEmerald, segAlpha)
        if (dim4) _tmpColor.lerp(colGhostDim, 0.78)
        writeSeg(
          fesCurvePos,
          fesCurveCol,
          segIdx++,
          x0,
          y0,
          zCurve + 0.008,
          x1,
          y1,
          zCurve + 0.008,
          _tmpColor,
        )
      } else {
        writeSeg(fesCurvePos, fesCurveCol, segIdx++, 0, 0, 0, 0, 0, 0, colEmerald)
      }
    }

    // ΔG_bind vertical double-arrow (6 segments)
    const xWell = m4x + (0.22 - 0.5) * FES_WIDTH
    const xUnb = m4x + (0.86 - 0.5) * FES_WIDTH
    const yWell = m4y + FES_Y_BASE + fWell * FES_Y_SCALE + 0.068
    const yUnb = m4y + FES_Y_BASE + fUnbound * FES_Y_SCALE + 0.068
    const yMidDg = 0.5 * (yWell + yUnb)
    if (showRecon) {
      const yBot = yMidDg + (yWell - yMidDg) * reconAlpha
      const yTop = yMidDg + (yUnb - yMidDg) * reconAlpha
      const tick = 0.042 * reconAlpha
      _tmpColor.copy(colEmerald)
      if (dim4) _tmpColor.lerp(colGhostDim, 0.78)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, xWell, yBot, zCurve + 0.014, xWell, yTop, zCurve + 0.014, _tmpColor)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, xWell - tick, yBot + tick, zCurve + 0.014, xWell, yBot, zCurve + 0.014, _tmpColor)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, xWell + tick, yBot + tick, zCurve + 0.014, xWell, yBot, zCurve + 0.014, _tmpColor)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, xWell - tick, yTop - tick, zCurve + 0.014, xWell, yTop, zCurve + 0.014, _tmpColor)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, xWell + tick, yTop - tick, zCurve + 0.014, xWell, yTop, zCurve + 0.014, _tmpColor)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, xWell, yTop, zCurve + 0.012, xWell + (xUnb - xWell) * reconAlpha, yTop, zCurve + 0.012, _tmpColor)
    } else {
      for (let k = 0; k < DG_SEGS; k++) writeSeg(fesCurvePos, fesCurveCol, segIdx++, 0, 0, 0, 0, 0, 0, colEmerald)
    }

    // ΔG‡ barrier vertical marker (6 segments)
    const xBar = m4x + (0.46 - 0.5) * FES_WIDTH
    const yBar = m4y + FES_Y_BASE + fBarrier * FES_Y_SCALE + 0.068
    const yMidBar = 0.5 * (yWell + yBar)
    if (barrierMarkerAlpha > 0.01) {
      const yBot = yMidBar + (yWell - yMidBar) * barrierMarkerAlpha
      const yTop = yMidBar + (yBar - yMidBar) * barrierMarkerAlpha
      const tick = 0.042 * barrierMarkerAlpha
      _tmpColor2.copy(colBlue).lerp(colEmerald, atBarrier * 0.75)
      if (dim4) _tmpColor2.lerp(colGhostDim, 0.78)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, xBar, yBot, zCurve + 0.014, xBar, yTop, zCurve + 0.014, _tmpColor2)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, xBar - tick, yBot + tick, zCurve + 0.014, xBar, yBot, zCurve + 0.014, _tmpColor2)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, xBar + tick, yBot + tick, zCurve + 0.014, xBar, yBot, zCurve + 0.014, _tmpColor2)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, xBar - tick, yTop - tick, zCurve + 0.014, xBar, yTop, zCurve + 0.014, _tmpColor2)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, xBar + tick, yTop - tick, zCurve + 0.014, xBar, yTop, zCurve + 0.014, _tmpColor2)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, xWell, yBot, zCurve + 0.012, xBar, yBot, zCurve + 0.012, _tmpColor2)
    } else {
      for (let k = 0; k < BARRIER_SEGS; k++) writeSeg(fesCurvePos, fesCurveCol, segIdx++, 0, 0, 0, 0, 0, 0, colBlue)
    }

    // MOD-02 Luminous Emerald/Cyan Dashed H-Bonds (4 bonds × 5 dashes = 20 segments)
    for (let h = 0; h < 4; h++) {
      const atomIdx = HERO_DRUG.hBondAtoms[h]
      const resTip = m2ResTipWorld[h]
      const ligAtom = m2AtomWorld[atomIdx]
      _tmpColor.copy(h % 2 === 0 ? colEmerald : colCyan)
      if (dim2) _tmpColor.lerp(colGhostDim, 0.8)
      segIdx = writeDashedHBond(fesCurvePos, fesCurveCol, segIdx, resTip, ligAtom, 5, lockFactor, _tmpColor)
    }

    // MOD-03 Persistent Luminous Dashed H-Bonds (4 bonds × 5 dashes = 20 segments)
    for (let h = 0; h < 4; h++) {
      const atomIdx = HERO_DRUG.hBondAtoms[h]
      const resTip = m3ResTipWorld[h]
      const ligAtom = m3AtomWorld[atomIdx]
      const flickWave = Math.sin(safeElapsed * (3.1 + h * 1.1) + h * 2.1)
      const onStrength = Math.max(smoothstep(-0.85, -0.58, flickWave), mdArrivePulse * 0.9)
      _tmpColor.copy(h % 2 === 0 ? colEmerald : colCyan)
      if (dim3) _tmpColor.lerp(colGhostDim, 0.8)
      segIdx = writeDashedHBond(fesCurvePos, fesCurveCol, segIdx, resTip, ligAtom, 5, onStrength, _tmpColor)
    }

    // MOD-03 Decoy transient weak H-bond snap indicator (2 segments)
    const decoySnapVis = (1 - smoothstep(0.16, 0.28, decoyU)) * decoyAppear
    if (decoySnapVis > 0.02) {
      const tip = m3ResTipWorld[4]
      const mx = (tip.x + decoyX) * 0.5
      const my = (tip.y + decoyY) * 0.5
      const mz = (tip.z + decoyZ) * 0.5
      _tmpColor.copy(colReject).lerp(colAmber, decoySnapVis * 0.65)
      if (dim3) _tmpColor.lerp(colGhostDim, 0.8)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, tip.x, tip.y, tip.z, tip.x + (mx - tip.x) * 0.78, tip.y + (my - tip.y) * 0.78, tip.z + (mz - tip.z) * 0.78, _tmpColor)
      writeSeg(fesCurvePos, fesCurveCol, segIdx++, decoyX, decoyY, decoyZ, decoyX + (mx - decoyX) * 0.78, decoyY + (my - decoyY) * 0.78, decoyZ + (mz - decoyZ) * 0.78, _tmpColor)
    } else {
      for (let k = 0; k < DECOY_HBOND_SEGS; k++) writeSeg(fesCurvePos, fesCurveCol, segIdx++, 0, 0, 0, 0, 0, 0, colReject)
    }

    // 4 Vivid Inter-Module Transfer Conduits (60 segments total)
    const emphC12 = isOverview ? 0.68 : f1 ? 1.0 : f2 ? 0.45 : 0.1
    const emphC23 = isOverview ? 0.68 : f2 ? 1.0 : f3 ? 0.45 : 0.1
    const emphC34 = isOverview ? 0.68 : f3 ? 1.0 : f4 ? 0.45 : 0.1
    const emphC45 = isOverview ? 0.76 : f4 || f5 ? 1.0 : 0.12

    // C12: MOD-01 -> MOD-02 (vivid amber -> cyan pulse)
    const c12Pulse = wrap01(safeElapsed * 0.52)
    const m1ExitX = mod1.position.x + 0.2 + 2 * (0.3 + 0.12 * safeExplode) + 0.06
    const m2InX = mod2.position.x - 0.56
    for (let l = 0; l < 3; l++) {
      const lane = LANES[l]
      segIdx = writeConduitRail(
        fesCurvePos,
        fesCurveCol,
        segIdx,
        m1ExitX,
        mod1.position.y + lane.midY,
        mod1.position.z + lane.midZ,
        m2InX,
        mod2.position.y + lane.midY * 0.28,
        mod2.position.z - 0.06 + lane.midZ * 0.28,
        wrap01(c12Pulse + l * 0.16),
        colConduitBase,
        colCyan,
        emphC12,
      )
    }

    // C23: MOD-02 -> MOD-03 (cyan -> emerald lock pulse)
    const c23Pulse = dockU >= 0.78 ? dockTransferT : wrap01(safeElapsed * 0.42)
    _tmpColor2.copy(colCyan).lerp(colEmerald, Math.max(lockFactor * 0.65, dockTransferT * 0.85))
    for (let r = 0; r < 2; r++) {
      const offY = r === 0 ? 0.11 : -0.11
      segIdx = writeConduitRail(
        fesCurvePos,
        fesCurveCol,
        segIdx,
        mod2.position.x + 0.56,
        mod2.position.y + offY,
        mod2.position.z - 0.06,
        mod3.position.x - 0.58,
        mod3.position.y + offY * 0.9,
        mod3.position.z - 0.06,
        c23Pulse,
        colConduitBase,
        _tmpColor2,
        clamp01(emphC23 + lockFactor * 0.25 + dockTransferT * 0.35),
      )
    }

    // C34: MOD-03 -> MOD-04 (cyan -> emerald)
    const c34Pulse = wrap01(safeElapsed * 0.38)
    _tmpColor2.copy(colCyan).lerp(colEmerald, 0.52)
    for (let r = 0; r < 2; r++) {
      const offY = r === 0 ? 0.12 : -0.12
      segIdx = writeConduitRail(
        fesCurvePos,
        fesCurveCol,
        segIdx,
        mod3.position.x + 0.58,
        mod3.position.y + offY,
        mod3.position.z - 0.04,
        mod4.position.x - 0.84,
        mod4.position.y - 0.18 + offY * 0.6,
        mod4.position.z,
        c34Pulse,
        colConduitBase,
        _tmpColor2,
        emphC34,
      )
    }

    // C45: MOD-04 -> MOD-05 Winner's Podium (3 luminous emerald rails)
    const c45Pulse = metaTransferActive ? metaTransferU : wrap01(safeElapsed * 0.32)
    for (let b = 0; b < PODIUM_SLOTS.length; b++) {
      const slot = PODIUM_SLOTS[b]
      const isActiveSlot = b === cyclePodium && (metaTransferActive || leadDeliveryPulse > 0.02)
      segIdx = writeConduitRail(
        fesCurvePos,
        fesCurveCol,
        segIdx,
        mod4.position.x + 0.84,
        mod4.position.y + 0.04 + (b === 0 ? 0.14 : b === 1 ? 0.0 : -0.14),
        mod4.position.z,
        mod5.position.x + slot.x - 0.18,
        mod5.position.y + slot.topY + 0.04,
        mod5.position.z + slot.z,
        c45Pulse,
        colConduitBase,
        colEmerald,
        clamp01(emphC45 + (isActiveSlot ? 0.45 : 0) + leadDeliveryPulse * 0.35),
      )
    }

    fesCurveGeo.attributes.position.needsUpdate = true
    fesCurveGeo.attributes.color.needsUpdate = true

    // 6. Unified Compound Flow InstancedMesh (129 instances, 1 DC)
    // 6a. Indices 0..11: 12 Vivid Passing Survivors along 3 funneling lanes (amber -> cyan -> emerald)
    const baseRate = 0.115
    for (let i = 0; i < PASSING_COUNT; i++) {
      const p = passingMeta[i]
      const u = wrap01(safeElapsed * baseRate * p.speedMul + p.phase)
      const uNext = Math.min(1, u + 0.008)

      const curve = laneCurves[p.laneIndex]
      curve.getPoint(u, _tmpPos)
      curve.getPoint(uNext, _tmpNext)
      _tmpTan.subVectors(_tmpNext, _tmpPos)
      if (_tmpTan.lengthSq() > 1e-8) _tmpTan.normalize()
      else _tmpTan.set(1, 0, 0)

      const chaos = 1 - smoothstep(0.14, 0.28, u)
      if (chaos > 0.001) {
        const ang = safeElapsed * p.chaosFreq + p.chaosPhase
        _tmpPos.y += (p.chaosY + Math.sin(ang) * 0.12) * chaos
        _tmpPos.z += (p.chaosZ + Math.cos(ang * 0.85) * 0.14) * chaos
      }

      _tmpQuat.setFromUnitVectors(_xAxis, _tmpTan)
      if (chaos > 0.001) {
        _tmpEuler.set(
          (safeElapsed * p.spinX + p.chaosPhase) * chaos,
          (safeElapsed * p.spinY + p.chaosPhase * 0.7) * chaos,
          (safeElapsed * p.spinZ + p.chaosPhase * 1.3) * chaos,
        )
        _dummy.quaternion.setFromEuler(_tmpEuler)
        _dummy.quaternion.slerp(_tmpQuat, 1 - chaos)
      } else {
        _dummy.quaternion.copy(_tmpQuat)
      }

      const filterT = smoothstep(0.15, 0.29, u)
      const leadT = smoothstep(0.8, 0.94, u)
      const env = smoothstep(0.0, 0.05, u) * (1 - smoothstep(0.94, 1.0, u))
      const focusBoost = f1 && u < 0.42 ? 1.18 : 1.0

      const sx = (p.sxRaw + (1.05 - p.sxRaw) * filterT + 0.35 * leadT) * focusBoost
      const sy = (p.syRaw + (0.9 - p.syRaw) * filterT) * focusBoost
      const sz = (p.szRaw + (0.9 - p.szRaw) * filterT) * focusBoost

      _dummy.position.copy(_tmpPos)
      _dummy.scale.set(sx * env, sy * env, sz * env)
      _dummy.updateMatrix()
      compoundMesh.setMatrixAt(i, _dummy.matrix)

      const cyanT = smoothstep(0.14, 0.3, u)
      const emeraldT = smoothstep(0.74, 0.9, u)
      _tmpColor.copy(colAmber).lerp(colCyan, cyanT)
      if (emeraldT > 0.001) _tmpColor.lerp(colEmerald, emeraldT)
      if (!isOverview && !f1 && u < 0.25) _tmpColor.lerp(colGhostDim, 0.65)
      compoundMesh.setColorAt(i, _tmpColor)
    }

    // 6b. Indices 12..59: 48 Rejected Ro5/PAINS/ADMET Compounds (amber -> muted slate on ricochet)
    const plateBaseX = mod1.position.x + 0.2
    const plateStride = 0.3 + 0.12 * safeExplode
    const entryStartX = mod1.position.x - 0.72

    for (let r = 0; r < REJECTED_COUNT; r++) {
      const m = rejectedMeta[r]
      const instIdx = PASSING_COUNT + r
      const t = wrap01(safeElapsed * m.speed + m.phase)
      const impactPhase = 0.34 + m.targetPlate * 0.08
      const hitX = plateBaseX + m.targetPlate * plateStride - 0.04

      if (t < impactPhase) {
        const a = t / impactPhase
        const x = entryStartX + (hitX - entryStartX) * a
        const spread = 1.0 - (0.12 + m.targetPlate * 0.12) * a
        const wobAmp = 0.07 * (1 - a)
        const wobY = Math.sin(safeElapsed * m.jitterFreq + m.jitterPhase) * wobAmp
        const wobZ = Math.cos(safeElapsed * m.jitterFreq * 0.8 + m.jitterPhase) * wobAmp

        _dummy.position.set(
          x,
          mod1.position.y + m.entryY * spread + wobY,
          mod1.position.z + m.entryZ * spread + wobZ,
        )
        _dummy.rotation.set(
          safeElapsed * m.spinX * 0.32,
          safeElapsed * m.spinY * 0.32,
          safeElapsed * m.spinZ * 0.32,
        )
        const sc = smoothstep(0.0, 0.14, a) * (1 - dim1 * 0.35)
        _dummy.scale.set(m.sx * sc, m.sy * sc, m.sz * sc)
        _dummy.updateMatrix()
        compoundMesh.setMatrixAt(instIdx, _dummy.matrix)
        _tmpColor.copy(colAmber)
        if (dim1) _tmpColor.lerp(colGhostDim, 0.78)
        compoundMesh.setColorAt(instIdx, _tmpColor)
      } else {
        const b = (t - impactPhase) / (1 - impactPhase)
        const spreadAtHit = 1.0 - (0.12 + m.targetPlate * 0.12)
        const hitY = mod1.position.y + m.entryY * spreadAtHit
        const hitZ = mod1.position.z + m.entryZ * spreadAtHit

        const impactSquash = 1 - smoothstep(0.0, 0.09, b)
        _dummy.position.set(
          hitX + m.bounceX * 1.25 * b,
          hitY + m.bounceY * b - 0.5 * (m.gravity * 1.22) * b * b,
          hitZ + m.bounceZ * 1.15 * b,
        )
        _dummy.rotation.set(
          safeElapsed * m.spinX * 1.05,
          safeElapsed * m.spinY * 1.05,
          safeElapsed * m.spinZ * 1.05,
        )
        const shrink = (1 - smoothstep(0.32, 0.92, b)) * (1 - dim1 * 0.35)
        _dummy.scale.set(
          m.sx * shrink * (1 - 0.42 * impactSquash),
          m.sy * shrink * (1 + 0.28 * impactSquash),
          m.sz * shrink * (1 + 0.28 * impactSquash),
        )
        _dummy.updateMatrix()
        compoundMesh.setMatrixAt(instIdx, _dummy.matrix)

        _tmpColor.copy(colAmber).lerp(colReject, smoothstep(0.0, 0.22, b))
        if (dim1) _tmpColor.lerp(colGhostDim, 0.8)
        compoundMesh.setColorAt(instIdx, _tmpColor)
      }
    }

    // 6c. Indices 60..79: 20 Vivid Library Reservoir Molecules orbiting inside MOD-01 hopper
    const resOffset = PASSING_COUNT + REJECTED_COUNT
    for (let i = 0; i < RESERVOIR_COUNT; i++) {
      const m = reservoirMeta[i]
      const ang = safeElapsed * m.freq + m.phase
      _dummy.position.set(
        mod1.position.x + m.baseX + Math.sin(ang) * m.ampX,
        mod1.position.y + m.baseY + Math.cos(ang * 0.85) * m.ampY,
        mod1.position.z + m.baseZ + Math.sin(ang * 0.65 + 1.1) * m.ampZ,
      )
      _dummy.rotation.set(
        safeElapsed * m.spinX + m.phase,
        safeElapsed * m.spinY + m.phase * 0.6,
        safeElapsed * m.spinZ,
      )
      const sc = 1 - dim1 * 0.35
      _dummy.scale.set(m.sx * sc, m.sy * sc, m.sz * sc)
      _dummy.updateMatrix()
      compoundMesh.setMatrixAt(resOffset + i, _dummy.matrix)
      _tmpColor.copy(colAmber)
      if (dim1) _tmpColor.lerp(colGhostDim, 0.78)
      compoundMesh.setColorAt(resOffset + i, _tmpColor)
    }

    // 6d. Indices 80..127: 48 Explicit MD H2O Water Micro-Clusters shimmering around the complex
    const waterOffset = resOffset + RESERVOIR_COUNT
    const waterScaleBoost = (f3 ? 1.16 : 1.0) * (1 - dim3 * 0.35)
    const rippleMag = mdArrivePulse * 0.045
    for (let w = 0; w < WATER_COUNT; w++) {
      const m = waterMeta[w]
      const dx =
        (Math.sin(safeElapsed * m.f1 + m.p1) + 0.55 * Math.cos(safeElapsed * m.f2 + m.p2)) * m.amp
      const dy =
        (Math.cos(safeElapsed * m.f1 * 0.9 + m.p2) + 0.55 * Math.sin(safeElapsed * m.f2 * 1.1 + m.p1)) *
        m.amp
      const dz =
        (Math.sin(safeElapsed * m.f2 * 0.8 + m.p1 + 1.4) + 0.55 * Math.cos(safeElapsed * m.f1 + m.p2)) *
        m.amp

      _dummy.position.set(
        mod3.position.x + m.baseX * (1 + rippleMag) + dx,
        mod3.position.y + m.baseY * (1 + rippleMag) + dy,
        mod3.position.z + m.baseZ * (1 + rippleMag) + dz,
      )
      _dummy.rotation.set(safeElapsed * 1.5 + m.p1, safeElapsed * 1.2 + m.p2, 0)
      _dummy.scale.setScalar(m.scale * waterScaleBoost)
      _dummy.updateMatrix()
      compoundMesh.setMatrixAt(waterOffset + w, _dummy.matrix)
      _tmpColor.copy(colWater).lerp(colCyan, mdArrivePulse * 0.3)
      if (dim3) _tmpColor.lerp(colGhostDim, 0.78)
      compoundMesh.setColorAt(waterOffset + w, _tmpColor)
    }

    // 6e. Index 128: Synchronized MOD-04 -> MOD-05 Emerald Confirmation Lead Transfer
    const metaLeadIdx = waterOffset + WATER_COUNT
    if (metaTransferActive) {
      const u = metaTransferU
      const sU = u * u * (3 - 2 * u)
      const slot = PODIUM_SLOTS[cyclePodium]
      const sx0 = mod4.position.x + 0.74
      const sy0 = mod4.position.y + 0.06
      const sz0 = mod4.position.z + 0.02
      const sx1 = mod5.position.x + slot.x
      const sy1 = mod5.position.y + slot.hoverY
      const sz1 = mod5.position.z + slot.z
      const pop = smoothstep(0.0, 0.14, u) * (1 - smoothstep(0.86, 1.0, u))
      _dummy.position.set(
        sx0 + (sx1 - sx0) * u,
        sy0 + (sy1 - sy0) * sU + Math.sin(u * Math.PI) * 0.08,
        sz0 + (sz1 - sz0) * sU,
      )
      _dummy.rotation.set(0.24, safeElapsed * 3.8, 0.14)
      _dummy.scale.set(1.65 * pop, 1.25 * pop, 1.25 * pop)
      _dummy.updateMatrix()
      compoundMesh.setMatrixAt(metaLeadIdx, _dummy.matrix)
      compoundMesh.setColorAt(metaLeadIdx, colEmerald)
    } else {
      _dummy.position.set(mod4.position.x, mod4.position.y, mod4.position.z)
      _dummy.scale.set(0, 0, 0)
      _dummy.updateMatrix()
      compoundMesh.setMatrixAt(metaLeadIdx, _dummy.matrix)
    }

    compoundMesh.instanceMatrix.needsUpdate = true
    if (compoundMesh.instanceColor) compoundMesh.instanceColor.needsUpdate = true
  }

  // Initialize geometry buffers & instances before first frame
  update({ dt: 0, elapsed: 0, explode: 0, speed: 1, paused: false, activeModuleId: null, theme })

  const dispose = () => {
    plateInstMesh.dispose()
    mdBarsMesh.dispose()
    hillsInstMesh.dispose()
    compoundMesh.dispose()
    atomInstMesh.dispose()
    bondInstMesh.dispose()
    if (podiumTex) podiumTex.dispose()
    disposeSceneResources(root)
  }

  return {
    setTheme,
    update,
    dispose,
  }
}
