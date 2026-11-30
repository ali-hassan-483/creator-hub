/**
 * Continuous Editor Background Worker
 * 
 * Yeh worker VPS backend par har waqt continuous check karta hai:
 * - Saari active campaigns ko query karta hai
 * - Har campaign ke paas check karta hai ke kya 100 clips pool me available hain?
 * - Agar kisi campaign me < 100 clips hon (e.g. users ne upload kar di ya naya campaign bana):
 *     -> Automatically continuous-edit-engine trigger ho jata hai aur 100 tak clips banata hai
 * - Har 5 minute baad sleep & recheck loop.
 */

import dns from 'dns'
if (dns && typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first')
}

import { prisma } from '../lib/db'
import { maintainCampaignClipPool, TARGET_EDITED_CLIPS } from '../tools/continuous-edit-engine'
import { countEditedClips } from '../tools/campaign-processor'
import { getCampaignPlatforms } from '../lib/platform-config'

const CHECK_INTERVAL_MS = 5 * 60 * 1000 // 5 minutes

async function runContinuousEditorLoop() {
  console.log('🤖 [Continuous Editor Worker] Started — monitoring campaign clip pools...')

  while (true) {
    try {
      // Find all active campaigns
      const activeCampaigns = await prisma.campaign.findMany({
        where: { status: 'active' },
      })

      console.log(`[Continuous Editor] Found ${activeCampaigns.length} active campaigns.`)

      for (const campaign of activeCampaigns) {
        const cfg = (campaign.config || {}) as Record<string, any>
        const platforms = getCampaignPlatforms(cfg)

        // Ready to Post campaigns don't need style approval — sync clips & maintain 100 AI titles pool
        if (cfg.readyToPost === 'yes') {
          try {
            await maintainCampaignClipPool(campaign.id, {
              ...cfg,
              campaignName: campaign.name,
              niche: cfg.niche || 'general',
            })
          } catch (err: any) {
            console.error(`❌ Error syncing ready-to-post campaign ${campaign.id}:`, err.message)
          }
          continue
        }

        // Only auto-generate if admin has explicitly approved/started editing for this campaign
        // Check per-platform flags (with backward compat for legacy editingApproved)
        if (cfg.editingApproved !== true && cfg.editingApprovedYoutube !== true && cfg.editingApprovedInstagram !== true) {
          console.log(`[Continuous Editor] Campaign "${campaign.name}" (${campaign.id}): Style confirmation pending (waiting for admin to start auto-editing). Skipping.`)
          continue
        }

        const hasPerPlatformFlags = cfg.editingApprovedYoutube !== undefined || cfg.editingApprovedInstagram !== undefined

        for (const platform of platforms) {
          // Check per-platform approval
          const isApproved = hasPerPlatformFlags
            ? (platform === 'instagram' ? cfg.editingApprovedInstagram === true : cfg.editingApprovedYoutube === true)
            : (cfg.editingApproved === true)

          if (!isApproved) {
            console.log(`[Continuous Editor] Campaign "${campaign.name}" [${platform}]: editing not approved for this platform. Skipping.`)
            continue
          }
          const count = countEditedClips(campaign.id, platform)
          if (count >= TARGET_EDITED_CLIPS) {
            console.log(`[Continuous Editor] Campaign "${campaign.name}" (${campaign.id}) [${platform}]: Target pool complete (${count}/${TARGET_EDITED_CLIPS} clips ready). Idle.`)
            continue
          }

          console.log(`⚡ [${platform.toUpperCase()}] Pool is below target (${count} < ${TARGET_EDITED_CLIPS}). Generating clips for "${campaign.name}"...`)
          try {
            await maintainCampaignClipPool(
              campaign.id,
              {
                ...cfg,
                campaignName: campaign.name,
                niche: cfg.niche || 'general',
              },
              undefined,
              platform
            )
          } catch (err: any) {
            console.error(`❌ Error rendering ${platform} clips for campaign ${campaign.id}:`, err.message)
          }
        }
      }
    } catch (loopError: any) {
      console.error('[Continuous Editor] Loop error:', loopError.message)
    }

    // Wait before next check round
    await new Promise((resolve) => setTimeout(resolve, CHECK_INTERVAL_MS))
  }
}

if (require.main === module) {
  runContinuousEditorLoop().catch((err) => {
    console.error('Fatal Continuous Editor Worker Error:', err)
    process.exit(1)
  })
}
