-- The scoreboard now records the highest difficulty step reached (1–8) instead of the
-- stage (1–3). Difficulty 1–3 equals the stage, so existing rows keep their value.
alter table public.scores rename column max_stage to max_difficulty;

alter table public.scores drop constraint scores_stage_range;
alter table public.scores
  add constraint scores_difficulty_range check (max_difficulty between 1 and 8);
