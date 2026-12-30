-- Run in your project's SQL Editor or with `supabase db push`.
-- Uses the signed-in user's JWT. No service-role key is required by the app.
begin;
create schema if not exists onward_private;
revoke all on schema onward_private from public, anon, authenticated;
grant usage on schema onward_private to authenticated;
create table if not exists public.onward_records (
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check (kind in ('task','goal','habit','habit-entry','reflection','setting')),
 record_id text not null check (length(record_id) between 1 and 512),
 value jsonb,
 deleted boolean not null default false,
 version bigint not null default 1 check (version > 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(user_id,kind,record_id),
 check ((deleted and value is null) or (not deleted and value is not null and jsonb_typeof(value)='object'))
);
alter table public.onward_records enable row level security;
revoke all on public.onward_records from anon, authenticated;
grant select on public.onward_records to authenticated;
drop policy if exists "Read own Onward records" on public.onward_records;
create policy "Read own Onward records" on public.onward_records for select to authenticated using ((select auth.uid())=user_id);

create or replace function onward_private.onward_valid_value(k text, rid text, v jsonb, removed boolean)
returns boolean language plpgsql immutable set search_path='' as $$
begin
 if removed then return v is null or v='null'::jsonb; end if;
 if v is null or jsonb_typeof(v)<>'object' or octet_length(v::text)>100000 then return false; end if;
 if exists (select 1 from jsonb_object_keys(v) a where not (a=any(case k
  when 'task' then array['id','title','date','start','end','actualStart','actualEnd','category','done','completedAt','parent','note','revise','revisionDate','reviewed','priority']
  when 'goal' then array['id','title','why','kind','date','status','parent','note']
  when 'habit' then array['id','title','days']
  when 'habit-entry' then array['habitId','date']
  when 'reflection' then array['text']
  when 'setting' then array['value'] else array[]::text[] end))) then return false; end if;
 if k in ('task','goal','habit') then
  if v->>'id' is distinct from rid or jsonb_typeof(v->'title') is distinct from 'string' or length(v->>'title')>180 then return false; end if;
 end if;
 if k='task' then
  if not (v ?& array['date','start','end','actualStart','actualEnd','category','done','parent','note','revise','revisionDate','reviewed','priority']) then return false; end if;
  perform (v->>'date')::date; perform (v->>'revisionDate')::date;
  if v ? 'completedAt' then
   if jsonb_typeof(v->'completedAt') is distinct from 'string' then return false; end if;
   perform (v->>'completedAt')::timestamptz;
  end if;
  if v->>'category' not in ('Work','Learning','Personal','Rest') then return false; end if;
  if exists(select 1 from unnest(array['done','revise','reviewed','priority']) a where jsonb_typeof(v->a) is distinct from 'boolean') then return false; end if;
  if exists(select 1 from unnest(array['date','start','end','actualStart','actualEnd','parent','note','revisionDate']) a where jsonb_typeof(v->a) is distinct from 'string') then return false; end if;
  if length(v->>'note')>20000 or length(v->>'parent')>512 or v->>'date' !~ '^\d{4}-\d{2}-\d{2}$' or v->>'revisionDate' !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
  if exists(select 1 from unnest(array['start','end','actualStart','actualEnd']) a where v->>a<>'' and v->>a !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then return false; end if;
  if ((v->>'start'='')<>(v->>'end'='')) or ((v->>'actualStart'='')<>(v->>'actualEnd'='')) then return false; end if;
  if (v->>'start'<>'' and v->>'end'<=v->>'start') or (v->>'actualStart'<>'' and v->>'actualEnd'<=v->>'actualStart') then return false; end if;
 elsif k='goal' then
  if not (v ?& array['why','kind','date','status','parent','note']) or v->>'kind' not in ('resolution','weekly') or v->>'status' not in ('Active','Achieved','Paused','Partial') then return false; end if;
  if exists(select 1 from unnest(array['why','kind','date','status','parent','note']) a where jsonb_typeof(v->a) is distinct from 'string') then return false; end if;
  if length(v->>'why')>20000 or length(v->>'note')>20000 or length(v->>'parent')>512 or v->>'date' !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
  perform (v->>'date')::date;
 elsif k='habit' then
  if jsonb_typeof(v->'days') is distinct from 'array' then return false; end if;
  if jsonb_array_length(v->'days')>7 or exists(select 1 from jsonb_array_elements(v->'days') d where d::text !~ '^[0-6]$') then return false; end if;
 elsif k='habit-entry' then
  if jsonb_typeof(v->'habitId') is distinct from 'string' or jsonb_typeof(v->'date') is distinct from 'string' or rid is distinct from (v->>'habitId')||':'||(v->>'date') or v->>'date' !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
  perform (v->>'date')::date;
 elsif k='reflection' then
  if rid !~ '^\d{4}-\d{2}-\d{2}$' or jsonb_typeof(v->'text') is distinct from 'string' or length(v->>'text')>20000 then return false; end if;
  perform rid::date;
 elsif k='setting' then
  if rid='name' then return jsonb_typeof(v->'value')='string' and length(v->>'value')<=40;
  elsif rid='demoRevision' then return jsonb_typeof(v->'value')='number' and v->>'value' ~ '^\d{1,4}$';
  elsif rid in ('onboarded','reminders','demo') then return jsonb_typeof(v->'value')='boolean';
  else return false; end if;
 else return false;
 end if;
 return true;
exception when others then return false;
end;
$$;
revoke all on function onward_private.onward_valid_value(text,text,jsonb,boolean) from public;

create or replace function onward_private.onward_apply_changes(changes jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 owner_id uuid := auth.uid();
 change jsonb;
 current_record public.onward_records%rowtype;
 expected bigint;
 removed boolean;
 payload jsonb;
 collisions jsonb := '[]'::jsonb;
 results jsonb := '[]'::jsonb;
begin
 if owner_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if jsonb_typeof(changes) is distinct from 'array' then raise exception 'Changes must be an array'; end if;
 if jsonb_array_length(changes) not between 1 and 100 then raise exception 'Invalid batch size'; end if;
 if exists(select 1 from jsonb_array_elements(changes) c group by c->>'kind',c->>'id' having count(*)>1) then raise exception 'Duplicate record keys'; end if;
 -- Serializes writes for one account; other accounts are independent.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text,0));
 for change in select * from jsonb_array_elements(changes) loop
  if jsonb_typeof(change) is distinct from 'object' or not (change ?& array['kind','id','value','deleted','expectedVersion']) then raise exception 'Invalid change'; end if;
  if exists(select 1 from jsonb_object_keys(change) k where k not in ('kind','id','value','deleted','expectedVersion')) then raise exception 'Unexpected field'; end if;
  if jsonb_typeof(change->'kind') is distinct from 'string' or jsonb_typeof(change->'id') is distinct from 'string' or length(change->>'id') not between 1 and 512 or jsonb_typeof(change->'deleted') is distinct from 'boolean' or jsonb_typeof(change->'expectedVersion') is distinct from 'number' or change->>'expectedVersion' !~ '^\d+$' then raise exception 'Invalid change fields'; end if;
  removed:=(change->>'deleted')::boolean;
  payload:=nullif(change->'value','null'::jsonb);
  if onward_private.onward_valid_value(change->>'kind',change->>'id',payload,removed) is not true then raise exception 'Invalid record value'; end if;
  expected:=(change->>'expectedVersion')::bigint;
  select * into current_record from public.onward_records where user_id=owner_id and kind=change->>'kind' and record_id=change->>'id';
  if coalesce(current_record.version,0)<>expected and not (current_record.version is not null and current_record.value is not distinct from payload and current_record.deleted=removed) then
   if current_record.version is null then raise exception 'Record no longer exists'; end if;
   collisions:=collisions||jsonb_build_array((to_jsonb(current_record)-'user_id'-'record_id'-'created_at')||jsonb_build_object('id',current_record.record_id));
  end if;
 end loop;
 if jsonb_array_length(collisions)>0 then return jsonb_build_object('ok',false,'conflicts',collisions); end if;
 for change in select * from jsonb_array_elements(changes) loop
  removed:=(change->>'deleted')::boolean;payload:=nullif(change->'value','null'::jsonb);
  insert into public.onward_records(user_id,kind,record_id,value,deleted)
   values(owner_id,change->>'kind',change->>'id',payload,removed)
   on conflict(user_id,kind,record_id) do update set value=excluded.value,deleted=excluded.deleted,version=public.onward_records.version+1,updated_at=now()
   where public.onward_records.value is distinct from excluded.value or public.onward_records.deleted is distinct from excluded.deleted;
  select * into current_record from public.onward_records where user_id=owner_id and kind=change->>'kind' and record_id=change->>'id';
  results:=results||jsonb_build_array((to_jsonb(current_record)-'user_id'-'record_id'-'created_at')||jsonb_build_object('id',current_record.record_id));
 end loop;
 return jsonb_build_object('ok',true,'records',results);
end;
$$;
revoke all on function onward_private.onward_apply_changes(jsonb) from public, anon;
grant execute on function onward_private.onward_apply_changes(jsonb) to authenticated;
-- The exposed endpoint is invoker-only. The privileged implementation stays in an unexposed schema.
create or replace function public.onward_apply_changes(changes jsonb)
returns jsonb language sql security invoker set search_path=''
as $$ select onward_private.onward_apply_changes(changes); $$;
revoke all on function public.onward_apply_changes(jsonb) from public, anon;
grant execute on function public.onward_apply_changes(jsonb) to authenticated;
commit;
