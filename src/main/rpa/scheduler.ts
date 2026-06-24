import type { RpaFlow, RpaLog } from '../../shared/types'
import { executeAction, type RpaContext } from './actions'
import { getFlowById } from './flow'

type SchedulerState = 'idle' | 'running' | 'stopping' | 'error' | 'completed'

let status: SchedulerState = 'idle'
let activeFlow: RpaFlow | null = null
let stopRequested = false
const logs: RpaLog[] = []

function appendLog(log: Omit<RpaLog, 'timestamp'>): void {
  logs.push({ timestamp: Date.now(), ...log })
}

export async function runFlow(flowId: string): Promise<void> {
  if (status === 'running') {
    throw new Error('已有 RPA 流程正在运行')
  }

  const flow = getFlowById(flowId)
  if (!flow) {
    throw new Error(`未找到 RPA 流程: ${flowId}`)
  }

  activeFlow = { ...flow, status: 'running', logs: [] }
  status = 'running'
  stopRequested = false
  logs.length = 0

  const context: RpaContext = {
    screenshots: new Map(),
    variables: {},
  }

  appendLog({ action: 'flow:start', result: { flowId } })

  try {
    for (const action of activeFlow.actions) {
      if (stopRequested) {
        appendLog({ action: 'flow:stop', result: { flowId } })
        status = 'idle'
        activeFlow.status = 'idle'
        return
      }

      appendLog({ action: action.type, result: { status: 'started', params: action.params } })
      const result = await executeAction(action, context)
      appendLog({ action: action.type, result })
    }

    activeFlow.status = 'completed'
    activeFlow.logs = [...logs]
    status = 'completed'
    appendLog({ action: 'flow:complete', result: { flowId } })
  } catch (error) {
    status = 'error'
    if (activeFlow) activeFlow.status = 'error'
    appendLog({
      action: 'flow:error',
      error: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}

export async function handleRpaRun(flowId: string): Promise<void> {
  await runFlow(flowId)
}

export async function handleRpaStop(): Promise<void> {
  if (status === 'running') {
    stopRequested = true
    status = 'stopping'
  }
}

export async function handleRpaStatus(): Promise<string> {
  return status
}

export function getRpaLogs(): RpaLog[] {
  return [...logs]
}
