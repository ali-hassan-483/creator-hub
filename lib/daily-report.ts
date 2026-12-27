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
  provider: 'brevo' | 'resend' | 'smtp'
  recipientEmail: string
  apiKeyEnc: string | null
  senderEmail: string
  smtpHost: string
  smtpPort: number
  smtpUser: string
  smtpPassEnc: string | null
  sendHourPkt: number // default 23 (11:00 PM PKT)
  lastSentDatePkt?: string | null
}

export interface DailyBreakdownRow {
  date: string
  totalChannels: number
  added: number
  removed: number
  uploadedChannels: number
  uploadedVideos: number
  uploadPct: number
  earning: number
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
  uploadPct: number
  earning: number
  averagePct: number
  campaigns: Array<{ name: string; count: number }>
  dailyBreakdown?: DailyBreakdownRow[]
}

export interface DailyReportPayload {
  reportTitle?: string
  isRange?: boolean
  days?: number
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
    averagePct: number
    totalEarnings: number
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
    provider: 'brevo',
    recipientEmail: process.env.DAILY_REPORT_EMAIL || '',
    apiKeyEnc: null,
    senderEmail: process.env.SMTP_USER || '',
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
      provider: raw.provider || (raw.smtpPassEnc ? 'smtp' : 'brevo'),
      smtpPort: Number(raw.smtpPort || defaults.smtpPort || 587),
      sendHourPkt: raw.sendHourPkt !== undefined ? Number(raw.sendHourPkt) : 23,
    }
  } catch {
    return defaults
  }
}

