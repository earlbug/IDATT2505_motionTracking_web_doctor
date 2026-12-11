<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import SkeletonCanvas from '@/components/SkeletonCanvas.vue'
import type { NormalizedLandmark, Unsubscribe } from '@/models/FrameSource'
import { LiveSource } from '@/models/LiveSource'

const landmarks = ref<readonly NormalizedLandmark[]>([])
const connectionStatus = ref('Connecting to the live pose stream…')
const connectionError = ref('')
const source = new LiveSource()
let unsubscribeFrame: Unsubscribe | undefined
let unsubscribeError: Unsubscribe | undefined
let isUnmounted = false

onMounted(() => {
  unsubscribeFrame = source.onFrame((frame) => {
    landmarks.value = frame.normalizedLandmarks
    connectionStatus.value = 'Live pose data'
    connectionError.value = ''
  })
  unsubscribeError = source.onError((error) => {
    connectionError.value = error.message
    connectionStatus.value = 'Pose stream error'
  })

  void source.start().then(
    () => {
      if (landmarks.value.length === 0) {
        connectionStatus.value = 'Connected; waiting for pose data'
      }
    },
    (error: unknown) => {
      if (!isUnmounted) {
        connectionError.value =
          error instanceof Error ? error.message : 'Could not connect to the pose stream'
        connectionStatus.value = 'Could not connect'
      }
    },
  )
})

onBeforeUnmount(() => {
  isUnmounted = true
  unsubscribeFrame?.()
  unsubscribeError?.()
  source.stop()
})
</script>

<template>
  <main class="motion-view">
    <h1>Live skeleton</h1>
    <p class="status" role="status">{{ connectionStatus }}</p>
    <p v-if="connectionError" class="error" role="alert">{{ connectionError }}</p>
    <SkeletonCanvas :landmarks="landmarks" />
    <p class="hint">Drag to rotate. Scroll to zoom.</p>
  </main>
</template>

<style scoped>
.motion-view {
  min-width: 0;
  width: 100%;
}

.status {
  margin: 0.5rem 0 1rem;
}

.error {
  color: #b91c1c;
}

.hint {
  margin-top: 0.75rem;
  color: #6b7280;
}
</style>
