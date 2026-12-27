import * as fs from 'fs'
import * as path from 'path'
import { exec } from 'child_process'
import { promisify } from 'util'
import { prisma } from './db'
import { encryptIfPresent, decryptIfPresent } from './encryption'
import { getPakistanTodayStart } from './date-utils'

const execAsync = promisify(exec)

export interface DailyReportConfig {
  enabled: boolean
  recipientEmail: string
  smtpHost: string
  smtpPort: number
  smtpUser: string
  smtpPassEnc: string | null
  sendHourPkt: number // default 23 (11:00 PM PKT)
  lastSentDatePkt?: string | null
}

export interface UserDailyReportRow {
  userId: string
  name: string
  email: string
  totalChannels: number
  deadChannels: number
  addedToday: number
  removedToday: number
  uploadedChannelsToday: number
  totalUploadsToday: number
  campaigns: Array<{ name: string; count: number }>
}

export interface DailyReportPayload {
  reportTitle?: string
  isRange?: boolean
  dateLabel: string
  generatedAtPkt: string
  totals: {
    users: number
    totalChannels: number
    deadChannels: number
    addedToday: number
    removedToday: number
    uploadedChannelsToday: number
    totalUploadsToday: number
  }
  users: UserDailyReportRow[]
}

export interface ReportRangeOptions {
  startDate?: string // YYYY-MM-DD in PKT
  days?: number // number of days starting from startDate
  userId?: string // optional single user ID ('all' or empty = all users)
}

const STORAGE_DIR = process.env.CAMPAIGN_STORAGE_DIR
  ? path.dirname(process.env.CAMPAIGN_STORAGE_DIR)
  : path.join(process.cwd(), 'storage')

function getConfigPath(): string {
  return path.join(STORAGE_DIR, 'daily_report_config.json')
}

export function getDailyReportConfig(): DailyReportConfig {
  const filePath = getConfigPath()
  const defaults: DailyReportConfig = {
    enabled: false,
    recipientEmail: process.env.DAILY_REPORT_EMAIL || '',
    smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
    smtpPort: Number(process.env.SMTP_PORT || 587),
    smtpUser: process.env.SMTP_USER || '',
    smtpPassEnc: process.env.SMTP_PASS ? encryptIfPresent(process.env.SMTP_PASS) : null,
    sendHourPkt: 23,
    lastSentDatePkt: null,
  }
  if (!fs.existsSync(filePath)) return defaults
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    return {
      ...defaults,
      ...raw,
      smtpPort: Number(raw.smtpPort || defaults.smtpPort || 587),
      sendHourPkt: raw.sendHourPkt !== undefined ? Number(raw.sendHourPkt) : 23,
    }
  } catch {
    return defaults
  }
}

export function saveDailyReportConfig(partial: Partial<DailyReportConfig> & { smtpPass?: string }) {
  const current = getDailyReportConfig()
  const next: DailyReportConfig = {
    enabled: partial.enabled !== undefined ? Boolean(partial.enabled) : current.enabled,
    recipientEmail: partial.recipientEmail !== undefined ? partial.recipientEmail.trim() : current.recipientEmail,
    smtpHost: partial.smtpHost !== undefined ? partial.smtpHost.trim() : current.smtpHost,
    smtpPort: partial.smtpPort !== undefined ? Number(partial.smtpPort) || 587 : current.smtpPort,
    smtpUser: partial.smtpUser !== undefined ? partial.smtpUser.trim() : current.smtpUser,
    smtpPassEnc:
      partial.smtpPass && partial.smtpPass.trim() && !partial.smtpPass.includes('••••')
        ? encryptIfPresent(partial.smtpPass.trim())
        : partial.smtpPassEnc !== undefined
          ? partial.smtpPassEnc
          : current.smtpPassEnc,
    sendHourPkt: partial.sendHourPkt !== undefined ? Number(partial.sendHourPkt) : current.sendHourPkt,
    lastSentDatePkt: partial.lastSentDatePkt !== undefined ? partial.lastSentDatePkt : current.lastSentDatePkt,
  }
  fs.mkdirSync(path.dirname(getConfigPath()), { recursive: true })
  fs.writeFileSync(getConfigPath(), JSON.stringify(next, null, 2), 'utf8')
  return next
}

