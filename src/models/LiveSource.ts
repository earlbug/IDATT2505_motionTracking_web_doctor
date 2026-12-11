import type { FrameSource, LandmarkFrame, Unsubscribe } from './FrameSource'
import { useSessionStore } from '@/stores/session'

interface LiveWebSocket {
  readyState: number
  onopen: ((event: Event) => void) | null
  onmessage: ((event: MessageEvent) => void) | null
  onerror: ((event: Event) => void) | null
  onclose: ((event: CloseEvent) => void) | null
  close(): void
}

type WebSocketFactory = (url: string) => LiveWebSocket
type DoctorWebSocketUrlProvider = () => Promise<string>

export class LiveSource implements FrameSource {
  private socket: LiveWebSocket | null = null
  private startPromise: Promise<void> | null = null
  private cancelStart: (() => void) | null = null
  private cancelSocketConnect: (() => void) | null = null
  private generation = 0
  private readonly frameListeners = new Set<(frame: LandmarkFrame) => void>()
  private readonly errorListeners = new Set<(error: Error) => void>()

  constructor(
    private readonly getDoctorWebSocketUrl: DoctorWebSocketUrlProvider = () =>
      useSessionStore().getDoctorWebSocketUrl(),
    private readonly createWebSocket: WebSocketFactory = (url) => new WebSocket(url),
  ) {}

  start(): Promise<void> {
    if (this.socket?.readyState === WebSocket.OPEN) {
      return Promise.resolve()
    }

    if (this.startPromise !== null) {
      return this.startPromise
    }

    const generation = this.generation
    let rejectCancellation: (error: Error) => void = () => {}
    const cancelled = new Promise<void>((_resolve, reject) => {
      rejectCancellation = reject
    })
    const connection = Promise.race([this.connect(generation), cancelled])
    this.startPromise = connection

    const cancelStart = () => rejectCancellation(new Error('Live source connection was stopped'))
    this.cancelStart = cancelStart

    void connection.then(
      () => this.clearStart(connection, cancelStart),
      () => this.clearStart(connection, cancelStart),
    )

    return connection
  }

  stop(): void {
    this.generation += 1

    const socket = this.socket
    const cancelSocketConnect = this.cancelSocketConnect
    this.cancelSocketConnect = null
    cancelSocketConnect?.()

    this.socket = null
    const cancelStart = this.cancelStart
    this.cancelStart = null
    this.startPromise = null
    cancelStart?.()

    if (socket !== null && socket.readyState < WebSocket.CLOSING) {
      socket.close()
    }
  }

  onFrame(listener: (frame: LandmarkFrame) => void): Unsubscribe {
    this.frameListeners.add(listener)
    return () => this.frameListeners.delete(listener)
  }

  onError(listener: (error: Error) => void): Unsubscribe {
    this.errorListeners.add(listener)
    return () => this.errorListeners.delete(listener)
  }

  private async connect(generation: number): Promise<void> {
    const url = await this.getDoctorWebSocketUrl()
    if (generation !== this.generation) {
      throw new Error('Live source connection was stopped')
    }

    const socket = this.createWebSocket(url)
    this.socket = socket

    await new Promise<void>((resolve, reject) => {
      let opened = false

      const cancelSocketConnect = () => {
        if (opened || this.socket !== socket) {
          return
        }
        this.socket = null
        socket.onopen = null
        socket.onmessage = null
        socket.onerror = null
        socket.onclose = null
        reject(new Error('Live source connection was stopped'))
      }
      this.cancelSocketConnect = cancelSocketConnect

      socket.onopen = () => {
        if (this.socket !== socket) {
          return
        }
        opened = true
        if (this.cancelSocketConnect === cancelSocketConnect) {
          this.cancelSocketConnect = null
        }
        resolve()
      }

      socket.onmessage = (event) => {
        if (this.socket !== socket) {
          return
        }

        let frame: LandmarkFrame
        try {
          frame = parseFrame(event.data)
        } catch (error) {
          this.emitError(toError(error))
          return
        }

        for (const listener of this.frameListeners) {
          listener(frame)
        }
      }

      socket.onerror = () => {
        if (this.socket !== socket) {
          return
        }
        const error = new Error('Live source WebSocket encountered an error')
        this.emitError(error)
        if (!opened) {
          this.socket = null
          if (this.cancelSocketConnect === cancelSocketConnect) {
            this.cancelSocketConnect = null
          }
          socket.onopen = null
          socket.onmessage = null
          socket.onerror = null
          socket.onclose = null
          socket.close()
          reject(error)
        }
      }

      socket.onclose = (event) => {
        if (this.socket !== socket) {
          return
        }
        this.socket = null
        if (this.cancelSocketConnect === cancelSocketConnect) {
          this.cancelSocketConnect = null
        }
        const error = new Error(
          `Live source WebSocket closed before connection was established (code ${event.code})`,
        )
        if (!opened) {
          reject(error)
        } else {
          this.emitError(new Error(`Live source WebSocket closed (code ${event.code})`))
        }
      }
    })
  }

  private clearStart(connection: Promise<void>, cancelStart: () => void): void {
    if (this.startPromise === connection) {
      this.startPromise = null
    }
    if (this.cancelStart === cancelStart) {
      this.cancelStart = null
    }
  }

  private emitError(error: Error): void {
    for (const listener of this.errorListeners) {
      listener(error)
    }
  }
}

function parseFrame(data: unknown): LandmarkFrame {
  if (typeof data !== 'string') {
    throw new Error('Live source expected a text WebSocket message')
  }

  let payload: unknown
  try {
    payload = JSON.parse(data)
  } catch {
    throw new Error('Live source received invalid JSON')
  }

  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new Error('Live source received an invalid landmark frame')
  }

  const record = payload as Record<string, unknown>
  const normalizedLandmarks = parseLandmarks(record.normalizedLandmarks, 'normalizedLandmarks')
  const worldLandmarks =
    record.worldLandmarks === undefined
      ? undefined
      : parseLandmarks(record.worldLandmarks, 'worldLandmarks')

  if (record.timestamp !== undefined && !isFiniteNumber(record.timestamp)) {
    throw new Error('Live source frame timestamp must be a finite number')
  }

  return {
    timestamp: record.timestamp === undefined ? Date.now() : record.timestamp,
    normalizedLandmarks,
    ...(worldLandmarks === undefined ? {} : { worldLandmarks }),
  }
}

function parseLandmarks(value: unknown, field: string): LandmarkFrame['normalizedLandmarks'] {
  if (!Array.isArray(value)) {
    throw new Error(`Live source frame ${field} must be an array`)
  }

  return value.map((landmark, index) => {
    if (typeof landmark !== 'object' || landmark === null || Array.isArray(landmark)) {
      throw new Error(`Live source frame ${field}[${index}] must be a landmark object`)
    }

    const record = landmark as Record<string, unknown>
    if (
      !isFiniteNumber(record.x) ||
      !isFiniteNumber(record.y) ||
      !isFiniteNumber(record.z) ||
      (record.visibility !== undefined && !isFiniteNumber(record.visibility)) ||
      (record.presence !== undefined && !isFiniteNumber(record.presence))
    ) {
      throw new Error(`Live source frame ${field}[${index}] has invalid coordinates or confidence`)
    }

    return {
      x: record.x,
      y: record.y,
      z: record.z,
      ...(record.visibility === undefined ? {} : { visibility: record.visibility }),
      ...(record.presence === undefined ? {} : { presence: record.presence }),
    }
  })
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error('Live source received an invalid frame')
}
