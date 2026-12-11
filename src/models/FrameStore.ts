import type { LandmarkFrame, Unsubscribe } from './FrameSource'

/**
 *
 */
export class FrameStore {
  private currentFrame: LandmarkFrame | null = null
  private readonly listeners = new Set<() => void>()

  get(): LandmarkFrame | null {
    return this.currentFrame
  }

  setFrame(frame: LandmarkFrame): void {
    this.currentFrame = frame
    for (const listener of this.listeners) {
      listener()
    }
  }

  subscribe(listener: () => void): Unsubscribe {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
}
