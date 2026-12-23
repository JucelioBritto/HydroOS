-- HydroOS foundation: all user data is protected by RLS; roles are never stored in user metadata.
create extension if not exists pgcrypto with schema extensions;

do $$ begin create type public.app_role as enum ('visitante','assinante','doador','consultor','admin','admin_financeiro'); exception when duplicate_object then null; end $$;
do $$ begin create type public.editorial_status as enum ('rascunho','em_revisao','publicado'); exception when duplicate_object then null; end $$;
do $$ begin create type public.consent_kind as enum ('termos_uso','maior_18','privacidade_consumo','privacidade_localizacao','marketing'); exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  plan text not null default 'gratuito' check (plan in ('gratuito','assinante')),
  theme text not null default 'oceano' check (theme in ('oceano','claro','escuro')),
  light_mode boolean not null default false,
  daily_goal_ml integer not null default 2000 check (daily_goal_ml between 100 and 20000),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(), primary key (user_id, role)
);
create or replace function public.has_role(uid uuid, wanted_role public.app_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select uid = (select auth.uid()) and exists(select 1 from public.user_roles where user_id = uid and role = wanted_role);
$$;
revoke all on function public.has_role(uuid, public.app_role) from public;
grant execute on function public.has_role(uuid, public.app_role) to anon, authenticated;

create table if not exists public.user_consents (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  consent_type public.consent_kind not null, granted boolean not null,
  recorded_at timestamptz not null default now(), revoked_at timestamptz, source text not null default 'app'
);
create table if not exists public.consumption_logs (
  id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
  recorded_at timestamptz not null, volume_ml integer not null check (volume_ml between 1 and 100000),
  water_type text not null, source text not null check (source in ('manual','label')),
  is_example boolean not null default false, created_at timestamptz not null default now()
);
create index if not exists consumption_user_time_idx on public.consumption_logs(user_id, recorded_at desc);
create table if not exists public.water_labels (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  ph numeric, calcium_mg_l numeric, magnesium_mg_l numeric, sodium_mg_l numeric, potassium_mg_l numeric,
  bicarbonate_mg_l numeric, fluoride_mg_l numeric, nitrate_mg_l numeric, evaporation_residue_mg_l numeric,
  source text, classification text, label_date date, image_path text, is_example boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.quiz_questions (
  id uuid primary key default gen_random_uuid(), track_id text not null, mode text not null check (mode in ('trilha','cores','rotulo','mito_fato')),
  prompt text not null, options jsonb not null,
  source_note text, evidence_level text check (evidence_level in ('Estabelecida','Em estudo','Sem comprovação','Sem comprovação de efeito residual')),
  is_example boolean not null default false, status public.editorial_status not null default 'rascunho',
  reviewed_by uuid references auth.users(id), reviewed_at timestamptz, published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (status <> 'publicado' or (reviewed_by is not null and reviewed_at is not null and published_at is not null))
);
-- Keep quiz answer keys away from the public question endpoint.
create table if not exists public.quiz_question_answers (
  question_id uuid primary key references public.quiz_questions(id) on delete cascade,
  correct_option integer not null check (correct_option >= 0), explanation text not null
);
alter table public.quiz_question_answers enable row level security;
create policy quiz_answers_admin_only on public.quiz_question_answers for all to authenticated
 using (public.has_role((select auth.uid()), 'admin'::public.app_role))
 with check (public.has_role((select auth.uid()), 'admin'::public.app_role));
create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  track_id text not null, mode text not null, total_questions integer not null check (total_questions > 0),
  correct_answers integer not null check (correct_answers between 0 and total_questions), score_percent numeric not null check (score_percent between 0 and 100),
  passed boolean not null, answers jsonb not null default '[]', created_at timestamptz not null default now()
);
create table if not exists public.quiz_review_schedule (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.quiz_questions(id) on delete cascade,
  due_at timestamptz not null, interval_days integer not null check (interval_days in (1,3,7)), completed_at timestamptz,
  unique(user_id, question_id, interval_days)
);
create table if not exists public.quiz_track_certificates (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  track_id text not null, attempt_id uuid not null references public.quiz_attempts(id) on delete cascade,
  verification_code text not null unique default encode(gen_random_bytes(12), 'hex'), issued_at timestamptz not null default now(),
  unique(user_id, track_id, attempt_id)
);
create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(), content_type text not null check (content_type in ('ficha','glossario')),
  slug text not null unique, title text not null, body text not null, evidence_level text,
  status public.editorial_status not null default 'rascunho', reviewed_by uuid references auth.users(id), reviewed_at timestamptz, published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (status <> 'publicado' or (reviewed_by is not null and reviewed_at is not null and published_at is not null))
);
create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(), youtube_id text not null, url text not null, title text not null,
  track_id text not null, plan text not null default 'gratuito' check (plan in ('gratuito','assinante')),
  quiz_track_id text, status public.editorial_status not null default 'rascunho', reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz, published_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (status <> 'publicado' or (reviewed_by is not null and reviewed_at is not null and published_at is not null))
);
create table if not exists public.pdf_documents (
  id uuid primary key default gen_random_uuid(), title text not null, track_id text not null,
  plan text not null default 'gratuito' check (plan in ('gratuito','assinante')), storage_path text not null unique,
  allow_download boolean not null default false, license_note text not null check (length(trim(license_note)) > 0),
  status public.editorial_status not null default 'rascunho', reviewed_by uuid references auth.users(id), reviewed_at timestamptz, published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (status <> 'publicado' or (reviewed_by is not null and reviewed_at is not null and published_at is not null))
);
create table if not exists public.video_progress (
  user_id uuid not null references auth.users(id) on delete cascade, video_id uuid not null references public.videos(id) on delete cascade,
  watched boolean not null default false, position_seconds integer not null default 0 check (position_seconds >= 0), updated_at timestamptz not null default now(), primary key(user_id, video_id)
);
create table if not exists public.pdf_progress (
  user_id uuid not null references auth.users(id) on delete cascade, pdf_id uuid not null references public.pdf_documents(id) on delete cascade,
  last_page integer not null default 1 check (last_page > 0), bookmarks jsonb not null default '[]', notes jsonb not null default '[]', updated_at timestamptz not null default now(), primary key(user_id, pdf_id)
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(), actor_user_id uuid references auth.users(id) on delete set null,
  action text not null, entity_type text not null, entity_id text, details jsonb not null default '{}', created_at timestamptz not null default now()
);

