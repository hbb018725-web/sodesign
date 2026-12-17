// 案例的文字与编排。图片本身由 tools/build_images.py 生成，清单在 src/data/images.json。
// 〔〕为占位，待设计师确认。

export interface Project {
  slug: string;          // 与 images.config.json 中的 key 对应
  no: string;            // 序号
  name: string;          // 中文名
  nameEn: string;
  motto?: string;         // 名字的出处或注解
  summary: string;       // 列表页一句话
  meta: { k: string; v: string }[];
  intro: string[];       // 详情页开篇
  notes?: { k: string; v: string }[]; // 材料注记
  cover: string;         // 封面 image id
  homeCover?: string;    // 首页作品列表用的封面（避免与首屏重复）
  detail: string;        // 首页上的第二张小图
  /** 章节：按顺序列出 image id；layout 决定节奏 */
  chapters: {
    title: string;
    titleEn: string;
    lead?: string;
    rows: Row[];
  }[];
  /** 拖动对比（同机位、不同方案） */
  compare?: { title: string; lead: string; pairs: { a: string; b: string; caption: string }[]; labelA: string; labelB: string };
  drawingsLead?: string;
}

/** 版式：full 通栏；wide 宽幅偏左/右；pair 并排；trio 三联 */
export type Row =
  | { layout: 'full'; ids: [string]; caption?: string }
  | { layout: 'wide-l' | 'wide-r'; ids: [string]; caption?: string }
  | { layout: 'pair'; ids: [string, string]; caption?: string }
  | { layout: 'trio'; ids: [string, string, string]; caption?: string };

