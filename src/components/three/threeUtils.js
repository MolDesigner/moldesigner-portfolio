import * as THREE from 'three'

/**
 * Unified Woler × Afincore Swiss-architectural material palette.
 * 85-90% architectural neutrals with high-visibility signal blue, synthesis emerald, and focal amber.
 */
export function getPalette(theme = 'dark') {
  const isDark = theme === 'dark'
  return {
    isDark,
    bodyPrimary: isDark ? 0x1d1d1f : 0xffffff,
    bodySecondary: isDark ? 0x26262a : 0xf2f2ef,
    bodyMuted: isDark ? 0x141416 : 0xe9e9e5,
    edge: isDark ? 0x52525b : 0x1d1d1f,
    edgeOpacity: isDark ? 0.55 : 0.24,
    edgeSoft: isDark ? 0x38383f : 0x9a9a9f,
    edgeSoftOpacity: isDark ? 0.35 : 0.22,
    blue: isDark ? 0x38bdf8 : 0x1d4ed8,
    blueSolid: 0x1d4ed8,
    emerald: isDark ? 0x34d399 : 0x059669,
    emeraldSolid: 0x059669,
    amber: isDark ? 0xfbbf24 : 0xd97706,
    amberSolid: 0xd97706,
    flowGlow: isDark ? 0x60a5fa : 0x2563eb,
    neutralPacket: isDark ? 0xa1a1aa : 0x6e6e73,
    conduit: isDark ? 0x52525b : 0xa1a1aa,
    conduitOpacity: isDark ? 0.34 : 0.36,
    guide: isDark ? 0x71717a : 0x6e6e73,
    glass: isDark ? 0xdbeafe : 0xeef4ff,
    metalRoughness: isDark ? 0.34 : 0.62,
    metalness: isDark ? 0.72 : 0.08,
  }
}

/**
 * Creates a Dual-Shell architectural volume: satin body with polygonOffset
 * paired with crisp EdgesGeometry(geo, threshold) LineSegments (no diagonal seams).
 */
export function createDualShell(geometry, opts = {}) {
  const {
    theme = 'dark',
    variant = 'primary', // 'primary' | 'secondary' | 'muted' | 'glass' | 'blue' | 'emerald' | 'amber'
    edgeThreshold = 15,
    moduleId = null,
    opacity = 1,
  } = opts

  const pal = getPalette(theme)
  const group = new THREE.Group()
  if (moduleId) group.userData.moduleId = moduleId

  let bodyMat
  if (variant === 'glass') {
    bodyMat = new THREE.MeshPhysicalMaterial({
      color: pal.glass,
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: pal.isDark ? 0.18 : 0.32,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    })
  } else if (variant === 'blue' || variant === 'emerald' || variant === 'amber') {
    const col = variant === 'blue' ? pal.blue : variant === 'emerald' ? pal.emerald : pal.amber
    bodyMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: pal.isDark ? 0.38 : 0.16,
      roughness: 0.32,
      metalness: 0.22,
      transparent: opacity < 1,
      opacity,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    })
  } else {
    const col =
      variant === 'secondary'
        ? pal.bodySecondary
        : variant === 'muted'
          ? pal.bodyMuted
          : pal.bodyPrimary
    bodyMat = new THREE.MeshStandardMaterial({
      color: col,
      roughness: pal.metalRoughness,
      metalness: pal.metalness,
      transparent: opacity < 1,
      opacity,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    })
  }
  bodyMat.userData.shellVariant = variant
  bodyMat.userData.baseOpacity = bodyMat.opacity

  const mesh = new THREE.Mesh(geometry, bodyMat)
  if (moduleId) mesh.userData.moduleId = moduleId
  group.add(mesh)

  const edgesGeo = new THREE.EdgesGeometry(geometry, edgeThreshold)
  const isSignalVariant = variant === 'blue' || variant === 'emerald' || variant === 'amber'
  const edgeColor =
    variant === 'blue'
      ? pal.blue
      : variant === 'emerald'
        ? pal.emerald
        : variant === 'amber'
          ? pal.amber
          : pal.edge
  const edgeMat = new THREE.LineBasicMaterial({
    color: edgeColor,
    transparent: true,
    opacity: isSignalVariant ? 0.85 : pal.edgeOpacity,
  })
  edgeMat.userData.shellVariant = variant
  edgeMat.userData.isCadEdge = true

  const edges = new THREE.LineSegments(edgesGeo, edgeMat)
  if (moduleId) edges.userData.moduleId = moduleId
  group.add(edges)

  group.userData.bodyMat = bodyMat
  group.userData.edgeMat = edgeMat
  group.userData.bodyMesh = mesh
  group.userData.edgeLines = edges

  return group
}