-- Updated timestamp helper and plan immutability for end users.
create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at = now(); return new; end $$;
create or replace function public.protect_profile_plan() returns trigger language plpgsql security definer set search_path = '' as $$
begin if new.plan is distinct from old.plan and not public.has_role(auth.uid(), 'admin'::public.app_role) then raise exception 'O plano não pode ser alterado pelo aplicativo.'; end if; return new; end $$;
create trigger profiles_plan_guard before update on public.profiles for each row execute function public.protect_profile_plan();
create or replace function public.enforce_editorial_review() returns trigger language plpgsql set search_path = '' as $$
begin if new.status = 'publicado' and (new.reviewed_by is null or new.reviewed_at is null or new.published_at is null) then raise exception 'Conteúdo publicado exige revisão registrada.'; end if; return new; end $$;
create trigger content_review_guard before insert or update on public.content_items for each row execute function public.enforce_editorial_review();
create trigger question_review_guard before insert or update on public.quiz_questions for each row execute function public.enforce_editorial_review();
create trigger video_review_guard before insert or update on public.videos for each row execute function public.enforce_editorial_review();
create trigger pdf_review_guard before insert or update on public.pdf_documents for each row execute function public.enforce_editorial_review();
create or replace function public.prevent_audit_mutation() returns trigger language plpgsql set search_path = '' as $$ begin raise exception 'O registro de auditoria é append-only.'; end $$;
create trigger audit_immutable before update or delete on public.audit_logs for each row execute function public.prevent_audit_mutation();

-- Enable RLS on every application table.
do $$ declare t text; begin foreach t in array array['profiles','user_roles','user_consents','consumption_logs','water_labels','quiz_questions','quiz_attempts','quiz_review_schedule','quiz_track_certificates','content_items','videos','pdf_documents','video_progress','pdf_progress','audit_logs'] loop execute format('alter table public.%I enable row level security', t); end loop; end $$;
create policy profiles_read_self on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_create_self on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update_self on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy roles_read_self_or_admin on public.user_roles for select to authenticated using (user_id = (select auth.uid()) or public.has_role((select auth.uid()), 'admin'::public.app_role));
create policy consents_owner_all on public.user_consents for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy consumption_owner_all on public.consumption_logs for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy labels_owner_all on public.water_labels for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy questions_published_read on public.quiz_questions for select to anon, authenticated using (status = 'publicado' or public.has_role((select auth.uid()), 'admin'::public.app_role));
create policy quiz_attempts_owner_all on public.quiz_attempts for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy quiz_schedule_owner_all on public.quiz_review_schedule for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy certificates_owner_read on public.quiz_track_certificates for select to authenticated using (user_id = (select auth.uid()));
create policy content_published_read on public.content_items for select to anon, authenticated using (status = 'publicado' or public.has_role((select auth.uid()), 'admin'::public.app_role));
create policy videos_published_read on public.videos for select to anon, authenticated using (status = 'publicado' or public.has_role((select auth.uid()), 'admin'::public.app_role));
create policy pdfs_published_read on public.pdf_documents for select to authenticated using (status = 'publicado' or public.has_role((select auth.uid()), 'admin'::public.app_role));
create policy video_progress_owner_all on public.video_progress for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy pdf_progress_owner_all on public.pdf_progress for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy audit_admin_read on public.audit_logs for select to authenticated using (public.has_role((select auth.uid()), 'admin'::public.app_role));

