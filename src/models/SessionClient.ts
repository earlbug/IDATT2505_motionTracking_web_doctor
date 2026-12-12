export interface Session {
  sessionId: string
  patientWebSocketUrl: string
  doctorWebSocketUrl: string
}

const SESSIONS_URL = 'http://localhost:8080/api/sessions'

export class SessionClient {
  async createSession(): Promise<Session> {
    const response = await fetch(SESSIONS_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to create session: ${response.status} ${response.statusText}`)
    }

    const result: unknown = await response.json()
    if (
      typeof result !== 'object' ||
      result === null ||
      !('sessionId' in result) ||
      typeof result.sessionId !== 'string' ||
      !('patientWebSocketUrl' in result) ||
      typeof result.patientWebSocketUrl !== 'string' ||
      !('doctorWebSocketUrl' in result) ||
      typeof result.doctorWebSocketUrl !== 'string'
    ) {
      throw new Error('Invalid session response from server')
    }

    return {
      sessionId: result.sessionId,
      patientWebSocketUrl: result.patientWebSocketUrl,
      doctorWebSocketUrl: result.doctorWebSocketUrl,
    }
  }
}
