import { getDatabase } from './_lib/db.js';
import { getLinkedXAccount, requireWalletWithUser } from './_lib/auth.js';
import { ensureUser } from './_lib/identity.js';

function json(res: any, body: unknown, status = 200) {
  return res.status(status).setHeader('Content-Type', 'application/json').json(body);
}

async function syncXAccount(sql: any, privyDid: string, user: any) {
  const xAccount = getLinkedXAccount(user);
  const existing = await sql`select x_user_id from users where privy_did = ${privyDid} limit 1`;
  const isNewXLink = Boolean(xAccount && existing[0]?.x_user_id !== xAccount.subject);
  if (xAccount) {
    await sql`
      update users
        set display_name = case when ${isNewXLink} then ${xAccount.name} else display_name end,
          image_url = case when ${isNewXLink} then ${xAccount.image} else image_url end,
        x_user_id = ${xAccount.subject}, x_handle = ${xAccount.handle},
          x_display_name = ${xAccount.name}, x_image_url = ${xAccount.image},
          x_connected_at = coalesce(x_connected_at, now()), updated_at = now()
      where privy_did = ${privyDid}
    `;
  } else {
    await sql`
      update users
      set x_user_id = null, x_handle = null, x_display_name = null,
          x_image_url = null, x_connected_at = null, updated_at = now()
      where privy_did = ${privyDid}
    `;
  }
  return isNewXLink;
}

export default async function handler(req: any, res: any) {
  try {
    const sql = getDatabase();
    const walletAddress = String(req.query?.walletAddress || req.body?.walletAddress || '');
    if (!walletAddress) return json(res, { error: 'Wallet address is required' }, 400);
    const { privyDid, user } = await requireWalletWithUser(req, walletAddress);
    await ensureUser(sql, privyDid, walletAddress);
    const isNewXLink = await syncXAccount(sql, privyDid, user);
    if (req.method === 'GET') {
      const rows = await sql`
        select solana_address, display_name, image_url, x_handle, x_display_name, x_image_url, x_connected_at
        from users where privy_did = ${privyDid} limit 1
      `;
      const user = rows[0];
      return json(res, {
        name: user.display_name,
        walletAddress: user.solana_address,
        image: user.image_url,
        xWasNewlyLinked: isNewXLink,
        xAccount: user.x_connected_at ? {
          subject: user.x_user_id,
          handle: user.x_handle,
          name: user.x_display_name,
          image: user.x_image_url,
          connectedAt: user.x_connected_at,
        } : null,
      });
    }
    if (req.method !== 'PUT') return json(res, { error: 'Method not allowed' }, 405);
    const name = String(req.body?.name || '').trim();
    const image = req.body?.image ? String(req.body.image) : null;
    if (!name || name.length > 50 || (image && image.length > 2_000_000)) {
      return json(res, { error: 'Invalid profile data' }, 400);
    }
    const updated = await sql`
      with prior as (
        select display_name
        from users
        where privy_did = ${privyDid}
      ), changed as (
        update users user_record
        set display_name = ${name},
          image_url = ${image},
            updated_at = now()
        from prior
        where user_record.privy_did = ${privyDid}
        returning prior.display_name as old_name, user_record.display_name as new_name,
          user_record.solana_address
      ), updated_campaigns as (
        update campaigns
        set creator_display_name = changed.new_name
        from changed
        where campaigns.creator_wallet_address = changed.solana_address
        returning campaigns.id
      )
      select new_name as name from changed
    `;
    if (!updated[0]) return json(res, { error: 'Profile was not found' }, 404);
    return json(res, { ok: true, name: updated[0].name, image });
  } catch (error: any) {
    if (error instanceof Response) return json(res, { error: await error.text() }, error.status);
    console.error(error);
    return json(res, { error: 'Internal server error' }, 500);
  }
}
