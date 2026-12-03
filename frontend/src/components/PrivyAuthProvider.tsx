import { PrivyProvider, useLinkAccount, usePrivy, useWallets } from '@privy-io/react-auth';
import { defaultSolanaRpcsPlugin } from '@privy-io/react-auth/solana';
import { createContext, useContext, useEffect, type ReactNode } from 'react';

export interface LinkedXProfile {
  subject: string;
  handle: string;
  name: string;
  image: string | null;
}

interface PrivyAuthState {
  ready: boolean;
  authenticated: boolean;
  configured: boolean;
  login: () => void;
  logout: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
  hasLinkedXAccount: boolean;
  linkedXProfile: LinkedXProfile | null;
  linkXAccount: () => void;
  unlinkXAccount: () => Promise<void>;
  hasEmbeddedSolanaWallet: boolean;
  solanaAddress: string | null;
}

const PrivyAuthContext = createContext<PrivyAuthState>({
  ready: true,
  authenticated: false,
  configured: false,
  login: () => undefined,
  logout: async () => undefined,
  getAccessToken: async () => null,
  hasLinkedXAccount: false,
  linkedXProfile: null,
  linkXAccount: () => undefined,
  unlinkXAccount: async () => undefined,
  hasEmbeddedSolanaWallet: false,
  solanaAddress: null,
});

function PrivyAuthBridge({ children }: { children: ReactNode }) {
  const { ready, authenticated, login, logout, getAccessToken, unlinkTwitter, user } = usePrivy();
  const { linkTwitter } = useLinkAccount();
  const { wallets } = useWallets();
  const solanaWallet = wallets.find((wallet) => (wallet as any).type === 'solana' && ['privy', 'privy-v2'].includes((wallet as any).walletClientType))
    || wallets.find((wallet) => (wallet as any).type === 'solana');
  const linkedSolana = user?.linkedAccounts.find((account) => account.type === 'wallet' && account.chainType === 'solana' && ['privy', 'privy-v2'].includes((account as any).walletClientType)) as { address?: string } | undefined
    || user?.linkedAccounts.find((account) => account.type === 'wallet' && account.chainType === 'solana') as { address?: string } | undefined;
  const solanaAddress = solanaWallet?.address || linkedSolana?.address || null;
  const linkedXAccount = user?.linkedAccounts.find((account) => account.type === 'twitter_oauth') as { subject?: string; username?: string; name?: string; profilePictureUrl?: string } | undefined;
  const linkedXProfile = linkedXAccount?.subject && linkedXAccount.username && linkedXAccount.name ? {
    subject: linkedXAccount.subject,
    handle: linkedXAccount.username,
    name: linkedXAccount.name,
    image: linkedXAccount.profilePictureUrl || null,
  } : null;
  const unlinkXAccount = async () => {
    if (!linkedXAccount?.subject) return;
    await unlinkTwitter(linkedXAccount.subject);
  };

  return (
    <PrivyAuthContext.Provider value={{ ready, authenticated, configured: true, login, logout, getAccessToken, hasLinkedXAccount: !!linkedXProfile, linkedXProfile, linkXAccount: linkTwitter, unlinkXAccount, hasEmbeddedSolanaWallet: !!solanaAddress, solanaAddress }}>
      {children}
    </PrivyAuthContext.Provider>
  );
}

function PrivyLoginButtonTheme() {
  useEffect(() => {
    const applyTheme = () => {
      document.querySelectorAll<HTMLButtonElement>('#privy-modal-content .login-method-button').forEach((button) => {
        const label = button.textContent?.trim().toLowerCase();
        button.classList.toggle('dropfund-privy-google-login', label === 'google' || label === 'continue with google');
      });
      document.querySelectorAll<HTMLElement>('#privy-modal-content *').forEach((element) => {
        element.classList.toggle('dropfund-privy-recent-badge', element.textContent?.trim().toLowerCase() === 'recent');
      });
    };

    const observer = new MutationObserver(applyTheme);
    observer.observe(document.body, { childList: true, subtree: true });
    applyTheme();
    return () => observer.disconnect();
  }, []);

  return null;
}

export function usePrivyAuth() {
  return useContext(PrivyAuthContext);
}

export function PrivyAuthProvider({ children }: { children: ReactNode }) {
  const appId = import.meta.env.VITE_PRIVY_APP_ID;

  if (!appId) {
    return <PrivyAuthContext.Provider value={{ ready: true, authenticated: false, configured: false, login: () => undefined, logout: async () => undefined, getAccessToken: async () => null, hasLinkedXAccount: false, linkedXProfile: null, linkXAccount: () => undefined, unlinkXAccount: async () => undefined, hasEmbeddedSolanaWallet: false, solanaAddress: null }}>{children}</PrivyAuthContext.Provider>;
  }

  return (
    <PrivyProvider
      appId={appId}
      config={{
        plugins: [defaultSolanaRpcsPlugin()],
        loginMethods: ['google'],
        embeddedWallets: {
          solana: {
            createOnLogin: 'all-users',
          },
        },
        appearance: {
          walletChainType: 'solana-only',
          theme: '#111111',
          accentColor: '#58d16e',
          landingHeader: 'Welcome to Dropfund',
          loginMessage: 'Sign in to create campaigns and support causes on chain.',
        },
      }}
    >
      <PrivyLoginButtonTheme />
      <PrivyAuthBridge>{children}</PrivyAuthBridge>
    </PrivyProvider>
  );
}