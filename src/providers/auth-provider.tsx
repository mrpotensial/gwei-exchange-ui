"use client"

import { createContext, ReactNode, useContext, useReducer, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import userStore from "@/stores/userStore"
import { googleLogout } from "@react-oauth/google"
import { setStorageValue, StorageKeys } from "@turnkey/sdk-browser"
import { useTurnkey } from "@turnkey/sdk-react"

import { Email, ReadOnlySession, User } from "@/types/turnkey"
import { saveAccount } from "@/lib/saved-accounts"

export const loginResponseToUser = (loginResponse: {
  organizationId: string
  organizationName: string
  userId: string
  username: string
  session?: string
  sessionExpiry?: string
}): User => {
  const subOrganization = {
    organizationId: loginResponse.organizationId,
    organizationName: loginResponse.organizationName,
  }

  let readOnlySession: ReadOnlySession | undefined
  if (loginResponse.session) {
    readOnlySession = {
      session: loginResponse.session,
      sessionExpiry: Number(loginResponse.sessionExpiry),
    }
  }

  return {
    userId: loginResponse.userId,
    username: loginResponse.username,
    organization: subOrganization,
    readOnlySession,
  }
}

type AuthActionType =
  | { type: "PASSKEY"; payload: User }
  | { type: "INIT_EMAIL_AUTH" }
  | { type: "COMPLETE_EMAIL_AUTH"; payload: User }
  | { type: "EMAIL_RECOVERY"; payload: User }
  | { type: "WALLET_AUTH"; payload: User }
  | { type: "OAUTH"; payload: User }
  | { type: "LOADING"; payload: boolean }
  | { type: "ERROR"; payload: string }

interface AuthState {
  loading: boolean
  error: string
  user: User | null
}

const initialState: AuthState = {
  loading: false,
  error: "",
  user: null,
}

function authReducer(state: AuthState, action: AuthActionType): AuthState {
  switch (action.type) {
    case "LOADING":
      return { ...state, loading: action.payload }
    case "ERROR":
      return { ...state, error: action.payload, loading: false }
    case "INIT_EMAIL_AUTH":
      return { ...state, loading: false, error: "" }
    case "COMPLETE_EMAIL_AUTH":
      return { ...state, user: action.payload, loading: false, error: "" }
    case "PASSKEY":
    case "EMAIL_RECOVERY":
    case "WALLET_AUTH":
    case "OAUTH":
      return { ...state, user: action.payload, loading: false, error: "" }
    default:
      return state
  }
}

const AuthContext = createContext<{
  state: AuthState
  initEmailLogin: (email: Email) => Promise<void>
  completeEmailAuth: (params: {
    userEmail: string
    continueWith: string
    credentialBundle: string
  }) => Promise<void>
  loginWithPasskey: (email?: Email) => Promise<void>
  loginWithUsername: (username: string) => Promise<void>
  logout: () => Promise<void>
}>({
  state: initialState,
  initEmailLogin: async () => {},
  completeEmailAuth: async () => {},
  loginWithPasskey: async () => {},
  loginWithUsername: async () => {},
  logout: async () => {},
})

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [state, dispatch] = useReducer(authReducer, initialState)
  const router = useRouter()
  // ✅ v5.x: Use sdk-react for all operations
  const { turnkey, indexedDbClient, passkeyClient } = useTurnkey()

  // Email sign-in used a server action holding the parent-org API key with no auth
  // (docs/security/2026-10-07-turnkey-server-actions.md). It never completed on the
  // client either; Login v2 replaces it with Turnkey email OTP through the auth proxy.
  const initEmailLogin = async (_email: Email) => {
    dispatch({
      type: "ERROR",
      payload: "Email sign-in is not available. Continue with Google or Apple.",
    })
  }

  const completeEmailAuth = async ({
    userEmail,
    continueWith,
    credentialBundle,
  }: {
    userEmail: string
    continueWith: string
    credentialBundle: string
  }) => {
    if (userEmail && continueWith === "email" && credentialBundle) {
      dispatch({ type: "LOADING", payload: true })

      try {
        // ✅ v5.x: In the new SDK, the credentialBundle is the OTP code
        // The email auth flow is different - you need to verify OTP and get a session
        // This requires server-side action updates to handle v5.x flow

        // For now, throwing an error to indicate this needs server-side refactor
        throw new Error(
          "Email auth flow needs server-side refactor for v5.x. " +
          "Please use passkey or OAuth login for now."
        )

        // The v5.x pattern would be:
        // 1. Call server action to verify OTP and get session
        // 2. Login with session: await indexedDbClient?.loginWithSession(session)
        // 3. Set user state

      } catch (error: any) {
        dispatch({ type: "ERROR", payload: error.message })
      } finally {
        dispatch({ type: "LOADING", payload: false })
      }
    }
  }

  const loginWithUsername = async (username: string) => {
    dispatch({ type: "LOADING", payload: true })
    try {
      if (!passkeyClient) {
        throw new Error("Passkey sign-in is not available. Continue with Google or Apple.")
      }

      // ✅ v5.x: passkeyClient.login() works the same
      const loginResponse = await passkeyClient?.login()

      if (loginResponse?.organizationId) {
        const userObj = loginResponseToUser(loginResponse)
        dispatch({
          type: "PASSKEY",
          payload: userObj,
        })
        userStore.setUser({
          userId: userObj.userId,
          username: userObj.username,
        })
        // Save account to localStorage for future logins
        const dummyEmail = `${username}@gwei.exchange` as Email
        saveAccount(dummyEmail, userObj.username)
        router.push("/market")
      }
    } catch (error: any) {
      dispatch({ type: "ERROR", payload: error.message })
      throw error
    } finally {
      dispatch({ type: "LOADING", payload: false })
    }
  }


  const loginWithPasskey = async (email?: Email) => {
    dispatch({ type: "LOADING", payload: true })
    try {
      if (!email) {
        throw new Error("Email is required for passkey login")
      }

      if (!passkeyClient) {
        throw new Error("Passkey sign-in is not available. Continue with Google or Apple.")
      }

      // ✅ v5.x: passkeyClient.login() works the same
      const loginResponse = await passkeyClient?.login()
      if (loginResponse?.organizationId) {
        const userObj = loginResponseToUser(loginResponse)
        dispatch({
          type: "PASSKEY",
          payload: userObj,
        })
        userStore.setUser({
          userId: userObj.userId,
          username: userObj.username,
          email: email,
        })
        // Save account to localStorage for future logins
        saveAccount(email, userObj.username)
        router.push("/market")
      }
    } catch (error: any) {
      dispatch({ type: "ERROR", payload: error.message })
      throw error
    } finally {
      dispatch({ type: "LOADING", payload: false })
    }
  }

  const logout = async () => {
    try {
      // ✅ v5.x: Use turnkey.logout() instead of logoutUser()
      await turnkey?.logout()
    } catch (error) {
      // Ignore "no active session" errors - user might already be logged out
      console.log("Logout error (can be ignored):", error)
    }
    // ✅ v5.x: Clear indexedDb storage
    await indexedDbClient?.clear()
    googleLogout()
    userStore.logout()
    router.push("/")
  }

  return (
    <AuthContext.Provider
      value={{
        state,
        initEmailLogin,
        completeEmailAuth,
        loginWithPasskey,
        loginWithUsername,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
