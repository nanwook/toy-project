-- Scoreboard: one row per registered play. Nicknames are unique (case-insensitive)
-- and rows are insert-only for players: anon can read and register, never edit or delete.
create table public.scores (
  id uuid primary key default gen_random_uuid(),
  nickname text not null,
  score integer not null,
  rank text not null,
  max_stage smallint not null,
  created_at timestamptz not null default now(),
  constraint scores_nickname_length check (char_length(nickname) between 1 and 12 and nickname = btrim(nickname)),
  constraint scores_score_range check (score between 0 and 1000000),
  constraint scores_rank_values check (rank in ('S', 'A', 'B', 'C')),
  constraint scores_stage_range check (max_stage between 1 and 3)
);

create unique index scores_nickname_lower_key on public.scores (lower(nickname));
create index scores_ranking_idx on public.scores (score desc, created_at asc);

alter table public.scores enable row level security;

create policy "scores are public" on public.scores for select to anon using (true);
create policy "anyone can register a score" on public.scores for insert to anon with check (true);

grant select on public.scores to anon;
-- Column-level grant: id and created_at always come from the defaults.
grant insert (nickname, score, rank, max_stage) on public.scores to anon;
