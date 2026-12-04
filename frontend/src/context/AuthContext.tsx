import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { AuthContext, type AuthContextValue } from '@/context/auth-context'
import { clearAccessToken, getAccessToken, setAccessToken } from '@/lib/auth-storage'
import {
  currentUserQueryKey,
  fetchCurrentUser,
  loginWithCredentials,
} from '@/services/auth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [token, setToken] = useState<string | null>(() => getAccessToken())

  const {
    data: userData,
    isLoading: isUserLoading,
    isError,
  } = useQuery({
    queryKey: currentUserQueryKey,
    queryFn: async () => {
      try {
        return await fetchCurrentUser()
      } catch (err) {
        clearAccessToken()
        setToken(null)
        throw err
      }
    },
    enabled: Boolean(token),
    retry: false,
  })

  const loginMutation = useMutation({
    mutationFn: loginWithCredentials,
    onSuccess: (response) => {
      setAccessToken(response.access_token)
      setToken(response.access_token)
      queryClient.setQueryData(currentUserQueryKey, response.user)
    },
  })

  const logout = useCallback(() => {
    clearAccessToken()
    setToken(null)
    queryClient.removeQueries({ queryKey: ['auth'] })
    queryClient.removeQueries({ queryKey: ['users'] })
  }, [queryClient])

  const value = useMemo<AuthContextValue>(() => {
    const resolvedUser = token && !isError ? (userData ?? null) : null
    return {
      user: resolvedUser,
      token,
      isAuthenticated: Boolean(token && resolvedUser),
      isLoading: Boolean(token && isUserLoading),
      login: loginMutation.mutateAsync,
      logout,
      isLoggingIn: loginMutation.isPending,
    }
  }, [
    token,
    isError,
    userData,
    isUserLoading,
    loginMutation.mutateAsync,
    loginMutation.isPending,
    logout,
  ])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
