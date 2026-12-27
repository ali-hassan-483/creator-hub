/**
 * Title & Metadata Pool Manager
 * 
 * Ensures campaigns (especially "Ready to Post" campaigns) always maintain
 * an active pool of at least 100 unique, AI-generated titles & descriptions.
 * Prevents duplicate titles across channels and automations.
 */

import * as fs from 'fs'
import * as path from 'path'
import { exec } from 'child_process'
import { promisify } from 'util'
import { getCampaignDir, getSourcesDir, getClipsDir, getAssetsDir, getTranscriptsDir, loadTranscript, segmentsToSrt } from './campaign-processor'
import { generateBatchMetadataFromGuidelines, AiMetadataConfig } from './ai-clipper'
import { getCampaignPlatforms } from '../lib/platform-config'
import { getVideoInfo } from './video-editor'
import { transcribeVideo, generateAssSubtitles, burnSubtitlesIntoVideo, SubtitleConfig } from './subtitle-generator'
import { downloadLogoOverlay } from './drive-downloader'

const execAsync = promisify(exec)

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

async function resolveReadyLogoPath(campaignId: string, cfg: Record<string, any>): Promise<string | undefined> {
  const assetsDir = getAssetsDir(campaignId)
  fs.mkdirSync(assetsDir, { recursive: true })

  let logoPath: string | undefined
  if (cfg.logoOverlayUrl) {
    try {
      const dl = await downloadLogoOverlay(cfg.logoOverlayUrl, assetsDir)
      if (dl) logoPath = dl
    } catch {}
  }
  if (!logoPath && fs.existsSync(assetsDir)) {
    const existing = fs.readdirSync(assetsDir).filter((f) => !f.startsWith('.') && !f.endsWith('.part'))
    if (existing.length > 0) logoPath = path.join(assetsDir, existing[0])
  }
  if (!logoPath) return undefined

  const style = String(cfg.logoStyle || cfg.logoBgStyle || 'transparent').toLowerCase()
  if (style && style !== 'transparent' && style !== 'none') {
    try {
      const tmpDir = path.join(assetsDir, 'tmp_styled')
      fs.mkdirSync(tmpDir, { recursive: true })
      const pyBin = process.env.PYTHON_PATH || 'python3'
      const toolsDir = path.join(process.cwd(), 'tools').replace(/\\/g, '/')
      const escLogo = logoPath.replace(/\\/g, '/').replace(/'/g, "\\'")
      const escTmp = tmpDir.replace(/\\/g, '/').replace(/'/g, "\\'")
      const escStyle = style.replace(/'/g, "\\'")
      const cmd = `${pyBin} -c "import sys; sys.path.insert(0, '${toolsDir}'); from story_recut_editor import prepare_logo_image; print(prepare_logo_image('${escLogo}', '${escStyle}', '${escTmp}') or '')"`
      const { stdout } = await execAsync(cmd, { timeout: 30000 })
      const styled = stdout.trim().split(/\r?\n/).pop()?.trim()
      if (styled && fs.existsSync(styled)) return styled
    } catch {}
  }
  return logoPath
}

function calcLogoOverlayXY(posStr?: string, heightPct?: any): { x: string; y: string } {
  const pos = String(posStr || 'Bottom Center').toLowerCase().replace(/\s+/g, '_')
  let x = '(W-w)/2'
  if (pos.includes('left')) x = '40'
  else if (pos.includes('right')) x = 'W-w-40'
  else if (pos.includes('center')) x = '(W-w)/2'

  if (heightPct !== undefined && heightPct !== null && String(heightPct).trim() !== '') {
    const hp = Number(heightPct)
    if (!Number.isNaN(hp)) {
      return { x, y: `trunc(H*${(hp / 100).toFixed(3)})-(h/2)` }
    }
  }

  let y = 'H-h-40'
  if (pos.includes('top')) y = '40'
  else if (pos.includes('bottom')) y = 'H-h-40'
  else if (pos.includes('center') || pos.includes('middle')) y = '(H-h)/2'
  return { x, y }
}

export async function processReadyClipWithOverlays(
  srcPath: string,
  destPath: string,
  campaignId: string,
  cfg: Record<string, any>
): Promise<{ ok: boolean; subtitled: boolean; logoApplied: boolean }> {
  const wantSubtitles = cfg.readyToPostSubtitles === 'yes'
  const wantLogo = cfg.readyToPostLogo === 'yes'
  const baseName = path.basename(srcPath, path.extname(srcPath))
  const transcriptsDir = getTranscriptsDir(campaignId)
  fs.mkdirSync(transcriptsDir, { recursive: true })

  const info = await getVideoInfo(srcPath)
  const videoW = info.width || 1080
  const videoH = info.height || 1920

  let assPath: string | null = null
  if (wantSubtitles) {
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
      console.warn(`[ReadyToPost:Subtitles:${campaignId}] No speech detected in ${baseName} — skipping`)
      if (fs.existsSync(destPath)) {
        try { fs.unlinkSync(destPath) } catch {}
      }
      return { ok: false, subtitled: false, logoApplied: false }
    }
    const subCfg = buildSubtitleConfigFromCampaign(cfg, videoW, videoH)
    const workDir = path.join(transcriptsDir, 'tmp', `sub_${baseName}`)
    fs.mkdirSync(workDir, { recursive: true })
    assPath = path.join(workDir, `${baseName}.ass`)
    generateAssSubtitles(segments, assPath, subCfg)
  }

  let logoPath: string | undefined
  if (wantLogo) {
    logoPath = await resolveReadyLogoPath(campaignId, cfg)
    if (!logoPath) {
      console.warn(`[ReadyToPost:Logo:${campaignId}] Logo enabled but no logo found/downloaded for ${baseName} — skipping`)
      if (fs.existsSync(destPath)) {
        try { fs.unlinkSync(destPath) } catch {}
      }
      return { ok: false, subtitled: false, logoApplied: false }
    }
  }

  if (assPath && logoPath) {
    const safeAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'")
    const logoW = Math.max(20, Math.min(1000, Math.round(videoW * ((Number(cfg.overlayWidthPercent) || 40) / 100))))
    const { x, y } = calcLogoOverlayXY(cfg.overlayPosition || 'Bottom Center', cfg.overlayHeightPercent)
    const ffmpegBin = process.env.FFMPEG_PATH || 'ffmpeg'
    const cmd = `${ffmpegBin} -hide_banner -loglevel error -y -i "${srcPath}" -i "${logoPath}" -filter_complex "[1:v]scale=${logoW}:-1[logo];[0:v]ass='${safeAss}'[v_ass];[v_ass][logo]overlay=${x}:${y}[final_v]" -map "[final_v]" -map "0:a?" -c:v libx264 -preset veryfast -crf 23 -threads 0 -c:a copy "${destPath}"`
    try {
      await execAsync(cmd, { maxBuffer: 10 * 1024 * 1024, timeout: 3 * 60 * 1000 })
      return { ok: true, subtitled: true, logoApplied: true }
    } catch (e: any) {
      console.error(`[ReadyToPost:Overlay:${campaignId}] FFMPEG subtitles+logo failed for ${baseName}:`, e?.stderr?.slice(-300) || e?.message)
      if (fs.existsSync(destPath)) { try { fs.unlinkSync(destPath) } catch {} }
      return { ok: false, subtitled: false, logoApplied: false }
    }
  }

  if (logoPath) {
    const logoW = Math.max(20, Math.min(1000, Math.round(videoW * ((Number(cfg.overlayWidthPercent) || 40) / 100))))
    const { x, y } = calcLogoOverlayXY(cfg.overlayPosition || 'Bottom Center', cfg.overlayHeightPercent)
    const ffmpegBin = process.env.FFMPEG_PATH || 'ffmpeg'
    const cmd = `${ffmpegBin} -hide_banner -loglevel error -y -i "${srcPath}" -i "${logoPath}" -filter_complex "[1:v]scale=${logoW}:-1[logo];[0:v][logo]overlay=${x}:${y}[final_v]" -map "[final_v]" -map "0:a?" -c:v libx264 -preset veryfast -crf 23 -threads 0 -c:a copy "${destPath}"`
    try {
      await execAsync(cmd, { maxBuffer: 10 * 1024 * 1024, timeout: 3 * 60 * 1000 })
      return { ok: true, subtitled: false, logoApplied: true }
    } catch (e: any) {
      console.error(`[ReadyToPost:Logo:${campaignId}] FFMPEG logo failed for ${baseName}:`, e?.stderr?.slice(-300) || e?.message)
      if (fs.existsSync(destPath)) { try { fs.unlinkSync(destPath) } catch {} }
      return { ok: false, subtitled: false, logoApplied: false }
    }
  }

  if (assPath) {
    const ok = await burnSubtitlesIntoVideo(srcPath, assPath, destPath)
    if (!ok) {
      if (fs.existsSync(destPath)) { try { fs.unlinkSync(destPath) } catch {} }
      return { ok: false, subtitled: false, logoApplied: false }
    }
    return { ok: true, subtitled: true, logoApplied: false }
  }

  fs.copyFileSync(srcPath, destPath)
  return { ok: true, subtitled: false, logoApplied: false }
}

export async function burnSubtitlesOnReadyClip(
  srcPath: string,
  destPath: string,
  campaignId: string,
  cfg: Record<string, any>
): Promise<boolean> {
  const res = await processReadyClipWithOverlays(srcPath, destPath, campaignId, {
    ...cfg,
    readyToPostSubtitles: 'yes',
  })
  return res.ok
}

function isClipAlreadyProcessed(
  dir: string,
  clipFile: string,
  needSubtitles: boolean,
  needLogo: boolean
): boolean {
  const metaFile = clipFile.replace(/\.[^.]+$/, '.meta.json')
  const metaPath = path.join(dir, metaFile)
  if (!fs.existsSync(metaPath)) return false
  try {
    const data = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
    if (needSubtitles && data?.subtitledOnly !== true) return false
    if (needLogo && data?.logoApplied !== true) return false
    return data?.readyProcessed === true || data?.subtitledOnly === true || data?.logoApplied === true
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
  const addLogo = cfg.readyToPostLogo === 'yes'
  const needsProcessing = burnSubtitles || addLogo
  const platforms = getCampaignPlatforms(cfg)
  const targetClipDirs = needsProcessing
    ? platforms.map((p) => getClipsDir(campaignId, p))
    : [rootClipsDir]

  for (const dir of targetClipDirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
  }

  // Ensure 100 titles in pool BEFORE processing clips so each processed clip gets .meta.json immediately
  try {
    await ensureTitlesPool(campaignId, cfg, POOL_TARGET_SIZE)
  } catch (e: any) {
    console.warn(`[ReadyToPost:${campaignId}] Title pool pre-fill warning:`, e?.message || e)
  }

  const attachMetaIfMissing = (dir: string, clipFile: string, isSubtitled: boolean, isLogoApplied: boolean) => {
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
        logoApplied: isLogoApplied,
        readyProcessed: isSubtitled || isLogoApplied,
      }, null, 2),
      'utf8'
    )
  }

  const postedDir = path.join(rootClipsDir, 'posted')
  const postedFiles = new Set(fs.existsSync(postedDir) ? fs.readdirSync(postedDir) : [])

  // 1. Mirror (or apply subtitles/logo onto) any videos from sourcesDir to targetClipDirs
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

      if (needsProcessing) {
        const primaryDest = path.join(targetClipDirs[0], file)
        let isProcessed = fs.existsSync(primaryDest) && isClipAlreadyProcessed(targetClipDirs[0], file, burnSubtitles, addLogo)
        if (!isProcessed) {
          try {
            console.log(`[ReadyToPost:Overlay:${campaignId}] Processing ${file} (subtitles=${burnSubtitles}, logo=${addLogo})...`)
            const res = await processReadyClipWithOverlays(srcPath, primaryDest, campaignId, cfg)
            isProcessed = res.ok
            if (res.ok) {
              // Remove stale meta if existed so new meta marks flags accurately
              const oldMeta = path.join(targetClipDirs[0], file.replace(/\.[^.]+$/, '.meta.json'))
              if (fs.existsSync(oldMeta)) {
                try { fs.unlinkSync(oldMeta) } catch {}
              }
              attachMetaIfMissing(targetClipDirs[0], file, res.subtitled, res.logoApplied)
            }
          } catch (e) {
            console.warn(`[ReadyToPost:Overlay:${campaignId}] Failed processing ${file}:`, e)
          }
        }
        // Copy processed clip to any additional target platforms ONLY if processing succeeded
        if (isProcessed) {
          for (let i = 1; i < targetClipDirs.length; i++) {
            const extraDest = path.join(targetClipDirs[i], file)
            const extraProcessed = fs.existsSync(extraDest) && isClipAlreadyProcessed(targetClipDirs[i], file, burnSubtitles, addLogo)
            if (!extraProcessed && fs.existsSync(primaryDest)) {
              try {
                fs.copyFileSync(primaryDest, extraDest)
                const oldExtraMeta = path.join(targetClipDirs[i], file.replace(/\.[^.]+$/, '.meta.json'))
                if (fs.existsSync(oldExtraMeta)) {
                  try { fs.unlinkSync(oldExtraMeta) } catch {}
                }
                attachMetaIfMissing(targetClipDirs[i], file, burnSubtitles, addLogo)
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
      attachMetaIfMissing(dir, clipFile, burnSubtitles, addLogo)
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
