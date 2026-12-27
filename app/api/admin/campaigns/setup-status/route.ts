import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth-helpers'
import { prisma } from '@/lib/db'
import * as fs from 'fs'
import * as path from 'path'
import {
  getCampaignDir,
  getSourcesDir,
  getAssetsDir,
  getClipsDir,
  getTranscriptsDir,
  isSetupComplete,
  runCampaignSetup,
  countEditedClips,
  countReadyToPostClips,
} from '@/tools/campaign-processor'
import { maintainCampaignClipPool, TARGET_EDITED_CLIPS } from '@/tools/continuous-edit-engine'
import {
  activeSetups,
  activeClipGenerations,
  triggerClipGeneration,
} from '@/lib/setup-tracker'

export const dynamic = 'force-dynamic'

/**
 * Derive clip generation status from active generator or DB automations for a campaign.
 * Automatically starts or resumes clip generation if campaign is active and pool has < 100 clips.
 */
async function getClipStatus(
  campaignId: string,
  clipCount: number,
  campaignCfg?: Record<string, any>,
  campaignName?: string,
  isActive = false,
  ytClipCount = 0,
  igClipCount = 0,
) {
  // If Ready to Post, check if subtitles are being burned or ready as-is
  if (campaignCfg?.readyToPost === 'yes') {
    const { getTitlePoolStats } = await import('@/tools/title-pool-manager')
    const titleStats = getTitlePoolStats(campaignId)
    const needsSubtitles = campaignCfg?.readyToPostSubtitles === 'yes'
    const needsLogo = campaignCfg?.readyToPostLogo === 'yes'
    if (needsSubtitles || needsLogo) {
      const sourcesDir = getSourcesDir(campaignId)
      const sourceTotal = fs.existsSync(sourcesDir)
        ? fs.readdirSync(sourcesDir).filter(f => /\.(mp4|mov|mkv|webm)$/i.test(f) && !f.startsWith('.')).length
        : 0
      const processedCount = Math.max(ytClipCount, igClipCount)
      const isProcessing = sourceTotal > 0 && processedCount < sourceTotal
      const label = needsSubtitles && needsLogo ? 'subtitles & logo' : needsLogo ? 'logo' : 'subtitles'
      return {
        clipStatus: (isProcessing ? 'generating' : 'ready') as 'generating' | 'ready',
        clipProgress: isProcessing
          ? `⚙️ Adding ${label}... (${processedCount}/${sourceTotal} ready)`
          : `✅ ${processedCount} processed clip(s) ready (${titleStats.unused} AI titles)`,
        clipError: null,
        editingApproved: true,
      }
    }
    return {
      clipStatus: 'ready' as const,
      clipProgress: `✅ Ready to Post (${clipCount} clips available, ${titleStats.unused} AI titles in pool)`,
      clipError: null,
      editingApproved: true,
    }
  }

  const editingApproved = campaignCfg?.editingApproved === true
  const hasPerPlatformFlags =
    campaignCfg?.editingApprovedYoutube !== undefined ||
    campaignCfg?.editingApprovedInstagram !== undefined
  const editingApprovedYoutube = hasPerPlatformFlags
    ? campaignCfg?.editingApprovedYoutube === true
    : editingApproved
  const editingApprovedInstagram = hasPerPlatformFlags
    ? campaignCfg?.editingApprovedInstagram === true
    : editingApproved

  // Check if an editing process is already actively running on disk (platform-specific or legacy lock)
  const campaignDir = getCampaignDir(campaignId)
  const lockPaths = [
    path.join(campaignDir, '.editing.youtube.lock'),
    path.join(campaignDir, '.editing.instagram.lock'),
    path.join(campaignDir, '.editing.lock'), // legacy
  ]
  let isDiskLockActive = false
  try {
    for (const lockPath of lockPaths) {
      if (fs.existsSync(lockPath)) {
        const stat = fs.statSync(lockPath)
        if (Date.now() - stat.mtimeMs < 10 * 60 * 1000) {
          isDiskLockActive = true
          break
        }
      }
    }
  } catch {}

  if (isDiskLockActive) {
    const progressParts: string[] = []
    if (editingApprovedYoutube) progressParts.push(`YT:${ytClipCount}/100`)
    if (editingApprovedInstagram) progressParts.push(`IG:${igClipCount}/100`)
    return {
      clipStatus: 'generating' as const,
      clipProgress: `⚙️ Generating clips... (${progressParts.join(' · ') || `${clipCount}/100`})`,
      clipError: null,
      editingApproved: true,
      editingApprovedYoutube,
      editingApprovedInstagram,
    }
  }

  // Check active in-memory clip generation first (per-platform keys)
  const activeYtGen = activeClipGenerations.get(`${campaignId}:youtube`) || activeClipGenerations.get(campaignId)
  const activeIgGen = activeClipGenerations.get(`${campaignId}:instagram`)
  if ((activeYtGen && activeYtGen.status === 'generating') || (activeIgGen && activeIgGen.status === 'generating')) {
    const activeMsg =
      (activeIgGen?.status === 'generating' ? activeIgGen.progress : null) ||
      (activeYtGen?.status === 'generating' ? activeYtGen.progress : null) ||
      `⚙️ Generating clips... (YT:${ytClipCount}/100 · IG:${igClipCount}/100)`
    return {
      clipStatus: 'generating' as const,
      clipProgress: activeMsg,
      clipError: null,
      editingApproved: true,
      editingApprovedYoutube,
      editingApprovedInstagram,
    }
  }

  // 🚀 AUTO-RESUME: Only if campaign is active, sources are ready, AND admin has approved/started editing
  // Check per-platform — resume only if any approved platform is below 100
  const ytNeedsMore = editingApprovedYoutube && ytClipCount < TARGET_EDITED_CLIPS
  const igNeedsMore = editingApprovedInstagram && igClipCount < TARGET_EDITED_CLIPS
  if (isActive && campaignCfg && (ytNeedsMore || igNeedsMore)) {
    const sourcesDir = getSourcesDir(campaignId)
    const hasSources = fs.existsSync(sourcesDir) && fs.readdirSync(sourcesDir).some(f => !f.startsWith('.'))
    if (hasSources) {
      let triggered = false
      if (ytNeedsMore && (!activeYtGen || activeYtGen.status !== 'error')) {
        triggerClipGeneration(campaignId, {
          ...campaignCfg,
          campaignName: campaignName || 'Campaign',
          niche: campaignCfg.niche || 'general',
        }, 'youtube')
        triggered = true
      }
      if (igNeedsMore && (!activeIgGen || activeIgGen.status !== 'error')) {
        triggerClipGeneration(campaignId, {
          ...campaignCfg,
          campaignName: campaignName || 'Campaign',
          niche: campaignCfg.niche || 'general',
        }, 'instagram')
        triggered = true
      }
      if (triggered) {
        const progressParts: string[] = []
        if (editingApprovedYoutube) progressParts.push(`YT:${ytClipCount}/100`)
        if (editingApprovedInstagram) progressParts.push(`IG:${igClipCount}/100`)
        return {
          clipStatus: 'generating' as const,
          clipProgress: `⚙️ Generating clips... (${progressParts.join(' · ')})`,
          clipError: null,
          editingApproved: true,
          editingApprovedYoutube,
          editingApprovedInstagram,
        }
      }
    }
  }

  const activeGen = activeYtGen || activeIgGen
  if (activeGen && activeGen.status === 'error' && clipCount === 0) {
    return {
      clipStatus: 'error' as const,
      clipProgress: null,
      clipError: activeGen.error || 'Clip generation failed',
      editingApproved,
      editingApprovedYoutube,
      editingApprovedInstagram,
    }
  }

  // Check if any DB automation is currently running/queued for this campaign
  const activeAutomation = await prisma.automation.findFirst({
    where: {
      campaignId,
      status: { in: ['running', 'queued'] },
    },
    select: { status: true, startedAt: true, name: true },
    orderBy: { createdAt: 'desc' },
  })

  if (activeAutomation) {
    return {
      clipStatus: activeAutomation.status === 'running' ? 'generating' : 'queued',
      clipProgress: activeAutomation.status === 'running'
        ? `⚙️ Generating clips... (${clipCount} ready so far)`
        : `⏳ Queued for clip generation`,
      clipError: null,
    }
  }

  // Check most recent automation for errors
  const lastAutomation = await prisma.automation.findFirst({
    where: { campaignId },
    select: { status: true, errorMessage: true, completedAt: true },
    orderBy: { createdAt: 'desc' },
  })

  if (lastAutomation?.status === 'failed' && clipCount === 0) {
    return {
      clipStatus: 'error',
      clipProgress: null,
      clipError: lastAutomation.errorMessage || 'Clip generation failed',
    }
  }

  if (clipCount > 0) {
    return {
      clipStatus: 'ready' as const,
      clipProgress: `✅ ${clipCount} clip(s) ready`,
      clipError: null,
      editingApproved,
      editingApprovedYoutube,
      editingApprovedInstagram,
    }
  }

  if (lastAutomation?.status === 'completed') {
    return {
      clipStatus: 'ready' as const,
      clipProgress: '✅ Last run completed (0 new clips)',
      clipError: null,
      editingApproved,
    }
  }

  return {
    clipStatus: 'pending' as const,
    clipProgress: editingApproved ? 'Queued for auto-editing' : 'Style Confirmation Pending (Click Start Auto-Editing when ready)',
    clipError: null,
    editingApproved,
    editingApprovedYoutube,
    editingApprovedInstagram,
  }
}

