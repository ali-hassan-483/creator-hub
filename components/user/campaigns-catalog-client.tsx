'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Megaphone, Eye, Zap, Search, CheckCircle2,
  AlertCircle, ArrowRight, FileText, Sparkles, Clock, ExternalLink, Film,
  Radio, DollarSign, AtSign, Upload, Youtube, Instagram
} from 'lucide-react'
import { getCampaignPlatforms, getPlatformGuidelines } from '@/lib/platform-config'

interface UserCampaignItem {
  id: string
  name: string
  description: string | null
  status: 'active' | 'paused' | 'ended' | 'draft'
  minViews: number | null
  availableClips?: number
  ytClips?: number
  igClips?: number
  config: any
  createdAt: string
}

interface CampaignsCatalogClientProps {
  initialCampaigns: UserCampaignItem[]
}

export function CampaignsCatalogClient({ initialCampaigns }: CampaignsCatalogClientProps) {
  const [campaigns] = useState<UserCampaignItem[]>(initialCampaigns)
  const [search, setSearch] = useState('')
  const [selectedCampaign, setSelectedCampaign] = useState<UserCampaignItem | null>(null)

  const filtered = campaigns.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.description && c.description.toLowerCase().includes(search.toLowerCase()))
  )

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Search Bar */}
      <div className="flex gap-2 max-w-md">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 text-muted-foreground w-4 h-4" />
          <input
            type="text"
            placeholder="Search campaigns by name or guidelines..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      </div>

      {/* Campaigns Grid */}
      {filtered.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-12 text-center text-muted-foreground">
          <Megaphone size={32} className="mx-auto text-muted-foreground mb-3 opacity-50" />
          <p className="font-medium text-foreground">No Campaigns Available</p>
          <p className="text-xs text-muted-foreground mt-1">
            Your administrator has not granted you access to any active campaigns yet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((c) => {
            const platforms = getCampaignPlatforms(c.config)
            const hasYt = platforms.includes('youtube')
            const hasIg = platforms.includes('instagram')
            const yt = getPlatformGuidelines(c.config, 'youtube')
            const ig = getPlatformGuidelines(c.config, 'instagram')
            return (
            <div
              key={c.id}
              className="bg-card border border-border rounded-xl p-5 flex flex-col justify-between shadow-xs hover:border-primary/50 transition-all space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
                      <Megaphone size={16} />
                    </div>
                    <div>
                      <h3 className="font-bold text-foreground text-base leading-snug">{c.name}</h3>
                      <span className="text-[11px] text-muted-foreground">
                        Added {new Date(c.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {hasYt && (
                      <span
                        title="YouTube Supported"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20"
                      >
                        <Youtube size={12} />
                        <span>YT</span>
                      </span>
                    )}
                    {hasIg && (
                      <span
                        title="Instagram Supported"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20"
                      >
                        <Instagram size={12} />
                        <span>IG</span>
                      </span>
                    )}
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-semibold border ${
                        c.status === 'active'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                      }`}
                    >
                      {c.status === 'active' ? 'Active' : 'Paused'}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-muted-foreground line-clamp-3 leading-relaxed mt-2">
                  {c.description || 'No detailed instructions provided.'}
                </p>

                <div className="flex flex-wrap items-center gap-2 mt-3.5">
                  {/* Available Clips Badge - per platform */}
                  {c.config?.readyToPost === 'yes' ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-semibold border border-blue-500/20">
                      <Film size={13} />
                      <span>Unlimited Clips</span>
                    </div>
                  ) : (
                    <>
                      {hasYt && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold border border-red-500/20">
                          <Youtube size={13} />
                          <span>{c.ytClips ?? 0} YT Clips Ready</span>
                        </div>
                      )}
                      {hasIg && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-pink-500/10 text-pink-600 dark:text-pink-400 text-xs font-semibold border border-pink-500/20">
                          <Instagram size={13} />
                          <span>{c.igClips ?? 0} IG Clips Ready</span>
                        </div>
                      )}
                      {!hasYt && !hasIg && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-semibold border border-blue-500/20">
                          <Film size={13} />
                          <span>{c.availableClips ?? 0} Clips Ready</span>
                        </div>
                      )}
                    </>
                  )}

                  {/* Min Views Requirement Badge */}
                  {c.minViews && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 text-xs font-semibold border border-purple-500/20">
                      <Eye size={13} />
                      <span>Goal: {c.minViews.toLocaleString()} Views</span>
                    </div>
                  )}

                  {/* Whop Channel Name Badge */}
                  {c.config?.whopChannelName && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold border border-emerald-500/20">
                      <Radio size={13} />
                      <span>Channel: {c.config.whopChannelName}</span>
                    </div>
                  )}

                  {/* CPM Badge */}
                  {hasYt && yt.cpm && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-semibold border border-amber-500/20">
                      <DollarSign size={13} />
                      <span>{hasIg ? `YT CPM: ${String(yt.cpm).startsWith('$') ? yt.cpm : `$${yt.cpm}`}` : `CPM: ${String(yt.cpm).startsWith('$') ? yt.cpm : `$${yt.cpm}`}`}</span>
                    </div>
                  )}
                  {hasIg && ig.cpm && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-pink-500/10 text-pink-600 dark:text-pink-400 text-xs font-semibold border border-pink-500/20">
                      <DollarSign size={13} />
                      <span>{hasYt ? `IG CPM: ${String(ig.cpm).startsWith('$') ? ig.cpm : `$${ig.cpm}`}` : `CPM: ${String(ig.cpm).startsWith('$') ? ig.cpm : `$${ig.cpm}`}`}</span>
                    </div>
                  )}

                  {/* Daily Post Limit Badge */}
                  {c.config?.dailyPostLimit && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 text-xs font-semibold border border-cyan-500/20">
                      <Upload size={13} />
                      <span>Daily Post Limit: {c.config.dailyPostLimit}</span>
                    </div>
                  )}

                  {/* Platform Mentions */}
                  {hasYt && yt.mention && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold border border-rose-500/20">
                      <AtSign size={13} />
                      <span>{hasIg ? `YT: ${yt.mention}` : `Mention: ${yt.mention}`}</span>
                    </div>
                  )}
                  {hasIg && ig.mention && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-pink-500/10 text-pink-600 dark:text-pink-400 text-xs font-semibold border border-pink-500/20">
                      <AtSign size={13} />
                      <span>{hasYt ? `IG: ${ig.mention}` : `Mention: ${ig.mention}`}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-border flex items-center">
                <Link
                  href={`/run-automation?campaignId=${c.id}`}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors shadow-xs"
                >
                  <Zap size={14} /> Run Automation
                </Link>
              </div>
            </div>
            )
          })}
        </div>
      )}

      {/* Campaign Details Modal */}
      {selectedCampaign && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <Megaphone size={16} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">{selectedCampaign.name}</h3>
                  <span className="text-[11px] text-muted-foreground capitalize">
                    Status: {selectedCampaign.status}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedCampaign(null)}
                className="text-muted-foreground hover:text-foreground text-sm"
              >
                ✕
              </button>
            </div>

            {/* Description */}
            <div className="space-y-1">
              <span className="text-xs font-semibold text-foreground uppercase tracking-wide">
                Campaign Guidelines & Instructions
              </span>
              <p className="text-xs text-muted-foreground whitespace-pre-line bg-muted/30 p-3 rounded-lg leading-relaxed">
                {selectedCampaign.description || 'No special instructions.'}
              </p>
            </div>

            {/* Metrics & Requirements */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {selectedCampaign.minViews && (
                <div className="p-2.5 bg-purple-500/10 border border-purple-500/20 rounded-lg text-xs flex items-center gap-2 text-purple-700 dark:text-purple-300">
                  <Eye size={16} />
                  <div>
                    <span className="font-bold">Goal: {selectedCampaign.minViews.toLocaleString()} views</span>
                    <p className="text-[10px] opacity-80">Threshold for submission</p>
                  </div>
                </div>
              )}

              {selectedCampaign.config?.cpm && (
                <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-lg text-xs flex items-center gap-2 text-amber-700 dark:text-amber-300">
                  <DollarSign size={16} />
                  <div>
                    <span className="font-bold">CPM: {selectedCampaign.config.cpm.startsWith('$') ? selectedCampaign.config.cpm : `$${selectedCampaign.config.cpm}`}</span>
                    <p className="text-[10px] opacity-80">Per 1,000 verified views</p>
                  </div>
                </div>
              )}

              {/* Daily Post Limit */}
              {selectedCampaign.config?.dailyPostLimit && (
                <div className="p-2.5 bg-cyan-500/10 border border-cyan-500/20 rounded-lg text-xs flex items-center gap-2 text-cyan-700 dark:text-cyan-300">
                  <Upload size={16} />
                  <div>
                    <span className="font-bold">Daily Post Limit: {selectedCampaign.config.dailyPostLimit}</span>
                    <p className="text-[10px] opacity-80">Maximum uploads per channel per day</p>
                  </div>
                </div>
              )}

              {/* YouTube Channel Mention */}
              <div className="p-2.5 bg-rose-500/10 border border-rose-500/20 rounded-lg text-xs flex items-center gap-2 text-rose-700 dark:text-rose-300">
                <AtSign size={16} />
                <div>
                  <span className="font-bold">
                    Mention: {selectedCampaign.config?.fixYoutubeMentions === 'yes' ? `Yes (${selectedCampaign.config.youtubeMentionChannel || 'Required'})` : 'No'}
                  </span>
                  <p className="text-[10px] opacity-80">
                    {selectedCampaign.config?.fixYoutubeMentions === 'yes'
                      ? `Must mention ${selectedCampaign.config.youtubeMentionChannel || 'channel'} in title/description`
                      : 'No YouTube channel mention required'}
                  </p>
                </div>
              </div>

              {selectedCampaign.config?.whopChannelName && (
                <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-xs flex items-center gap-2 text-emerald-700 dark:text-emerald-300 col-span-full">
                  <Radio size={16} />
                  <div>
                    <span className="font-bold">Whop Channel: {selectedCampaign.config.whopChannelName}</span>
                    <p className="text-[10px] opacity-80">Official Discord / Whop channel</p>
                  </div>
                </div>
              )}
            </div>

            {/* Custom Rules */}
            {selectedCampaign.config && Object.keys(selectedCampaign.config).length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-semibold text-foreground uppercase tracking-wide">
                  Campaign Parameters & Rules
                </span>
                <div className="border border-border rounded-lg divide-y divide-border text-xs">
                  {Object.entries(selectedCampaign.config).map(([k, v]: any) => (
                    <div key={k} className="p-2.5 flex items-center justify-between">
                      <span className="font-mono text-muted-foreground">{k}</span>
                      <span className="font-semibold text-foreground">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Admin Guide Links */}
            {selectedCampaign.config?.adminGuideLinks && (
              <div className="space-y-1.5 p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg text-xs">
                <span className="font-bold text-blue-600 dark:text-blue-400 block">
                  Campaign Guide Documents & Links
                </span>
                <div className="space-y-1">
                  {selectedCampaign.config.adminGuideLinks
                    .split(',')
                    .map((item: string, i: number) => {
                      const trimmed = item.trim()
                      if (!trimmed) return null
                      const [title, ...urlParts] = trimmed.includes('http')
                        ? trimmed.split(/(?=https?:\/\/)/)
                        : [trimmed, '']
                      const cleanTitle = title.replace(/:$/, '').trim()
                      const cleanUrl = urlParts.join('') || cleanTitle

                      return (
                        <a
                          key={i}
                          href={cleanUrl.startsWith('http') ? cleanUrl : `https://${cleanUrl}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-primary hover:underline font-medium"
                        >
                          <ExternalLink size={12} />
                          <span>{cleanTitle || 'Open Guide Document'}</span>
                        </a>
                      )
                    })}
                </div>
              </div>
            )}


            <div className="flex gap-2 justify-end pt-3 border-t border-border">
              <button
                type="button"
                onClick={() => setSelectedCampaign(null)}
                className="px-4 py-2 border border-border rounded-lg text-xs font-semibold hover:bg-muted"
              >
                Close
              </button>
              <Link
                href={`/run-automation?campaignId=${selectedCampaign.id}`}
                className="inline-flex items-center gap-1 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90"
              >
                <Zap size={13} /> Select for Automation
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