/**
 * Recursively updates all Dual-Shell materials in a group/scene when dark/light theme changes.
 */
export function applyThemeToHierarchy(root, theme) {
  const pal = getPalette(theme)
  root.traverse((obj) => {
    const mat = obj.material
    if (!mat) return
    const mats = Array.isArray(mat) ? mat : [mat]
    for (const m of mats) {
      const v = m.userData?.shellVariant
      if (!v) continue
      const isSignalVariant = v === 'blue' || v === 'emerald' || v === 'amber'
      if (m.userData.isCadEdge) {
        m.color.setHex(
          v === 'blue' ? pal.blue : v === 'emerald' ? pal.emerald : v === 'amber' ? pal.amber : pal.edge,
        )
        const nextOpacity = isSignalVariant ? 0.85 : pal.edgeOpacity
        m.opacity = nextOpacity
        m.userData.origOpacity = nextOpacity
      } else if (v === 'glass') {
        m.color.setHex(pal.glass)
        const nextOpacity = pal.isDark ? 0.18 : 0.32
        m.opacity = nextOpacity
        m.userData.baseOpacity = nextOpacity
        m.userData.origOpacity = nextOpacity
      } else if (v === 'blue' || v === 'emerald' || v === 'amber') {
        const col = v === 'blue' ? pal.blue : v === 'emerald' ? pal.emerald : pal.amber
        m.color.setHex(col)
        m.emissive?.setHex(col)
        if ('emissiveIntensity' in m) m.emissiveIntensity = pal.isDark ? 0.38 : 0.16
      } else {
        const col =
          v === 'secondary'
            ? pal.bodySecondary
            : v === 'muted'
              ? pal.bodyMuted
              : pal.bodyPrimary
        m.color.setHex(col)
        if ('roughness' in m) m.roughness = pal.metalRoughness
        if ('metalness' in m) m.metalness = pal.metalness
      }
    }
  })
}

/**
 * Creates a radial-fading Swiss blueprint datum plane on Y = yPos.
 */
export function createDatumPlane(yPos = -1.65, size = 13, theme = 'dark') {
  const geo = new THREE.PlaneGeometry(size, size, 1, 1)
  geo.rotateX(-Math.PI / 2)

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(theme === 'dark' ? 0xffffff : 0x1d1d1f) },
      uOpacity: { value: theme === 'dark' ? 0.12 : 0.11 },
      uCells: { value: 26.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uCells;
      varying vec2 vUv;
      void main() {
        vec2 centered = (vUv - 0.5) * 2.0;
        float dist = length(centered);
        float fade = smoothstep(1.0, 0.22, dist);

        vec2 g = abs(fract(vUv * uCells - 0.5) - 0.5) / fwidth(vUv * uCells);
        float minorLine = 1.0 - min(min(g.x, g.y), 1.0);

        vec2 gMajor = abs(fract(vUv * (uCells / 4.0) - 0.5) - 0.5) / fwidth(vUv * (uCells / 4.0));
        float majorLine = 1.0 - min(min(gMajor.x, gMajor.y), 1.0);

        float alpha = (minorLine * 0.45 + majorLine * 0.95) * fade * uOpacity;
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  })

  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.y = yPos
  mesh.renderOrder = -2
  mesh.userData.isDatumPlane = true

  return {
    mesh,
    setTheme(nextTheme) {
      mat.uniforms.uColor.value.setHex(nextTheme === 'dark' ? 0xffffff : 0x1d1d1f)
      mat.uniforms.uOpacity.value = nextTheme === 'dark' ? 0.12 : 0.11
    },
  }
}

