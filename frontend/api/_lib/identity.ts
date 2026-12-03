export async function ensureUser(sql: any, privyDid: string, walletAddress: string) {
  await sql`
    insert into users (privy_did, solana_address, display_name)
    values (${privyDid}, ${walletAddress}, '')
    on conflict (privy_did) do update
    set solana_address = excluded.solana_address,
        updated_at = now()
  `;
}