export interface NormalizedLandmark {
  x: number
  y: number
  z: number
  visibility?: number
  presence?: number
}

export interface WorldLandmark {
  x: number
  y: number
  z: number
  visibility?: number
  presence?: number
}

export interface LandmarkFrame {
  timestamp: number
  normalizedLandmarks: readonly NormalizedLandmark[]
  worldLandmarks?: readonly WorldLandmark[]
}

export type Unsubscribe = () => void

export interface FrameSource {
  start(): Promise<void>
  stop(): void
  onFrame(listener: (frame: LandmarkFrame) => void): Unsubscribe
  onError(listener: (error: Error) => void): Unsubscribe
}
