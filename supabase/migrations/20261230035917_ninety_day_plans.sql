-- Add a 90-day goal type and its one-time template marker. Ownership and write permissions stay unchanged.
begin;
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
  if not (v ?& array['why','kind','date','status','parent','note']) or v->>'kind' not in ('resolution','weekly','plan') or v->>'status' not in ('Active','Achieved','Paused','Partial') then return false; end if;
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
  elsif rid in ('onboarded','reminders','demo','careerPlanSeeded') then return jsonb_typeof(v->'value')='boolean';
  else return false; end if;
 else return false;
 end if;
 return true;
exception when others then return false;
end;
$$;
revoke all on function onward_private.onward_valid_value(text,text,jsonb,boolean) from public;

commit;