export function getPktDateString(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export async function buildReportData(options?: ReportRangeOptions): Promise<DailyReportPayload> {
  const now = new Date()
  const hasCustomRange = Boolean(options?.startDate && /^\d{4}-\d{2}-\d{2}$/.test(options.startDate))
  const days = hasCustomRange ? Math.max(1, Math.min(365, Number(options?.days) || 30)) : 1

  const rangeStart = hasCustomRange
    ? new Date(`${options!.startDate}T00:00:00+05:00`)
    : getPakistanTodayStart()
  const rangeEnd = new Date(rangeStart.getTime() + days * 24 * 60 * 60 * 1000)

  const startStr = getPktDateString(rangeStart)
  const endStr = getPktDateString(new Date(rangeEnd.getTime() - 1000))
  const dateLabel = hasCustomRange
    ? (days === 1 ? startStr : `${startStr} to ${endStr} (${days} Days)`)
    : startStr

  const generatedAtPkt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(now) + ' PKT'

  const filterUserId = options?.userId && options.userId !== 'all' ? options.userId : undefined

  const users = await prisma.user.findMany({
    where: {
      role: 'user',
      isActive: true,
      ...(filterUserId ? { id: filterUserId } : {}),
    },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      email: true,
    },
  })

  const rows: UserDailyReportRow[] = []

  for (const user of users) {
    const [activeChannels, addedInRange, removedInRange, rangeAutomations] = await Promise.all([
      prisma.channel.findMany({
        where: { userId: user.id, removedAt: null },
        select: {
          id: true,
          extraData: true,
          videoAnalytics: {
            orderBy: { publishedAt: 'desc' },
            take: 10,
            select: { viewCount: true },
          },
        },
      }),
      prisma.channel.count({
        where: { userId: user.id, addedAt: { gte: rangeStart, lt: rangeEnd } },
      }),
      prisma.channel.count({
        where: { userId: user.id, removedAt: { gte: rangeStart, lt: rangeEnd } },
      }),
      prisma.automation.findMany({
        where: {
          userId: user.id,
          OR: [
            { createdAt: { gte: rangeStart, lt: rangeEnd } },
            { updatedAt: { gte: rangeStart, lt: rangeEnd } },
          ],
        },
        select: {
          options: true,
          campaign: { select: { name: true } },
        },
      }),
    ])

    let deadChannels = 0
    for (const ch of activeChannels) {
      const extra = (ch.extraData as Record<string, any>) || {}
      const videos = ch.videoAnalytics || []
      const hasEnoughVideos = videos.length >= 10
      const totalViews = hasEnoughVideos
        ? videos.reduce((acc, v) => acc + Number(v.viewCount || 0), 0)
        : null
      const isDead = extra.isDead === true || (hasEnoughVideos && totalViews !== null && totalViews < 100)
      if (isDead) deadChannels++
    }

    const uploadedChannelIds = new Set<string>()
    const campaignCounts = new Map<string, number>()
    let totalUploadsInRange = 0

    for (const auto of rangeAutomations) {
      const uploads = ((auto.options as Record<string, any>)?.mockVideoUploads || []) as any[]
      const fallbackCampaign = auto.campaign?.name || 'Unknown Campaign'
      for (const u of uploads) {
        if (!u?.youtubeLink) continue
        if (u.uploadedAt) {
          const ts = new Date(u.uploadedAt).getTime()
          if (ts < rangeStart.getTime() || ts >= rangeEnd.getTime()) continue
        }
        totalUploadsInRange++
        if (u.channelId) uploadedChannelIds.add(String(u.channelId))
        const campName = String(u.campaign || fallbackCampaign).trim() || fallbackCampaign
        campaignCounts.set(campName, (campaignCounts.get(campName) || 0) + 1)
      }
    }

    rows.push({
      userId: user.id,
      name: user.name || user.email.split('@')[0],
      email: user.email,
      totalChannels: activeChannels.length,
      deadChannels,
      addedToday: addedInRange,
      removedToday: removedInRange,
      uploadedChannelsToday: uploadedChannelIds.size,
      totalUploadsToday: totalUploadsInRange,
      campaigns: Array.from(campaignCounts.entries()).map(([name, count]) => ({ name, count })),
    })
  }

  const totals = {
    users: rows.length,
    totalChannels: rows.reduce((s, r) => s + r.totalChannels, 0),
    deadChannels: rows.reduce((s, r) => s + r.deadChannels, 0),
    addedToday: rows.reduce((s, r) => s + r.addedToday, 0),
    removedToday: rows.reduce((s, r) => s + r.removedToday, 0),
    uploadedChannelsToday: rows.reduce((s, r) => s + r.uploadedChannelsToday, 0),
    totalUploadsToday: rows.reduce((s, r) => s + r.totalUploadsToday, 0),
  }

  return {
    reportTitle: hasCustomRange
      ? `Creator Hub — User Activity Report (${days} ${days === 1 ? 'Day' : 'Days'})`
      : 'Creator Hub — Daily User Activity Report',
    isRange: hasCustomRange,
    dateLabel,
    generatedAtPkt,
    totals,
    users: rows,
  }
}

