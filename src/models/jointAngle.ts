import type { NormalizedLandmark } from './FrameSource'

export type JointAngleIds = readonly [number, number, number]

export function getJointAngle(
  landmarks: readonly NormalizedLandmark[],
  ids: JointAngleIds,
): number | null {
  if (new Set(ids).size !== ids.length) return null

  const first = landmarks[ids[0]]
  const vertex = landmarks[ids[1]]
  const last = landmarks[ids[2]]
  if (first === undefined || vertex === undefined || last === undefined) return null

  const a = [first.x - vertex.x, first.y - vertex.y, first.z - vertex.z]
  const b = [last.x - vertex.x, last.y - vertex.y, last.z - vertex.z]
  const aLength = Math.hypot(...a)
  const bLength = Math.hypot(...b)
  if (!Number.isFinite(aLength) || !Number.isFinite(bLength) || aLength === 0 || bLength === 0) {
    return null
  }

  const cosine = a.reduce((sum, value, index) => sum + value * b[index]!, 0) / (aLength * bLength)
  if (!Number.isFinite(cosine)) return null
  return (Math.acos(Math.max(-1, Math.min(1, cosine))) * 180) / Math.PI
}
