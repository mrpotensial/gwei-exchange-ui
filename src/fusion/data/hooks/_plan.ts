/**
 * `usePlanRunner`: run a `TxPlan` from React. Every write hook (swap, lend, faucet, withdraw, limit) is built on it.
 *
 * STATUS: complete (data-core). Do not fork it per service.
 *
 *   const runner = usePlanRunner((p: SwapPlanParams) => swap.plan(p))
 *   await runner.start(params)        // builds the plan, runs it, updates `runner.state` at each step
 *   runner.state                      // PlanState: steps, counter "1 of 3", slow, outcome
 *   runner.retry()                    // same plan, from the failed step
 *   runner.retry({ params })          // new plan from new params (new quote, new allowance read), runs from its first step
 *   runner.abort(); runner.reset()
 *
 * `start()` while a run is active returns the active run. The UI must also lock its inputs while `isRunning`.
 * `isRunning` is true from the moment `start()` is called (the plan is built first: balance, allowance and quote reads), so
 * "Submit locks the ticket" holds for the whole build too. While a plan builds or runs, the global running-plan store
 * (`state/plans.ts`) locks the wallet switch, New wallet and the network switch.
 * A run that `reset()` replaced is stale: its late updates never touch the new run's state.
 * After every finished run (any outcome except "rejected" before a first transaction) the hook invalidates the queries in
 * `keysToInvalidateAfter(plan.kind)`: balances, positions, orders.
 */
import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useRef, useState } from "react"

import { beginPlan, endPlan, markBalancesChanged } from "../../state/plans"
import { keysToInvalidateAfter } from "../keys"
import { initialPlanState, retryOptions, runPlan, type PlanState, type TxOutcome, type TxPlan } from "../steps"
import { toServiceError, type ServiceError } from "../types"

export interface PlanRunner<P> {
  plan: TxPlan | null
  state: PlanState | null
  outcome: TxOutcome | null
  isRunning: boolean
  /** Set when the plan could not be built (before any transaction). The error is a `ServiceError`. */
  buildError: ServiceError | null
  start(params: P): Promise<TxOutcome | null>
  retry(opts?: { params?: P }): Promise<TxOutcome | null>
  abort(): void
  reset(): void
}

export interface PlanRunnerOptions {
  /** Called once when a run ends, with the outcome. Use it for the toast. */
  onSettled?: (outcome: TxOutcome, plan: TxPlan) => void
  /** Called at every state change. Use it for the progress toast. */
  onUpdate?: (state: PlanState, plan: TxPlan) => void
}

export function usePlanRunner<P>(build: (params: P) => Promise<TxPlan>, options: PlanRunnerOptions = {}): PlanRunner<P> {
  const queryClient = useQueryClient()
  const [plan, setPlan] = useState<TxPlan | null>(null)
  const [state, setState] = useState<PlanState | null>(null)
  const [buildError, setBuildError] = useState<ServiceError | null>(null)
  const [isRunning, setRunning] = useState(false)

  const buildRef = useRef(build)
  buildRef.current = build
  const optionsRef = useRef(options)
  optionsRef.current = options
  const active = useRef<Promise<TxOutcome | null> | null>(null)
  const planRef = useRef<TxPlan | null>(null)
  const stateRef = useRef<PlanState | null>(null)
  const paramsRef = useRef<P | null>(null)
  const controller = useRef<AbortController | null>(null)
  const mounted = useRef(true)
  // Counts runs. `reset()` bumps it, so a run that finishes later knows it is stale and leaves the state alone.
  const generation = useRef(0)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const execute = useCallback(
    async (target: TxPlan, run: Parameters<typeof runPlan>[1], gen: number): Promise<TxOutcome | null> => {
      const current = () => generation.current === gen
      const abort = new AbortController()
      controller.current = abort
      planRef.current = target
      setPlan(target)
      setRunning(true)
      let confirmed = false
      const outcome = await runPlan(target, {
        ...run,
        signal: abort.signal,
        onUpdate: (s) => {
          if (s.steps.some((step) => step.status === "confirmed")) confirmed = true
          if (!current()) return
          stateRef.current = s
          if (mounted.current) setState(s)
          optionsRef.current.onUpdate?.(s, target)
        },
      })
      // The refetch that follows a confirmed transaction reads fresh balances (skips the route's 10 s cache).
      if (confirmed || outcome.kind === "success") markBalancesChanged()
      for (const key of keysToInvalidateAfter(target.kind)) void queryClient.invalidateQueries({ queryKey: key as unknown[] })
      if (current() && mounted.current) setRunning(false)
      // A run that `reset()` replaced is stale: its settle callback must not reach the new run's owner either.
      if (current()) optionsRef.current.onSettled?.(outcome, target)
      return outcome
    },
    [queryClient],
  )

  /** Lock from the first moment: the build reads balances, allowances and the quote before the first step runs. */
  const track = useCallback((task: (gen: number) => Promise<TxOutcome | null>): Promise<TxOutcome | null> => {
    const gen = generation.current
    const lock = beginPlan()
    setRunning(true)
    const run = task(gen).finally(() => {
      endPlan(lock)
      if (active.current === run) active.current = null
    })
    active.current = run
    return run
  }, [])

  const start = useCallback(
    (params: P): Promise<TxOutcome | null> => {
      if (active.current) return active.current
      paramsRef.current = params
      setBuildError(null)
      return track(async (gen) => {
        let built: TxPlan
        try {
          built = await buildRef.current(params)
        } catch (e) {
          if (generation.current === gen && mounted.current) {
            setBuildError(toServiceError(e))
            setRunning(false)
          }
          return null
        }
        // `reset()` ran while the plan was building: do not start it.
        if (generation.current !== gen) return null
        stateRef.current = initialPlanState(built)
        if (mounted.current) setState(stateRef.current)
        return execute(built, {}, gen)
      })
    },
    [execute, track],
  )

  const retry = useCallback(
    (opts?: { params?: P }): Promise<TxOutcome | null> => {
      if (active.current) return active.current
      const previousOutcome = stateRef.current?.outcome
      if (opts?.params !== undefined) return start(opts.params)
      const current = planRef.current
      const last = stateRef.current
      if (!current || !last || !previousOutcome) return Promise.resolve(null)
      return track((gen) => execute(current, retryOptions(previousOutcome, last), gen))
    },
    [execute, start, track],
  )

  const abort = useCallback(() => controller.current?.abort(), [])

  const reset = useCallback(() => {
    generation.current += 1
    controller.current?.abort()
    active.current = null
    planRef.current = null
    stateRef.current = null
    setPlan(null)
    setState(null)
    setBuildError(null)
    setRunning(false)
  }, [])

  return { plan, state, outcome: state?.outcome ?? null, isRunning, buildError, start, retry, abort, reset }
}
