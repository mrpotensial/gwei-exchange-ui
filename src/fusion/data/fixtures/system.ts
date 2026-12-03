/**
 * System fixtures. Mock mode only. Live mode never reads this file.
 * Boards: N-Global-Connection (live, reconnecting, offline), N-Global-PWA, N-Global-PWA-iOS-Mobile, N-Global-Update.
 */

/** Scenario `reconnecting`: "Reconnecting" with the attempt. */
export const MOCK_RECONNECT_ATTEMPT = 3
export const MOCK_MAX_ATTEMPTS = 10

/** Gas price in gwei, and the fee rows that the presets dialog shows. Same numbers as the boards: 0.0021 MON, 0.0042 MON. */
export const MOCK_GAS = { gasPrice: "52", recommendedFee: "0.0021", maxFee: "0.0042" } as const

/** Scenario `update`: how long "Update" takes before the card closes (`upd: updating`). */
export const MOCK_UPDATE_MS = 1_500

export const MOCK_VERSION = "2.0.0-mock"
