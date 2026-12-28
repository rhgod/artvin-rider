-- Oyuncuların geri bildirimleri. Oyun yalnızca kayıt ekleyebilir; okumak için proje sahibi olmak gerekir.
create table public.feedback (
  id uuid primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('yer', 'surus', 'hata', 'fikir')),
  body text not null check (length(btrim(body)) between 1 and 4000),
  author text check (length(author) <= 60),
  place text check (length(place) <= 200),
  lat double precision, lon double precision,
  x real, y real, z real,
  shot text check (length(shot) <= 700000 and shot like 'data:image/jpeg;base64,%'),
  details jsonb not null default '{}' check (length(details::text) <= 4000),
  status text not null default 'yeni' check (status in ('yeni', 'islendi', 'gecildi')),
  note text
);
comment on column public.feedback.note is 'İşlerken düşülen not: ne yapıldı ya da neden geçildi';

alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant insert (id, kind, body, author, place, lat, lon, x, y, z, shot, details) on public.feedback to anon;
create policy "Oyuncu geri bildirim ekler" on public.feedback for insert to anon with check (true);

-- Herkese açık bir adres olduğu için sınır: saatte 60, toplam 1400 kayıt (ücretsiz 500 MB'ı aşmasın)
create schema if not exists private;
create function private.feedback_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.feedback where created_at > now() - interval '1 hour') >= 60
     or (select count(*) from public.feedback) >= 1400 then
    raise exception 'Geri bildirim sınırı doldu';
  end if;
  return new;
end $$;
revoke all on function private.feedback_limit() from public;
create index feedback_created_at on public.feedback (created_at);
create trigger feedback_limit before insert on public.feedback for each row execute function private.feedback_limit();
