'use client'

import { useState } from 'react'
import { MultiSelectDropdown } from './multi-select-dropdown'
import {
  Tv, Plus, Search, FileText, Upload, Copy,
  Check, ExternalLink, Trash2, Edit3, ArrowUpRight,
  ArrowDownRight, CheckCircle2, XCircle, AlertTriangle,
  Clock, Download, RefreshCw, LayoutGrid, LayoutList,
  Key, ShieldCheck, Eye, EyeOff, Sparkles, AlertCircle,
  Instagram
} from 'lucide-react'

interface ChannelItem {
  id: string
  channelName: string | null
  channelHandle: string | null
  channelEmail?: string | null
  whopEmail?: string | null
  niche: string | null
  clientId: string | null
  platform: string
  status: 'active' | 'inactive' | 'pending' | 'error'
  isDead?: boolean
  extraData?: any
  addedAt: string
  _count?: {
    videoAnalytics: number
    automations?: number
  }
}

interface ChannelsClientProps {
  initialChannels: ChannelItem[]
  stats: {
    totalChannels: number
    addedToday: number
    removedToday: number
    activeCount: number
  }
}

export function ChannelsClient({ initialChannels, stats: initialStats }: ChannelsClientProps) {
  const [channels, setChannels] = useState<ChannelItem[]>(initialChannels)
  const [stats, setStats] = useState(initialStats)
  const [activePlatform, setActivePlatform] = useState<'youtube' | 'instagram'>('youtube')
  const [modalPlatform, setModalPlatform] = useState<'youtube' | 'instagram'>('youtube')
  const [search, setSearch] = useState('')

  const youtubeChannels = channels.filter((c) => (c.platform || 'youtube') === 'youtube')
  const instagramChannels = channels.filter((c) => c.platform === 'instagram')
  const youtubeCount = youtubeChannels.length
  const instagramCount = instagramChannels.length
  const [selectedNiches, setSelectedNiches] = useState<string[]>([])
  const [selectedEmails, setSelectedEmails] = useState<string[]>([])
  const [selectedWhopEmails, setSelectedWhopEmails] = useState<string[]>([])
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table')

  // Extract unique options for dropdowns
  const uniqueNiches = Array.from(new Set(channels.map((c) => c.niche).filter(Boolean))) as string[]
  const uniqueEmails = Array.from(new Set(channels.map((c) => c.channelEmail).filter(Boolean))) as string[]
  const uniqueWhopEmails = Array.from(new Set(channels.map((c) => c.whopEmail).filter(Boolean))) as string[]

  // Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [addTab, setAddTab] = useState<'single' | 'bulk' | 'csv'>('single')

  // Form State (All required fields including channelEmail & whopEmail)
  const [form, setForm] = useState({
    channelName: '',
    channelHandle: '',
    channelEmail: '',
    whopEmail: '',
    niche: '',
    clientId: '',
    clientSecret: '',
    refreshToken: '',
    status: 'active' as 'active' | 'inactive',
  })

  // Password visibility
  const [showSecret, setShowSecret] = useState(false)
  const [showToken, setShowToken] = useState(false)

  // Bulk paste state
  const [bulkText, setBulkText] = useState('')

  // CSV state
  const [csvFile, setCsvFile] = useState<File | null>(null)

  // Already-added YouTube handle verification state
  const [isCheckingHandles, setIsCheckingHandles] = useState(false)
  const [fixingHandleId, setFixingHandleId] = useState<string | null>(null)
  const [handleCheckSummary, setHandleCheckSummary] = useState<{
    total: number
    matched: number
    mismatched: number
    invalid: number
    noHandle: number
  } | null>(null)
  const [handleCheckResults, setHandleCheckResults] = useState<
    Record<
      string,
      {
        status: 'match' | 'mismatch' | 'invalid_token' | 'no_handle'
        tokenHandle: string | null
        tokenTitle: string | null
        error?: string
      }
    >
  >({})
  const [csvParsed, setCsvParsed] = useState<Array<any>>([])

  // Loading & error
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [verifyStatus, setVerifyStatus] = useState<{ tested: boolean; success: boolean; message: string }>({
    tested: false,
    success: false,
    message: '',
  })
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Edit Modal State
  const [editingChannel, setEditingChannel] = useState<ChannelItem | null>(null)
  const [editForm, setEditForm] = useState({
    channelName: '',
    channelHandle: '',
    channelEmail: '',
    whopEmail: '',
    niche: '',
    clientId: '',
    clientSecret: '',
    refreshToken: '',
    status: 'active' as 'active' | 'inactive',
  })
  const [editLoading, setEditLoading] = useState(false)
  const [editError, setEditError] = useState('')
  const [showEditSecret, setShowEditSecret] = useState(false)
  const [showEditToken, setShowEditToken] = useState(false)

  // Multi-select state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Bulk Edit Modal
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false)
  const [bulkEditForm, setBulkEditForm] = useState({
    status: '',
    niche: '',
    channelEmail: '',
    whopEmail: '',
  })
  const [bulkEditLoading, setBulkEditLoading] = useState(false)
  const [bulkEditError, setBulkEditError] = useState('')

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelectAll() {
    if (selectedIds.size === filteredChannels.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filteredChannels.map((c) => c.id)))
    }
  }

  async function handleBulkDelete() {
    if (selectedIds.size === 0) return
    if (!confirm(`Are you sure you want to delete ${selectedIds.size} selected channel(s)?`)) return
    try {
      const res = await fetch('/api/user/channels', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelIds: Array.from(selectedIds) }),
      })
      if (res.ok) {
        setSelectedIds(new Set())
        await refreshChannels()
      }
    } catch (err) {
      console.error(err)
    }
  }

  async function handleBulkEditSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (selectedIds.size === 0) return
    setBulkEditLoading(true)
    setBulkEditError('')

    const updates: Record<string, string> = {}
    if (bulkEditForm.status) updates.status = bulkEditForm.status
    if (bulkEditForm.niche.trim()) updates.niche = bulkEditForm.niche.trim()
    if (bulkEditForm.channelEmail.trim()) updates.channelEmail = bulkEditForm.channelEmail.trim()
    if (bulkEditForm.whopEmail.trim()) updates.whopEmail = bulkEditForm.whopEmail.trim()

    if (Object.keys(updates).length === 0) {
      setBulkEditError('Please fill at least one field to update.')
      setBulkEditLoading(false)
      return
    }

    try {
      const res = await fetch('/api/user/channels', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelIds: Array.from(selectedIds), updates }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Bulk edit failed')

      setSelectedIds(new Set())
      setIsBulkEditOpen(false)
      setBulkEditForm({ status: '', niche: '', channelEmail: '', whopEmail: '' })
      await refreshChannels()
    } catch (err: any) {
      setBulkEditError(err.message || 'Bulk edit failed')
    } finally {
      setBulkEditLoading(false)
    }
  }

  function openEditModal(ch: ChannelItem) {
    setEditingChannel(ch)
    setEditForm({
      channelName: ch.channelName || '',
      channelHandle: ch.channelHandle || '',
      channelEmail: ch.channelEmail || '',
      whopEmail: ch.whopEmail || '',
      niche: ch.niche || '',
      clientId: ch.clientId || '',
      clientSecret: '',
      refreshToken: '',
      status: (ch.status === 'active' ? 'active' : 'inactive') as 'active' | 'inactive',
    })
    setEditError('')
    setShowEditSecret(false)
    setShowEditToken(false)
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!editingChannel) return
    setEditLoading(true)
    setEditError('')

    try {
      const payload: any = {
        channelName: editForm.channelName.trim(),
        channelHandle: editForm.channelHandle.trim(),
        channelEmail: editForm.channelEmail.trim().toLowerCase(),
        whopEmail: editForm.whopEmail.trim().toLowerCase(),
        niche: editForm.niche.trim(),
        clientId: editForm.clientId.trim(),
        status: editForm.status,
      }

      if (editForm.clientSecret.trim()) {
        payload.clientSecret = editForm.clientSecret.trim()
      }
      if (editForm.refreshToken.trim()) {
        payload.refreshToken = editForm.refreshToken.trim()
      }

      const res = await fetch(`/api/user/channels/${editingChannel.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update channel')
      }

      await refreshChannels()
      setEditingChannel(null)
    } catch (err: any) {
      setEditError(err.message || 'Failed to update channel')
    } finally {
      setEditLoading(false)
    }
  }

  function handleCopy(text: string, id: string) {
    navigator.clipboard.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  // Filter channels
  const filteredChannels = channels.filter((c) => {
    const channelPlatform = c.platform || 'youtube'
    if (channelPlatform !== activePlatform) return false

    const q = search.trim().toLowerCase()
    const matchesSearch =
      !q ||
      (c.channelName && c.channelName.toLowerCase().includes(q)) ||
      (c.channelHandle && c.channelHandle.toLowerCase().includes(q)) ||
      (c.niche && c.niche.toLowerCase().includes(q)) ||
      (c.channelEmail && c.channelEmail.toLowerCase().includes(q))

    const matchesNiche = selectedNiches.length === 0 || (c.niche && selectedNiches.includes(c.niche))
    const matchesEmail = selectedEmails.length === 0 || (c.channelEmail && selectedEmails.includes(c.channelEmail))
    const matchesWhopEmail = selectedWhopEmails.length === 0 || (c.whopEmail && selectedWhopEmails.includes(c.whopEmail))

    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'active'
        ? c.status === 'active'
        : c.status !== 'active'

    return matchesSearch && matchesNiche && matchesEmail && matchesWhopEmail && matchesStatus
  })

  async function refreshChannels() {
    try {
      const res = await fetch('/api/user/channels')
      if (res.ok) {
        const data = await res.json()
        setChannels(data.channels)
        setStats(data.stats)
      }
    } catch (err) {
      console.error(err)
    }
  }

  // 1. Single Channel Submit (Tests credentials with Google OAuth or Meta API)
  async function handleSingleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const isInstagram = modalPlatform === 'instagram'
    setVerifyStatus({
      tested: false,
      success: false,
      message: isInstagram ? 'Verifying access token with Meta API...' : 'Verifying refresh token with Google OAuth...',
    })

    const payload = isInstagram
      ? {
          platform: 'instagram',
          channelName: form.channelName.trim(),
          channelHandle: form.channelHandle.trim(),
          channelEmail: form.channelEmail.trim(),
          whopEmail: form.whopEmail.trim(),
          niche: form.niche.trim(),
          accessToken: form.refreshToken.trim(),
          refreshToken: form.refreshToken.trim(),
          clientId: form.clientId.trim() || undefined,
          status: form.status,
        }
      : {
          platform: 'youtube',
          channelName: form.channelName.trim(),
          channelHandle: form.channelHandle.trim(),
          channelEmail: form.channelEmail.trim(),
          whopEmail: form.whopEmail.trim(),
          niche: form.niche.trim(),
          clientId: form.clientId.trim(),
          clientSecret: form.clientSecret.trim(),
          refreshToken: form.refreshToken.trim(),
          status: form.status,
        }

    try {
      const res = await fetch('/api/user/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const result = await res.json()
      if (!res.ok) {
        setVerifyStatus({
          tested: true,
          success: false,
          message: result.error || 'Verification failed. Could not add channel.',
        })
        throw new Error(result.error || 'Failed to add channel')
      }

      await refreshChannels()
      setIsAddModalOpen(false)
      // Reset form
      setForm({
        channelName: '',
        channelHandle: '',
        channelEmail: '',
        whopEmail: '',
        niche: '',
        clientId: '',
        clientSecret: '',
        refreshToken: '',
        status: 'active',
      })
      setVerifyStatus({ tested: false, success: false, message: '' })
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // 2. Bulk Paste Submit
  async function handleBulkSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const lines = bulkText.split('\n').map((l) => l.trim()).filter((l) => l.length > 0)
    if (lines.length === 0) {
      setError('Please paste at least one channel / page.')
      setLoading(false)
      return
    }

    const isInstagram = modalPlatform === 'instagram'
    const parsedChannels = []

    for (const line of lines) {
      const p = (line.includes('|') ? line.split('|') : line.split(',')).map((x) => x.trim())
      if (isInstagram) {
        // Name, Handler, Account Email, Whop Email, Niche, Meta Access Token, (optional) Status
        if (p.length < 6) {
          setError(`Line "${line.slice(0, 30)}..." does not have all required fields for Instagram (Page Name, Handler, Account Email, Whop Email, Niche, Meta Access Token).`)
          setLoading(false)
          return
        }
        parsedChannels.push({
          platform: 'instagram',
          channelName: p[0],
          channelHandle: p[1],
          channelEmail: p[2],
          whopEmail: p[3],
          niche: p[4],
          accessToken: p[5],
          refreshToken: p[5],
          status: (p[6]?.toLowerCase() === 'inactive' ? 'inactive' : 'active') as 'active' | 'inactive',
        })
      } else {
        // YouTube: Name, Handler, Channel Email, Whop Email, Niche, Client_ID, Client_Secret, Refresh_Token, (optional) Status
        if (p.length < 8) {
          setError(`Line "${line.slice(0, 30)}..." does not have all required fields for YouTube (Name, Handler, Channel Email, Whop Email, Niche, Client_ID, Client_Secret, Refresh_Token).`)
          setLoading(false)
          return
        }
        parsedChannels.push({
          platform: 'youtube',
          channelName: p[0],
          channelHandle: p[1],
          channelEmail: p[2],
          whopEmail: p[3],
          niche: p[4],
          clientId: p[5],
          clientSecret: p[6],
          refreshToken: p[7],
          status: (p[8]?.toLowerCase() === 'inactive' ? 'inactive' : 'active') as 'active' | 'inactive',
        })
      }
    }

    try {
      const res = await fetch('/api/user/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channels: parsedChannels }),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'Bulk verification/import failed.')

      await refreshChannels()
      setIsAddModalOpen(false)
      setBulkText('')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // 3. CSV File Handling
  function handleCsvFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setCsvFile(file)
    setError('')

    const reader = new FileReader()
    reader.onload = (evt) => {
      const text = evt.target?.result as string
      if (!text) return

      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0)
      if (lines.length <= 1) {
        setError('CSV file appears empty or only has headers.')
        return
      }

      // Check header
      const headerLine = lines[0].toLowerCase()
      const isHeader = headerLine.includes('channel') || headerLine.includes('client') || headerLine.includes('email') || headerLine.includes('meta') || headerLine.includes('token')
      const startIndex = isHeader ? 1 : 0

      const isInstagram = modalPlatform === 'instagram'
      const parsed: Array<any> = []

      if (isInstagram) {
        let nameIdx = 0
        let handleIdx = 1
        let channelEmailIdx = 2
        let whopEmailIdx = 3
        let nicheIdx = 4
        let tokenIdx = 5
        let statusIdx = 6

        if (isHeader) {
          const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ''))
          headers.forEach((h, idx) => {
            if (h.includes('whop')) whopEmailIdx = idx
            else if (h.includes('email') && !h.includes('whop')) channelEmailIdx = idx
            else if (h.includes('handle') || h.includes('handler')) handleIdx = idx
            else if (h.includes('name') || h.includes('page') || h.includes('channel')) nameIdx = idx
            else if (h.includes('niche')) nicheIdx = idx
            else if (h.includes('token') || h.includes('access')) tokenIdx = idx
            else if (h.includes('status')) statusIdx = idx
          })
        }

        for (let i = startIndex; i < lines.length; i++) {
          const parts = lines[i].split(',').map((p) => p.trim().replace(/^"|"$/g, ''))
          if (parts.length >= 6) {
            parsed.push({
              platform: 'instagram',
              channelName: parts[nameIdx] || parts[0],
              channelHandle: parts[handleIdx] || parts[1],
              channelEmail: parts[channelEmailIdx] || parts[2],
              whopEmail: parts[whopEmailIdx] || parts[3],
              niche: parts[nicheIdx] || parts[4],
              accessToken: parts[tokenIdx] || parts[5],
              refreshToken: parts[tokenIdx] || parts[5],
              status: (parts[statusIdx] || parts[6])?.toLowerCase() === 'inactive' ? 'inactive' : 'active',
            })
          }
        }
      } else {
        let nameIdx = 0
        let handleIdx = 1
        let channelEmailIdx = 2
        let whopEmailIdx = 3
        let nicheIdx = 4
        let clientIdIdx = 5
        let clientSecretIdx = 6
        let refreshTokenIdx = 7
        let statusIdx = 8

        if (isHeader) {
          const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ''))
          headers.forEach((h, idx) => {
            if (h.includes('whop')) whopEmailIdx = idx
            else if (h.includes('channel email') || h.includes('youtube email') || (h.includes('email') && !h.includes('whop'))) channelEmailIdx = idx
            else if (h.includes('handle') || h.includes('handler')) handleIdx = idx
            else if (h.includes('channel name') || h === 'name' || h === 'channel') nameIdx = idx
            else if (h.includes('niche')) nicheIdx = idx
            else if (h.includes('client_id') || h.includes('client id')) clientIdIdx = idx
            else if (h.includes('client secret') || h.includes('client_secret')) clientSecretIdx = idx
            else if (h.includes('refresh') || h.includes('token')) refreshTokenIdx = idx
            else if (h.includes('status')) statusIdx = idx
          })
        }

        for (let i = startIndex; i < lines.length; i++) {
          const parts = lines[i].split(',').map((p) => p.trim().replace(/^"|"$/g, ''))
          if (parts.length >= 8) {
            parsed.push({
              platform: 'youtube',
              channelName: parts[nameIdx] || parts[0],
              channelHandle: parts[handleIdx] || parts[1],
              channelEmail: parts[channelEmailIdx] || parts[2],
              whopEmail: parts[whopEmailIdx] || parts[3],
              niche: parts[nicheIdx] || parts[4],
              clientId: parts[clientIdIdx] || parts[5],
              clientSecret: parts[clientSecretIdx] || parts[6],
              refreshToken: parts[refreshTokenIdx] || parts[7],
              status: (parts[statusIdx] || parts[8])?.toLowerCase() === 'inactive' ? 'inactive' : 'active',
            })
          }
        }
      }

      setCsvParsed(parsed)
    }
    reader.readAsText(file)
  }

  async function handleCsvSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (csvParsed.length === 0) {
      setError(
        modalPlatform === 'instagram'
          ? 'No valid Instagram pages found in CSV file. Ensure all 6 required fields (Page Name, Handler, Account Email, Whop Email, Niche, Meta Access Token) are included.'
          : 'No valid channels found in CSV file. Ensure all 8 required fields (Name, Handler, Channel Email, Whop Email, Niche, Client_ID, Client_Secret, Refresh_Token) are included.'
      )
      return
    }
    setLoading(true)
    setError('')

    try {
      const res = await fetch('/api/user/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channels: csvParsed }),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'CSV import failed.')

      await refreshChannels()
      setIsAddModalOpen(false)
      setCsvFile(null)
      setCsvParsed([])
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function downloadCsvTemplate() {
    if (modalPlatform === 'instagram') {
      const csvContent =
        'data:text/csv;charset=utf-8,Page Name,Instagram Handler,Account Email,Whop Email,Niche,Meta Access Token,Status\nDaily Tech Reels,@DailyTechReels,meta@gmail.com,whopowner@gmail.com,Tech,EAAB...long_lived_token,Active\nGaming Moments,@GamingMoments,creator@gmail.com,whopowner@gmail.com,Gaming,EAAB...long_lived_token,Active\n'
      const encodedUri = encodeURI(csvContent)
      const link = document.createElement('a')
      link.setAttribute('href', encodedUri)
      link.setAttribute('download', 'instagram_pages_template.csv')
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } else {
      const csvContent =
        'data:text/csv;charset=utf-8,Channel Name,Channel Handler,Channel Email,Whop Email,Niche,Client_ID,Client Secret,Refresh Token,Status\nDaily Gaming Clips,@DailyGamingClips,clips@gmail.com,whopowner@gmail.com,Gaming,1234567890-abc.apps.googleusercontent.com,GOCSPX-secret123,1//04xyzRefreshToken...,Active\nTech Daily,@TechDaily,tech@gmail.com,whopowner@gmail.com,Technology,1234567890-abc.apps.googleusercontent.com,GOCSPX-secret123,1//04abcRefreshToken...,Active\n'
      const encodedUri = encodeURI(csvContent)
      const link = document.createElement('a')
      link.setAttribute('href', encodedUri)
      link.setAttribute('download', 'youtube_channels_template.csv')
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    }
  }

  // Status Switcher
  async function handleStatusChange(channelId: string, newStatus: string) {
    try {
      const res = await fetch(`/api/user/channels/${channelId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })
      if (res.ok) {
        setChannels((prev) =>
          prev.map((c) => (c.id === channelId ? { ...c, status: newStatus as any } : c))
        )
      }
    } catch (err) {
      console.error(err)
    }
  }

  // Remove Channel
  async function handleRemoveChannel(channelId: string) {
    if (!confirm('Are you sure you want to remove this channel?')) return
    try {
      const res = await fetch(`/api/user/channels/${channelId}`, { method: 'DELETE' })
      if (res.ok) {
        await refreshChannels()
      }
    } catch (err) {
      console.error(err)
    }
  }

  // Verify already-added YouTube channels' refresh tokens against their saved @handles
  async function handleVerifyAddedHandles() {
    setIsCheckingHandles(true)
    try {
      const selectedYtIds = Array.from(selectedIds).filter((id) =>
        youtubeChannels.some((c) => c.id === id)
      )
      const res = await fetch('/api/user/channels/verify-handles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(selectedYtIds.length > 0 ? { channelIds: selectedYtIds } : {}),
      })
      const data = await res.json()
      if (!res.ok) {
        alert(data.error || 'Failed to verify channel handles')
        return
      }
      const nextMap: Record<string, any> = { ...handleCheckResults }
      for (const r of data.results || []) {
        nextMap[r.id] = {
          status: r.status,
          tokenHandle: r.tokenHandle,
          tokenTitle: r.tokenTitle,
          error: r.error,
        }
      }
      setHandleCheckResults(nextMap)
      setHandleCheckSummary(data.summary || null)
    } catch (err: any) {
      alert(err.message || 'Failed to verify channel handles')
    } finally {
      setIsCheckingHandles(false)
    }
  }

  // Fix mismatched channel handle to match its token's actual YouTube @handle
  async function handleFixChannelHandle(channelId: string, tokenHandle: string) {
    setFixingHandleId(channelId)
    try {
      const normalized = tokenHandle.startsWith('@') ? tokenHandle : `@${tokenHandle}`
      const res = await fetch(`/api/user/channels/${channelId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelHandle: normalized }),
      })
      const data = await res.json()
      if (!res.ok) {
        alert(data.error || 'Failed to update channel handle')
        return
      }
      setChannels((prev) =>
        prev.map((c) => (c.id === channelId ? { ...c, channelHandle: normalized } : c))
      )
      setHandleCheckResults((prev) => ({
        ...prev,
        [channelId]: {
          ...prev[channelId],
          status: 'match',
        },
      }))
    } catch (err: any) {
      alert(err.message || 'Failed to update channel handle')
    } finally {
      setFixingHandleId(null)
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* 4 Metric Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Total Accounts</span>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-500/10 text-red-600 dark:text-red-400">
                <Tv size={10} /> {youtubeCount}
              </span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400">
                <Instagram size={10} /> {instagramCount}
              </span>
            </div>
          </div>
          <p className="text-2xl font-bold text-foreground">{channels.length}</p>
          <span className="text-xs text-muted-foreground">Connected YouTube & Instagram</span>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Added Today</span>
            <ArrowUpRight size={16} className="text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">+{stats.addedToday}</p>
          <span className="text-xs text-muted-foreground">Accounts registered today</span>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Removed Today</span>
            <ArrowDownRight size={16} className="text-rose-500" />
          </div>
          <p className="text-2xl font-bold text-rose-600">-{stats.removedToday}</p>
          <span className="text-xs text-muted-foreground">Accounts detached today</span>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Active Accounts</span>
            <ShieldCheck size={16} className="text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-foreground">{stats.activeCount}</p>
          <span className="text-xs text-muted-foreground">Verified & active for automations</span>
        </div>
      </div>

      {/* Top Platform Switcher Tabs */}
      <div className="flex items-center justify-between border-b border-border pb-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActivePlatform('youtube')}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all ${
              activePlatform === 'youtube'
                ? 'border-red-600 text-red-600 dark:border-red-400 dark:text-red-400'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Tv size={16} />
            <span>YouTube Channels</span>
            <span className="text-xs font-mono px-1.5 py-0.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 font-bold">
              {youtubeCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActivePlatform('instagram')}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all ${
              activePlatform === 'instagram'
                ? 'border-fuchsia-600 text-fuchsia-600 dark:border-fuchsia-400 dark:text-fuchsia-400'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Instagram size={16} />
            <span>Instagram Pages</span>
            <span className="text-xs font-mono px-1.5 py-0.5 rounded-full bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400 font-bold">
              {instagramCount}
            </span>
          </button>
        </div>
      </div>

      {/* Filter and Action Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {/* Niche Multi-Select */}
          <MultiSelectDropdown
            label="Niche"
            placeholder="All Niches"
            options={uniqueNiches}
            selected={selectedNiches}
            onChange={setSelectedNiches}
          />

          {/* Email Multi-Select */}
          <MultiSelectDropdown
            label="Email"
            placeholder="All Emails"
            options={uniqueEmails}
            selected={selectedEmails}
            onChange={setSelectedEmails}
          />

          {/* Whop Email Multi-Select */}
          <MultiSelectDropdown
            label="Whop Email"
            placeholder="All Whop Emails"
            options={uniqueWhopEmails}
            selected={selectedWhopEmails}
            onChange={setSelectedWhopEmails}
          />

          {/* Search channel/page name */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)] whitespace-nowrap">Search:</span>
            <input
              type="text"
              placeholder={activePlatform === 'instagram' ? 'Search page name...' : 'Search channel name...'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="px-3 py-1.5 rounded-xl neu-pressed text-xs text-[var(--text-primary)] focus:outline-none w-44 sm:w-52"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex border border-border rounded-lg p-0.5 bg-muted/40">
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md text-xs transition-colors ${
                viewMode === 'table' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground'
              }`}
              title="Table View"
            >
              <LayoutList size={15} />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-md text-xs transition-colors ${
                viewMode === 'grid' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground'
              }`}
              title="Grid View"
            >
              <LayoutGrid size={15} />
            </button>
          </div>

          {activePlatform === 'youtube' && youtubeCount > 0 && (
            <button
              type="button"
              onClick={handleVerifyAddedHandles}
              disabled={isCheckingHandles}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors disabled:opacity-50"
              title="Check if each YouTube channel's saved @handle matches its Refresh Token's actual YouTube channel"
            >
              {isCheckingHandles ? (
                <RefreshCw size={14} className="animate-spin" />
              ) : (
                <ShieldCheck size={14} />
              )}
              <span>
                {isCheckingHandles
                  ? 'Checking...'
                  : selectedIds.size > 0
                  ? `Check Handles (${selectedIds.size})`
                  : 'Check Token Handles'}
              </span>
            </button>
          )}

          <button
            onClick={() => {
              setModalPlatform(activePlatform)
              setIsAddModalOpen(true)
              setError('')
              setVerifyStatus({ tested: false, success: false, message: '' })
            }}
            className={`flex items-center justify-center gap-2 px-4 py-2 text-white rounded-lg text-sm font-semibold transition-colors shadow-sm ${
              activePlatform === 'instagram'
                ? 'bg-gradient-to-r from-purple-600 via-pink-600 to-rose-600 hover:opacity-90'
                : 'bg-primary hover:bg-primary/90 text-primary-foreground'
            }`}
          >
            <Plus size={16} />
            {activePlatform === 'instagram' ? 'Add Instagram Page' : 'Add YouTube Channel'}
          </button>
        </div>
      </div>

      {/* Handle Verification Summary Banner */}
      {handleCheckSummary && activePlatform === 'youtube' && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border border-border bg-card shadow-xs text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-foreground">
              Checked {handleCheckSummary.total} YouTube channel(s):
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
              <CheckCircle2 size={12} /> {handleCheckSummary.matched} Matched
            </span>
            {handleCheckSummary.mismatched > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold">
                <XCircle size={12} /> {handleCheckSummary.mismatched} Mismatched
              </span>
            )}
            {handleCheckSummary.invalid > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold">
                <AlertTriangle size={12} /> {handleCheckSummary.invalid} Invalid Token
              </span>
            )}
            {handleCheckSummary.noHandle > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-semibold">
                {handleCheckSummary.noHandle} No YT @handle
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setHandleCheckSummary(null)}
            className="text-muted-foreground hover:text-foreground text-xs font-medium"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Channels Table / Grid */}
      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="flex items-center gap-3 px-4 py-2.5 bg-primary/5 border border-primary/20 rounded-xl animate-in fade-in slide-in-from-top-2 duration-200">
          <span className="text-sm font-semibold text-primary">{selectedIds.size} selected</span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              onClick={() => {
                setBulkEditForm({ status: '', niche: '', channelEmail: '', whopEmail: '' })
                setBulkEditError('')
                setIsBulkEditOpen(true)
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-background hover:bg-muted text-foreground transition-colors"
            >
              <Edit3 size={13} />
              Bulk Edit
            </button>
            <button
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20 border border-destructive/20 transition-colors"
            >
              <Trash2 size={13} />
              Delete Selected
            </button>
            <button
              onClick={() => setSelectedIds(new Set())}
              className="text-xs text-muted-foreground hover:text-foreground px-2 py-1.5 transition-colors"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {viewMode === 'table' ? (
        <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                  <th className="w-8 px-2 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={filteredChannels.length > 0 && selectedIds.size === filteredChannels.length}
                      onChange={toggleSelectAll}
                      className="w-3.5 h-3.5 rounded border-border text-primary focus:ring-primary/30 cursor-pointer"
                    />
                  </th>
                  <th className="text-left px-3 py-3 font-medium">
                    {activePlatform === 'instagram' ? 'Page & Handle' : 'Channel & Handle'}
                  </th>
                  <th className="text-left px-3 py-3 font-medium">Niche</th>
                  <th className="text-left px-3 py-3 font-medium">
                    {activePlatform === 'instagram' ? 'Account Email' : 'YouTube Email'}
                  </th>
                  <th className="text-left px-3 py-3 font-medium">Whop Email</th>
                  <th className="text-left px-3 py-3 font-medium">Status</th>
                  <th className="text-right px-3 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredChannels.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">
                      {activePlatform === 'instagram'
                        ? 'No Instagram pages found. Click "+ Add Instagram Page" to connect.'
                        : 'No channels found. Click "+ Add YouTube Channel" to register a YouTube channel.'}
                    </td>
                  </tr>
                ) : (
                  filteredChannels.map((ch) => (
                    <tr key={ch.id} className={`hover:bg-muted/20 transition-colors ${selectedIds.has(ch.id) ? 'bg-primary/5' : ''}`}>
                      {/* Checkbox */}
                      <td className="w-8 px-2 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(ch.id)}
                          onChange={() => toggleSelect(ch.id)}
                          className="w-3.5 h-3.5 rounded border-border text-primary focus:ring-primary/30 cursor-pointer"
                        />
                      </td>

                      {/* Name & Handler Consolidated */}
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              ch.platform === 'instagram'
                                ? 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400'
                                : 'bg-red-500/10 text-red-600 dark:text-red-400'
                            }`}
                          >
                            {ch.platform === 'instagram' ? <Instagram size={16} /> : <Tv size={16} />}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground text-xs truncate max-w-[170px]" title={ch.channelName || ''}>
                              {ch.channelName || (ch.platform === 'instagram' ? 'Instagram Page' : 'YouTube Channel')}
                            </p>
                            <div className="flex items-center gap-1 font-mono text-[11px] text-primary">
                              <span className="truncate max-w-[130px]">{ch.channelHandle || '—'}</span>
                              {ch.channelHandle && (
                                <button
                                  onClick={() => handleCopy(ch.channelHandle!, `hnd-${ch.id}`)}
                                  className="text-muted-foreground hover:text-foreground shrink-0 p-0.5"
                                  title="Copy Handler"
                                >
                                  {copiedId === `hnd-${ch.id}` ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                                </button>
                              )}
                              {ch.isDead && (
                                <span
                                  className="ml-1 inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-500 border border-rose-500/20"
                                  title="Low views: <100 views across latest 10 videos. Informational only — uploads remain active."
                                >
                                  Dead
                                </span>
                              )}
                            </div>
                            {ch.platform !== 'instagram' && handleCheckResults[ch.id] && (() => {
                              const hc = handleCheckResults[ch.id]
                              if (hc.status === 'match') {
                                return (
                                  <span className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                    <CheckCircle2 size={10} /> Token Match
                                  </span>
                                )
                              }
                              if (hc.status === 'mismatch') {
                                return (
                                  <div className="mt-0.5 flex items-center gap-1 flex-wrap">
                                    <span
                                      className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                                      title={`Refresh token belongs to ${hc.tokenHandle} (${hc.tokenTitle || ''})`}
                                    >
                                      <XCircle size={10} /> Token is {hc.tokenHandle}
                                    </span>
                                    {hc.tokenHandle && (
                                      <button
                                        type="button"
                                        onClick={() => handleFixChannelHandle(ch.id, hc.tokenHandle!)}
                                        disabled={fixingHandleId === ch.id}
                                        className="text-[10px] font-semibold text-primary hover:underline disabled:opacity-50"
                                        title={`Update saved handle to ${hc.tokenHandle}`}
                                      >
                                        {fixingHandleId === ch.id ? 'Fixing...' : 'Fix'}
                                      </button>
                                    )}
                                  </div>
                                )
                              }
                              if (hc.status === 'invalid_token') {
                                return (
                                  <span
                                    className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                                    title={hc.error || 'Refresh token invalid'}
                                  >
                                    <AlertTriangle size={10} /> Invalid Token
                                  </span>
                                )
                              }
                              return (
                                <span
                                  className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-medium bg-muted text-muted-foreground"
                                  title={hc.error || 'No @handle returned by YouTube API'}
                                >
                                  No YT @handle
                                </span>
                              )
                            })()}
                          </div>
                        </div>
                      </td>

                      {/* Niche */}
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-muted font-medium text-foreground">
                          {ch.niche || 'General'}
                        </span>
                      </td>

                      {/* YouTube Email */}
                      <td className="px-3 py-2.5">
                        <span className="text-[11px] font-mono text-muted-foreground truncate max-w-[140px] block" title={ch.channelEmail || ''}>
                          {ch.channelEmail || '—'}
                        </span>
                      </td>

                      {/* Whop Email */}
                      <td className="px-3 py-2.5">
                        <span className="text-[11px] font-mono text-purple-600 dark:text-purple-400 font-medium truncate max-w-[140px] block" title={ch.whopEmail || ''}>
                          {ch.whopEmail || '—'}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <select
                          value={ch.status === 'active' ? 'active' : 'inactive'}
                          onChange={(e) => handleStatusChange(ch.id, e.target.value)}
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer ${
                            ch.status === 'active'
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                              : 'bg-muted text-muted-foreground border-border'
                          }`}
                        >
                          <option value="active">Active</option>
                          <option value="inactive">Not Active</option>
                        </select>
                      </td>

                      {/* Actions */}
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(ch)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md border border-border bg-background hover:bg-muted text-foreground transition-colors shadow-2xs"
                            title="Edit Channel"
                          >
                            <Edit3 size={12} className="text-primary" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveChannel(ch.id)}
                            className="p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-md transition-colors"
                            title="Remove Channel"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Grid Card View */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredChannels.length === 0 ? (
            <div className="col-span-full bg-card border border-border rounded-xl p-12 text-center text-muted-foreground">
              {activePlatform === 'instagram' ? 'No Instagram pages found.' : 'No YouTube channels found.'}
            </div>
          ) : (
            filteredChannels.map((ch) => (
              <div key={ch.id} className={`bg-card border rounded-xl p-5 space-y-3 shadow-xs ${selectedIds.has(ch.id) ? 'border-primary/40 bg-primary/5' : 'border-border'}`}>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(ch.id)}
                      onChange={() => toggleSelect(ch.id)}
                      className="w-4 h-4 rounded border-border text-primary focus:ring-primary/30 cursor-pointer mt-1"
                    />
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                        ch.platform === 'instagram'
                          ? 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400'
                          : 'bg-red-500/10 text-red-600 dark:text-red-400'
                      }`}
                    >
                      {ch.platform === 'instagram' ? <Instagram size={18} /> : <Tv size={18} />}
                    </div>
                    <div>
                      <h4 className="font-semibold text-foreground text-sm truncate max-w-[170px]">
                        {ch.channelName || (ch.platform === 'instagram' ? 'Instagram Page' : 'YouTube Channel')}
                      </h4>
                      <p className="text-xs text-primary font-mono truncate max-w-[170px]">
                        {ch.channelHandle}
                      </p>
                      {ch.platform !== 'instagram' && handleCheckResults[ch.id] && (() => {
                        const hc = handleCheckResults[ch.id]
                        if (hc.status === 'match') {
                          return (
                            <span className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              <CheckCircle2 size={10} /> Token Match
                            </span>
                          )
                        }
                        if (hc.status === 'mismatch') {
                          return (
                            <div className="mt-0.5 flex items-center gap-1 flex-wrap">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                <XCircle size={10} /> Token is {hc.tokenHandle}
                              </span>
                              {hc.tokenHandle && (
                                <button
                                  type="button"
                                  onClick={() => handleFixChannelHandle(ch.id, hc.tokenHandle!)}
                                  disabled={fixingHandleId === ch.id}
                                  className="text-[10px] font-semibold text-primary hover:underline disabled:opacity-50"
                                >
                                  {fixingHandleId === ch.id ? 'Fixing...' : 'Fix'}
                                </button>
                              )}
                            </div>
                          )
                        }
                        if (hc.status === 'invalid_token') {
                          return (
                            <span className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              <AlertTriangle size={10} /> Invalid Token
                            </span>
                          )
                        }
                        return null
                      })()}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(ch)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md border border-border bg-background hover:bg-muted text-foreground transition-colors shadow-2xs"
                      title="Edit Channel"
                    >
                      <Edit3 size={12} className="text-primary" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveChannel(ch.id)}
                      className="text-muted-foreground hover:text-destructive p-1 rounded hover:bg-destructive/10 transition-colors"
                      title="Remove Channel"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-border text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground font-medium">
                        {ch.niche || 'General'}
                      </span>
                      {ch.isDead && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-500 border border-rose-500/20"
                          title="Low views: <100 views across latest 10 videos. Informational only — uploads remain active."
                        >
                          Dead
                        </span>
                      )}
                    </div>
                    <select
                      value={ch.status === 'active' ? 'active' : 'inactive'}
                      onChange={(e) => handleStatusChange(ch.id, e.target.value)}
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer ${
                        ch.status === 'active'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                          : 'bg-muted text-muted-foreground border-border'
                      }`}
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Not Active</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-muted-foreground">
                    <div className="truncate" title={ch.channelEmail || ''}>
                      <span className="font-medium text-foreground/70">Email:</span> {ch.channelEmail || '—'}
                    </div>
                    <div className="truncate" title={ch.whopEmail || ''}>
                      <span className="font-medium text-foreground/70">Whop:</span> {ch.whopEmail || '—'}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Add Channels Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-xl max-w-xl w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-lg font-bold text-foreground">
                  {modalPlatform === 'instagram' ? 'Connect Instagram Page' : 'Add YouTube Channel'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {modalPlatform === 'instagram'
                    ? 'Credentials are automatically tested with Meta Graph API to verify the access token.'
                    : 'Credentials are automatically tested with Google OAuth to verify the refresh token.'}
                </p>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-muted-foreground hover:text-foreground text-sm"
              >
                ✕
              </button>
            </div>

            {/* Platform Selector Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-muted/60 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setModalPlatform('youtube')
                  setError('')
                  setVerifyStatus({ tested: false, success: false, message: '' })
                }}
                className={`py-2 px-3 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
                  modalPlatform === 'youtube'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Tv size={15} /> YouTube Channel
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalPlatform('instagram')
                  setError('')
                  setVerifyStatus({ tested: false, success: false, message: '' })
                }}
                className={`py-2 px-3 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
                  modalPlatform === 'instagram'
                    ? 'bg-gradient-to-r from-purple-600 via-pink-600 to-rose-600 text-white shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Instagram size={15} /> Instagram Page
              </button>
            </div>

            {/* Method Tabs */}
            <div className="grid grid-cols-3 gap-2 bg-muted/40 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setAddTab('single')}
                className={`py-1.5 px-3 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                  addTab === 'single' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground'
                }`}
              >
                <Plus size={13} /> Single Add
              </button>
              <button
                type="button"
                onClick={() => setAddTab('bulk')}
                className={`py-1.5 px-3 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                  addTab === 'bulk' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground'
                }`}
              >
                <FileText size={13} /> Bulk Paste
              </button>
              <button
                type="button"
                onClick={() => setAddTab('csv')}
                className={`py-1.5 px-3 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                  addTab === 'csv' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground'
                }`}
              >
                <Upload size={13} /> CSV Upload
              </button>
            </div>

            {/* Error / Feedback banners */}
            {error && (
              <div className="p-3 text-xs bg-destructive/10 text-destructive rounded-lg border border-destructive/20 flex items-start gap-2">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {verifyStatus.tested && (
              <div
                className={`p-3 text-xs rounded-lg border flex items-start gap-2 ${
                  verifyStatus.success
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                    : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                }`}
              >
                {verifyStatus.success ? <CheckCircle2 size={16} className="shrink-0 mt-0.5" /> : <AlertTriangle size={16} className="shrink-0 mt-0.5" />}
                <span>{verifyStatus.message}</span>
              </div>
            )}

            {/* TAB 1: Single Add */}
            {addTab === 'single' && (
              <form onSubmit={handleSingleSubmit} className="space-y-3.5">
                {/* 1. Name & 2. Handler */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">
                      {modalPlatform === 'instagram' ? 'Instagram Page Name *' : 'Channel Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={modalPlatform === 'instagram' ? 'e.g. Daily Tech Reels' : 'e.g. Daily Gaming Clips'}
                      value={form.channelName}
                      onChange={(e) => setForm({ ...form, channelName: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">
                      {modalPlatform === 'instagram' ? 'Instagram Handle *' : 'Channels Handler *'}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="@ChannelHandle"
                      value={form.channelHandle}
                      onChange={(e) => setForm({ ...form, channelHandle: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                {/* Email & Whop Email */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">
                      {modalPlatform === 'instagram' ? 'Account Email *' : 'Channels Email (YouTube) *'}
                    </label>
                    <input
                      type="email"
                      required
                      placeholder={modalPlatform === 'instagram' ? 'e.g. igaccount@gmail.com' : 'e.g. ytaccount@gmail.com'}
                      value={form.channelEmail}
                      onChange={(e) => setForm({ ...form, channelEmail: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">
                      Whop Email *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. whopaccount@gmail.com"
                      value={form.whopEmail}
                      onChange={(e) => setForm({ ...form, whopEmail: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                {/* Niche & Status */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Niche *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Gaming, Tech, Finance, Entertainment"
                      value={form.niche}
                      onChange={(e) => setForm({ ...form, niche: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Status</label>
                    <select
                      value={form.status}
                      onChange={(e: any) => setForm({ ...form, status: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="active">Active (Ready for Automations)</option>
                      <option value="inactive">Not Active</option>
                    </select>
                  </div>
                </div>

                {/* Credentials block based on platform */}
                {modalPlatform === 'instagram' ? (
                  <div className="space-y-3 p-3 bg-muted/30 rounded-lg border border-border">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-foreground">
                          Meta Long-Lived Access Token *
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowToken(!showToken)}
                          className="text-[11px] text-primary hover:underline flex items-center gap-1"
                        >
                          {showToken ? <EyeOff size={11} /> : <Eye size={11} />}
                          {showToken ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        required
                        placeholder="EAABw... (Meta Long-Lived User or Page Access Token)"
                        value={form.refreshToken}
                        onChange={(e) => setForm({ ...form, refreshToken: e.target.value })}
                        className="w-full p-2.5 bg-background border border-input rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Needs <code className="font-mono">instagram_basic</code> &amp; <code className="font-mono">instagram_content_publish</code> permissions.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1">
                        Instagram User / Page ID (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 17841400... (Leave blank to auto-detect from token)"
                        value={form.clientId}
                        onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                        className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    {/* 4. Client_ID */}
                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1">Client_ID *</label>
                      <input
                        type="text"
                        required
                        placeholder="xxxx.apps.googleusercontent.com"
                        value={form.clientId}
                        onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                        className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>

                    {/* 5. Client Secret */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-foreground">Client Secret *</label>
                        <button
                          type="button"
                          onClick={() => setShowSecret(!showSecret)}
                          className="text-[11px] text-primary hover:underline flex items-center gap-1"
                        >
                          {showSecret ? <EyeOff size={11} /> : <Eye size={11} />}
                          {showSecret ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      <input
                        type={showSecret ? 'text' : 'password'}
                        required
                        placeholder="GOCSPX-xxxx..."
                        value={form.clientSecret}
                        onChange={(e) => setForm({ ...form, clientSecret: e.target.value })}
                        className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>

                    {/* 6. Refresh Token */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-foreground">Refresh Token *</label>
                        <button
                          type="button"
                          onClick={() => setShowToken(!showToken)}
                          className="text-[11px] text-primary hover:underline flex items-center gap-1"
                        >
                          {showToken ? <EyeOff size={11} /> : <Eye size={11} />}
                          {showToken ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        required
                        placeholder="1//04xxxx..."
                        value={form.refreshToken}
                        onChange={(e) => setForm({ ...form, refreshToken: e.target.value })}
                        className="w-full p-2.5 bg-background border border-input rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                  </>
                )}

                {/* Submit & Auto-Test Action Bar */}
                <div className="pt-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-t border-border">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-primary shrink-0" />
                    <span>
                      {modalPlatform === 'instagram'
                        ? 'Automatically tests with Meta Graph API on click'
                        : 'Automatically tests with Google OAuth on click'}
                    </span>
                  </div>

                  <div className="flex gap-2 w-full sm:w-auto justify-end">
                    <button
                      type="button"
                      onClick={() => setIsAddModalOpen(false)}
                      className="px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-white rounded-lg text-sm font-semibold transition-colors shadow-sm disabled:opacity-50 ${
                        modalPlatform === 'instagram'
                          ? 'bg-gradient-to-r from-purple-600 via-pink-600 to-rose-600 hover:opacity-90'
                          : 'bg-primary hover:bg-primary/90 text-primary-foreground'
                      }`}
                    >
                      {loading && <RefreshCw size={14} className="animate-spin" />}
                      {loading
                        ? modalPlatform === 'instagram' ? 'Verifying with Meta...' : 'Verifying with Google...'
                        : modalPlatform === 'instagram' ? 'Add Instagram Page' : 'Add YouTube Channel'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* TAB 2: Bulk Multi-Line Paste */}
            {addTab === 'bulk' && (
              <form onSubmit={handleBulkSubmit} className="space-y-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-foreground">
                      {modalPlatform === 'instagram' ? 'Paste Instagram Pages (Comma separated per line) *' : 'Paste Channels (Comma separated per line) *'}
                    </label>
                    <span className="text-xs font-semibold text-primary font-mono">
                      {bulkText.split('\n').filter((l) => l.trim().length > 0).length} accounts
                    </span>
                  </div>
                  <textarea
                    rows={7}
                    required
                    placeholder={
                      modalPlatform === 'instagram'
                        ? `Daily Reels, @dailyreels, igaccount1@gmail.com, whop@gmail.com, Gaming, EAABw_long_lived_token_1, Active\nTech Hub, @techhub, igaccount2@gmail.com, whop@gmail.com, Tech, EAABw_long_lived_token_2, Active`
                        : `Daily Clips, @DailyClips, clips@gmail.com, whop@gmail.com, Gaming, Client_ID_1, Client_Secret_1, Refresh_Token_1, Active\nTech Hub, @TechHub, tech@gmail.com, whop@gmail.com, Tech, Client_ID_2, Client_Secret_2, Refresh_Token_2, Active`
                    }
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    className="w-full p-3 bg-background border border-input rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring leading-relaxed"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {modalPlatform === 'instagram' ? (
                      <>Format: <code className="font-mono">Name, Handle, Account Email, Whop Email, Niche, Long_Lived_Access_Token, Status, [Optional IG_User_ID]</code></>
                    ) : (
                      <>Format: <code className="font-mono">Name, Handler, Channel Email, Whop Email, Niche, Client_ID, Client_Secret, Refresh_Token, Status</code></>
                    )}
                  </p>
                </div>

                <div className="flex gap-2 justify-end pt-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 disabled:opacity-50"
                  >
                    {loading ? 'Verifying All & Importing...' : 'Verify & Import All'}
                  </button>
                </div>
              </form>
            )}

            {/* TAB 3: CSV Upload */}
            {addTab === 'csv' && (
              <form onSubmit={handleCsvSubmit} className="space-y-4">
                <div className="flex items-center justify-between bg-muted/30 p-3 rounded-lg border border-border">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      Download {modalPlatform === 'instagram' ? 'Instagram' : 'YouTube'} CSV Template
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {modalPlatform === 'instagram'
                        ? 'Template includes Name, Handle, Account Email, Whop Email, Niche, Meta Access Token, Status, IG User ID.'
                        : 'Template includes all 9 fields (including Channel Email & Whop Email) with sample data.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={downloadCsvTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-background border border-border rounded-lg text-xs font-semibold hover:bg-muted transition-colors"
                  >
                    <Download size={13} />
                    Download Template
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1.5">
                    Select CSV File (.csv) *
                  </label>
                  <input
                    type="file"
                    accept=".csv"
                    required
                    onChange={handleCsvFileChange}
                    className="w-full text-xs text-muted-foreground file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 cursor-pointer border border-input rounded-lg bg-background p-1"
                  />
                </div>

                {/* CSV Preview */}
                {csvParsed.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-foreground">
                      Preview ({csvParsed.length} {modalPlatform === 'instagram' ? 'pages' : 'channels'} ready to verify & import):
                    </span>
                    <div className="max-h-40 overflow-y-auto border border-border rounded-lg bg-muted/20 text-xs">
                      <table className="w-full">
                        <thead className="bg-muted/50 border-b border-border text-muted-foreground text-left">
                          <tr>
                            <th className="p-2">Name</th>
                            <th className="p-2">Handle</th>
                            <th className="p-2">{modalPlatform === 'instagram' ? 'Account Email' : 'Channel Email'}</th>
                            <th className="p-2">Whop Email</th>
                            <th className="p-2">Niche</th>
                            <th className="p-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {csvParsed.map((row, i) => (
                            <tr key={i}>
                              <td className="p-2 font-medium">{row.channelName}</td>
                              <td className="p-2 font-mono text-primary">{row.channelHandle}</td>
                              <td className="p-2 text-muted-foreground">{row.channelEmail}</td>
                              <td className="p-2 text-muted-foreground">{row.whopEmail}</td>
                              <td className="p-2">{row.niche}</td>
                              <td className="p-2 capitalize">{row.status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="flex gap-2 justify-end pt-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddModalOpen(false)
                      setCsvFile(null)
                      setCsvParsed([])
                    }}
                    className="px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading || csvParsed.length === 0}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 disabled:opacity-50"
                  >
                    {loading ? 'Verifying & Importing...' : `Verify & Import ${csvParsed.length} Channels`}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Edit Channel Modal */}
      {editingChannel && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-xl max-w-xl w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                  <Edit3 size={18} className="text-primary" />
                  {editingChannel.platform === 'instagram' ? 'Edit Instagram Page' : 'Edit YouTube Channel'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {editingChannel.platform === 'instagram'
                    ? 'Update page metadata or enter a new Meta Access Token to re-verify.'
                    : 'Update channel metadata or enter new Google OAuth credentials to re-verify.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingChannel(null)}
                className="text-muted-foreground hover:text-foreground text-sm"
              >
                ✕
              </button>
            </div>

            {/* Error Banner */}
            {editError && (
              <div className="p-3 text-xs bg-destructive/10 text-destructive rounded-lg border border-destructive/20 flex items-start gap-2">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="space-y-3.5">
              {/* Channel Name & Handler */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    {editingChannel.platform === 'instagram' ? 'Instagram Page Name *' : 'Channel Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={editingChannel.platform === 'instagram' ? 'e.g. Daily Tech Reels' : 'e.g. Daily Gaming Clips'}
                    value={editForm.channelName}
                    onChange={(e) => setEditForm({ ...editForm, channelName: e.target.value })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    {editingChannel.platform === 'instagram' ? 'Instagram Handle *' : 'Channels Handler *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="@ChannelHandle"
                    value={editForm.channelHandle}
                    onChange={(e) => setEditForm({ ...editForm, channelHandle: e.target.value })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>

              {/* Email & Whop Email */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    {editingChannel.platform === 'instagram' ? 'Account Email *' : 'Channel / YouTube Email *'}
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="creator@gmail.com"
                    value={editForm.channelEmail}
                    onChange={(e) => setEditForm({ ...editForm, channelEmail: e.target.value })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Whop Account Email *</label>
                  <input
                    type="email"
                    required
                    placeholder="whop_creator@gmail.com"
                    value={editForm.whopEmail}
                    onChange={(e) => setEditForm({ ...editForm, whopEmail: e.target.value })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>

              {/* Niche & Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Niche *</label>
                  <input
                    type="text"
                    required
                    placeholder="Gaming, Tech, Fitness..."
                    value={editForm.niche}
                    onChange={(e) => setEditForm({ ...editForm, niche: e.target.value })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Status</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value as 'active' | 'inactive' })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Not Active</option>
                  </select>
                </div>
              </div>

              {editingChannel.platform === 'instagram' ? (
                <>
                  {/* Instagram User ID / Business Account ID */}
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">
                      Instagram User / Page ID (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 17841400... (Leave blank to keep existing or auto-detect)"
                      value={editForm.clientId}
                      onChange={(e) => setEditForm({ ...editForm, clientId: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>

                  {/* Update Meta Access Token (Optional) */}
                  <div className="bg-muted/30 p-3 rounded-lg border border-border space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Key size={14} className="text-primary" />
                      <span>Update Meta Access Token (Optional)</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Leave blank to keep existing access token. If provided, it will be verified with Meta Graph API.
                    </p>

                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1">New Meta Long-Lived Access Token</label>
                      <div className="relative">
                        <input
                          type={showEditToken ? 'text' : 'password'}
                          placeholder="Leave blank to keep existing token"
                          value={editForm.refreshToken}
                          onChange={(e) => setEditForm({ ...editForm, refreshToken: e.target.value })}
                          className="w-full px-3 py-2 pr-10 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEditToken(!showEditToken)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          {showEditToken ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Client ID */}
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Google OAuth Client ID</label>
                    <input
                      type="text"
                      placeholder="xxxx.apps.googleusercontent.com"
                      value={editForm.clientId}
                      onChange={(e) => setEditForm({ ...editForm, clientId: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>

                  {/* Client Secret & Refresh Token (Optional for update) */}
                  <div className="bg-muted/30 p-3 rounded-lg border border-border space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Key size={14} className="text-primary" />
                      <span>Update OAuth Credentials (Optional)</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Leave Client Secret & Refresh Token empty if you wish to keep the existing credentials. If provided, they will be verified against Google OAuth.
                    </p>

                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1">New Client Secret</label>
                      <div className="relative">
                        <input
                          type={showEditSecret ? 'text' : 'password'}
                          placeholder="Leave blank to keep existing secret"
                          value={editForm.clientSecret}
                          onChange={(e) => setEditForm({ ...editForm, clientSecret: e.target.value })}
                          className="w-full px-3 py-2 pr-10 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEditSecret(!showEditSecret)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          {showEditSecret ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1">New Refresh Token</label>
                      <div className="relative">
                        <input
                          type={showEditToken ? 'text' : 'password'}
                          placeholder="Leave blank to keep existing token"
                          value={editForm.refreshToken}
                          onChange={(e) => setEditForm({ ...editForm, refreshToken: e.target.value })}
                          className="w-full px-3 py-2 pr-10 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEditToken(!showEditToken)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          {showEditToken ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Modal Actions */}
              <div className="flex gap-2 justify-end pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setEditingChannel(null)}
                  className="px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editLoading}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2"
                >
                  {editLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Edit Modal */}
      {isBulkEditOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-lg font-bold text-foreground">Bulk Edit Channels</h3>
                <p className="text-xs text-muted-foreground">
                  Update {selectedIds.size} selected channel(s). Only filled fields will be updated.
                </p>
              </div>
              <button
                onClick={() => setIsBulkEditOpen(false)}
                className="text-muted-foreground hover:text-foreground text-sm"
              >
                ✕
              </button>
            </div>

            {bulkEditError && (
              <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive text-sm">
                {bulkEditError}
              </div>
            )}

            <form onSubmit={handleBulkEditSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Status</label>
                <select
                  value={bulkEditForm.status}
                  onChange={(e) => setBulkEditForm({ ...bulkEditForm, status: e.target.value })}
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary"
                >
                  <option value="">— No Change —</option>
                  <option value="active">Active</option>
                  <option value="inactive">Not Active</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Niche</label>
                <input
                  type="text"
                  value={bulkEditForm.niche}
                  onChange={(e) => setBulkEditForm({ ...bulkEditForm, niche: e.target.value })}
                  placeholder="Leave empty to keep current"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Email</label>
                <input
                  type="email"
                  value={bulkEditForm.channelEmail}
                  onChange={(e) => setBulkEditForm({ ...bulkEditForm, channelEmail: e.target.value })}
                  placeholder="Leave empty to keep current"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Whop Email</label>
                <input
                  type="email"
                  value={bulkEditForm.whopEmail}
                  onChange={(e) => setBulkEditForm({ ...bulkEditForm, whopEmail: e.target.value })}
                  placeholder="Leave empty to keep current"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsBulkEditOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkEditLoading}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2"
                >
                  {bulkEditLoading ? 'Updating...' : `Update ${selectedIds.size} Channel(s)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
