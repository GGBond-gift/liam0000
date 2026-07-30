export const adminMetrics = [
  { label: "待审核帖子", value: "12", detail: "本地原型队列" },
  { label: "最近审计", value: "5", detail: "只展示安全摘要" },
  { label: "失败动作", value: "0", detail: "未连接生产后台" },
  { label: "系统检查", value: "本地", detail: "生产后台未开放" },
] as const;

export const adminStatusFilters = ["全部", "待审核", "已发布", "已隐藏"] as const;

export const adminPrototypePosts = [
  {
    id: "post-local-1",
    title: "课程互助资料发布",
    summary: "用户提交了课程资料整理帖，包含 3 张图片元数据，等待管理员确认是否符合社区规则。",
    authorDisplayName: "Macao",
    imageCount: 3,
    status: "pending_review",
    createdAtLabel: "今天 16:20",
  },
  {
    id: "post-local-2",
    title: "校园活动报名提醒",
    summary: "活动集合帖已发布，原型中展示可被隐藏的状态流转入口。",
    authorDisplayName: "Ivy",
    imageCount: 1,
    status: "published",
    createdAtLabel: "今天 14:05",
  },
  {
    id: "post-local-3",
    title: "重复广告内容",
    summary: "该帖已经处于隐藏状态，原型中用于展示非法重复隐藏动作的禁用提示。",
    authorDisplayName: "Liam",
    imageCount: 0,
    status: "hidden",
    createdAtLabel: "昨天 21:10",
  },
] as const;

export const adminPrototypeAudits = [
  {
    action: "post.hide",
    targetType: "post",
    targetLabel: "校园活动报名提醒",
    reasonSummary: "违反社区规则",
    createdAtLabel: "今天 15:12",
  },
  {
    action: "post.hide",
    targetType: "post",
    targetLabel: "重复广告内容",
    reasonSummary: "重复发布",
    createdAtLabel: "昨天 22:04",
  },
] as const;

export function formatAdminStatus(status: string) {
  if (status === "pending_review") {
    return "待审核";
  }
  if (status === "published") {
    return "已发布";
  }
  if (status === "hidden") {
    return "已隐藏";
  }
  return "未知";
}
