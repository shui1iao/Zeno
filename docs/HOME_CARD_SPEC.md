# Home Card Spec / 首页服务器大卡片规格

首页大卡片是 Zeno 第一优先级展示目标。当前实现已经接入真实 Public API；本规格用于锁定卡片布局和展示语义。

## 首页概览与视图

C 版概览始终汇总全部节点。桌面（≥ 1024px）一行（1024–1199px 有多台异常时，在线与月均一组单独占第一行），按“在线节点与月均消费、上传与累计发送、下载与累计接收”分三组。平板和手机每组上下排列，形成三列两行。手机（≤ 767px）第一行用状态点和在线数 / 总数、上传与下载箭头及速率，不在数量旁显示“在线”；第二行用“月均”“已发”“已收”。桌面保留“在线节点”。有异常或离线节点时，数量旁直接写出节点名和状态（如“Sharon 离线”），离线在前，点击打开对应节点。桌面最多写两台，超过时加“等 N 台”；平板只有一台时写名称，多台时合并为“N 台离线”或“N 台异常”；手机不显示。卡片顺序沿用原规则：在线节点在前，其余在后，组内保持后台顺序。

环形卡片（`card`）、横条卡片（`bars`）和列表（`list`）共用地区筛选和视图选择器，切换视图不重置地区。后台“首页样式”设置 `home_view`，默认 `card`。本机手选保存在浏览器的 `zeno_home_view`，优先于站点默认值。

## 桌面布局

- 服务器卡片网格：桌面端默认三列。
- 卡片之间留足间距，不挤、不像廉价小方块 dashboard。
- 卡片宽度自适应容器。
- 移动端单列，平板可两列。

建议断点：

```text
>= 1024px: 3 columns
768px - 1023px: 2 columns
< 768px: 1 column
```

## 卡片头部

头部只包含：

- OS 图标。
- 国家 / 地区旗帜。
- 服务器显示名。
- 右上角保留单机状态：在线显示绿点和“在线 N 天”，不满一天显示“在线 N 小时”，不满一小时显示“在线 N 分钟”；异常显示“异常 · 在线 N 天”，时长写法相同；离线或 `no_data` 显示“离线”。列表也保留单机状态。

服务器名下不再单独展示 CPU 核心数、内存总量、硬盘总量、到期时间或续费金额；资源容量放在对应的环形或横条指标区，到期与续费信息放到底部指标区。

位置关系：

```text
[Flag] Server Name [OS Icon]         [● 在线 N 天]
```

## 资源区

必须包含：

- CPU 使用率。
- 内存使用率 / 总量。
- 硬盘使用率 / 总量。
- 月流量使用率 / quota。

两种卡片的排列方式：

- 环形卡片：四环横排，上方为图标和名称，环内为百分比，下方为核心数或已用 / 总量，容量共用简写单位。
- 横条卡片：四项纵排，每项先列图标、名称、核心数或已用 / 总量、百分比，下方为 5px 高的通栏进度条。

数字与单位之间留空格。占用不超过 60% 为绿，超过 60% 为橙，超过 90% 为红。月流量按当前计费周期的 `monthly_billable_bytes / monthly_quota_bytes` 计算，不按速度积分。

## 卡片底部与列表

两种卡片底部相同。第一行左侧为“网络”（上传、下载速率），右侧为“账单”（周期金额、到期提示），账单栏右缘贴齐卡片，栏内左对齐。同宽卡片的账单标题位置一致，不随金额或到期提示长短移动。窄卡片按可用宽度收紧网速和账单的字号与间距，上传和下载不换行，金额、周期与到期提示尽量同一行显示。超长账单可换行，不截断；两项账单信息都缺失时显示 `--`。网速数字最多 4 位、宽度固定，速率变化时箭头和数字位置不动。分隔线下为“延迟”（近 12 小时），左侧显示延迟和丢包读数，右侧显示延迟折线；无数据时标题仍靠左，“暂无数据”居中。

桌面列表每台一行，显示“剩余 · 账单”列。手机列表依次为节点和网速、四项资源条、延迟与丢包及历史色带。平板和手机列表隐藏账单列，平板列表还隐藏色带。

不显示到期红点。剩余天数 ≤ 7 天时，仅将卡片的“余 N 天”或桌面列表的“N 天”标红；“已过期”同样标红，“永久”不标红。

续费金额保留后台设置的账单周期，并按首页选择的金额单位换算；首页顶部月均消费与卡片账单金额必须使用同一汇率和币种选择。

## 网络流量信息

卡片和列表的网络区仅显示当前上传、下载速率；本月计费流量在资源区。累计发送和累计接收在首页概览展示，不在卡片底部重复。

## 延迟摘要

卡片和列表取首页目标的 `latency_summary`，显示最新一轮的 `avg_ms` 和近 24 小时平均丢包率 `loss_percent`，不另列目标名称。“近 12 小时”指 `hourly_history` 的小时历史，不是这两个读数的统计窗口。

卡片折线和圆点只表示延迟，在延迟缺失或丢包率为 100% 的小时断开，不补成 0 ms。丢包率达到橙色或红色档的小时在折线下方画短竖线，“丢包”读数前按 12 小时内最严重的一档加同色标记；丢包不改变折线和圆点的颜色。列表用一条 12 格色带综合表示每小时的延迟和丢包情况。无历史时不画折线或色带；读数和历史都没有时，卡片显示“暂无数据”。

## 数据字段草案

```ts
interface HomeCardNode {
  id: string
  displayName: string
  status: 'online' | 'warning' | 'offline' | 'no_data'
  os: 'debian' | 'ubuntu' | 'centos' | 'alpine' | 'linux' | 'unknown'
  countryCode?: string
  subtitle?: string
  cpuCores?: number | null
  uptimeSeconds?: number | null
  expiryLabel?: string
  cpuPercent: number | null
  memoryUsedBytes: number | null
  memoryTotalBytes: number | null
  diskUsedBytes: number | null
  diskTotalBytes: number | null
  netInSpeedBps: number | null
  netOutSpeedBps: number | null
  netInTotalBytes: number | null
  netOutTotalBytes: number | null
  netInLifetimeBytes?: number | null
  netOutLifetimeBytes?: number | null
  billingMode?: string
  monthlyResetDay?: number
  monthlyPeriodStart?: string
  monthlyPeriodEnd?: string
  monthlyBillableBytes: number | null
  monthlyQuotaBytes: number | null
  renewalAmount?: number | null
  renewalCurrency?: string
  billingCycle?: string
  monthlyCostCny?: number | null
  latencySummary?: LatencySummary
}

interface LatencySummary {
  targetId: string
  targetName: string
  medianMs: number | null
  avgMs?: number | null
  lossPercent: number | null
  updatedAt: string
  hourlyHistory?: HourlyLatencyPoint[]
}

interface HourlyLatencyPoint {
  startedAt: string
  latencyMs: number | null
  lossPercent: number | null
}
```
