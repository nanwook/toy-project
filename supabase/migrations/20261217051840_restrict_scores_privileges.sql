-- Supabase's default privileges give anon/authenticated full table access on new
-- public tables, which makes the column-level insert grant meaningless and allows
-- UPDATE/DELETE. Reset to exactly: read everything, insert four columns.
revoke all on public.scores from anon, authenticated;
grant select on public.scores to anon;
grant insert (nickname, score, rank, max_stage) on public.scores to anon;
