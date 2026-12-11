# 电子木鱼

一个可通过 GitHub Pages 公开访问的电子木鱼页面。所有访客敲击后，全站累计功德和今日功德实时同步；在线人数由 Supabase Presence 统计。“今天”按 `Asia/Shanghai` 时区计算。

## 配置 Supabase

1. 在 Supabase 创建项目。
2. 打开项目的 SQL Editor，执行 [`supabase/schema.sql`](supabase/schema.sql)。
3. 从项目设置中复制 Project URL 和 **anon / publishable key**，填入根目录的 `config.js`：

   ```js
   window.MUYU_CONFIG = {
     supabaseUrl: "https://你的项目编号.supabase.co",
     supabaseAnonKey: "你的 anon 或 publishable key"
   };
   ```

4. 确认 Supabase 项目启用了 Realtime。页面只使用可公开的 anon/publishable key；**不要**把 `service_role` 密钥放入网页或提交到仓库。

页面加载后，连接状态显示“实时同步中”且木鱼按钮可用，即表示配置生效。缺少配置或连接失败时，页面会显示提示，不会本地伪造功德。

## 发布到 GitHub Pages

仓库已包含 GitHub Actions Pages 工作流。先完成 Supabase 配置并提交 `config.js`，然后在仓库 **Settings → Pages → Build and deployment** 中将 Source 设为 **GitHub Actions**。之后推送到 `main` 分支会自动部署；部署地址为：

`https://yushuchun177.github.io/electronic-muyu/`

仓库公开，因此 `config.js` 中的 Supabase URL 和 anon/publishable key 也是公开的，这是 Supabase 浏览器客户端的预期用法。数据库写入只允许调用无参数的 `record_muyu_knock()` RPC，计数由数据库原子递增；客户端没有直接写表权限。
