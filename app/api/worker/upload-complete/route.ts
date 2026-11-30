import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { validateVpsApiKey } from '@/lib/vps-service'
import { getClipsDir } from '@/tools/campaign-processor'
import { normalizePlatform } from '@/lib/platform-config'
import * as fs from 'fs'
import * as path from 'path'

export const dynamic = 'force-dynamic'

/**
 * POST /api/worker/upload-complete
 * Worker VPS reports a completed YouTube upload.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      apiKey,
      channelId,
      campaignId,
      youtubeVideoId,
      youtubeLink,
      mediaId,
      liveUrl,
      title,
      clipFilename,
      automationId
    } = body

    if (!apiKey) {
      return NextResponse.json({ error: 'Missing apiKey' }, { status: 401 })
    }

    const vps = await validateVpsApiKey(apiKey)
    if (!vps) {
      return NextResponse.json({ error: 'Invalid or unregistered VPS API Key' }, { status: 403 })
    }

    const effectiveVideoId = youtubeVideoId || mediaId
    const effectiveLiveLink = youtubeLink || liveUrl

    if (!channelId || !effectiveVideoId) {
      return NextResponse.json({ error: 'channelId and video/media ID are required' }, { status: 400 })
    }

    // Verify channel
    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      include: { user: true },
    })

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }

    const whopEmail = channel.whopEmail || channel.channelEmail || ''
    const now = new Date()

    // Find target automation run
    let targetAutomation = automationId
      ? await prisma.automation.findUnique({
          where: { id: automationId },
          include: { channels: true },
        })
      : null

    if (!targetAutomation) {
      targetAutomation = await prisma.automation.findFirst({
        where: {
          userId: channel.userId,
          status: { in: ['queued', 'running'] },
          ...(campaignId ? { campaignId } : {}),
        },
        include: { channels: true },
        orderBy: { createdAt: 'desc' },
      })
    }

    if (targetAutomation) {
      const opts = (targetAutomation.options as any) || {}
      const videoUploads = opts.mockVideoUploads || []
      const whopSubmissions = opts.mockWhopSubmissions || []

      const isInstagram = channel.platform === 'instagram'
      const uploadItem = {
        id: `upl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        channelId: channel.id,
        channelName: channel.channelName || channel.channelHandle || (isInstagram ? 'Instagram Page' : 'YouTube Channel'),
        campaign: campaignId || 'Active Campaign',
        stage: isInstagram ? 'Reel Uploaded' : 'Video Uploaded',
        videoTitle: title || (isInstagram ? 'Uploaded Reel' : 'Uploaded Short'),
        youtubeLink: effectiveLiveLink,
        uploadedAt: now.toISOString(),
        vpsNode: vps.label,
        platform: channel.platform || 'youtube',
      }

      const whopItem = {
        id: `whop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        videoTitle: title || (isInstagram ? 'Uploaded Reel' : 'Uploaded Short'),
        youtubeLink: effectiveLiveLink,
        queuedAt: now.toISOString(),
        timeTaken: null,
        status: 'pending',
        whopEmail,
        platform: channel.platform || 'youtube',
      }

      // Remove in_progress item for this channel
      const filteredUploads = videoUploads.filter((u: any) => !(u.channelId === channel.id && u.status === 'in_progress'))
      const updatedUploads = [uploadItem, ...filteredUploads]
      const totalChannels = targetAutomation.channels?.length || 1
      const completedCount = updatedUploads.filter((u: any) => u.status !== 'in_progress').length
      const isAllDone = completedCount >= totalChannels

      await prisma.automation.update({
        where: { id: targetAutomation.id },
        data: {
          options: {
            ...opts,
            mockVideoUploads: updatedUploads,
            mockWhopSubmissions: [whopItem, ...whopSubmissions],
          },
          status: isAllDone ? 'completed' : 'running',
          completedAt: isAllDone ? now : null,
        },
      })
    }

    // Register into VideoAnalytic table for view tracking
    const video = await prisma.videoAnalytic.upsert({
      where: {
        channelId_videoIdExt: {
          channelId,
          videoIdExt: effectiveVideoId,
        },
      },
      update: {
        title: title || (channel.platform === 'instagram' ? 'Uploaded Reel' : 'Uploaded Short'),
        lastFetchedAt: new Date(),
        extraData: {
          youtubeLink: effectiveLiveLink,
          liveUrl: effectiveLiveLink,
          platform: channel.platform || 'youtube',
          campaignId,
          uploadedViaVps: vps.label,
          vpsId: vps.id,
          uploadDate: new Date().toISOString(),
        },
      },
      create: {
        channelId,
        videoIdExt: effectiveVideoId,
        title: title || (channel.platform === 'instagram' ? 'Uploaded Reel' : 'Uploaded Short'),
        viewCount: BigInt(0),
        publishedAt: new Date(),
        extraData: {
          youtubeLink: effectiveLiveLink,
          liveUrl: effectiveLiveLink,
          platform: channel.platform || 'youtube',
          campaignId,
          uploadedViaVps: vps.label,
          vpsId: vps.id,
          uploadDate: new Date().toISOString(),
        },
      },
    })

    // Permanently delete the uploaded clip video and its metadata JSON to free up VPS disk space
    if (campaignId && clipFilename) {
      try {
        const channelPlatform = normalizePlatform(channel.platform)
        const baseName = path.basename(clipFilename)
        const candidateDirs = [getClipsDir(campaignId, channelPlatform), getClipsDir(campaignId)]

        for (const clipsDir of candidateDirs) {
          const filePath = path.join(clipsDir, baseName)
          const metaPath = path.join(clipsDir, baseName.replace(/\.mp4$/, '.meta.json'))

          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath)
            console.log(`[Worker Upload Complete] Deleted uploaded ${channelPlatform} clip video: ${baseName}`)
          }
          if (fs.existsSync(metaPath)) {
            fs.unlinkSync(metaPath)
            console.log(`[Worker Upload Complete] Deleted uploaded ${channelPlatform} clip metadata: ${path.basename(metaPath)}`)
          }
        }
      } catch (fileErr) {
        console.warn('[Worker Upload Complete] Could not delete clip:', fileErr)
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Video upload recorded successfully in Creator Hub',
      video: {
        id: video.id,
        videoIdExt: video.videoIdExt,
        title: video.title,
      },
    })
  } catch (err: any) {
    console.error('[Worker Upload Complete] Error:', err)
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}
