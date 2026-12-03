import { Link } from '@tanstack/react-router';
import { Portal as HoverCardPortal } from '@radix-ui/react-hover-card';
import { BadgeCheck, Bookmark, Rocket, Send } from 'lucide-react';
import { useState } from 'react';
import type { Campaign, CampaignComment, Donation } from '@/types';
import { formatUsdc } from '@/lib/utils';
import { useAddCampaignComment, useGetCampaign, useGetCampaignComments, useGetCampaigns, useGetDiscoveryFeed } from '@/hooks/useQueries';
import { useWatchlist } from '@/hooks/useWatchlist';
import { Button } from '@/components/ui/button';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import CampaignCard from '@/components/CampaignCard';

interface CampaignActivityFeedProps {
  campaign: Campaign;
  donations: Donation[];
  donationsLoading: boolean;
  authenticated: boolean;
  walletAddress: string | null;
  onLogin: () => void;
  fillHeight?: boolean;
}

function displayTime(timestamp: bigint) {
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - Number(timestamp / 1_000_000n)) / 1_000));
  if (elapsedSeconds < 60) return 'now';
  if (elapsedSeconds < 60 * 60) return `${Math.floor(elapsedSeconds / 60)}m ago`;
  if (elapsedSeconds < 24 * 60 * 60) return `${Math.floor(elapsedSeconds / (60 * 60))}h ago`;
  if (elapsedSeconds < 7 * 24 * 60 * 60) return `${Math.floor(elapsedSeconds / (24 * 60 * 60))}d ago`;
  return `${Math.floor(elapsedSeconds / (7 * 24 * 60 * 60))}w ago`;
}

function displayDiscoveryTime(timestamp: bigint) {
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - Number(timestamp / 1_000_000n)) / 1_000));
  if (elapsedSeconds < 60) return 'now';
  if (elapsedSeconds < 60 * 60) return `${Math.floor(elapsedSeconds / 60)}m`;
  if (elapsedSeconds < 24 * 60 * 60) return `${Math.floor(elapsedSeconds / (60 * 60))}h`;
  if (elapsedSeconds < 7 * 24 * 60 * 60) return `${Math.floor(elapsedSeconds / (24 * 60 * 60))}d`;
  return `${Math.floor(elapsedSeconds / (7 * 24 * 60 * 60))}w`;
}

function getAvatarColor(identity: string) {
  const colors = ['#4b54ff', '#e05d8f', '#e08b3e', '#36a269', '#8b62d9', '#2d9cdb'];
  const seed = identity.split('').reduce((total, character) => total + character.charCodeAt(0), 0);
  return colors[seed % colors.length];
}

