import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Session } from '@/models/SessionClient'
import { useSessionStore } from '../session'

const { createSessionMock } = vi.hoisted(() => ({
  createSessionMock: vi.fn(),
}))

vi.mock('@/models/SessionClient', () => ({
  SessionClient: class {
    createSession = createSessionMock
  },
}))

const session: Session = {
  sessionId: 'session-123',
  patientWebSocketUrl: 'ws://patient.example/session',
  doctorWebSocketUrl: 'ws://doctor.example/session',
}

describe('session store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    createSessionMock.mockReset()
  })

  it('shares an in-flight session request and caches the result', async () => {
    let resolveSession!: (value: Session) => void
    createSessionMock.mockReturnValue(
      new Promise<Session>((resolve) => {
        resolveSession = resolve
      }),
    )
    const store = useSessionStore()

    const firstRequest = store.ensureSession()
    const secondRequest = store.ensureSession()
    expect(createSessionMock).toHaveBeenCalledOnce()

    resolveSession(session)
    await expect(Promise.all([firstRequest, secondRequest])).resolves.toEqual([session, session])
    await expect(store.ensureSession()).resolves.toEqual(session)
    await expect(store.getSessionId()).resolves.toBe(session.sessionId)
    await expect(store.getPatientWebSocketUrl()).resolves.toBe(session.patientWebSocketUrl)
    await expect(store.getDoctorWebSocketUrl()).resolves.toBe(session.doctorWebSocketUrl)
    expect(createSessionMock).toHaveBeenCalledOnce()
  })

  it('allows a new session request after creation fails', async () => {
    const error = new Error('session service unavailable')
    createSessionMock.mockRejectedValueOnce(error).mockResolvedValueOnce(session)
    const store = useSessionStore()

    await expect(store.ensureSession()).rejects.toBe(error)
    await expect(store.ensureSession()).resolves.toEqual(session)
    expect(createSessionMock).toHaveBeenCalledTimes(2)
  })
})