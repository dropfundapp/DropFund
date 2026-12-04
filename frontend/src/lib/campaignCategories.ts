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
