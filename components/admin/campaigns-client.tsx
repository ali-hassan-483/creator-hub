'use client'

import { useState, useEffect } from 'react'
import {
  Megaphone, Plus, Search, Trash2, Users,
  CheckCircle2, PauseCircle, Clock, AlertCircle,
  Eye, Settings, Layers, Download, Sparkles, RefreshCw,
  FileSpreadsheet, FileJson, Check, ExternalLink, HelpCircle,
  Type, Palette, Film, Captions, Link as LinkIcon, Image, Sliders, Upload, Edit,
  Loader2, HardDriveDownload, CircleAlert, Wand2
} from 'lucide-react'
import { CampaignPreviewMockup } from './campaign-preview-mockup'
import { getCampaignPlatforms, getPlatformGuidelines, Platform } from '@/lib/platform-config'

interface UserOption {
  id: string
  name: string | null
  email: string
}

interface CampaignItem {
  id: string
  name: string
  description: string | null
  status: 'draft' | 'active' | 'paused' | 'ended'
  minViews: number | null
  config: any
  createdAt: string
  assignedUsers: UserOption[]
  pendingTasksCount: number
  automationsCount: number
  earningsCount: number
  availableClips?: number
  sourceFilesCount?: number
}

interface CampaignsClientProps {
  initialCampaigns: CampaignItem[]
  allUsers: UserOption[]
}

const defaultFormState = {
  // AI brief scanner
  briefText: '',

  // Target Platforms
  platformOption: 'youtube' as 'youtube' | 'instagram' | 'both',
  supportedPlatforms: ['youtube'] as ('youtube' | 'instagram')[],

  // Identity (Screenshot 1)
  name: '',
  niche: '',
  status: 'active' as 'draft' | 'active' | 'paused' | 'ended',
  readyToPost: 'no' as 'no' | 'yes',
  readyToPostSubtitles: 'no' as 'no' | 'yes',
  readyToPostLogo: 'no' as 'no' | 'yes',
  subcampaignGid: '',
  submissionLink: '',

  // Rules & Source Material (Screenshot 2)
  fixYoutubeMentions: 'no' as 'no' | 'yes',
  youtubeMentionChannel: '',
  fixInstagramMentions: 'no' as 'no' | 'yes',
  whopChannelName: '',
  cpm: '',
  enablePendingTasks: 'disabled' as 'disabled' | 'enabled',
  dailyPostLimit: 45,
  sourceVideoUrls: '',
  specifyTimeRanges: false,
  minViews: 0,
  minEngagementRate: 0,
  audioNotes: '',

  // Dedicated YouTube fields
  youtubeCpm: '',
  youtubeMinViews: 0,
  youtubeOnScreenTextAiGuide: '',
  youtubeTitlesAiGuide: '',
  youtubeDescriptionsAiGuide: '',

  // Dedicated Instagram fields
  instagramMention: '',
  instagramCpm: '',
  instagramMinViews: 0,
  instagramOnScreenTextAiGuide: '',
  instagramCaptionGuide: '',
  instagramDescriptionsAiGuide: '',

  // Story Re-Cut & Timing (Brand-Safe Whop Shorts Style)
  shortDuration: 45,
  hookDuration: 3.5,
  punchZoom: 1.2,
  tightenSilence: true,
  startOffset: 0,
  volumeMultiplier: 1.0,
  hookVideoUrls: '',
  ctaVideoUrls: '',

  // Video Aspect Ratio & Frame Canvas
  videoAspectRatio: '9:16' as '9:16' | '4:3' | '1:1' | '16:9',
  frameBackgroundColor: '#000000',

  // On-Screen Text & Content AI (Screenshot 3 & 4)
  enableOnScreenText: 'yes' as 'yes' | 'no',
  onScreenTextPool: '',
  singleOnScreenTextOnly: 'no' as 'no' | 'yes',
  ftcDisclosure: '',
  onScreenTextAiGuide: '',
  onScreenMaxCharacters: 50,
  titlesAiGuide: '',
  descriptionsAiGuide: '',
  maxTitleCharacters: 60,
  predefinedDescription: '',

  // Descriptions & Links
  useOnlyPredefinedDesc: false,
  linksInDescription: '',

  // Subtitles (Clean Keyword Captions from Story Re-Cut)
  enableSubtitles: 'Disabled (Fallback to AI Captions)',
  subtitleFonts: 'Montenegrin Gothic One',
  subtitleColors: 'white',
  outlineColors: 'black',
  subtitleWordSize: 100,
  subtitlesPlacementHeightPercent: 80,
  maxWordsPerScreen: 5,
  speakingWordHighlight: 'yellow',
  subtitleTextCases: ['ALL UPPERCASE'] as string[],

  // On-Screen Text Styling
  onScreenFontName: 'Montenegrin Gothic One',
  useSameFontForBannersAndSubs: false,
  onScreenTextColor: 'white',
  onScreenPositionHeightPercent: 27,
  onScreenSizePx: 64,
  onScreenBackground: 'black@0.5',
  onScreenStyledWordCount: 0,
  onScreenStyledWordsColor: 'yellow',
  useSameForSpeakingWordHighlight: false,

  // Visual Overlay (Logo)
  logoOverlayUrl: '',
  logoStyle: 'transparent',
  overlayPosition: 'Bottom Center',
  overlayWidthPercent: 60,
  overlayHeightPercent: 50,

  // Admin Guide Links
  adminGuideLinks: '',

  // Access
  assignAllUsers: true,
  assignedUserIds: [] as string[],
}

