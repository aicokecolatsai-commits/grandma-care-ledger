-- 初始結構。管理員必須由專案管理者於驗證登入後手動加入。
create table public.members (
  user_id uuid primary key references auth.users(id),
  display_name text not null check (length(trim(display_name)) between 1 and 50),
  role text not null check (role in ('admin','member')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  kind text not null check (kind in ('current','fixed')),
  opening_balance bigint not null check (opening_balance between 0 and 1000000000000),
  opening_date date not null,
  created_at timestamptz not null default now()
);
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('income','expense','transfer')),
  date date not null,
  account_id uuid not null references public.accounts(id),
  destination_id uuid references public.accounts(id),
  amount bigint not null check (amount between 1 and 1000000000000),
  description text not null check (length(trim(description)) between 1 and 100),
  note text check (length(note) <= 1000),
  created_by uuid not null references public.members(user_id),
  created_at timestamptz not null default now(),
  version integer not null default 1,
  check ((type = 'transfer' and destination_id is not null and destination_id <> account_id) or (type <> 'transfer' and destination_id is null))
);
create table public.entry_history (
  id bigint generated always as identity primary key,
  entry_id uuid not null references public.entries(id),
  previous_value jsonb not null,
  changed_by uuid not null references public.members(user_id),
  changed_at timestamptz not null default now(),
  reason text not null check (length(trim(reason)) between 1 and 300)
);
create table public.reconciliations (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  date date not null,
  actual_balance bigint not null check (actual_balance between 0 and 1000000000000),
  book_balance bigint not null,
  note text,
  created_by uuid not null references public.members(user_id),
  created_at timestamptz not null default now()
);

create function public.is_member() returns boolean language sql stable security definer set search_path = '' as $$ select exists(select 1 from public.members where user_id = auth.uid() and active); $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$ select exists(select 1 from public.members where user_id = auth.uid() and role = 'admin' and active); $$;
revoke all on function public.is_member(), public.is_admin() from public, anon;
grant execute on function public.is_member(), public.is_admin() to authenticated;

alter table public.members enable row level security;
alter table public.accounts enable row level security;
alter table public.entries enable row level security;
alter table public.entry_history enable row level security;
alter table public.reconciliations enable row level security;
create policy members_read on public.members for select to authenticated using (public.is_member());
create policy accounts_read on public.accounts for select to authenticated using (public.is_member());
create policy accounts_insert on public.accounts for insert to authenticated with check (public.is_admin());
create policy entries_read on public.entries for select to authenticated using (public.is_member());
create policy history_read on public.entry_history for select to authenticated using (public.is_member());
create policy reconciliation_read on public.reconciliations for select to authenticated using (public.is_member());
create policy reconciliation_insert on public.reconciliations for insert to authenticated with check (public.is_admin() and created_by = auth.uid());
grant usage on schema public to authenticated;
grant select on public.members, public.accounts, public.entries, public.entry_history, public.reconciliations to authenticated;
grant insert on public.accounts, public.reconciliations to authenticated;

create function public.save_entry(p_id uuid, p_version integer, p_type text, p_date date, p_account_id uuid, p_destination_id uuid, p_amount bigint, p_description text, p_note text, p_reason text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_old public.entries; v_id uuid; v_source_date date; v_destination_date date;
begin
  if not public.is_member() then raise exception '沒有帳本存取權限'; end if;
  select opening_date into v_source_date from public.accounts where id = p_account_id;
  if v_source_date is null or p_date is null or p_date <= v_source_date then raise exception '交易日期必須晚於帳戶期初日'; end if;
  if p_type = 'transfer' then
    select opening_date into v_destination_date from public.accounts where id = p_destination_id;
    if v_destination_date is null or p_destination_id = p_account_id or p_date <= v_destination_date then raise exception '轉入帳戶或日期不正確'; end if;
  elsif p_destination_id is not null then raise exception '非轉帳不可指定轉入帳戶'; end if;
  if p_id is null then
    insert into public.entries(type,date,account_id,destination_id,amount,description,note,created_by)
      values(p_type,p_date,p_account_id,p_destination_id,p_amount,trim(p_description),nullif(trim(p_note),''),auth.uid()) returning id into v_id;
  else
    if length(trim(coalesce(p_reason,''))) not between 1 and 300 then raise exception '請填寫更正原因'; end if;
    select * into v_old from public.entries where id=p_id for update;
    if not found then raise exception '找不到這筆記錄'; end if;
    if v_old.version <> p_version then raise exception '這筆記錄已被修改，請重新整理'; end if;
    insert into public.entry_history(entry_id,previous_value,changed_by,reason) values(p_id,to_jsonb(v_old),auth.uid(),trim(p_reason));
    update public.entries set type=p_type,date=p_date,account_id=p_account_id,destination_id=p_destination_id,amount=p_amount,description=trim(p_description),note=nullif(trim(p_note),''),version=version+1 where id=p_id;
    v_id := p_id;
  end if;
  return v_id;
end; $$;
revoke all on function public.save_entry(uuid,integer,text,date,uuid,uuid,bigint,text,text,text) from public, anon;
grant execute on function public.save_entry(uuid,integer,text,date,uuid,uuid,bigint,text,text,text) to authenticated;

-- 家人先註冊並驗證信箱；管理員才能以信箱加入既有使用者。
create function public.add_member(p_email text, p_name text) returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not public.is_admin() then raise exception '只有管理者可以加入成員'; end if;
  select id into v_user from auth.users where lower(email)=lower(trim(p_email)) and email_confirmed_at is not null;
  if v_user is null then raise exception '找不到已驗證信箱的帳號'; end if;
  insert into public.members(user_id,display_name,role) values(v_user,trim(p_name),'member')
  on conflict (user_id) do update set active=true, display_name=excluded.display_name where public.members.role='member';
end; $$;
revoke all on function public.add_member(text,text) from public, anon;
grant execute on function public.add_member(text,text) to authenticated;

create function public.remove_member(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception '只有管理者可以移除成員'; end if;
  update public.members set active=false where user_id=p_user and role='member';
  if not found then raise exception '找不到一般成員'; end if;
end; $$;
revoke all on function public.remove_member(uuid) from public, anon;
grant execute on function public.remove_member(uuid) to authenticated;
