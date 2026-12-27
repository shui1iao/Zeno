import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { HomeCardNode, NodeStatus } from '../types'
import HomeNodeAlerts from './HomeNodeAlerts'

const render = (...nodes: [string, NodeStatus][]) => renderToStaticMarkup(
  <HomeNodeAlerts nodes={nodes.map(([displayName, status]) => ({ id: displayName, displayName, status }) as HomeCardNode)} />,
)

it('stays empty while every node is online', () => {
  expect(render(['A', 'online'])).toBe('')
})

it('names abnormal nodes, offline first, and counts them past two', () => {
  const two = render(['A', 'warning'], ['B', 'online'], ['Sharon', 'offline'])
  expect(two).toMatch(/is-offline"[^>]*><span title="Sharon">Sharon<\/span>离线.*is-warning"[^>]*><span title="A">A<\/span>异常/)
  expect(two).not.toContain('等 ')
  expect(two.replace(/<!-- -->/g, '')).toContain('2 台异常')
  expect(render(['Sharon', 'offline'])).not.toContain('台')
  const three = render(['A', 'offline'], ['B', 'no_data'], ['C', 'offline'])
  expect(three.match(/<button/g)).toHaveLength(2)
  expect(three.replace(/<!-- -->/g, '')).toContain('等 3 台')
})
