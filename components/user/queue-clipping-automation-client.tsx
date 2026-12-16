'use client'

import { useState, useEffect } from 'react'
import { MultiSelectDropdown } from './multi-select-dropdown'
import {
  Zap, Calendar, Clock, CheckSquare, Square,
  Filter, AlertCircle, CheckCircle2, Trash2,
  X, RefreshCw, ChevronDown, Sparkles, Tv, Instagram
} from 'lucide-react'
import {
  Platform,
  isCampaignSupportedForPlatform,
  getPlatformGuidelines,
} from '@/lib/platform-config'

interface ChannelAccount {
  id: string
  name: string
  handle: string
  niche: string
  platform?: string
  email: string
  whopEmail: string
  hasWhopCookies?: boolean
  status: string
  usedCount: number
}

interface CampaignOption {
  id: string
  name: string
  description?: string | null
  config?: any
}

interface ScheduleItem {
  id: string
  name?: string | null
  campaign?: { name: string } | null
  options?: any
  createdAt: string
  channels: Array<{ channel: { channelHandle?: string; channelName?: string } }>
}

export default function QueueClippingAutomationClient() {
  const [loading, setLoading] = useState(true)
  const [hasVps, setHasVps] = useState(true)
  const [channels, setChannels] = useState<ChannelAccount[]>([])
  const [campaigns, setCampaigns] = useState<CampaignOption[]>([])
  const [schedules, setSchedules] = useState<ScheduleItem[]>([])

  // Platform switcher state
  const [activePlatform, setActivePlatform] = useState<Platform>('youtube')

  // Filter States
  const [selectedNiches, setSelectedNiches] = useState<string[]>([])
  const [selectedEmails, setSelectedEmails] = useState<string[]>([])
  const [selectedWhopEmails, setSelectedWhopEmails] = useState<string[]>([])

  // Selection States
  const [selectedChannelIds, setSelectedChannelIds] = useState<string[]>([])
  const [selectedCampaignId, setSelectedCampaignId] = useState('')

  // Action feedback
  const [running, setRunning] = useState(false)
  const [statusMsg, setStatusMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  // 🗓️ Schedule Modal State
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false)
  const [repeatDays, setRepeatDays] = useState(7)
  const [timesPerDay, setTimesPerDay] = useState(1)
  const [autoRerunCount, setAutoRerunCount] = useState(0)
  const [cancelOnFailure, setCancelOnFailure] = useState(false)
  const [runParallel, setRunParallel] = useState(false)
  const [scheduleTimes, setScheduleTimes] = useState<string[]>(['09:00 AM'])
  const [savingSchedule, setSavingSchedule] = useState(false)

  const fetchContext = async () => {
    try {
      const res = await fetch('/api/user/automation')
      if (res.ok) {
        const data = await res.json()
        setHasVps(data.hasVps !== false)
        setChannels(data.channels || [])
        setCampaigns(data.campaigns || [])
        setSchedules(data.schedules || [])
      }
    } catch (e: any) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchContext()
  }, [])

  // Auto-adjust schedule times when timesPerDay changes
  useEffect(() => {
    const defaultHours = ['09:00 AM', '02:00 PM', '07:00 PM', '11:00 PM', '06:00 AM', '12:00 PM']
    const newTimes: string[] = []
    for (let i = 0; i < timesPerDay; i++) {
      newTimes.push(scheduleTimes[i] || defaultHours[i % defaultHours.length])
    }
    setScheduleTimes(newTimes)
  }, [timesPerDay])

  const showFeedback = (text: string, type: 'success' | 'error') => {
    setStatusMsg({ text, type })
    setTimeout(() => setStatusMsg(null), 5000)
  }

  // Channels filtered for active platform
  const platformChannels = channels.filter(
    (c) => (c.platform || 'youtube') === activePlatform
  )

  // Campaigns supported on the active platform
  const eligibleCampaigns = campaigns.filter((camp) =>
    isCampaignSupportedForPlatform(camp.config, activePlatform)
  )

  const youtubeChannelsCount = channels.filter((c) => (c.platform || 'youtube') === 'youtube').length
  const instagramPagesCount = channels.filter((c) => c.platform === 'instagram').length

  // Filter options derived from channel accounts of active platform
  const niches = Array.from(new Set(platformChannels.map((c) => c.niche).filter(Boolean))) as string[]
  const emails = Array.from(new Set(platformChannels.map((c) => c.email).filter(Boolean))) as string[]
  const whopEmails = Array.from(new Set(platformChannels.map((c) => c.whopEmail).filter(Boolean))) as string[]

  // Filtered channels list
  const filteredChannels = platformChannels.filter((c) => {
    const matchesNiche = selectedNiches.length === 0 || (c.niche && selectedNiches.includes(c.niche))
    const matchesEmail = selectedEmails.length === 0 || (c.email && selectedEmails.includes(c.email))
    const matchesWhopEmail = selectedWhopEmails.length === 0 || (c.whopEmail && selectedWhopEmails.includes(c.whopEmail))
    return matchesNiche && matchesEmail && matchesWhopEmail
  })

  // Select / Deselect All
  const handleSelectAll = () => {
    if (selectedChannelIds.length === filteredChannels.length) {
      setSelectedChannelIds([])
    } else {
      setSelectedChannelIds(filteredChannels.map((c) => c.id))
    }
  }

  const toggleChannel = (id: string) => {
    if (selectedChannelIds.includes(id)) {
      setSelectedChannelIds(selectedChannelIds.filter((cid) => cid !== id))
    } else {
      setSelectedChannelIds([...selectedChannelIds, id])
    }
  }

  // Check if any selected channel is missing Whop cookies
  const missingCookiesChannels = channels.filter(
    (c) => selectedChannelIds.includes(c.id) && c.whopEmail && c.hasWhopCookies === false
  )

  // Instant Run Now
  const handleRunNow = async () => {
    if (selectedChannelIds.length === 0) {
      showFeedback('Please select at least one channel account.', 'error')
      return
    }
    if (!selectedCampaignId) {
      showFeedback('Please select a campaign to process.', 'error')
      return
    }
    if (missingCookiesChannels.length > 0) {
      showFeedback(
        `Cannot start: Whop session cookies are missing for ${missingCookiesChannels.map(c => c.whopEmail).join(', ')}. Please add cookies in Credentials page first.`,
        'error'
      )
      return
    }

    setRunning(true)
    try {
      const res = await fetch('/api/user/automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'run_now',
          channelIds: selectedChannelIds,
          campaignId: selectedCampaignId,
        }),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'Failed to start automation')

      showFeedback(`🚀 ${result.message}`, 'success')
      fetchContext()
    } catch (err: any) {
      showFeedback(`❌ ${err.message}`, 'error')
    } finally {
      setRunning(false)
    }
  }

  // Open Schedule Modal
  const handleOpenScheduleModal = () => {
    if (selectedChannelIds.length === 0) {
      showFeedback('Please select at least one channel account before scheduling.', 'error')
      return
    }
    if (!selectedCampaignId) {
      showFeedback('Please select a campaign to process before scheduling.', 'error')
      return
    }
    if (missingCookiesChannels.length > 0) {
      showFeedback(
        `Cannot schedule: Whop session cookies are missing for ${missingCookiesChannels.map(c => c.whopEmail).join(', ')}. Please add cookies in Credentials page first.`,
        'error'
      )
      return
    }
    setIsScheduleModalOpen(true)
  }

  // Save Schedule Cycle
  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSchedule(true)

    try {
      const res = await fetch('/api/user/automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'schedule_cycle',
          channelIds: selectedChannelIds,
          campaignId: selectedCampaignId,
          scheduleConfig: {
            repeatDays,
            timesPerDay,
            autoRerunOnFailure: autoRerunCount,
            cancelOnFailure,
            parallelFixer: runParallel,
            scheduleTimes,
          },
        }),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'Failed to schedule')

      showFeedback(`📅 ${result.message}`, 'success')
      setIsScheduleModalOpen(false)
      fetchContext()
    } catch (err: any) {
      showFeedback(`❌ ${err.message}`, 'error')
    } finally {
      setSavingSchedule(false)
    }
  }

  // Clear Inactive Schedules
  const handleClearInactive = async () => {
    try {
      const res = await fetch('/api/user/automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear_inactive' }),
      })
      if (res.ok) {
        showFeedback('Cleared inactive schedules.', 'success')
        fetchContext()
      }
    } catch (err: any) {
      showFeedback(err.message, 'error')
    }
  }

  // Cancel a specific schedule
  const [cancellingScheduleId, setCancellingScheduleId] = useState<string | null>(null)
  const handleCancelSchedule = async (scheduleId: string, scheduleName: string) => {
    if (!confirm(`Are you sure you want to cancel the "${scheduleName}" schedule? This will permanently delete it.`)) return
    setCancellingScheduleId(scheduleId)
    try {
      const res = await fetch('/api/user/automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel_schedule', scheduleId }),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'Failed to cancel schedule')
      showFeedback('Schedule cancelled successfully.', 'success')
      fetchContext()
    } catch (err: any) {
      showFeedback(err.message, 'error')
    } finally {
      setCancellingScheduleId(null)
    }
  }

  return (
    <div className="p-4 sm:p-8 max-w-7xl mx-auto space-y-7 font-sans">
      {/* Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#2b3345] dark:text-[#e2e8f0] tracking-tight">
          Queue Clipping Automation
        </h1>
      </div>

      {statusMsg && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/30'
              : 'bg-destructive/10 text-destructive border border-destructive/30'
          }`}
        >
          {statusMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {!loading && !hasVps ? (
        <div className="neu-flat rounded-3xl p-8 sm:p-10 text-center space-y-3 border border-amber-500/30 bg-amber-500/5">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <AlertCircle size={24} />
          </div>
          <h2 className="text-lg font-bold text-foreground">
            You need IP to start uploading
          </h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
            No VPS / IP address is currently assigned to your account. Please contact your administrator to assign an IP before you can start uploading or schedule automations.
          </p>
        </div>
      ) : (
      <>
      {/* Platform Switcher Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-1">
        <button
          type="button"
          onClick={() => {
            setActivePlatform('youtube')
            setSelectedChannelIds([])
            setSelectedCampaignId('')
          }}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all ${
            activePlatform === 'youtube'
              ? 'border-red-600 text-red-600 dark:border-red-400 dark:text-red-400 font-bold'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Tv size={16} />
          <span>YouTube Automations</span>
          <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 font-bold">
            {youtubeChannelsCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActivePlatform('instagram')
            setSelectedChannelIds([])
            setSelectedCampaignId('')
          }}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all ${
            activePlatform === 'instagram'
              ? 'border-fuchsia-600 text-fuchsia-600 dark:border-fuchsia-400 dark:text-fuchsia-400 font-bold'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Instagram size={16} />
          <span>Instagram Automations</span>
          <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400 font-bold">
            {instagramPagesCount}
          </span>
        </button>
      </div>

      {/* ── 2 COLUMN LAYOUT: Form on Left, Active Schedules on Right (Screenshot 1) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Execute Clipping Cycle */}
        <div className="lg:col-span-7 neu-flat rounded-3xl p-6 sm:p-7 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#2b3345] dark:text-[#e2e8f0]">
              Execute clipping cycle
            </h2>
            <p className="text-[11px] text-[#718096] dark:text-[#94a3b8] mt-0.5">
              This triggers the background n8n workflow cycle dynamically using your selected configurations.
            </p>
          </div>

          {/* Channel Select Header */}
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#495470] dark:text-[#cbd5e1]">
              {activePlatform === 'instagram' ? 'Select Target Instagram Pages' : 'Select Target Channel Accounts'}{' '}
              <span className="text-purple-600 dark:text-purple-400 font-bold">
                ({selectedChannelIds.length} selected)
              </span>
            </span>
            <button
              type="button"
              onClick={handleSelectAll}
              className="neu-button px-3 py-1 rounded-xl text-[11px] font-semibold text-purple-600 dark:text-purple-400"
            >
              {selectedChannelIds.length === filteredChannels.length && filteredChannels.length > 0
                ? 'Deselect All'
                : 'Select All'}
            </button>
          </div>

          {/* 3 Filters (Niche, Email, Whop Email) */}
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[#6c7a9c] dark:text-[#94a3b8] text-[11px] font-medium w-28 shrink-0">
                Filter by Niche:
              </span>
              <MultiSelectDropdown
                placeholder="All Niches"
                options={niches}
                selected={selectedNiches}
                onChange={setSelectedNiches}
                className="w-full"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-[#6c7a9c] dark:text-[#94a3b8] text-[11px] font-medium w-28 shrink-0">
                Filter by Email:
              </span>
              <MultiSelectDropdown
                placeholder="All Emails"
                options={emails}
                selected={selectedEmails}
                onChange={setSelectedEmails}
                className="w-full"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-[#6c7a9c] dark:text-[#94a3b8] text-[11px] font-medium w-28 shrink-0">
                Filter by Whop Email:
              </span>
              <MultiSelectDropdown
                placeholder="All Whop Emails"
                options={whopEmails}
                selected={selectedWhopEmails}
                onChange={setSelectedWhopEmails}
                className="w-full"
              />
            </div>
          </div>

          {/* Scrollable Channel Checkbox List (Exact Screenshot 1 Layout) */}
          <div className="neu-pressed rounded-2xl p-3 max-h-56 overflow-y-auto space-y-2 text-xs">
            {filteredChannels.length === 0 ? (
              <p className="text-[11px] text-muted-foreground text-center py-6">
                No {activePlatform === 'instagram' ? 'Instagram pages' : 'channel accounts'} match the selected filters.
              </p>
            ) : (
              filteredChannels.map((ch) => {
                const isSelected = selectedChannelIds.includes(ch.id)
                return (
                  <label
                    key={ch.id}
                    className={`flex items-start gap-2.5 p-2 rounded-xl cursor-pointer transition-colors ${
                      isSelected ? 'bg-purple-500/10' : 'hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleChannel(ch.id)}
                      className="mt-1 h-3.5 w-3.5 rounded-sm accent-purple-600"
                    />
                    <div className="leading-tight flex-1 text-[11px] font-mono text-[#495470] dark:text-[#cbd5e1]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold ${
                            ch.platform === 'instagram'
                              ? 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400'
                              : 'bg-red-500/10 text-red-600 dark:text-red-400'
                          }`}
                        >
                          {ch.platform === 'instagram' ? <Instagram size={10} /> : <Tv size={10} />}
                          {ch.platform === 'instagram' ? 'IG' : 'YT'}
                        </span>
                        <span className="font-bold text-[#2b3345] dark:text-[#f1f5f9]">
                          {ch.handle || ch.name}
                        </span>
                        {ch.whopEmail && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-sans font-bold ${
                              ch.hasWhopCookies
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {ch.hasWhopCookies ? '✓ Whop Ready' : '⚠ Missing Whop Cookies'}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">
                        (Niche: {ch.niche}, Email: {ch.email}, Whop: {ch.whopEmail})
                      </div>
                    </div>
                  </label>
                )
              })
            )}
          </div>

          {/* Missing Whop Cookies Warning Banner */}
          {missingCookiesChannels.length > 0 && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-center justify-between gap-2">
              <span className="font-semibold text-[11px]">
                ⚠️ Selected channels require Whop session cookies before automation can start.
              </span>
              <a
                href="/credentials"
                className="underline text-[11px] font-bold shrink-0 hover:text-rose-700 dark:hover:text-rose-300"
              >
                Add Cookies →
              </a>
            </div>
          )}

          {/* Select Campaign Dropdown */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#495470] dark:text-[#cbd5e1] block">
                Select Campaign to Process ({activePlatform === 'instagram' ? 'Instagram' : 'YouTube'})
              </label>
              <span className="text-[10px] text-muted-foreground font-mono">
                {eligibleCampaigns.length} eligible
              </span>
            </div>
            <select
              value={selectedCampaignId}
              onChange={(e) => setSelectedCampaignId(e.target.value)}
              className="neu-pressed w-full rounded-xl px-3 py-2.5 text-xs text-foreground cursor-pointer font-medium"
            >
              <option value="">-- Select a Campaign ({activePlatform === 'instagram' ? 'Instagram' : 'YouTube'}) --</option>
              {eligibleCampaigns.map((camp) => (
                <option key={camp.id} value={camp.id}>
                  {camp.name}
                </option>
              ))}
            </select>
            {selectedCampaignId && (() => {
              const camp = campaigns.find((c) => c.id === selectedCampaignId)
              if (!camp) return null
              const guidelines = getPlatformGuidelines(camp.config, activePlatform)
              return (
                <div className="p-2.5 rounded-xl bg-purple-500/5 border border-purple-500/20 text-xs space-y-1 mt-1.5 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between font-semibold text-purple-600 dark:text-purple-400 text-[11px]">
                    <span>Guidelines: {activePlatform === 'instagram' ? 'Instagram' : 'YouTube'}</span>
                    {guidelines.cpm ? <span>CPM: ${guidelines.cpm}</span> : null}
                  </div>
                  {guidelines.mention && (
                    <p className="text-[11px] text-muted-foreground font-mono">
                      Target Mention: <span className="font-bold text-foreground">{guidelines.mention}</span>
                    </p>
                  )}
                  {guidelines.titleGuide && (
                    <p className="text-[10px] text-muted-foreground line-clamp-1">
                      Guidelines: {guidelines.titleGuide}
                    </p>
                  )}
                </div>
              )
            })()}
          </div>

          {/* Action Buttons: Run Now & Schedule Cycle */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={handleRunNow}
              disabled={running}
              className="neu-primary-button py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              {running ? (
                <>
                  <RefreshCw size={13} className="animate-spin" />
                  <span>Queueing...</span>
                </>
              ) : (
                <>
                  <Zap size={14} />
                  <span>🚀 Run Now</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleOpenScheduleModal}
              className="neu-button py-2.5 rounded-xl text-xs font-semibold text-[#495470] dark:text-[#e2e8f0] flex items-center justify-center gap-1.5"
            >
              <Calendar size={14} className="text-purple-600" />
              <span>🗓️ Schedule Cycle</span>
            </button>
          </div>
        </div>

        {/* Right Column: Active Schedules (Screenshot 1 Right) */}
        <div className="lg:col-span-5 neu-flat rounded-3xl p-6 sm:p-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#2b3345] dark:text-[#e2e8f0]">
              Active Schedules
            </h2>
            <button
              type="button"
              onClick={handleClearInactive}
              className="neu-button px-2.5 py-1 rounded-xl text-[10px] font-semibold text-rose-500 hover:text-rose-600 flex items-center gap-1"
            >
              <Trash2 size={11} />
              <span>Clear Inactive</span>
            </button>
          </div>
          <p className="text-[11px] text-[#718096] dark:text-[#94a3b8]">
            List of active automation recurring schedules.
          </p>

          <div className="space-y-3 pt-1">
            {schedules.length === 0 ? (
              <p className="text-xs text-[#718096] dark:text-[#94a3b8] italic py-4">
                No active schedules configured.
              </p>
            ) : (
              schedules.map((sc) => {
                const opt = sc.options || {}
                return (
                  <div key={sc.id} className="neu-pressed rounded-2xl p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#2b3345] dark:text-[#f1f5f9]">
                        {sc.campaign?.name || sc.name || 'Automation Schedule'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-600">
                          Active
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCancelSchedule(sc.id, sc.campaign?.name || sc.name || 'Automation Schedule')}
                          disabled={cancellingScheduleId === sc.id}
                          title="Cancel Schedule"
                          className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10 transition disabled:opacity-50"
                        >
                          {cancellingScheduleId === sc.id ? (
                            <RefreshCw size={12} className="animate-spin" />
                          ) : (
                            <X size={12} />
                          )}
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#6c7a9c] dark:text-[#94a3b8]">
                      Repeat: {opt.repeatDays || 7} days · {opt.timesPerDay || 1}x daily
                    </p>
                    {opt.scheduleTimes?.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {opt.scheduleTimes.map((t: string, idx: number) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 font-mono text-[10px]"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* ── SCHEDULE MODAL (Screenshot 2 Exact Form with Dynamic Times) ──────── */}
      {isScheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="neu-flat rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-black/5 dark:border-white/5 pb-3">
              <h3 className="text-base font-bold text-[#2b3345] dark:text-[#e2e8f0] flex items-center gap-2">
                <span>🗓️</span>
                <span>Schedule Automation Cycle</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsScheduleModalOpen(false)}
                className="text-muted-foreground hover:text-foreground text-sm p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveSchedule} className="space-y-4 text-xs">
              {/* Field 1: Kitna din ke liye lagana hai (Repeat for X number of days) */}
              <div>
                <label className="block text-[11px] font-semibold text-[#495470] dark:text-[#cbd5e1] mb-1">
                  Repeat for X number of days
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  required
                  value={repeatDays}
                  onChange={(e) => setRepeatDays(parseInt(e.target.value) || 1)}
                  className="neu-pressed w-full rounded-xl px-3 py-2 text-xs text-foreground focus:outline-hidden"
                />
              </div>

              {/* Field 2: Din me kitna time run ho (Repeat Y times a day) */}
              <div>
                <label className="block text-[11px] font-semibold text-[#495470] dark:text-[#cbd5e1] mb-1">
                  Repeat Y times a day
                </label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  required
                  value={timesPerDay}
                  onChange={(e) => setTimesPerDay(Math.min(24, Math.max(1, parseInt(e.target.value) || 1)))}
                  className="neu-pressed w-full rounded-xl px-3 py-2 text-xs text-foreground focus:outline-hidden"
                />
              </div>

              {/* Field 3: Auto rerun count on failure */}
              <div>
                <label className="block text-[11px] font-semibold text-[#495470] dark:text-[#cbd5e1] mb-1">
                  Auto rerun count on failure
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={autoRerunCount}
                  onChange={(e) => setAutoRerunCount(parseInt(e.target.value) || 0)}
                  className="neu-pressed w-full rounded-xl px-3 py-2 text-xs text-foreground focus:outline-hidden"
                />
              </div>

              {/* Checkbox Options */}
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-[#495470] dark:text-[#cbd5e1]">
                  <input
                    type="checkbox"
                    checked={cancelOnFailure}
                    onChange={(e) => setCancelOnFailure(e.target.checked)}
                    className="rounded-sm accent-purple-600"
                  />
                  <span>Cancel/Stop run on failure</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-[#495470] dark:text-[#cbd5e1]">
                  <input
                    type="checkbox"
                    checked={runParallel}
                    onChange={(e) => setRunParallel(e.target.checked)}
                    className="rounded-sm accent-purple-600"
                  />
                  <span>Run YT Fixer & Whop in Parallel</span>
                </label>
              </div>

              {/* Field 4 (Dynamic): Jitna times run ho utne times show ho jayein! */}
              <div className="space-y-2 pt-1 border-t border-black/5 dark:border-white/5">
                <label className="block text-[11px] font-bold text-[#2b3345] dark:text-[#e2e8f0]">
                  Set Schedule Times ({timesPerDay} run{timesPerDay > 1 ? 's' : ''} per day)
                </label>

                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {scheduleTimes.map((t, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-3 text-xs">
                      <span className="font-semibold text-[#6c7a9c] dark:text-[#94a3b8] w-16">
                        Time {idx + 1}:
                      </span>
                      <div className="flex items-center gap-2 flex-1">
                        <input
                          type="text"
                          value={t}
                          onChange={(e) => {
                            const updated = [...scheduleTimes]
                            updated[idx] = e.target.value
                            setScheduleTimes(updated)
                          }}
                          placeholder="e.g. 09:00 AM"
                          className="neu-pressed flex-1 rounded-xl px-3 py-1.5 text-xs text-foreground font-mono focus:outline-hidden"
                        />
                        <Clock size={14} className="text-[#6c7a9c]" />
                      </div>
                      <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                        PKT (GMT+5)
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingSchedule}
                  className="neu-primary-button w-full py-2.5 rounded-xl text-xs font-bold tracking-wide"
                >
                  {savingSchedule ? 'Saving Schedule...' : 'Save and Start Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  )
}
