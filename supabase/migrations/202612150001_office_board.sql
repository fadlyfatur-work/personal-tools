-- Office board: lighter auth context, kanban board read, atomic move, lazy history.
-- Apply manually in Supabase SQL Editor after 202610260003_office.sql.
begin;

-- Read-only context for every API request; tools_bootstrap (writes) stays for first load.
create or replace function public.tools_context(p_actor uuid) returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object('name',p.name,'is_template_admin',p.is_template_admin,'is_suite_admin',p.is_suite_admin,'is_active',p.is_active,
    'workspaces',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'name',w.name,'role',m.role) order by w.is_personal desc,w.created_at,w.id)
      from tools_workspaces w join tools_workspace_members m on m.workspace_id=w.id where m.user_id=p_actor),'[]'))
  from tools_profiles p
  where p.user_id=p_actor and exists(select 1 from tools_workspaces w where w.owner_id=p_actor and w.is_personal);
$$;

alter table public.office_tasks add column if not exists position double precision;
create index if not exists office_tasks_board on public.office_tasks(workspace_id,status,position);

create or replace function public.office_board(p_actor uuid,p_workspace uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
  if tools_workspace_role(p_actor,p_workspace) is null then raise exception 'OFFICE_FORBIDDEN'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id',t.id,'owner_id',t.owner_id,'visibility',t.visibility,'title',t.title,'status',t.status,'revision',t.revision,'updated_at',t.updated_at,'position',t.position,
      'assignee_id',t.data->>'assignee_id','priority',coalesce(t.data->>'priority','normal'),'category',coalesce(t.data->>'category',''),'due_date',t.data->>'due_date',
      'checklist_total',jsonb_array_length(coalesce(t.data->'checklist','[]')),
      'checklist_done',(select count(*) from jsonb_array_elements(coalesce(t.data->'checklist','[]')) c where coalesce((c->>'done')::boolean,false)),
      'followups_open',(select count(*) from office_followups f where f.workspace_id=t.workspace_id and f.task_id=t.id and f.status not in ('done','cancelled'))
    ) order by t.position nulls last,t.updated_at desc)
    -- shortcut: closed tasks older than 30 days and anything past 500 rows stay out of the board; use the list view to search them.
    from (select * from office_tasks where workspace_id=p_workspace and (owner_id=p_actor or visibility='workspace')
      and (status not in ('done','cancelled') or updated_at>now()-interval '30 days')
      order by position nulls last,updated_at desc limit 500) t),'[]'::jsonb);
end $$;

-- Status/assignee change merges into the current row server-side, so a drag never hits a revision conflict.
create or replace function public.office_move(p_actor uuid,p_workspace uuid,p_id uuid,p_status text,p_assignee text,p_confirm boolean,p_order uuid[])
returns jsonb language plpgsql security definer set search_path=public as $$
declare r office_tasks; result jsonb; patch jsonb:='{}'::jsonb; begin
  if coalesce(tools_workspace_role(p_actor,p_workspace),'viewer')='viewer' then raise exception 'OFFICE_FORBIDDEN'; end if;
  if p_status is not null and p_status not in ('todo','doing','waiting','done','cancelled') then raise exception 'OFFICE_INVALID'; end if;
  if coalesce(cardinality(p_order),0)>500 then raise exception 'OFFICE_INVALID'; end if;
  select * into r from office_tasks where id=p_id and workspace_id=p_workspace;
  if r.id is null or not office_access(p_actor,p_workspace,'tasks',p_id) then raise exception 'OFFICE_NOT_FOUND'; end if;
  if p_status is not null and p_status<>r.status then patch:=patch||jsonb_build_object('status',p_status); end if;
  if p_assignee is not null and p_assignee<>coalesce(r.data->>'assignee_id','') then patch:=patch||jsonb_build_object('assignee_id',nullif(p_assignee,'')); end if;
  if patch<>'{}'::jsonb then
    if r.status in ('done','cancelled') and coalesce(patch->>'status',r.status) not in ('done','cancelled') then
      result:=office_mutate(p_actor,p_workspace,'tasks','reopen',p_id,r.revision,'{}'::jsonb);
      r.revision:=(result->>'revision')::integer; r.data:=result->'data';
    end if;
    result:=office_mutate(p_actor,p_workspace,'tasks','save',p_id,r.revision,r.data||patch||case when p_confirm then '{"confirm_incomplete":true}'::jsonb else '{}'::jsonb end);
  end if;
  if p_order is not null then
    -- Column order is shared board metadata: any non-viewer who can see the card may reorder it.
    update office_tasks t set position=o.ord from unnest(p_order) with ordinality o(id,ord)
    where t.id=o.id and t.workspace_id=p_workspace and (t.owner_id=p_actor or t.visibility='workspace');
  end if;
  return coalesce(result,to_jsonb(r));
end $$;

