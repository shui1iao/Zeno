import { memo } from 'react'
import type { HomeCardNode } from '../types'
import { nodeStatusLabels, nodeVisualStatus } from './ServerCard'

function sameStatusMatrix(left?: ReadonlyArray<HomeCardNode>, right?: ReadonlyArray<HomeCardNode>): boolean {
  if (left === right) return true
  if (!left || !right || left.length !== right.length) return false
  return left.every((node, index) => node.id === right[index].id && node.status === right[index].status && node.displayName === right[index].displayName)
}

/** One cell per abnormal node in display order (red offline, orange warning);
    each opens the node. When every node is online the count says it all. */
const HomeStatusMatrix = memo(function HomeStatusMatrix({ nodes, onOpenNode }: { nodes: ReadonlyArray<HomeCardNode>; onOpenNode?: (nodeId: string) => void }) {
  const abnormal = nodes.filter((node) => nodeVisualStatus(node.status) !== 'online')
  if (abnormal.length === 0) return null
  return (
    <span className="home-summary__matrix" role="group" aria-label="异常节点">
      {abnormal.map((node) => {
        const status = nodeVisualStatus(node.status)
        const label = `${node.displayName} · ${nodeStatusLabels[status]}`
        return (
          <button
            key={node.id}
            type="button"
            className={status === 'online' ? undefined : `is-${status}`}
            title={label}
            aria-label={label}
            onClick={() => onOpenNode?.(node.id)}
          />
        )
      })}
    </span>
  )
}, (prev, next) => prev.onOpenNode === next.onOpenNode && sameStatusMatrix(prev.nodes, next.nodes))

export default HomeStatusMatrix
