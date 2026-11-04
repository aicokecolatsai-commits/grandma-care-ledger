# 家人的照護帳本

獨立的多人照護收支帳本。資料庫與登入採 Supabase，程式不包含實際帳戶或金額。

## 本機測試

安裝 Node.js 後執行 `npm.cmd install`、`npm.cmd test`、`npm.cmd run typecheck` 與 `npm.cmd run build`。複製 `.env.example` 為 `.env.local`，填入專案 URL 與 publishable key，再以 `npm.cmd run dev` 開啟本機網頁。禁止將 service role、資料庫密碼或 `.env.local` 提交到 Git。

## 資料庫與第一位管理者

1. 確認登入的是獨立 Supabase 專案，將 `supabase/migrations/20261104000001_initial.sql` 套用到全新空白資料庫。此步驟先以測試資料驗證，且不得套用到其他專案。
2. 先用網頁註冊管理者帳號並完成信箱驗證。由專案擁有者在 Supabase SQL Editor 執行下列範本，將信箱及稱呼替換成自己的資料；確認插入一筆。不要將真實信箱填回此文件。

```sql
insert into public.members (user_id, display_name, role)
select id, '管理者', 'admin' from auth.users
where lower(email) = lower('管理者電子郵件') and email_confirmed_at is not null;
```

3. 家人先註冊、完成電子郵件驗證，再由管理者在介面輸入信箱和稱呼加入。首次使用前，須實測非成員無法讀寫、一般成員無法加入其他人。

## 記帳原則

- 期初日期是該金額已包含的存摺截至日；交易日期只能晚於期初日期。
- 銀行領出交給阿嬤的現金記作支出，後續現金不追蹤。銀行之間轉帳使用轉帳類型，避免重複計算總額。
- 總額為帳面值；每個帳戶須定期與存摺核對。核對只留存差額，不自動調整帳面。
- 匯出 CSV 包含私人財務資料，請存放在受保護的位置；定期建立可還原的備份並約定管理者交接方式。

## 尚待處理

正式使用前須在獨立測試帳號驗證 RLS、登入與多人同時修改；檢查郵件寄送限制，設定可用的正式登入與網站網址。資料庫首次管理員由專案擁有者手動建立。核對差額不會自動調整，可依實際原因另行登錄。
