export type Account = {id:string; name:string; kind:'current'|'fixed'; opening_balance:number; opening_date:string};
export type Entry = {id?:string; type:'income'|'expense'|'transfer'; date:string; account_id:string; destination_id:string|null; amount:number; description:string; note?:string|null; created_at?:string; created_by?:string; version?:number};
export function balance(account:Account,entries:Entry[]):number;
export function groupByBank(accounts:Account[]):{id:string;name:string;keyword:string|null;accounts:Account[]}[];
export function validateEntry(entry:Entry,accounts:Account[]):string|null;
export function readAllPages<T>(readPage:(start:number,end:number)=>PromiseLike<{data:T[]|null;error:{message:string}|null}>,pageSize?:number):Promise<T[]>;
