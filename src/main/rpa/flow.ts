import type { RpaFlow } from '../../shared/types'

export const BUILTIN_FLOWS: RpaFlow[] = [
  {
    id: 'flow-capture-5',
    name: '识别前 5 个对话',
    status: 'idle',
    logs: [],
    actions: [
      { type: 'screenshot', params: { target: 'session_list', count: 5 } },
      { type: 'ocr', params: { target: 'session_list', count: 5 } },
    ],
  },
]

export function getFlowById(flowId: string): RpaFlow | undefined {
  return BUILTIN_FLOWS.find((flow) => flow.id === flowId)
}
