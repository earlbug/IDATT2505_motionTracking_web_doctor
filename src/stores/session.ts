import { ref } from 'vue'
import { defineStore } from 'pinia'
import { SessionClient, type Session } from '@/models/SessionClient'

export const useSessionStore = defineStore('session', () => {
  const sessionId = ref<string | null>(null)
  const patientWebSocketUrl = ref<string | null>(null)
  const doctorWebSocketUrl = ref<string | null>(null)
  const sessionClient = new SessionClient()
  let sessionRequest: Promise<Session> | null = null

  async function createSession(): Promise<Session> {
    const newSession = await sessionClient.createSession()
    sessionId.value = newSession.sessionId
    patientWebSocketUrl.value = newSession.patientWebSocketUrl
    doctorWebSocketUrl.value = newSession.doctorWebSocketUrl
    return newSession
  }

  async function ensureSession(): Promise<Session> {
    if (
      sessionId.value !== null &&
      patientWebSocketUrl.value !== null &&
      doctorWebSocketUrl.value !== null
    ) {
      return {
        sessionId: sessionId.value,
        patientWebSocketUrl: patientWebSocketUrl.value,
        doctorWebSocketUrl: doctorWebSocketUrl.value,
      }
    }

    if (sessionRequest === null) {
      sessionRequest = createSession()
    }

    try {
      return await sessionRequest
    } finally {
      sessionRequest = null
    }
  }

  async function getSessionId(): Promise<string> {
    return (await ensureSession()).sessionId
  }

  async function getPatientWebSocketUrl(): Promise<string> {
    return (await ensureSession()).patientWebSocketUrl
  }

  async function getDoctorWebSocketUrl(): Promise<string> {
    return (await ensureSession()).doctorWebSocketUrl
  }

  return {
    sessionId,
    patientWebSocketUrl,
    doctorWebSocketUrl,
    createSession,
    ensureSession,
    getSessionId,
    getPatientWebSocketUrl,
    getDoctorWebSocketUrl,
  }
})