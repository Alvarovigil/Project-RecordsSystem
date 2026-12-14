-- ============================================================================
-- «Tu copia»: lo que es solo tuyo de un disco.
--
-- El disco y la edición son del catálogo, compartidos. Tu ejemplar no: una
-- nota, el estado del vinilo y de la funda, lo que pagaste. Vive aparte, por
-- persona, y es PRIVADO: a diferencia de las portadas elegidas (0019), que se
-- ven en tu estantería, esto no lo lee nadie más. Ni con tu colección pública.
--
-- Mientras esta tabla no exista, la app guarda las copias en el navegador y
-- las sube sola la primera vez que la encuentra (lib/data/supabase.ts).
-- ============================================================================

create table if not exists public.copies (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  release_id uuid not null references public.releases(id) on delete cascade,
  note       text not null default '' check (char_length(note) <= 500),
  media      text check (media in ('M', 'NM', 'VG+', 'VG', 'G')),
  sleeve     text check (sleeve in ('M', 'NM', 'VG+', 'VG', 'G')),
  paid       numeric(8, 2) check (paid >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, release_id)
);

comment on table public.copies is
  'Tu ejemplar de un disco: nota, estado y precio. Privado: solo lo lee su dueño.';

alter table public.copies enable row level security;

create policy "tu copia solo la ves tú"
  on public.copies for select using (user_id = auth.uid());

create policy "tu copia solo la escribes tú"
  on public.copies for insert with check (user_id = auth.uid());

create policy "tu copia solo la cambias tú"
  on public.copies for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "tu copia solo la borras tú"
  on public.copies for delete using (user_id = auth.uid());

revoke all on public.copies from anon;
grant select, insert, update, delete on public.copies to authenticated;
