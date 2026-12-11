import type { FrameSource, LandmarkFrame, Unsubscribe } from './FrameSource'

/**
 * Passes source frames through to viewers.
 *
 * Keep recording attached to the original source so recordings remain raw if
 * viewing-time processing is added here later.
 */
export class PipelineHost implements FrameSource {
  private readonly frameListeners = new Set<(frame: LandmarkFrame) => void>()
  private readonly errorListeners = new Set<(error: Error) => void>()
  private sourceUnsubscribers: Unsubscribe[] = []

  constructor(private readonly source: FrameSource) {}

  async start(): Promise<void> {
    this.connectSource()
    try {
      await this.source.start()
    } catch (error) {
      this.disconnectSource()
      throw error
    }
  }

  stop(): void {
    this.disconnectSource()
    this.source.stop()
  }

  onFrame(listener: (frame: LandmarkFrame) => void): Unsubscribe {
    this.frameListeners.add(listener)
    return () => this.frameListeners.delete(listener)
  }

  onError(listener: (error: Error) => void): Unsubscribe {
    this.errorListeners.add(listener)
    return () => this.errorListeners.delete(listener)
  }

  private connectSource(): void {
    if (this.sourceUnsubscribers.length > 0) {
      return
    }

    this.sourceUnsubscribers = [
      this.source.onFrame((frame) => {
        for (const listener of this.frameListeners) {
          listener(frame)
        }
      }),
      this.source.onError((error) => {
        for (const listener of this.errorListeners) {
          listener(error)
        }
      }),
    ]
  }

  private disconnectSource(): void {
    for (const unsubscribe of this.sourceUnsubscribers) {
      unsubscribe()
    }
    this.sourceUnsubscribers = []
  }
}
