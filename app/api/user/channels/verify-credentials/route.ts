import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth-helpers'
import { verifyGoogleRefreshToken, doesYoutubeHandleMatch } from '@/lib/youtube-auth'
import { verifyInstagramToken } from '@/lib/instagram-auth'
import { z } from 'zod'

const verifySchema = z.object({
  platform: z.enum(['youtube', 'instagram']).default('youtube'),
  channelHandle: z.string().optional(),
  clientId: z.string().optional(),
  clientSecret: z.string().optional(),
  refreshToken: z.string().optional(),
  accessToken: z.string().optional(),
})

export async function POST(req: NextRequest) {
  try {
    await requireUser()
    const body = await req.json()
    const data = verifySchema.parse(body)

    if (data.platform === 'instagram') {
      const token = data.accessToken || data.refreshToken || ''
      const result = await verifyInstagramToken(token)

      if (!result.valid) {
        return NextResponse.json(
          { error: result.error || 'Instagram verification failed. Invalid Meta access token.' },
          { status: 400 }
        )
      }

      return NextResponse.json({
        success: true,
        message: 'Verified! Meta access token is valid and connected.',
        channelTitle: result.accountName,
        channelIdExt: result.accountId,
      })
    }

    // Default: YouTube OAuth test
    if (!data.clientId || !data.clientSecret || !data.refreshToken) {
      return NextResponse.json(
        { error: 'Client ID, Client Secret, and Refresh Token are required for YouTube.' },
        { status: 400 }
      )
    }

    const result = await verifyGoogleRefreshToken(
      data.clientId,
      data.clientSecret,
      data.refreshToken
    )

    if (!result.valid) {
      return NextResponse.json(
        { error: result.error || 'Verification failed. Refresh token does not match Client ID & Secret.' },
        { status: 400 }
      )
    }

    if (data.channelHandle && result.channelHandle) {
      const handleCheck = doesYoutubeHandleMatch(data.channelHandle, result.channelHandle)
      if (!handleCheck.matches) {
        return NextResponse.json(
          {
            error: `Handle mismatch! Entered "${data.channelHandle.trim()}", but this Refresh Token belongs to "${result.channelHandle}" (${result.channelTitle || result.channelIdExt || 'YouTube'}).`,
            channelTitle: result.channelTitle,
            channelIdExt: result.channelIdExt,
            channelHandle: result.channelHandle,
            handleMatches: false,
          },
          { status: 400 }
        )
      }
    }

    return NextResponse.json({
      success: true,
      message: result.channelHandle
        ? `Verified! Token matches YouTube channel ${result.channelHandle} (${result.channelTitle || ''}).`
        : 'Verified! Refresh token successfully generated with this Client ID & Secret.',
      channelTitle: result.channelTitle,
      channelIdExt: result.channelIdExt,
      channelHandle: result.channelHandle,
      handleMatches: result.channelHandle ? true : null,
    })
  } catch (err: any) {
    if (err.name === 'ZodError') return NextResponse.json({ error: err.errors[0]?.message || 'Validation error' }, { status: 400 })
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}
