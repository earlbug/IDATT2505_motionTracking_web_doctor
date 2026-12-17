<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  Color,
  BufferAttribute,
  BufferGeometry,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { NormalizedLandmark } from '@/models/FrameSource'
import type { JointAngleIds } from '@/models/jointAngle'
import { POSE_CONNECTIONS } from './skeletonConnections'

const JOINT_COUNT = 33
const POSITION_SCALE = 3

const props = defineProps<{
  landmarks: readonly NormalizedLandmark[]
  angleJointIds: JointAngleIds | null
}>()

const host = ref<HTMLDivElement | null>(null)
let renderer: WebGLRenderer | null = null
let controls: OrbitControls | null = null
let resizeObserver: ResizeObserver | null = null
let jointMesh: InstancedMesh | null = null
let boneLines: LineSegments | null = null
let positionAttribute: BufferAttribute | null = null
let angleMesh: InstancedMesh | null = null
let angleLines: LineSegments | null = null
let anglePositionAttribute: BufferAttribute | null = null
let scene: Scene | null = null
let camera: PerspectiveCamera | null = null
const dummy = new Object3D()
const angleVertices = [new Vector3(), new Vector3(), new Vector3()]

function resize(): void {
  if (host.value === null || renderer === null || camera === null) {
    return
  }
  const { clientWidth, clientHeight } = host.value
  if (clientWidth === 0 || clientHeight === 0) {
    return
  }
  camera.aspect = clientWidth / clientHeight
  camera.updateProjectionMatrix()
  renderer.setSize(clientWidth, clientHeight)
}

function placeJoint(index: number): boolean {
  const landmark = props.landmarks[index]
  if (
    landmark === undefined ||
    !Number.isFinite(landmark.x) ||
    !Number.isFinite(landmark.y) ||
    !Number.isFinite(landmark.z)
  ) {
    return false
  }

  dummy.position.set(
    (landmark.x - 0.5) * POSITION_SCALE,
    (0.5 - landmark.y) * POSITION_SCALE,
    -landmark.z * POSITION_SCALE,
  )
  return true
}

function updateSkeleton(): void {
  if (
    jointMesh === null ||
    boneLines === null ||
    positionAttribute === null ||
    angleMesh === null ||
    angleLines === null ||
    anglePositionAttribute === null
  ) {
    return
  }

  for (let index = 0; index < JOINT_COUNT; index += 1) {
    if (placeJoint(index)) {
      dummy.scale.setScalar(1)
    } else {
      dummy.position.set(0, 0, 0)
      dummy.scale.setScalar(0)
    }
    dummy.updateMatrix()
    jointMesh.setMatrixAt(index, dummy.matrix)
  }
  jointMesh.instanceMatrix.needsUpdate = true

  for (let index = 0; index < POSE_CONNECTIONS.length; index += 1) {
    const [start, end] = POSE_CONNECTIONS[index]!
    const startIsValid = placeJoint(start)
    const startX = startIsValid ? dummy.position.x : 0
    const startY = startIsValid ? dummy.position.y : 0
    const startZ = startIsValid ? dummy.position.z : 0
    const endIsValid = placeJoint(end)
    positionAttribute.setXYZ(
      index * 2,
      startIsValid && endIsValid ? startX : 0,
      startIsValid && endIsValid ? startY : 0,
      startIsValid && endIsValid ? startZ : 0,
    )
    positionAttribute.setXYZ(
      index * 2 + 1,
      startIsValid && endIsValid ? dummy.position.x : 0,
      startIsValid && endIsValid ? dummy.position.y : 0,
      startIsValid && endIsValid ? dummy.position.z : 0,
    )
  }
  positionAttribute.needsUpdate = true

  const angleIsVisible =
    props.angleJointIds !== null &&
    props.angleJointIds.every((id, index) => {
      if (!placeJoint(id)) return false
      angleVertices[index]!.copy(dummy.position)
      return true
    })
  for (let index = 0; index < angleVertices.length; index += 1) {
    dummy.position.copy(angleVertices[index]!)
    dummy.scale.setScalar(angleIsVisible ? 1.5 : 0)
    dummy.updateMatrix()
    angleMesh.setMatrixAt(index, dummy.matrix)
  }
  angleMesh.instanceMatrix.needsUpdate = true
  for (let index = 0; index < 2; index += 1) {
    const start = angleVertices[index]!
    const end = angleVertices[index + 1]!
    anglePositionAttribute.setXYZ(
      index * 2,
      angleIsVisible ? start.x : 0,
      angleIsVisible ? start.y : 0,
      angleIsVisible ? start.z : 0,
    )
    anglePositionAttribute.setXYZ(
      index * 2 + 1,
      angleIsVisible ? end.x : 0,
      angleIsVisible ? end.y : 0,
      angleIsVisible ? end.z : 0,
    )
  }
  anglePositionAttribute.needsUpdate = true
}

