export const env = {
  appName: import.meta.env.VITE_APP_NAME || 'PolicyFlow',
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/+$/, ''),
  appEnv: import.meta.env.VITE_APP_ENV || import.meta.env.MODE || 'development',
  enableDemoAccounts:
    (import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS ?? 'true').toLowerCase() !== 'false',
} as const
