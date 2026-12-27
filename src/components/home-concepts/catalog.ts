import { getPosts, getProjects } from '../../lib/content';

export const concepts = { a: '像素海岸', b: '粒子工坊', c: '铅印手记' } as const;
export type Design = keyof typeof concepts;

// Short homepage headlines. Detail pages and search keep their original titles.
const headlines: Record<string, [string, string]> = {
  '10000002': ['从 Token 到 Softmax：大模型是怎样生成文本的？', '跟着一个 Token 穿过嵌入层、注意力机制和输出层，看模型如何预测下一个 Token。'],
  '10000003': ['用 LoRA 微调 DeepSeek，再用 FastAPI 部署', '从准备训练数据到启动一个可以调用的推理接口。'],
  '10000001': ['从 Agent 到 Harness，一份 AI 开发阅读清单', '放在一起读懂 Agent、Skill、OpenClaw 和 Harness 的关系。'],
};
const captions: Record<string, string> = {
  p001: '用自然语言分析企业经营数据',
  p002: '在对话中查询股票行情与走势',
  p003: '我的个人博客与项目档案',
};
export const posts = getPosts().map(post => ({
  ...post,
  headline: headlines[post.id]?.[0] || post.title,
  lead: headlines[post.id]?.[1] || post.summary,
}));
export const projects = getProjects().map(project => ({
  ...project, caption: captions[project.id] || project.shortSummary,
}));
