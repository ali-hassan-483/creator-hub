'use client'

import { useState, useEffect } from 'react'
import {
  MessageSquare,
  Save,
  Send,
  CheckCircle2,
  AlertCircle,
  Shield,
  Bot,
  Sparkles,
  Zap,
  RefreshCw,
  Key,
  Mail,
  FileDown,
  Calendar,
} from 'lucide-react'

export function AdminSettingsClient() {
  // Discord settings
  const [webhookUrl, setWebhookUrl] = useState('')
  const [label, setLabel] = useState('Admin Alerts')
  const [isActive, setIsActive] = useState(true)
  const [loading, setLoading] = useState(false)
  const [testing, setTesting] = useState(false)

  // AI & OpenRouter settings
  const [openRouterKey, setOpenRouterKey] = useState('')
  const [maskedKey, setMaskedKey] = useState('')
  const [geminiCount, setGeminiCount] = useState(0)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiTesting, setAiTesting] = useState(false)
  const [aiTestResult, setAiTestResult] = useState<{
    text: string
    latency: number
    model: string
  } | null>(null)

  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Daily Email Report (11 PM PKT) settings
  const [reportEnabled, setReportEnabled] = useState(false)
  const [reportProvider, setReportProvider] = useState<'brevo' | 'resend' | 'smtp'>('brevo')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [reportSenderEmail, setReportSenderEmail] = useState('')
  const [reportApiKey, setReportApiKey] = useState('')
  const [hasReportApiKey, setHasReportApiKey] = useState(false)
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com')
  const [smtpPort, setSmtpPort] = useState(587)
  const [smtpUser, setSmtpUser] = useState('')
  const [smtpPass, setSmtpPass] = useState('')
  const [hasSmtpPass, setHasSmtpPass] = useState(false)
  const [lastSentDatePkt, setLastSentDatePkt] = useState<string | null>(null)
  const [reportSaving, setReportSaving] = useState(false)
  const [reportSending, setReportSending] = useState(false)

  // Monthly / Custom Range Report PDF state
  const [rangeStartDate, setRangeStartDate] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
  })
  const [rangeDays, setRangeDays] = useState(30)
  const [rangeUserId, setRangeUserId] = useState('all')
  const [reportUsers, setReportUsers] = useState<Array<{ id: string; name: string; email: string }>>([])
  const [rangeSending, setRangeSending] = useState(false)
  const [rangeMsg, setRangeMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    fetchConfig()
    fetchAiConfig()
    fetchDailyReportConfig()
  }, [])

  async function fetchConfig() {
    try {
      const res = await fetch('/api/admin/discord-config')
      if (res.ok) {
        const data = await res.json()
        if (data.config) {
          setWebhookUrl(data.config.webhookUrl || '')
          setLabel(data.config.label || 'Admin Alerts')
          setIsActive(data.config.isActive ?? true)
        }
      }
    } catch (e) {}
  }

  async function fetchAiConfig() {
    try {
      const res = await fetch('/api/admin/ai-config')
      if (res.ok) {
        const data = await res.json()
        setOpenRouterKey(data.openRouterKey || '')
        setMaskedKey(data.maskedKey || '')
        setGeminiCount(data.geminiKeyCount || 0)
      }
    } catch (e) {}
  }

  async function fetchDailyReportConfig() {
    try {
      const res = await fetch('/api/admin/daily-report')
      if (res.ok) {
        const data = await res.json()
        if (data.config) {
          setReportEnabled(Boolean(data.config.enabled))
          const prov = data.config.provider
          setReportProvider(prov === 'resend' || prov === 'smtp' ? prov : 'brevo')
          setRecipientEmail(data.config.recipientEmail || '')
          setReportSenderEmail(data.config.senderEmail || '')
          setHasReportApiKey(Boolean(data.config.hasApiKey))
          setSmtpHost(data.config.smtpHost || 'smtp.gmail.com')
          setSmtpPort(Number(data.config.smtpPort || 587))
          setSmtpUser(data.config.smtpUser || '')
          setHasSmtpPass(Boolean(data.config.hasSmtpPass))
          setLastSentDatePkt(data.config.lastSentDatePkt || null)
        }
        if (Array.isArray(data.preview?.users)) {
          setReportUsers(
            data.preview.users.map((u: any) => ({
              id: u.userId,
              name: u.name || u.email,
              email: u.email,
            }))
          )
        }
      }
    } catch (e) {}
  }

  async function handleSaveDailyReport(e: React.FormEvent) {
    e.preventDefault()
    setReportSaving(true)
    setMsg(null)
    try {
      const res = await fetch('/api/admin/daily-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save',
          enabled: reportEnabled,
          provider: reportProvider,
          recipientEmail,
          senderEmail: reportSenderEmail,
          apiKey: reportApiKey || undefined,
          smtpHost,
          smtpPort,
          smtpUser,
          smtpPass: smtpPass || undefined,
          sendHourPkt: 23,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to save report settings')
      setHasReportApiKey(Boolean(data.config?.hasApiKey))
      setReportApiKey('')
      setHasSmtpPass(Boolean(data.config?.hasSmtpPass))
      setSmtpPass('')
      setMsg({ type: 'success', text: 'Daily 11 PM PKT PDF report settings saved!' })
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message })
    } finally {
      setReportSaving(false)
    }
  }

  async function handleSendDailyReportNow() {
    setReportSending(true)
    setMsg(null)
    try {
      const res = await fetch('/api/admin/daily-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_now',
          enabled: reportEnabled,
          provider: reportProvider,
          recipientEmail,
          senderEmail: reportSenderEmail,
          apiKey: reportApiKey || undefined,
          smtpHost,
          smtpPort,
          smtpUser,
          smtpPass: smtpPass || undefined,
          sendHourPkt: 23,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to send report email')
      setMsg({ type: 'success', text: data.message || 'Daily PDF report emailed successfully!' })
      fetchDailyReportConfig()
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message })
    } finally {
      setReportSending(false)
    }
  }

  function getComputedEndDate(startStr: string, daysCount: number): string {
    if (!startStr) return ''
    const start = new Date(`${startStr}T00:00:00`)
    if (Number.isNaN(start.getTime())) return ''
    const end = new Date(start.getTime() + (Math.max(1, daysCount) - 1) * 24 * 60 * 60 * 1000)
    return `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`
  }

  async function handleSendRangeReportEmail() {
    setRangeSending(true)
    setRangeMsg(null)
    setMsg(null)
    try {
      const res = await fetch('/api/admin/daily-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_range',
          startDate: rangeStartDate,
          days: rangeDays,
          userId: rangeUserId,
          enabled: reportEnabled,
          provider: reportProvider,
          recipientEmail,
          senderEmail: reportSenderEmail,
          apiKey: reportApiKey || undefined,
          smtpHost,
          smtpPort,
          smtpUser,
          smtpPass: smtpPass || undefined,
          sendHourPkt: 23,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to email range report')
      const successText = data.message || 'Monthly/Range PDF report emailed!'
      setRangeMsg({ type: 'success', text: successText })
      setMsg({ type: 'success', text: successText })
    } catch (err: any) {
      const errText = err.message || 'Failed to email range report'
      setRangeMsg({ type: 'error', text: errText })
      setMsg({ type: 'error', text: errText })
    } finally {
      setRangeSending(false)
    }
  }

  async function handleSaveDiscord(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setMsg(null)
    try {
      const res = await fetch('/api/admin/discord-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl, label, isActive }),
      })
      const data = await res.json()
      if (res.ok) {
        setMsg({ type: 'success', text: 'Discord webhook saved successfully!' })
      } else {
        setMsg({ type: 'error', text: data.error || 'Failed to save webhook' })
      }
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Error saving' })
    } finally {
      setLoading(false)
    }
  }

  async function handleTestDiscord() {
    if (!webhookUrl) {
      setMsg({ type: 'error', text: 'Please enter a webhook URL first.' })
      return
    }
    setTesting(true)
    setMsg(null)
    try {
      const res = await fetch('/api/admin/discord-config/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl }),
      })
      const data = await res.json()
      if (res.ok) {
        setMsg({ type: 'success', text: 'Test alert sent! Check your Discord channel.' })
      } else {
        setMsg({ type: 'error', text: data.error || 'Failed to send test alert' })
      }
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Test failed' })
    } finally {
      setTesting(false)
    }
  }

  async function handleSaveAi(e: React.FormEvent) {
    e.preventDefault()
    setAiLoading(true)
    setMsg(null)
    try {
      const res = await fetch('/api/admin/ai-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ openRouterKey }),
      })
      const data = await res.json()
      if (res.ok) {
        setMsg({ type: 'success', text: 'OpenRouter AI Fallback key saved successfully!' })
        fetchAiConfig()
      } else {
        setMsg({ type: 'error', text: data.error || 'Failed to save AI config' })
      }
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Error saving AI config' })
    } finally {
      setAiLoading(false)
    }
  }

  async function handleTestAi() {
    setAiTesting(true)
    setAiTestResult(null)
    setMsg(null)
    try {
      const res = await fetch('/api/admin/ai-config/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ openRouterKey }),
      })
      const data = await res.json()
      if (res.ok) {
        setAiTestResult({
          text: data.response,
          latency: data.latencyMs,
          model: data.model,
        })
        setMsg({
          type: 'success',
          text: `OpenRouter AI Test Passed! Latency: ${data.latencyMs}ms (${data.model})`,
        })
      } else {
        setMsg({ type: 'error', text: data.error || 'AI test call failed' })
      }
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'AI test failed' })
    } finally {
      setAiTesting(false)
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      {msg && (
        <div
          className={`p-4 rounded-xl flex items-center gap-3 text-sm font-medium border ${
            msg.type === 'success'
              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
              : 'bg-destructive/10 text-destructive border-destructive/20'
          }`}
        >
          {msg.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* ── CARD 1: OpenRouter AI Fallback & Gemini Engine ── */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <Sparkles size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-foreground">
                  AI Engine & Zero-Limit Fallback (OpenRouter)
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  Active & Auto-Failover
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Automatically powers campaign brief parsing, viral clip extraction, title generation, descriptions, and on-screen hooks. If users haven’t added Gemini keys or hit quotas, OpenRouter takes over seamlessly without limits.
              </p>
            </div>
          </div>
        </div>

        {/* Info pills */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="bg-muted/40 border border-border rounded-xl p-3">
            <p className="text-[11px] text-muted-foreground font-medium">Gemini Pool Keys</p>
            <p className="text-sm font-bold text-foreground mt-0.5">
              {geminiCount} active in DB/env
            </p>
          </div>
          <div className="bg-muted/40 border border-border rounded-xl p-3">
            <p className="text-[11px] text-muted-foreground font-medium">Fallback Provider</p>
            <p className="text-sm font-bold text-foreground mt-0.5">
              OpenRouter API (Unlimited)
            </p>
          </div>
          <div className="bg-muted/40 border border-border rounded-xl p-3">
            <p className="text-[11px] text-muted-foreground font-medium">Engine Models</p>
            <p className="text-sm font-bold text-foreground mt-0.5">
              Gemini 2.5 Flash / Flash Lite
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveAi} className="space-y-4 pt-2 border-t border-border">
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
              <Key size={14} className="text-purple-500" />
              <span>OpenRouter API Key</span>
            </label>
            <input
              type="text"
              placeholder="sk-or-v1-..."
              value={openRouterKey}
              onChange={(e) => setOpenRouterKey(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring font-mono"
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              Currently active: <code className="bg-muted px-1.5 py-0.5 rounded text-[11px]">{maskedKey}</code>. Default key provided with zero rate limit.
            </p>
          </div>

          {aiTestResult && (
            <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-purple-600 dark:text-purple-400">
                <span>Model: {aiTestResult.model}</span>
                <span>Latency: {aiTestResult.latency}ms</span>
              </div>
              <p className="text-xs text-foreground font-medium">
                "{aiTestResult.text}"
              </p>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={handleTestAi}
              disabled={aiTesting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted transition-colors disabled:opacity-50"
            >
              {aiTesting ? (
                <RefreshCw size={14} className="animate-spin text-purple-500" />
              ) : (
                <Zap size={14} className="text-purple-500" />
              )}
              <span>{aiTesting ? 'Testing OpenRouter...' : 'Test AI Connection'}</span>
            </button>

            <button
              type="submit"
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-purple-600 text-white rounded-xl text-xs font-semibold hover:bg-purple-700 transition-colors shadow-sm disabled:opacity-50"
            >
              <Save size={14} />
              <span>{aiLoading ? 'Saving...' : 'Save AI Config'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* ── CARD 2: Discord Notification Card ── */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#5865F2]/10 text-[#5865F2] flex items-center justify-center shrink-0">
            <MessageSquare size={24} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">Discord Automated Alerts</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Receive instant alerts for campaign source download failures, YouTube upload errors, and Whop submission events directly in your Discord server.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveDiscord} className="space-y-4 pt-2 border-t border-border">
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              Discord Webhook URL
            </label>
            <input
              type="url"
              placeholder="https://discord.com/api/webhooks/..."
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring font-mono"
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              In Discord: Server Settings &gt; Integrations &gt; Webhooks &gt; New Webhook &gt; Copy Webhook URL.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1.5">
                Channel / Bot Label
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Admin Alerts"
                className="w-full px-3.5 py-2.5 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="flex items-center gap-3 pt-6">
              <input
                type="checkbox"
                id="isActive"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-input text-primary focus:ring-ring w-4 h-4"
              />
              <label htmlFor="isActive" className="text-xs font-medium text-foreground cursor-pointer">
                Enable Discord Notifications
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={handleTestDiscord}
              disabled={testing || !webhookUrl}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted transition-colors disabled:opacity-50"
            >
              <Send size={14} />
              <span>{testing ? 'Sending Test...' : 'Send Test Alert'}</span>
            </button>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-primary text-primary-foreground rounded-xl text-xs font-semibold hover:bg-primary/90 transition-colors shadow-sm disabled:opacity-50"
            >
              <Save size={14} />
              <span>{loading ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* 3. Daily 11 PM PKT PDF Email Report */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-xs space-y-6">
        <div className="flex items-start justify-between border-b border-border pb-4 gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Mail size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Daily User Activity PDF Report (11:00 PM PKT)</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Har raat 11:00 PM PKT par har user ki channels (total, dead, added, removed), uploads aur campaigns ki PDF email par bhejta hai.
              </p>
            </div>
          </div>
          {lastSentDatePkt && (
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
              Last sent: {lastSentDatePkt}
            </span>
          )}
        </div>

        <form onSubmit={handleSaveDailyReport} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1.5">
                Delivery Method (HTTPS / SMTP)
              </label>
              <select
                value={reportProvider}
                onChange={(e) => setReportProvider(e.target.value as 'brevo' | 'resend' | 'smtp')}
                className="w-full px-3.5 py-2.5 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="brevo">Brevo HTTP API (Recommended — Port 443)</option>
                <option value="resend">Resend HTTP API (Port 443)</option>
                <option value="smtp">SMTP (Port 587/465)</option>
              </select>
              <p className="text-[11px] text-muted-foreground mt-1">
                Contabo/VPS par SMTP ports blocked hon to Brevo ya Resend (HTTPS) use karein.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1.5">
                Admin Recipient Email(s) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="admin@gmail.com (comma-separated for multiple)"
                className="w-full px-3.5 py-2.5 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="flex items-center gap-3 pt-6">
              <input
                type="checkbox"
                id="reportEnabled"
                checked={reportEnabled}
                onChange={(e) => setReportEnabled(e.target.checked)}
                className="rounded border-input text-primary focus:ring-ring w-4 h-4"
              />
              <label htmlFor="reportEnabled" className="text-xs font-semibold text-foreground cursor-pointer">
                Enable Automatic Daily 11:00 PM PKT Email Report
              </label>
            </div>
          </div>

          {reportProvider === 'smtp' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">SMTP Host</label>
                <input
                  type="text"
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="smtp.gmail.com"
                  className="w-full px-3 py-2 bg-background border border-input rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">SMTP Port</label>
                <input
                  type="number"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(Number(e.target.value))}
                  placeholder="587"
                  className="w-full px-3 py-2 bg-background border border-input rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">Sender Email (SMTP User)</label>
                <input
                  type="email"
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  placeholder="yourgmail@gmail.com"
                  className="w-full px-3 py-2 bg-background border border-input rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  App Password {hasSmtpPass && <span className="text-emerald-600 font-normal">(Saved)</span>}
                </label>
                <input
                  type="password"
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder={hasSmtpPass ? '•••••••••••• (leave blank to keep)' : 'Gmail 16-char App Password'}
                  className="w-full px-3 py-2 bg-background border border-input rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  {reportProvider === 'brevo' ? 'Brevo API Key' : 'Resend API Key'}{' '}
                  {hasReportApiKey && <span className="text-emerald-600 font-normal">(Saved)</span>}
                </label>
                <input
                  type="password"
                  value={reportApiKey}
                  onChange={(e) => setReportApiKey(e.target.value)}
                  placeholder={
                    hasReportApiKey
                      ? '•••••••••••• (leave blank to keep)'
                      : reportProvider === 'brevo'
                      ? 'xkeysib-...'
                      : 're_...'
                  }
                  className="w-full px-3.5 py-2.5 bg-background border border-input rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Verified Sender Email{' '}
                  <span className="text-muted-foreground font-normal">
                    ({reportProvider === 'brevo' ? 'Brevo verified sender / Gmail' : 'optional, defaults to onboarding@resend.dev'})
                  </span>
                </label>
                <input
                  type="email"
                  value={reportSenderEmail}
                  onChange={(e) => setReportSenderEmail(e.target.value)}
                  placeholder={reportProvider === 'brevo' ? 'yourgmail@gmail.com' : 'reports@yourdomain.com'}
                  className="w-full px-3.5 py-2.5 bg-background border border-input rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-border">
            <a
              href="/api/admin/daily-report?format=pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-muted transition-colors"
            >
              <FileDown size={14} />
              <span>Download Today&apos;s PDF</span>
            </a>

            <button
              type="button"
              onClick={handleSendDailyReportNow}
              disabled={
                reportSending ||
                !recipientEmail ||
                (reportProvider === 'smtp' ? !smtpUser : !reportApiKey && !hasReportApiKey)
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-500/20 transition-colors disabled:opacity-50"
            >
              <Send size={14} />
              <span>{reportSending ? 'Sending PDF...' : 'Send Report Now'}</span>
            </button>

            <button
              type="submit"
              disabled={reportSaving}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-primary text-primary-foreground rounded-xl text-xs font-semibold hover:bg-primary/90 transition-colors shadow-sm disabled:opacity-50"
            >
              <Save size={14} />
              <span>{reportSaving ? 'Saving...' : 'Save Report Settings'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* 4. Monthly / Custom Date Range User Report PDF */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-xs space-y-5">
        <div className="flex items-start justify-between border-b border-border pb-4 gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
              <Calendar size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Monthly / Custom Range User Report PDF</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Start Date aur us se aage jitne din ki report chahiye select karke har user (ya kisi ek user) ki PDF download ya email karein.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">Select User</label>
            <select
              value={rangeUserId}
              onChange={(e) => setRangeUserId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All Users (Har User ka Breakdown)</option>
              {reportUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">Start Date (PKT)</label>
            <input
              type="date"
              value={rangeStartDate}
              onChange={(e) => setRangeStartDate(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              Number of Days (Start Date se aage)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={365}
                value={rangeDays}
                onChange={(e) => setRangeDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
                className="w-full px-3.5 py-2.5 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <div className="flex items-center gap-1 shrink-0">
                {[7, 15, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setRangeDays(d)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                      rangeDays === d
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'border-border bg-background hover:bg-muted text-muted-foreground'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>
            {rangeStartDate && (
              <p className="text-[11px] text-muted-foreground mt-1">
                Range: <span className="font-mono font-semibold text-foreground">{rangeStartDate}</span> →{' '}
                <span className="font-mono font-semibold text-foreground">{getComputedEndDate(rangeStartDate, rangeDays)}</span> ({rangeDays} days)
              </p>
            )}
          </div>
        </div>

        {rangeMsg && (
          <div
            className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
              rangeMsg.type === 'success'
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                : 'bg-destructive/10 text-destructive border-destructive/20'
            }`}
          >
            {rangeMsg.type === 'success' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            <span>{rangeMsg.text}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-border">
          <button
            type="button"
            onClick={handleSendRangeReportEmail}
            disabled={
              rangeSending ||
              !rangeStartDate ||
              !recipientEmail ||
              (reportProvider === 'smtp' ? !smtpUser : !reportApiKey && !hasReportApiKey)
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-500/20 transition-colors disabled:opacity-50"
            title={
              !recipientEmail || (reportProvider === 'smtp' ? !smtpUser : !reportApiKey && !hasReportApiKey)
                ? 'Configure email delivery above to email report'
                : 'Email this range PDF'
            }
          >
            <Send size={14} />
            <span>{rangeSending ? 'Emailing PDF...' : 'Email Range PDF'}</span>
          </button>

          <a
            href={`/api/admin/daily-report?format=pdf&startDate=${encodeURIComponent(rangeStartDate)}&days=${rangeDays}&userId=${encodeURIComponent(rangeUserId)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-5 py-2 bg-primary text-primary-foreground rounded-xl text-xs font-semibold hover:bg-primary/90 transition-colors shadow-sm"
          >
            <FileDown size={14} />
            <span>Download Range PDF</span>
          </a>
        </div>
      </div>
    </div>
  )
}
