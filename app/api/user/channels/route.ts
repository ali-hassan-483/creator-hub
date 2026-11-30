import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth-helpers'
import { prisma } from '@/lib/db'
import { encryptIfPresent, decryptIfPresent } from '@/lib/encryption'
import { verifyGoogleRefreshToken, doesYoutubeHandleMatch } from '@/lib/youtube-auth'
import { verifyInstagramToken } from '@/lib/instagram-auth'
import { z } from 'zod'

const channelInputSchema = z.object({
  platform: z.enum(['youtube', 'instagram']).default('youtube'),
  channelName: z.string().min(1, 'Channel/Page Name is required'),
  channelHandle: z.string().min(1, 'Handler / Handle is required'),
  channelEmail: z.string().email('Valid Email is required'),
  whopEmail: z.string().email('Valid Whop Account Email is required'),
  niche: z.string().min(1, 'Niche is required'),
  clientId: z.string().optional().default(''),
  clientSecret: z.string().optional().default(''),
  refreshToken: z.string().optional().default(''),
  accessToken: z.string().optional().default(''),
  status: z.enum(['active', 'inactive']).default('active'),
})

const bulkChannelSchema = z.object({
  channels: z.array(channelInputSchema).min(1, 'At least one channel is required'),
})

export async function GET() {
  try {
    const session = await requireUser()
    const userId = session.user.id

    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)

    const rawChannels = await prisma.channel.findMany({
      where: { userId, removedAt: null },
      orderBy: { addedAt: 'desc' },
      select: {
        id: true,
        channelName: true,
        channelHandle: true,
        channelEmail: true,
        whopEmail: true,
        niche: true,
        clientId: true,
        platform: true,
        status: true,
        extraData: true,
        addedAt: true,
        videoAnalytics: {
          orderBy: { publishedAt: 'desc' },
          take: 10,
          select: { viewCount: true },
        },
        _count: {
          select: { videoAnalytics: true, automationChannels: true },
        },
      },
    })

    // Include all channels (do not exclude dead channels; dead channels are informational and upload is active)
    const channels = rawChannels.map((c) => {
      const extra = (c.extraData as Record<string, any>) || {}
      const videos = c.videoAnalytics || []
      const hasEnoughVideos = videos.length >= 10
      const totalViews = hasEnoughVideos
        ? videos.reduce((acc, v) => acc + Number(v.viewCount || 0), 0)
        : null
      const isDead = extra.isDead === true || (hasEnoughVideos && totalViews !== null && totalViews < 100)
      return {
        ...c,
        status: c.status === 'inactive' && isDead ? 'active' : c.status,
        isDead,
      }
    })

    const addedToday = await prisma.channel.count({
      where: { userId, addedAt: { gte: todayStart }, removedAt: null },
    })

    const removedToday = await prisma.channel.count({
      where: { userId, removedAt: { gte: todayStart } },
    })

    return NextResponse.json({
      channels,
      stats: {
        totalChannels: channels.length,
        addedToday,
        removedToday,
        activeCount: channels.filter((c) => c.status === 'active').length,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error.' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireUser()
    const userId = session.user.id
    const body = await req.json()

    // 1. Bulk Channels Insertion with verification
    if (body.channels && Array.isArray(body.channels)) {
      const data = bulkChannelSchema.parse(body)

      const preparedList = []
      for (const ch of data.channels) {
        if (ch.platform === 'instagram') {
          const igToken = ch.accessToken || ch.refreshToken || ''
          const verifyRes = await verifyInstagramToken(igToken)
          if (!verifyRes.valid) {
            return NextResponse.json(
              { error: `Instagram verification failed for "${ch.channelName}": ${verifyRes.error}` },
              { status: 400 }
            )
          }

          preparedList.push({
            userId,
            channelName: ch.channelName.trim(),
            channelHandle: ch.channelHandle.trim().startsWith('@') ? ch.channelHandle.trim() : `@${ch.channelHandle.trim()}`,
            channelIdExt: verifyRes.accountId || ch.clientId || ch.channelHandle.trim(),
            channelEmail: ch.channelEmail.trim().toLowerCase(),
            whopEmail: ch.whopEmail.trim().toLowerCase(),
            niche: ch.niche.trim(),
            clientId: ch.clientId?.trim() || null,
            clientSecretEnc: encryptIfPresent(ch.clientSecret?.trim() || null),
            refreshTokenEnc: encryptIfPresent(igToken.trim()),
            status: ch.status,
            platform: 'instagram',
            extraData: { instagramUserId: verifyRes.accountId || ch.clientId || null },
            addedAt: new Date(),
          })
        } else {
          // YouTube
          if (!ch.clientId || !ch.clientSecret || !ch.refreshToken) {
            return NextResponse.json(
              { error: `Client ID, Secret, and Refresh Token required for YouTube channel "${ch.channelName}".` },
              { status: 400 }
            )
          }

          const verifyRes = await verifyGoogleRefreshToken(ch.clientId, ch.clientSecret, ch.refreshToken)
          if (!verifyRes.valid) {
            return NextResponse.json(
              { error: `Verification failed for channel "${ch.channelName}": ${verifyRes.error}` },
              { status: 400 }
            )
          }

          if (verifyRes.channelHandle) {
            const handleCheck = doesYoutubeHandleMatch(ch.channelHandle, verifyRes.channelHandle)
            if (!handleCheck.matches) {
              return NextResponse.json(
                {
                  error: `Handle mismatch for "${ch.channelName}": Entered handle "${ch.channelHandle.trim()}" does not match the token's YouTube channel "${verifyRes.channelHandle}" (${verifyRes.channelTitle || verifyRes.channelIdExt || 'YouTube'}).`,
                },
                { status: 400 }
              )
            }
          }

          preparedList.push({
            userId,
            channelName: ch.channelName.trim(),
            channelHandle: ch.channelHandle.trim().startsWith('@') ? ch.channelHandle.trim() : `@${ch.channelHandle.trim()}`,
            channelIdExt: verifyRes.channelIdExt || ch.channelHandle.trim(),
            channelEmail: ch.channelEmail.trim().toLowerCase(),
            whopEmail: ch.whopEmail.trim().toLowerCase(),
            niche: ch.niche.trim(),
            clientId: ch.clientId.trim(),
            clientSecretEnc: encryptIfPresent(ch.clientSecret.trim()),
            refreshTokenEnc: encryptIfPresent(ch.refreshToken.trim()),
            status: ch.status,
            platform: 'youtube',
            addedAt: new Date(),
          })
        }
      }

      await prisma.channel.createMany({ data: preparedList })

      return NextResponse.json({
        success: true,
        count: preparedList.length,
        message: `Successfully verified and added ${preparedList.length} channels / pages.`,
      }, { status: 201 })
    }

    // 2. Single Channel Addition with verification
    const data = channelInputSchema.parse(body)

    if (data.platform === 'instagram') {
      const igToken = data.accessToken || data.refreshToken || ''
      const verification = await verifyInstagramToken(igToken)
      if (!verification.valid) {
        return NextResponse.json(
          { error: `Instagram Token Verification Failed: ${verification.error}` },
          { status: 400 }
        )
      }

      const cleanHandle = data.channelHandle.trim().startsWith('@')
        ? data.channelHandle.trim()
        : `@${data.channelHandle.trim()}`

      const newChannel = await prisma.channel.create({
        data: {
          userId,
          channelName: data.channelName.trim(),
          channelHandle: cleanHandle,
          channelIdExt: verification.accountId || data.clientId || cleanHandle,
          channelEmail: data.channelEmail.trim().toLowerCase(),
          whopEmail: data.whopEmail.trim().toLowerCase(),
          niche: data.niche.trim(),
          clientId: data.clientId?.trim() || null,
          clientSecretEnc: encryptIfPresent(data.clientSecret?.trim() || null),
          refreshTokenEnc: encryptIfPresent(igToken.trim()),
          status: data.status,
          platform: 'instagram',
          extraData: { instagramUserId: verification.accountId || data.clientId || null },
          addedAt: new Date(),
        },
        select: {
          id: true,
          channelName: true,
          channelHandle: true,
          channelEmail: true,
          whopEmail: true,
          niche: true,
          clientId: true,
          status: true,
          platform: true,
          addedAt: true,
        },
      })

      return NextResponse.json(
        {
          ...newChannel,
          verified: true,
          message: 'Instagram page verified and connected successfully!',
        },
        { status: 201 }
      )
    }

    // Default: YouTube
    if (!data.clientId || !data.clientSecret || !data.refreshToken) {
      return NextResponse.json(
        { error: 'Client ID, Client Secret, and Refresh Token are required for YouTube channel.' },
        { status: 400 }
      )
    }

    const verification = await verifyGoogleRefreshToken(
      data.clientId,
      data.clientSecret,
      data.refreshToken
    )

    if (!verification.valid) {
      return NextResponse.json(
        {
          error: `Token Verification Failed: ${verification.error}. Make sure this Refresh Token was generated using the provided Client ID & Client Secret.`,
        },
        { status: 400 }
      )
    }

    const cleanHandle = data.channelHandle.trim().startsWith('@')
      ? data.channelHandle.trim()
      : `@${data.channelHandle.trim()}`

    if (verification.channelHandle) {
      const handleCheck = doesYoutubeHandleMatch(cleanHandle, verification.channelHandle)
      if (!handleCheck.matches) {
        return NextResponse.json(
          {
            error: `Handle mismatch! You entered "${cleanHandle}", but this Refresh Token belongs to YouTube channel "${verification.channelHandle}" (${verification.channelTitle || verification.channelIdExt || 'YouTube'}).`,
          },
          { status: 400 }
        )
      }
    }

    const newChannel = await prisma.channel.create({
      data: {
        userId,
        channelName: data.channelName.trim(),
        channelHandle: cleanHandle,
        channelIdExt: verification.channelIdExt || cleanHandle,
        channelEmail: data.channelEmail.trim().toLowerCase(),
        whopEmail: data.whopEmail.trim().toLowerCase(),
        niche: data.niche.trim(),
        clientId: data.clientId.trim(),
        clientSecretEnc: encryptIfPresent(data.clientSecret.trim()),
        refreshTokenEnc: encryptIfPresent(data.refreshToken.trim()),
        status: data.status,
        platform: 'youtube',
        addedAt: new Date(),
      },
      select: {
        id: true,
        channelName: true,
        channelHandle: true,
        channelEmail: true,
        whopEmail: true,
        niche: true,
        clientId: true,
        status: true,
        platform: true,
        addedAt: true,
      },
    })

    return NextResponse.json(
      {
        ...newChannel,
        verified: true,
        message: 'Credentials verified and channel created successfully!',
      },
      { status: 201 }
    )
  } catch (err: any) {
    if (err.name === 'ZodError') return NextResponse.json({ error: err.errors[0]?.message || 'Validation error' }, { status: 400 })
    return NextResponse.json({ error: err.message || 'Internal server error.' }, { status: 500 })
  }
}

// Bulk Delete channels
export async function DELETE(req: NextRequest) {
  try {
    const session = await requireUser()
    const userId = session.user.id
    const body = await req.json()

    const { channelIds } = body
    if (!channelIds || !Array.isArray(channelIds) || channelIds.length === 0) {
      return NextResponse.json({ error: 'channelIds array is required.' }, { status: 400 })
    }

    // Soft delete: set removedAt + inactive for all matching channels
    const result = await prisma.channel.updateMany({
      where: {
        id: { in: channelIds },
        userId,
        removedAt: null,
      },
      data: {
        removedAt: new Date(),
        status: 'inactive',
      },
    })

    return NextResponse.json({
      success: true,
      count: result.count,
      message: `Successfully removed ${result.count} channel(s).`,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error.' }, { status: 500 })
  }
}

// Bulk Edit channels (status, niche, channelEmail, whopEmail)
export async function PATCH(req: NextRequest) {
  try {
    const session = await requireUser()
    const userId = session.user.id
    const body = await req.json()

    const { channelIds, updates } = body
    if (!channelIds || !Array.isArray(channelIds) || channelIds.length === 0) {
      return NextResponse.json({ error: 'channelIds array is required.' }, { status: 400 })
    }
    if (!updates || typeof updates !== 'object') {
      return NextResponse.json({ error: 'updates object is required.' }, { status: 400 })
    }

    const updateData: Record<string, any> = {}
    if (updates.status && ['active', 'inactive'].includes(updates.status)) {
      updateData.status = updates.status
    }
    if (updates.niche && updates.niche.trim()) {
      updateData.niche = updates.niche.trim()
    }
    if (updates.channelEmail && updates.channelEmail.trim()) {
      updateData.channelEmail = updates.channelEmail.trim().toLowerCase()
    }
    if (updates.whopEmail && updates.whopEmail.trim()) {
      updateData.whopEmail = updates.whopEmail.trim().toLowerCase()
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update.' }, { status: 400 })
    }

    const result = await prisma.channel.updateMany({
      where: {
        id: { in: channelIds },
        userId,
        removedAt: null,
      },
      data: updateData,
    })

    return NextResponse.json({
      success: true,
      count: result.count,
      message: `Successfully updated ${result.count} channel(s).`,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error.' }, { status: 500 })
  }
}
