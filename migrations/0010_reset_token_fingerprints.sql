-- Password reset links are now stored as a SHA-256 fingerprint. Rows written
-- before that change hold the raw link and would never match again; retire
-- them on purpose (they expire within an hour anyway) so no usable raw link
-- sits in the table. Safe to run more than once. Run it when the sign-in
-- change deploys.

UPDATE password_reset_tokens SET used_at = now() WHERE used_at IS NULL;