-- Aggregates only; never returns user-level consumption rows.
create or replace function public.get_aggregated_metrics(from_date timestamptz default null, to_date timestamptz default null)
returns table(active_users bigint, consumption_records bigint, labels bigint, quiz_attempts bigint, videos_watched bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
 if not public.has_role(auth.uid(), 'admin'::public.app_role) then raise exception 'Acesso administrativo necessário.'; end if;
 return query select
  (select count(distinct user_id) from public.consumption_logs c where (from_date is null or c.recorded_at >= from_date) and (to_date is null or c.recorded_at < to_date)),
  (select count(*) from public.consumption_logs c where (from_date is null or c.recorded_at >= from_date) and (to_date is null or c.recorded_at < to_date)),
  (select count(*) from public.water_labels w where (from_date is null or w.created_at >= from_date) and (to_date is null or w.created_at < to_date)),
  (select count(*) from public.quiz_attempts q where (from_date is null or q.created_at >= from_date) and (to_date is null or q.created_at < to_date)),
  (select count(*) from public.video_progress v where v.watched and (from_date is null or v.updated_at >= from_date) and (to_date is null or v.updated_at < to_date));
end $$;
revoke all on function public.get_aggregated_metrics(timestamptz,timestamptz) from public;
grant execute on function public.get_aggregated_metrics(timestamptz,timestamptz) to authenticated;

-- Admin role assignment is only possible through trusted dashboard/service-role workflows.
revoke insert, update, delete on public.user_roles from anon, authenticated;
revoke update, delete on public.audit_logs from anon, authenticated;
insert into storage.buckets(id, name, public) values ('pdfs-private','pdfs-private',false), ('labels-private','labels-private',false) on conflict (id) do nothing;
create policy labels_storage_owner on storage.objects for all to authenticated using (bucket_id = 'labels-private' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'labels-private' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- PDF access is mediated by a server-side function issuing short-lived signed URLs.
create policy pdf_storage_admin_only on storage.objects for all to authenticated using (bucket_id = 'pdfs-private' and public.has_role((select auth.uid()), 'admin'::public.app_role)) with check (bucket_id = 'pdfs-private' and public.has_role((select auth.uid()), 'admin'::public.app_role));

-- Admin-only editorial mutations. User role assignment remains inaccessible to clients.
create policy questions_admin_manage on public.quiz_questions for all to authenticated using (public.has_role((select auth.uid()), 'admin'::public.app_role)) with check (public.has_role((select auth.uid()), 'admin'::public.app_role));
create policy content_admin_manage on public.content_items for all to authenticated using (public.has_role((select auth.uid()), 'admin'::public.app_role)) with check (public.has_role((select auth.uid()), 'admin'::public.app_role));
create policy videos_admin_manage on public.videos for all to authenticated using (public.has_role((select auth.uid()), 'admin'::public.app_role)) with check (public.has_role((select auth.uid()), 'admin'::public.app_role));
create policy pdfs_admin_manage on public.pdf_documents for all to authenticated using (public.has_role((select auth.uid()), 'admin'::public.app_role)) with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create or replace function public.audit_editorial_mutation() returns trigger language plpgsql security definer set search_path = '' as $$
declare actor uuid; entity text; entity_key text; act text;
begin
 actor := nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
 if not public.has_role(actor, 'admin'::public.app_role) then raise exception 'Mutação editorial exige papel admin.'; end if;
 entity := tg_table_name;
 if tg_op = 'DELETE' then entity_key := old.id::text; act := 'delete'; else entity_key := new.id::text; act := lower(tg_op); end if;
 insert into public.audit_logs(actor_user_id, action, entity_type, entity_id, details) values (actor, 'editorial_' || act, entity, entity_key, jsonb_build_object('status', case when tg_op = 'DELETE' then old.status::text else new.status::text end));
 if tg_op = 'DELETE' then return old; end if; return new;
end $$;
create trigger audit_content_change after insert or update or delete on public.content_items for each row execute function public.audit_editorial_mutation();
create trigger audit_question_change after insert or update or delete on public.quiz_questions for each row execute function public.audit_editorial_mutation();
create trigger audit_video_change after insert or update or delete on public.videos for each row execute function public.audit_editorial_mutation();
create trigger audit_pdf_change after insert or update or delete on public.pdf_documents for each row execute function public.audit_editorial_mutation();

-- Create a minimal profile and visitor role from trusted auth signup data. Role assignments
-- are server-side only; never read a role from user_metadata or client-provided flags.
create or replace function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 if coalesce(new.raw_user_meta_data->>'terms_of_use_consent', 'false') <> 'true'
    or coalesce(new.raw_user_meta_data->>'age_18_consent', 'false') <> 'true' then
   raise exception 'Aceite dos termos e confirmação de 18+ são obrigatórios.';
 end if;
 insert into public.profiles(id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'name', '')) on conflict (id) do nothing;
 insert into public.user_roles(user_id, role) values (new.id, 'visitante') on conflict do nothing;
 insert into public.user_consents(user_id, consent_type, granted) values
   (new.id, 'termos_uso', true), (new.id, 'maior_18', true),
   (new.id, 'privacidade_consumo', coalesce(new.raw_user_meta_data->>'consumption_privacy_consent', 'false') = 'true'),
   (new.id, 'privacidade_localizacao', false),
   (new.id, 'marketing', coalesce(new.raw_user_meta_data->>'marketing_consent', 'false') = 'true');
 return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_auth_user();

-- Consent history is append-only: revocation is represented by a new false row.
drop policy if exists consents_owner_all on public.user_consents;
create policy consents_owner_read on public.user_consents for select to authenticated using (user_id = (select auth.uid()));
create policy consents_owner_insert on public.user_consents for insert to authenticated with check (user_id = (select auth.uid()));
revoke update, delete on public.user_consents from anon, authenticated;

-- Keep all profile plans read-only to clients, including admins; only trusted service-role
-- workflows may prepare subscription-plan changes.
create or replace function public.protect_profile_plan() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.plan is distinct from old.plan and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
   raise exception 'O plano é somente leitura no aplicativo.';
 end if;
 return new;
end $$;

-- Maintain updated_at consistently on mutable user-owned records.
create trigger profile_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger labels_touch before update on public.water_labels for each row execute function public.touch_updated_at();
create trigger questions_touch before update on public.quiz_questions for each row execute function public.touch_updated_at();
create trigger content_touch before update on public.content_items for each row execute function public.touch_updated_at();
create trigger videos_touch before update on public.videos for each row execute function public.touch_updated_at();
create trigger pdfs_touch before update on public.pdf_documents for each row execute function public.touch_updated_at();
create trigger video_progress_touch before update on public.video_progress for each row execute function public.touch_updated_at();
create trigger pdf_progress_touch before update on public.pdf_progress for each row execute function public.touch_updated_at();

-- Profiles are provisioned by the auth.users trigger; direct client inserts could otherwise
-- let a user self-assign a premium plan before the update guard runs.
drop policy if exists profiles_create_self on public.profiles;
revoke insert on public.profiles from anon, authenticated;

-- Keep OAuth signups possible but gated until the user explicitly records required consent.
create or replace function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 insert into public.profiles(id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'name', '')) on conflict (id) do nothing;
 insert into public.user_roles(user_id, role) values (new.id, 'visitante') on conflict do nothing;
 insert into public.user_consents(user_id, consent_type, granted) values
   (new.id, 'termos_uso', coalesce(new.raw_user_meta_data->>'terms_of_use_consent', 'false') = 'true'),
   (new.id, 'maior_18', coalesce(new.raw_user_meta_data->>'age_18_consent', 'false') = 'true'),
   (new.id, 'privacidade_consumo', coalesce(new.raw_user_meta_data->>'consumption_privacy_consent', 'false') = 'true'),
   (new.id, 'privacidade_localizacao', false),
   (new.id, 'marketing', coalesce(new.raw_user_meta_data->>'marketing_consent', 'false') = 'true');
 return new;
end $$;

-- Range guards for user-entered label values; unread/unknown fields remain SQL NULL.
alter table public.water_labels add constraint water_labels_ph_range check (ph is null or ph between 0 and 14);
alter table public.water_labels add constraint water_labels_minerals_nonnegative check (
 (calcium_mg_l is null or calcium_mg_l >= 0) and (magnesium_mg_l is null or magnesium_mg_l >= 0) and
 (sodium_mg_l is null or sodium_mg_l >= 0) and (potassium_mg_l is null or potassium_mg_l >= 0) and
 (bicarbonate_mg_l is null or bicarbonate_mg_l >= 0) and (fluoride_mg_l is null or fluoride_mg_l >= 0) and
 (nitrate_mg_l is null or nitrate_mg_l >= 0) and (evaporation_residue_mg_l is null or evaporation_residue_mg_l >= 0)
);
