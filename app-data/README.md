# 本地工作区数据

- `power-inspection.db`：素材元数据和素材事件。
- `materials/uploads/`：本地导入图片。

普通启动会补齐标准素材并保留本地上传。需要清空上传内容并恢复标准工作区时运行：

```bash
npm run workspace:reset
```
