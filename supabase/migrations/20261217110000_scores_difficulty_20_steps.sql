-- The highest difficulty step is now 20 instead of 24. Steps 1–20 keep their meaning,
-- so existing rows above 20 are capped.
alter table public.scores drop constraint scores_difficulty_range;

update public.scores set max_difficulty = least(max_difficulty, 20);

alter table public.scores
  add constraint scores_difficulty_range check (max_difficulty between 1 and 20);
