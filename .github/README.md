# PIL 时空档案局：跨越千年的法律追踪

一款国际私法课程网页游戏。沿着六个历史章节调查八份跨境卷宗，区分法院管辖、法律适用及外国判决的承认与执行。每章附案情、解释和参考资料。调查进度保存在当前浏览器。

[打开游戏](https://tedoverlearn.github.io/pil-time-archive/)

## 更新游戏

章节、案情、馆藏、时间轴和参考资料的游戏内数据在 `src/content/`。使用 Node.js 24 安装依赖并在本机预览。

```sh
npm ci
npm run dev
```

将修改提交并推送到 `main`。GitHub Actions 运行测试、构建网页并发布到同一个网址。可在仓库的 Actions 页查看进度。
