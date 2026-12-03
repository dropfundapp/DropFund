-- Platform handles are no longer part of Dropfund identity.
-- Wallet address and Privy DID remain the stable unique account identifiers.
alter table users drop column if exists username;