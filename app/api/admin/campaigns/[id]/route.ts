import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth-helpers'
import { prisma } from '@/lib/db'
import * as fs from 'fs'
import { z } from 'zod'

const updateCampaignSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  status: z.enum(['draft', 'active', 'paused', 'ended']).optional(),
  minViews: z.number().nullable().optional(),
  config: z.record(z.any()).nullable().optional(),
  assignedUserIds: z.array(z.string()).optional(),
  assignAllUsers: z.boolean().optional(),
})

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireAdmin()
    const { id } = params

    const campaign = await prisma.campaign.findUnique({
      where: { id },
      include: {
        userAccess: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
        _count: {
          select: {
            pendingTasks: true,
            automations: true,
            earnings: true,
          },
        },
      },
    })

    if (!campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
    }

    return NextResponse.json(campaign)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error.' }, { status: 500 })
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireAdmin()
    const { id } = params
    const body = await req.json()
    const data = updateCampaignSchema.parse(body)

    const updatePayload: any = {}
    if (data.name !== undefined) updatePayload.name = data.name.trim()
    if (data.description !== undefined) updatePayload.description = data.description ? data.description.trim() : null
    if (data.status !== undefined) updatePayload.status = data.status
    if (data.minViews !== undefined) updatePayload.minViews = data.minViews
    if (data.config !== undefined) updatePayload.config = data.config

    const updated = await prisma.campaign.update({
      where: { id },
      data: updatePayload,
    })

    // Update user access if provided
    if (data.assignAllUsers) {
      const allUsers = await prisma.user.findMany({
        where: { role: 'user', isActive: true },
        select: { id: true },
      })
      await prisma.campaignUserAccess.deleteMany({ where: { campaignId: id } })
      if (allUsers.length > 0) {
        await prisma.campaignUserAccess.createMany({
          data: allUsers.map((u) => ({ campaignId: id, userId: u.id })),
        })
      }
    } else if (data.assignedUserIds !== undefined) {
      await prisma.campaignUserAccess.deleteMany({ where: { campaignId: id } })
      if (data.assignedUserIds.length > 0) {
        await prisma.campaignUserAccess.createMany({
          data: data.assignedUserIds.map((userId) => ({ campaignId: id, userId })),
        })
      }
    }

    const updatedCfg = (updated.config as Record<string, any>) || {}
    if (updated.status === 'active' && updatedCfg.readyToPost === 'yes') {
      import('@/tools/title-pool-manager').then(({ syncReadyToPostCampaign }) => {
        syncReadyToPostCampaign(id, {
          ...updatedCfg,
          campaignName: updated.name,
          niche: updatedCfg.niche || 'general',
        }).catch((e) => console.error('[Campaign PATCH] ReadyToPost sync error:', e))
      })
    }

    return NextResponse.json(updated)
  } catch (err: any) {
    if (err.name === 'ZodError') return NextResponse.json({ error: err.errors[0]?.message || 'Validation error' }, { status: 400 })
    return NextResponse.json({ error: err.message || 'Internal server error.' }, { status: 500 })
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireAdmin()
    const { id } = params

    // Soft disable: set status to 'ended' — all DB records (earnings, tasks, automations) are preserved
    const campaign = await prisma.campaign.findUnique({ where: { id }, select: { id: true, config: true } })
    if (!campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
    }

    const cfg = (campaign.config || {}) as Record<string, any>
    await prisma.campaign.update({
      where: { id },
      data: {
        status: 'ended',
        config: {
          ...cfg,
          editingApproved: false,
          editingApprovedYoutube: false,
          editingApprovedInstagram: false,
        },
      },
    })

    // Delete entire campaign storage directory from VPS disk (sources, assets/resources, transcripts, clips)
    try {
      const { getCampaignDir } = await import('@/tools/campaign-processor')
      const { activeSetups, activeClipGenerations } = await import('@/lib/setup-tracker')
      activeSetups.delete(id)
      activeClipGenerations.delete(id)

      const campaignDir = getCampaignDir(id)
      if (fs.existsSync(campaignDir)) {
        fs.rmSync(campaignDir, { recursive: true, force: true })
        console.log(`[Campaign Disable] Removed entire campaign disk dir: ${campaignDir}`)
      }
    } catch (diskErr) {
      console.warn(`[Campaign Disable] Could not remove campaign storage dir for ${id}:`, diskErr)
    }

    return NextResponse.json({
      success: true,
      message: 'Campaign disabled. Database records preserved; source and clip files removed from disk.',
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error.' }, { status: 500 })
  }
}
