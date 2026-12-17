import { describe, expect, it, vi } from 'vitest'
import type { LandmarkFrame } from '../FrameSource'
import { FrameStore } from '../FrameStore'

describe('FrameStore', () => {
  it('stores the latest frame and notifies subscribers', () => {
    const store = new FrameStore()
    const listener = vi.fn()
    const firstFrame: LandmarkFrame = { timestamp: 1, normalizedLandmarks: [] }
    const latestFrame: LandmarkFrame = { timestamp: 2, normalizedLandmarks: [] }

    store.subscribe(listener)
    store.setFrame(firstFrame)
    store.setFrame(latestFrame)

    expect(store.get()).toBe(latestFrame)
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('stops notifying after unsubscribe', () => {
    const store = new FrameStore()
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)

    unsubscribe()
    store.setFrame({ timestamp: 1, normalizedLandmarks: [] })

    expect(listener).not.toHaveBeenCalled()
  })
})
