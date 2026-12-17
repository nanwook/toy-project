-- Difficulty now has 24 steps instead of 8: each old step is four new ones.
-- Convert existing rows to the new scale (old 1 -> 1, old 2 -> 5, ...), capped at 24.
alter table public.scores drop constraint scores_difficulty_range;

update public.scores set max_difficulty = least(1 + (max_difficulty - 1) * 4, 24);

alter table public.scores
  add constraint scores_difficulty_range check (max_difficulty between 1 and 24);