/**
 * GET /api/admin/campaigns/setup-status?campaignId=xxx
 * Returns the real-time setup/download AND clip generation status for campaigns.
 */
export async function GET(req: NextRequest) {
  try {
    await requireAdmin()

    const { searchParams } = new URL(req.url)
    const campaignId = searchParams.get('campaignId')

    // If no campaignId, return all campaign statuses
    if (!campaignId) {
      const campaigns = await prisma.campaign.findMany({
        select: { id: true, name: true, config: true, status: true },
        orderBy: { createdAt: 'desc' },
      })

      const statuses = await Promise.all(campaigns.map(async (c) => {
        const cfg = (c.config || {}) as Record<string, any>
        const sourceUrls = cfg.sourceVideoUrls || cfg.driveYoutubeUrls || ''
        const hasSourceUrls = !!sourceUrls.trim()
        const setupDone = isSetupComplete(c.id)
        const active = activeSetups.get(c.id)
        const sourcesDir = getSourcesDir(c.id)
        const sourceCount = fs.existsSync(sourcesDir)
          ? fs.readdirSync(sourcesDir).filter(f => !f.startsWith('.')).length
          : 0
        const isReady = cfg.readyToPost === 'yes'
        const requireProcessed = cfg.readyToPostSubtitles === 'yes' || cfg.readyToPostLogo === 'yes'
        const ytClipCount = isReady
          ? countReadyToPostClips(c.id, 'youtube', requireProcessed)
          : countEditedClips(c.id, 'youtube')
        const igClipCount = isReady
          ? countReadyToPostClips(c.id, 'instagram', requireProcessed)
          : countEditedClips(c.id, 'instagram')
        const clipCount = ytClipCount + igClipCount

        let sourceStatus: string
        if (active && active.status === 'downloading') {
          sourceStatus = 'downloading'
        } else if (active && active.status === 'error') {
          sourceStatus = 'error'
        } else if (sourceCount > 0) {
          sourceStatus = 'ready'
        } else if (!hasSourceUrls) {
          sourceStatus = 'no_sources'
        } else {
          sourceStatus = 'pending'
        }

        const clipInfo = await getClipStatus(c.id, clipCount, cfg, c.name, c.status === 'active', ytClipCount, igClipCount)

        return {
          campaignId: c.id,
          name: c.name,
          sourceStatus,
          sourceCount,
          clipCount,
          ytClipCount,
          igClipCount,
          setupComplete: setupDone,
          progress: active?.progress || null,
          error: active?.error || null,
          startedAt: active?.startedAt || null,
          ...clipInfo,
        }
      }))

      return NextResponse.json({ statuses })
    }

    // Single campaign status
    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      select: { id: true, name: true, config: true, status: true },
    })

    if (!campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
    }

    const cfg = (campaign.config || {}) as Record<string, any>
    const sourceUrls = cfg.sourceVideoUrls || cfg.driveYoutubeUrls || ''
    const hasSourceUrls = !!sourceUrls.trim()
    const setupDone = isSetupComplete(campaignId)
    const active = activeSetups.get(campaignId)

    const sourcesDir = getSourcesDir(campaignId)
    const clipsDir = getClipsDir(campaignId)

    const sourceFiles = fs.existsSync(sourcesDir)
      ? fs.readdirSync(sourcesDir).filter(f => !f.startsWith('.'))
      : []
    const isReady2 = cfg.readyToPost === 'yes'
    const requireProcessed2 = cfg.readyToPostSubtitles === 'yes' || cfg.readyToPostLogo === 'yes'
    const ytClipCount2 = isReady2
      ? countReadyToPostClips(campaignId, 'youtube', requireProcessed2)
      : countEditedClips(campaignId, 'youtube')
    const igClipCount2 = isReady2
      ? countReadyToPostClips(campaignId, 'instagram', requireProcessed2)
      : countEditedClips(campaignId, 'instagram')
    const clipCount = ytClipCount2 + igClipCount2

    let sourceStatus: string
    if (active && active.status === 'downloading') {
      sourceStatus = 'downloading'
    } else if (active && active.status === 'error') {
      sourceStatus = 'error'
    } else if (sourceFiles.length > 0) {
      sourceStatus = 'ready'
    } else if (!hasSourceUrls) {
      sourceStatus = 'no_sources'
    } else {
      sourceStatus = 'pending'
    }

    const clipInfo = await getClipStatus(campaignId, clipCount, cfg, campaign.name, campaign.status === 'active', ytClipCount2, igClipCount2)

    return NextResponse.json({
      campaignId,
      name: campaign.name,
      sourceStatus,
      setupComplete: setupDone,
      sourceFiles: sourceFiles.slice(0, 50),
      sourceCount: sourceFiles.length,
      clipCount,
      ytClipCount: ytClipCount2,
      igClipCount: igClipCount2,
      progress: active?.progress || null,
      error: active?.error || null,
      startedAt: active?.startedAt || null,
      elapsedMs: active?.startedAt ? Date.now() - active.startedAt : null,
      ...clipInfo,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to get setup status' }, { status: 500 })
  }
}