export async function buildDailyReportData(): Promise<DailyReportPayload> {
  return buildReportData()
}

export async function generateDailyReportPdf(reportData: DailyReportPayload): Promise<string> {
  const reportsDir = path.join(STORAGE_DIR, 'reports')
  fs.mkdirSync(reportsDir, { recursive: true })
  const safeSlug = reportData.dateLabel.replace(/[^a-zA-Z0-9_-]+/g, '_')
  const jsonPath = path.join(reportsDir, `report_${safeSlug}.json`)
  const pdfPath = path.join(reportsDir, `CreatorHub_Report_${safeSlug}.pdf`)

  fs.writeFileSync(jsonPath, JSON.stringify(reportData, null, 2), 'utf8')

  const pyBin = process.env.PYTHON_PATH || 'python3'
  const scriptPath = path.join(process.cwd(), 'tools', 'generate_daily_report_pdf.py')
  await execAsync(`"${pyBin}" "${scriptPath}" "${jsonPath}" "${pdfPath}"`, { timeout: 60000 })
  return pdfPath
}

export async function sendDailyReportEmail(
  config?: DailyReportConfig,
  rangeOptions?: ReportRangeOptions
): Promise<{ sent: boolean; pdfPath: string; reportData: DailyReportPayload }> {
  const cfg = config || getDailyReportConfig()
  const smtpPass = decryptIfPresent(cfg.smtpPassEnc) || ''

  if (!cfg.recipientEmail || !cfg.smtpUser || !smtpPass) {
    throw new Error('Recipient email, SMTP username, and SMTP password/App Password are required.')
  }

  const reportData = await buildReportData(rangeOptions)
  const pdfPath = await generateDailyReportPdf(reportData)
  const isCustom = Boolean(rangeOptions?.startDate)

  const summaryLines = [
    `${reportData.reportTitle || 'Creator Hub Activity Report'} — ${reportData.dateLabel} (${reportData.generatedAtPkt})`,
    '',
    `Total Users: ${reportData.totals.users}`,
    `Total Channels: ${reportData.totals.totalChannels} (Dead: ${reportData.totals.deadChannels})`,
    `Added: +${reportData.totals.addedToday}`,
    `Removed: -${reportData.totals.removedToday}`,
    `Channels Uploaded: ${reportData.totals.uploadedChannelsToday} (${reportData.totals.totalUploadsToday} total uploads)`,
    '',
    'Per-user breakdown is attached as a PDF.',
  ]

  const reportsDir = path.join(STORAGE_DIR, 'reports')
  const emailJsonPath = path.join(reportsDir, `email_payload_${Date.now()}.json`)
  fs.writeFileSync(
    emailJsonPath,
    JSON.stringify({
      smtpHost: cfg.smtpHost || 'smtp.gmail.com',
      smtpPort: cfg.smtpPort || 587,
      smtpUser: cfg.smtpUser,
      smtpPass,
      recipientEmail: cfg.recipientEmail,
      subject: `Creator Hub ${isCustom ? 'Activity' : 'Daily'} Report (${reportData.dateLabel})`,
      body: summaryLines.join('\n'),
      pdfPath,
    }),
    'utf8'
  )

  try {
    const pyBin = process.env.PYTHON_PATH || 'python3'
    const scriptPath = path.join(process.cwd(), 'tools', 'send_smtp_email.py')
    await execAsync(`"${pyBin}" "${scriptPath}" "${emailJsonPath}"`, { timeout: 60000 })
  } finally {
    try { fs.unlinkSync(emailJsonPath) } catch {}
  }

  if (!isCustom) {
    saveDailyReportConfig({ lastSentDatePkt: reportData.dateLabel })
  }
  return { sent: true, pdfPath, reportData }
}
