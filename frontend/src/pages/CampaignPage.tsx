import { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { useParams } from '@tanstack/react-router';
import { useGetCampaign, useGetDonationsByCampaign } from '../hooks/useQueries';
import { usePrivyAuth } from '../components/PrivyAuthProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useSolanaDonation, type DonationFeeQuote } from '@/hooks/useSolanaDonation';
import { usePrivyBalances } from '@/hooks/usePrivyBalances';
import { useAddDonation } from '../hooks/useQueries';
import { ArrowLeft, BadgeCheck, Bookmark, Check, Clock, TrendingUp, Globe, Send, Share2, Copy, X, Flag } from 'lucide-react';
import { useWatchlist } from '@/hooks/useWatchlist';
import { api } from '@/lib/api';
import { ApiRequestError } from '@/lib/api';
import { formatUsdc } from '@/lib/utils';
import TransactionSuccessDialog from '@/components/TransactionSuccessDialog';
import CampaignActivityFeed from '@/components/CampaignActivityFeed';
import OdometerNumber from '@/components/OdometerNumber';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

function getFunnyName(address: string) {
  const adjectives = ['Cosmic', 'Tiny', 'Lucky', 'Chaotic', 'Turbo', 'Sneaky', 'Mighty', 'Bouncy'];
  const nouns = ['Byte', 'Pickle', 'Wizard', 'Noodle', 'Rocket', 'Mango', 'Legend', 'Comet'];
  const seed = address.split('').reduce((total, character) => total + character.charCodeAt(0), 0);
  return `${adjectives[seed % adjectives.length]} ${nouns[(seed * 7) % nouns.length]}`;
}

function getAvatarColor(address: string) {
  const colors = ['#4b54ff', '#e05d8f', '#e08b3e', '#36a269', '#8b62d9', '#2d9cdb'];
  const seed = address.split('').reduce((total, character) => total + character.charCodeAt(0), 0);
  return colors[seed % colors.length];
}

function getNameInitials(name: string) {
  return name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();
}

function FundingCardSkeleton() {
  return (
    <Card className="shrink-0">
      <CardContent className="space-y-4 p-4 lg:space-y-6">
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex h-7 items-center justify-between">
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-6 w-32" />
            </div>
            <Skeleton className="h-3 w-full rounded-full" />
            <div className="flex h-5 items-center justify-between">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-4 w-8" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 border-t pt-4">
            {[0, 1].map((item) => (
              <div key={item} className="space-y-1">
                <div className="flex h-5 items-center"><Skeleton className="h-4 w-20" /></div>
                <div className="flex h-7 items-center"><Skeleton className="h-6 w-16" /></div>
              </div>
            ))}
          </div>
        </div>
        <Skeleton className="h-[3.2rem] w-full" />
      </CardContent>
    </Card>
  );
}

function ActivityFeedSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border border-[#181819] lg:flex lg:h-full lg:min-h-0 lg:flex-col">
      <div className="flex h-10 shrink-0 items-center gap-1 bg-[#181819] px-3">
        <div className="px-3"><Skeleton className="h-4 w-4" /></div>
        <div className="px-3"><Skeleton className="h-4 w-24" /></div>
        <div className="px-3"><Skeleton className="h-4 w-16" /></div>
      </div>
      <div className="space-y-5 overflow-hidden px-3 pt-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <div className="flex h-5 items-center"><Skeleton className="h-4 w-28" /></div>
              <div className="mt-0.5 flex h-4 items-center"><Skeleton className="h-4 w-14" /></div>
            </div>
            <Skeleton className="h-3 w-10 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CampaignPage() {
  const { campaignId } = useParams({ from: '/campaign/$campaignId' });
  // Scroll to top on mount or when campaignId changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [campaignId]);
  const { data: campaign, isLoading: campaignLoading } = useGetCampaign(campaignId);
  const { data: donationsData, isLoading: donationsLoading } = useGetDonationsByCampaign(campaignId);
  const donations = donationsData || [];
  const { authenticated, solanaAddress, login, getAccessToken } = usePrivyAuth();
  const { usdcBalance } = usePrivyBalances();
  console.log('[CampaignPage] Rendered. Privy wallet ready:', authenticated && !!solanaAddress);
  const [donationAmount, setDonationAmount] = useState('');
  const [donationAmountOpen, setDonationAmountOpen] = useState(false);
  const [isDonating, setIsDonating] = useState(false);
  const [completedDonationAmount, setCompletedDonationAmount] = useState<number | null>(null);
  const [networkFee, setNetworkFee] = useState<number | null>(null);
  const [isEstimatingFee, setIsEstimatingFee] = useState(false);
  const [feeEstimateError, setFeeEstimateError] = useState<string | null>(null);
  const [feeQuote, setFeeQuote] = useState<DonationFeeQuote | null>(null);
  const [closingFeeQuote, setClosingFeeQuote] = useState<DonationFeeQuote | null>(null);
  const feeConfirmationRef = useRef<((confirmed: boolean) => void) | null>(null);
  const hasInitializedStatsRef = useRef(false);
  const statsAnimationRef = useRef<number | null>(null);
  const [donationSort, setDonationSort] = useState<'recent' | 'highest'>('recent');
  const [shareOpen, setShareOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [isReporting, setIsReporting] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [, forceProfileRefresh] = useState(0);
  const [animatedRaisedNumber, setAnimatedRaisedNumber] = useState(0);
  const [animatedProgressPercentage, setAnimatedProgressPercentage] = useState(0);
  const [animatedDonationCount, setAnimatedDonationCount] = useState(0);
  const { donate: donateUsdc, estimateFee, donationPhase } = useSolanaDonation();
  const { isWatchlisted, toggleWatchlist } = useWatchlist();
  const addDonation = useAddDonation();
  const goalNumber = campaign ? Number(campaign.goal) : 0;
  const raisedNumber = campaign ? donations.reduce((sum, d) => sum + Number(d.amount), 0) : 0;
  const progressPercentage = goalNumber > 0 ? (raisedNumber / goalNumber) * 100 : 0;
  const donationCount = donations.length;

  const sortedDonations = [...donations].sort((a, b) => {
    if (donationSort === 'highest') return Number(b.amount) - Number(a.amount);
    return Number(b.timestamp) - Number(a.timestamp);
  });

  useEffect(() => {
    const amount = Number(donationAmount);
    setNetworkFee(null);
    setFeeEstimateError(null);
    setIsEstimatingFee(false);
    if (!donationAmountOpen || !authenticated || !campaign || !Number.isFinite(amount) || amount < 2 || usdcBalance === null || amount > usdcBalance) {
      return;
    }

    setIsEstimatingFee(true);
    let cancelled = false;
    const timeout = window.setTimeout(() => {
      void estimateFee(amount, campaign.creatorWalletAddress, campaign.id)
        .then((fee) => {
          if (!cancelled) setNetworkFee(fee);
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            console.error('Donation fee estimate failed:', error);
            setFeeEstimateError('Unable to calculate the Dropfund fee. Please try again.');
          }
        })
        .finally(() => {
          if (!cancelled) setIsEstimatingFee(false);
        });
    }, 400);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [donationAmountOpen, authenticated, campaign, donationAmount, estimateFee, usdcBalance]);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    const refreshProfile = () => forceProfileRefresh((value) => value + 1);
    window.addEventListener('dropfund-profile-updated', refreshProfile);
    return () => window.removeEventListener('dropfund-profile-updated', refreshProfile);
  }, []);

  useEffect(() => {
    if (!hasInitializedStatsRef.current) {
      setAnimatedRaisedNumber(raisedNumber);
      setAnimatedProgressPercentage(progressPercentage);
      setAnimatedDonationCount(donationCount);
      hasInitializedStatsRef.current = true;
      return;
    }

    if (statsAnimationRef.current !== null) {
      window.cancelAnimationFrame(statsAnimationRef.current);
    }

    const startRaised = animatedRaisedNumber;
    const startProgress = animatedProgressPercentage;
    const startCount = animatedDonationCount;
    const targetRaised = raisedNumber;
    const targetProgress = progressPercentage;
    const targetCount = donationCount;
    if (startRaised === targetRaised && startProgress === targetProgress && startCount === targetCount) {
      return;
    }
    const durationMs = 700;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = Math.min((now - startTime) / durationMs, 1);
      const eased = 1 - Math.pow(1 - elapsed, 3);

      setAnimatedRaisedNumber(startRaised + (targetRaised - startRaised) * eased);
      setAnimatedProgressPercentage(startProgress + (targetProgress - startProgress) * eased);
      setAnimatedDonationCount(Math.round(startCount + (targetCount - startCount) * eased));

      if (elapsed < 1) {
        statsAnimationRef.current = window.requestAnimationFrame(tick);
      } else {
        setAnimatedRaisedNumber(targetRaised);
        setAnimatedProgressPercentage(targetProgress);
        setAnimatedDonationCount(targetCount);
        statsAnimationRef.current = null;
      }
    };

    statsAnimationRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (statsAnimationRef.current !== null) {
        window.cancelAnimationFrame(statsAnimationRef.current);
        statsAnimationRef.current = null;
      }
    };
  }, [raisedNumber, progressPercentage, donationCount, campaignId]);

  if (campaignLoading || campaign === undefined) {
    return (
      <div className="container pb-4" role="status" aria-label="Loading campaign" aria-busy="true">
        <div className="grid grid-cols-1 gap-y-8 lg:grid-cols-3 lg:gap-x-6" aria-hidden="true">
          <div className="lg:col-span-2 space-y-6">
            <Skeleton className="aspect-video w-full rounded-lg" />
            <div className="space-y-4">
              <div className="flex h-10 items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                  <div>
                    <div className="flex h-5 items-center"><Skeleton className="h-4 w-28" /></div>
                    <div className="mt-0.5 flex h-4 items-center"><Skeleton className="h-3 w-24" /></div>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  {[0, 1, 2].map((item) => <Skeleton key={item} className="h-8 w-8 rounded-full" />)}
                </div>
              </div>
              <Skeleton className="h-8 w-3/4" />
              <div className="space-y-2 py-1">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
            <div className="lg:hidden"><FundingCardSkeleton /></div>
            <div className="lg:hidden"><ActivityFeedSkeleton /></div>
          </div>
          <div className="sticky top-12 hidden h-[calc(100vh-5rem)] flex-col space-y-6 overflow-hidden lg:flex">
            <FundingCardSkeleton />
            <div className="min-h-0 flex-1"><ActivityFeedSkeleton /></div>
          </div>
        </div>
      </div>
    );
  }

  if (campaign === null) {
    return (
      <div className="container py-12">
        <div className="text-center">
          <h1 className="text-3xl font-bold mb-4">Campaign Not Found</h1>
          <p className="text-muted-foreground">The campaign you're looking for doesn't exist.</p>
        </div>
      </div>
    );
  }

  const isEnded = campaign.status === 'ended';
  const isFunded = campaign.status === 'funded';
  const isGoalReachedStatus = campaign.status === 'goal_reached';
  const disableDonate = isEnded || isFunded;
  const isCampaignCreator = authenticated && !!solanaAddress && solanaAddress === campaign.creatorWalletAddress;
  const creatorDisplayName = campaign.creatorDisplayName || getFunnyName(campaign.creatorWalletAddress);
  const creatorAvatarIdentity = creatorDisplayName;
  const donationValue = Number(donationAmount);
  const isBelowMinimumDonation = donationAmount !== '' && (!Number.isFinite(donationValue) || donationValue < 2);
  const hasInsufficientBalance = authenticated && usdcBalance !== null && donationValue > usdcBalance;
  const isGoalReachedAmount = raisedNumber >= goalNumber;

  const openDonationAmount = () => {
    if (disableDonate || isDonating || isCampaignCreator) return;
    if (!authenticated || !solanaAddress) {
      login();
      return;
    }
    setDonationAmount('');
    setDonationAmountOpen(true);
  };

  const handleDonateClick = async () => {
    let submittedSignature: string | null = null;
    try {
      if (disableDonate || isDonating) return;
      if (isCampaignCreator) {
        toast.error("You can't fund your own campaign.");
        return;
      }
      if (!authenticated || !solanaAddress) {
        login();
        return;
      }

      const amount = Number(donationAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        toast.error('Enter a valid USDC amount first.');
        return;
      }
      if (amount < 2) {
        toast.error('The minimum donation is 2 USDC.');
        return;
      }
      if (usdcBalance === null) {
        toast.error('Your USDC balance is unavailable. Please try again.');
        return;
      }
      if (amount > usdcBalance) {
        toast.error('Insufficient USDC balance.');
        return;
      }
      setIsDonating(true);
      const result = await donateUsdc(campaignId, amount, campaign.creatorWalletAddress, (quote) => new Promise((resolve) => {
        feeConfirmationRef.current = resolve;
        setDonationAmountOpen(false);
        setFeeQuote(quote);
      }));
      submittedSignature = result.signature;
      await addDonation.mutateAsync({
        mainTransactionSignature: result.signature,
        feeTransactionSignature: '',
        amount: result.amountUnits,
        feeAmount: result.feeUnits,
        campaignId,
        donorWalletAddress: solanaAddress,
      });
      setDonationAmountOpen(false);
      setDonationAmount('');
      setCompletedDonationAmount(result.amount);
    } catch (error: any) {
      console.error('Connection error:', error);
      if (error?.message?.includes('User rejected') || error?.message?.includes('User cancelled')) {
        console.log('User cancelled connection');
      } else if (error instanceof ApiRequestError && error.status === 202) {
        toast.error('Donation confirmation is taking longer than expected.', {
          description: 'Your transfer may still complete. Do not donate again; refresh this page shortly.',
        });
      } else if (submittedSignature) {
        toast.error('Donation was sent, but could not be recorded.', {
          description: `Do not donate again. Transaction: ${submittedSignature}. ${error?.message || 'Please contact support.'}`,
        });
      } else {
        toast.error('Failed to connect. Please try again.', {
          description: error?.message || 'Unknown error occurred',
        });
      }
    } finally {
      setIsDonating(false);
    }
  };

  const reportCampaign = async () => {
    if (!authenticated || !solanaAddress) {
      login();
      return;
    }
    setReportOpen(true);
  };

  const submitReport = async () => {
    const reason = reportReason.trim();
    if (!reason) {
      toast.error('Tell us why you are reporting this campaign.');
      return;
    }
    try {
      setIsReporting(true);
      const token = await getAccessToken();
      if (!token) throw new Error('Authentication required');
      await api.reportCampaign(campaignId, solanaAddress!, reason, token);
      toast.success('Report submitted for review.');
      setReportReason('');
      setReportOpen(false);
    } catch (error: any) {
      toast.error(error.message || 'Unable to submit report.');
    } finally {
      setIsReporting(false);
    }
  };

  const resolveFeeConfirmation = (confirmed: boolean) => {
    if (feeQuote) {
      setClosingFeeQuote(feeQuote);
      window.setTimeout(() => setClosingFeeQuote(null), 300);
    }
    feeConfirmationRef.current?.(confirmed);
    feeConfirmationRef.current = null;
    setFeeQuote(null);
  };

  const getTimeRemaining = () => {
    if (!campaign.endTimestamp || Number(campaign.endTimestamp) <= 0) {
      return campaign.status === 'funded' ? 'Funded' : 'Until funded';
    }
    const now = Date.now() * 1000000;
    const remaining = Number(campaign.endTimestamp) - now;
    if (remaining <= 0) return 'Campaign ended';
    const days = Math.floor(remaining / (24 * 60 * 60 * 1000000000));
    return `${days} days`;
  };

  const formatDate = (timestamp: bigint) => {
    const date = new Date(Number(timestamp) / 1000000);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  return (
    <div className="container pb-4">
      <div className="grid grid-cols-1 gap-y-8 lg:grid-cols-3 lg:gap-x-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="relative aspect-video overflow-hidden rounded-lg bg-muted">
            <img
              src={campaign.imageUrl || '/assets/generated/campaign-placeholder.dim_400x300.jpg'}
              alt={campaign.title}
              className="w-full h-full object-cover"
            />
            <div className="absolute top-3 right-3">
              {isFunded ? (
                <Badge className="backdrop-blur-sm bg-gray-600 text-white border-0">Funded</Badge>
              ) : isEnded ? (
                <Badge className="backdrop-blur-sm bg-gray-600 text-white border-0">Ended</Badge>
              ) : isGoalReachedStatus || isGoalReachedAmount ? (
                <Badge className="backdrop-blur-sm bg-[#58d16e] text-black border-0">Goal Reached</Badge>
              ) : (
                <Badge className="backdrop-blur-sm bg-[#58d16e] text-black border-0">Active</Badge>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-muted-foreground">
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Avatar className="h-10 w-10" style={{ backgroundColor: campaign.creatorWalletAddress ? getAvatarColor(campaign.creatorWalletAddress) : '#4b54ff' }}>
                      {campaign.creatorImage ? <img src={campaign.creatorImage} alt="" className="h-full w-full object-cover" /> : null}
                      <AvatarFallback className="bg-transparent text-sm font-bold text-black">
                        {campaign.creatorWalletAddress ? getNameInitials(creatorAvatarIdentity) : 'U'}
                      </AvatarFallback>
                    </Avatar>
                    {campaign.creatorXConnected ? <span className="group absolute -bottom-0.5 -right-0.5"><BadgeCheck className="h-4 w-4 fill-[#4b54ff] text-black" aria-label="Connected Twitter" /><span className="pointer-events-auto absolute left-0 top-full z-20 hidden w-64 rounded-xl border border-[#3a3d43] bg-[#181819] p-4 text-left text-white shadow-2xl group-hover:block sm:left-1/2 sm:-translate-x-1/2"><span className="flex items-center gap-3"><span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#282b30] text-base font-bold text-white">{campaign.creatorXImage ? <img src={campaign.creatorXImage} alt="" className="h-full w-full object-cover" /> : getNameInitials(campaign.creatorXName || campaign.creatorXHandle || 'X')}</span><span className="min-w-0"><span className="block truncate text-base font-semibold">{campaign.creatorXName || creatorDisplayName}</span><span className="mt-0.5 block truncate text-sm text-white/55">{campaign.creatorXHandle ? `@${campaign.creatorXHandle}` : 'Connected Twitter'}</span></span></span>{campaign.creatorXHandle ? <a href={`https://x.com/${campaign.creatorXHandle}`} target="_blank" rel="noreferrer" className="pointer-events-auto mt-4 flex h-9 items-center justify-center rounded-full bg-white text-sm font-semibold text-black hover:bg-white/90">View profile on X</a> : null}</span></span> : null}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-foreground">
                      {campaign.creatorWalletAddress ? creatorDisplayName : 'Unknown creator'}
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">{formatDate(campaign.createdAt)}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <button
                    type="button"
                    className={`inline-flex items-center justify-center h-8 w-8 rounded-full border border-border hover:bg-[#282b30] ${isWatchlisted(campaign.id) ? 'text-[#eab308]' : ''}`}
                    aria-label={isWatchlisted(campaign.id) ? 'Remove from watchlist' : 'Add to watchlist'}
                    onClick={() => {
                      const added = toggleWatchlist(campaign.id);
                      toast.success(added ? 'Added to your watchlist.' : 'Removed from your watchlist.');
                    }}
                  >
                    <Bookmark className={`h-4 w-4 ${isWatchlisted(campaign.id) ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center justify-center h-8 w-8 rounded-full border border-border hover:bg-[#282b30]"
                    aria-label="Share"
                    onClick={() => setShareOpen(true)}
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                  <button type="button" className="inline-flex items-center justify-center h-8 w-8 rounded-full border border-border hover:bg-[#282b30]" aria-label="Report campaign" onClick={reportCampaign}>
                    <Flag className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            <div>
              <h1 className="text-[2rem] leading-8 font-bold">{campaign.title}</h1>
            </div>

            <p className="text-base whitespace-pre-wrap break-words text-white/75">{campaign.description}</p>

            {((campaign.websiteUrl?.some((url) => url.trim().length > 0)) || 
              (campaign.twitterUrl?.some((url) => url.trim().length > 0)) || 
              (campaign.telegramUrl?.some((url) => url.trim().length > 0))) && (
              <div className="flex flex-wrap gap-3 pt-4">
                {campaign.websiteUrl?.some((url) => url.trim().length > 0) && (
                  <Button asChild variant="outline" size="sm" className="bg-[#282b30] border-[#282b30] hover:bg-[#282b30] text-[#7a8189] hover:text-white">
                    <a href={campaign.websiteUrl[0]} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2">
                      <Globe className="h-4 w-4" />
                      Website
                    </a>
                  </Button>
                )}
                {campaign.twitterUrl?.some((url) => url.trim().length > 0) && (
                  <Button asChild variant="outline" size="sm" className="bg-[#282b30] border-[#282b30] hover:bg-[#282b30] text-[#7a8189] hover:text-white">
                    <a href={campaign.twitterUrl[0]} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        aria-label="X"
                        fill="currentColor"
                      >
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                      </svg>
                      Twitter
                    </a>
                  </Button>
                )}
                {campaign.telegramUrl?.some((url) => url.trim().length > 0) && (
                  <Button asChild variant="outline" size="sm" className="bg-[#282b30] border-[#282b30] hover:bg-[#282b30] text-[#7a8189] hover:text-white">
                    <a href={campaign.telegramUrl[0]} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2">
                      <Send className="h-4 w-4" />
                      Telegram
                    </a>
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Mobile: Show funding card after description */}
          <div className="lg:hidden">
            <Card>
              <CardContent className="p-4 space-y-6">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Raised</span>
                      <span className="ml-auto inline-flex items-baseline justify-end whitespace-nowrap text-right text-lg font-bold"><span>$</span><OdometerNumber value={formatUsdc(raisedNumber / 1000000)} /><span className="ml-1">USDC</span></span>
                    </div>
                    <Progress value={animatedProgressPercentage} className="h-3 [&>div]:bg-[#58d16e]" />
                    <div className="flex justify-between text-sm text-muted-foreground">
                      <span>Goal: ${formatUsdc(goalNumber / 1000000)} USDC</span>
                      <span className="font-semibold" style={{ color: '#58d16e' }}>{animatedProgressPercentage.toFixed(0)}%</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                    <div className="space-y-1">
                      <div className="text-sm text-muted-foreground">Donations</div>
                      <div className="text-lg font-semibold"><OdometerNumber value={String(donationCount)} /></div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm text-muted-foreground">Time Left</div>
                      <div className="text-lg font-semibold">{getTimeRemaining()}</div>
                    </div>
                  </div>

                  <div className="relative">
                    <Button
                      className="h-[3.2rem] w-full text-lg font-semibold"
                      size="lg"
                      disabled={disableDonate || isDonating || isCampaignCreator}
                      onClick={openDonationAmount}
                    >
                      {disableDonate
                        ? 'Campaign Ended'
                        : isCampaignCreator
                          ? "Creators can't fund"
                        : !authenticated || !solanaAddress
                          ? 'Login to Donate'
                          : isGoalReachedStatus || isGoalReachedAmount
                            ? 'Goal Reached (Still Accepting)'
                            : isDonating
                              ? donationPhase === 'preparing'
                                ? 'Preparing...'
                                : donationPhase === 'awaiting_signature'
                                  ? 'Confirm in wallet...'
                                  : donationPhase === 'submitting'
                                    ? 'Sending...'
                                    : 'Confirming...'
                              : 'Fund It'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Donation history (mobile/tablet) */}
          <div className="lg:hidden">
            <CampaignActivityFeed
              campaign={campaign}
              donations={donations}
              donationsLoading={donationsLoading}
              authenticated={authenticated}
              walletAddress={solanaAddress}
              onLogin={login}
            />
          </div>
          <div className="hidden lg:hidden">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[1.2rem] font-bold">Donations</h2>
              <div className="flex items-center gap-2">
                <button
                  className={`flex items-center gap-1 px-2 py-1 rounded-full border text-xs ${donationSort === 'recent' ? 'bg-[#282b30] text-primary-foreground border-[#282b30]' : 'border-border text-muted-foreground'}`}
                  onClick={() => setDonationSort('recent')}
                  aria-label="Sort by most recent"
                >
                  <Clock className="h-3 w-3" />
                  Recent
                </button>
                <button
                  className={`flex items-center gap-1 px-2 py-1 rounded-full border text-xs ${donationSort === 'highest' ? 'bg-[#282b30] text-primary-foreground border-[#282b30]' : 'border-border text-muted-foreground'}`}
                  onClick={() => setDonationSort('highest')}
                  aria-label="Sort by highest donation"
                >
                  <TrendingUp className="h-3 w-3" />
                  Highest
                </button>
              </div>
            </div>
            {donationsLoading ? (
              <div className="space-y-3">
                {[...Array(3)].map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : sortedDonations && sortedDonations.length > 0 ? (
              <div className="space-y-3 max-h-[22rem] overflow-y-auto">
                {sortedDonations.map((donation) => (
                  <div
                    key={donation.mainTransactionSignature}
                    className="flex items-center justify-between p-4 rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar style={{ backgroundColor: donation.donorWalletAddress ? getAvatarColor(donation.donorWalletAddress) : '#4b54ff' }}>
                        <AvatarFallback className="bg-transparent text-sm font-bold text-black">
                          {donation.donorWalletAddress ? getNameInitials(donation.donorName) : 'AN'}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="font-medium text-sm flex items-center gap-1">
                          {donation.donorWalletAddress ? donation.donorName : 'Unknown donor'}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatDate(donation.timestamp)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                            <div className="font-bold">${formatUsdc(Number(donation.amount) / 1000000)} USDC</div>
                      <div className="text-xs text-muted-foreground">
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-8">No donations yet. Be the first!</p>
            )}
          </div>
        </div>

        {/* Desktop: Show funding card in sidebar */}
        <div className="hidden lg:flex sticky top-12 h-[calc(100vh-5rem)] flex-col space-y-6 overflow-hidden">
          <Card className="shrink-0">
            <CardContent className="p-4 space-y-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Raised</span>
                    <span className="ml-auto inline-flex items-baseline justify-end whitespace-nowrap text-right text-lg font-bold"><span>$</span><OdometerNumber value={formatUsdc(raisedNumber / 1000000)} /><span className="ml-1">USDC</span></span>
                  </div>
                  <Progress value={animatedProgressPercentage} className="h-3 [&>div]:bg-[#58d16e]" />
                  <div className="flex justify-between text-sm text-muted-foreground">
                    <span>Goal: ${formatUsdc(goalNumber / 1000000)} USDC</span>
                    <span className="font-semibold" style={{ color: '#58d16e' }}>{animatedProgressPercentage.toFixed(0)}%</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                    <div className="space-y-1">
                      <div className="text-sm text-muted-foreground">Donations</div>
                      <div className="text-lg font-semibold"><OdometerNumber value={String(donationCount)} /></div>
                    </div>
                  <div className="space-y-1">
                    <div className="text-sm text-muted-foreground">Time Left</div>
                    <div className="text-lg font-semibold">{getTimeRemaining()}</div>
                  </div>
                </div>

              </div>

              <div className="relative">
                  <Button
                    className="h-[3.2rem] w-full text-lg font-semibold"
                    size="lg"
                    disabled={disableDonate || isDonating || isCampaignCreator}
                    onClick={openDonationAmount}
                  >
                  {disableDonate
                    ? 'Campaign Ended'
                    : isCampaignCreator
                      ? "Creators can't fund"
                    : !authenticated || !solanaAddress
                      ? 'Login to Donate'
                      : isGoalReachedStatus || isGoalReachedAmount
                        ? 'Goal Reached (Still Accepting)'
                        : isDonating
                          ? donationPhase === 'preparing'
                            ? 'Preparing...'
                            : donationPhase === 'awaiting_signature'
                              ? 'Confirm in wallet...'
                              : donationPhase === 'submitting'
                                ? 'Sending...'
                                : 'Confirming...'
                          : 'Fund It'}
                  </Button>
              </div>
            </CardContent>
          </Card>

          <div className="min-h-0 flex-1">
            <CampaignActivityFeed
              campaign={campaign}
              donations={donations}
              donationsLoading={donationsLoading}
              authenticated={authenticated}
              walletAddress={solanaAddress}
              onLogin={login}
              fillHeight
            />
          </div>

          <Card className="hidden flex-1 min-h-0 overflow-hidden bg-transparent shadow-none border-0">
            <CardContent className="pt-0 pb-0 h-full flex flex-col overflow-hidden">
              <div className="flex items-center justify-between mb-4 shrink-0">
                <h2 className="text-[1.2rem] font-bold">Donations</h2>
                <div className="flex items-center gap-2">
                  <button
                    className={`flex items-center gap-1 px-2 py-1 rounded-full border text-xs ${donationSort === 'recent' ? 'bg-[#282b30] text-primary-foreground border-[#282b30]' : 'border-border text-muted-foreground'}`}
                    onClick={() => setDonationSort('recent')}
                    aria-label="Sort by most recent"
                  >
                    <Clock className="h-3 w-3" />
                    Recent
                  </button>
                  <button
                    className={`flex items-center gap-1 px-2 py-1 rounded-full border text-xs ${donationSort === 'highest' ? 'bg-[#282b30] text-primary-foreground border-[#282b30]' : 'border-border text-muted-foreground'}`}
                    onClick={() => setDonationSort('highest')}
                    aria-label="Sort by highest donation"
                  >
                    <TrendingUp className="h-3 w-3" />
                    Highest
                  </button>
              </div>
            </div>
              <div className="flex-1 overflow-y-auto max-h-[22rem] pb-0">
                {donationsLoading ? (
                  <div className="space-y-3">
                    {[...Array(3)].map((_, i) => (
                      <Skeleton key={i} className="h-16 w-full" />
                    ))}
                  </div>
                ) : sortedDonations && sortedDonations.length > 0 ? (
                <div className="space-y-3">
                  {sortedDonations.map((donation) => (
                      <div
                        key={donation.mainTransactionSignature}
                        className="flex items-center justify-between py-4 rounded-lg"
                      >
                        <div className="flex items-center gap-3">
                           <Avatar style={{ backgroundColor: donation.donorWalletAddress ? getAvatarColor(donation.donorWalletAddress) : '#4b54ff' }}>
                            <AvatarFallback className="bg-transparent text-sm font-bold text-black">
                              {donation.donorWalletAddress ? getNameInitials(donation.donorName) : 'AN'}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                        <div className="font-medium text-sm flex items-center gap-1">
                              {donation.donorWalletAddress ? donation.donorName : 'Unknown donor'}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {formatDate(donation.timestamp)}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold">${formatUsdc(Number(donation.amount) / 1000000)} USDC</div>
                          <div className="text-xs text-muted-foreground">
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-center text-muted-foreground py-8">No donations yet. Be the first!</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>


      {campaign && isMobile && ReactDOM.createPortal(
        <>
          <div
            className={`fixed inset-0 bg-black/50 transition-opacity duration-200 z-[9999] ${
              shareOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
            onClick={() => setShareOpen(false)}
          />
          <div
            className={`fixed inset-0 z-[10000] flex items-center justify-center p-3 transition-all duration-200 sm:p-6 ${
              shareOpen ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-2 pointer-events-none'
            }`}
            onClick={() => setShareOpen(false)}
          >
            <div
              className="w-full max-w-[440px] rounded-[24px] border border-[#282b30] bg-[#1d1e1f] p-5 text-left text-white shadow-2xl sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-label="Share campaign"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold tracking-tight">Share campaign</h2>
                <Button type="button" variant="ghost" size="icon" aria-label="Close share dialog" className="h-8 w-8 rounded-full text-white/70 hover:bg-white/10 hover:text-white" onClick={() => setShareOpen(false)}>
                  <X className="h-5 w-5" />
                </Button>
              </div>
              <div className="space-y-5">
                <div className="overflow-hidden rounded-2xl">
                  <div className="w-full aspect-video">
                    <img
                      src={campaign.imageUrl || '/assets/generated/campaign-placeholder.dim_400x300.jpg'}
                      alt={campaign.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-xl break-words">{campaign.title}</div>
                  <div className="text-base text-muted-foreground line-clamp-2">
                    {campaign.description || "Let's launch a campaign!"}
                  </div>
                </div>
                <div className="space-y-3">
                  <Button
                    type="button"
                    className="h-14 w-full justify-center rounded-2xl bg-[#4b54ff] text-lg font-semibold text-white hover:bg-[#4149e6]"
                    onClick={async () => {
                      try {
                        const url = `${window.location.origin}/share/campaign/${encodeURIComponent(campaignId)}`;
                        await navigator.clipboard.writeText(url);
                        setLinkCopied(true);
                        window.setTimeout(() => setLinkCopied(false), 2_000);
                        toast.success('Link copied');
                        setShareOpen(false);
                      } catch {
                        toast.error('Failed to copy link');
                      }
                    }}
                  >
                    {linkCopied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
                    Copy Link
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-14 w-full justify-center rounded-2xl bg-white text-lg font-semibold text-black hover:bg-white/85"
                    asChild
                  >
                    <a
                      href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                        `Check out this campaign: ${campaign.title}`
                      )}&url=${encodeURIComponent(`${window.location.origin}/share/campaign/${encodeURIComponent(campaignId)}`)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        className="h-4 w-4 mr-2"
                        aria-label="X"
                        fill="currentColor"
                      >
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                      </svg>
                      Share on X
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </>,
        document.body
      )}

      {campaign && !isMobile && (
        <Dialog open={shareOpen} onOpenChange={setShareOpen}>
          <DialogContent className="w-full max-w-[440px] rounded-[24px] border border-[#282b30] bg-[#1d1e1f] p-5 text-white shadow-2xl sm:p-6">
            <DialogHeader className="flex-row items-center justify-between space-y-0">
              <DialogTitle className="text-lg font-semibold tracking-tight">Share campaign</DialogTitle>
              <DialogDescription className="sr-only">
                Share this campaign via link or Twitter
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-5">
              <div className="overflow-hidden rounded-2xl">
                <div className="w-full aspect-video">
                  <img
                    src={campaign.imageUrl || '/assets/generated/campaign-placeholder.dim_400x300.jpg'}
                    alt={campaign.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="font-bold text-xl break-words">{campaign.title}</div>
                <div className="text-base text-muted-foreground line-clamp-2">
                  {campaign.description || "Let's launch a campaign!"}
                </div>
              </div>
              <div className="space-y-3">
                <Button
                  type="button"
                  className="h-14 w-full justify-center rounded-2xl bg-[#4b54ff] text-lg font-semibold text-white hover:bg-[#4149e6]"
                  onClick={async () => {
                    try {
                      const url = `${window.location.origin}/share/campaign/${encodeURIComponent(campaignId)}`;
                      await navigator.clipboard.writeText(url);
                      setLinkCopied(true);
                      window.setTimeout(() => setLinkCopied(false), 2_000);
                      toast.success('Link copied');
                    } catch {
                      toast.error('Failed to copy link');
                    }
                  }}
                >
                  {linkCopied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
                  Copy Link
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-14 w-full justify-center rounded-2xl bg-white text-lg font-semibold text-black hover:bg-white/85"
                  asChild
                >
                  <a
                    href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                      `Check out this campaign: ${campaign.title}`
                    )}&url=${encodeURIComponent(`${window.location.origin}/share/campaign/${encodeURIComponent(campaignId)}`)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      className="h-4 w-4 mr-2"
                      aria-label="X"
                      fill="currentColor"
                    >
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                    Share on X
                  </a>
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
      <Dialog open={reportOpen} onOpenChange={(open) => {
        setReportOpen(open);
        if (!open) setReportReason('');
      }}>
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-[440px] rounded-[24px] border border-[#282b30] bg-[#1d1e1f] p-5 text-white shadow-2xl sm:w-full sm:p-6">
          <DialogHeader className="mb-5 pr-10">
            <DialogTitle className="text-lg font-semibold tracking-tight">Report campaign</DialogTitle>
            <DialogDescription className="text-white/50">Tell us what concerns you about this campaign. Our team will review it.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <textarea
              value={reportReason}
              onChange={(event) => setReportReason(event.target.value)}
              placeholder="Describe the issue"
              maxLength={1000}
              rows={5}
              className="w-full resize-none rounded-xl border border-[#3a3d43] bg-[#282b30] p-3 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#4b54ff] focus:ring-1 focus:ring-[#4b54ff]"
            />
            <div className="flex items-center justify-between text-xs text-white/45"><span>Your report is private.</span><span>{reportReason.length}/1000</span></div>
            <div className="grid grid-cols-2 gap-3">
              <Button type="button" variant="secondary" className="h-12 rounded-xl bg-[#282b30] text-base font-semibold text-white hover:bg-[#34383e]" onClick={() => setReportOpen(false)} disabled={isReporting}>Cancel</Button>
              <Button type="button" className="h-12 rounded-xl bg-[#4b54ff] text-base font-semibold text-white hover:bg-[#4149e6]" onClick={submitReport} disabled={isReporting || !reportReason.trim()}>{isReporting ? 'Submitting...' : 'Submit report'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={donationAmountOpen} onOpenChange={(open) => {
        if (!isDonating) setDonationAmountOpen(open);
      }}>
        <DialogContent hideClose className="block max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[440px] overflow-y-auto rounded-[24px] border border-[#282b30] bg-[#1d1e1f] p-5 text-white shadow-2xl sm:p-6">
          <div className="mb-6 flex items-center justify-between">
            <Button type="button" variant="ghost" size="icon" aria-label="Back" disabled={isDonating} className="h-8 w-8 rounded-full text-white/70 hover:bg-white/10 hover:text-white" onClick={() => setDonationAmountOpen(false)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <DialogTitle className="text-lg font-semibold tracking-tight">Fund campaign</DialogTitle>
            <Button type="button" variant="ghost" size="icon" aria-label="Close donation dialog" disabled={isDonating} className="h-8 w-8 rounded-full text-white/70 hover:bg-white/10 hover:text-white" onClick={() => setDonationAmountOpen(false)}>
              <X className="h-5 w-5" />
            </Button>
          </div>
          <DialogDescription className="sr-only">Enter a USDC amount to fund {campaign.title}, then review your donation.</DialogDescription>
          <form onSubmit={(event) => {
            event.preventDefault();
            if (donationAmount && !isBelowMinimumDonation && !hasInsufficientBalance && usdcBalance !== null && !isDonating) {
              void handleDonateClick();
            }
          }}>
            <div className="flex items-center gap-3 rounded-[22px] bg-[#282b30] px-5 py-6">
              <span className="shrink-0 text-4xl leading-none text-white/45">$</span>
              <Input
                autoFocus
                inputMode="decimal"
                type="text"
                value={donationAmount}
                onChange={(event) => setDonationAmount(event.target.value)}
                placeholder="0"
                aria-label="Donation amount in USDC"
                aria-invalid={isBelowMinimumDonation || hasInsufficientBalance}
                disabled={isDonating}
                className="h-12 min-w-0 flex-1 border-0 bg-transparent px-0 !text-4xl font-semibold text-white placeholder:text-white/45 focus-visible:ring-0"
              />
              <span aria-live="polite" title={feeEstimateError || undefined} className={`max-w-[50%] shrink-0 text-right text-sm ${hasInsufficientBalance || isBelowMinimumDonation || feeEstimateError ? 'text-[#ff641f]' : 'text-white/55'}`}>
                {!donationAmount
                  ? usdcBalance === null ? 'Balance unavailable' : `$${(Math.floor(usdcBalance * 100) / 100).toFixed(2)} available`
                  : hasInsufficientBalance ? 'Insufficient balance'
                  : isBelowMinimumDonation ? 'Minimum amount $2'
                  : usdcBalance === null ? 'Balance unavailable'
                  : feeEstimateError ? 'Unable to calculate fee'
                  : networkFee !== null ? `$${networkFee.toFixed(2)} Dropfund fee`
                  : isEstimatingFee ? 'Calculating fee...'
                  : 'Fee unavailable'}
              </span>
            </div>
            <div className="mt-5 grid grid-cols-4 gap-2">
              {[10, 25, 50, 100].map((percentage) => (
                <Button key={percentage} type="button" variant="secondary" disabled={usdcBalance === null || isDonating} className="h-14 bg-[#131313] text-base font-semibold text-white hover:bg-[#282b30]" onClick={() => {
                  if (usdcBalance !== null) setDonationAmount((Math.floor(usdcBalance * percentage / 100 * 1_000_000) / 1_000_000).toFixed(6));
                }}>
                  {percentage === 100 ? 'Max' : `${percentage}%`}
                </Button>
              ))}
            </div>
            <Button type="submit" disabled={!donationAmount || isBelowMinimumDonation || hasInsufficientBalance || usdcBalance === null || isDonating || disableDonate || isCampaignCreator} className="mt-8 h-14 w-full rounded-2xl bg-[#4b54ff] text-lg font-semibold text-white hover:bg-[#4149e6] disabled:cursor-not-allowed disabled:bg-[#282b30] disabled:opacity-60">
              {isDonating ? 'Preparing...' : 'Continue'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={!!feeQuote} onOpenChange={(open) => {
        if (!open && feeQuote) resolveFeeConfirmation(false);
      }}>
        <DialogContent popOnClose className="dropfund-donation-confirmation w-full max-w-[440px] rounded-[24px] border border-[#282b30] bg-[#1d1e1f] p-5 text-white shadow-2xl sm:p-6">
          {(feeQuote || closingFeeQuote) && <>
            <DialogHeader className="mb-6 pr-10">
              <DialogTitle className="text-lg font-semibold tracking-tight">Confirm donation</DialogTitle>
              <DialogDescription className="text-white/50">Review your USDC transfer before confirming.</DialogDescription>
            </DialogHeader>
          {(feeQuote || closingFeeQuote) && campaign && (
            <div className="space-y-4">
              <div className="rounded-[22px] bg-[#282b30] p-5">
                <div className="flex items-center justify-between text-sm text-white/55"><span>You pay</span><span className="font-semibold text-white">${(feeQuote || closingFeeQuote)!.total.toFixed(6)} USDC</span></div>
                <div className="my-4 border-t border-white/10" />
                <div className="flex items-center justify-between text-sm text-white/55"><span>Campaign receives</span><span className="font-semibold text-white">${(feeQuote || closingFeeQuote)!.campaignAmount.toFixed(6)} USDC</span></div>
                <div className="mt-3 flex items-center justify-between text-sm text-white/55"><span>Dropfund fee</span><span>${(feeQuote || closingFeeQuote)!.fee.toFixed(2)} USDC</span></div>
              </div>
              <div className="text-sm text-white/55">Funding <span className="font-medium text-white">{campaign.title}</span></div>
              {feeQuote && <div className="grid grid-cols-2 gap-3">
                <Button type="button" variant="secondary" className="h-14 rounded-2xl bg-[#282b30] text-base font-semibold text-white hover:bg-[#34383e]" onClick={() => resolveFeeConfirmation(false)}>Cancel</Button>
                <Button type="button" className="h-14 rounded-2xl bg-[#4b54ff] text-base font-semibold text-white hover:bg-[#4149e6]" onClick={() => resolveFeeConfirmation(true)}>Confirm</Button>
              </div>}
            </div>
          )}
          </>}
        </DialogContent>
      </Dialog>
      {completedDonationAmount !== null && <TransactionSuccessDialog amount={completedDonationAmount} title="Donation sent!" variant="donation" onClose={() => setCompletedDonationAmount(null)} />}
    </div>
  );
}
