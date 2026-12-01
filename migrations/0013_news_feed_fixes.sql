-- News feeds (Dec 2026): five of the stored feeds have been failing.
--   * Brookings moved its feed: same source, new address.
--   * CSIS (feed blocked or only 2016 articles), Heritage (blocks automated
--     readers), AP and Reuters (no free feeds any more) are switched off,
--     not deleted, so they can be switched back on if they return.
--   * Atlantic Council, AEI, NPR Politics and PBS NewsHour Politics are
--     added in their place.
-- Safe to run more than once. No code depends on it; the next news refresh
-- (hourly) picks the changes up.

UPDATE rss_feeds
SET feed_url = 'https://www.brookings.edu/feed/?post_type=article',
    website_url = COALESCE(website_url, 'https://www.brookings.edu'),
    last_fetch_status = NULL,
    last_fetch_error = NULL,
    updated_at = now()
WHERE name = 'Brookings Institution'
  AND feed_url = 'https://www.brookings.edu/topic/politics-government/feed/';

UPDATE rss_feeds
SET is_active = false,
    updated_at = now()
WHERE feed_url IN (
  'https://www.csis.org/analysis/feed',
  'https://www.heritage.org/rss/all-research.xml',
  'https://rss.app/feeds/p6tKgOOzqpQnkKlW.xml',
  'https://www.reutersagency.com/feed/?best-topics=political-general&post_type=best'
);

INSERT INTO rss_feeds (name, feed_url, website_url, category, tier, is_active)
SELECT v.name, v.feed_url, v.website_url, v.category, v.tier, true
FROM (VALUES
  ('Atlantic Council', 'https://www.atlanticcouncil.org/feed/', 'https://www.atlanticcouncil.org', 'policy', 3),
  ('American Enterprise Institute', 'https://www.aei.org/feed/', 'https://www.aei.org', 'policy', 3),
  ('NPR Politics', 'https://feeds.npr.org/1014/rss.xml', 'https://www.npr.org/sections/politics/', 'politics', 5),
  ('PBS NewsHour Politics', 'https://www.pbs.org/newshour/feeds/rss/politics', 'https://www.pbs.org/newshour/politics', 'politics', 5)
) AS v(name, feed_url, website_url, category, tier)
WHERE NOT EXISTS (SELECT 1 FROM rss_feeds f WHERE f.feed_url = v.feed_url);

-- If any replacement was already stored but switched off, switch it on.
UPDATE rss_feeds
SET is_active = true,
    updated_at = now()
WHERE is_active IS DISTINCT FROM true
  AND feed_url IN (
    'https://www.brookings.edu/feed/?post_type=article',
    'https://www.atlanticcouncil.org/feed/',
    'https://www.aei.org/feed/',
    'https://feeds.npr.org/1014/rss.xml',
    'https://www.pbs.org/newshour/feeds/rss/politics'
  );
