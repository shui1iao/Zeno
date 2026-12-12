# Home Card Spec / 首页服务器大卡片规格

首页大卡片是 Zeno 第一优先级展示目标。当前实现已经接入真实 Public API；本规格用于锁定卡片布局和展示语义。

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
- 右上角状态圆点与“在线 / 离线”文字；在线为绿色，离线为红色。

服务器名下不再单独展示 CPU 核心数、内存总量、硬盘总量、到期时间或续费金额；资源容量放到对应进度条下方，到期与续费信息放到底部指标区。

位置关系：

```text
[Flag] Server Name [OS Icon]         [● 在线]
```

## 资源条

必须包含：

- CPU 使用率。
- 内存使用率 / 总量。
- 硬盘使用率 / 总量。
- 月流量使用率 / quota。

四条进度条分两行等宽排列：第一行 CPU 和内存，第二行存储和流量。每项上方为图标和资源名称，百分比右对齐；7px 进度条下方显示核心数、容量或流量已用 / 总量。数字与单位之间留空格。占用不超过 60% 为绿，超过 60% 为橙，超过 90% 为红。月流量按当前计费周期的 `billable_bytes / quota_bytes` 计算，不按速度积分。

## 卡片底部与列表

卡片底部六项分三行：剩余与账单、上传与下载、延迟与丢包率。行间有细横线，左右两项之间有短竖线。延迟和丢包率各有一条 12 小时色带，无数据时不伪造读数。

手机列表按节点和网速、四项资源条、延迟与丢包及历史色带的顺序排列。桌面列表保持每台一行。

续费金额保留后台设置的账单周期，并按首页选择的金额单位换算；首页顶部月均消费与卡片账单金额必须使用同一汇率和币种选择。

## 网络流量信息

必须展示：

- 当前下载速度。
- 当前上传速度。
- 总接收流量。
- 总发送流量。
- 本月计费流量。

展示层级：速度优先，总量次之。

## 延迟摘要

每张卡片需要展示当前选中的延迟目标摘要：

- target 名称。
- 最新 median 或 avg latency。
- loss percent。
- 状态颜色。

如果没有数据：显示 `No data`，不能伪造 0ms。

## 数据字段草案

```ts
interface HomeCardNode {
  id: string
  displayName: string
  status: 'online' | 'warning' | 'offline' | 'no_data'
  os: 'debian' | 'ubuntu' | 'centos' | 'alpine' | 'linux' | 'unknown'
  countryCode?: string
  subtitle?: string
  cpuPercent: number | null
  memoryUsedBytes: number | null
  memoryTotalBytes: number | null
  diskUsedBytes: number | null
  diskTotalBytes: number | null
  netInSpeedBps: number | null
  netOutSpeedBps: number | null
  netInTotalBytes: number | null
  netOutTotalBytes: number | null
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
  avgMs: number | null
  lossPercent: number | null
  updatedAt: string
}
```