/**
 * Creates dynamic CAD registration guide lines between homePos and current exploded position.
 * Pass an array of THREE.Group modules that have userData.homePos and userData.explodeOffset.
 */
export function createRegistrationGuides(modules, theme = 'dark') {
  const pal = getPalette(theme)
  const positions = new Float32Array(modules.length * 6)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))

  const mat = new THREE.LineDashedMaterial({
    color: pal.guide,
    dashSize: 0.09,
    gapSize: 0.07,
    transparent: true,
    opacity: 0,
  })

  const lines = new THREE.LineSegments(geo, mat)

  return {
    lines,
    update(explodeProgress) {
      const pos = geo.attributes.position
      for (let i = 0; i < modules.length; i++) {
        const mod = modules[i]
        const h = mod.userData.homePos
        pos.setXYZ(i * 2, h.x, h.y, h.z)
        pos.setXYZ(i * 2 + 1, mod.position.x, mod.position.y, mod.position.z)
      }
      pos.needsUpdate = true
      lines.computeLineDistances()
      mat.opacity = Math.min(explodeProgress * 0.65, 0.55)
      lines.visible = explodeProgress > 0.015
    },
    setTheme(nextTheme) {
      const p = getPalette(nextTheme)
      mat.color.setHex(p.guide)
    },
  }
}

function ensureOrigMaterialState(m) {
  if (m.userData.origOpacity === undefined) {
    m.userData.origOpacity = m.opacity
  }
  if (m.userData.origTransparent === undefined) {
    m.userData.origTransparent = m.transparent
  }
  if (m.userData.origDepthWrite === undefined) {
    m.userData.origDepthWrite = m.depthWrite
  }
}

function stepGhostMaterial(m, isDimmed, targetOpacity) {
  ensureOrigMaterialState(m)
  if (isDimmed) {
    m.transparent = true
    m.depthWrite = false
    const clampedTarget = Math.min(targetOpacity, m.userData.origOpacity)
    m.opacity += (clampedTarget - m.opacity) * 0.18
    if (Math.abs(clampedTarget - m.opacity) < 0.004) {
      m.opacity = clampedTarget
    }
  } else {
    m.opacity += (targetOpacity - m.opacity) * 0.22
    if (Math.abs(targetOpacity - m.opacity) < 0.005) {
      m.opacity = targetOpacity
      m.transparent = m.userData.origTransparent
      m.depthWrite = m.userData.origDepthWrite
    }
  }
}

/**
 * Smoothly ghosts or restores any Three.js Object3D hierarchy (including custom InstancedMeshes).
 * Caches original opacity / transparent / depthWrite flags on first touch for clean restoration.
 */
export function applyGhostToObject(obj, isDimmed, ghostOpacity = 0.15) {
  if (!obj) return
  obj.traverse((child) => {
    const mat = child.material
    if (!mat) return
    const mats = Array.isArray(mat) ? mat : [mat]
    for (const m of mats) {
      if (!m || m.isShaderMaterial || typeof m.opacity !== 'number') continue
      ensureOrigMaterialState(m)
      stepGhostMaterial(m, isDimmed, isDimmed ? ghostOpacity : m.userData.origOpacity)
    }
  })
}

/**
 * Smoothly updates module positions for explode + subtle hover/selection lift,
 * vivid active emphasis, and translucent blueprint ghosting of non-focused modules.
 */
