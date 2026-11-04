import test from 'node:test';
import assert from 'node:assert/strict';
import { balance, validateEntry, readAllPages } from '../lib/ledger.mjs';
const accounts = [{id:'a',name:'活期',kind:'current',opening_balance:1000,opening_date:'2026-10-08'},{id:'b',name:'另一帳戶',kind:'current',opening_balance:200,opening_date:'2026-10-15'}];
const base = {type:'expense',date:'2026-10-16',account_id:'a',destination_id:null,amount:100,description:'生活費'};
test('收入、生活費及轉帳各計算一次',()=>{const entries=[base,{...base,type:'income',amount:500},{...base,type:'transfer',destination_id:'b',amount:200}];assert.equal(balance(accounts[0],entries),1200);assert.equal(balance(accounts[1],entries),400);});
test('期初日已包含的交易不重複計算',()=>assert.equal(balance(accounts[0],[{...base,date:'2026-10-08'}]),1000));
test('拒絕無效金額、日期和轉帳',()=>{for(const amount of [0,-1,1.5]) assert.ok(validateEntry({...base,amount},accounts));assert.ok(validateEntry({...base,date:'2026-10-08'},accounts));assert.ok(validateEntry({...base,type:'transfer',destination_id:'a'},accounts));assert.ok(validateEntry({...base,type:'transfer',destination_id:'b',date:'2026-10-15'},accounts));assert.equal(validateEntry(base,accounts),null);});
test('超過單頁的交易全部讀取，讀取失敗不回傳不完整的結果',async()=>{const rows=Array.from({length:1001},(_,i)=>i);const loaded=await readAllPages(async(start,end)=>({data:rows.slice(start,end+1),error:null}));assert.deepEqual(loaded,rows);await assert.rejects(readAllPages(async(start)=>start?{data:null,error:{message:'讀取失敗'}}:{data:rows.slice(0,500),error:null}),/讀取失敗/);});
