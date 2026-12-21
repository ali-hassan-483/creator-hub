/**
 * Title & Metadata Pool Manager
 * 
 * Ensures campaigns (especially "Ready to Post" campaigns) always maintain
 * an active pool of at least 100 unique, AI-generated titles & descriptions.
 * Prevents duplicate titles across channels and automations.
 */

import * as fs from 'fs'
import * as path from 'path'
import { getCampaignDir, getSourcesDir, getClipsDir, getTranscriptsDir, loadTranscript, segmentsToSrt } from './campaign-processor'
import { generateBatchMetadataFromGuidelines, AiMetadataConfig } from './ai-clipper'
import { getCampaignPlatforms } from '../lib/platform-config'
import { getVideoInfo } from './video-editor'
import { transcribeVideo, generateAssSubtitles, burnSubtitlesIntoVideo, SubtitleConfig } from './subtitle-generator'

export interface PooledTitle {
  id: string
  title: string
  description: string
  onScreenText?: string
  hashtags?: string[]
  used: boolean
  usedAt?: string | null
  usedByChannel?: string | null
}

const POOL_TARGET_SIZE = 100

function getPoolFilePath(campaignId: string): string {
  return path.join(getCampaignDir(campaignId), 'titles_pool.json')
}

export function loadTitlePool(campaignId: string): PooledTitle[] {
  const file = getPoolFilePath(campaignId)
  if (!fs.existsSync(file)) return []
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    return Array.isArray(data) ? data : []
  } catch (e) {
    console.error(`[TitlePool] Failed to parse pool for ${campaignId}:`, e)
    return []
  }
}

export function saveTitlePool(campaignId: string, pool: PooledTitle[]): void {
  const file = getPoolFilePath(campaignId)
  const dir = path.dirname(file)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(file, JSON.stringify(pool, null, 2), 'utf8')
}

export function getTitlePoolStats(campaignId: string): { total: number; unused: number; used: number } {
  const pool = loadTitlePool(campaignId)
  const unused = pool.filter((t) => !t.used).length
  return {
    total: pool.length,
    unused,
    used: pool.length - unused,
  }
}

/**
 * Ensures at least `targetCount` (default: 100) unused titles exist in the pool.
 * If below target, generates new batches with Gemini AI using campaign guidelines.
 */
