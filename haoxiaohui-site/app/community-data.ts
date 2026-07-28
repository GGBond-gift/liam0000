export const entryOptions = [
  {
    title: "登录准入",
    badge: "老用户",
    text: "已登录且本季度通过答题的用户直接进入留言墙；资格被撤销或规则更新时重新答题。",
    href: "/api/auth/microsoft/start?return_to=%2Fme",
    action: "使用 Microsoft 登录",
  },
  {
    title: "注册准入",
    badge: "新用户",
    text: "完成注册后进入准入答题，通过后才能发帖、关注、私信和互动。",
    href: "/api/auth/google/start?return_to=%2Fme",
    action: "使用 Google 登录",
  },
  {
    title: "访客查看",
    badge: "只读",
    text: "访客只能查看帖子，不能点赞、评论、关注、发帖、举报或发送私信。",
    href: "/admission",
    action: "以访客进入",
  },
];

export const posts = [
  {
    id: "library-study",
    author: "Liam",
    role: "课程互助",
    title: "今晚图书馆二楼复习区有人一起刷题吗？",
    text: "主要看安全基础和 Web 历史，想找同学一起过重点。",
    images: [
      "https://images.unsplash.com/photo-1523580846011-d3a5bc25702b?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1498243691581-b145c3f54a5a?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=720&q=80",
    ],
    stats: "128 浏览 · 24 收藏",
  },
  {
    id: "macau-route",
    author: "Macao",
    role: "生活信息",
    title: "周末过澳门办事路线整理",
    text: "口岸、公交、吃饭点和避坑都放在帖子里，访客可以看，互动需要登录准入。",
    images: [
      "https://images.unsplash.com/photo-1534008897995-27a23e859048?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=720&q=80",
    ],
    stats: "86 浏览 · 11 收藏",
  },
  {
    id: "campus-review",
    author: "Ada",
    role: "社群规则",
    title: "新用户准入答题每季度刷新一次",
    text: "管理员撤销资格、题库更新或季度切换时，系统会要求重新答题。",
    images: [
      "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1542744095-291d1f67b221?auto=format&fit=crop&w=720&q=80",
    ],
    stats: "203 浏览 · 39 收藏",
  },
  {
    id: "alumni-resources",
    author: "Ivy",
    role: "活动",
    title: "想做一个校友资源整理贴",
    text: "先收集公开资源链接，避免搬运私人资料，后面交给审核。",
    images: [
      "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=720&q=80",
    ],
    stats: "74 浏览 · 8 收藏",
  },
];

export const historyItems = [
  "二手书交换",
  "Web 安全资料",
  "澳门通勤路线",
  "课程互助",
  "活动报名",
];
