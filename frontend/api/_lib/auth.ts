import { PrivyClient } from '@privy-io/server-auth';

let client: PrivyClient | null = null;

function getClient() {
  if (!client) {
    const appId = process.env.PRIVY_APP_ID;
    const appSecret = process.env.PRIVY_APP_SECRET;
    if (!appId || !appSecret) {
      throw new Response('Privy server credentials are not configured. Add PRIVY_APP_ID and PRIVY_APP_SECRET to the local Vercel environment.', { status: 503 });
    }
    client = new PrivyClient(appId, appSecret);
  }
  return client;
}

export interface LinkedXAccount {
  subject: string;
  handle: string;
  name: string;
  image: string | null;
}

export async function requirePrivyUser(request: Request) {
  const headers = request.headers as any;
  const authorization = typeof headers?.get === 'function'
    ? headers.get('authorization')
    : headers?.authorization;
  if (!authorization?.startsWith('Bearer ')) throw new Response('Unauthorized', { status: 401 });

  const client = getClient();
  try {
    const claims = await client.verifyAuthToken(authorization.slice(7));
    return claims.userId;
  } catch (error) {
    console.error('Privy access token verification failed:', error);
    throw new Response('Privy access token is invalid or expired. Please log in again.', { status: 401 });
  }
}

export async function requireWalletWithUser(request: Request, walletAddress: string) {
  const userId = await requirePrivyUser(request);
  let user;
  try {
    user = await getClient().getUser(userId);
  } catch (error) {
    console.error('Privy user lookup failed:', error);
    throw new Response('Unable to verify the Privy user wallet right now. Please try again shortly.', { status: 503 });
  }
  const ownsWallet = user.linkedAccounts.some((account: any) => account.type === 'wallet' && account.chainType === 'solana' && account.address === walletAddress);
  if (!ownsWallet) throw new Response('Wallet does not belong to the authenticated user', { status: 403 });
  return { privyDid: userId, user };
}

export async function requireWallet(request: Request, walletAddress: string) {
  const { privyDid } = await requireWalletWithUser(request, walletAddress);
  return privyDid;
}

export function getLinkedXAccount(user: any): LinkedXAccount | null {
  const account = user.linkedAccounts.find((linkedAccount: any) => linkedAccount.type === 'twitter_oauth') as any;
  if (!account?.subject || !account?.username || !account?.name) return null;
  return {
    subject: account.subject,
    handle: account.username,
    name: account.name,
    image: typeof account.profilePictureUrl === 'string' ? account.profilePictureUrl : null,
  };
}