export function CampaignsClient({ initialCampaigns, allUsers }: CampaignsClientProps) {
  const [campaigns, setCampaigns] = useState<CampaignItem[]>(initialCampaigns)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingCampaign, setEditingCampaign] = useState<CampaignItem | null>(null)
  const [accessModalCampaign, setAccessModalCampaign] = useState<CampaignItem | null>(null)
  const [showExportMenu, setShowExportMenu] = useState(false)
  const [uploadModalCampaign, setUploadModalCampaign] = useState<CampaignItem | null>(null)
  const [uploadTargetType, setUploadTargetType] = useState<'sources' | 'clips'>('sources')
  const [uploadFiles, setUploadFiles] = useState<FileList | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadStatusMsg, setUploadStatusMsg] = useState('')
  const [poolStatus, setPoolStatus] = useState<{ sourceFilesCount: number; editedClipsCount: number } | null>(null)

  // Form State
  const [formData, setFormData] = useState(defaultFormState)
  const [loading, setLoading] = useState(false)
  const [aiScanning, setAiScanning] = useState(false)
  const [aiMessage, setAiMessage] = useState('')
  const [error, setError] = useState('')

  // Setup/Download and Clip Generation Status Tracking
  const [setupStatuses, setSetupStatuses] = useState<Record<string, {
    sourceStatus: string
    progress: string | null
    sourceCount: number
    clipCount: number
    ytClipCount?: number
    igClipCount?: number
    error: string | null
    clipStatus: 'generating' | 'queued' | 'ready' | 'error' | 'pending'
    clipProgress: string | null
    clipError: string | null
    editingApproved?: boolean
    editingApprovedYoutube?: boolean
    editingApprovedInstagram?: boolean
  }>>({})

  // Poll setup statuses every 5 seconds
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null

    async function fetchSetupStatuses() {
      try {
        const res = await fetch('/api/admin/campaigns/setup-status')
        if (res.ok) {
          const data = await res.json()
          const map: Record<string, any> = {}
          for (const s of data.statuses || []) {
            map[s.campaignId] = {
              sourceStatus: s.sourceStatus || s.status || 'pending',
              progress: s.progress,
              sourceCount: s.sourceCount ?? 0,
              clipCount: s.clipCount ?? 0,
              ytClipCount: s.ytClipCount ?? 0,
              igClipCount: s.igClipCount ?? 0,
              error: s.error,
              clipStatus: s.clipStatus || 'pending',
              clipProgress: s.clipProgress,
              clipError: s.clipError,
              editingApproved: s.editingApproved === true,
              editingApprovedYoutube: s.editingApprovedYoutube === true,
              editingApprovedInstagram: s.editingApprovedInstagram === true,
            }
          }
          setSetupStatuses(map)
        }
      } catch {}
    }

    fetchSetupStatuses()
    interval = setInterval(fetchSetupStatuses, 5000)

    return () => {
      if (interval) clearInterval(interval)
    }
  }, [campaigns])

  async function handleRetriggerSetup(campaignId: string) {
    try {
      await fetch('/api/admin/campaigns/setup-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId, force: true }),
      })
      // Immediately update local status
      setSetupStatuses((prev) => ({
        ...prev,
        [campaignId]: {
          ...prev[campaignId],
          sourceStatus: 'downloading',
          progress: '📥 Starting campaign setup...',
          error: null,
        },
      }))
    } catch {}
  }

  async function handleGenerateClips(campaignId: string, platform?: 'youtube' | 'instagram') {
    try {
      await fetch('/api/admin/campaigns/setup-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId, action: 'generate_clips', platform: platform || 'youtube' }),
      })
      setSetupStatuses((prev) => ({
        ...prev,
        [campaignId]: {
          ...prev[campaignId],
          editingApproved: true,
          ...(platform === 'instagram'
            ? { editingApprovedInstagram: true }
            : { editingApprovedYoutube: true }),
          clipStatus: 'generating',
          clipProgress: `⚙️ Starting auto-editing${platform ? ` (${platform.toUpperCase()})` : ''} (Target: 100 clips)...`,
          clipError: null,
        },
      }))
    } catch {}
  }

  async function handlePauseEditing(campaignId: string, platform?: 'youtube' | 'instagram') {
    try {
      await fetch('/api/admin/campaigns/setup-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId, action: 'pause_editing', platform: platform || 'youtube' }),
      })
      setSetupStatuses((prev) => ({
        ...prev,
        [campaignId]: {
          ...prev[campaignId],
          ...(platform === 'instagram'
            ? { editingApprovedInstagram: false }
            : { editingApprovedYoutube: false }),
          editingApproved: false,
          clipStatus: 'pending',
          clipProgress: `Auto-editing paused${platform ? ` (${platform.toUpperCase()})` : ''} by admin`,
          clipError: null,
        },
      }))
    } catch {}
  }

  // Prune excess clips handler
  const [isPruning, setIsPruning] = useState<Record<string, boolean>>({})

  async function handlePruneExcessClips(campaignId: string) {
    if (!confirm('Are you sure you want to delete excess clips and keep exactly 100?')) return
    setIsPruning((prev) => ({ ...prev, [campaignId]: true }))
    try {
      const res = await fetch('/api/admin/campaigns/setup-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId, action: 'prune_excess_clips' }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to prune clips')
      alert(data.message || 'Pruned to 100 clips successfully!')
      setSetupStatuses((prev) => ({
        ...prev,
        [campaignId]: {
          ...prev[campaignId],
          clipCount: data.clipCount || 100,
        },
      }))
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === campaignId ? { ...c, availableClips: data.clipCount || 100 } : c
        )
      )
    } catch (err: any) {
      alert(err.message || 'Error pruning clips')
    } finally {
      setIsPruning((prev) => ({ ...prev, [campaignId]: false }))
    }
  }

  // Delete Clips & Sources confirmation modal state & handler
  const [deleteDataModalCampaign, setDeleteDataModalCampaign] = useState<CampaignItem | null>(null)
  const [isDeletingData, setIsDeletingData] = useState(false)
  const [regeneratingMetaCampaignId, setRegeneratingMetaCampaignId] = useState<string | null>(null)

  async function handleRegenerateMetadata(campaign: CampaignItem) {
    if (!window.confirm(`"${campaign.name}" campaign ke saare clips ki title, description aur on-screen text AI se regenerate ki jayegi. Continue?`)) return
    setRegeneratingMetaCampaignId(campaign.id)
    try {
      const res = await fetch(`/api/admin/campaigns/${campaign.id}/regenerate-metadata`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to regenerate metadata')
      alert(`✅ ${data.message}`)
    } catch (err: any) {
      alert(`❌ ${err.message || 'Error regenerating metadata'}`)
    } finally {
      setRegeneratingMetaCampaignId(null)
    }
  }

  async function handleDeleteClipsAndSources() {
    if (!deleteDataModalCampaign) return
    setIsDeletingData(true)
    try {
      const res = await fetch('/api/admin/campaigns/setup-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campaignId: deleteDataModalCampaign.id,
          action: 'delete_clips_and_sources',
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to delete clips and sources')

      // Update local setup status immediately
      setSetupStatuses((prev) => ({
        ...prev,
        [deleteDataModalCampaign.id]: {
          sourceStatus: 'pending',
          progress: null,
          sourceCount: 0,
          clipCount: 0,
          error: null,
          clipStatus: 'pending',
          clipProgress: null,
          clipError: null,
        },
      }))

      // Update campaign in local list
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === deleteDataModalCampaign.id
            ? { ...c, availableClips: 0, sourceFilesCount: 0 }
            : c
        )
      )

      setDeleteDataModalCampaign(null)
    } catch (err: any) {
      alert(err.message || 'Error deleting clips and sources')
    } finally {
      setIsDeletingData(false)
    }
  }

  // Filter
  const filteredCampaigns = campaigns.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.config?.niche && c.config.niche.toLowerCase().includes(search.toLowerCase())) ||
      (c.config?.whopChannelName && c.config.whopChannelName.toLowerCase().includes(search.toLowerCase()))

    const matchesStatus = statusFilter === 'all' ? c.status !== 'ended' : c.status === statusFilter
    return matchesSearch && matchesStatus
  })

  async function refreshCampaigns() {
    try {
      const res = await fetch('/api/admin/campaigns')
      if (res.ok) {
        const data = await res.json()
        setCampaigns(data)
      }
    } catch (err) {
      console.error(err)
    }
  }

  async function handleOpenUploadModal(c: CampaignItem) {
    setUploadModalCampaign(c)
    setUploadFiles(null)
    setUploadStatusMsg('')
    setPoolStatus(null)
    try {
      const res = await fetch(`/api/admin/campaigns/upload-clips?campaignId=${c.id}`)
      if (res.ok) {
        const data = await res.json()
        setPoolStatus({
          sourceFilesCount: data.sourceFilesCount,
          editedClipsCount: data.editedClipsCount,
        })
      }
    } catch {}
  }

  async function handleUploadFiles(e: React.FormEvent) {
    e.preventDefault()
    if (!uploadModalCampaign || !uploadFiles || uploadFiles.length === 0) return

    setUploading(true)
    setUploadStatusMsg('')

    try {
      const fd = new FormData()
      fd.append('campaignId', uploadModalCampaign.id)
      fd.append('targetType', uploadTargetType)
      for (let i = 0; i < uploadFiles.length; i++) {
        fd.append('files', uploadFiles[i])
      }

      const res = await fetch('/api/admin/campaigns/upload-clips', {
        method: 'POST',
        body: fd,
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Upload failed')

      setUploadStatusMsg(`✅ Successfully uploaded ${data.uploadedFiles?.length || uploadFiles.length} file(s)!`)
      setUploadFiles(null)

      // Refresh pool status
      const poolRes = await fetch(`/api/admin/campaigns/upload-clips?campaignId=${uploadModalCampaign.id}`)
      if (poolRes.ok) {
        const poolData = await poolRes.json()
        setPoolStatus({
          sourceFilesCount: poolData.sourceFilesCount,
          editedClipsCount: poolData.editedClipsCount,
        })
      }
    } catch (err: any) {
      setUploadStatusMsg(`❌ Error: ${err.message}`)
    } finally {
      setUploading(false)
    }
  }

  // Scan Brief with Gemini AI
  async function handleScanBriefWithAI() {
    if (!formData.briefText.trim()) {
      setError('Please enter or paste the campaign brief details first.')
      return
    }

    setAiScanning(true)
    setError('')
    setAiMessage('')

    try {
      const res = await fetch('/api/admin/campaigns/ai-parse-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ briefText: formData.briefText }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to scan brief.')

      const p = data.parsed || {}
      setFormData((prev) => ({
        ...prev,
        name: p.campaignName || prev.name,
        niche: p.niche || prev.niche,
        readyToPost: p.readyToPost || prev.readyToPost,
        subcampaignGid: p.subcampaignGid || prev.subcampaignGid,
        submissionLink: p.submissionLink || prev.submissionLink,
        whopChannelName: p.whopChannelName || prev.whopChannelName,
        cpm: p.cpm || prev.cpm,
        youtubeCpm: p.youtubeCpm || p.cpm || prev.youtubeCpm,
        instagramCpm: p.instagramCpm || p.cpm || prev.instagramCpm,
        fixYoutubeMentions: p.fixYoutubeMentions || prev.fixYoutubeMentions,
        youtubeMentionChannel: p.youtubeMentionChannel || p.mention || prev.youtubeMentionChannel,
        instagramMention: p.instagramMention || p.mention || prev.instagramMention,
        youtubeTitlesAiGuide: p.titlesAiGuide || prev.youtubeTitlesAiGuide,
        youtubeDescriptionsAiGuide: p.descriptionsAiGuide || prev.youtubeDescriptionsAiGuide,
        youtubeOnScreenTextAiGuide: p.onScreenTextAiGuide || prev.youtubeOnScreenTextAiGuide,
        instagramCaptionGuide: p.instagramCaptionGuide || p.titlesAiGuide || prev.instagramCaptionGuide,
        instagramDescriptionsAiGuide: p.descriptionsAiGuide || prev.instagramDescriptionsAiGuide,
        instagramOnScreenTextAiGuide: p.onScreenTextAiGuide || prev.instagramOnScreenTextAiGuide,
        enablePendingTasks: p.enablePendingTasks || prev.enablePendingTasks,
        dailyPostLimit: p.dailyPostLimit !== undefined ? p.dailyPostLimit : prev.dailyPostLimit,
        sourceVideoUrls: p.sourceVideoUrls || prev.sourceVideoUrls,
        minViews: p.minViews !== undefined ? p.minViews : prev.minViews,
        minEngagementRate: p.minEngagementRate !== undefined ? p.minEngagementRate : prev.minEngagementRate,
        audioNotes: p.audioNotes || prev.audioNotes,
        shortDuration: p.shortDuration !== undefined ? p.shortDuration : prev.shortDuration,
        startOffset: p.startOffset !== undefined ? p.startOffset : prev.startOffset,
        volumeMultiplier: p.volumeMultiplier !== undefined ? p.volumeMultiplier : prev.volumeMultiplier,
        hookVideoUrls: p.hookVideoUrls || prev.hookVideoUrls,
        ctaVideoUrls: p.ctaVideoUrls || prev.ctaVideoUrls,
        onScreenTextPool: p.onScreenTextPool || prev.onScreenTextPool,
        singleOnScreenTextOnly: p.singleOnScreenTextOnly || prev.singleOnScreenTextOnly,
        ftcDisclosure: p.ftcDisclosure || prev.ftcDisclosure,
        onScreenTextAiGuide: p.onScreenTextAiGuide || prev.onScreenTextAiGuide,
        onScreenMaxCharacters: p.onScreenMaxCharacters !== undefined ? p.onScreenMaxCharacters : prev.onScreenMaxCharacters,
        titlesAiGuide: p.titlesAiGuide || prev.titlesAiGuide,
        descriptionsAiGuide: p.descriptionsAiGuide || prev.descriptionsAiGuide,
        maxTitleCharacters: p.maxTitleCharacters !== undefined ? p.maxTitleCharacters : prev.maxTitleCharacters,
        predefinedDescription: p.predefinedDescription || prev.predefinedDescription,
        adminGuideLinks: p.adminGuideLinks || prev.adminGuideLinks,
      }))

      setAiMessage(data.notice || '✨ Brief scanned successfully! Form fields populated.')
    } catch (err: any) {
      setError(err.message || 'AI Scan failed.')
    } finally {
      setAiScanning(false)
    }
  }

  // Subtitle case helper (single-select selection)
  function toggleSubtitleCase(c: string) {
    setFormData((prev) => ({
      ...prev,
      subtitleTextCases: [c],
    }))
  }

  // Create Campaign
  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const platforms: ('youtube' | 'instagram')[] =
      formData.platformOption === 'both'
        ? ['youtube', 'instagram']
        : [formData.platformOption]

    const ytMention = formData.fixYoutubeMentions === 'yes' ? formData.youtubeMentionChannel.trim() : ''
    const igMention = formData.fixInstagramMentions === 'yes' ? formData.instagramMention.trim() : ''
    const isOnScreenEnabled = formData.enableOnScreenText === 'yes' && formData.readyToPost !== 'yes'
    const ytCpm = formData.youtubeCpm.trim() || formData.cpm.trim()
    const igCpm = formData.instagramCpm.trim() || formData.cpm.trim()
    const ytMinViews = Number(formData.youtubeMinViews) || Number(formData.minViews) || 0
    const igMinViews = Number(formData.instagramMinViews) || Number(formData.minViews) || 0

    const youtubeGuidelines = {
      mention: ytMention,
      cpm: ytCpm,
      minViews: ytMinViews,
      onScreenTextGuide: isOnScreenEnabled ? (formData.youtubeOnScreenTextAiGuide.trim() || formData.onScreenTextAiGuide.trim()) : '',
      titleGuide: formData.youtubeTitlesAiGuide.trim() || formData.titlesAiGuide.trim(),
      descriptionGuide: formData.youtubeDescriptionsAiGuide.trim() || formData.descriptionsAiGuide.trim(),
    }

    const instagramGuidelines = {
      mention: igMention,
      cpm: igCpm,
      minViews: igMinViews,
      onScreenTextGuide: isOnScreenEnabled ? (formData.instagramOnScreenTextAiGuide.trim() || formData.onScreenTextAiGuide.trim()) : '',
      captionGuide: formData.instagramCaptionGuide.trim() || formData.titlesAiGuide.trim(),
      descriptionGuide: formData.instagramDescriptionsAiGuide.trim() || formData.descriptionsAiGuide.trim(),
    }

    const config = {
      supportedPlatforms: platforms,
      youtube: youtubeGuidelines,
      instagram: instagramGuidelines,

      niche: formData.niche.trim(),
      readyToPost: formData.readyToPost,
      readyToPostSubtitles: formData.readyToPost === 'yes' ? formData.readyToPostSubtitles : 'no',
      readyToPostLogo: formData.readyToPost === 'yes' ? formData.readyToPostLogo : 'no',
      subcampaignGid: formData.subcampaignGid.trim(),
      submissionLink: formData.submissionLink.trim(),
      fixYoutubeMentions: formData.fixYoutubeMentions,
      youtubeMentionChannel: ytMention,
      fixInstagramMentions: formData.fixInstagramMentions,
      instagramMention: igMention,
      whopChannelName: formData.whopChannelName.trim(),
      cpm: ytCpm || igCpm || formData.cpm.trim(),
      enablePendingTasks: formData.enablePendingTasks,
      dailyPostLimit: Number(formData.dailyPostLimit) || 45,
      sourceVideoUrls: formData.sourceVideoUrls.trim(),
      specifyTimeRanges: formData.specifyTimeRanges,
      minEngagementRate: Number(formData.minEngagementRate) || 0,
      audioNotes: formData.audioNotes.trim(),
      editingEngine: 'story_recut',
      videoAspectRatio: formData.videoAspectRatio,
      frameBackgroundColor: formData.frameBackgroundColor.trim() || '#000000',
      shortDuration: Number(formData.shortDuration) || 45,
      hookDuration: Number(formData.hookDuration) || 3.5,
      punchZoom: Number(formData.punchZoom) || 1.2,
      tightenSilence: formData.tightenSilence,
      startOffset: Number(formData.startOffset) || 0,
      volumeMultiplier: Number(formData.volumeMultiplier) || 1.0,
      hookVideoUrls: formData.hookVideoUrls.trim(),
      ctaVideoUrls: formData.ctaVideoUrls.trim(),
      onScreenTextPool: isOnScreenEnabled ? formData.onScreenTextPool.trim() : '',
      enableOnScreenText: formData.enableOnScreenText,
      singleOnScreenTextOnly: formData.singleOnScreenTextOnly,
      ftcDisclosure: formData.ftcDisclosure.trim(),
      onScreenTextAiGuide: isOnScreenEnabled ? formData.onScreenTextAiGuide.trim() : '',
      onScreenMaxCharacters: Number(formData.onScreenMaxCharacters) || 50,
      titlesAiGuide: formData.titlesAiGuide.trim(),
      descriptionsAiGuide: formData.descriptionsAiGuide.trim(),
      maxTitleCharacters: Number(formData.maxTitleCharacters) || 60,
      predefinedDescription: formData.predefinedDescription.trim(),
      useOnlyPredefinedDesc: formData.useOnlyPredefinedDesc,
      linksInDescription: formData.linksInDescription.trim(),
      logoOverlayUrl: formData.logoOverlayUrl.trim(),
      logoStyle: formData.logoStyle || 'transparent',
      overlayPosition: formData.overlayPosition,
      overlayWidthPercent: Number(formData.overlayWidthPercent) || 60,
      overlayHeightPercent: Number(formData.overlayHeightPercent) || 50,
      onScreenFontName: formData.onScreenFontName.trim(),
      useSameFontForBannersAndSubs: formData.useSameFontForBannersAndSubs,
      onScreenTextColor: formData.onScreenTextColor.trim(),
      onScreenPositionHeightPercent: Number(formData.onScreenPositionHeightPercent) || 27,
      onScreenSizePx: Number(formData.onScreenSizePx) || 64,
      onScreenBackground: formData.onScreenBackground.trim(),
      onScreenStyledWordCount: Number(formData.onScreenStyledWordCount) || 0,
      onScreenStyledWordsColor: formData.onScreenStyledWordsColor.trim(),
      useSameForSpeakingWordHighlight: formData.useSameForSpeakingWordHighlight,
      enableSubtitles: formData.enableSubtitles,
      subtitleFonts: formData.subtitleFonts.trim(),
      subtitleColors: formData.subtitleColors.trim(),
      outlineColors: formData.outlineColors.trim(),
      subtitleWordSize: Number(formData.subtitleWordSize) || 100,
      subtitlesPlacementHeightPercent: Number(formData.subtitlesPlacementHeightPercent) || 80,
      maxWordsPerScreen: Number(formData.maxWordsPerScreen) || 5,
      speakingWordHighlight: formData.speakingWordHighlight.trim(),
      subtitleTextCases: formData.subtitleTextCases,
      adminGuideLinks: formData.adminGuideLinks.trim(),
    }

    try {
      if (editingCampaign) {
        // Edit existing campaign
        const res = await fetch(`/api/admin/campaigns/${editingCampaign.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: formData.name.trim(),
            description: formData.audioNotes || null,
            status: formData.status,
            minViews: ytMinViews || igMinViews || Number(formData.minViews) || 0,
            config,
            assignAllUsers: formData.assignAllUsers,
            assignedUserIds: formData.assignAllUsers ? [] : formData.assignedUserIds,
          }),
        })

        if (!res.ok) {
          const data = await res.json()
          throw new Error(data.error || 'Failed to update campaign')
        }
      } else {
        // Create new campaign
        const res = await fetch('/api/admin/campaigns', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: formData.name.trim(),
            description: formData.audioNotes || null,
            status: formData.status,
            minViews: ytMinViews || igMinViews || Number(formData.minViews) || 0,
            config,
            assignAllUsers: formData.assignAllUsers,
            assignedUserIds: formData.assignAllUsers ? [] : formData.assignedUserIds,
          }),
        })

        if (!res.ok) {
          const data = await res.json()
          throw new Error(data.error || 'Failed to create campaign')
        }
      }

      await refreshCampaigns()
      setIsCreateOpen(false)
      setEditingCampaign(null)
      setFormData(defaultFormState)
      setAiMessage('')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function handleOpenEdit(c: CampaignItem) {
    const cfg = c.config || {}
    setEditingCampaign(c)
    setError('')
    setAiMessage('')

    const platforms = getCampaignPlatforms(cfg)
    const isYt = platforms.includes('youtube')
    const isIg = platforms.includes('instagram')
    const platformOption: 'youtube' | 'instagram' | 'both' = (isYt && isIg) ? 'both' : (isIg ? 'instagram' : 'youtube')

    const ytGuide = getPlatformGuidelines(cfg, 'youtube')
    const igGuide = getPlatformGuidelines(cfg, 'instagram')

    setFormData({
      ...defaultFormState,
      platformOption,
      supportedPlatforms: platforms,
      name: c.name || '',
      status: c.status || 'active',
      minViews: c.minViews || 0,
      briefText: cfg.briefText || cfg.briefContent || '',
      dailyPostLimit: cfg.dailyPostLimit ?? 45,
      readyToPost: (cfg.readyToPost as 'no' | 'yes') || 'no',
      readyToPostSubtitles: (cfg.readyToPostSubtitles as 'no' | 'yes') || 'no',
      readyToPostLogo: (cfg.readyToPostLogo as 'no' | 'yes') || 'no',
      submissionLink: cfg.submissionLink || '',
      whopChannelName: cfg.whopChannelName || '',
      cpm: cfg.cpm || '',
      subcampaignGid: cfg.subcampaignGid || '',
      niche: cfg.niche || 'Gaming',
      fixYoutubeMentions: (cfg.fixYoutubeMentions as 'no' | 'yes') || (ytGuide.mention ? 'yes' : 'no'),
      youtubeMentionChannel: ytGuide.mention || cfg.youtubeMentionChannel || '',
      youtubeCpm: ytGuide.cpm ? String(ytGuide.cpm) : (cfg.cpm || ''),
      youtubeMinViews: ytGuide.minViews !== undefined ? ytGuide.minViews : (c.minViews || 0),
      youtubeOnScreenTextAiGuide: ytGuide.onScreenTextGuide || cfg.onScreenTextAiGuide || '',
      youtubeTitlesAiGuide: ytGuide.titleGuide || cfg.titlesAiGuide || '',
      youtubeDescriptionsAiGuide: ytGuide.descriptionGuide || cfg.descriptionsAiGuide || '',

      fixInstagramMentions: (cfg.fixInstagramMentions as 'no' | 'yes') || (igGuide.mention || cfg.instagramMention ? 'yes' : 'no'),
      instagramMention: igGuide.mention || cfg.instagramMention || '',
      instagramCpm: igGuide.cpm ? String(igGuide.cpm) : '',
      instagramMinViews: igGuide.minViews !== undefined ? igGuide.minViews : 0,
      instagramOnScreenTextAiGuide: igGuide.onScreenTextGuide || '',
      instagramCaptionGuide: igGuide.captionGuide || igGuide.titleGuide || '',
      instagramDescriptionsAiGuide: igGuide.descriptionGuide || '',
      enableOnScreenText: (cfg.enableOnScreenText as 'yes' | 'no') || 'yes',
      enablePendingTasks: (cfg.enablePendingTasks as 'disabled' | 'enabled') || 'disabled',
      sourceVideoUrls: cfg.sourceVideoUrls || '',
      specifyTimeRanges: cfg.specifyTimeRanges ?? false,
      minEngagementRate: cfg.minEngagementRate ?? 0,
      audioNotes: cfg.audioNotes || c.description || '',
      shortDuration: cfg.shortDuration ?? 45,
      hookDuration: cfg.hookDuration ?? 3.5,
      punchZoom: cfg.punchZoom ?? 1.2,
      videoAspectRatio: cfg.videoAspectRatio || '9:16',
      frameBackgroundColor: cfg.frameBackgroundColor || '#000000',
      tightenSilence: cfg.tightenSilence ?? true,
      startOffset: cfg.startOffset ?? 0,
      volumeMultiplier: cfg.volumeMultiplier ?? 1.0,
      hookVideoUrls: cfg.hookVideoUrls || '',
      ctaVideoUrls: cfg.ctaVideoUrls || '',
      onScreenTextPool: cfg.onScreenTextPool || '',
      singleOnScreenTextOnly: (cfg.singleOnScreenTextOnly as 'no' | 'yes') || 'no',
      ftcDisclosure: cfg.ftcDisclosure || '',
      onScreenTextAiGuide: cfg.onScreenTextAiGuide || '',
      onScreenMaxCharacters: cfg.onScreenMaxCharacters ?? 50,
      titlesAiGuide: cfg.titlesAiGuide || '',
      descriptionsAiGuide: cfg.descriptionsAiGuide || '',
      maxTitleCharacters: cfg.maxTitleCharacters ?? 60,
      predefinedDescription: cfg.predefinedDescription || '',
      useOnlyPredefinedDesc: cfg.useOnlyPredefinedDesc ?? false,
      linksInDescription: cfg.linksInDescription || '',
      enableSubtitles: cfg.enableSubtitles || 'Disabled (Fallback to AI Captions)',
      subtitleFonts: cfg.subtitleFonts || 'Montenegrin Gothic One',
      subtitleColors: cfg.subtitleColors || 'white',
      outlineColors: cfg.outlineColors || 'black',
      subtitleWordSize: cfg.subtitleWordSize ?? 100,
      subtitlesPlacementHeightPercent: cfg.subtitlesPlacementHeightPercent ?? 80,
      maxWordsPerScreen: cfg.maxWordsPerScreen ?? 5,
      speakingWordHighlight: cfg.speakingWordHighlight || 'yellow',
      subtitleTextCases: (() => {
        if (!Array.isArray(cfg.subtitleTextCases) || cfg.subtitleTextCases.length === 0) {
          return ['ALL UPPERCASE']
        }
        if (cfg.subtitleTextCases.includes('Normal Text')) return ['Normal Text']
        if (cfg.subtitleTextCases.includes('all lowercase')) return ['all lowercase']
        return [cfg.subtitleTextCases[0]]
      })(),
      onScreenFontName: cfg.onScreenFontName || 'Montenegrin Gothic One',
      useSameFontForBannersAndSubs: cfg.useSameFontForBannersAndSubs ?? false,
      onScreenTextColor: cfg.onScreenTextColor || 'white',
      onScreenPositionHeightPercent: cfg.onScreenPositionHeightPercent ?? 27,
      onScreenSizePx: cfg.onScreenSizePx ?? 64,
      onScreenBackground: cfg.onScreenBackground || 'black@0.5',
      onScreenStyledWordCount: cfg.onScreenStyledWordCount ?? 0,
      onScreenStyledWordsColor: cfg.onScreenStyledWordsColor || 'yellow',
      useSameForSpeakingWordHighlight: cfg.useSameForSpeakingWordHighlight ?? false,
      logoOverlayUrl: cfg.logoOverlayUrl || '',
      logoStyle: cfg.logoStyle || cfg.logoBgStyle || 'transparent',
      overlayPosition: cfg.overlayPosition || 'Bottom Center',
      overlayWidthPercent: cfg.overlayWidthPercent ?? 60,
      overlayHeightPercent: cfg.overlayHeightPercent ?? 50,
      adminGuideLinks: cfg.adminGuideLinks || '',
      assignAllUsers: c.assignedUsers.length === 0,
      assignedUserIds: c.assignedUsers.map((u) => u.id),
    })

    setIsCreateOpen(true)
  }

  // Export Campaigns Handler
  function handleExport(format: 'json' | 'csv') {
    setShowExportMenu(false)
    const exportUrl = `/api/admin/campaigns/export?format=${format}`
    const a = document.createElement('a')
    a.href = exportUrl
    a.download = `campaigns_export_${new Date().toISOString().split('T')[0]}.${format}`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  // Quick Status change
  async function handleStatusChange(id: string, newStatus: string) {
    try {
      const res = await fetch(`/api/admin/campaigns/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })
      if (res.ok) await refreshCampaigns()
    } catch (err) {
      console.error(err)
    }
  }

  // Disable Campaign (soft delete: status → ended, disk files removed, DB data preserved, hidden from default admin view)
  async function handleDelete(id: string) {
    if (!confirm(
      'Remove this campaign from the admin panel?\n\n' +
      '• Database records (earnings, tasks, automations) will be PRESERVED\n' +
      '• Source videos and clips will be DELETED from VPS disk\n' +
      '• Campaign will be hidden from users and removed from this list\n\n' +
      'Continue?'
    )) return
    try {
      const res = await fetch(`/api/admin/campaigns/${id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) {
        alert(data.error || 'Failed to remove campaign')
        return
      }
      setCampaigns((prev) => prev.map((c) => (c.id === id ? { ...c, status: 'ended' } : c)))
      await refreshCampaigns()
    } catch (err: any) {
      console.error(err)
      alert(err.message || 'Failed to remove campaign')
    }
  }

  // Save User Access
  async function handleSaveAccess(campaignId: string, userIds: string[]) {
    try {
      const res = await fetch(`/api/admin/campaigns/${campaignId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedUserIds: userIds }),
      })
      if (res.ok) {
        await refreshCampaigns()
        setAccessModalCampaign(null)
      }
    } catch (err) {
      console.error(err)
    }
  }

  const activeCount = campaigns.filter((c) => c.status === 'active').length
  const pausedCount = campaigns.filter((c) => c.status === 'paused').length

  return (
    <div className="space-y-6">
      {/* Top Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Total Campaigns</span>
            <Megaphone size={16} className="text-primary" />
          </div>
          <p className="text-2xl font-bold text-foreground">{campaigns.length}</p>
          <span className="text-xs text-muted-foreground">Across all clients & niches</span>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Active</span>
            <CheckCircle2 size={16} className="text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{activeCount}</p>
          <span className="text-xs text-muted-foreground">Available to clippers</span>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Paused</span>
            <PauseCircle size={16} className="text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">{pausedCount}</p>
          <span className="text-xs text-muted-foreground">Inactive campaigns</span>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Total Users</span>
            <Users size={16} className="text-blue-500" />
          </div>
          <p className="text-2xl font-bold text-foreground">{allUsers.length}</p>
          <span className="text-xs text-muted-foreground">Eligible for campaign access</span>
        </div>
      </div>

      {/* Controls & Search */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="flex gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 text-muted-foreground w-4 h-4" />
            <input
              type="text"
              placeholder="Search campaigns, niche, whop..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="all">All Status</option>
            <option value="active">Active Only</option>
            <option value="paused">Paused Only</option>
            <option value="draft">Draft Only</option>
            <option value="ended">Ended Only</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          {/* Export Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center gap-2 px-3.5 py-2 border border-border bg-card hover:bg-muted text-foreground rounded-lg text-sm font-medium transition-colors shadow-xs"
            >
              <Download size={15} />
              <span>Export</span>
            </button>
            {showExportMenu && (
              <div className="absolute right-0 mt-1 w-44 bg-card border border-border rounded-lg shadow-lg py-1 z-20">
                <button
                  onClick={() => handleExport('json')}
                  className="w-full px-3 py-2 text-left text-xs text-foreground hover:bg-muted flex items-center gap-2"
                >
                  <FileJson size={14} className="text-primary" />
                  <span>Export as JSON</span>
                </button>
                <button
                  onClick={() => handleExport('csv')}
                  className="w-full px-3 py-2 text-left text-xs text-foreground hover:bg-muted flex items-center gap-2"
                >
                  <FileSpreadsheet size={14} className="text-emerald-500" />
                  <span>Export as CSV</span>
                </button>
              </div>
            )}
          </div>

          {/* Create Button */}
          <button
            onClick={() => {
              setIsCreateOpen(true)
              setError('')
              setAiMessage('')
            }}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 transition-colors shadow-sm"
          >
            <Plus size={16} />
            Create Campaign
          </button>
        </div>
      </div>

      {/* Campaigns Table */}
      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                <th className="text-left px-5 py-3.5 font-medium">Campaign Identity</th>
                <th className="text-left px-5 py-3.5 font-medium">Niche & Submissions</th>
                <th className="text-left px-5 py-3.5 font-medium">Clipping Strategy</th>
                <th className="text-left px-5 py-3.5 font-medium">Source & Clips</th>
                <th className="text-left px-5 py-3.5 font-medium">User Access</th>
                <th className="text-left px-5 py-3.5 font-medium">Status</th>
                <th className="text-right px-5 py-3.5 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredCampaigns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-muted-foreground">
                    No campaigns found. Click &quot;Create Campaign&quot; to configure a new campaign.
                  </td>
                </tr>
              ) : (
                filteredCampaigns.map((c) => {
                  const cfg = c.config || {}
                  const ss = setupStatuses[c.id]
                  const isReadyToPost = cfg.readyToPost === 'yes'
                  const liveClipCount = ss?.clipCount ?? c.availableClips ?? 0

                  return (
                    <tr key={c.id} className="hover:bg-muted/20 transition-colors">
                      {/* Identity */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
                            <Megaphone size={18} />
                          </div>
                          <div>
                            <p className="font-semibold text-foreground">{c.name}</p>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              <span className="text-[11px] text-muted-foreground">
                                {cfg.subcampaignGid ? `GID: ${cfg.subcampaignGid}` : 'Main Campaign'}
                              </span>
                              {(() => {
                                const platforms = getCampaignPlatforms(cfg)
                                const hasYt = platforms.includes('youtube')
                                const hasIg = platforms.includes('instagram')
                                return (
                                  <span className="flex items-center gap-1">
                                    {hasYt && (
                                      <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                                        YT
                                      </span>
                                    )}
                                    {hasIg && (
                                      <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400 border border-fuchsia-500/20">
                                        IG
                                      </span>
                                    )}
                                  </span>
                                )
                              })()}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Niche & Whop */}
                      <td className="px-5 py-4">
                        <div className="space-y-1">
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-muted text-foreground">
                            {cfg.niche || 'General'}
                          </span>
                          {cfg.whopChannelName && (
                            <p className="text-xs text-muted-foreground font-mono">
                              {cfg.whopChannelName}
                            </p>
                          )}
                          {(() => {
                            const yt = getPlatformGuidelines(cfg, 'youtube')
                            const ig = getPlatformGuidelines(cfg, 'instagram')
                            const platforms = getCampaignPlatforms(cfg)
                            const hasYt = platforms.includes('youtube')
                            const hasIg = platforms.includes('instagram')

                            return (
                              <div className="space-y-1">
                                <div className="flex items-center gap-1 flex-wrap">
                                  {hasYt && yt.cpm && (
                                    <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                      {hasIg ? `YT: $${String(yt.cpm).replace(/^\$/, '')}` : `CPM: $${String(yt.cpm).replace(/^\$/, '')}`}
                                    </span>
                                  )}
                                  {hasIg && ig.cpm && (
                                    <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400 border border-fuchsia-500/20">
                                      IG: ${String(ig.cpm).replace(/^\$/, '')}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 flex-wrap">
                                  {hasYt && yt.mention && (
                                    <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                      YT: {yt.mention}
                                    </span>
                                  )}
                                  {hasIg && ig.mention && (
                                    <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400 border border-fuchsia-500/20">
                                      IG: {ig.mention}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )
                          })()}
                        </div>
                      </td>

                      {/* Clipping Strategy */}
                      <td className="px-5 py-4">
                        <div className="space-y-1">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-primary/15 text-primary uppercase inline-block">
                            Auto-Clip (9:16)
                          </span>
                          <span className="text-[11px] text-muted-foreground block">
                            {cfg.shortDuration || 45}s • 9:16 Vertical
                          </span>
                        </div>
                      </td>
                      {/* Source & Clip Setup Status */}
                      <td className="px-5 py-4 text-xs">
                        {(() => {
                          const ss = setupStatuses[c.id]
                          if (!ss) return <span className="text-muted-foreground text-[11px]">Loading...</span>

                          return (
                            <div className="space-y-2 min-w-[150px]">
                              {/* Row 1: Source Download Status */}
                              <div>
                                <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-0.5">
                                  <span className="font-semibold uppercase tracking-wider text-[9px]">Sources</span>
                                  {ss.sourceCount > 0 && <span className="font-mono text-[10px]">{ss.sourceCount} files</span>}
                                </div>
                                {ss.sourceStatus === 'downloading' && (
                                  <div className="space-y-0.5">
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 animate-pulse">
                                      <Loader2 size={10} className="animate-spin" />
                                      <span>Downloading...</span>
                                    </span>
                                    {ss.progress && (
                                      <p className="text-[10px] text-muted-foreground truncate max-w-[170px]" title={ss.progress}>
                                        {ss.progress}
                                      </p>
                                    )}
                                  </div>
                                )}
                                {(ss.sourceStatus === 'ready' || ss.sourceStatus === 'completed') && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                    <CheckCircle2 size={10} />
                                    <span>Ready ({ss.sourceCount})</span>
                                  </span>
                                )}
                                {ss.sourceStatus === 'error' && (
                                  <div className="space-y-0.5">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-destructive/10 text-destructive border border-destructive/20" title={ss.error || ''}>
                                      <CircleAlert size={10} />
                                      <span>Error</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleRetriggerSetup(c.id)}
                                      className="text-[10px] text-primary font-semibold hover:underline block"
                                    >
                                      ↻ Retry
                                    </button>
                                  </div>
                                )}
                                {ss.sourceStatus === 'no_sources' && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted text-muted-foreground border border-border">
                                    <HardDriveDownload size={10} />
                                    <span>No URLs</span>
                                  </span>
                                )}
                                {ss.sourceStatus === 'pending' && (
                                  <div className="flex items-center gap-1.5">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                      <Clock size={10} />
                                      <span>Pending</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleRetriggerSetup(c.id)}
                                      className="text-[10px] text-primary font-semibold hover:underline"
                                    >
                                      ▶ Start
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* Row 2: Clip Generation Status */}
                              <div className="pt-1.5 border-t border-border/50">
                                {(() => {
                                  const campaignPlatforms = getCampaignPlatforms(c.config || {})
                                  const hasYt = campaignPlatforms.includes('youtube')
                                  const hasIg = campaignPlatforms.includes('instagram')
                                  const ytCount = ss.ytClipCount ?? 0
                                  const igCount = ss.igClipCount ?? 0
                                  const totalCount = ss.clipCount ?? c.availableClips ?? 0

                                  return (
                                    <>
                                      <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-0.5">
                                        <span className="font-semibold uppercase tracking-wider text-[9px]">Clips Pool</span>
                                        <span className="font-mono text-[10px] font-bold">
                                          {isReadyToPost && cfg.readyToPostSubtitles !== 'yes' && cfg.readyToPostLogo !== 'yes' ? 'Unlimited' : (
                                            isReadyToPost && (cfg.readyToPostSubtitles === 'yes' || cfg.readyToPostLogo === 'yes')
                                              ? `${Math.max(ytCount, igCount)}/${ss.sourceCount || 0} Ready`
                                              : (hasYt && hasIg)
                                                ? `YT:${ytCount} IG:${igCount}`
                                                : `${totalCount}/100`
                                          )}
                                        </span>
                                      </div>
                                      {ss.clipStatus === 'generating' && (
                                        <div className="space-y-1">
                                          <div className="flex items-center justify-between">
                                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 animate-pulse">
                                              <Loader2 size={10} className="animate-spin" />
                                              <span>Auto-Editing...</span>
                                            </span>
                                            <div className="flex items-center gap-1">
                                              {hasYt && <button type="button" onClick={() => handlePauseEditing(c.id, 'youtube')} className="text-[9px] text-amber-600 hover:text-amber-700 dark:text-amber-400 font-semibold hover:underline" title="Pause YT editing">⏸ YT</button>}
                                              {hasIg && <button type="button" onClick={() => handlePauseEditing(c.id, 'instagram')} className="text-[9px] text-pink-600 hover:text-pink-700 dark:text-pink-400 font-semibold hover:underline" title="Pause IG editing">⏸ IG</button>}
                                            </div>
                                          </div>
                                          {ss.clipProgress && (
                                            <p className="text-[9px] text-muted-foreground truncate max-w-[180px]" title={ss.clipProgress}>
                                              {ss.clipProgress}
                                            </p>
                                          )}
                                        </div>
                                      )}
                                      {ss.clipStatus === 'queued' && (
                                        <div className="flex items-center justify-between">
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                            <Clock size={10} />
                                            <span>Queued</span>
                                          </span>
                                          <div className="flex items-center gap-1">
                                            {hasYt && <button type="button" onClick={() => handlePauseEditing(c.id, 'youtube')} className="text-[9px] text-amber-600 hover:text-amber-700 dark:text-amber-400 font-semibold hover:underline">⏸ YT</button>}
                                            {hasIg && <button type="button" onClick={() => handlePauseEditing(c.id, 'instagram')} className="text-[9px] text-pink-600 hover:text-pink-700 dark:text-pink-400 font-semibold hover:underline">⏸ IG</button>}
                                          </div>
                                        </div>
                                      )}
                                      {ss.clipStatus === 'ready' && (
                                        <div className="space-y-1">
                                          <div className="flex items-center justify-between flex-wrap gap-0.5">
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                              <CheckCircle2 size={10} />
                                              <span>
                                                {isReadyToPost
                                                  ? ((cfg.readyToPostSubtitles === 'yes' || cfg.readyToPostLogo === 'yes')
                                                      ? `Ready (${Math.max(ytCount, igCount)}/${ss.sourceCount || 0})`
                                                      : 'Ready to Post (Unlimited)')
                                                  : `${ss.editingApproved ? 'Auto-Editing Active' : 'Ready'} (${totalCount})`}
                                              </span>
                                            </span>
                                            <div className="flex items-center gap-1">
                                              {hasYt && (ss.editingApprovedYoutube ?? ss.editingApproved) ? (
                                                <button type="button" onClick={() => handlePauseEditing(c.id, 'youtube')} className="text-[9px] text-amber-600 hover:text-amber-700 dark:text-amber-400 font-semibold hover:underline" title="Pause YT auto-editing">⏸ YT</button>
                                              ) : hasYt ? (
                                                <button type="button" onClick={() => handleGenerateClips(c.id, 'youtube')} className="text-[9px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-1.5 py-0.5 rounded shadow-xs transition-colors" title="Start YouTube auto-editing">▶ YT</button>
                                              ) : null}
                                              {hasIg && (ss.editingApprovedInstagram ?? ss.editingApproved) ? (
                                                <button type="button" onClick={() => handlePauseEditing(c.id, 'instagram')} className="text-[9px] text-pink-600 hover:text-pink-700 dark:text-pink-400 font-semibold hover:underline" title="Pause IG auto-editing">⏸ IG</button>
                                              ) : hasIg ? (
                                                <button type="button" onClick={() => handleGenerateClips(c.id, 'instagram')} className="text-[9px] bg-pink-600 hover:bg-pink-700 text-white font-bold px-1.5 py-0.5 rounded shadow-xs transition-colors" title="Start Instagram auto-editing">▶ IG</button>
                                              ) : null}
                                            </div>
                                          </div>
                                        </div>
                                      )}
                                      {ss.clipStatus === 'error' && (
                                        <div className="space-y-0.5">
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-destructive/10 text-destructive border border-destructive/20" title={ss.clipError || ''}>
                                            <CircleAlert size={10} />
                                            <span>Error</span>
                                          </span>
                                          {ss.clipError && (
                                            <p className="text-[10px] text-destructive truncate max-w-[170px]" title={ss.clipError}>
                                              {ss.clipError}
                                            </p>
                                          )}
                                          <div className="flex items-center gap-1">
                                            {hasYt && <button type="button" onClick={() => handleGenerateClips(c.id, 'youtube')} className="text-[9px] text-primary font-semibold hover:underline">↻ YT</button>}
                                            {hasIg && <button type="button" onClick={() => handleGenerateClips(c.id, 'instagram')} className="text-[9px] text-pink-600 font-semibold hover:underline">↻ IG</button>}
                                          </div>
                                        </div>
                                      )}
                                      {ss.clipStatus === 'pending' && (
                                        <div className="space-y-1">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                              <Clock size={10} />
                                              <span>Style Pending</span>
                                            </span>
                                            {ss.sourceCount > 0 && (
                                              <div className="flex items-center gap-1">
                                                {hasYt && (
                                                  <button
                                                    type="button"
                                                    onClick={() => handleGenerateClips(c.id, 'youtube')}
                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold shadow-xs transition-colors"
                                                    title="Start YouTube auto-editing"
                                                  >
                                                    ▶ YT Auto-100
                                                  </button>
                                                )}
                                                {hasIg && (
                                                  <button
                                                    type="button"
                                                    onClick={() => handleGenerateClips(c.id, 'instagram')}
                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-pink-600 hover:bg-pink-700 text-white text-[10px] font-bold shadow-xs transition-colors"
                                                    title="Start Instagram auto-editing"
                                                  >
                                                    ▶ IG Auto-100
                                                  </button>
                                                )}
                                              </div>
                                            )}
                                          </div>
                                          <p className="text-[9px] text-muted-foreground">
                                            Sandbox mein test karein, phir yahan se auto-editing start karein.
                                          </p>
                                        </div>
                                      )}

                                      {!isReadyToPost && (hasYt && hasIg ? (ytCount > 100 || igCount > 100) : totalCount > 100) && (
                                        <button
                                          type="button"
                                          onClick={() => handlePruneExcessClips(c.id)}
                                          disabled={isPruning[c.id]}
                                          className="text-[9px] text-orange-500 hover:text-orange-700 hover:underline pt-1 block font-semibold disabled:opacity-50"
                                          title="Prune excess clips back to 100 per platform"
                                        >
                                          {isPruning[c.id] ? '⏳ Pruning...' : '✂️ Prune excess (>100)'}
                                        </button>
                                      )}

                                      {(ss.sourceCount > 0 || totalCount > 0) && (
                                        <button
                                          type="button"
                                          onClick={() => setDeleteDataModalCampaign(c)}
                                          className="text-[9px] text-rose-500 hover:text-rose-700 hover:underline pt-1 block font-medium"
                                          title="Delete clips, transcripts, and source videos from VPS"
                                        >
                                          🗑 Delete clips & sources
                                        </button>
                                      )}
                                    </>
                                  )
                                })()}
                              </div>
                            </div>
                          )
                        })()}
                      </td>

                      {/* User Access */}
                      <td className="px-5 py-4">
                        <button
                          onClick={() => setAccessModalCampaign(c)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 text-xs font-semibold transition-colors"
                          title="Manage user access"
                        >
                          <Users size={12} />
                          <span>{c.assignedUsers.length} Users</span>
                        </button>
                      </td>

                      {/* Status */}
                      <td className="px-5 py-4">
                        <select
                          value={c.status}
                          onChange={(e) => handleStatusChange(c.id, e.target.value)}
                          className={`text-xs font-semibold px-2.5 py-1 rounded-full border cursor-pointer ${
                            c.status === 'active'
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                              : c.status === 'paused'
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                              : c.status === 'ended'
                              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                              : 'bg-muted text-muted-foreground border-border'
                          }`}
                        >
                          <option value="active">Active</option>
                          <option value="paused">Paused</option>
                          <option value="draft">Disabled / Draft</option>
                          <option value="ended">Ended / Disabled</option>
                        </select>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Available Clips Badge in Admin - per-platform */}
                          {isReadyToPost && cfg.readyToPostSubtitles !== 'yes' && cfg.readyToPostLogo !== 'yes' ? (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                              title="Ready to post campaign: unlimited clips"
                            >
                              <Film size={12} />
                              <span>Unlimited</span>
                            </span>
                          ) : (() => {
                            const ss = setupStatuses[c.id]
                            const campaignPlatforms = getCampaignPlatforms(c.config || {})
                            const hasYt = campaignPlatforms.includes('youtube')
                            const hasIg = campaignPlatforms.includes('instagram')
                            if (hasYt && hasIg && ss) {
                              return (
                                <div className="flex items-center gap-1">
                                  <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20" title="YouTube clips ready">
                                    <Film size={11} />
                                    <span>YT:{ss.ytClipCount ?? 0}</span>
                                  </span>
                                  <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20" title="Instagram clips ready">
                                    <Film size={11} />
                                    <span>IG:{ss.igClipCount ?? 0}</span>
                                  </span>
                                </div>
                              )
                            }
                            return (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                                title="Total edited clips ready for submission"
                              >
                                <Film size={12} />
                                <span>{liveClipCount} Clips</span>
                              </span>
                            )
                          })()}

                          <button
                            onClick={() => handleOpenUploadModal(c)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 transition-colors"
                            title="Upload Source Videos or Clips directly to VPS"
                          >
                            <Upload size={13} />
                            <span>Upload</span>
                          </button>

                          <button
                            onClick={() => setDeleteDataModalCampaign(c)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 border border-rose-500/20 transition-colors"
                            title="Delete all clips, transcripts, and source videos from VPS"
                          >
                            <Trash2 size={12} />
                            <span>Delete Clips & Sources</span>
                          </button>

                          <button
                            onClick={() => handleRegenerateMetadata(c)}
                            disabled={regeneratingMetaCampaignId === c.id}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 border border-amber-500/20 transition-colors disabled:opacity-50"
                            title="AI se saare clips ke title, description aur on-screen text dobara generate karein"
                          >
                            {regeneratingMetaCampaignId === c.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Wand2 size={12} />
                            )}
                            <span>{regeneratingMetaCampaignId === c.id ? 'Regenerating...' : 'Regen Metadata'}</span>
                          </button>

                          <button
                            onClick={() => handleOpenEdit(c)}
                            className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-md transition-colors"
                            title="Edit Campaign"
                          >
                            <Edit size={15} />
                          </button>

                          <button
                            onClick={() => handleDelete(c.id)}
                            className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-md transition-colors"
                            title="Disable Campaign (preserves DB data, removes disk files)"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE / EDIT CAMPAIGN MODAL (Screenshots 1 through 5) */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-7xl w-full p-4 sm:p-6 space-y-6 max-h-[94vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-xl font-bold text-foreground">
                  {editingCampaign ? 'Edit Campaign' : 'Create Campaign'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {editingCampaign
                    ? `Update settings, continuous clip options, or subtitles for "${editingCampaign.name}"`
                    : 'Configure brand-safe Continuous Clip editor, submission targets, source video links, and keyword subtitles.'}
                </p>
              </div>
              <button
                onClick={() => {
                  setIsCreateOpen(false)
                  setEditingCampaign(null)
                }}
                className="text-muted-foreground hover:text-foreground text-sm p-1 rounded-md hover:bg-muted"
              >
                ✕
              </button>
            </div>

            {/* Error & Feedback alerts */}
            {error && (
              <div className="p-3 text-xs bg-destructive/10 text-destructive rounded-lg border border-destructive/20 flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {aiMessage && (
              <div className="p-3 text-xs bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg border border-emerald-500/20 flex items-start gap-2">
                <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
                <span>{aiMessage}</span>
              </div>
            )}

            <form onSubmit={handleCreateCampaign} className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Left Column: Form Settings (7 cols) */}
                <div className="lg:col-span-7 space-y-6">
                  {/* SECTION: AUTO-FILL SETTINGS FROM BRIEF (GEMINI AI) */}
                  <div className="bg-muted/40 border border-border rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                  <Sparkles size={14} />
                  <span>Auto-Fill Settings from Brief (Gemini AI)</span>
                </div>
                <textarea
                  rows={3}
                  placeholder="Paste the campaign brief details here..."
                  value={formData.briefText}
                  onChange={(e) => setFormData({ ...formData, briefText: e.target.value })}
                  className="w-full p-3 bg-background border border-input rounded-lg text-xs font-sans focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <button
                  type="button"
                  disabled={aiScanning}
                  onClick={handleScanBriefWithAI}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary font-semibold text-xs rounded-lg transition-colors disabled:opacity-50"
                >
                  {aiScanning ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />}
                  <span>{aiScanning ? 'Scanning with Gemini AI...' : 'Scan Brief with AI'}</span>
                </button>
              </div>

              {/* SECTION 1: IDENTITY */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Megaphone size={14} /> Identity
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Campaign Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. FortuneJack WC"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Niche *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. gaming, crypto, sports"
                      value={formData.niche}
                      onChange={(e) => setFormData({ ...formData, niche: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Status</label>
                    <select
                      value={formData.status}
                      onChange={(e: any) => setFormData({ ...formData, status: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="active">Active</option>
                      <option value="paused">Paused</option>
                      <option value="draft">Disabled / Draft</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Ready to Post</label>
                    <select
                      value={formData.readyToPost}
                      onChange={(e: any) => setFormData({ ...formData, readyToPost: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="no">No (Auto-Edit / Re-Cut clips)</option>
                      <option value="yes">Yes (Pre-edited ready to post)</option>
                    </select>
                  </div>

                  {formData.readyToPost === 'yes' ? (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">
                          Video par Subtitle Laga Hai?
                        </label>
                        <select
                          value={formData.readyToPostSubtitles}
                          onChange={(e: any) => {
                            const val = e.target.value as 'no' | 'yes'
                            setFormData({
                              ...formData,
                              readyToPostSubtitles: val,
                              enableSubtitles: val === 'yes' ? 'Always Burn Subtitles' : 'Disabled (Fallback to AI Captions)',
                            })
                          }}
                          className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        >
                          <option value="no">Yes, Subtitle Already Laga Hai (Upload as-is)</option>
                          <option value="yes">No, Subtitles Add Karne Hain (Burn Subtitles Only)</option>
                        </select>
                        <p className="text-[10px] text-muted-foreground mt-1">
                          Agar subtitle pehle se nahi laga to sirf subtitles burn honge (no cut/crop).
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">
                          Video par Logo Lagana Hai?
                        </label>
                        <select
                          value={formData.readyToPostLogo}
                          onChange={(e: any) => setFormData({ ...formData, readyToPostLogo: e.target.value })}
                          className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        >
                          <option value="no">No — Logo Nahi Lagana</option>
                          <option value="yes">Yes — Add Logo Overlay</option>
                        </select>
                        <p className="text-[10px] text-muted-foreground mt-1">
                          Yes karne par neeche Visual Overlay &amp; Logo section show hoga.
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">
                          Subtitles on Video?
                        </label>
                        <select
                          value={formData.enableSubtitles.toLowerCase().startsWith('disabled') ? 'no' : 'yes'}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              enableSubtitles: e.target.value === 'yes' ? 'Always Burn Subtitles' : 'Disabled (Fallback to AI Captions)',
                            })
                          }
                          className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        >
                          <option value="yes">Yes — Burn Subtitles on Clips</option>
                          <option value="no">No — Already Has Subtitles / Off</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">
                          On-Screen Text Hook?
                        </label>
                        <select
                          value={formData.enableOnScreenText}
                          onChange={(e: any) => setFormData({ ...formData, enableOnScreenText: e.target.value })}
                          className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        >
                          <option value="yes">Yes — Show On-Screen Text</option>
                          <option value="no">No — Off (Hide On-Screen Text & Guides)</option>
                        </select>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Subcampaign GID / Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Sheet GID or variant name"
                      value={formData.subcampaignGid}
                      onChange={(e) => setFormData({ ...formData, subcampaignGid: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Channel Submission Link (Whop)</label>
                    <input
                      type="text"
                      placeholder="e.g. https://whop.com/clip-farm-official/exp_sKCcnfigfcLoSb/app/"
                      value={formData.submissionLink}
                      onChange={(e) => setFormData({ ...formData, submissionLink: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                    <p className="text-[10px] text-muted-foreground mt-1">
                      System will navigate to this Whop channel URL, dismiss 'Got it' popup, search for this campaign, and submit clips.
                    </p>
                  </div>

                  {/* TARGET PLATFORMS SELECTION */}
                  <div className="col-span-1 sm:col-span-2 pt-1">
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      Target Platforms <span className="text-red-500">*</span>
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, platformOption: 'youtube' })}
                        className={`flex items-center justify-center gap-2 p-2.5 rounded-lg border text-xs font-semibold transition-all ${
                          formData.platformOption === 'youtube'
                            ? 'bg-red-500/10 border-red-500/40 text-red-600 dark:text-red-400 shadow-sm ring-1 ring-red-500/30'
                            : 'bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/30'
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-red-500 shrink-0"></span>
                        YouTube Only
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, platformOption: 'instagram' })}
                        className={`flex items-center justify-center gap-2 p-2.5 rounded-lg border text-xs font-semibold transition-all ${
                          formData.platformOption === 'instagram'
                            ? 'bg-fuchsia-500/10 border-fuchsia-500/40 text-fuchsia-600 dark:text-fuchsia-400 shadow-sm ring-1 ring-fuchsia-500/30'
                            : 'bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/30'
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-fuchsia-500 shrink-0"></span>
                        Instagram Only
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, platformOption: 'both' })}
                        className={`flex items-center justify-center gap-2 p-2.5 rounded-lg border text-xs font-semibold transition-all ${
                          formData.platformOption === 'both'
                            ? 'bg-gradient-to-r from-red-500/10 to-fuchsia-500/10 border-primary/40 text-primary shadow-sm ring-1 ring-primary/30'
                            : 'bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/30'
                        }`}
                      >
                        <span className="flex gap-1 shrink-0">
                          <span className="w-2 h-2 rounded-full bg-red-500"></span>
                          <span className="w-2 h-2 rounded-full bg-fuchsia-500"></span>
                        </span>
                        Both (YT + IG)
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: RULES & SOURCE MATERIAL */}
              <div className="space-y-3 pt-3 border-t border-border">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Film size={14} /> Source Material & Rules
                </h4>
                {/* PLATFORM-SPECIFIC SETTINGS & GUIDELINES */}
                {(formData.platformOption === 'youtube' || formData.platformOption === 'both') && (
                  <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/5 space-y-3">
                    <div className="flex items-center justify-between border-b border-red-500/20 pb-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-400">
                        <span className="w-2 h-2 rounded-full bg-red-500"></span>
                        🔴 YouTube Platform Settings & Guidelines
                      </span>
                      <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">Shorts / Videos</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">
                          YouTube Mention Required?
                        </label>
                        <select
                          value={formData.fixYoutubeMentions}
                          onChange={(e: any) => setFormData({ ...formData, fixYoutubeMentions: e.target.value })}
                          className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500/50"
                        >
                          <option value="no">No Mention</option>
                          <option value="yes">Yes — Mention Channel</option>
                        </select>
                      </div>

                      {formData.fixYoutubeMentions === 'yes' && (
                        <div>
                          <label className="block text-xs font-medium text-foreground mb-1">
                            YouTube Channel Handle
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. @SEGA_West"
                            value={formData.youtubeMentionChannel}
                            onChange={(e) => setFormData({ ...formData, youtubeMentionChannel: e.target.value })}
                            className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-red-500/50"
                          />
                          <p className="text-[10px] text-muted-foreground mt-0.5">Handle to tag on YouTube</p>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">
                          YouTube CPM ($ / 1k Views)
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 5.00"
                          value={formData.youtubeCpm}
                          onChange={(e) => setFormData({ ...formData, youtubeCpm: e.target.value })}
                          className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500/50"
                        />
                        <p className="text-[10px] text-muted-foreground mt-0.5">Rate per 1k views on YT</p>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">
                          YouTube Minimum Views
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="1000"
                          value={formData.youtubeMinViews}
                          onChange={(e) => setFormData({ ...formData, youtubeMinViews: Number(e.target.value) })}
                          className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500/50"
                        />
                        <p className="text-[10px] text-muted-foreground mt-0.5">Views threshold for payment</p>
                      </div>
                    </div>

                    <div className={`grid grid-cols-1 ${formData.enableOnScreenText === 'yes' && formData.readyToPost !== 'yes' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3 pt-1`}>
                      {formData.enableOnScreenText === 'yes' && formData.readyToPost !== 'yes' && (
                        <div>
                          <label className="block text-xs font-medium text-foreground mb-1">YouTube On-Screen Text Guide</label>
                          <textarea
                            rows={2}
                            placeholder="Hook guidelines for YouTube..."
                            value={formData.youtubeOnScreenTextAiGuide}
                            onChange={(e) => setFormData({ ...formData, youtubeOnScreenTextAiGuide: e.target.value })}
                            className="w-full p-2 bg-background border border-input rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-red-500/50"
                          />
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">YouTube Titles AI Guide</label>
                        <textarea
                          rows={2}
                          placeholder="Title curiosity guidelines..."
                          value={formData.youtubeTitlesAiGuide}
                          onChange={(e) => setFormData({ ...formData, youtubeTitlesAiGuide: e.target.value })}
                          className="w-full p-2 bg-background border border-input rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-red-500/50"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">YouTube Description Guide</label>
                        <textarea
                          rows={2}
                          placeholder="YouTube descriptions & links..."
                          value={formData.youtubeDescriptionsAiGuide}
                          onChange={(e) => setFormData({ ...formData, youtubeDescriptionsAiGuide: e.target.value })}
                          className="w-full p-2 bg-background border border-input rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-red-500/50"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {(formData.platformOption === 'instagram' || formData.platformOption === 'both') && (
                  <div className="p-3.5 rounded-xl border border-fuchsia-500/30 bg-fuchsia-500/5 space-y-3">
                    <div className="flex items-center justify-between border-b border-fuchsia-500/20 pb-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-fuchsia-600 dark:text-fuchsia-400">
                        <span className="w-2 h-2 rounded-full bg-fuchsia-500"></span>
                        🟣 Instagram Platform Settings & Guidelines
                      </span>
                      <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">Reels</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">
                          Instagram Mention Required?
                        </label>
                        <select
                          value={formData.fixInstagramMentions}
                          onChange={(e: any) => setFormData({ ...formData, fixInstagramMentions: e.target.value })}
                          className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-500/50"
                        >
                          <option value="no">No Mention</option>
                          <option value="yes">Yes — Mention Account</option>
                        </select>
                      </div>

                      {formData.fixInstagramMentions === 'yes' && (
                        <div>
                          <label className="block text-xs font-medium text-foreground mb-1">
                            Instagram Account Handle
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. @sega"
                            value={formData.instagramMention}
                            onChange={(e) => setFormData({ ...formData, instagramMention: e.target.value })}
                            className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-fuchsia-500/50"
                          />
                          <p className="text-[10px] text-muted-foreground mt-0.5">Handle to tag on Instagram</p>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">
                          Instagram CPM ($ / 1k Views)
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 4.00"
                          value={formData.instagramCpm}
                          onChange={(e) => setFormData({ ...formData, instagramCpm: e.target.value })}
                          className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-500/50"
                        />
                        <p className="text-[10px] text-muted-foreground mt-0.5">Rate per 1k views on IG</p>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">
                          Instagram Minimum Views
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="2000"
                          value={formData.instagramMinViews}
                          onChange={(e) => setFormData({ ...formData, instagramMinViews: Number(e.target.value) })}
                          className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-500/50"
                        />
                        <p className="text-[10px] text-muted-foreground mt-0.5">Views threshold for payment</p>
                      </div>
                    </div>

                    <div className={`grid grid-cols-1 ${formData.enableOnScreenText === 'yes' && formData.readyToPost !== 'yes' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3 pt-1`}>
                      {formData.enableOnScreenText === 'yes' && formData.readyToPost !== 'yes' && (
                        <div>
                          <label className="block text-xs font-medium text-foreground mb-1">Instagram On-Screen Text Guide</label>
                          <textarea
                            rows={2}
                            placeholder="Reels on-screen text hook..."
                            value={formData.instagramOnScreenTextAiGuide}
                            onChange={(e) => setFormData({ ...formData, instagramOnScreenTextAiGuide: e.target.value })}
                            className="w-full p-2 bg-background border border-input rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-fuchsia-500/50"
                          />
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">Instagram Caption & Hook Guide</label>
                        <textarea
                          rows={2}
                          placeholder="Instagram caption, CTA, comment hook..."
                          value={formData.instagramCaptionGuide}
                          onChange={(e) => setFormData({ ...formData, instagramCaptionGuide: e.target.value })}
                          className="w-full p-2 bg-background border border-input rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-fuchsia-500/50"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">Instagram Hashtags & Info</label>
                        <textarea
                          rows={2}
                          placeholder="#gaming #reels #ad..."
                          value={formData.instagramDescriptionsAiGuide}
                          onChange={(e) => setFormData({ ...formData, instagramDescriptionsAiGuide: e.target.value })}
                          className="w-full p-2 bg-background border border-input rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-fuchsia-500/50"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Whop Channel Name</label>
                    <input
                      type="text"
                      placeholder="e.g. #clipping-submissions"
                      value={formData.whopChannelName}
                      onChange={(e) => setFormData({ ...formData, whopChannelName: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Enable Pending Tasks Feature</label>
                    <select
                      value={formData.enablePendingTasks}
                      onChange={(e: any) => setFormData({ ...formData, enablePendingTasks: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="disabled">Disabled</option>
                      <option value="enabled">Enabled (Show crossed videos in pending)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Daily Post Limit</label>
                    <input
                      type="number"
                      min={1}
                      placeholder="45"
                      value={formData.dailyPostLimit}
                      onChange={(e) => setFormData({ ...formData, dailyPostLimit: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Drive / YouTube Video URLs</label>
                  <textarea
                    rows={2}
                    placeholder="https://drive.google.com/drive/folders/..., https://youtu.be/..."
                    value={formData.sourceVideoUrls}
                    onChange={(e) => setFormData({ ...formData, sourceVideoUrls: e.target.value })}
                    className="w-full p-2.5 bg-background border border-input rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="specifyTimeRanges"
                    checked={formData.specifyTimeRanges}
                    onChange={(e) => setFormData({ ...formData, specifyTimeRanges: e.target.checked })}
                    className="rounded border-input text-primary focus:ring-ring"
                  />
                  <label htmlFor="specifyTimeRanges" className="text-xs text-foreground cursor-pointer">
                    Specify Time Ranges for Video Downloads
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Min Engagement Rate</label>
                    <input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={formData.minEngagementRate}
                      onChange={(e) => setFormData({ ...formData, minEngagementRate: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Audio Notes</label>
                  <input
                    type="text"
                    placeholder="e.g. keep original audio, remove music"
                    value={formData.audioNotes}
                    onChange={(e) => setFormData({ ...formData, audioNotes: e.target.value })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>

              {/* SECTION 3: CONTINUOUS RANDOM CLIP EDITING (BRAND-SAFE WHOP SHORTS STYLE) */}
              {formData.readyToPost !== 'yes' && (
              <div className="space-y-3 pt-3 border-t border-border">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Sliders size={14} /> Smart Continuous Clip & Subtitle Editor (9:16 Vertical)
                  </h4>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                    Continuous 9:16 Full Frame
                  </span>
                </div>

                {/* Info Card explaining the Engine */}
                <div className="bg-primary/5 border border-primary/15 rounded-xl p-3 text-xs space-y-1.5">
                  <p className="font-semibold text-foreground flex items-center gap-1.5">
                    ✨ Continuous Random Clip Slicing + On-Screen Hook + Burned Subtitles
                  </p>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Slices a single continuous segment from a random source video at a random timestamp matching your target duration.
                    Applies brand-safe 9:16 vertical crop, burns stylish on-screen text banners, and burns crystal-clear karaoke subtitles directly onto every short.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Target / Clip Duration (seconds)</label>
                    <input
                      type="number"
                      min={15}
                      max={180}
                      placeholder="45"
                      value={formData.shortDuration}
                      onChange={(e) => setFormData({ ...formData, shortDuration: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Length of the continuous clip (15s–180s, default 45s).
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Audio Volume Multiplier</label>
                    <input
                      type="number"
                      step="0.1"
                      min={0.5}
                      max={3.0}
                      placeholder="1.0"
                      value={formData.volumeMultiplier ?? 1.0}
                      onChange={(e) => setFormData({ ...formData, volumeMultiplier: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Audio level: 1.0 = standard, 1.2 = +20% boost.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Slicing Mode</label>
                    <div className="px-3 py-2 bg-muted/40 border border-input rounded-lg text-xs font-medium text-foreground flex items-center justify-between h-[38px]">
                      <span className="flex items-center gap-1.5 text-primary font-semibold">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        Random Continuous Cut
                      </span>
                      <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-bold">
                        9:16 Auto
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Smooth continuous cut (no fragmented story jump cuts).
                    </p>
                  </div>
                </div>

                {/* Video Aspect Ratio & Frame Canvas Background Color */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3.5 rounded-xl border border-primary/25 bg-primary/5">
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">
                      Video Aspect Ratio (Inside 9:16 Canvas)
                    </label>
                    <select
                      value={formData.videoAspectRatio}
                      onChange={(e: any) => setFormData({ ...formData, videoAspectRatio: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="9:16">9:16 (Full Frame Vertical - Standard Shorts)</option>
                      <option value="4:3">4:3 (Standard Aspect Ratio - Centered)</option>
                      <option value="1:1">1:1 (Square Aspect Ratio - Centered)</option>
                      <option value="16:9">16:9 (Widescreen Landscape - Centered)</option>
                    </select>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Prevents over-zooming on 9:16 or wide videos so characters stay completely in view.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">
                      Frame Background Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={formData.frameBackgroundColor.startsWith('#') && formData.frameBackgroundColor.length === 7 ? formData.frameBackgroundColor : '#000000'}
                        onChange={(e) => setFormData({ ...formData, frameBackgroundColor: e.target.value })}
                        className="w-9 h-9 p-0.5 rounded-lg border border-input cursor-pointer bg-background shrink-0"
                      />
                      <input
                        type="text"
                        placeholder="#000000"
                        value={formData.frameBackgroundColor}
                        onChange={(e) => setFormData({ ...formData, frameBackgroundColor: e.target.value })}
                        className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      <span className="text-[10px] text-muted-foreground">Presets:</span>
                      {[
                        { label: 'Black', val: '#000000' },
                        { label: 'White', val: '#ffffff' },
                        { label: 'Dark Gray', val: '#1e1e1e' },
                        { label: 'Navy', val: '#0f172a' },
                      ].map((p) => (
                        <button
                          key={p.val}
                          type="button"
                          onClick={() => setFormData({ ...formData, frameBackgroundColor: p.val })}
                          className={`px-1.5 py-0.5 rounded text-[10px] border font-mono transition-colors ${
                            formData.frameBackgroundColor.toLowerCase() === p.val.toLowerCase()
                              ? 'bg-primary/20 border-primary text-primary font-bold'
                              : 'border-border bg-background hover:bg-muted text-muted-foreground'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              )}

              {/* SECTION 4: ON-SCREEN TEXT, TITLES & DESCRIPTIONS */}
              <div className="space-y-3 pt-3 border-t border-border">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Type size={14} /> Titles, Descriptions & Content AI
                </h4>

                {formData.enableOnScreenText === 'yes' && formData.readyToPost !== 'yes' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1">On-Screen Text Pool</label>
                      <textarea
                        rows={2}
                        placeholder="One on-screen text overlay per line. Leave empty if you do NOT want any on-screen text."
                        value={formData.onScreenTextPool}
                        onChange={(e) => setFormData({ ...formData, onScreenTextPool: e.target.value })}
                        className="w-full p-2.5 bg-background border border-input rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">Use Single On-Screen Text Only</label>
                        <select
                          value={formData.singleOnScreenTextOnly}
                          onChange={(e: any) => setFormData({ ...formData, singleOnScreenTextOnly: e.target.value })}
                          className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        >
                          <option value="no">No (rotate / generate)</option>
                          <option value="yes">Yes (single static)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-foreground mb-1">On-screen Max Characters</label>
                        <input
                          type="number"
                          min={10}
                          placeholder="50"
                          value={formData.onScreenMaxCharacters}
                          onChange={(e) => setFormData({ ...formData, onScreenMaxCharacters: Number(e.target.value) })}
                          className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">FTC Disclosure</label>
                  <input
                    type="text"
                    placeholder="e.g. #ad #sponsored"
                    value={formData.ftcDisclosure}
                    onChange={(e) => setFormData({ ...formData, ftcDisclosure: e.target.value })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Max Title Characters</label>
                  <input
                    type="number"
                    min={20}
                    max={100}
                    placeholder="60"
                    value={formData.maxTitleCharacters}
                    onChange={(e) => setFormData({ ...formData, maxTitleCharacters: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-foreground">Predefined Description</label>
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.useOnlyPredefinedDesc}
                        onChange={(e) => setFormData({ ...formData, useOnlyPredefinedDesc: e.target.checked })}
                        className="rounded border-input text-primary"
                      />
                      <span>Use only predefined description</span>
                    </label>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="e.g. Subscribe for more clips! #fun"
                    value={formData.predefinedDescription}
                    onChange={(e) => setFormData({ ...formData, predefinedDescription: e.target.value })}
                    className="w-full p-2.5 bg-background border border-input rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Links in Description</label>
                  <textarea
                    rows={2}
                    placeholder={`e.g. https://global-link.com OR {"video_name": "https://specific-link.com"}`}
                    value={formData.linksInDescription}
                    onChange={(e) => setFormData({ ...formData, linksInDescription: e.target.value })}
                    className="w-full p-2.5 bg-background border border-input rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>

              {/* SECTION 5: VISUAL OVERLAY & LOGO */}
              {(formData.readyToPost !== 'yes' || formData.readyToPostLogo === 'yes') && (
              <div className="space-y-3 pt-3 border-t border-border">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Image size={14} /> Visual Overlay & Logo
                </h4>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Logo / Overlay URL</label>
                  <input
                    type="text"
                    placeholder="Google Drive image link or direct URL"
                    value={formData.logoOverlayUrl}
                    onChange={(e) => setFormData({ ...formData, logoOverlayUrl: e.target.value })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <span className="text-[11px] text-muted-foreground block mt-1">
                    Direct image link or Google Drive view link to transparent PNG brand watermark.
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Overlay Position</label>
                    <select
                      value={formData.overlayPosition}
                      onChange={(e) => setFormData({ ...formData, overlayPosition: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="Top Left">Top Left</option>
                      <option value="Top Center">Top Center</option>
                      <option value="Top Right">Top Right</option>
                      <option value="Middle Left">Middle Left</option>
                      <option value="Center">Center</option>
                      <option value="Middle Right">Middle Right</option>
                      <option value="Bottom Left">Bottom Left</option>
                      <option value="Bottom Center">Bottom Center</option>
                      <option value="Bottom Right">Bottom Right</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Logo Card / Style</label>
                    <select
                      value={formData.logoStyle}
                      onChange={(e) => setFormData({ ...formData, logoStyle: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring font-medium"
                    >
                      <option value="transparent">Transparent (As-Is)</option>
                      <option value="white_card">White Card Badge (For Black Logo)</option>
                      <option value="invert">Invert Color (Black → White)</option>
                      <option value="dark_card">Dark Card Badge (For White Logo)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Overlay Width (%)</label>
                    <input
                      type="number"
                      min={5}
                      max={100}
                      placeholder="60"
                      value={formData.overlayWidthPercent}
                      onChange={(e) => setFormData({ ...formData, overlayWidthPercent: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Placement Height (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      placeholder="50"
                      value={formData.overlayHeightPercent}
                      onChange={(e) => setFormData({ ...formData, overlayHeightPercent: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>
              </div>
              )}

              {/* SECTION 6: ON-SCREEN TEXT STYLING */}
              {formData.enableOnScreenText === 'yes' && formData.readyToPost !== 'yes' && (
              <div className="space-y-3 pt-3 border-t border-border">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Type size={14} /> On-Screen Text Styling
                </h4>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">On-Screen Text Font Name</label>
                  <input
                    type="text"
                    placeholder="Montenegrin Gothic One"
                    value={formData.onScreenFontName}
                    onChange={(e) => setFormData({ ...formData, onScreenFontName: e.target.value })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="useSameFont"
                    checked={formData.useSameFontForBannersAndSubs}
                    onChange={(e) => setFormData({ ...formData, useSameFontForBannersAndSubs: e.target.checked })}
                    className="rounded border-input text-primary focus:ring-ring"
                  />
                  <label htmlFor="useSameFont" className="text-xs text-foreground cursor-pointer font-medium">
                    Use same font for on-screen text and subtitles
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Text Color</label>
                    <input
                      type="text"
                      placeholder="white"
                      value={formData.onScreenTextColor}
                      onChange={(e) => setFormData({ ...formData, onScreenTextColor: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Placement Height (%)</label>
                    <input
                      type="number"
                      placeholder="27"
                      value={formData.onScreenPositionHeightPercent}
                      onChange={(e) => setFormData({ ...formData, onScreenPositionHeightPercent: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Font Size (px)</label>
                    <input
                      type="number"
                      placeholder="64"
                      value={formData.onScreenSizePx}
                      onChange={(e) => setFormData({ ...formData, onScreenSizePx: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Background Style</label>
                    <input
                      type="text"
                      placeholder="black@0.5, red@0.8, etc."
                      value={formData.onScreenBackground}
                      onChange={(e) => setFormData({ ...formData, onScreenBackground: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Styled Word Count</label>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      placeholder="0"
                      value={formData.onScreenStyledWordCount}
                      onChange={(e) => setFormData({ ...formData, onScreenStyledWordCount: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Styled Words Color</label>
                    <input
                      type="text"
                      placeholder="yellow"
                      value={formData.onScreenStyledWordsColor}
                      onChange={(e) => setFormData({ ...formData, onScreenStyledWordsColor: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="useSameSpeakingHighlight"
                    checked={formData.useSameForSpeakingWordHighlight}
                    onChange={(e) => setFormData({ ...formData, useSameForSpeakingWordHighlight: e.target.checked })}
                    className="rounded border-input text-primary focus:ring-ring"
                  />
                  <label htmlFor="useSameSpeakingHighlight" className="text-xs text-foreground cursor-pointer font-medium">
                    Use same color for speaking word highlight
                  </label>
                </div>
              </div>
              )}

              {/* SECTION 7: SUBTITLES & CAPTIONS */}
              {(formData.readyToPost === 'yes' ? formData.readyToPostSubtitles === 'yes' : !formData.enableSubtitles.toLowerCase().startsWith('disabled')) && (
              <div className="space-y-3 pt-3 border-t border-border">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Captions size={14} /> Subtitles & Captions Styling
                </h4>

                {formData.readyToPost !== 'yes' && (
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Subtitle Mode</label>
                  <select
                    value={formData.enableSubtitles}
                    onChange={(e) => setFormData({ ...formData, enableSubtitles: e.target.value })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="Always Burn Subtitles">Always Burn Subtitles</option>
                    <option value="Only if Available">Only if Available</option>
                  </select>
                </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Subtitle Font(s)</label>
                  <input
                    type="text"
                    placeholder="Montenegrin Gothic One"
                    value={formData.subtitleFonts}
                    onChange={(e) => setFormData({ ...formData, subtitleFonts: e.target.value })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Subtitle Color(s)</label>
                    <input
                      type="text"
                      placeholder="white"
                      value={formData.subtitleColors}
                      onChange={(e) => setFormData({ ...formData, subtitleColors: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Outline Colors</label>
                    <input
                      type="text"
                      placeholder="black"
                      value={formData.outlineColors}
                      onChange={(e) => setFormData({ ...formData, outlineColors: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Subtitle Word Size(s)</label>
                    <input
                      type="number"
                      placeholder="100"
                      value={formData.subtitleWordSize}
                      onChange={(e) => setFormData({ ...formData, subtitleWordSize: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Placement Height (%)</label>
                    <input
                      type="number"
                      placeholder="80"
                      value={formData.subtitlesPlacementHeightPercent}
                      onChange={(e) => setFormData({ ...formData, subtitlesPlacementHeightPercent: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Max Words Per Screen</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      placeholder="5"
                      value={formData.maxWordsPerScreen}
                      onChange={(e) => setFormData({ ...formData, maxWordsPerScreen: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1">Speaking Word Highlight</label>
                    <input
                      type="text"
                      placeholder="yellow"
                      value={formData.speakingWordHighlight}
                      onChange={(e) => setFormData({ ...formData, speakingWordHighlight: e.target.value })}
                      className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-2">
                    Subtitle Text Case
                  </label>
                  <div className="flex flex-wrap gap-2.5">
                    {['ALL UPPERCASE', 'all lowercase', 'Normal Text'].map((c) => (
                      <label
                        key={c}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                          formData.subtitleTextCases.includes(c)
                            ? 'bg-primary/10 border-primary text-primary'
                            : 'bg-card border-border text-foreground hover:bg-muted'
                        }`}
                      >
                        <input
                          type="radio"
                          name="subtitleTextCase"
                          checked={formData.subtitleTextCases.includes(c)}
                          onChange={() => toggleSubtitleCase(c)}
                          className="rounded-full border-input text-primary"
                        />
                        <span>{c}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              )}

              {/* SECTION 8: ADMIN GUIDE LINKS */}
              <div className="space-y-3 pt-3 border-t border-border">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <LinkIcon size={14} /> Admin Guidelines
                </h4>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Admin&apos;s Guide Links</label>
                  <input
                    type="text"
                    placeholder="e.g. Title:https://docs.google.com/...,Title2:https://docs.google.com/..."
                    value={formData.adminGuideLinks}
                    onChange={(e) => setFormData({ ...formData, adminGuideLinks: e.target.value })}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <span className="text-[11px] text-muted-foreground block mt-1">
                    Guideline documents will be displayed to users in their Campaign Catalog.
                  </span>
                </div>
              </div>

              {/* USER ACCESS */}
              <div className="space-y-3 pt-3 border-t border-border">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Users size={14} /> User Access
                </h4>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="assignAllUsers"
                    checked={formData.assignAllUsers}
                    onChange={(e) => setFormData({ ...formData, assignAllUsers: e.target.checked })}
                    className="rounded border-input text-primary focus:ring-ring"
                  />
                  <label htmlFor="assignAllUsers" className="text-xs text-foreground cursor-pointer font-medium">
                    Assign to All Active Users Automatically
                  </label>
                </div>
              </div>
            </div>

            {/* Right Column: Sticky Live 9:16 Mobile Phone Mockup (5 cols) */}
            <div className="lg:col-span-5 lg:sticky lg:top-0 space-y-4 pt-1">
              <CampaignPreviewMockup formData={formData} />
            </div>
          </div>

              {/* Modal Buttons (Screenshot 5 - Save Campaign) */}
              <div className="flex justify-end gap-2 pt-4 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors shadow-sm"
                >
                  {loading
                    ? (editingCampaign ? 'Updating Campaign...' : 'Saving Campaign...')
                    : (editingCampaign ? 'Update Campaign' : 'Save Campaign')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Access Modal */}
      {accessModalCampaign && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-foreground">
              Manage Access: {accessModalCampaign.name}
            </h3>
            <p className="text-xs text-muted-foreground">
              Select which registered users can view and run automations for this campaign.
            </p>

            <div className="space-y-2 max-h-60 overflow-y-auto border border-border rounded-lg p-3">
              {allUsers.length === 0 ? (
                <p className="text-xs text-muted-foreground">No users available.</p>
              ) : (
                allUsers.map((u) => {
                  const hasAccess = accessModalCampaign.assignedUsers.some((au) => au.id === u.id)
                  return (
                    <label key={u.id} className="flex items-center gap-2.5 p-1.5 hover:bg-muted/40 rounded cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        defaultChecked={hasAccess}
                        onChange={(e) => {
                          const currentIds = accessModalCampaign.assignedUsers.map((au) => au.id)
                          const updated = e.target.checked
                            ? [...currentIds, u.id]
                            : currentIds.filter((id) => id !== u.id)
                          setAccessModalCampaign({
                            ...accessModalCampaign,
                            assignedUsers: allUsers.filter((usr) => updated.includes(usr.id)),
                          })
                        }}
                        className="rounded border-input text-primary"
                      />
                      <div>
                        <p className="font-semibold text-foreground">{u.name || 'Unnamed'}</p>
                        <p className="text-[11px] text-muted-foreground">{u.email}</p>
                      </div>
                    </label>
                  )
                })
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                onClick={() => setAccessModalCampaign(null)}
                className="px-3.5 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleSaveAccess(
                    accessModalCampaign.id,
                    accessModalCampaign.assignedUsers.map((u) => u.id)
                  )
                }
                className="px-3.5 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90"
              >
                Save Permissions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* UPLOAD CLIPS TO VPS MODAL */}
      {uploadModalCampaign && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Upload size={18} className="text-purple-500" />
                  Upload Videos to VPS Storage
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Campaign: <span className="font-semibold text-foreground">{uploadModalCampaign.name}</span>
                </p>
              </div>
              <button
                onClick={() => setUploadModalCampaign(null)}
                className="p-1 rounded-md text-muted-foreground hover:bg-muted"
              >
                ✕
              </button>
            </div>

            {/* Current Pool Status */}
            <div className="grid grid-cols-2 gap-3 p-3 bg-muted/40 rounded-xl border border-border/60 text-xs">
              <div>
                <span className="text-muted-foreground block text-[11px]">Source Videos on VPS:</span>
                <span className="text-sm font-bold text-foreground">
                  {poolStatus ? poolStatus.sourceFilesCount : '...'} videos
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block text-[11px]">Edited Clips Ready:</span>
                <span className="text-sm font-bold text-purple-600 dark:text-purple-400">
                  {poolStatus ? `${poolStatus.editedClipsCount} / 100` : '...'}
                </span>
              </div>
            </div>

            <form onSubmit={handleUploadFiles} className="space-y-4">
              {/* Target Type Selector */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Upload Destination
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label
                    className={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                      uploadTargetType === 'sources'
                        ? 'border-purple-500 bg-purple-500/10 text-purple-600 dark:text-purple-400 font-semibold'
                        : 'border-border hover:bg-muted text-muted-foreground'
                    }`}
                  >
                    <input
                      type="radio"
                      name="targetType"
                      value="sources"
                      checked={uploadTargetType === 'sources'}
                      onChange={() => setUploadTargetType('sources')}
                      className="hidden"
                    />
                    <span>Raw Source Videos</span>
                  </label>
                  <label
                    className={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                      uploadTargetType === 'clips'
                        ? 'border-purple-500 bg-purple-500/10 text-purple-600 dark:text-purple-400 font-semibold'
                        : 'border-border hover:bg-muted text-muted-foreground'
                    }`}
                  >
                    <input
                      type="radio"
                      name="targetType"
                      value="clips"
                      checked={uploadTargetType === 'clips'}
                      onChange={() => setUploadTargetType('clips')}
                      className="hidden"
                    />
                    <span>Ready Edited Clips</span>
                  </label>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {uploadTargetType === 'sources'
                    ? 'Source videos will be cut & styled by the continuous editing engine.'
                    : 'Ready clips directly count towards the 100 clips pool and are ready to post.'}
                </p>
              </div>

              {/* File Input */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Select Video Files (MP4, MOV, WebM)
                </label>
                <input
                  type="file"
                  multiple
                  accept="video/mp4,video/quicktime,video/webm"
                  onChange={(e) => setUploadFiles(e.target.files)}
                  className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-purple-500/10 file:text-purple-600 dark:file:text-purple-400 hover:file:bg-purple-500/20 border border-border rounded-lg p-2 bg-background"
                />
                {uploadFiles && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1">
                    Selected {uploadFiles.length} file(s)
                  </p>
                )}
              </div>

              {uploadStatusMsg && (
                <div className={`p-2.5 rounded-lg text-xs ${
                  uploadStatusMsg.startsWith('✅')
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                    : 'bg-destructive/10 text-destructive border border-destructive/20'
                }`}>
                  {uploadStatusMsg}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setUploadModalCampaign(null)}
                  disabled={uploading}
                  className="px-3.5 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading || !uploadFiles || uploadFiles.length === 0}
                  className="px-4 py-1.5 bg-purple-600 text-white rounded-lg text-xs font-semibold hover:bg-purple-700 disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                >
                  {uploading ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" />
                      <span>Uploading to VPS...</span>
                    </>
                  ) : (
                    <>
                      <Upload size={13} />
                      <span>Upload Files</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CLIPS & SOURCES CONFIRMATION MODAL */}
      {deleteDataModalCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-2xl p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                  <Trash2 size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">Delete Clips &amp; Sources?</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Campaign: <strong className="text-foreground">{deleteDataModalCampaign.name}</strong>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDeleteDataModalCampaign(null)}
                className="p-1 rounded-md text-muted-foreground hover:bg-muted"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 space-y-2">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertCircle size={14} /> VPS Storage Clean-Up
              </p>
              <p className="text-[11px] leading-relaxed opacity-90">
                Are you sure? This will permanently delete all data for this campaign from the VPS storage:
              </p>
              <ul className="list-disc list-inside text-[11px] space-y-0.5 pl-1 opacity-90 font-mono">
                <li>All generated edited clips (.mp4 &amp; .meta.json)</li>
                <li>All downloaded source videos (.mp4, .mov, etc.)</li>
                <li>All transcript JSON files (.json)</li>
                <li>All hooks, CTAs, and overlay assets</li>
              </ul>
              <p className="text-[11px] pt-1.5 border-t border-rose-500/20 opacity-90">
                After deletion, you can freshly re-download sources or generate clips again from scratch.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setDeleteDataModalCampaign(null)}
                disabled={isDeletingData}
                className="px-4 py-2 border border-border rounded-xl text-xs font-semibold text-foreground hover:bg-muted transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteClipsAndSources}
                disabled={isDeletingData}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold transition disabled:opacity-50 shadow-sm"
              >
                {isDeletingData ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    <span>Deleting from VPS...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={13} />
                    <span>Yes, Delete Clips &amp; Sources</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
