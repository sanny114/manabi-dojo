-- 2026-12-27 に適用済み（マイグレーション名：study_log）。参照用。
-- まなび道場の学習の記録（英語など。漢字は、かんじ道場の表をそのまま使う）を、端末どうしで共通にするための表。
-- 置き場所は、かんじ道場と同じ Supabase プロジェクト。かんじ道場の表（kids・kid_state・activity_log）は変えない。
-- kid_id に外部キーを付けないのも、kids に手を加えず、かんじ道場での子どもの削除に影響しないようにするため（持ち主は、足すときに確かめる）。
-- アプリからは「読む・足す」だけ。書きかえと削除はできない。

create table public.study_log (
  seq bigint generated always as identity primary key,              -- 受け取りの続きを数えるための通し番号
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kid_id uuid not null,                                             -- かんじ道場の子ども（kids.id）
  kind text not null check (kind in ('session', 'attempt')),        -- 1回分の学習 / 1問ごとの回答
  client_id text not null check (char_length(client_id) between 1 and 200), -- 端末で付けた番号。同じものは2回入らない
  subject text not null check (char_length(subject) between 1 and 200),
  at timestamptz not null,
  data jsonb not null check (jsonb_typeof(data) = 'object' and char_length(data::text) <= 4000),
  created_at timestamptz not null default now(),
  unique (kid_id, client_id)
);
create index study_log_kid_seq_idx on public.study_log (kid_id, seq);
create index study_log_owner_idx on public.study_log (owner);

alter table public.study_log enable row level security;
create policy study_log_select on public.study_log for select to authenticated
  using (owner = (select auth.uid()));
create policy study_log_insert on public.study_log for insert to authenticated
  with check (owner = (select auth.uid()) and exists (select 1 from public.kids k where k.id = kid_id and k.owner = (select auth.uid())));

revoke all on public.study_log from anon, authenticated;
grant select, insert on public.study_log to authenticated;

-- 戻し方（足した表だけを消す。端末の中の記録と、漢字の記録は残る）：
--   drop table public.study_log;
