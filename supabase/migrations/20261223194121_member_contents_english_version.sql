-- English version of a member document: its own file, and its own switch.
-- Nothing changes for members until is_published_en is turned on, row by row.
alter table public.member_contents
  add column if not exists file_url_en text,
  add column if not exists is_published_en boolean not null default false;

comment on column public.member_contents.file_url_en is
  'English file. Served in place of file_url when the reader uses English and is_published_en is on.';
comment on column public.member_contents.is_published_en is
  'Members reading in English get title_en, description_en and file_url_en only when this is on.';