onMounted(() => {
  if (host.value === null) {
    return
  }

  scene = new Scene()
  scene.background = new Color('#111827')
  camera = new PerspectiveCamera(45, 1, 0.1, 100)
  camera.position.set(0, 0, 5)

  renderer = new WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  host.value.appendChild(renderer.domElement)

  const jointGeometry = new SphereGeometry(0.035, 12, 8)
  const jointMaterial = new MeshBasicMaterial({ color: '#34d399' })
  jointMesh = new InstancedMesh(jointGeometry, jointMaterial, JOINT_COUNT)
  jointMesh.frustumCulled = false
  scene.add(jointMesh)

  angleMesh = new InstancedMesh(
    new SphereGeometry(0.05, 12, 8),
    new MeshBasicMaterial({ color: '#ffffff' }),
    3,
  )
  angleMesh.setColorAt(0, new Color('#38bdf8'))
  angleMesh.setColorAt(1, new Color('#fb923c'))
  angleMesh.setColorAt(2, new Color('#38bdf8'))
  angleMesh.frustumCulled = false
  scene.add(angleMesh)

  const bonePositions = new Float32Array(POSE_CONNECTIONS.length * 2 * 3)
  positionAttribute = new BufferAttribute(bonePositions, 3)
  const boneGeometry = new BufferGeometry()
  boneGeometry.setAttribute('position', positionAttribute)
  boneLines = new LineSegments(
    boneGeometry,
    new LineBasicMaterial({ color: '#d1d5db' }),
  )
  boneLines.frustumCulled = false
  scene.add(boneLines)

  anglePositionAttribute = new BufferAttribute(new Float32Array(2 * 2 * 3), 3)
  const angleGeometry = new BufferGeometry()
  angleGeometry.setAttribute('position', anglePositionAttribute)
  angleLines = new LineSegments(angleGeometry, new LineBasicMaterial({ color: '#fb923c' }))
  angleLines.frustumCulled = false
  scene.add(angleLines)

  controls = new OrbitControls(camera, renderer.domElement)
  controls.target.set(0, 0, 0)
  controls.enableDamping = true
  resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host.value)
  resize()

  renderer.setAnimationLoop(() => {
    updateSkeleton()
    controls?.update()
    if (scene !== null && camera !== null) {
      renderer?.render(scene, camera)
    }
  })
})

onBeforeUnmount(() => {
  renderer?.setAnimationLoop(null)
  resizeObserver?.disconnect()
  controls?.dispose()
  jointMesh?.geometry.dispose()
  if (jointMesh?.material instanceof MeshBasicMaterial) {
    jointMesh.material.dispose()
  }
  angleMesh?.geometry.dispose()
  if (angleMesh?.material instanceof MeshBasicMaterial) {
    angleMesh.material.dispose()
  }
  boneLines?.geometry.dispose()
  if (boneLines?.material instanceof LineBasicMaterial) {
    boneLines.material.dispose()
  }
  angleLines?.geometry.dispose()
  if (angleLines?.material instanceof LineBasicMaterial) {
    angleLines.material.dispose()
  }
  renderer?.dispose()
  renderer?.domElement.remove()
})

</script>

<template>
  <div ref="host" class="skeleton-canvas" aria-label="3D pose skeleton"></div>
</template>

<style scoped>
.skeleton-canvas {
  width: 100%;
  height: min(68vh, 640px);
  min-height: 360px;
  overflow: hidden;
  border-radius: 0.75rem;
  background: #111827;
}

.skeleton-canvas :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
