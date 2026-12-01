// 全站信息集中在这里。凡是用〔〕括起来的都是占位，页面上会以虚线下划线标出，
// 设计师提供资料后直接替换文字即可；把值改成空字符串 '' 则该行在页面上隐藏。

export const site = {
  brand: 'SoDesign',
  title: 'SoDesign · 住宅室内设计',
  description: 'SoDesign 住宅室内设计工作室。从平面、动线、光与材料出发，做安静耐住的家。',
  tagline: '留一处开口，让日常进来。',
  taglineEn: 'Leave an opening, let everyday life in.',
  city: '广州',
  cityEn: 'Guangzhou',

  designer: {
    name: '〔设计师姓名〕',
    nameEn: '〔English Name〕',
    role: '主持设计师 · 创始人',
    portrait: '', // 例如 '/img/about/portrait-1280.webp'；留空显示占位框
    bio: [
      '〔一段 80–120 字的个人介绍：从业年限、教育或工作背景、为什么做住宅设计。〕',
      '〔第二段可写设计方法或一个让你坚持至今的念头。〕',
    ],
    facts: [
      { k: '从业', v: '〔N〕 年' },
      { k: '完成项目', v: '〔N〕 个' },
      { k: '服务区域', v: '〔广州 / 大湾区〕' },
    ],
  },

  contact: {
    wechat: '〔微信号〕',
    wechatQr: '', // 例如 '/img/about/wechat-qr.png'；留空显示占位框
    phone: '〔电话〕',
    email: '〔邮箱〕',
    xiaohongshu: '〔小红书号〕',
    address: '〔工作室地址〕',
  },

  icp: '〔粤ICP备XXXXXXXX号〕', // 用国内服务器上线时必须填写并链接到 beian.miit.gov.cn
};

export const isPlaceholder = (s: string) => /^〔.*〕/.test(s.trim());
