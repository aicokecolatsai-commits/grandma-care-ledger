# Google 帳號登入實作計畫

**目標：** 家人能使用 Google 帳號登入，保留原有登入及帳本成員權限。

**設計：** 見 `docs/superpowers/specs/2026-11-09-google-login-design.md`。登入頁呼叫現有 Supabase client 的 Google OAuth；使用既有 Site URL 作為返回網址。

**技術：** Next.js、Supabase Auth、Google OAuth。

1. 在登入頁新增 Google 按鈕及錯誤訊息，保留原有登入和註冊。
2. 執行現有測試與正式建置，確認未破壞帳本功能。
3. 設定專用 Google OAuth 客戶端與 Supabase Google 登入；由使用者親自處理驗證及安全設定。
4. 部署後實測既有管理者及未加入帳本使用者，確認權限維持不變。