function linkifyText(text: string) {
  return text.split(/(https:\/\/[^\s<>"']+)/g).map((part, index) => {
    if (!/^https:\/\//.test(part)) return part;
    return <a key={`${part}-${index}`} href={part} target="_blank" rel="noopener noreferrer" className="text-[#4b54ff] underline underline-offset-2 hover:text-[#7880ff]">{part}</a>;
  });
}

export default function CampaignActivityFeed({ campaign, donations, donationsLoading, authenticated, walletAddress, onLogin, fillHeight = false }: CampaignActivityFeedProps) {
  const [tab, setTab] = useState<'campaign' | 'discovery' | 'watchlist'>('campaign');
  const [comment, setComment] = useState('');
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const commentsQuery = useGetCampaignComments(campaign.id);
  const discoveryQuery = useGetDiscoveryFeed();
  const { watchlist } = useWatchlist();
  const addComment = useAddCampaignComment();
  const isCreator = walletAddress === campaign.creatorWalletAddress;
  const isDonor = !!walletAddress && donations.some((donation) => donation.donorWalletAddress === walletAddress);
  const canComment = isCreator || isDonor;

  const postComment = async () => {
    if (!walletAddress) {
      onLogin();
      return;
    }
    const body = comment.trim();
    if (!body) return;
    try {
      await addComment.mutateAsync({ campaignId: campaign.id, authorWalletAddress: walletAddress, body });
      setComment('');
    } catch (error) {
      console.error('Failed to add campaign comment:', error);
    }
  };

  const campaignItems = [
    ...donations.map((donation) => ({ type: 'donation' as const, timestamp: donation.timestamp, donation })),
    ...(commentsQuery.data || []).map((campaignComment) => ({ type: 'comment' as const, timestamp: campaignComment.timestamp, comment: campaignComment })),
  ].sort((left, right) => Number(right.timestamp - left.timestamp));

  return (
    <section className={fillHeight ? 'flex h-full min-h-0 flex-col overflow-hidden rounded-lg border-[1px] !border-[#181819]' : 'overflow-hidden rounded-lg border-[1px] !border-[#181819]'}>
      <div className="flex items-center gap-1 bg-[#181819] px-3">
        <button type="button" onClick={() => setTab('watchlist')} aria-label="Watchlist" className={`flex h-10 items-center px-3 ${tab === 'watchlist' ? 'text-white' : 'text-white/45 hover:text-white'}`}>
          <Bookmark className={`h-4 w-4 ${tab === 'watchlist' ? 'fill-current' : ''}`} />
        </button>
        <button type="button" onClick={() => setTab('campaign')} className={`flex h-10 items-center px-3 text-sm font-medium ${tab === 'campaign' ? 'text-white' : 'text-white/45 hover:text-white'}`}>
          Campaign feed
        </button>
        <button type="button" onClick={() => setTab('discovery')} className={`flex h-10 items-center px-3 text-sm font-medium ${tab === 'discovery' ? 'text-white' : 'text-white/45 hover:text-white'}`}>
          Discover
        </button>
      </div>

      <div className={`px-3 pt-3 ${fillHeight ? 'flex min-h-0 flex-1 flex-col' : ''}`}>
        {tab === 'campaign' ? (
        <>
          {canComment ? (
            <div className="mb-4 flex h-12 items-center gap-2 rounded-full border border-[#3a3d43] bg-[#181819] py-0 pl-4 pr-2 transition-colors focus-within:border-[#4b54ff]">
              <textarea
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                maxLength={500}
                rows={1}
                placeholder={isCreator ? 'Write an update...' : 'Write a message...'}
                className="min-w-0 flex-1 resize-none bg-transparent py-3 text-sm leading-5 text-white outline-none placeholder:text-white/50"
              />
              {comment.trim() ? <Button type="button" size="icon" aria-label="Post comment" className="dropfund-success-check h-9 w-9 shrink-0 rounded-full bg-[#4b54ff] text-white hover:bg-[#4149e6]" disabled={addComment.isPending} onClick={postComment}>
                <Send className="h-4 w-4" />
              </Button> : null}
            </div>
          ) : authenticated ? <p className="mb-4 text-sm text-white/45">Fund this campaign to join the conversation.</p> : null}
          {donationsLoading || (commentsQuery.isLoading && !commentsQuery.data) ? <p className="py-8 text-center text-sm text-white/45">Loading activity...</p> : campaignItems.length ? (
          <div className={fillHeight ? 'min-h-0 flex-1 space-y-5 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.3)_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/30 hover:[&::-webkit-scrollbar-thumb]:bg-white/50' : 'max-h-[24rem] space-y-5 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.3)_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/30 hover:[&::-webkit-scrollbar-thumb]:bg-white/50'}>
            {campaignItems.map((item) => item.type === 'donation' ? (
              <DonationItem key={item.donation.mainTransactionSignature} donation={item.donation} />
            ) : (
              <CommentItem key={`comment-${item.comment.id}`} comment={item.comment} />
            ))}
          </div>
          ) : <p className="py-8 text-center text-sm text-white/45">No activity yet. Be the first supporter.</p>}
        </>
        ) : tab === 'discovery' ? (
        discoveryQuery.isLoading && !discoveryQuery.data ? <p className="py-8 text-center text-sm text-white/45">Loading discovery...</p> : (
          <div className={fillHeight ? 'min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.3)_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/30 hover:[&::-webkit-scrollbar-thumb]:bg-white/50' : 'max-h-[24rem] overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.3)_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/30 hover:[&::-webkit-scrollbar-thumb]:bg-white/50'}>
            {(discoveryQuery.data || []).filter((item) => item.campaignId !== campaign.id).map((item) => (
              <HoverCard key={item.id} open={previewItemId === item.id} onOpenChange={(open) => {
                if (open && window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches) {
                  setPreviewItemId(item.id);
                } else if (!open) {
                  setPreviewItemId((current) => current === item.id ? null : current);
                }
              }}>
              <HoverCardTrigger asChild>
              <Link to="/campaign/$campaignId" params={{ campaignId: item.campaignId }} className="block rounded-lg px-3 py-3 transition-colors hover:bg-[#181819]">
                <div className="flex min-w-0 items-center">
                  <div className="mr-2 h-8 w-8 shrink-0 overflow-hidden rounded-full border border-white/10 bg-[#282b30]">
                    {item.actorImage ? <img src={item.actorImage} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center text-xs font-bold text-black" style={{ backgroundColor: item.actorWalletAddress ? getAvatarColor(item.actorWalletAddress) : '#282b30' }}>{item.actorName.slice(0, 1).toUpperCase()}</span>}
                  </div>
                  <div className="flex min-w-0 flex-1 items-center">
                    <p className="truncate text-[15px] font-semibold leading-5 text-white">{item.actorName}</p>
                    <span className={`ml-2 shrink-0 rounded px-1.5 py-0.5 text-xs font-bold ${item.type === 'donation' ? 'bg-[#58d16e]/15 text-[#58d16e]' : 'bg-[#4b54ff]/15 text-[#9aa0ff]'}`}>
                      {item.type === 'donation' ? 'Funded' : 'Launched'}
                    </span>
                    {item.type === 'donation' && item.amount !== undefined ? (
                      <span className="ml-2 shrink-0 text-sm font-semibold text-white/80">${formatUsdc(Number(item.amount) / 1_000_000)}</span>
                    ) : null}
                    <span className="ml-auto shrink-0 pl-3 text-xs text-white/35">{displayDiscoveryTime(item.timestamp)}</span>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-3 pl-10">
                  <div className="h-8 w-8 shrink-0 overflow-hidden rounded-md border border-white/10 bg-[#282b30]">
                    {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center"><Rocket className="h-5 w-5 text-[#58d16e]" /></div>}
                  </div>
                  <p className="flex min-w-0 items-center gap-1 text-sm leading-5 text-white/75">
                    <span className="truncate font-medium text-white/80">{item.campaignTitle}</span>
                  </p>
                </div>
              </Link>
              </HoverCardTrigger>
              <HoverCardPortal>
                <HoverCardContent side="right" align="start" sideOffset={8} className="hidden max-h-[80vh] w-80 overflow-y-auto border-0 bg-transparent p-0 lg:block">
                  <DiscoveryCampaignPreview campaignId={item.campaignId} />
                </HoverCardContent>
              </HoverCardPortal>
              </HoverCard>
            ))}
          </div>
        )
        ) : (
        <WatchlistPanel watchlist={watchlist} fillHeight={fillHeight} />
        )}
      </div>
    </section>
  );
}

function WatchlistPanel({ watchlist, fillHeight }: { watchlist: string[]; fillHeight: boolean }) {
  const campaignsQuery = useGetCampaigns();
  const { toggleWatchlist } = useWatchlist();
  const [previewCampaignId, setPreviewCampaignId] = useState<string | null>(null);

  if (!watchlist.length) {
    return <p className="py-8 px-4 text-center text-sm text-white/45">Your watchlist is empty. Tap the bookmark icon on a campaign to add it here.</p>;
  }
  if (campaignsQuery.isLoading && !campaignsQuery.data) {
    return <p className="py-8 text-center text-sm text-white/45">Loading watchlist...</p>;
  }

  const campaignsById = new Map((campaignsQuery.data || []).map((item) => [item.id, item]));
  const items = watchlist.map((id) => campaignsById.get(id)).filter((item) => item !== undefined);

  if (!items.length) {
    return <p className="py-8 px-4 text-center text-sm text-white/45">Your watchlisted campaigns are no longer available.</p>;
  }

  return (
    <div className={fillHeight ? 'min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.3)_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/30 hover:[&::-webkit-scrollbar-thumb]:bg-white/50' : 'max-h-[24rem] overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.3)_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/30 hover:[&::-webkit-scrollbar-thumb]:bg-white/50'}>
      {items.map((item) => {
        const goalNumber = Number(item.goal);
        const raisedNumber = Number(item.totalRaised);
        const progress = goalNumber > 0 ? Math.min(100, (raisedNumber / goalNumber) * 100) : 0;
        return (
          <HoverCard key={item.id} open={previewCampaignId === item.id} onOpenChange={(open) => {
            if (open && window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches) {
              setPreviewCampaignId(item.id);
            } else if (!open) {
              setPreviewCampaignId((current) => current === item.id ? null : current);
            }
          }}>
          <HoverCardTrigger asChild>
          <Link to="/campaign/$campaignId" params={{ campaignId: item.id }} className="group flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-[#181819]">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-white/10 bg-[#282b30]">
              {item.thumbnailUrl?.[0] ? <img src={item.thumbnailUrl[0]} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center"><Rocket className="h-5 w-5 text-[#58d16e]" /></div>}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{item.title}</p>
              <p className="mt-0.5 text-xs"><span className="text-white">${formatUsdc(raisedNumber / 1_000_000)}</span><span className="text-white/45"> raised · </span><span className="text-[#58d16e]">{progress.toFixed(0)}%</span></p>
            </div>
            <button
              type="button"
              aria-label="Remove from watchlist"
              className="mr-1 shrink-0 text-[#eab308] opacity-0 transition-opacity hover:text-[#facc15] focus-visible:opacity-100 group-hover:opacity-100"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                toggleWatchlist(item.id);
              }}
            >
              <Bookmark className="h-4 w-4 fill-current" />
            </button>
          </Link>
          </HoverCardTrigger>
          <HoverCardPortal>
            <HoverCardContent side="right" align="start" sideOffset={8} className="hidden max-h-[80vh] w-80 overflow-y-auto border-0 bg-transparent p-0 lg:block">
              <DiscoveryCampaignPreview campaignId={item.id} />
            </HoverCardContent>
          </HoverCardPortal>
          </HoverCard>
        );
      })}
    </div>
  );
}

function DiscoveryCampaignPreview({ campaignId }: { campaignId: string }) {
  const { data: campaign, isLoading, isError } = useGetCampaign(campaignId);

  if (isLoading) return <div className="rounded-lg border border-border bg-popover p-4 text-sm text-muted-foreground">Loading campaign...</div>;
  if (isError) return <div className="rounded-lg border border-border bg-popover p-4 text-sm text-muted-foreground">Unable to load campaign.</div>;
  if (!campaign) return <div className="rounded-lg border border-border bg-popover p-4 text-sm text-muted-foreground">Campaign not found.</div>;
  return <CampaignCard campaign={campaign} />;
}

function DonationItem({ donation }: { donation: Donation }) {
  const donorName = donation.donorName || 'Dropfund supporter';
  const donorIdentity = donorName;

  return <article>
    <div className="flex items-center gap-3">
    <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-semibold text-black" style={{ backgroundColor: getAvatarColor(donation.donorWalletAddress) }}>
      {donation.donorImage ? <img src={donation.donorImage} alt="" className="h-full w-full object-cover" /> : donorIdentity.slice(0, 1).toUpperCase()}
    </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-white">{donorName}</p>
        <p className="mt-0.5 text-xs"><span className="rounded bg-[#58d16e]/20 px-1.5 py-0.5 font-semibold text-[#58d16e]">${formatUsdc(Number(donation.amount) / 1_000_000)}</span></p>
      </div>
      <span className="shrink-0 text-xs text-white/40">{displayTime(donation.timestamp)}</span>
    </div>
    {donation.message ? <p className="ml-11 mt-3 inline-block max-w-[calc(100%-2.75rem)] break-words whitespace-pre-wrap rounded-lg bg-[#282b30] px-3 py-2 text-sm leading-5 text-white/75">{linkifyText(donation.message)}</p> : null}
  </article>;
}

function CommentItem({ comment }: { comment: CampaignComment }) {
  const authorIdentity = comment.authorName;

  return <article>
    <div className="flex items-center gap-3">
      <div className="relative h-8 w-8 shrink-0">
        <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full text-sm font-semibold text-black" style={{ backgroundColor: getAvatarColor(comment.authorWalletAddress) }}>
          {comment.authorImage ? <img src={comment.authorImage} alt="" className="h-full w-full object-cover" /> : authorIdentity.slice(0, 1).toUpperCase()}
        </div>
        {comment.authorXConnected ? <BadgeCheck className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 fill-[#4b54ff] text-black" aria-label="X account connected" /> : null}
      </div>
      <div className="min-w-0 flex flex-1 items-center gap-2"><p className="truncate text-sm font-semibold text-white">{comment.authorName}</p>{comment.isCreator ? <span className="rounded bg-[#4b54ff]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#aeb2ff]">Creator</span> : null}</div>
      <span className="shrink-0 text-xs text-white/40">{displayTime(comment.timestamp)}</span>
    </div>
    <p className="ml-11 mt-3 inline-block max-w-[calc(100%-2.75rem)] break-words whitespace-pre-wrap rounded-lg bg-[#282b30] px-3 py-2 text-sm leading-5 text-white/75">{linkifyText(comment.body)}</p>
  </article>;
}
