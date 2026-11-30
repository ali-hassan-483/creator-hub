import { NextRequest, NextResponse } from 'next/server'
import { getClipsDir, getSourcesDir } from '@/tools/campaign-processor'
import { normalizePlatform } from '@/lib/platform-config'
import * as fs from 'fs'
import * as path from 'path'
import { Readable } from 'stream'

export const dynamic = 'force-dynamic'

/**
 * GET /api/n8n/video-stream?campaignId=xxx&file=xxx.mp4&platform=youtube|instagram
 * Serves the video file directly as binary stream.
 * Looks in platform-specific clips/{platform}/ first, then legacy clips/, then sources/.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const campaignId = searchParams.get('campaignId')
    const fileName = searchParams.get('file')
    const platformParam = searchParams.get('platform')

    if (!campaignId || !fileName) {
      return NextResponse.json({ error: 'campaignId and file are required' }, { status: 400 })
    }

    const safeName = path.basename(fileName)

    const candidates: string[] = []
    if (platformParam) {
      candidates.push(path.join(getClipsDir(campaignId, normalizePlatform(platformParam)), safeName))
    }
    candidates.push(path.join(getClipsDir(campaignId), safeName))
    candidates.push(path.join(getSourcesDir(campaignId), safeName))

    const filePath = candidates.find((p) => fs.existsSync(p))
    if (!filePath) {
      return NextResponse.json({ error: 'Video file not found' }, { status: 404 })
    }

    const stat = fs.statSync(filePath)
    const fileStream = fs.createReadStream(filePath)
    const webStream = (Readable as any).toWeb ? (Readable as any).toWeb(fileStream) : fileStream

    return new Response(webStream as any, {
      status: 200,
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': stat.size.toString(),
        'Content-Disposition': `attachment; filename="${safeName}"`,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Stream error' }, { status: 500 })
  }
}
