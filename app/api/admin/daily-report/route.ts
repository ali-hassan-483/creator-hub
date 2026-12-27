import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth-helpers'
import * as fs from 'fs'
import * as path from 'path'
import {
  getDailyReportConfig,
  saveDailyReportConfig,
  buildDailyReportData,
  generateDailyReportPdf,
  sendDailyReportEmail,
} from '@/lib/daily-report'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    await requireAdmin()
    const { searchParams } = new URL(req.url)
    const format = searchParams.get('format')

    if (format === 'pdf') {
      const reportData = await buildDailyReportData()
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
    const preview = await buildDailyReportData()

    return NextResponse.json({
      config: {
        enabled: cfg.enabled,
        recipientEmail: cfg.recipientEmail,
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

    if (action === 'send_now') {
      // Save any provided fields first if included
      if (body.recipientEmail || body.smtpUser || body.smtpPass) {
        saveDailyReportConfig({
          enabled: body.enabled,
          recipientEmail: body.recipientEmail,
          smtpHost: body.smtpHost,
          smtpPort: body.smtpPort,
          smtpUser: body.smtpUser,
          smtpPass: body.smtpPass,
          sendHourPkt: body.sendHourPkt,
        })
      }
      const res = await sendDailyReportEmail()
      return NextResponse.json({
        success: true,
        message: `Daily PDF report sent to ${getDailyReportConfig().recipientEmail}!`,
        dateLabel: res.reportData.dateLabel,
      })
    }

    const saved = saveDailyReportConfig({
      enabled: body.enabled,
      recipientEmail: body.recipientEmail,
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
        recipientEmail: saved.recipientEmail,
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
