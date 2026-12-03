-- AI Affairs (Dec 2026). Additive only: two new tables. Safe to run twice.
-- AI bills in Congress and every state legislature, found by a weekly LegiScan
-- search (state=ALL) and, for federal bills, sponsors and co-sponsors from
-- Congress.gov. Shared across firms: it is public legislative data.
-- Run in the Supabase SQL Editor (project wogcfejomgyjgbaosdyg) BEFORE deploy.

CREATE TABLE IF NOT EXISTS ai_policy_bills (
  legiscan_bill_id integer PRIMARY KEY,
  jurisdiction text NOT NULL,              -- 'US' or a state code
  bill_number text NOT NULL,               -- LegiScan's form, e.g. 'HB1234'
  title text NOT NULL,
  stage text NOT NULL DEFAULT 'introduced', -- introduced | advancing | passed | enacted | stalled
  last_action text,
  last_action_date text,
  url text,
  relevance integer,
  change_hash text,
  congress integer,                        -- federal only, Congress.gov form
  bill_type text,
  bill_no integer,
  sponsors jsonb,                          -- federal: [{bioguideId,name,party,state,district,role}]
  sponsors_synced_at timestamp,
  first_seen_at timestamp NOT NULL DEFAULT now(),
  last_seen_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_policy_bills_jurisdiction_idx ON ai_policy_bills (jurisdiction);

CREATE TABLE IF NOT EXISTS ai_policy_sync (
  id text PRIMARY KEY,                     -- 'main'
  last_started_at timestamp,
  last_finished_at timestamp,
  last_ok_at timestamp,
  detail jsonb
);

ALTER TABLE ai_policy_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_policy_sync ENABLE ROW LEVEL SECURITY;
