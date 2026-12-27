'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Megaphone, Eye, Zap, Search, ExternalLink, Film,
  Radio, DollarSign, AtSign, Upload, Youtube, Instagram, ChevronRight, X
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
            placeholder="Search campaigns..."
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((c) => {
            const platforms = getCampaignPlatforms(c.config)
            const hasYt = platforms.includes('youtube')
            const hasIg = platforms.includes('instagram')
            const yt = getPlatformGuidelines(c.config, 'youtube')
            const ig = getPlatformGuidelines(c.config, 'instagram')
            const goalViews = Number(c.minViews || yt.minViews || ig.minViews || 0)
            const isReadyToPost = c.config?.readyToPost === 'yes' && c.config?.readyToPostSubtitles !== 'yes' && c.config?.readyToPostLogo !== 'yes'

            return (
              <div
                key={c.id}
                className="bg-card border border-border rounded-xl p-4 flex flex-col justify-between shadow-xs hover:border-primary/40 hover:shadow-sm transition-all"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Megaphone size={16} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-foreground text-sm leading-snug truncate">{c.name}</h3>
                      <span className="text-[11px] text-muted-foreground">
                        Added {new Date(c.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  {/* Platform + Status badges */}
                  <div className="flex items-center gap-1 shrink-0">
                    {hasYt && (
                      <span title="YouTube" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                        <Youtube size={10} /><span>YT</span>
                      </span>
                    )}
                    {hasIg && (
                      <span title="Instagram" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20">
                        <Instagram size={10} /><span>IG</span>
                      </span>
                    )}
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold border ${
                      c.status === 'active'
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                        : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                    }`}>
                      {c.status === 'active' ? 'Active' : 'Paused'}
                    </span>
                  </div>
                </div>

                {/* Clip count summary — always visible */}
                <div className="flex items-center gap-2 mt-3 flex-wrap">
                  {isReadyToPost ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[11px] font-semibold border border-blue-500/20">
                      <Film size={11} /> Unlimited Clips
                    </span>
                  ) : (
                    <>
                      {hasYt && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-500/10 text-red-600 dark:text-red-400 text-[11px] font-semibold border border-red-500/20">
                          <Youtube size={11} /> {c.ytClips ?? 0} YT Clips
                        </span>
                      )}
                      {hasIg && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-pink-500/10 text-pink-600 dark:text-pink-400 text-[11px] font-semibold border border-pink-500/20">
                          <Instagram size={11} /> {c.igClips ?? 0} IG Clips
                        </span>
                      )}
                      {!hasYt && !hasIg && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[11px] font-semibold border border-blue-500/20">
                          <Film size={11} /> {c.availableClips ?? 0} Clips
                        </span>
                      )}
                    </>
                  )}
                  {goalViews > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 text-[11px] font-semibold border border-purple-500/20">
                      <Eye size={11} /> {goalViews.toLocaleString()} Views Goal
                    </span>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="pt-3 mt-3 border-t border-border flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCampaign(c)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-border text-xs font-semibold hover:bg-muted transition-colors text-foreground"
                  >
                    View Details <ChevronRight size={13} />
                  </button>
                  <Link
                    href={`/run-automation?campaignId=${c.id}`}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors shadow-xs"
                  >
                    <Zap size={13} /> Run Automation
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Campaign Details Modal */}
      {selectedCampaign && (() => {
        const platforms = getCampaignPlatforms(selectedCampaign.config)
        const hasYt = platforms.includes('youtube')
        const hasIg = platforms.includes('instagram')
        const yt = getPlatformGuidelines(selectedCampaign.config, 'youtube')
        const ig = getPlatformGuidelines(selectedCampaign.config, 'instagram')
        const isReadyToPost = selectedCampaign.config?.readyToPost === 'yes' && selectedCampaign.config?.readyToPostSubtitles !== 'yes' && selectedCampaign.config?.readyToPostLogo !== 'yes'

        return (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-card border border-border rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150 max-h-[85vh] overflow-y-auto">
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <Megaphone size={16} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-foreground leading-snug">{selectedCampaign.name}</h3>
                    <div className="flex items-center gap-1 mt-0.5">
                      {hasYt && <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-red-500/10 text-red-600 border border-red-500/20"><Youtube size={10} />YT</span>}
                      {hasIg && <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-pink-500/10 text-pink-600 border border-pink-500/20"><Instagram size={10} />IG</span>}
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold border capitalize ${
                        selectedCampaign.status === 'active'
                          ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                      }`}>{selectedCampaign.status}</span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedCampaign(null)}
                  className="text-muted-foreground hover:text-foreground p-1 rounded-md hover:bg-muted transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Description */}
              <div className="space-y-1">
                <span className="text-xs font-semibold text-foreground uppercase tracking-wide">Guidelines & Instructions</span>
                <p className="text-xs text-muted-foreground whitespace-pre-line bg-muted/30 p-3 rounded-lg leading-relaxed">
                  {selectedCampaign.description || 'No special instructions provided.'}
                </p>
              </div>

              {/* Clips Available */}
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-foreground uppercase tracking-wide">Clips Available</span>
                <div className="flex flex-wrap gap-2">
                  {isReadyToPost ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-xs font-semibold text-blue-600 dark:text-blue-400">
                      <Film size={13} /> Unlimited (Ready to Post)
                    </div>
                  ) : (
                    <>
                      {hasYt && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-xs font-semibold text-red-600 dark:text-red-400">
                          <Youtube size={13} /> {selectedCampaign.ytClips ?? 0} YouTube Clips Ready
                        </div>
                      )}
                      {hasIg && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-pink-500/10 border border-pink-500/20 text-xs font-semibold text-pink-600 dark:text-pink-400">
                          <Instagram size={13} /> {selectedCampaign.igClips ?? 0} Instagram Clips Ready
                        </div>
                      )}
                      {!hasYt && !hasIg && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-xs font-semibold text-blue-600 dark:text-blue-400">
                          <Film size={13} /> {selectedCampaign.availableClips ?? 0} Clips Ready
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Key Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(() => {
                  const modalGoalViews = Number(selectedCampaign.minViews || yt.minViews || ig.minViews || 0)
                  return modalGoalViews > 0 ? (
                    <div className="p-2.5 bg-purple-500/10 border border-purple-500/20 rounded-lg text-xs flex items-center gap-2 text-purple-700 dark:text-purple-300">
                      <Eye size={15} />
                      <div>
                        <span className="font-bold">Goal: {modalGoalViews.toLocaleString()} views</span>
                        <p className="text-[10px] opacity-80">Threshold for submission</p>
                      </div>
                    </div>
                  ) : null
                })()}

                {Number(selectedCampaign.config?.dailyPostLimit) > 0 && (
                  <div className="p-2.5 bg-cyan-500/10 border border-cyan-500/20 rounded-lg text-xs flex items-center gap-2 text-cyan-700 dark:text-cyan-300">
                    <Upload size={15} />
                    <div>
                      <span className="font-bold">Daily Post Limit: {selectedCampaign.config.dailyPostLimit}</span>
                      <p className="text-[10px] opacity-80">Max uploads per channel/day</p>
                    </div>
                  </div>
                )}

                {selectedCampaign.config?.whopChannelName && (
                  <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-xs flex items-center gap-2 text-emerald-700 dark:text-emerald-300 col-span-full">
                    <Radio size={15} />
                    <div>
                      <span className="font-bold">Whop Channel: {selectedCampaign.config.whopChannelName}</span>
                      <p className="text-[10px] opacity-80">Official Discord / Whop channel</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Platform CPM & Mention */}
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-foreground uppercase tracking-wide">Platform Details</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {hasYt && (
                    <div className="p-2.5 bg-red-500/10 border border-red-500/20 rounded-lg text-xs space-y-1">
                      <div className="flex items-center gap-1 font-bold text-red-600 dark:text-red-400">
                        <Youtube size={13} /> YouTube
                      </div>
                      {yt.cpm && <p className="text-muted-foreground">CPM: <span className="font-semibold text-foreground">{String(yt.cpm).startsWith('$') ? yt.cpm : `$${yt.cpm}`}</span></p>}
                      {yt.mention && <p className="text-muted-foreground">Mention: <span className="font-semibold text-foreground">{yt.mention}</span></p>}
                      {yt.minViews ? <p className="text-muted-foreground">Min Views: <span className="font-semibold text-foreground">{Number(yt.minViews).toLocaleString()}</span></p> : null}
                    </div>
                  )}
                  {hasIg && (
                    <div className="p-2.5 bg-pink-500/10 border border-pink-500/20 rounded-lg text-xs space-y-1">
                      <div className="flex items-center gap-1 font-bold text-pink-600 dark:text-pink-400">
                        <Instagram size={13} /> Instagram
                      </div>
                      {ig.cpm && <p className="text-muted-foreground">CPM: <span className="font-semibold text-foreground">{String(ig.cpm).startsWith('$') ? ig.cpm : `$${ig.cpm}`}</span></p>}
                      {ig.mention && <p className="text-muted-foreground">Mention: <span className="font-semibold text-foreground">{ig.mention}</span></p>}
                      {ig.minViews ? <p className="text-muted-foreground">Min Views: <span className="font-semibold text-foreground">{Number(ig.minViews).toLocaleString()}</span></p> : null}
                    </div>
                  )}
                </div>
              </div>

              {/* Admin Guide Links */}
              {selectedCampaign.config?.adminGuideLinks && (
                <div className="space-y-1.5 p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg text-xs">
                  <span className="font-bold text-blue-600 dark:text-blue-400 block">Campaign Guide Documents</span>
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

              {/* Modal Footer */}
              <div className="flex gap-2 justify-end pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setSelectedCampaign(null)}
                  className="px-4 py-2 border border-border rounded-lg text-xs font-semibold hover:bg-muted transition-colors"
                >
                  Close
                </button>
                <Link
                  href={`/run-automation?campaignId=${selectedCampaign.id}`}
                  className="inline-flex items-center gap-1 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors"
                >
                  <Zap size={13} /> Run Automation
                </Link>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
