import { describe, expect, it, vi } from 'vitest'
import type { FrameSource, LandmarkFrame } from '../FrameSource'
import { PipelineHost } from '../PipelineHost'

function createSource() {
  const frameListeners = new Set<(frame: LandmarkFrame) => void>()
  const errorListeners = new Set<(error: Error) => void>()
  const source: FrameSource = {
    start: vi.fn(),
    stop: vi.fn(),
    onFrame: vi.fn((listener) => {
      frameListeners.add(listener)
      return () => frameListeners.delete(listener)
    }),
    onError: vi.fn((listener) => {
      errorListeners.add(listener)
      return () => errorListeners.delete(listener)
    }),
  }

  return {
    source,
    emitFrame: (frame: LandmarkFrame) => {
      for (const listener of frameListeners) {
        listener(frame)
      }
    },
    emitError: (error: Error) => {
      for (const listener of errorListeners) {
        listener(error)
      }
    },
  }
}

describe('PipelineHost', () => {
  it('passes frames through unchanged', async () => {
    const { source, emitFrame } = createSource()
    const host = new PipelineHost(source)
    const listener = vi.fn()
    const frame: LandmarkFrame = {
      timestamp: 1,
      normalizedLandmarks: [{ x: 0.1, y: 0.2, z: 0.3 }],
    }
    host.onFrame(listener)

    await host.start()
    emitFrame(frame)

    expect(listener).toHaveBeenCalledExactlyOnceWith(frame)
    expect(listener.mock.calls[0]?.[0]).toBe(frame)
  })

  it('forwards errors and detaches from the source when stopped', async () => {
    const { source, emitFrame, emitError } = createSource()
    const host = new PipelineHost(source)
    const frameListener = vi.fn()
    const errorListener = vi.fn()
    const frame: LandmarkFrame = { timestamp: 1, normalizedLandmarks: [] }
    const error = new Error('source failed')
    host.onFrame(frameListener)
    host.onError(errorListener)

    await host.start()
    emitError(error)
    host.stop()
    emitFrame(frame)

    expect(errorListener).toHaveBeenCalledExactlyOnceWith(error)
    expect(frameListener).not.toHaveBeenCalled()
    expect(source.stop).toHaveBeenCalledOnce()
  })

  it('detaches from the source when startup fails', async () => {
    const { source, emitFrame } = createSource()
    const startError = new Error('could not start')
    vi.mocked(source.start).mockRejectedValue(startError)
    const host = new PipelineHost(source)
    const listener = vi.fn()
    host.onFrame(listener)

    await expect(host.start()).rejects.toBe(startError)
    emitFrame({ timestamp: 1, normalizedLandmarks: [] })

    expect(listener).not.toHaveBeenCalled()
  })
})
