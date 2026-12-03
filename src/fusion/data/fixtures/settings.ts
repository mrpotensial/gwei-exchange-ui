/**
 * Settings fixtures. Mock mode only. Live mode never reads this file.
 * Boards: G-Presets and G-Settings. Presets: Balanced 0.5% / 0.001 / 5 / auto on, Fast 1% / 0.01 / 8 / auto on, Careful 0.1% / 0 / 3 / auto off.
 * The preset values themselves are `DEFAULT_PRESETS` in contracts/settings.ts.
 */

/** Scenario `fees`: "Recommended fee" and "Max fee" with numbers, on every preset. */
export const SETTINGS_FEES = { recommendedFee: "0.0021", maxFee: "0.0042" } as const