export function saveDailyReportConfig(partial: Partial<DailyReportConfig> & { smtpPass?: string; apiKey?: string }) {
  const current = getDailyReportConfig()
  const next: DailyReportConfig = {
    enabled: partial.enabled !== undefined ? Boolean(partial.enabled) : current.enabled,
    provider: partial.provider || current.provider || 'brevo',
    recipientEmail: partial.recipientEmail !== undefined ? partial.recipientEmail.trim() : current.recipientEmail,
    apiKeyEnc:
      partial.apiKey && partial.apiKey.trim() && !partial.apiKey.includes('••••')
        ? encryptIfPresent(partial.apiKey.trim())
        : partial.apiKeyEnc !== undefined
          ? partial.apiKeyEnc
          : current.apiKeyEnc,
    senderEmail: partial.senderEmail !== undefined ? partial.senderEmail.trim() : current.senderEmail,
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
    const [allUserChannels, rangeAutomations, rangeEarnings] = await Promise.all([
      prisma.channel.findMany({
        where: { userId: user.id },
        select: {
          id: true,
          addedAt: true,
          removedAt: true,
          extraData: true,
          videoAnalytics: {
            orderBy: { publishedAt: 'desc' },
            take: 10,
            select: { viewCount: true },
          },
        },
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
      prisma.earning.findMany({
        where: {
          userId: user.id,
          OR: [
            { earnedAt: { gte: rangeStart, lt: rangeEnd } },
            { earnedAt: null, createdAt: { gte: rangeStart, lt: rangeEnd } },
          ],
        },
        select: {
          amount: true,
          earnedAt: true,
          createdAt: true,
        },
      }),
    ])

    const activeChannels = allUserChannels.filter((c) => !c.removedAt)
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

    // Group uploads by PKT day string & overall campaign counts
    const uploadedChannelIds = new Set<string>()
    const campaignCounts = new Map<string, number>()
    const dayUploadsMap = new Map<string, { channels: Set<string>; count: number }>()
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

        const dayKey = u.uploadedAt ? getPktDateString(new Date(u.uploadedAt)) : startStr
        if (!dayUploadsMap.has(dayKey)) {
          dayUploadsMap.set(dayKey, { channels: new Set<string>(), count: 0 })
        }
        const entry = dayUploadsMap.get(dayKey)!
        entry.count++
        if (u.channelId) entry.channels.add(String(u.channelId))
      }
    }

    // Group earnings by PKT day string
    const dayEarningsMap = new Map<string, number>()
    let totalEarning = 0
    for (const e of rangeEarnings) {
      const amt = Number(e.amount || 0)
      totalEarning += amt
      const dt = e.earnedAt || e.createdAt
      const dayKey = getPktDateString(new Date(dt))
      dayEarningsMap.set(dayKey, (dayEarningsMap.get(dayKey) || 0) + amt)
    }

    let addedInRange = 0
    let removedInRange = 0
    const dailyBreakdown: DailyBreakdownRow[] = []

    for (let d = 0; d < days; d++) {
      const dStartMs = rangeStart.getTime() + d * 24 * 60 * 60 * 1000
      const dEndMs = dStartMs + 24 * 60 * 60 * 1000
      const dayKey = getPktDateString(new Date(dStartMs))

      let dayTotalCh = 0
      let dayAdded = 0
      let dayRemoved = 0

      for (const ch of allUserChannels) {
        const addedMs = new Date(ch.addedAt).getTime()
        const removedMs = ch.removedAt ? new Date(ch.removedAt).getTime() : null

        if (addedMs < dEndMs && (removedMs === null || removedMs >= dEndMs)) {
          dayTotalCh++
        }
        if (addedMs >= dStartMs && addedMs < dEndMs) {
          dayAdded++
        }
        if (removedMs !== null && removedMs >= dStartMs && removedMs < dEndMs) {
          dayRemoved++
        }
      }

      addedInRange += dayAdded
      removedInRange += dayRemoved

      const upEntry = dayUploadsMap.get(dayKey)
      const dayUpCh = upEntry ? upEntry.channels.size : 0
      const dayUpVid = upEntry ? upEntry.count : 0
      const dayPct = dayTotalCh > 0 ? Math.min(100, (dayUpCh / dayTotalCh) * 100) : 0
      const dayEarn = dayEarningsMap.get(dayKey) || 0

      dailyBreakdown.push({
        date: dayKey,
        totalChannels: dayTotalCh,
        added: dayAdded,
        removed: dayRemoved,
        uploadedChannels: dayUpCh,
        uploadedVideos: dayUpVid,
        uploadPct: Number(dayPct.toFixed(1)),
        earning: Number(dayEarn.toFixed(2)),
      })
    }

    const avgPct =
      dailyBreakdown.length > 0
        ? Number(
            (
              dailyBreakdown.reduce((s, row) => s + row.uploadPct, 0) / dailyBreakdown.length
            ).toFixed(1)
          )
        : 0

    const currentPct =
      activeChannels.length > 0
        ? Number(Math.min(100, (uploadedChannelIds.size / activeChannels.length) * 100).toFixed(1))
        : 0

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
      uploadPct: hasCustomRange ? avgPct : currentPct,
      earning: Number(totalEarning.toFixed(2)),
      averagePct: avgPct,
      campaigns: Array.from(campaignCounts.entries()).map(([name, count]) => ({ name, count })),
      ...(hasCustomRange ? { dailyBreakdown } : {}),
    })
  }

  const totalChannelsAll = rows.reduce((s, r) => s + r.totalChannels, 0)
  const totalUploadedChAll = rows.reduce((s, r) => s + r.uploadedChannelsToday, 0)
  const avgPctAll =
    rows.length > 0
      ? Number((rows.reduce((s, r) => s + r.averagePct, 0) / rows.length).toFixed(1))
      : 0

  const totals = {
    users: rows.length,
    totalChannels: totalChannelsAll,
    deadChannels: rows.reduce((s, r) => s + r.deadChannels, 0),
    addedToday: rows.reduce((s, r) => s + r.addedToday, 0),
    removedToday: rows.reduce((s, r) => s + r.removedToday, 0),
    uploadedChannelsToday: totalUploadedChAll,
    totalUploadsToday: rows.reduce((s, r) => s + r.totalUploadsToday, 0),
    averagePct: hasCustomRange
      ? avgPctAll
      : (totalChannelsAll > 0 ? Number(Math.min(100, (totalUploadedChAll / totalChannelsAll) * 100).toFixed(1)) : 0),
    totalEarnings: Number(rows.reduce((s, r) => s + r.earning, 0).toFixed(2)),
  }

  return {
    reportTitle: hasCustomRange
      ? `Creator Hub — User Activity Report (${days} ${days === 1 ? 'Day' : 'Days'})`
      : 'Creator Hub — Daily User Activity Report',
    isRange: hasCustomRange,
    days,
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
  const provider = cfg.provider || 'brevo'
  const apiKey = decryptIfPresent(cfg.apiKeyEnc) || ''
  const smtpPass = decryptIfPresent(cfg.smtpPassEnc) || ''

  if (!cfg.recipientEmail) {
    throw new Error('Recipient email is required.')
  }
  if (provider === 'smtp' && (!cfg.smtpUser || !smtpPass)) {
    throw new Error('SMTP username and SMTP password/App Password are required.')
  }
  if ((provider === 'brevo' || provider === 'resend') && !apiKey) {
    throw new Error(`${provider === 'brevo' ? 'Brevo' : 'Resend'} API Key is required.`)
  }

  const reportData = await buildReportData(rangeOptions)
  const pdfPath = await generateDailyReportPdf(reportData)
  const isCustom = Boolean(rangeOptions?.startDate)
  const subject = `Creator Hub ${isCustom ? 'Activity' : 'Daily'} Report (${reportData.dateLabel})`

  const summaryLines = [
    `${reportData.reportTitle || 'Creator Hub Activity Report'} — ${reportData.dateLabel} (${reportData.generatedAtPkt})`,
    '',
    `Total Users: ${reportData.totals.users}`,
    `Total Channels: ${reportData.totals.totalChannels} (Dead: ${reportData.totals.deadChannels})`,
    `Added: +${reportData.totals.addedToday} | Removed: -${reportData.totals.removedToday}`,
    `Channels Uploaded: ${reportData.totals.uploadedChannelsToday} (${reportData.totals.totalUploadsToday} total uploads) | Avg %: ${reportData.totals.averagePct}%`,
    `Total Earnings: $${reportData.totals.totalEarnings.toFixed(2)}`,
    '',
    'Per-user breakdown is attached as a PDF.',
  ]
  const bodyText = summaryLines.join('\n')
  const recipients = cfg.recipientEmail.split(',').map((r) => r.trim()).filter(Boolean)
  const pdfBase64 = fs.readFileSync(pdfPath).toString('base64')
  const pdfFilename = path.basename(pdfPath)

  if (provider === 'brevo') {
    const sender = cfg.senderEmail || cfg.smtpUser || recipients[0]
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'Creator Hub Reports', email: sender },
        to: recipients.map((email) => ({ email })),
        subject,
        textContent: bodyText,
        attachment: [{ content: pdfBase64, name: pdfFilename }],
      }),
    })
    if (!resp.ok) {
      const errText = await resp.text()
      throw new Error(`Brevo API error (${resp.status}): ${errText.slice(0, 300)}`)
    }
  } else if (provider === 'resend') {
    const sender = cfg.senderEmail || 'Creator Hub <onboarding@resend.dev>'
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: sender,
        to: recipients,
        subject,
        text: bodyText,
        attachments: [{ filename: pdfFilename, content: pdfBase64 }],
      }),
    })
    if (!resp.ok) {
      const errText = await resp.text()
      throw new Error(`Resend API error (${resp.status}): ${errText.slice(0, 300)}`)
    }
  } else {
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
        subject,
        body: bodyText,
        pdfPath,
      }),
      'utf8'
    )

    try {
      const pyBin = process.env.PYTHON_PATH || 'python3'
      const scriptPath = path.join(process.cwd(), 'tools', 'send_smtp_email.py')
      await execAsync(`"${pyBin}" "${scriptPath}" "${emailJsonPath}"`, { timeout: 60000 })
    } catch (execErr: any) {
      const detail = (execErr?.stderr || execErr?.message || 'SMTP send failed').trim()
      throw new Error(`Email send failed: ${detail.slice(-300)}`)
    } finally {
      try { fs.unlinkSync(emailJsonPath) } catch {}
    }
  }

  if (!isCustom) {
    saveDailyReportConfig({ lastSentDatePkt: reportData.dateLabel })
  }
  return { sent: true, pdfPath, reportData }
}
