<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import SkeletonCanvas from '@/components/SkeletonCanvas.vue'
import type { NormalizedLandmark, Unsubscribe } from '@/models/FrameSource'
import { getJointAngle, type JointAngleIds } from '@/models/jointAngle'
import { LiveSource } from '@/models/LiveSource'
import { useSessionStore } from '@/stores/session'

const landmarks = ref<readonly NormalizedLandmark[]>([])
const angleIds = ref<[number | string, number | string, number | string]>([11, 13, 15])
const selectedAngleIds = computed<JointAngleIds | null>(() => {
  const [first, joint, last] = angleIds.value
  return isJointId(first) && isJointId(joint) && isJointId(last) ? [first, joint, last] : null
})
const angle = computed(() =>
  selectedAngleIds.value === null ? null : getJointAngle(landmarks.value, selectedAngleIds.value),
)
const connectionStatus = ref('Connecting to the live pose stream…')
const connectionError = ref('')
const patientLink = ref<string | null>(null)
const patientLinkError = ref('')
const copyError = ref('')
const panelVisible = ref(true)
const source = new LiveSource()
const sessionStore = useSessionStore()
let unsubscribeFrame: Unsubscribe | undefined
let unsubscribeError: Unsubscribe | undefined
let isUnmounted = false

function isJointId(value: number | string): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 33
}

async function copyPatientLink() {
  if (!patientLink.value) return

  try {
    await navigator.clipboard.writeText(patientLink.value)
    copyError.value = ''
  } catch (error) {
    copyError.value = error instanceof Error ? error.message : 'Could not copy the patient link'
  }
}

onMounted(() => {
  void sessionStore.getPatientWebSocketUrl().then(
    (url) => {
      patientLink.value = url
      patientLinkError.value = ''
    },
    (error: unknown) => {
      patientLinkError.value =
        error instanceof Error ? error.message : 'Could not get the patient link'
    },
  )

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
  <div class="motion-layout">
    <aside v-if="panelVisible" class="panel" aria-label="Doctor connection and patient link">
      <button type="button" aria-controls="connection-panel" @click="panelVisible = false">
        Hide panel
      </button>
      <div id="connection-panel">
        <h2>Joint angle</h2>
        <p>Enter three landmark IDs (0–32). The middle ID is the joint.</p>
        <div class="joint-inputs">
          <label v-for="(label, index) in ['Point 1', 'Joint', 'Point 2']" :key="label">
            {{ label }}
            <input
              v-model.number="angleIds[index]"
              type="number"
              min="0"
              max="32"
              step="1"
              :aria-label="`${label} landmark ID`"
            />
          </label>
        </div>
        <p class="angle-result" role="status">
          {{ angle === null ? 'Angle unavailable' : `${angle.toFixed(1)}°` }}
        </p>
        <h2>Doctor connection</h2>
        <p role="status">{{ connectionStatus }}</p>
        <p v-if="connectionError" class="error" role="alert">{{ connectionError }}</p>
        <h2>Patient link</h2>
        <input
          class="link-field"
          type="text"
          readonly
          aria-label="Patient link"
          :value="patientLink || 'Waiting for patient link…'"
          :disabled="!patientLink"
        />
        <button type="button" :disabled="!patientLink" @click="copyPatientLink">
          Copy link
        </button>
        <p v-if="patientLinkError" class="error" role="alert">{{ patientLinkError }}</p>
        <p v-if="copyError" class="error" role="alert">{{ copyError }}</p>
      </div>
    </aside>
    <button v-else type="button" aria-controls="connection-panel" @click="panelVisible = true">
      Show panel
    </button>
    <main class="motion-view">
      <h1>Live skeleton</h1>
      <SkeletonCanvas :landmarks="landmarks" :angle-joint-ids="selectedAngleIds" />
      <p class="hint">Drag to rotate. Scroll to zoom.</p>
    </main>
  </div>
</template>

<style scoped>
.motion-layout {
  display: flex;
  gap: 1rem;
}

.panel {
  width: 18rem;
  flex: 0 0 18rem;
}

.motion-view {
  min-width: 0;
  flex: 1;
}

.error {
  color: #b91c1c;
}

.link-field {
  width: 100%;
}

.joint-inputs {
  display: flex;
  gap: 0.5rem;
}

.joint-inputs label {
  min-width: 0;
  flex: 1;
}

.joint-inputs input {
  box-sizing: border-box;
  width: 100%;
}

.angle-result {
  font-size: 1.5rem;
  font-weight: 700;
}

.hint {
  margin-top: 0.75rem;
  color: #6b7280;
}
</style>
