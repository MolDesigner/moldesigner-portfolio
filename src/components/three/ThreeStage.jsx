import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import {
  Crosshair,
  Layers,
  Maximize2,
  Minimize2,
  Mouse,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { disposeSceneResources } from './threeUtils.js'

const CAMERA_PRESETS = [
  { id: 'iso', label: 'ISO', title: 'Vista isométrica 3/4' },
  { id: 'front', label: 'FRONT', title: 'Elevación frontal' },
  { id: 'top', label: 'TOP', title: 'Vista en planta superior' },
]

const OVERVIEW_STEP_ID = '__overview__'
const MODULE_HOLD_MS = 4200
// Final del recorrido: acercamiento (~1.5 s), despiece y órbita de ~5 s.
const OVERVIEW_HOLD_MS = 7000
const FINALE_CLOSE_FACTOR = 0.86 // distancia relativa a la vista ISO
const FINALE_ORBIT_RAD_S = 0.32 // ≈ 92° en 5 s

/* Pantalla táctil como entrada principal (teléfonos y tabletas). */
const isCoarsePointer = () =>
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Shared React 19 + Pure Three.js architectural canvas host.
 * Enforces: DPR<=2, RoomEnvironment studio IBL, ACESFilmicToneMapping,
 * ResizeObserver, IntersectionObserver offscreen pause, prefers-reduced-motion,
 * damped OrbitControls with precision zoom (+/-, Ctrl+wheel, wheel-lock & cinema mode),
 * camera angle presets, sequential auto-focus tour (MOD-01..MOD-N -> Full Overview),
 * Box3 piece focus, raycast module inspection,
 * smooth exploded-view slider/toggle, theme reactivity, and full WebGL disposal.
 */
export default function ThreeStage({
  meta,
  createSceneContent,
  theme = 'dark',
  heightClass = 'h-[440px] sm:h-[500px]',
  showControls = true,
  autoTour = true,
  showDetails = true,
  onTourComplete,
}) {
  const onTourCompleteRef = useRef(onTourComplete)
  useEffect(() => {
    onTourCompleteRef.current = onTourComplete
  }, [onTourComplete])
  const containerRef = useRef(null)
  const [webglFailed, setWebglFailed] = useState(false)
  const [explodeTarget, setExplodeTarget] = useState(0)
  const [paused, setPaused] = useState(prefersReducedMotion)
  const [speed, setSpeed] = useState(1)
  const [hoveredId, setHoveredId] = useState(null)
  const [tourActive, setTourActive] = useState(() => Boolean(autoTour) && !prefersReducedMotion())
  const [stepIndex, setStepIndex] = useState(() =>
    Boolean(autoTour) && !prefersReducedMotion() ? 0 : meta.modules.length,
  )
  const [inViewport, setInViewport] = useState(false)
  const [zoomPct, setZoomPct] = useState(100)
  const [cameraPreset, setCameraPreset] = useState('iso')
  const [wheelZoomOn, setWheelZoomOn] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [coarse] = useState(isCoarsePointer)

  const modules = meta.modules
  const steps = useMemo(
    () => [...modules, { id: OVERVIEW_STEP_ID, isOverview: true }],
    [modules],
  )
  const totalSteps = steps.length
  const safeStepIndex = Math.min(stepIndex, totalSteps - 1)
  const currentStep = steps[safeStepIndex] || steps[0]
  const isStepOverview = Boolean(currentStep?.isOverview)
  const lockedModuleId = isStepOverview ? null : currentStep.id
  const effectiveHoverId = tourActive ? null : hoveredId
  const activeModuleId = lockedModuleId || effectiveHoverId
  const isFullOverview = isStepOverview && !effectiveHoverId
  const inFinale = tourActive && isStepOverview
  const explodeShown = inFinale ? 1 : explodeTarget
  const shownModule = activeModuleId ? modules.find((m) => m.id === activeModuleId) || null : null
  const displayStepIndex =
    effectiveHoverId && isStepOverview
      ? Math.max(0, modules.findIndex((m) => m.id === effectiveHoverId))
      : safeStepIndex

  const stateRef = useRef({
    explodeTarget: 0,
    explodeCurrent: 0,
    paused,
    speed: 1,
    theme,
    activeModuleId: null,
    tourActive: false,
    tourStepIndex: 0,
    isFullOverview: false,
    finale: false,
    navActive: false,
    cameraPreset: 'iso',
    resetCamera: null,
    zoomBy: null,
    setPreset: null,
    focusModule: null,
  })

  useEffect(() => {
    stateRef.current.explodeTarget = explodeShown
  }, [explodeShown])

  useEffect(() => {
    stateRef.current.paused = paused
  }, [paused])

  useEffect(() => {
    stateRef.current.speed = speed
  }, [speed])

  useEffect(() => {
    stateRef.current.activeModuleId = activeModuleId
  }, [activeModuleId])

  useEffect(() => {
    stateRef.current.tourActive = tourActive
  }, [tourActive])

  useEffect(() => {
    stateRef.current.tourStepIndex = displayStepIndex
  }, [displayStepIndex])

  useEffect(() => {
    stateRef.current.isFullOverview = isFullOverview
  }, [isFullOverview])

  useEffect(() => {
    stateRef.current.cameraPreset = cameraPreset
  }, [cameraPreset])

  // Escape closes expanded cinema mode first, then returns to full overview
  useEffect(() => {
    if (!expanded && !tourActive && isStepOverview) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (expanded) {
          setExpanded(false)
        } else {
          setTourActive(false)
          setStepIndex(modules.length)
          stateRef.current.resetCamera?.({ smooth: true })
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [expanded, tourActive, isStepOverview, modules.length])

  // Lock page scroll while in expanded cinema mode
  useEffect(() => {
    if (!expanded) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [expanded])

  // Automatic camera choreography for active sequential tour (pauses cleanly when offscreen)
  useEffect(() => {
    if (!tourActive || !inViewport) return
    const step = steps[safeStepIndex]
    if (!step) return
    if (step.isOverview) {
      // Cierre del recorrido: flujo completo de cerca, desensamblado y en órbita.
      stateRef.current.startFinale?.()
    } else {
      stateRef.current.focusModule?.(step.id, { fromTour: true })
    }
  }, [tourActive, inViewport, safeStepIndex, steps])

  // Durante el cierre el despiece efectivo es total; al salir (nuevo recorrido
  // o interacción) vuelve solo al valor que tenga el usuario.
  useEffect(() => {
    stateRef.current.finale = inFinale
  }, [inFinale])

  // Sequential tour timer (4.2s per module, 5.2s on full-flow overview, loops cleanly)
  useEffect(() => {
    if (!tourActive || !inViewport || totalSteps < 2) return
    const step = steps[safeStepIndex]
    const holdMs = step?.isOverview ? OVERVIEW_HOLD_MS : MODULE_HOLD_MS
    const timer = setTimeout(() => {
      // Al cerrar la vista general se completó un recorrido entero.
      if (step?.isOverview) onTourCompleteRef.current?.()
      setStepIndex((prev) => (prev + 1) % totalSteps)
    }, holdMs)
    return () => clearTimeout(timer)
  }, [tourActive, inViewport, safeStepIndex, steps, totalSteps])

  // Main WebGL lifecycle
  const sceneApiRef = useRef(null)
  const rigRef = useRef(null)
  const navRef = useRef(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      queueMicrotask(() => setWebglFailed(true))
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    renderer.setClearColor(0x000000, 0)
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.touchAction = stateRef.current.navActive ? 'none' : 'pan-y'
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()

    // Studio IBL via procedural RoomEnvironment (zero HDR files)
    const pmrem = new THREE.PMREMGenerator(renderer)
    const room = new RoomEnvironment()
    const envRT = pmrem.fromScene(room, 0.04)
    scene.environment = envRT.texture
    room.dispose()
    pmrem.dispose()

    // Architectural telephoto perspective camera
    const camCfg = meta.camera || { position: [7.6, 5.4, 7.6], target: [0, 0, 0], fov: 28 }
    const defaultPos = new THREE.Vector3(...camCfg.position)
    const defaultTarget = new THREE.Vector3(...(camCfg.target || [0, 0, 0]))
    const baseDist = Math.max(defaultPos.distanceTo(defaultTarget), 1)
    const minDist = baseDist * 0.35
    const maxDist = baseDist * 1.9

    const initW = Math.max(container.clientWidth, 1)
    const initH = Math.max(container.clientHeight, 1)
    const camera = new THREE.PerspectiveCamera(camCfg.fov || 28, initW / initH, 0.1, 100)
    camera.position.copy(defaultPos)

    // 3-point Swiss studio lighting rig (balanced for close-up clarity)
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2)
    keyLight.position.set(8, 13, 9)
    scene.add(keyLight)

    const fillLight = new THREE.DirectionalLight(0xdce8ff, 0.9)
    fillLight.position.set(-10, 6, 4)
    scene.add(fillLight)

    const rimLight = new THREE.DirectionalLight(0xeef4ff, 1.7)
    rimLight.position.set(-4, 8, -11)
    scene.add(rimLight)

    const hemiLight = new THREE.HemisphereLight(0xf7f7f5, 0x1d1d1f, 0.55)
    scene.add(hemiLight)

    const applyRigTheme = (t) => {
      const dark = t === 'dark'
      scene.environmentIntensity = dark ? 0.56 : 0.82
      keyLight.intensity = dark ? 2.25 : 1.85
      fillLight.intensity = dark ? 0.92 : 0.86
      rimLight.intensity = dark ? 1.75 : 1.05
      hemiLight.groundColor.setHex(dark ? 0x1d1d1f : 0xd4d4d0)
      hemiLight.intensity = dark ? 0.52 : 0.88
    }
    applyRigTheme(stateRef.current.theme)
    rigRef.current = { applyRigTheme }

    // Damped OrbitControls (scroll wheel unblocked when embedded by default)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(defaultTarget)
    controls.enableDamping = true
    controls.dampingFactor = 0.06
    controls.enableZoom = stateRef.current.navActive
    controls.enablePan = stateRef.current.navActive
    controls.minDistance = minDist
    controls.maxDistance = maxDist
    controls.minPolarAngle = 0.15
    controls.maxPolarAngle = Math.PI * 0.485
    controls.rotateSpeed = 0.72
    controls.zoomSpeed = 0.85
    controls.panSpeed = 0.75
    /* Táctil: un dedo gira. Integrado en la página, dos dedos hacen zoom
       (pellizco) y giran; en pantalla completa, zoom y desplazamiento. El
       desplazamiento vertical de un dedo se deja a la página (touch-action). */
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: stateRef.current.navActive ? THREE.TOUCH.DOLLY_PAN : THREE.TOUCH.DOLLY_ROTATE,
    }
    controls.update()

    let isDragging = false
    let lastUserInteraction = 0
    let desiredDistance = null
    let glide = null
    let lastZoomPct = 100

    // Dedos en pantalla: mientras haya alguno, el pellizco puede hacer zoom
    // aunque el zoom con rueda siga bloqueado para no secuestrar el scroll.
    const activeTouches = new Set()

    const setNavigationMode = (active) => {
      controls.enableZoom = active || activeTouches.size > 0
      controls.enablePan = active
      controls.touches.TWO = active ? THREE.TOUCH.DOLLY_PAN : THREE.TOUCH.DOLLY_ROTATE
      renderer.domElement.style.touchAction = active ? 'none' : 'pan-y'
    }

    const handleResize = () => {
      const w = Math.max(container.clientWidth, 1)
      const h = Math.max(container.clientHeight, 1)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
    }

    navRef.current = { setNavigationMode, handleResize }

    controls.addEventListener('start', () => {
      isDragging = true
      glide = null
      desiredDistance = null
      lastUserInteraction = performance.now()
      setCameraPreset(null)
      setTourActive(false)
    })
    controls.addEventListener('end', () => {
      isDragging = false
      lastUserInteraction = performance.now()
    })

    const startGlide = (pos, target, rate = 7.5) => {
      desiredDistance = null
      glide = { pos: pos.clone(), target: target.clone(), rate }
      lastUserInteraction = performance.now()
    }

    const computePresetPosition = (preset) => {
      if (preset === 'front') {
        return new THREE.Vector3(
          defaultTarget.x,
          defaultTarget.y + baseDist * 0.08,
          defaultTarget.z + baseDist * 0.96,
        )
      }
      if (preset === 'top') {
        return new THREE.Vector3(
          defaultTarget.x,
          defaultTarget.y + baseDist * 0.96,
          defaultTarget.z + baseDist * 0.22,
        )
      }
      return defaultPos.clone()
    }

    stateRef.current.setPreset = (preset) => {
      setCameraPreset(preset)
      startGlide(computePresetPosition(preset), defaultTarget, 7.5)
    }

    stateRef.current.resetCamera = (opts) => {
      setCameraPreset('iso')
      startGlide(defaultPos, defaultTarget, opts?.smooth ? 4.2 : 7.5)
    }

    // Centro del modelo ya desensamblado: cada módulo se desplaza su
    // explodeOffset, así que se mide su caja y se traslada ese desplazamiento.
    const explodedCenter = () => {
      const box = new THREE.Box3()
      const part = new THREE.Box3()
      scene.traverse((obj) => {
        const off = obj.userData?.explodeOffset
        if (!off || !obj.userData.homePos) return
        part.setFromObject(obj)
        if (part.isEmpty()) return
        const shift = off.clone().multiplyScalar(1 - stateRef.current.explodeCurrent)
        part.translate(shift)
        box.union(part)
      })
      if (box.isEmpty()) return defaultTarget.clone()
      const c = box.getCenter(new THREE.Vector3())
      // Solo se corrige el eje del flujo (X); la altura se mantiene estable.
      return new THREE.Vector3(c.x, defaultTarget.y, defaultTarget.z)
    }

    stateRef.current.startFinale = () => {
      setCameraPreset('iso')
      const target = explodedCenter()
      const closePos = target.clone().add(defaultPos.clone().sub(defaultTarget).multiplyScalar(FINALE_CLOSE_FACTOR))
      startGlide(closePos, target, 3.2)
    }

    stateRef.current.zoomBy = (factor) => {
      glide = null
      const curDist = camera.position.distanceTo(controls.target)
      const base = desiredDistance ?? curDist
      desiredDistance = Math.min(maxDist, Math.max(minDist, base * factor))
      lastUserInteraction = performance.now()
    }

    // Build scene content from injected factory
    const content = createSceneContent({ THREE, scene, theme: stateRef.current.theme })
    sceneApiRef.current = content

    const defaultDir = defaultPos.clone().sub(defaultTarget).normalize()

    const findModuleId = (obj) => {
      let cur = obj
      while (cur) {
        if (cur.userData && cur.userData.moduleId) return cur.userData.moduleId
        cur = cur.parent
      }
      return null
    }

    const isVisibleInHierarchy = (obj) => {
      let cur = obj
      while (cur) {
        if (!cur.visible) return false
        cur = cur.parent
      }
      return true
    }

    const isFiniteVec3 = (v) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)
    const isFiniteBox = (b) => !b.isEmpty() && isFiniteVec3(b.min) && isFiniteVec3(b.max)

    const tmpBox = new THREE.Box3()
    const tmpSize = new THREE.Vector3()
    const tmpMat = new THREE.Matrix4()
    const tmpPos = new THREE.Vector3()
    const tmpScale = new THREE.Vector3()
    const tmpRight = new THREE.Vector3()
    const tmpUp = new THREE.Vector3()

    stateRef.current.focusModule = (moduleId, opts) => {
      if (!moduleId) return
      scene.updateMatrixWorld(true)
      const box = new THREE.Box3()

      scene.traverse((child) => {
        if (!child.visible) return
        if (child.userData?.isDatumPlane || child.userData?.ignoreFocusBounds) return
        if (findModuleId(child) !== moduleId) return
        if (!isVisibleInHierarchy(child)) return

        // Support explicit local bounds on dynamic assemblies (e.g., animated 3D molecules)
        const fixedBox = child.userData?.focusLocalBox
        if (fixedBox && isFiniteBox(fixedBox)) {
          tmpBox.copy(fixedBox).applyMatrix4(child.matrixWorld)
          if (isFiniteBox(tmpBox)) {
            box.union(tmpBox)
          }
        }

        if (!child.isMesh) return
        const geom = child.geometry
        if (!geom) return
        if (!geom.boundingBox) geom.computeBoundingBox()
        const geomBox = geom.boundingBox
        if (!geomBox || !isFiniteBox(geomBox)) return

        if (child.isInstancedMesh) {
          const count = Math.min(child.count || 0, 2048)
          for (let i = 0; i < count; i++) {
            child.getMatrixAt(i, tmpMat)
            tmpMat.premultiply(child.matrixWorld)
            tmpPos.setFromMatrixPosition(tmpMat)
            if (
              !isFiniteVec3(tmpPos) ||
              Math.abs(tmpPos.x) > 12 ||
              Math.abs(tmpPos.y) > 12 ||
              Math.abs(tmpPos.z) > 12
            ) {
              continue
            }
            tmpScale.setFromMatrixScale(tmpMat)
            if (!isFiniteVec3(tmpScale) || tmpScale.lengthSq() < 1e-8) continue
            tmpBox.copy(geomBox).applyMatrix4(tmpMat)
            if (!isFiniteBox(tmpBox)) continue
            tmpBox.getSize(tmpSize)
            if (tmpSize.x > 10 || tmpSize.y > 10 || tmpSize.z > 10) continue
            box.union(tmpBox)
          }
        } else {
          tmpBox.copy(geomBox).applyMatrix4(child.matrixWorld)
          if (!isFiniteBox(tmpBox)) return
          tmpBox.getSize(tmpSize)
          if (tmpSize.x > 10 || tmpSize.y > 10 || tmpSize.z > 10) return
          box.union(tmpBox)
        }
      })

      if (!isFiniteBox(box)) return
      const center = box.getCenter(new THREE.Vector3())
      const size = box.getSize(new THREE.Vector3())
      if (!isFiniteVec3(center) || !isFiniteVec3(size)) return

      // Clamp center to finite scene bounds [-6, 6]
      center.x = Math.max(-6, Math.min(6, center.x))
      center.y = Math.max(-6, Math.min(6, center.y))
      center.z = Math.max(-6, Math.min(6, center.z))

      let dir
      if (opts?.fromTour) {
        dir = defaultDir.clone()
        const yaw = Math.max(-0.14, Math.min(0.14, (center.x - defaultTarget.x) * 0.025))
        dir.applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw).normalize()
      } else {
        dir = camera.position.clone().sub(controls.target)
        if (!isFiniteVec3(dir) || dir.lengthSq() < 0.0001) {
          dir.copy(defaultDir)
        } else {
          dir.normalize()
        }
      }

      // Frustum-aware Box3 fit across BOTH vertical and horizontal FOV with generous breathing margin
      tmpRight.crossVectors(THREE.Object3D.DEFAULT_UP, dir)
      if (tmpRight.lengthSq() < 1e-5) tmpRight.set(1, 0, 0)
      else tmpRight.normalize()
      tmpUp.crossVectors(dir, tmpRight).normalize()

      const hx = size.x * 0.5
      const hy = size.y * 0.5
      const hz = size.z * 0.5
      const halfW = Math.abs(tmpRight.x) * hx + Math.abs(tmpRight.y) * hy + Math.abs(tmpRight.z) * hz
      const halfH = Math.abs(tmpUp.x) * hx + Math.abs(tmpUp.y) * hy + Math.abs(tmpUp.z) * hz
      const halfD = Math.abs(dir.x) * hx + Math.abs(dir.y) * hy + Math.abs(dir.z) * hz

      const vFovRad = THREE.MathUtils.degToRad(camera.fov || 28)
      const tanHalfV = Math.max(0.05, Math.tan(vFovRad * 0.5))
      const safeAspect = Math.max(0.5, Number.isFinite(camera.aspect) ? camera.aspect : 1.6)
      const tanHalfH = tanHalfV * safeAspect

      const margin = 1.32
      const distForH = (halfH * margin) / tanHalfV + halfD
      const distForW = (halfW * margin) / tanHalfH + halfD
      const fitDist = Math.max(distForH, distForW)

      const minFocusDist = Math.max(controls.minDistance, baseDist * 0.44)
      const maxFocusDist = baseDist * 0.96
      const targetDist = Math.max(minFocusDist, Math.min(maxFocusDist, fitDist))
      const targetPos = center.clone().addScaledVector(dir, targetDist)
      if (!isFiniteVec3(targetPos)) return

      setCameraPreset(null)
      startGlide(targetPos, center, opts?.fromTour ? 4.2 : 6.5)
    }

    // Smart Wheel Zoom: Ctrl/Cmd+Wheel always zooms smoothly; native wheel active when expanded or wheelZoomOn
    const onWheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        glide = null
        setTourActive(false)
        const curDist = camera.position.distanceTo(controls.target)
        const base = desiredDistance ?? curDist
        const clampedDelta = Math.max(-120, Math.min(120, e.deltaY))
        const factor = Math.exp(clampedDelta * 0.0024)
        desiredDistance = Math.min(maxDist, Math.max(minDist, base * factor))
        lastUserInteraction = performance.now()
      } else if (stateRef.current.navActive) {
        glide = null
        desiredDistance = null
        setTourActive(false)
        lastUserInteraction = performance.now()
      }
    }

    // Raycast module picking
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2(-10, -10)
    let pointerDownPos = null

    const pickAtEvent = (e) => {
      const rect = renderer.domElement.getBoundingClientRect()
      if (!rect.width || !rect.height) return null
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(scene.children, true)
      for (const hit of hits) {
        if (hit.object.type === 'LineSegments') continue
        const modId = findModuleId(hit.object)
        if (modId) return modId
      }
      return null
    }

    let lastHover = null
    const onPointerMove = (e) => {
      if (isDragging || e.pointerType !== 'mouse') return
      const modId = pickAtEvent(e)
      if (modId !== lastHover) {
        lastHover = modId
        renderer.domElement.style.cursor = modId ? 'pointer' : 'grab'
        setHoveredId(modId)
      }
    }

    const onPointerLeave = () => {
      if (lastHover !== null) {
        lastHover = null
        setHoveredId(null)
      }
    }

    // Fase de captura: corre antes que OrbitControls, así el pellizco ya
    // encuentra el zoom habilitado al empezar.
    const onTouchStart = (e) => {
      if (e.pointerType !== 'touch') return
      activeTouches.add(e.pointerId)
      controls.enableZoom = true
    }
    const onTouchEnd = (e) => {
      if (e.pointerType !== 'touch') return
      activeTouches.delete(e.pointerId)
      if (activeTouches.size === 0) controls.enableZoom = stateRef.current.navActive
    }

    const onPointerDown = (e) => {
      // Un segundo dedo convierte el gesto en pellizco: ya no es un toque.
      pointerDownPos = activeTouches.size > 1 ? null : { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' }
    }

    // El navegador tomó el gesto (scroll de página): se descarta el toque.
    const onPointerCancel = (e) => {
      pointerDownPos = null
      onTouchEnd(e)
    }

    const onPointerUp = (e) => {
      if (!pointerDownPos) return
      const dx = e.clientX - pointerDownPos.x
      const dy = e.clientY - pointerDownPos.y
      // Un dedo se desplaza más que un ratón al tocar: tolerancia mayor.
      const tapRadius = pointerDownPos.touch ? 12 : 5
      pointerDownPos = null
      if (dx * dx + dy * dy < tapRadius * tapRadius) {
        const modId = pickAtEvent(e)
        setTourActive(false)
        const overviewIdx = meta.modules.length
        if (!modId) {
          setStepIndex(overviewIdx)
        } else {
          const hitIdx = meta.modules.findIndex((m) => m.id === modId)
          if (hitIdx >= 0) {
            setStepIndex((prev) => (prev === hitIdx ? overviewIdx : hitIdx))
          }
        }
      }
    }

    renderer.domElement.style.cursor = 'grab'
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false })
    renderer.domElement.addEventListener('pointermove', onPointerMove)
    renderer.domElement.addEventListener('pointerleave', onPointerLeave)
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointerup', onPointerUp)
    renderer.domElement.addEventListener('pointercancel', onPointerCancel)
    // iOS y Android ignoran touch-action para el zoom de página: con dos dedos
    // sobre el modelo se cancela el gesto nativo y el pellizco solo mueve la cámara.
    const blockNativePinch = (e) => {
      if (e.touches && e.touches.length > 1) e.preventDefault()
    }
    const blockGesture = (e) => e.preventDefault()
    renderer.domElement.addEventListener('touchstart', blockNativePinch, { passive: false })
    renderer.domElement.addEventListener('touchmove', blockNativePinch, { passive: false })
    renderer.domElement.addEventListener('gesturestart', blockGesture, { passive: false })
    renderer.domElement.addEventListener('gesturechange', blockGesture, { passive: false })
    renderer.domElement.addEventListener('pointerdown', onTouchStart, { capture: true })
    renderer.domElement.addEventListener('pointerup', onTouchEnd)

    // ResizeObserver
    handleResize()
    const resizeObs = new ResizeObserver(handleResize)
    resizeObs.observe(container)

    // Offscreen & visibility pause
    let visible = true
    let contextLost = false
    let rafId = 0
    let lastTime = performance.now()
    let elapsed = 0
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const renderFrame = (now) => {
      rafId = 0
      if (!visible || document.hidden || contextLost) return
      rafId = requestAnimationFrame(renderFrame)

      const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.05))
      lastTime = now

      const st = stateRef.current
      // Frame-rate independent exponential damping for exploded view
      const k = 1 - Math.exp(-7.5 * dt)
      st.explodeCurrent += (st.explodeTarget - st.explodeCurrent) * k
      if (Math.abs(st.explodeTarget - st.explodeCurrent) < 0.0005) {
        st.explodeCurrent = st.explodeTarget
      }

      if (!st.paused) {
        elapsed += dt * st.speed
      }

      // Smooth damped camera preset / focus glide
      if (glide) {
        const g = 1 - Math.exp(-(glide.rate || 7.5) * dt)
        camera.position.lerp(glide.pos, g)
        controls.target.lerp(glide.target, g)
        if (
          camera.position.distanceTo(glide.pos) < 0.01 &&
          controls.target.distanceTo(glide.target) < 0.01
        ) {
          camera.position.copy(glide.pos)
          controls.target.copy(glide.target)
          glide = null
        }
      } else if (desiredDistance !== null) {
        // Smooth damped zoom distance transition
        const offset = camera.position.clone().sub(controls.target)
        const curDist = offset.length()
        if (curDist > 0.0001) {
          const z = 1 - Math.exp(-10 * dt)
          const nextDist = curDist + (desiredDistance - curDist) * z
          if (Math.abs(desiredDistance - nextDist) < 0.004) {
            offset.setLength(desiredDistance)
            desiredDistance = null
          } else {
            offset.setLength(nextDist)
          }
          camera.position.copy(controls.target).add(offset)
        } else {
          desiredDistance = null
        }
      } else if (st.finale && !reduceMotion && !st.paused && !isDragging) {
        // Órbita del cierre del recorrido alrededor del flujo completo desensamblado
        const offset = camera.position.clone().sub(controls.target)
        offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, dt * FINALE_ORBIT_RAD_S * st.speed)
        camera.position.copy(controls.target).add(offset)
      } else if (
        // Gentle architectural idle orbit (pauses while dragging, during glides or focused module, in FRONT/TOP views, & 3.5s after interaction)
        !reduceMotion &&
        !st.paused &&
        !isDragging &&
        !st.activeModuleId &&
        st.isFullOverview &&
        st.cameraPreset !== 'front' &&
        st.cameraPreset !== 'top' &&
        now - lastUserInteraction > 3500
      ) {
        const angle = dt * 0.085 * st.speed
        const offset = camera.position.clone().sub(controls.target)
        offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle)
        camera.position.copy(controls.target).add(offset)
      }

      controls.update()

      // Live zoom % telemetry (updates React state only when integer % changes)
      const dist = camera.position.distanceTo(controls.target)
      if (dist > 0.0001) {
        const pct = Math.round((baseDist / dist) * 100)
        if (pct !== lastZoomPct) {
          lastZoomPct = pct
          setZoomPct(pct)
        }
      }

      content.update({
        dt,
        elapsed,
        explode: st.explodeCurrent,
        speed: st.speed,
        paused: st.paused,
        activeModuleId: st.activeModuleId,
        theme: st.theme,
        tourStepIndex: st.tourStepIndex,
        isFullOverview: st.isFullOverview,
      })

      renderer.render(scene, camera)
    }

    const startLoop = () => {
      if (rafId || !visible || document.hidden || contextLost) return
      lastTime = performance.now()
      rafId = requestAnimationFrame(renderFrame)
    }
    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting
        setInViewport(visible)
        if (visible) startLoop()
        else stopLoop()
      },
      { threshold: 0.02 },
    )
    io.observe(container)

    const onVisibility = () => (document.hidden ? stopLoop() : startLoop())
    document.addEventListener('visibilitychange', onVisibility)

    const onContextLost = (e) => {
      e.preventDefault()
      contextLost = true
      stopLoop()
    }
    const onContextRestored = () => {
      contextLost = false
      startLoop()
    }
    renderer.domElement.addEventListener('webglcontextlost', onContextLost)
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored)

    // Render initial frame immediately
    startLoop()

    return () => {
      stopLoop()
      io.disconnect()
      resizeObs.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      renderer.domElement.removeEventListener('wheel', onWheel)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave)
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel)
      renderer.domElement.removeEventListener('touchstart', blockNativePinch)
      renderer.domElement.removeEventListener('touchmove', blockNativePinch)
      renderer.domElement.removeEventListener('gesturestart', blockGesture)
      renderer.domElement.removeEventListener('gesturechange', blockGesture)
      renderer.domElement.removeEventListener('pointerdown', onTouchStart, { capture: true })
      renderer.domElement.removeEventListener('pointerup', onTouchEnd)
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored)
      controls.dispose()
      if (content.dispose) content.dispose()
      disposeSceneResources(scene)
      envRT.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
      sceneApiRef.current = null
      rigRef.current = null
      navRef.current = null
    }
  }, [createSceneContent, meta])

  // Reactive theme update without rebuilding WebGL context
  useEffect(() => {
    stateRef.current.theme = theme
    rigRef.current?.applyRigTheme(theme)
    sceneApiRef.current?.setTheme?.(theme)
  }, [theme])

  // Sync OrbitControls zoom/pan mode with Expanded / Wheel-zoom state + ensure crisp resize on toggle
  useEffect(() => {
    const navActive = expanded || wheelZoomOn
    stateRef.current.navActive = navActive
    navRef.current?.setNavigationMode(navActive)
    const raf = requestAnimationFrame(() => navRef.current?.handleResize())
    return () => cancelAnimationFrame(raf)
  }, [expanded, wheelZoomOn])

  const isDark = theme === 'dark'
  const isExploded = explodeShown > 0.5
  const navActive = expanded || wheelZoomOn

  const toggleExplode = () => {
    setTourActive(false)
    setExplodeTarget(isExploded ? 0 : 1)
  }
  const cycleSpeed = () => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1))
  const goStep = (delta) => {
    setTourActive(false)
    const nextIdx = (safeStepIndex + delta + totalSteps) % totalSteps
    setStepIndex(nextIdx)
    const nextStep = steps[nextIdx]
    if (nextStep?.isOverview) {
      stateRef.current.resetCamera?.({ smooth: true })
    } else if (nextStep) {
      stateRef.current.focusModule?.(nextStep.id, { fromTour: true })
    }
  }
  const selectModule = (id) => {
    setTourActive(false)
    const idx = modules.findIndex((m) => m.id === id)
    if (idx >= 0) {
      setStepIndex(idx)
      stateRef.current.focusModule?.(id, { fromTour: true })
    }
  }
  const selectOverview = () => {
    setTourActive(false)
    setStepIndex(modules.length)
    stateRef.current.resetCamera?.({ smooth: true })
  }
  const toggleTour = () => {
    setTourActive((prev) => {
      if (!prev && isStepOverview) {
        setStepIndex(0)
      }
      return !prev
    })
  }
  const focusActivePiece = () => {
    setTourActive(false)
    if (shownModule) {
      const idx = modules.findIndex((m) => m.id === shownModule.id)
      if (idx >= 0) setStepIndex(idx)
      stateRef.current.focusModule?.(shownModule.id)
    } else {
      stateRef.current.resetCamera?.({ smooth: true })
    }
  }
  const handlePreset = (presetId) => {
    setTourActive(false)
    stateRef.current.setPreset?.(presetId)
  }
  const handleZoom = (factor) => {
    setTourActive(false)
    stateRef.current.zoomBy?.(factor)
  }

  const progressPct = Math.round(((displayStepIndex + 1) / totalSteps) * 100)

  const btnBase = isDark
    ? 'border-white/15 text-white/75 hover:border-white/40 hover:text-white'
    : 'border-[#d2d2d7] text-[#3a3a3d] hover:border-[#1d1d1f] hover:text-[#1d1d1f]'

  return (
    <div
      className={
        expanded
          ? 'fixed inset-0 z-50 flex flex-col bg-black/80 p-3 backdrop-blur-sm sm:p-5'
          : ''
      }
    >
      <div
        className={`relative overflow-hidden border ${
          expanded ? 'flex min-h-0 flex-1 flex-col' : ''
        } ${
          isDark ? 'border-white/12 bg-[#0a0a0a] text-white' : 'border-[#e5e5e5] bg-[#f7f7f5] text-[#1d1d1f]'
        }`}
      >
        {/* Afincore-style 4 Architectural Corner Brackets */}
        <span aria-hidden="true" className={`pointer-events-none absolute top-0 left-0 z-10 h-3.5 w-3.5 border-t border-l ${isDark ? 'border-white/45' : 'border-[#1d1d1f]'}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute top-0 right-0 z-10 h-3.5 w-3.5 border-t border-r ${isDark ? 'border-white/45' : 'border-[#1d1d1f]'}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute bottom-0 left-0 z-10 h-3.5 w-3.5 border-b border-l ${isDark ? 'border-white/45' : 'border-[#1d1d1f]'}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute right-0 bottom-0 z-10 h-3.5 w-3.5 border-r border-b ${isDark ? 'border-white/45' : 'border-[#1d1d1f]'}`} />

        {/* Top Mono Telemetry Bar + Camera Presets + Cinema Expand */}
        <div
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] ${
            isDark ? 'border-white/10 bg-white/[0.02] text-white/65' : 'border-[#e5e5e5] bg-white text-[#6e6e73]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className={`font-semibold ${isDark ? 'text-white' : 'text-[#1d1d1f]'}`}>{meta.index}</span>
            <span className={isDark ? 'text-white/25' : 'text-[#d2d2d7]'}>/</span>
            <span>{meta.domain}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Swiss segmented camera angle presets */}
            <div
              role="group"
              aria-label="Ángulos de cámara"
              className={`inline-flex overflow-hidden rounded-[2px] border ${
                isDark ? 'border-white/15' : 'border-[#d2d2d7]'
              }`}
            >
              {CAMERA_PRESETS.map((p, idx) => {
                const active = cameraPreset === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePreset(p.id)}
                    aria-pressed={active}
                    title={p.title}
                    className={`cursor-pointer px-2 py-0.5 text-[10px] tracking-[0.1em] transition-colors ${
                      idx > 0 ? (isDark ? 'border-l border-white/15' : 'border-l border-[#d2d2d7]') : ''
                    } ${
                      active
                        ? 'bg-[#1a62d6] font-semibold text-white'
                        : isDark
                          ? 'text-white/70 hover:bg-white/5 hover:text-white'
                          : 'text-[#3a3a3d] hover:bg-[#f7f7f5] hover:text-[#1d1d1f]'
                    }`}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>

            <div className="hidden items-center gap-1.5 sm:flex">
              <span className="inline-block size-1.5 bg-[#047857]" />
              <span>{paused ? 'pausado' : `live · ${speed}x`}</span>
            </div>

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-pressed={expanded}
              aria-label={expanded ? 'Salir de pantalla completa' : 'Expandir visor 3D'}
              title={expanded ? 'Cerrar vista expandida (Esc)' : 'Expandir para inspección completa'}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10px] tracking-[0.1em] transition-colors ${
                expanded
                  ? 'border-[#1a62d6] bg-[#1a62d6] text-white'
                  : btnBase
              }`}
            >
              {expanded ? (
                <>
                  <Minimize2 className="size-3" aria-hidden="true" />
                  <span>Cerrar</span>
                </>
              ) : (
                <>
                  <Maximize2 className="size-3" aria-hidden="true" />
                  <span>Expandir</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 3D Canvas Viewport */}
        <div
          className={`relative w-full ${isDark ? 'bg-[#0a0a0a]' : 'bg-[#f7f7f5]'} ${
            expanded ? 'min-h-0 flex-1' : heightClass
          }`}
        >
          {webglFailed ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center font-mono text-xs">
              <p className="uppercase tracking-[0.14em]">Vista WebGL no disponible en este navegador</p>
              <p className="mt-2 max-w-sm opacity-65">{meta.subtitle}</p>
            </div>
          ) : (
            <div ref={containerRef} className="h-full w-full" aria-label={`Modelo 3D interactivo: ${meta.title}`} role="img" />
          )}

          {/* Minimal corner hint (keeps 3D scene clear) */}
          <div
            className={`pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] ${
              isDark ? 'text-white/50' : 'text-[#6e6e73]'
            }`}
          >
            {shownModule ? (
              <span className="border border-[#1a62d6] bg-[#1a62d6] px-1.5 py-0.5 font-semibold text-white">
                {shownModule.code}
              </span>
            ) : isFullOverview && tourActive ? (
              <span className="border border-[#047857] bg-[#047857] px-1.5 py-0.5 font-semibold text-white">
                FLUJO COMPLETO
              </span>
            ) : coarse ? (
              navActive ? (
                'Un dedo rotar · Pellizca zoom · Dos dedos mover'
              ) : (
                'Desliza ↔ rotar · Pellizca zoom · Toca un módulo'
              )
            ) : navActive ? (
              'Arrastra rotar · Rueda zoom · Clic der./Shift mover'
            ) : (
              'Arrastra · Ctrl+Rueda zoom · Expandir para inspección'
            )}
          </div>
        </div>

        {/* Swiss Educational Inspector Panel (between viewport and controls: zero overlap) */}
        <div
          aria-live="polite"
          className={`relative shrink-0 border-t px-4 py-3 ${
            expanded ? 'max-h-[28vh] overflow-y-auto' : ''
          } ${isDark ? 'border-white/10 bg-[#0a0a0a]' : 'border-[#e5e5e5] bg-white'}`}
        >
          {/* Crisp 2px sequential tour progress indicator */}
          <div
            aria-hidden="true"
            className={`absolute top-0 right-0 left-0 h-[2px] ${isDark ? 'bg-white/10' : 'bg-[#e5e5e5]'}`}
          >
            <div
              className={`h-full transition-[width,background-color] duration-500 ease-out ${
                isFullOverview ? 'bg-[#047857]' : 'bg-[#1a62d6]'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
              <span className={isDark ? 'text-white/50' : 'text-[#6e6e73]'}>Recorrido guiado</span>
              <button
                type="button"
                onClick={() => goStep(-1)}
                aria-label="Paso anterior"
                className={`cursor-pointer rounded-[2px] border px-2 py-1 text-[11px] leading-none transition-colors ${btnBase}`}
              >
                ◀
              </button>
              {isFullOverview ? (
                <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#047857] bg-[#047857]/15 px-2 py-0.5 font-semibold text-[#047857]">
                  <span>Flujo completo</span>
                  <span className="tabular-nums opacity-80">
                    {totalSteps}/{totalSteps}
                  </span>
                </span>
              ) : (
                <span className={`min-w-[82px] text-center tabular-nums ${isDark ? 'text-white' : 'text-[#1d1d1f]'}`}>
                  Paso {displayStepIndex + 1} / {totalSteps}
                </span>
              )}
              <button
                type="button"
                onClick={() => goStep(1)}
                aria-label="Paso siguiente"
                className={`cursor-pointer rounded-[2px] border px-2 py-1 text-[11px] leading-none transition-colors ${btnBase}`}
              >
                ▶
              </button>
              <button
                type="button"
                onClick={toggleTour}
                aria-pressed={tourActive}
                className={`cursor-pointer rounded-[2px] border px-2 py-1 transition-colors ${
                  tourActive ? 'border-[#047857] bg-[#047857] text-white' : btnBase
                }`}
              >
                Tour {tourActive ? 'on' : 'off'}
              </button>
              <button
                type="button"
                onClick={focusActivePiece}
                aria-label={
                  shownModule
                    ? `Enfocar cámara en ${shownModule.title}`
                    : 'Mostrar vista completa del flujo'
                }
                title={shownModule ? `Acercar cámara a ${shownModule.code}` : 'Centrar vista completa ISO'}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-[2px] border px-2 py-1 transition-colors ${btnBase}`}
              >
                <Crosshair className="size-3" aria-hidden="true" />
                <span>Enfocar</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {modules.map((mod) => {
                const selected = Boolean(shownModule && shownModule.id === mod.id)
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => selectModule(mod.id)}
                    onMouseEnter={() => setHoveredId(mod.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    aria-pressed={selected}
                    title={mod.title}
                    className={`cursor-pointer rounded-[2px] border px-1.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors ${
                      selected
                        ? 'border-[#1a62d6] bg-[#1a62d6] text-white'
                        : isDark
                          ? 'border-white/15 text-white/70 hover:border-white/40 hover:text-white'
                          : 'border-[#d2d2d7] text-[#3a3a3d] hover:border-[#1d1d1f] hover:text-[#1d1d1f]'
                    }`}
                  >
                    {mod.code}
                  </button>
                )
              })}
              <button
                type="button"
                onClick={selectOverview}
                aria-pressed={isFullOverview}
                title="Vista completa · Flujo integral del sistema"
                className={`cursor-pointer rounded-[2px] border px-1.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors ${
                  isFullOverview
                    ? 'border-[#047857] bg-[#047857] text-white'
                    : isDark
                      ? 'border-white/15 text-white/70 hover:border-white/40 hover:text-white'
                      : 'border-[#d2d2d7] text-[#3a3a3d] hover:border-[#1d1d1f] hover:text-[#1d1d1f]'
                }`}
              >
                TODO
              </button>
            </div>
          </div>

          {showDetails && (
          <div
            className={`mt-3 border-t pt-3 ${
              expanded ? '' : 'min-h-[188px] sm:min-h-[148px]'
            } ${isDark ? 'border-white/10' : 'border-[#e5e5e5]'}`}
          >
            {shownModule ? (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="text-sm font-semibold leading-tight">
                    <span className="mr-2 font-mono text-[11px] tracking-[0.1em] text-[#1a62d6]">{shownModule.code}</span>
                    <span className="mr-2 font-mono text-[11px] text-[#1a62d6]/60">·</span>
                    {shownModule.title}
                  </p>
                  <span className="font-mono text-[11px] tabular-nums tracking-tight text-[#047857]">{shownModule.metric}</span>
                </div>

                <div
                  className={`mt-2.5 grid gap-x-6 gap-y-3 ${shownModule.importance ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
                >
                  <div>
                    <p className={`font-mono text-[10px] uppercase tracking-[0.14em] ${isDark ? 'text-white/45' : 'text-[#6e6e73]'}`}>
                      Qué hace
                    </p>
                    <p className={`mt-1 text-[13px] leading-snug ${isDark ? 'text-white/80' : 'text-[#3a3a3d]'}`}>
                      {shownModule.role}
                    </p>
                  </div>
                  {shownModule.importance && (
                    <div className={`border-l-2 pl-3 ${isDark ? 'border-[#4d8df0]' : 'border-[#1a62d6]'}`}>
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#047857]">
                        Por qué es importante
                      </p>
                      <p className={`mt-1 text-[13px] leading-snug ${isDark ? 'text-white/80' : 'text-[#3a3a3d]'}`}>
                        {shownModule.importance}
                      </p>
                    </div>
                  )}
                </div>

                {shownModule.mechanism && (
                  <p
                    className={`mt-3 inline-block max-w-full overflow-x-auto whitespace-nowrap border px-2 py-1 font-mono text-[11px] ${
                      isDark ? 'border-white/15 bg-white/[0.04] text-white/80' : 'border-[#d2d2d7] bg-[#f7f7f5] text-[#1d1d1f]'
                    }`}
                  >
                    <span className="mr-2 text-[#047857]">ƒ</span>
                    {shownModule.mechanism}
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="text-sm font-semibold leading-tight">
                    <span className="mr-2 font-mono text-[11px] tracking-[0.1em] text-[#047857]">VISTA COMPLETA</span>
                    <span className="mr-2 font-mono text-[11px] text-[#047857]/60">·</span>
                    Flujo integral del sistema
                  </p>
                  <span className="font-mono text-[11px] tabular-nums tracking-tight text-[#047857]">
                    {modules.length} módulos sincronizados
                  </span>
                </div>

                <div
                  className={`mt-2.5 grid gap-x-6 gap-y-3 ${meta.description ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
                >
                  <div>
                    <p className={`font-mono text-[10px] uppercase tracking-[0.14em] ${isDark ? 'text-white/45' : 'text-[#6e6e73]'}`}>
                      Qué hace
                    </p>
                    <p className={`mt-1 text-[13px] leading-snug ${isDark ? 'text-white/80' : 'text-[#3a3a3d]'}`}>
                      {meta.subtitle}
                    </p>
                  </div>
                  {meta.description && (
                    <div className="border-l-2 border-[#047857] pl-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#047857]">
                        Por qué es importante
                      </p>
                      <p className={`mt-1 text-[13px] leading-snug ${isDark ? 'text-white/80' : 'text-[#3a3a3d]'}`}>
                        {meta.description}
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
          )}
        </div>

        {/* Precision Controls Bar */}
        {showControls && (
          <div
            className={`flex shrink-0 flex-wrap items-center justify-between gap-3 border-t px-4 py-3 ${
              isDark ? 'border-white/10 bg-white/[0.02]' : 'border-[#e5e5e5] bg-white'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleExplode}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] border px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] transition-colors ${
                  isExploded
                    ? 'border-[#1a62d6] bg-[#1a62d6] text-white'
                    : isDark
                      ? 'border-white/20 bg-white/5 text-white hover:border-white/45'
                      : 'border-[#d2d2d7] bg-[#f7f7f5] text-[#1d1d1f] hover:border-[#1d1d1f]'
                }`}
              >
                <Layers className="size-3.5" aria-hidden="true" />
                {isExploded ? 'Ensamblar' : 'Despiezar'}
              </button>

              <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em]">
                <span className={isDark ? 'text-white/50' : 'text-[#6e6e73]'}>Explode</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(explodeShown * 100)}
                  onChange={(e) => {
                    setTourActive(false)
                    setExplodeTarget(Number(e.target.value) / 100)
                  }}
                  aria-label={`Nivel de despiece de ${meta.title}`}
                  className="h-1 w-20 cursor-pointer accent-[#1a62d6]"
                />
                <span className="w-8 text-right tabular-nums">{Math.round(explodeShown * 100)}%</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Precision Zoom Controls (- / live % / +) */}
              <div
                role="group"
                aria-label="Controles de zoom"
                className={`inline-flex items-center overflow-hidden rounded-[2px] border ${
                  isDark ? 'border-white/15' : 'border-[#d2d2d7]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleZoom(1.28)}
                  aria-label="Alejar cámara"
                  title="Alejar (−)"
                  className={`inline-flex cursor-pointer items-center justify-center px-2 py-1.5 transition-colors ${
                    isDark
                      ? 'text-white/75 hover:bg-white/5 hover:text-white'
                      : 'text-[#3a3a3d] hover:bg-[#f7f7f5] hover:text-[#1d1d1f]'
                  }`}
                >
                  <ZoomOut className="size-3.5" aria-hidden="true" />
                </button>
                <span
                  aria-label="Nivel de zoom actual"
                  className={`min-w-[44px] border-x px-1.5 py-1 text-center font-mono text-[10px] tabular-nums ${
                    isDark ? 'border-white/15 text-white/85' : 'border-[#d2d2d7] text-[#1d1d1f]'
                  }`}
                >
                  {zoomPct}%
                </span>
                <button
                  type="button"
                  onClick={() => handleZoom(0.78)}
                  aria-label="Acercar cámara"
                  title="Acercar (+)"
                  className={`inline-flex cursor-pointer items-center justify-center px-2 py-1.5 transition-colors ${
                    isDark
                      ? 'text-white/75 hover:bg-white/5 hover:text-white'
                      : 'text-[#3a3a3d] hover:bg-[#f7f7f5] hover:text-[#1d1d1f]'
                  }`}
                >
                  <ZoomIn className="size-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Wheel Zoom & Pan toggle (when embedded). En táctil no aplica: el
                  pellizco ya hace zoom y activarlo atraparía el scroll. */}
              {!expanded && !coarse && (
                <button
                  type="button"
                  onClick={() => setWheelZoomOn((v) => !v)}
                  aria-pressed={wheelZoomOn}
                  title={
                    wheelZoomOn
                      ? 'Zoom con rueda y paneo activos (clic para liberar scroll de página)'
                      : 'Activar zoom directo con rueda y paneo'
                  }
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-[2px] border px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors ${
                    wheelZoomOn ? 'border-[#047857] bg-[#047857] text-white' : btnBase
                  }`}
                >
                  <Mouse className="size-3" aria-hidden="true" />
                  <span>Zoom rueda</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Reanudar flujo' : 'Pausar flujo'}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-[2px] border px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors ${btnBase}`}
              >
                {paused ? <Play className="size-3" /> : <Pause className="size-3" />}
                {paused ? 'Play' : 'Pausa'}
              </button>

              <button
                type="button"
                onClick={cycleSpeed}
                aria-label="Cambiar velocidad de flujo"
                className={`cursor-pointer rounded-[2px] border px-2.5 py-1.5 font-mono text-[11px] tabular-nums transition-colors ${btnBase}`}
              >
                {speed}x
              </button>

              <button
                type="button"
                onClick={() => {
                  setTourActive(false)
                  setStepIndex(modules.length)
                  stateRef.current.resetCamera?.()
                }}
                aria-label="Restablecer vista"
                title="Restablecer vista ISO"
                className={`inline-flex cursor-pointer items-center justify-center rounded-[2px] border p-1.5 transition-colors ${btnBase}`}
              >
                <RotateCcw className="size-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
