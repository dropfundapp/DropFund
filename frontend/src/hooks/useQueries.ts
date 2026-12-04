// Fetch donations made by the connected user (by wallet address)
export function useGetUserDonations(walletAddress: string | null) {
  return useQuery<Donation[]>({
    queryKey: ['userDonations', walletAddress],
    queryFn: async () => {
      if (!walletAddress) return [];
      try {
        return await api.donationsByWallet(walletAddress);
      } catch (error: any) {
        console.error('❌ Error fetching user donations:', error);
        toast.error('Failed to load your donations');
        return [];
      }
    },
    enabled: !!walletAddress,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    retry: 2,
  });
}
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Campaign, CampaignComment, Donation, DiscoveryItem, UserProfile, CampaignSummary } from '../types';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { usePrivyAuth } from '../components/PrivyAuthProvider';
import { ApiRequestError } from '@/lib/api';
import type { CampaignCategory } from '@/lib/campaignCategories';

export function useGetCallerUserProfile() {
  // Profile fetching logic will be refactored for auto-creation. Placeholder for now.
  return { data: null, isLoading: false, isFetched: false };
}

export function useSaveCallerUserProfile() {
  const { getAccessToken } = usePrivyAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (profile: UserProfile) => {
      const token = await getAccessToken();
      if (!token) throw new Error('Authentication required');
      try {
        console.log('=== Saving user profile ===');
        await api.saveProfile(profile, null, token);
        console.log('✓ User profile saved successfully');
      } catch (error) {
        console.error('❌ Error saving user profile:', error);
        throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['currentUserProfile'] });
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
    },
    onError: (error: any) => {
      console.error('Failed to save profile:', error);
      toast.error('Failed to save profile. Please try again.');
    },
  });
}

// CRITICAL: Public query - campaigns are visible to everyone without authentication
// This ensures all active campaigns load immediately on the home page with robust error handling
export function useGetCampaigns() {
  return useQuery<CampaignSummary[]>({
    queryKey: ['campaigns'],
    queryFn: async (): Promise<CampaignSummary[]> => {
      try {
        return await api.campaigns();
      } catch (error: any) {
        console.error('❌ Error fetching campaigns:', error);
        console.warn('Failed to load campaigns:', error);
        throw error;
      }
    },
    enabled: true,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    retry: 1,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
  });
}

export function useGetCampaign(campaignId: string) {
  return useQuery<Campaign | null>({
    queryKey: ['campaign', campaignId],
    queryFn: async () => {
      try {
        console.log('=== Fetching campaign:', campaignId, '===');
        return await api.campaign(campaignId);
      } catch (error: any) {
        console.error('❌ Error fetching campaign:', error);
        throw error;
      }
    },
    enabled: !!campaignId,
    staleTime: 0,
    gcTime: 5 * 60_000,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    retry: 2,
  });
}

export function useGetCampaignsByCreator(creatorWalletAddress: string | null) {
  return useQuery<Campaign[]>({
    queryKey: ['myCampaigns', creatorWalletAddress],
    queryFn: async () => {
      if (!creatorWalletAddress) return [];
      try {
        console.log('=== Fetching campaigns by creator:', creatorWalletAddress, '===');
        const campaigns = await api.campaignsByCreator(creatorWalletAddress);
        console.log('✓ Fetched user campaigns:', campaigns.length);
        return campaigns;
      } catch (error: any) {
        console.error('❌ Error fetching user campaigns:', error);
        throw error;
      }
    },
    enabled: !!creatorWalletAddress,
    staleTime: 0,
    refetchOnMount: false,
    gcTime: 0,
    retry: 2,
  });
}

export function useGetDonationsByCreator(creatorWalletAddress: string | null) {
  return useQuery<Donation[]>({
    queryKey: ['creatorDonations', creatorWalletAddress],
    queryFn: async () => creatorWalletAddress ? api.donationsByCreator(creatorWalletAddress) : [],
    enabled: !!creatorWalletAddress,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    retry: 2,
  });
}

export function useGetDonationsByCampaign(campaignId: string, options?: { refetchOnMount?: boolean; refetchOnWindowFocus?: boolean }) {
  return useQuery<Donation[]>({
    queryKey: ['donations', campaignId],
    queryFn: async () => {
      try {
        return await api.donationsByCampaign(campaignId);
      } catch (error: any) {
        console.error('❌ Error fetching donations:', error);
        throw error;
      }
    },
    enabled: !!campaignId,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    refetchOnMount: options?.refetchOnMount ?? true,
    refetchOnWindowFocus: options?.refetchOnWindowFocus ?? false,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    retry: 2,
  });
}