/**
 * POST /api/admin/campaigns/setup-status
 * Trigger campaign setup (download sources, logos, hooks, transcripts) in background.
 * Body: { campaignId: string }
 */
export async function POST(req: NextRequest) {
  try {
    await requireAdmin()

    const { campaignId, force, action, platform: actionPlatform } = await req.json()
    if (!campaignId) {
      return NextResponse.json({ error: 'campaignId is required' }, { status: 400 })
    }

    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
    })

    if (!campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
    }

    const cfg = (campaign.config || {}) as Record<string, any>

    // ── ACTION: Generate Clips / Start Auto-Editing ─────────────────────────
    if (action === 'generate_clips' || action === 'start_editing') {
      // If Ready to Post, no FFMPEG video generation needed — just sync videos & titles pool
      if (cfg.readyToPost === 'yes') {
        const { syncReadyToPostCampaign, getTitlePoolStats } = await import('@/tools/title-pool-manager')
        const syncRes = await syncReadyToPostCampaign(campaignId, {
          ...cfg,
          campaignName: campaign.name,
          niche: cfg.niche || 'general',
        })
        const stats = getTitlePoolStats(campaignId)
        return NextResponse.json({
          message: `Ready to Post campaign synced: ${syncRes.clipsReady} clips available, ${stats.unused} AI titles in pool.`,
          status: 'ready',
          campaignId,
          clipCount: syncRes.clipsReady,
          editingApproved: true,
        })
      }

      const sourcesDir = getSourcesDir(campaignId)
      const sourceCount = fs.existsSync(sourcesDir)
        ? fs.readdirSync(sourcesDir).filter(f => !f.startsWith('.')).length
        : 0

      if (sourceCount === 0) {
        return NextResponse.json({
          error: 'No source videos found. Please download source videos first.',
        }, { status: 400 })
      }

      const normalizedPlatform = (actionPlatform === 'instagram') ? 'instagram' : 'youtube'

      // Mark editing as approved by admin for THIS platform so background worker can maintain 100 clips per platform
      const updatedCfg: Record<string, any> = {
        ...cfg,
        editingApproved: true, // backward compat
        editingApprovedYoutube: normalizedPlatform === 'youtube' ? true : (cfg.editingApprovedYoutube ?? false),
        editingApprovedInstagram: normalizedPlatform === 'instagram' ? true : (cfg.editingApprovedInstagram ?? false),
      }
      await prisma.campaign.update({
        where: { id: campaignId },
        data: { config: updatedCfg },
      })

      const existingPlatformClips = countEditedClips(campaignId, normalizedPlatform)
      if (existingPlatformClips >= TARGET_EDITED_CLIPS) {
        return NextResponse.json({
          message: `${normalizedPlatform.toUpperCase()} already has ${existingPlatformClips} clips in pool (target ${TARGET_EDITED_CLIPS} reached). Auto-editing enabled.`,
          status: 'ready',
          campaignId,
          clipCount: existingPlatformClips,
          editingApproved: true,
          editingApprovedYoutube: updatedCfg.editingApprovedYoutube,
          editingApprovedInstagram: updatedCfg.editingApprovedInstagram,
        })
      }

      triggerClipGeneration(campaignId, {
        ...updatedCfg,
        campaignName: campaign.name,
        niche: (updatedCfg.niche as string) || 'general',
      }, normalizedPlatform)

      return NextResponse.json({
        message: `Auto-editing started for ${normalizedPlatform.toUpperCase()}! The system will maintain 100 clips for ${normalizedPlatform}.`,
        status: 'generating',
        campaignId,
        editingApproved: true,
        editingApprovedYoutube: updatedCfg.editingApprovedYoutube,
        editingApprovedInstagram: updatedCfg.editingApprovedInstagram,
      })
    }

    // ── ACTION: Pause Auto-Editing ──────────────────────────────────────────
    if (action === 'pause_editing') {
      const normalizedPlatform = (actionPlatform === 'instagram') ? 'instagram' : 'youtube'
      const updatedCfg: Record<string, any> = {
        ...cfg,
        // Per-platform flags
        editingApprovedYoutube: normalizedPlatform === 'youtube' ? false : (cfg.editingApprovedYoutube ?? true),
        editingApprovedInstagram: normalizedPlatform === 'instagram' ? false : (cfg.editingApprovedInstagram ?? true),
      }
      // Only set legacy editingApproved=false if BOTH platforms are paused
      updatedCfg.editingApproved = (updatedCfg.editingApprovedYoutube || updatedCfg.editingApprovedInstagram)
      await prisma.campaign.update({
        where: { id: campaignId },
        data: { config: updatedCfg },
      })
      activeClipGenerations.delete(`${campaignId}:${normalizedPlatform}`)
      activeClipGenerations.delete(campaignId)

      // Remove platform-specific lock file
      try {
        const lockPath = path.join(getCampaignDir(campaignId), `.editing.${normalizedPlatform}.lock`)
        if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath)
        // Also remove legacy lock
        const legacyLock = path.join(getCampaignDir(campaignId), '.editing.lock')
        if (fs.existsSync(legacyLock)) fs.unlinkSync(legacyLock)
      } catch {}

      return NextResponse.json({
        message: `Auto-editing paused for ${normalizedPlatform}. Background clip generation stopped.`,
        status: 'paused',
        campaignId,
        editingApproved: updatedCfg.editingApproved,
        editingApprovedYoutube: updatedCfg.editingApprovedYoutube,
        editingApprovedInstagram: updatedCfg.editingApprovedInstagram,
      })
    }

    // ── ACTION: Prune Excess Clips down to 300 ─────────────────────────────
    if (action === 'prune_excess_clips') {
      const clipsDir = getClipsDir(campaignId)
      let removedCount = 0
      if (fs.existsSync(clipsDir)) {
        const allClips = fs.readdirSync(clipsDir)
          .filter(f => f.endsWith('.mp4') && f.startsWith('final_'))
          .sort() // chronological by filename
        
        if (allClips.length > TARGET_EDITED_CLIPS) {
          const excess = allClips.slice(TARGET_EDITED_CLIPS)
          for (const file of excess) {
            try {
              fs.unlinkSync(path.join(clipsDir, file))
              const metaFile = file.replace(/\.mp4$/, '.meta.json')
              const metaPath = path.join(clipsDir, metaFile)
              if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath)
              removedCount++
            } catch {}
          }
        }
      }

      const finalCount = countEditedClips(campaignId)
      return NextResponse.json({
        message: `Pruned ${removedCount} excess clips. ${finalCount} clips remain in pool.`,
        campaignId,
        clipCount: finalCount,
      })
    }

    // ── ACTION: Delete Clips & Sources (Complete VPS Campaign Data Wipe) ───
    if (action === 'delete_clips_and_sources' || action === 'reset_all_data') {
      const campaignDir = getCampaignDir(campaignId)
      if (fs.existsSync(campaignDir)) {
        try {
          fs.rmSync(campaignDir, { recursive: true, force: true })
        } catch (err: any) {
          console.warn(`[CampaignData] Failed to completely remove ${campaignDir}:`, err.message)
        }
      }

      // Recreate clean empty directory structure
      try {
        fs.mkdirSync(campaignDir, { recursive: true })
        fs.mkdirSync(getSourcesDir(campaignId), { recursive: true })
        fs.mkdirSync(getClipsDir(campaignId), { recursive: true })
        fs.mkdirSync(getTranscriptsDir(campaignId), { recursive: true })
        fs.mkdirSync(getAssetsDir(campaignId), { recursive: true })
      } catch {}

      activeSetups.delete(campaignId)
      activeClipGenerations.delete(`${campaignId}:youtube`)
      activeClipGenerations.delete(`${campaignId}:instagram`)
      activeClipGenerations.delete(campaignId)

      // Reset editingApproved so worker doesn't restart until admin starts it
      const updatedCfg: Record<string, any> = {
        ...cfg,
        editingApproved: false,
        editingApprovedYoutube: false,
        editingApprovedInstagram: false,
      }
      await prisma.campaign.update({
        where: { id: campaignId },
        data: { config: updatedCfg },
      })

      return NextResponse.json({
        success: true,
        message: 'All campaign clips, transcripts, and source videos have been completely deleted from the VPS!',
        campaignId,
        sourceCount: 0,
        clipCount: 0,
        editingApproved: false,
      })
    }

    // ── ACTION: Reset / Delete Generated Clips ──────────────────────────────
    if (action === 'reset_clips') {
      const clipsDir = getClipsDir(campaignId)
      if (fs.existsSync(clipsDir)) {
        const files = fs.readdirSync(clipsDir)
        for (const file of files) {
          try {
            fs.rmSync(path.join(clipsDir, file), { recursive: true, force: true })
          } catch {}
        }
      }
      activeClipGenerations.delete(`${campaignId}:youtube`)
      activeClipGenerations.delete(`${campaignId}:instagram`)
      activeClipGenerations.delete(campaignId)

      // Reset editingApproved so worker doesn't restart until admin starts it
      const updatedCfg: Record<string, any> = {
        ...cfg,
        editingApproved: false,
        editingApprovedYoutube: false,
        editingApprovedInstagram: false,
      }
      await prisma.campaign.update({
        where: { id: campaignId },
        data: { config: updatedCfg },
      })

      return NextResponse.json({
        message: 'All generated clips deleted successfully!',
        campaignId,
        clipCount: 0,
        editingApproved: false,
      })
    }

    // ── ACTION: Setup / Source Download ──────────────────────────────────────
    // Check if already running
    const existing = activeSetups.get(campaignId)
    if (existing && existing.status === 'downloading' && !force) {
      return NextResponse.json({
        message: 'Setup already in progress',
        status: 'downloading',
        progress: existing.progress,
      })
    }

    // Check if already done (unless force re-trigger)
    if (!force && isSetupComplete(campaignId)) {
      return NextResponse.json({
        message: 'Setup already completed',
        status: 'ready',
      })
    }

    // If force retrigger, clear any setup flag
    const flagPath = path.join(process.env.CAMPAIGN_STORAGE_DIR || path.join(process.cwd(), 'storage', 'campaigns'), campaignId, '.setup_complete')
    if (fs.existsSync(flagPath)) {
      try { fs.unlinkSync(flagPath) } catch {}
    }

    // Mark as downloading
    activeSetups.set(campaignId, {
      status: 'downloading',
      progress: '📥 Starting campaign setup...',
      startedAt: Date.now(),
    })

    // Run setup in background (don't await)
    runCampaignSetup(campaignId, {
      ...cfg,
      campaignName: campaign.name,
      niche: cfg.niche || 'general',
    }, (progressMsg) => {
      const entry = activeSetups.get(campaignId)
      if (entry) {
        entry.progress = progressMsg
      }
    })
      .then((result) => {
        activeSetups.set(campaignId, {
          status: 'completed',
          progress: `✅ Setup complete! ${result.sourceVideoPaths.length} sources, ${result.logoPaths.length} logos, ${result.hookPaths.length} hooks downloaded.`,
          startedAt: activeSetups.get(campaignId)?.startedAt || Date.now(),
        })
        console.log(`[CampaignSetup] ✅ ${campaign.name} (${campaignId}) setup complete`)

        // If admin has already approved auto-editing, auto-trigger per platform; otherwise wait for admin confirmation
        const hasPerPlatform = cfg.editingApprovedYoutube !== undefined || cfg.editingApprovedInstagram !== undefined
        const ytOk = hasPerPlatform ? cfg.editingApprovedYoutube === true : cfg.editingApproved === true
        const igOk = hasPerPlatform ? cfg.editingApprovedInstagram === true : false
        if (ytOk) {
          triggerClipGeneration(campaignId, {
            ...cfg,
            campaignName: campaign.name,
            niche: cfg.niche || 'general',
          }, 'youtube')
        }
        if (igOk) {
          triggerClipGeneration(campaignId, {
            ...cfg,
            campaignName: campaign.name,
            niche: cfg.niche || 'general',
          }, 'instagram')
        }
        if (!ytOk && !igOk) {
          console.log(`[CampaignSetup] ✅ Sources & transcripts ready for "${campaign.name}". Auto-editing is waiting for admin style confirmation.`)
        }
      })
      .catch((err) => {
        activeSetups.set(campaignId, {
          status: 'error',
          progress: `❌ Setup failed: ${err.message}`,
          startedAt: activeSetups.get(campaignId)?.startedAt || Date.now(),
          error: err.message,
        })
        console.error(`[CampaignSetup] ❌ ${campaign.name} (${campaignId}) setup failed:`, err.message)
      })

    return NextResponse.json({
      message: 'Campaign setup started in background!',
      status: 'downloading',
      campaignId,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to start setup' }, { status: 500 })
  }
}
