-- The highest difficulty step is now 15 instead of 20. Steps 1–15 keep their meaning,
-- so existing rows above 15 are capped.
alter table public.scores drop constraint scores_difficulty_range;

update public.scores set max_difficulty = least(max_difficulty, 15);

alter table public.scores
  add constraint scores_difficulty_range check (max_difficulty between 1 and 15);
