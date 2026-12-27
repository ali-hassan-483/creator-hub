import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth-helpers'
import * as fs from 'fs'
import * as path from 'path'
import {
  getDailyReportConfig,
  saveDailyReportConfig,
  buildReportData,
  generateDailyReportPdf,
  sendDailyReportEmail,
} from '@/lib/daily-report'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    await requireAdmin()
    const { searchParams } = new URL(req.url)
    const format = searchParams.get('format')
    const startDate = searchParams.get('startDate') || undefined
    const daysParam = searchParams.get('days')
    const days = daysParam ? Number(daysParam) : undefined
    const userId = searchParams.get('userId') || undefined

    if (format === 'pdf') {
      const reportData = await buildReportData({ startDate, days, userId })
      const pdfPath = await generateDailyReportPdf(reportData)
      const pdfBuffer = fs.readFileSync(pdfPath)
      return new NextResponse(pdfBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${path.basename(pdfPath)}"`,
        },
      })
    }

    const cfg = getDailyReportConfig()
    const preview = await buildReportData({ startDate, days, userId })

    return NextResponse.json({
      config: {
        enabled: cfg.enabled,
        provider: cfg.provider || 'brevo',
        recipientEmail: cfg.recipientEmail,
        senderEmail: cfg.senderEmail || '',
        hasApiKey: Boolean(cfg.apiKeyEnc),
        smtpHost: cfg.smtpHost,
        smtpPort: cfg.smtpPort,
        smtpUser: cfg.smtpUser,
        hasSmtpPass: Boolean(cfg.smtpPassEnc),
        sendHourPkt: cfg.sendHourPkt,
        lastSentDatePkt: cfg.lastSentDatePkt || null,
      },
      preview,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to load daily report' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin()
    const body = await req.json()
    const action = body?.action || 'save'

    if (action === 'send_now' || action === 'send_range') {
      // Save any provided fields first if included
      if (body.recipientEmail || body.smtpUser || body.smtpPass || body.apiKey || body.provider) {
        saveDailyReportConfig({
          enabled: body.enabled,
          provider: body.provider,
          recipientEmail: body.recipientEmail,
          senderEmail: body.senderEmail,
          apiKey: body.apiKey,
          smtpHost: body.smtpHost,
          smtpPort: body.smtpPort,
          smtpUser: body.smtpUser,
          smtpPass: body.smtpPass,
          sendHourPkt: body.sendHourPkt,
        })
      }
      const rangeOptions =
        action === 'send_range' && body.startDate
          ? {
              startDate: String(body.startDate),
              days: Number(body.days) || 30,
              userId: body.userId ? String(body.userId) : undefined,
            }
          : undefined
      const res = await sendDailyReportEmail(undefined, rangeOptions)
      return NextResponse.json({
        success: true,
        message: `PDF report (${res.reportData.dateLabel}) sent to ${getDailyReportConfig().recipientEmail}!`,
        dateLabel: res.reportData.dateLabel,
      })
    }

    const saved = saveDailyReportConfig({
      enabled: body.enabled,
      provider: body.provider,
      recipientEmail: body.recipientEmail,
      senderEmail: body.senderEmail,
      apiKey: body.apiKey,
      smtpHost: body.smtpHost,
      smtpPort: body.smtpPort,
      smtpUser: body.smtpUser,
      smtpPass: body.smtpPass,
      sendHourPkt: body.sendHourPkt,
    })

    return NextResponse.json({
      success: true,
      message: 'Daily email report settings saved.',
      config: {
        enabled: saved.enabled,
        provider: saved.provider,
        recipientEmail: saved.recipientEmail,
        senderEmail: saved.senderEmail,
        hasApiKey: Boolean(saved.apiKeyEnc),
        smtpHost: saved.smtpHost,
        smtpPort: saved.smtpPort,
        smtpUser: saved.smtpUser,
        hasSmtpPass: Boolean(saved.smtpPassEnc),
        sendHourPkt: saved.sendHourPkt,
        lastSentDatePkt: saved.lastSentDatePkt || null,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to process daily report request' }, { status: 500 })
  }
}
