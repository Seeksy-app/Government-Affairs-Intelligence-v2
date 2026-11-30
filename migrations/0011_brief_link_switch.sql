-- Answers and briefs: a switch for the private link. When link_disabled_at
-- is set, /brief/<link> stops working. Switching it back on clears it and
-- issues a new link, so the old one never comes back. Additive and safe to
-- run more than once. Run BEFORE the code that reads it deploys.

ALTER TABLE briefs ADD COLUMN IF NOT EXISTS link_disabled_at timestamp;
