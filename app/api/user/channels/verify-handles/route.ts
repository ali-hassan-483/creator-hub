import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth-helpers'
import { prisma } from '@/lib/db'
import { decryptIfPresent } from '@/lib/encryption'
import { verifyGoogleRefreshToken, doesYoutubeHandleMatch } from '@/lib/youtube-auth'

export const dynamic = 'force-dynamic'

export interface HandleCheckResult {
  id: string
  channelName: string | null
  savedHandle: string | null
  tokenHandle: string | null
  tokenTitle: string | null
  tokenChannelId: string | null
  status: 'match' | 'mismatch' | 'invalid_token' | 'no_handle'
  error?: string
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireUser()
    const userId = session.user.id
    const body = await req.json().catch(() => ({}))
    const channelIds: string[] | undefined =
      Array.isArray(body?.channelIds) && body.channelIds.length > 0 ? body.channelIds : undefined

    const channels = await prisma.channel.findMany({
      where: {
        userId,
        removedAt: null,
        platform: 'youtube',
        ...(channelIds ? { id: { in: channelIds } } : {}),
      },
      select: {
        id: true,
        channelName: true,
        channelHandle: true,
        clientId: true,
        clientSecretEnc: true,
        refreshTokenEnc: true,
      },
      orderBy: { addedAt: 'desc' },
    })

    if (channels.length === 0) {
      return NextResponse.json({
        results: [],
        summary: { total: 0, matched: 0, mismatched: 0, invalid: 0, noHandle: 0 },
      })
    }

    const results: HandleCheckResult[] = []
    const BATCH_SIZE = 5

    for (let i = 0; i < channels.length; i += BATCH_SIZE) {
      const batch = channels.slice(i, i + BATCH_SIZE)
      const batchResults = await Promise.all(
        batch.map(async (ch): Promise<HandleCheckResult> => {
          const clientSecret = decryptIfPresent(ch.clientSecretEnc)
          const refreshToken = decryptIfPresent(ch.refreshTokenEnc)

          if (!ch.clientId || !clientSecret || !refreshToken) {
            return {
              id: ch.id,
              channelName: ch.channelName,
              savedHandle: ch.channelHandle,
              tokenHandle: null,
              tokenTitle: null,
              tokenChannelId: null,
              status: 'invalid_token',
              error: 'Missing Client ID, Client Secret, or Refresh Token',
            }
          }

          const verification = await verifyGoogleRefreshToken(ch.clientId, clientSecret, refreshToken)
          if (!verification.valid) {
            return {
              id: ch.id,
              channelName: ch.channelName,
              savedHandle: ch.channelHandle,
              tokenHandle: null,
              tokenTitle: null,
              tokenChannelId: null,
              status: 'invalid_token',
              error: verification.error || 'Refresh token is invalid or revoked',
            }
          }

          if (!verification.channelHandle) {
            return {
              id: ch.id,
              channelName: ch.channelName,
              savedHandle: ch.channelHandle,
              tokenHandle: null,
              tokenTitle: verification.channelTitle || null,
              tokenChannelId: verification.channelIdExt || null,
              status: 'no_handle',
              error: 'Token is valid, but YouTube API did not return a @handle for this channel',
            }
          }

          const check = doesYoutubeHandleMatch(ch.channelHandle, verification.channelHandle)
          return {
            id: ch.id,
            channelName: ch.channelName,
            savedHandle: ch.channelHandle,
            tokenHandle: verification.channelHandle,
            tokenTitle: verification.channelTitle || null,
            tokenChannelId: verification.channelIdExt || null,
            status: check.matches ? 'match' : 'mismatch',
          }
        })
      )
      results.push(...batchResults)
    }

    const summary = {
      total: results.length,
      matched: results.filter((r) => r.status === 'match').length,
      mismatched: results.filter((r) => r.status === 'mismatch').length,
      invalid: results.filter((r) => r.status === 'invalid_token').length,
      noHandle: results.filter((r) => r.status === 'no_handle').length,
    }

    return NextResponse.json({ results, summary })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}
