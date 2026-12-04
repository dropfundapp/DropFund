export const CAMPAIGN_CATEGORIES = [
  'Medical',
  'Health & Wellness',
  'Memorial',
  'Emergency',
  'Education',
  'Faith',
  'Animals',
  'Business',
  'Sports',
  'Wedding',
  'Environment',
  'Technology',
  'Creative Arts',
  'Community',
  'Personal',
  'Other',
] as const;

export type CampaignCategory = typeof CAMPAIGN_CATEGORIES[number];

const categoryColors: Record<string, string> = {
  'Medical': 'bg-[#282b30] text-green-500',
  'Memorial': 'bg-[#282b30] text-gray-200',
  'Emergency': 'bg-[#282b30] text-red-500',
  'Personal': 'bg-[#282b30] text-cyan-500',
  'Faith': 'bg-[#282b30] text-purple-500',
  'Animals': 'bg-[#282b30] text-amber-500',
  'Wedding': 'bg-[#282b30] text-pink-500',
  'Technology': 'bg-[#282b30] text-blue-500',
  'Health & Wellness': 'bg-[#282b30] text-green-500',
  'Education': 'bg-[#282b30] text-purple-500',
  'Creative Arts': 'bg-[#282b30] text-pink-500',
  'Community': 'bg-[#282b30] text-orange-500',
  'Environment': 'bg-[#282b30] text-emerald-500',
  'Business': 'bg-[#282b30] text-indigo-500',
  'Sports': 'bg-[#282b30] text-red-500',
};

export function getCategoryColor(category: string): string {
  return categoryColors[category] || 'bg-[#282b30] text-gray-200';
}

const categoryKeywords: Record<CampaignCategory, readonly string[]> = {
  Medical: ['medical', 'hospital', 'surgery', 'treatment'],
  'Health & Wellness': ['health', 'health & wellness', 'fitness', 'wellness', 'therapy', 'mental health'],
  Memorial: ['memorial', 'funeral', 'remembrance'],
  Emergency: ['emergency', 'disaster', 'relief', 'crisis'],
  Education: ['education', 'school', 'student', 'learning', 'course', 'training', 'scholarship'],
  Faith: ['faith', 'religion', 'religious', 'church'],
  Animals: ['animal', 'animals', 'pet', 'pets', 'veterinary'],
  Business: ['business', 'startup', 'entrepreneur', 'company', 'product', 'launch', 'venture'],
  Sports: ['sport', 'sports', 'team', 'athlete', 'game', 'tournament', 'competition'],
  Wedding: ['wedding', 'marriage', 'honeymoon'],
  Environment: ['environment', 'environmental', 'climate', 'green', 'sustainable', 'eco', 'planet', 'nature', 'renewable'],
  Technology: ['tech', 'app', 'software', 'ai', 'blockchain', 'crypto', 'web3', 'code', 'digital', 'technology'],
  'Creative Arts': ['art', 'music', 'film', 'creative', 'artist', 'album', 'movie', 'design', 'paint', 'arts'],
  Community: ['community', 'local', 'charity', 'nonprofit', 'non-profit', 'social', 'volunteer', 'help'],
  Personal: ['personal', 'living expenses', 'rent', 'bills'],
  Other: ['other', 'general'],
};

export function isCampaignCategory(value: unknown): value is CampaignCategory {
  return typeof value === 'string' && CAMPAIGN_CATEGORIES.some((category) => category === value);
}

export function getCategoryFromSearch(query: string): CampaignCategory | null {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return null;
  const exactCategory = CAMPAIGN_CATEGORIES.find((category) => category.toLowerCase() === normalized);
  if (exactCategory) return exactCategory;
  return CAMPAIGN_CATEGORIES.find((category) =>
    categoryKeywords[category].some((keyword) =>
      ` ${normalized} `.includes(` ${keyword} `) || keyword.startsWith(normalized)
    )
  ) || null;
}

export function matchesCampaignFilters(
  campaign: { title: string; category: string },
  searchQuery: string,
  selectedCategory: string,
): boolean {
  if (selectedCategory !== 'all' && campaign.category !== selectedCategory) return false;
  const query = searchQuery.trim().toLowerCase();
  if (!query) return true;
  const matchedCategory = selectedCategory === 'all' ? getCategoryFromSearch(query) : null;
  if (matchedCategory) return campaign.category === matchedCategory;
  return campaign.title.toLowerCase().includes(query) || campaign.category.toLowerCase().includes(query);
}
