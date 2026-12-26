# 问迹 2.0 · 双人试玩
猫咪王国和猜人物。前端资源在 public，服务端逻辑在 kingdom 和 engine。仅用于内部测试。

## 部署与试玩

Vercel 项目根目录选 kingdom-demo，Node.js 24，静态文件在 public。绑定私有 Blob 存储，并配置 BLOB_READ_WRITE_TOKEN、DEEPSEEK_API_KEY、WENJI_ROUND_KEY 和 TRIAL_PIN。密钥仅放在服务端。大厅路径为 /，猫咪王国为 /cat，猜人物为 /guess。

创建猫咪王国房间需输入试玩口令。同伴可凭房号加入。房间在最后一次保存两小时后失效，存储中的过期数据需另行清理。模型推演期间暂停其他操作，单房间限制 180 次模型任务。仅限小规模内部测试。