export const projects: Project[] = [
  {
    slug: 'heguang',
    no: '01',
    name: '和光',
    nameEn: 'Softened Light',
    motto: '「和其光，同其尘。」——《道德经》第四章',
    summary: '樱桃木、不反光的白墙与纸灯：让光变柔的平层住宅。',
    meta: [
      { k: '地点', v: '广州' },
      { k: '类型', v: '平层住宅' },
      { k: '面积', v: '〔约 N ㎡〕' },
      { k: '年份', v: '2026' },
      { k: '阶段', v: '〔方案 / 施工中 / 已完工〕' },
    ],
    intro: [
      '这间屋子不必太亮，把光收柔就好。',
      '樱桃木饰面与家具定下整屋的暖色，墙面留白、不反光；餐桌上方挂一盏圆纸灯，客厅立一盏落地灯，光落下来都不刺眼。走廊口装一扇木格玻璃门，客厅的长墙只放一条低矮的木柜，前面是一张墨绿色的布沙发。',
      '厨房吊柜的位置，做成一扇向上翻开的玻璃窗，墙上贴青绿色的方砖。做饭的人和客厅之间，只隔着一层光。',
    ],
    notes: [
      { k: '木', v: '樱桃木饰面与家具' },
      { k: '光', v: '圆纸灯、落地灯与柜底藏灯' },
      { k: '格', v: '木格玻璃门' },
      { k: '瓷', v: '青绿色方形瓷砖' },
    ],
    cover: 'living-1',
    homeCover: 'living-2',
    detail: 'kitchen',
    chapters: [
      {
        title: '起居',
        titleEn: 'Living',
        rows: [
          { layout: 'wide-r', ids: ['living-2'], caption: '电视墙旁立着一块打满圆孔的木板，右手边的壁龛里藏着灯。' },
        ],
      },
      {
        title: '餐与厨',
        titleEn: 'Dining & Kitchen',
        rows: [
          { layout: 'pair', ids: ['dining', 'entry'], caption: '左：餐桌、圆纸灯与带灯的壁龛。右：玄关的镜子与悬空鞋柜，柜底藏一条灯带。' },
          { layout: 'wide-l', ids: ['kitchen'], caption: '向上翻开的玻璃吊窗，把厨房和客厅连在一起。' },
        ],
      },
    ],
    drawingsLead: '全套施工图共 16 页。这里节选平面布置。',
  },
  {
    slug: 'linyin',
    no: '02',
    name: '林隐',
    nameEn: 'Hidden Grove',
    motto: '窗外是树，屋里是梁。',
    summary: '一排排木梁，一条齐腰的长窗：朝向树林的家。',
    meta: [
      { k: '地点', v: '〔城市〕' },
      { k: '类型', v: '〔住宅类型〕' },
      { k: '面积', v: '〔约 N ㎡〕' },
      { k: '年份', v: '〔年份〕' },
      { k: '阶段', v: '〔方案 / 施工中 / 已完工〕' },
    ],
    intro: [
      '窗外是一片树林。屋里没有多做装饰，只用一排木梁和一条长窗，把树影留在视线里。',
      '顶上的木梁依次排开，灯藏在梁与梁之间，光从缝隙里落下来。厨房开一条齐腰高的长窗，洗菜的时候正好看见树。整面木饰面墙把电器收进墙里，立面上只留木纹。',
      '满屋的木色和灰色石材之间，一组赭红色的餐椅最先被看见。',
    ],
    notes: [
      { k: '木', v: '木梁吊顶、整面木饰面' },
      { k: '石', v: '灰色石材地面、石材岛台' },
      { k: '光', v: '梁间藏灯、长条窗' },
      { k: '色', v: '赭红餐椅' },
    ],
    cover: 'living-2',
    detail: 'kitchen-1',
    chapters: [
      {
        title: '起居',
        titleEn: 'Living',
        rows: [
          { layout: 'pair', ids: ['living-1', 'living-4'], caption: '客厅。白色弧形沙发围出中间的空地，顶上的木梁一路排向窗边。' },
          { layout: 'wide-r', ids: ['living-3'], caption: '从客厅回望餐厨，一面木墙把两处分开。' },
        ],
      },
      {
        title: '餐与厨',
        titleEn: 'Dining & Kitchen',
        lead: '餐桌、石材岛台，和一条看树的窗。',
        rows: [
          { layout: 'full', ids: ['dining-1'] },
          { layout: 'pair', ids: ['dining-2', 'dining-4'] },
          { layout: 'wide-l', ids: ['kitchen-1'], caption: '齐腰高的长窗。水槽前就是树林。' },
          { layout: 'pair', ids: ['dining-3', 'kitchen-2'] },
        ],
      },
      {
        title: '过道',
        titleEn: 'Passage',
        lead: '走廊、楼梯，还有一块留给绿植的角落。',
        rows: [
          { layout: 'trio', ids: ['passage-1', 'passage-2', 'passage-3'], caption: '玻璃砖墙把光滤成一格一格；楼梯旁留出一方种植池。' },
        ],
      },
    ],
  },
  {
    slug: 'tongyan',
    no: '03',
    name: '同檐',
    nameEn: 'Under One Eave',
    motto: '三代人，一个屋檐。',
    summary: '三层独栋，三代同住：一层共处，楼上各自起居。',
    meta: [
      { k: '地点', v: '〔城市〕' },
      { k: '类型', v: '三层独栋 · 屋顶露台' },
      { k: '面积', v: '〔约 N ㎡〕' },
      { k: '年份', v: '〔2024〕' },
      { k: '阶段', v: '〔方案 / 施工中 / 已完工〕' },
    ],
    intro: [
      '祖辈、父母、孩子，住在同一栋房子里，但需要的东西不一样：有人要热闹，有人要安静，有人要一块可以把玩具摊满的地。',
      '一层是全家共用的地方：客餐厅、中西厨连成一片，书房外是种着一棵树的小院，楼梯下留给孩子玩。二层是长辈房和两间小孩房，配套卫与水吧，小孩房的衣柜开出一个房子形状的小龛。三层是主卧、衣帽间、主卫和一间带茶桌的书房，另有一间儿童房。再往上是屋顶露台，和一间天幕下的餐厅。',
      '浅色木饰面、灰色大理石地面和暖色灯带从一楼延续到三楼。楼上楼下住法不同，走进去仍是同一个家。',
    ],
    notes: [
      { k: '木', v: '浅色木饰面、鱼骨拼 / 工字拼地板' },
      { k: '石', v: '灰色大理石地面' },
      { k: '光', v: '暖色灯带' },
      { k: '动', v: '楼梯旁设电梯，方便长辈上下' },
    ],
    cover: 'f1-living-1',
    detail: 'f1-study-1',
    chapters: [
      {
        title: '一层 · 共处',
        titleEn: '1F · Together',
        lead: '客厅、餐厅与中西厨连成一片。',
        rows: [
          { layout: 'pair', ids: ['f1-living-2', 'f1-dining'] },
          { layout: 'wide-r', ids: ['f1-living-3'] },
          { layout: 'wide-l', ids: ['f1-study-1'], caption: '书房朝向内院的一棵树。' },
          { layout: 'trio', ids: ['f1-study-2', 'f1-kitchen', 'f1-stair-2'] },
          { layout: 'full', ids: ['f1-stair-1'], caption: '楼梯下方留作孩子的角落，玩具可以随时摊开。' },
        ],
      },
      {
        title: '二层 · 长辈与孩子',
        titleEn: '2F · Elders & Children',
        lead: '长辈房、两间小孩房与水吧；小孩房的衣柜开出一个房子形状的龛。',
        rows: [
          { layout: 'wide-l', ids: ['f2-elder-1'] },
          { layout: 'pair', ids: ['f2-elder-2', 'f2-bath'] },
          { layout: 'wide-r', ids: ['f2-kid-a-2'], caption: '小孩房的衣柜开出一个房子形状的龛。' },
          { layout: 'trio', ids: ['f2-kid-a-1', 'f2-kid-b', 'f2-bar'] },
        ],
      },
      {
        title: '三层 · 主人',
        titleEn: '3F · Owners',
        lead: '主卧、衣帽间、主卫与带茶桌的书房，另有一间儿童房。',
        rows: [
          { layout: 'full', ids: ['f3-master-1'] },
          { layout: 'wide-l', ids: ['f3-master-3'] },
          { layout: 'wide-r', ids: ['f3-dressing'], caption: '梳妆台与玻璃门的衣帽间。' },
          { layout: 'pair', ids: ['f3-tea', 'f3-study'] },
          { layout: 'pair', ids: ['f3-bath', 'f3-kid'] },
        ],
      },
    ],
    compare: {
      title: '同一间卧室，两种地板',
      lead: '同一间主卧、同一个角度，试了鱼骨拼与工字拼两种地板。拖动中线比较：鱼骨拼更有方向感，工字拼更安静。',
      labelA: '鱼骨拼',
      labelB: '工字拼',
      pairs: [
        { a: 'cmp-herring-1', b: 'cmp-brick-1', caption: '沿衣柜望向床' },
        { a: 'f3-master-2', b: 'cmp-brick-2', caption: '正对床头' },
      ],
    },
    drawingsLead: '全套施工图共 45 页，这里节选各层平面布置，包括效果图里没有出现的屋顶。',
  },
];

export const getProject = (slug: string) => projects.find((p) => p.slug === slug);

// 一个案例在作品页上实际出现的全部效果图（封面 + 各章节 + 对比图）。
// 首页的张数与竖条带、作品页的「图像 N 张」都从这里算，两处口径一致。
export const shownImageIds = (p: Project): string[] => [
  ...new Set([
    p.cover,
    ...p.chapters.flatMap((c) => c.rows.flatMap((r) => r.ids as string[])),
    ...(p.compare?.pairs.flatMap((x) => [x.a, x.b]) ?? []),
  ]),
];
