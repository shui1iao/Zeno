import { memo } from 'react'
import type { HomeCardNode } from '../types'
import { nodeStatusLabels, nodeVisualStatus } from './ServerCard'

const MAX_NAMED = 2

function sameNodeStatuses(left: ReadonlyArray<HomeCardNode>, right: ReadonlyArray<HomeCardNode>): boolean {
  if (left === right) return true
  if (left.length !== right.length) return false
  return left.every((node, index) => node.id === right[index].id && node.status === right[index].status && node.displayName === right[index].displayName)
}

/** Names the nodes that need attention ("Sharon 离线"), offline first; each opens its
    node. Below 1024px there is room for one name, so several become a single count.
    When every node is online the count says it all. */
const HomeNodeAlerts = memo(function HomeNodeAlerts({ nodes, onOpenNode }: { nodes: ReadonlyArray<HomeCardNode>; onOpenNode?: (nodeId: string) => void }) {
  const offline = nodes.filter(node => nodeVisualStatus(node.status) === 'offline')
  const abnormal = [...offline, ...nodes.filter(node => nodeVisualStatus(node.status) === 'warning')]
  if (abnormal.length === 0) return null
  return (
    <span className="home-summary__alerts" role="group" aria-label="异常节点">
      {abnormal.slice(0, MAX_NAMED).map(node => {
        const status = nodeVisualStatus(node.status)
        return (
          <button key={node.id} type="button" className={`z-pill home-summary__alert is-${status}`} onClick={() => onOpenNode?.(node.id)}>
            <span title={node.displayName}>{node.displayName}</span>{nodeStatusLabels[status]}
          </button>
        )
      })}
      {abnormal.length > MAX_NAMED && <span>等 {abnormal.length} 台</span>}
      {abnormal.length > 1 && (
        <span className={`home-summary__alert-total is-${offline.length > 0 ? 'offline' : 'warning'}`}>
          {abnormal.length} 台{nodeStatusLabels[offline.length === abnormal.length ? 'offline' : 'warning']}
        </span>
      )}
    </span>
  )
}, (prev, next) => prev.onOpenNode === next.onOpenNode && sameNodeStatuses(prev.nodes, next.nodes))

export default HomeNodeAlerts