export async function ensureTitlesPool(
  campaignId: string,
  cfg: Record<string, any>,
  targetCount: number = POOL_TARGET_SIZE
): Promise<PooledTitle[]> {
  const pool = loadTitlePool(campaignId)
  const unused = pool.filter((t) => !t.used)

  if (unused.length >= targetCount) {
    return pool
  }

  const needed = targetCount - unused.length
  console.log(`[TitlePool:${campaignId}] Unused titles (${unused.length}/${targetCount}) below target. Generating ${needed} fresh titles with AI...`)

  const metaConfig: AiMetadataConfig = {
    titlesGuide: cfg.titlesAiGuide || cfg.titlesGuide || '',
    descriptionsGuide: cfg.descriptionsAiGuide || cfg.descriptionsGuide || '',
    onScreenGuide: cfg.onScreenTextAiGuide || cfg.onScreenAiGuide || cfg.onScreenGuide || '',
    ftcDisclosure: cfg.ftcDisclosure || '',
    predefinedDescription: cfg.predefinedDescription || '',
    useOnlyPredefinedDescription: cfg.useOnlyPredefinedDescription || cfg.useOnlyPredefinedDesc || false,
    linksInDescription: cfg.linksInDescription || '',
    maxTitleChars: cfg.maxTitleCharacters ? parseInt(cfg.maxTitleCharacters) : 100,
    onScreenMaxChars: cfg.onScreenMaxCharacters ? parseInt(cfg.onScreenMaxCharacters) : 80,
    niche: cfg.niche || 'General',
    campaignName: cfg.campaignName || cfg.name || 'Campaign',
  }

  // Collect all existing titles to avoid generating duplicates
  const existingTitles = pool.map((t) => t.title)

  try {
    const newItems = await generateBatchMetadataFromGuidelines(needed, metaConfig, existingTitles)

    for (const item of newItems) {
      if (!item.title) continue
      pool.push({
        id: `title_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: item.title,
        description: item.description || '',
        onScreenText: item.onScreenText || '',
        hashtags: item.hashtags && item.hashtags.length > 0 ? item.hashtags : ['shorts', 'viral'],
        used: false,
        usedAt: null,
        usedByChannel: null,
      })
    }

    saveTitlePool(campaignId, pool)
    const newUnusedCount = pool.filter((t) => !t.used).length
    console.log(`[TitlePool:${campaignId}] ✅ Generated titles successfully. Total pool: ${pool.length}, Unused: ${newUnusedCount}`)
  } catch (err: any) {
    console.error(`[TitlePool:${campaignId}] ❌ Error generating batch titles:`, err.message)
  }

  return pool
}

/**
 * Gets the next unused title from the pool and marks it as used.
 */
export function getNextTitleFromPool(campaignId: string, channelIdentifier?: string): PooledTitle | null {
  const pool = loadTitlePool(campaignId)
  const nextItem = pool.find((t) => !t.used)
  if (!nextItem) return null

  nextItem.used = true
  nextItem.usedAt = new Date().toISOString()
  if (channelIdentifier) nextItem.usedByChannel = channelIdentifier

  saveTitlePool(campaignId, pool)
  return nextItem
}

export function buildSubtitleConfigFromCampaign(
  cfg: Record<string, any>,
  canvasWidth = 1080,
  canvasHeight = 1920
): SubtitleConfig {
  const resolvedFont = (cfg.useSameFontForBannersAndSubs ? cfg.onScreenFontName : cfg.subtitleFonts) || 'Arial'
  const resolvedHighlight = (cfg.useSameForSpeakingWordHighlight ? cfg.onScreenStyledWordsColor : cfg.speakingWordHighlight) || 'yellow'
  return {
    font: resolvedFont,
    textColor: cfg.subtitleColors || 'white',
    outlineColor: cfg.outlineColors || 'black',
    fontSize: Number(cfg.subtitleWordSize) || 54,
    placementHeight:
      cfg.subtitlesPlacementHeightPercent !== undefined && cfg.subtitlesPlacementHeightPercent !== ''
        ? Number(cfg.subtitlesPlacementHeightPercent)
        : 78,
    maxWordsPerScreen: Number(cfg.maxWordsPerScreen) || 4,
    speakingWordHighlight: resolvedHighlight,
    textCase: Array.isArray(cfg.subtitleTextCases) ? cfg.subtitleTextCases : ['Normal Text'],
    canvasWidth,
    canvasHeight,
  }
}

export async function burnSubtitlesOnReadyClip(
  srcPath: string,
  destPath: string,
  campaignId: string,
  cfg: Record<string, any>
): Promise<boolean> {
  const transcriptsDir = getTranscriptsDir(campaignId)
  fs.mkdirSync(transcriptsDir, { recursive: true })

  const baseName = path.basename(srcPath, path.extname(srcPath))
  let segments = loadTranscript(srcPath, campaignId)

  if (segments.length === 0) {
    const workDir = path.join(transcriptsDir, 'tmp', baseName)
    segments = await transcribeVideo(srcPath, workDir)
    if (segments.length > 0) {
      fs.writeFileSync(path.join(transcriptsDir, `${baseName}.json`), JSON.stringify(segments, null, 2), 'utf8')
      fs.writeFileSync(path.join(transcriptsDir, `${baseName}.srt`), segmentsToSrt(segments), 'utf8')
    }
  }

  if (segments.length === 0) {
    console.warn(`[ReadyToPost:Subtitles:${campaignId}] No speech detected in ${baseName} — skipping (not adding unsubtitled clip to pool)`)
    if (fs.existsSync(destPath)) {
      try { fs.unlinkSync(destPath) } catch {}
    }
    return false
  }

  const info = await getVideoInfo(srcPath)
  const subCfg = buildSubtitleConfigFromCampaign(cfg, info.width || 1080, info.height || 1920)
  const workDir = path.join(transcriptsDir, 'tmp', `sub_${baseName}`)
  fs.mkdirSync(workDir, { recursive: true })
  const assPath = path.join(workDir, `${baseName}.ass`)
  generateAssSubtitles(segments, assPath, subCfg)

  const ok = await burnSubtitlesIntoVideo(srcPath, assPath, destPath)
  if (!ok) {
    console.warn(`[ReadyToPost:Subtitles:${campaignId}] FFMPEG subtitle burn failed for ${baseName} — skipping (not adding unsubtitled clip to pool)`)
    if (fs.existsSync(destPath)) {
      try { fs.unlinkSync(destPath) } catch {}
    }
    return false
  }
  return true
}

function isClipAlreadySubtitled(dir: string, clipFile: string): boolean {
  const metaFile = clipFile.replace(/\.[^.]+$/, '.meta.json')
  const metaPath = path.join(dir, metaFile)
  if (!fs.existsSync(metaPath)) return false
  try {
    const data = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
    return data?.subtitledOnly === true
  } catch {
    return false
  }
}

const activeReadySyncs = new Set<string>()

/**
 * Synchronizes a "Ready to Post" campaign:
 * 1. Copies any source videos from sourcesDir directly to clipsDir (or burns subtitles only if readyToPostSubtitles === 'yes').
 * 2. Ensures the pool of 100 AI titles is maintained.
 * 3. Pre-attaches .meta.json to any clips currently missing metadata.
 */
export async function syncReadyToPostCampaign(
  campaignId: string,
  cfg: Record<string, any>
): Promise<{ clipsReady: number; titlesUnused: number }> {
  if (activeReadySyncs.has(campaignId)) {
    const stats = getTitlePoolStats(campaignId)
    return { clipsReady: 0, titlesUnused: stats.unused }
  }

  // Cross-container disk lock so web and worker-editor don't burn the same campaign simultaneously
  const lockPath = path.join(getCampaignDir(campaignId), '.ready_sync.lock')
  if (fs.existsSync(lockPath)) {
    try {
      const stat = fs.statSync(lockPath)
      if (Date.now() - stat.mtimeMs < 10 * 60 * 1000) {
        const stats = getTitlePoolStats(campaignId)
        return { clipsReady: 0, titlesUnused: stats.unused }
      }
    } catch {}
  }

  activeReadySyncs.add(campaignId)
  try {
    fs.mkdirSync(getCampaignDir(campaignId), { recursive: true })
    fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, time: new Date().toISOString() }))
  } catch {}

  try {
  const sourcesDir = getSourcesDir(campaignId)
  const rootClipsDir = getClipsDir(campaignId)
  const burnSubtitles = cfg.readyToPostSubtitles === 'yes'
  const platforms = getCampaignPlatforms(cfg)
  const targetClipDirs = burnSubtitles
    ? platforms.map((p) => getClipsDir(campaignId, p))
    : [rootClipsDir]

  for (const dir of targetClipDirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
  }

  // Ensure 100 titles in pool BEFORE processing clips so each burned clip gets .meta.json immediately
  try {
    await ensureTitlesPool(campaignId, cfg, POOL_TARGET_SIZE)
  } catch (e: any) {
    console.warn(`[ReadyToPost:${campaignId}] Title pool pre-fill warning:`, e?.message || e)
  }

  const attachMetaIfMissing = (dir: string, clipFile: string, isSubtitled: boolean) => {
    const metaFile = clipFile.replace(/\.[^.]+$/, '.meta.json')
    const metaPath = path.join(dir, metaFile)
    if (fs.existsSync(metaPath)) return
    const pooled = getNextTitleFromPool(campaignId, 'auto_sync')
    fs.writeFileSync(
      metaPath,
      JSON.stringify({
        clipId: clipFile.replace(/\.[^.]+$/, ''),
        videoPath: path.join(dir, clipFile),
        title: pooled?.title || `${cfg.campaignName || 'Clip'} #${clipFile.replace(/\.[^.]+$/, '')}`,
        description: pooled?.description || cfg.predefinedDescription || '#shorts #viral',
        onScreenText: pooled?.onScreenText || '',
        hashtags: pooled?.hashtags || ['shorts', 'viral'],
        createdAt: new Date().toISOString(),
        readyToPost: true,
        subtitledOnly: isSubtitled,
      }, null, 2),
      'utf8'
    )
  }

  const postedDir = path.join(rootClipsDir, 'posted')
  const postedFiles = new Set(fs.existsSync(postedDir) ? fs.readdirSync(postedDir) : [])

  // 1. Mirror (or burn subtitles onto) any videos from sourcesDir to targetClipDirs
  if (fs.existsSync(sourcesDir)) {
    const sourceVideos = fs
      .readdirSync(sourcesDir)
      .filter((f) => /\.(mp4|mov|mkv|webm)$/i.test(f) && !f.startsWith('.'))

    for (const file of sourceVideos) {
      if (postedFiles.has(file)) continue
      const srcPath = path.join(sourcesDir, file)

      // Refresh lock mtime so other container knows we are actively working
      try {
        fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, time: new Date().toISOString() }))
      } catch {}

      if (burnSubtitles) {
        const primaryDest = path.join(targetClipDirs[0], file)
        let isSubtitled = fs.existsSync(primaryDest) && isClipAlreadySubtitled(targetClipDirs[0], file)
        if (!isSubtitled) {
          try {
            console.log(`[ReadyToPost:Subtitles:${campaignId}] Burning subtitles onto ${file}...`)
            const burned = await burnSubtitlesOnReadyClip(srcPath, primaryDest, campaignId, cfg)
            isSubtitled = burned
            if (burned) {
              // Remove stale meta if existed so new meta marks subtitledOnly: true
              const oldMeta = path.join(targetClipDirs[0], file.replace(/\.[^.]+$/, '.meta.json'))
              if (fs.existsSync(oldMeta)) {
                try { fs.unlinkSync(oldMeta) } catch {}
              }
              attachMetaIfMissing(targetClipDirs[0], file, true)
            }
          } catch (e) {
            console.warn(`[ReadyToPost:Subtitles:${campaignId}] Failed processing ${file}:`, e)
          }
        }
        // Copy burned clip to any additional target platforms ONLY if subtitles actually burned
        if (isSubtitled) {
          for (let i = 1; i < targetClipDirs.length; i++) {
            const extraDest = path.join(targetClipDirs[i], file)
            const extraSubtitled = fs.existsSync(extraDest) && isClipAlreadySubtitled(targetClipDirs[i], file)
            if (!extraSubtitled && fs.existsSync(primaryDest)) {
              try {
                fs.copyFileSync(primaryDest, extraDest)
                const oldExtraMeta = path.join(targetClipDirs[i], file.replace(/\.[^.]+$/, '.meta.json'))
                if (fs.existsSync(oldExtraMeta)) {
                  try { fs.unlinkSync(oldExtraMeta) } catch {}
                }
                attachMetaIfMissing(targetClipDirs[i], file, true)
              } catch {}
            }
          }
        }
      } else {
        const destPath = path.join(rootClipsDir, file)
        if (!fs.existsSync(destPath)) {
          try {
            fs.copyFileSync(srcPath, destPath)
            console.log(`[ReadyToPost:${campaignId}] Copied ready clip to pool: ${file}`)
          } catch (e) {
            console.warn(`[ReadyToPost:${campaignId}] Could not copy ${file}:`, e)
          }
        }
      }
    }
  }

  // 2. For any remaining clips in targetClipDirs that don't have .meta.json, attach one from pool
  let totalClipsReady = 0
  for (const dir of targetClipDirs) {
    const allClips = fs
      .readdirSync(dir)
      .filter((f) => /\.(mp4|mov|mkv|webm)$/i.test(f) && !f.startsWith('.'))
    totalClipsReady += allClips.length

    for (const clipFile of allClips) {
      attachMetaIfMissing(dir, clipFile, burnSubtitles)
    }
  }

  const stats = getTitlePoolStats(campaignId)
  return {
    clipsReady: totalClipsReady,
    titlesUnused: stats.unused,
  }
  } finally {
    activeReadySyncs.delete(campaignId)
    try {
      if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath)
    } catch {}
  }
}
