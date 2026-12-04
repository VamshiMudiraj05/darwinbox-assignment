export interface ApiErrorDetail {
  field?: string | null
  issue: string
  type?: string | null
}

export interface ApiErrorBody {
  code: string
  message: string
  details: ApiErrorDetail[]
  request_id?: string | null
}

export interface ApiErrorEnvelope {
  success: false
  error: ApiErrorBody
}

export interface HealthCheckResponse {
  status: 'healthy' | 'degraded'
  service: string
  version: string
  environment: string
  database: 'connected' | 'disconnected'
  timestamp: string
}
