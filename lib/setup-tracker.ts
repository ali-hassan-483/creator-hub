import { maintainCampaignClipPool } from '@/tools/continuous-edit-engine'

// In-memory progress tracker for active setups
export const activeSetups = new Map<string, {
  status: 'downloading' | 'completed' | 'error'
  progress: string
  startedAt: number
  error?: string
}>()

// In-memory progress tracker for active clip generation
export const activeClipGenerations = new Map<string, {
  status: 'generating' | 'completed' | 'error'
  progress: string
  startedAt: number
  error?: string
}>()

export function getSetupTracker() {
  return activeSetups
}

export function getClipGenTracker() {
  return activeClipGenerations
}

/**
 * Trigger background clip generation using maintainCampaignClipPool for a specific platform
 */
export function triggerClipGeneration(
  campaignId: string,
  cfg: Record<string, any>,
  platform: 'youtube' | 'instagram' = 'youtube'
) {
  const key = `${campaignId}:${platform}`
  const existing = activeClipGenerations.get(key)
  if (existing && existing.status === 'generating') {
    return false
  }

  activeClipGenerations.set(key, {
    status: 'generating',
    progress: `⚙️ Starting ${platform.toUpperCase()} clip generation engine...`,
    startedAt: Date.now(),
  })

  maintainCampaignClipPool(
    campaignId,
    cfg,
    (progress) => {
      const entry = activeClipGenerations.get(key)
      if (entry) {
        entry.progress = progress.lastMessage || `⚙️ [${platform.toUpperCase()}] Rendering clips (${progress.currentClips}/${progress.targetClips})...`
        if (progress.status === 'completed') {
          entry.status = 'completed'
        } else if (progress.status === 'error') {
          entry.status = 'error'
          entry.error = progress.lastMessage
        }
      }
    },
    platform
  )
    .then((count) => {
      activeClipGenerations.set(key, {
        status: 'completed',
        progress: `✅ [${platform.toUpperCase()}] ${count} clips ready in pool!`,
        startedAt: activeClipGenerations.get(key)?.startedAt || Date.now(),
      })
      console.log(`[ClipGen:${platform}] ✅ Campaign ${campaignId} generated ${count} clips`)
    })
    .catch((err) => {
      activeClipGenerations.set(key, {
        status: 'error',
        progress: `❌ [${platform.toUpperCase()}] Clip generation error: ${err.message}`,
        startedAt: activeClipGenerations.get(key)?.startedAt || Date.now(),
        error: err.message,
      })
      console.error(`[ClipGen:${platform}] ❌ Campaign ${campaignId} clip gen failed:`, err.message)
    })

  return true
}