export function updateModulesHighlight(modules, { explode, activeModuleId, theme, pulseMap = null }) {
  const pal = getPalette(theme)
  for (const mod of modules) {
    const id = mod.userData.moduleId
    const isActive = Boolean(activeModuleId && id === activeModuleId)
    const isDimmed = Boolean(activeModuleId && !isActive)
    const home = mod.userData.homePos
    const off = mod.userData.explodeOffset

    if (home && off) {
      const liftY = isActive ? 0.1 : 0
      mod.position.set(
        home.x + off.x * explode,
        home.y + off.y * explode + liftY,
        home.z + off.z * explode,
      )
    }

    const accentHex =
      mod.userData.accent === 'emerald'
        ? pal.emerald
        : mod.userData.accent === 'amber'
          ? pal.amber
          : pal.blue
    const pulse = pulseMap ? (pulseMap[id] || 0) : 0

    mod.traverse((child) => {
      const mat = child.material
      if (!mat) return
      const mats = Array.isArray(mat) ? mat : [mat]
      for (const m of mats) {
        if (!m || m.isShaderMaterial || typeof m.opacity !== 'number') continue
        ensureOrigMaterialState(m)

        const v = m.userData?.shellVariant
        if (!v) {
          stepGhostMaterial(m, isDimmed, isDimmed ? 0.14 : m.userData.origOpacity)
          continue
        }

        const isSignalVariant = v === 'blue' || v === 'emerald' || v === 'amber'
        if (m.userData.isCadEdge) {
          if (isDimmed) {
            m.color.setHex(
              v === 'blue' ? pal.blue : v === 'emerald' ? pal.emerald : v === 'amber' ? pal.amber : pal.edge,
            )
            stepGhostMaterial(m, true, 0.12)
          } else if (isActive) {
            m.color.setHex(accentHex)
            stepGhostMaterial(m, false, 0.96)
          } else if (pulse > 0.02) {
            m.color.setHex(accentHex)
            stepGhostMaterial(m, false, Math.min(1, pal.edgeOpacity + pulse * 0.45))
          } else {
            m.color.setHex(
              v === 'blue' ? pal.blue : v === 'emerald' ? pal.emerald : v === 'amber' ? pal.amber : pal.edge,
            )
            stepGhostMaterial(m, false, isSignalVariant ? 0.85 : pal.edgeOpacity)
          }
          continue
        }

        const normalOpacity =
          v === 'glass'
            ? pal.isDark
              ? 0.18
              : 0.32
            : m.userData.baseOpacity !== undefined
              ? m.userData.baseOpacity
              : m.userData.origOpacity

        const ghostTarget = v === 'glass' ? Math.min(0.08, normalOpacity * 0.45) : 0.14
        stepGhostMaterial(m, isDimmed, isDimmed ? ghostTarget : normalOpacity)

        if ('emissive' in m) {
          if (isSignalVariant) {
            const sigCol = v === 'blue' ? pal.blue : v === 'emerald' ? pal.emerald : pal.amber
            m.emissive.setHex(sigCol)
            const baseEmissive = pal.isDark ? 0.38 : 0.16
            m.emissiveIntensity = isDimmed ? 0.06 : isActive ? baseEmissive * 1.35 : baseEmissive
          } else if (v !== 'glass') {
            m.emissive.setHex(accentHex)
            m.emissiveIntensity = isDimmed ? 0 : isActive ? 0.18 : pulse * 0.24
          }
        }
      }
    })
  }
}

/**
 * Recursively disposes every geometry, material, and texture inside a Three.js scene.
 */
export function disposeSceneResources(root) {
  const geometries = new Set()
  const materials = new Set()
  const textures = new Set()

  root.traverse((obj) => {
    if (obj.geometry) geometries.add(obj.geometry)
    if (obj.material) {
      const list = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const m of list) {
        materials.add(m)
        for (const val of Object.values(m)) {
          if (val && val.isTexture) textures.add(val)
        }
      }
    }
  })

  textures.forEach((t) => t.dispose())
  materials.forEach((m) => m.dispose())
  geometries.forEach((g) => g.dispose())
}
