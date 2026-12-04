export function normalizeApiBaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '')
  if (!trimmed) {
    return 'http://localhost:8000/api/v1'
  }
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`
}

export const env = {
  appName: import.meta.env.VITE_APP_NAME || 'PolicyFlow',
  apiBaseUrl: normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL),
  appEnv: import.meta.env.VITE_APP_ENV || import.meta.env.MODE || 'development',
  enableDemoAccounts:
    (import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS ?? 'true').toLowerCase() !== 'false',
} as const
