import { describe, expect, it } from 'vitest'
import { getJointAngle } from '../jointAngle'

describe('getJointAngle', () => {
  it('measures a right angle in 3D', () => {
    expect(
      getJointAngle(
        [
          { x: 1, y: 0, z: 0 },
          { x: 0, y: 0, z: 0 },
          { x: 0, y: 1, z: 0 },
        ],
        [0, 1, 2],
      ),
    ).toBeCloseTo(90)
  })

  it('returns null when a point is missing or overlaps the joint', () => {
    expect(getJointAngle([], [0, 1, 2])).toBeNull()
    expect(
      getJointAngle(
        [
          { x: 1, y: 0, z: 0 },
          { x: 0, y: 0, z: 0 },
        ],
        [0, 1, 0],
      ),
    ).toBeNull()
    expect(
      getJointAngle(
        [
          { x: 0, y: 0, z: 0 },
          { x: 0, y: 0, z: 0 },
          { x: 1, y: 0, z: 0 },
        ],
        [0, 1, 2],
      ),
    ).toBeNull()
  })
})
