import { describe, expect, it, vi } from 'vitest'
import { LiveSource } from '../LiveSource'

class MockWebSocket {
  readyState: number = WebSocket.CONNECTING
  onopen: ((event: Event) => void) | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null
  closed = false

  close(): void {
    this.closed = true
    this.readyState = WebSocket.CLOSED
  }

  open(): void {
    this.readyState = WebSocket.OPEN
    this.onopen?.(new Event('open'))
  }

  receive(data: unknown): void {
    this.onmessage?.({ data } as MessageEvent)
  }
}

describe('LiveSource', () => {
  it('connects to the doctor URL and emits normalized and optional world landmarks', async () => {
    const socket = new MockWebSocket()
    const getDoctorWebSocketUrl = vi.fn().mockResolvedValue('ws://doctor.example/session')
    const source = new LiveSource(getDoctorWebSocketUrl, () => socket)
    const onFrame = vi.fn()

    source.onFrame(onFrame)

    const start = source.start()
    await Promise.resolve()
    expect(getDoctorWebSocketUrl).toHaveBeenCalledOnce()
    socket.open()
    await start

    socket.receive(
      JSON.stringify({
        timestamp: 123,
        normalizedLandmarks: [{ x: 0.1, y: 0.2, z: 0.3, visibility: 0.9 }],
        worldLandmarks: [{ x: 1, y: 2, z: 3 }],
      }),
    )

    expect(onFrame).toHaveBeenCalledWith({
      timestamp: 123,
      normalizedLandmarks: [{ x: 0.1, y: 0.2, z: 0.3, visibility: 0.9 }],
      worldLandmarks: [{ x: 1, y: 2, z: 3 }],
    })

    source.stop()
    expect(socket.closed).toBe(true)
  })

  it('reports malformed landmark messages without emitting a frame', async () => {
    const socket = new MockWebSocket()
    const source = new LiveSource(
      async () => 'ws://doctor.example/session',
      () => socket,
    )
    const onFrame = vi.fn()
    const onError = vi.fn()

    source.onFrame(onFrame)
    source.onError(onError)

    const start = source.start()
    await Promise.resolve()
    socket.open()
    await start
    socket.receive(JSON.stringify({ normalizedLandmarks: [{ x: 0, y: Number.NaN, z: 0 }] }))

    expect(onFrame).not.toHaveBeenCalled()
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('invalid coordinates') }),
    )
    source.stop()
  })
})
