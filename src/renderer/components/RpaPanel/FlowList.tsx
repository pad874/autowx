import type { RpaFlow } from '@shared/types'

interface FlowListProps {
  flows: RpaFlow[]
  currentStatus: string
}

export default function FlowList({ flows, currentStatus }: FlowListProps) {
  return (
    <div className="flow-list">
      {flows.map((flow) => (
        <div key={flow.id} className={`flow-item ${flow.id} ${currentStatus}`}>
          <span className="flow-name">{flow.name}</span>
          <span className={`flow-status ${flow.status}`}>{flow.status}</span>
        </div>
      ))}
    </div>
  )
}
