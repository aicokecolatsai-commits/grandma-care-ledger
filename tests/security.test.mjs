import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('資料庫權限、交易與更正紀錄', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
    await db.exec(await readFile(new URL('../supabase/migrations/20261104000001_initial.sql', import.meta.url), 'utf8'));
    const admin='00000000-0000-0000-0000-000000000001', member='00000000-0000-0000-0000-000000000002', stranger='00000000-0000-0000-0000-000000000003';
    await db.query(`insert into auth.users values ($1,'admin@example.test',now()),($2,'member@example.test',now()),($3,'other@example.test',now())`,[admin,member,stranger]);
    await db.query(`insert into public.members(user_id,display_name,role) values($1,'管理者','admin'),($2,'成員','member')`,[admin,member]);
    await db.exec(`set role authenticated;`);
    await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[admin]);
    const created=await db.query(`insert into public.accounts(name,kind,opening_balance,opening_date) values('測試活期','current',1000,'2026-10-08') returning id`);
    const account=created.rows[0].id;
    const dest=await db.query(`insert into public.accounts(name,kind,opening_balance,opening_date) values('另一帳戶','current',500,'2026-10-15') returning id`);
    await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[stranger]);
    assert.equal((await db.query('select * from public.accounts')).rows.length,0);
    await assert.rejects(db.query(`select public.save_entry(null,null,'income','2026-10-16',$1,null,100,'收入',null,null)`,[account]));
    await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[member]);
    await assert.rejects(db.query(`insert into public.accounts(name,kind,opening_balance,opening_date) values('未授權','current',0,'2026-10-01')`));
    await assert.rejects(db.query(`select public.add_member('other@example.test','未授權')`));
    await assert.rejects(db.query(`select public.save_entry(null,null,'transfer','2026-10-15',$1,$2,100,'轉帳',null,null)`,[account,dest.rows[0].id]));
    const entry=await db.query(`select public.save_entry(null,null,'expense','2026-10-16',$1,null,100,'生活費',null,null) as id`,[account]);
    const id=entry.rows[0].id;
    await db.query(`select public.save_entry($1,1,'expense','2026-10-16',$2,null,120,'生活費',null,'修正金額')`,[id,account]);
    await assert.rejects(db.query(`select public.save_entry($1,1,'expense','2026-10-16',$2,null,130,'生活費',null,'過期資料')`,[id,account]));
    assert.equal((await db.query('select * from public.entry_history')).rows.length,1);
    assert.equal((await db.query('select amount from public.entries')).rows[0].amount,120);
    await assert.rejects(db.query('delete from public.entries'));
    await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[admin]);
    await db.query(`select public.remove_member($1)`,[member]);
    await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[member]);
    assert.equal((await db.query('select * from public.entries')).rows.length,0);
    await assert.rejects(db.query(`select public.save_entry(null,null,'income','2026-10-16',$1,null,100,'收入',null,null)`,[account]));
  } finally { await db.close(); }
});