create or replace function public.office_read(p_actor uuid,p_workspace uuid,p_kind text,p_id uuid default null,p_search text default '',p_offset integer default 0,p_filters jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb; t text; begin
 if tools_workspace_role(p_actor,p_workspace) is null then raise exception 'OFFICE_FORBIDDEN'; end if;
 if p_kind='notifications' then
  return coalesce((select jsonb_agg(to_jsonb(n)||jsonb_build_object('title',f.title)) from (select * from office_notifications where workspace_id=p_workspace and recipient_id=p_actor order by created_at desc limit 50) n join office_followups f on f.id=n.followup_id where office_access(p_actor,p_workspace,'followups',f.id)), '[]');
 end if;
 t:=office_table(p_kind); if t is null then raise exception 'OFFICE_INVALID'; end if;
 if p_id is not null and not office_access(p_actor,p_workspace,p_kind,p_id) then raise exception 'OFFICE_NOT_FOUND'; end if;
 execute format($q$select coalesce(jsonb_agg(to_jsonb(x)||case when $4 in ('followups','activities') then coalesce((select jsonb_build_object('visibility',t.visibility) from office_tasks t where t.id=(to_jsonb(x)->>'task_id')::uuid and t.workspace_id=$1),'{}'::jsonb) else '{}'::jsonb end),'[]'::jsonb) from (
 select * from public.%I r where workspace_id=$1 and ($2::uuid is null or id=$2) and public.office_access($3,$1,$4,id)
 and ($5='' or (title||' '||data::text) ilike '%%'||$5||'%%')
 and (coalesce($7->>'status','')='' or status=$7->>'status')
 and (coalesce($7->>'category','')='' or case when $4='followups' then (select t.data->>'category' from office_tasks t where t.id=(to_jsonb(r)->>'task_id')::uuid and t.workspace_id=$1) else data->>'category' end=$7->>'category')
 and (coalesce($7->>'assignee_id','')='' or case when $4='followups' then (select t.data->>'assignee_id' from office_tasks t where t.id=(to_jsonb(r)->>'task_id')::uuid and t.workspace_id=$1) else data->>'assignee_id' end=$7->>'assignee_id')
 and (coalesce($7->>'owner_id','')='' or owner_id::text=$7->>'owner_id')
 and (coalesce($7->>'contact','')='' or data->>'contact' ilike '%%'||($7->>'contact')||'%%')
 and (coalesce($7->>'task_id','')='' or to_jsonb(r)->>'task_id'=$7->>'task_id')
 and (coalesce($7->>'from','')='' or coalesce(data->>'occurred_on',data->>'due_date',substring(data->>'held_at',1,10)) >= $7->>'from')
 and (coalesce($7->>'to','')='' or coalesce(data->>'occurred_on',data->>'due_date',substring(data->>'held_at',1,10)) <= $7->>'to')
 and (coalesce($7->>'overdue','')<>'true' or (status not in ('done','cancelled') and (data->>'due_date')::date < (now() at time zone 'Asia/Jakarta')::date))
 order by updated_at desc,id limit 50 offset case when $2::uuid is null then $6 else 0 end) x$q$,t) into result using p_workspace,p_id,p_actor,p_kind,left(p_search,200),greatest(0,least(p_offset,10000)),p_filters;
 if p_id is null then return result; end if;
 return jsonb_build_object('record',result->0,'can_edit',office_access(p_actor,p_workspace,p_kind,p_id,true),
 'history',case when coalesce(p_filters->>'history','')='skip' then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(e) order by revision desc) from (select * from office_events where workspace_id=p_workspace and kind=p_kind and object_id=p_id order by revision desc limit 100 offset greatest(0,least(p_offset,10000))) e),'[]') end,
 'attachments',coalesce((select jsonb_agg(to_jsonb(a)-'storage_key') from office_attachments a where workspace_id=p_workspace and kind=p_kind and object_id=p_id),'[]'),
 'activities',case when p_kind='tasks' then office_read(p_actor,p_workspace,'activities',null,'',0,jsonb_build_object('task_id',p_id)) else '[]'::jsonb end,
 'followups',case when p_kind='tasks' then office_read(p_actor,p_workspace,'followups',null,'',0,jsonb_build_object('task_id',p_id)) else '[]'::jsonb end,
 'notes',case when p_kind='followups' then coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at) from (select * from office_followup_notes where followup_id=p_id order by created_at desc limit 200) n),'[]') else '[]'::jsonb end,
 'action_items',case when p_kind='meetings' then coalesce((select jsonb_agg(to_jsonb(a)) from office_action_items a where meeting_id=p_id and workspace_id=p_workspace),'[]') else '[]'::jsonb end);
end $$;

do $$ declare f text; begin
  foreach f in array array['public.tools_context(uuid)','public.office_board(uuid,uuid)','public.office_move(uuid,uuid,uuid,text,text,boolean,uuid[])','public.office_read(uuid,uuid,text,uuid,text,integer,jsonb)'] loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
    execute format('grant execute on function %s to service_role',f);
  end loop;
end $$;
notify pgrst,'reload schema';
commit;
