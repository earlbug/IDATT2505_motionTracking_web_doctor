import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SessionClient } from '../SessionClient'

const fetchMock = vi.fn<typeof fetch>()

describe('SessionClient', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('creates a session and returns the server session details', async () => {
    const session = {
      sessionId: 'session-123',
      patientWebSocketUrl: 'ws://patient.example/session',
      doctorWebSocketUrl: 'ws://doctor.example/session',
    }
    fetchMock.mockResolvedValue(new Response(JSON.stringify(session)))

    await expect(new SessionClient().createSession()).resolves.toEqual(session)

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('http://localhost:8080/api/sessions', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    })
  })

  it('throws when the server responds with an HTTP error', async () => {
    fetchMock.mockResolvedValue(
      new Response('', { status: 503, statusText: 'Service Unavailable' }),
    )

    await expect(new SessionClient().createSession()).rejects.toThrow(
      'Failed to create session: 503 Service Unavailable',
    )
  })

  it.each([
    ['null response', null],
    ['array response', []],
    ['missing URL', { sessionId: 'session-123', patientWebSocketUrl: 'ws://patient.example' }],
    [
      'non-string session ID',
      {
        sessionId: 123,
        patientWebSocketUrl: 'ws://patient.example',
        doctorWebSocketUrl: 'ws://doctor.example',
      },
    ],
  ])('rejects an invalid %s', async (_description, body) => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body)))

    await expect(new SessionClient().createSession()).rejects.toThrow(
      'Invalid session response from server',
    )
  })
})