export function useGetCampaignComments(campaignId: string) {
  return useQuery<CampaignComment[]>({
    queryKey: ['campaignComments', campaignId],
    queryFn: () => api.commentsByCampaign(campaignId),
    enabled: !!campaignId,
    staleTime: 15_000,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: 2,
  });
}

export function useGetDiscoveryFeed() {
  return useQuery<DiscoveryItem[]>({
    queryKey: ['discoveryFeed'],
    queryFn: api.discoveryFeed,
    staleTime: 60_000,
    retry: 2,
  });
}

export function useAddCampaignComment() {
  const { getAccessToken } = usePrivyAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: { campaignId: string; authorWalletAddress: string; body: string }) => {
      const token = await getAccessToken();
      if (!token) throw new Error('Authentication required');
      return api.addComment(params, token);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['campaignComments', variables.campaignId] });
    },
  });
}

export function useCreateCampaign() {
  const { getAccessToken } = usePrivyAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      title: string;
      description: string;
      category: CampaignCategory;
      goal: bigint;
      duration: bigint;
      imageUrl: string;
      thumbnailUrl: string;
      creatorWalletAddress: string;
      websiteUrl?: string | null;
      twitterUrl?: string | null;
      telegramUrl?: string | null;
    }) => {
      const token = await getAccessToken();
      if (!token) throw new Error('Authentication required');
      // Validate Solana wallet address format (base58, 32-44 chars)
      const base58Regex = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
      if (!base58Regex.test(params.creatorWalletAddress)) {
        throw new Error('Invalid Solana wallet address: Non-base58 character or invalid length');
      }
      try {
        const result = await api.createCampaign({ ...params, goal: params.goal.toString(), duration: params.duration.toString() }, token);
        return result.id;
      } catch (error: any) {
        throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      queryClient.invalidateQueries({ queryKey: ['campaignSummaries'] });
      queryClient.invalidateQueries({ queryKey: ['myCampaigns'] });
      queryClient.invalidateQueries({ queryKey: ['creatorDonations'] });
      console.log('Campaign created, invalidating all campaign queries');
    },
    onError: (error: any) => {
      console.error('Failed to create campaign:', error);
      if (error.message?.includes('Non-base58') || error.message?.includes('Invalid Solana')) {
        toast.error('Invalid embedded wallet address. Please sign in again.');
      } else {
        toast.error('Failed to create campaign. Please try again.');
      }
    },
  });
}

export function useAddDonation() {
  const { getAccessToken } = usePrivyAuth();
  const queryClient = useQueryClient();

  return useMutation({
    retry: (attempt, error) => error instanceof ApiRequestError && error.status === 202 && attempt < 12,
    retryDelay: (attempt) => Math.min(1_000 * 2 ** attempt, 8_000),
    mutationFn: async (params: {
      mainTransactionSignature: string;
      feeTransactionSignature: string;
      amount: bigint;
      feeAmount: bigint;
      message?: string;
      campaignId: string;
      donorWalletAddress: string;
    }): Promise<{ ok: true; donorName: string; donorImage: string | null }> => {
      const token = await getAccessToken();
      if (!token) throw new Error('Authentication required');
      try {
        const result = await api.addDonation({ ...params, amount: params.amount.toString(), feeAmount: params.feeAmount.toString() }, token);
        console.log('Donation recorded in backend:', params);
        return result;
      } catch (error: any) {
        throw error;
      }
    },
    onSuccess: async (result, variables) => {
      await queryClient.cancelQueries({ queryKey: ['donations', variables.campaignId] });
      queryClient.setQueryData(['donations', variables.campaignId], (current: Donation[] | undefined) => {
        const existing = current || [];
        if (existing.some((donation) => donation.mainTransactionSignature === variables.mainTransactionSignature)) {
          return existing;
        }

        return [{
          mainTransactionSignature: variables.mainTransactionSignature,
          feeTransactionSignature: variables.feeTransactionSignature,
          amount: variables.amount,
          feeAmount: variables.feeAmount,
          message: variables.message?.trim() || null,
          campaignId: variables.campaignId,
          donorWalletAddress: variables.donorWalletAddress,
          donorName: result?.donorName || 'Dropfund supporter',
          donorImage: result?.donorImage || null,
          timestamp: BigInt(Date.now() * 1_000_000),
        }, ...existing];
      });
      queryClient.invalidateQueries({ queryKey: ['donations', variables.campaignId], refetchType: 'active' });
      queryClient.invalidateQueries({ queryKey: ['campaign', variables.campaignId] });
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      queryClient.invalidateQueries({ queryKey: ['userDonations', variables.donorWalletAddress] });
      queryClient.invalidateQueries({ queryKey: ['myCampaigns'] });
      console.log('Donation recorded and campaign queries refreshed');
    },
  });
}
