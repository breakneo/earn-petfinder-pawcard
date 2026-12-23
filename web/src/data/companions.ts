import type { PetProfile, ShelterBuddy, SupportTier } from "../types";

/**
 * Four original procedural presets for instant zero-upload experience.
 * Zero competition dataset photos or rows.
 */
export const PET_PRESETS: PetProfile[] = [
  {
    id: "preset-mochi",
    name: "Mochi",
    nameZh: "麻薯",
    species: "cat",
    palette: {
      primary: "#E08E45",
      secondary: "#F7D9B4",
      accent: "#7A4520",
      rgbNormalized: [0.88, 0.56, 0.27],
    },
    traits: { goofy: 76, shy: 24, cuddly: 84 },
    photoDataUrl: null,
    sourceLabel: "Studio Preset · Ginger Loaf",
    sourceLabelZh: "工坊预设 · 暖橘团子",
    metrics: {
      brightness: 0.68,
      contrast: 0.58,
      centerBalance: 0.89,
      sharpness: 0.82,
      dhashHex: "4c92a7e13b05d8f2",
      isDuplicate: false,
      duplicateDistance: null,
    },
    tips: [
      "Soft window light keeps warm ginger stripes crisp and inviting.",
      "Eye-level framing brings out playful whisker expression right away.",
    ],
  },
  {
    id: "preset-soot",
    name: "Soot",
    nameZh: "小煤球",
    species: "cat",
    palette: {
      primary: "#2C303A",
      secondary: "#656D7D",
      accent: "#E8B75D",
      rgbNormalized: [0.17, 0.19, 0.23],
    },
    traits: { goofy: 42, shy: 74, cuddly: 78 },
    photoDataUrl: null,
    sourceLabel: "Studio Preset · Midnight Loaf",
    sourceLabelZh: "工坊预设 · 午夜黑猫",
    metrics: {
      brightness: 0.41,
      contrast: 0.44,
      centerBalance: 0.84,
      sharpness: 0.75,
      dhashHex: "91f02b44c68e13a9",
      isDuplicate: false,
      duplicateDistance: null,
    },
    tips: [
      "Place dark-coated cats beside a bright blanket or sunny sill so their eyes sparkle.",
      "Hold a quiet feather near the lens to catch an alert, curious ear tilt.",
    ],
  },
  {
    id: "preset-biscuit",
    name: "Biscuit",
    nameZh: "小饼干",
    species: "dog",
    palette: {
      primary: "#C98D4F",
      secondary: "#F6E8D3",
      accent: "#5A3A21",
      rgbNormalized: [0.79, 0.55, 0.31],
    },
    traits: { goofy: 88, shy: 16, cuddly: 72 },
    photoDataUrl: null,
    sourceLabel: "Studio Preset · Sunny Pup",
    sourceLabelZh: "工坊预设 · 阳光小狗",
    metrics: {
      brightness: 0.72,
      contrast: 0.64,
      centerBalance: 0.87,
      sharpness: 0.84,
      dhashHex: "2a77c509e143fb60",
      isDuplicate: false,
      duplicateDistance: null,
    },
    tips: [
      "Great outdoor warmth, keeping a tiny bit of breathing room above both ears.",
      "Snapping right after a short walk catches a relaxed, happy grin.",
    ],
  },
  {
    id: "preset-pebble",
    name: "Pebble",
    nameZh: "鹅卵石",
    species: "cat",
    palette: {
      primary: "#8A96A3",
      secondary: "#DFE5EB",
      accent: "#46515D",
      rgbNormalized: [0.54, 0.59, 0.64],
    },
    traits: { goofy: 54, shy: 58, cuddly: 88 },
    photoDataUrl: null,
    sourceLabel: "Studio Preset · Silver Tabby",
    sourceLabelZh: "工坊预设 · 银灰虎斑",
    metrics: {
      brightness: 0.62,
      contrast: 0.52,
      centerBalance: 0.82,
      sharpness: 0.79,
      dhashHex: "e3b1705d88294cfa",
      isDuplicate: false,
      duplicateDistance: null,
    },
    tips: [
      "Neutral wood or leafy greens behind silver fur make soft markings stand out.",
      "A gentle close-up highlights calm eyes without crowding the frame.",
    ],
  },
];

/**
 * Eight completely original illustrative shelter companions.
 * RULE 4B: Zero competition dataset photos or rows.
 * Feature vectors align with pawcard_weights.json `feature_names` for live client-side urgency scoring.
 */
export const ILLUSTRATIVE_SHELTER_BUDDIES: ShelterBuddy[] = [
  {
    id: "buddy-charcoal",
    name: "Charcoal",
    nameZh: "小炭球",
    species: "cat",
    ageMonths: 68,
    coatNoteEn: "Senior velvet-black coat · 5.5 yrs",
    coatNoteZh: "资深丝绒黑猫 · 5岁半",
    shelterRegion: "Klang Valley Foster Home (Illustrative)",
    shelterRegionZh: "巴生谷寄养之家（演示档案）",
    palette: {
      primary: "#262B33",
      secondary: "#5B6472",
      accent: "#F0B94E",
      rgbNormalized: [0.15, 0.17, 0.20],
    },
    traits: { goofy: 38, shy: 72, cuddly: 85 },
    storyEn:
      "A quiet bookshelf supervisor who blinks slowly when you read aloud. Dark-coated seniors wait twice as long for visits, yet settle in within days.",
    storyZh:
      "喜欢守在书架旁的温柔慢热黑猫，听人轻声说话会慢慢眨眼。深色毛发的大龄猫咪常常等待更久，却最懂陪伴。",
    waitDays: 146,
    // [is_cat, age/36, senior, dark, large, fur, vacc, dew, ster, health_issue, qty, fee, photo/6, video, desc_log, multi_color]
    featureVector: [1, 1.89, 1, 1, 0, 0.2, 1, 1, 1, 0, 0, 0, 0.33, 0, 0.78, 0],
    careItems: [
      { id: "v1", labelEn: "Senior Dental & Wellness Check", labelZh: "大龄口腔与体检", goalUsd: 24, fundedUsd: 8 },
      { id: "v2", labelEn: "14-Day Soft Kidney-Care Meals", labelZh: "14天温润护肾湿粮", goalUsd: 16, fundedUsd: 6 },
      { id: "v3", labelEn: "Annual Booster Vaccine", labelZh: "年度加强疫苗", goalUsd: 12, fundedUsd: 5 },
    ],
  },
  {
    id: "buddy-marmalade",
    name: "Marmalade",
    nameZh: "橘子酱",
    species: "cat",
    ageMonths: 52,
    coatNoteEn: "Warm amber tabby · 4 yrs",
    coatNoteZh: "暖橘虎斑 · 4岁",
    shelterRegion: "Penang Community Shelter (Illustrative)",
    shelterRegionZh: "槟城社区救助站（演示档案）",
    palette: {
      primary: "#D97F38",
      secondary: "#F6D4A7",
      accent: "#75401C",
      rgbNormalized: [0.85, 0.50, 0.22],
    },
    traits: { goofy: 78, shy: 26, cuddly: 86 },
    storyEn:
      "Greets every volunteer with a chirpy trill and loves sunbathing by the porch door. Ready for a cozy windowsill and a daily brush.",
    storyZh:
      "每次见到志愿者都会咕噜打招呼，最爱在门廊晒太阳，正盼着一扇属于自己的暖窗台。",
    waitDays: 112,
    featureVector: [1, 1.44, 1, 0, 0, 0.4, 1, 1, 0, 0, 0, 0, 0.33, 0, 0.72, 1],
    careItems: [
      { id: "m1", labelEn: "Spay / Neuter Clinic Voucher", labelZh: "绝育手术资助券", goalUsd: 28, fundedUsd: 11 },
      { id: "m2", labelEn: "Core Vaccines & Flea Care", labelZh: "基础疫苗与驱虫", goalUsd: 18, fundedUsd: 14 },
      { id: "m3", labelEn: "14-Day Cozy Pantry Pack", labelZh: "14天营养猫粮包", goalUsd: 15, fundedUsd: 4 },
    ],
  },
  {
    id: "buddy-maple",
    name: "Maple",
    nameZh: "枫糖",
    species: "dog",
    ageMonths: 64,
    coatNoteEn: "Golden-tan village mix · 5 yrs",
    coatNoteZh: "暖棕田园犬 · 5岁",
    shelterRegion: "Johor Sanctuary Yard (Illustrative)",
    shelterRegionZh: "柔佛护生庭院（演示档案）",
    palette: {
      primary: "#BA7D45",
      secondary: "#EFE0C9",
      accent: "#55361E",
      rgbNormalized: [0.73, 0.49, 0.27],
    },
    traits: { goofy: 82, shy: 22, cuddly: 79 },
    storyEn:
      "A gentle adult camp-dog who already walks calmly on a loose leash and rests her chin on your shoe during rainstorms.",
    storyZh:
      "性格稳重的暖心大狗狗，散步绝不爆冲，下雨时会把下巴轻轻搭在你脚背上取暖。",
    waitDays: 168,
    featureVector: [0, 1.78, 1, 0, 1, 0.2, 1, 1, 0, 0, 0, 0, 0.17, 0, 0.75, 1],
    careItems: [
      { id: "mp1", labelEn: "Spay & Recovery Care", labelZh: "绝育与术后护理", goalUsd: 35, fundedUsd: 12 },
      { id: "mp2", labelEn: "Heartworm & Tick Shield", labelZh: "心丝虫与体外驱虫", goalUsd: 18, fundedUsd: 5 },
      { id: "mp3", labelEn: "14-Day Joint-Friendly Kibble", labelZh: "14天关节呵护主粮", goalUsd: 20, fundedUsd: 8 },
    ],
  },
  {
    id: "buddy-misty",
    name: "Misty",
    nameZh: "薄雾",
    species: "cat",
    ageMonths: 46,
    coatNoteEn: "Silver-blue soft tabby · 3.8 yrs",
    coatNoteZh: "银蓝温柔虎斑 · 近4岁",
    shelterRegion: "Ipoh Foster Collective (Illustrative)",
    shelterRegionZh: "怡保寄养互助点（演示档案）",
    palette: {
      primary: "#7D8B99",
      secondary: "#D8E0E8",
      accent: "#3E4A56",
      rgbNormalized: [0.49, 0.55, 0.60],
    },
    traits: { goofy: 48, shy: 62, cuddly: 88 },
    storyEn:
      "Prefers calm afternoons and soft blankets. Once she trusts your voice, she curls into a neat silver crescent beside your laptop.",
    storyZh:
      "偏爱安静午后与柔软毛毯，熟悉你的声音后就会蜷成弯弯的银色月亮陪你工作。",
    waitDays: 129,
    featureVector: [1, 1.28, 1, 0, 0, 0.6, 1, 1, 1, 1, 0, 0, 0.33, 0, 0.70, 1],
    careItems: [
      { id: "ms1", labelEn: "Ear-Mite & Gentle Vet Follow-Up", labelZh: "耳道护理与复查", goalUsd: 22, fundedUsd: 7 },
      { id: "ms2", labelEn: "Core Vaccine Refill", labelZh: "核心疫苗补打", goalUsd: 12, fundedUsd: 4 },
      { id: "ms3", labelEn: "14-Day Calming Meal Pack", labelZh: "14天温和营养餐", goalUsd: 15, fundedUsd: 5 },
    ],
  },
  {
    id: "buddy-shadow",
    name: "Shadow",
    nameZh: "墨影",
    species: "dog",
    ageMonths: 76,
    coatNoteEn: "Midnight-black gentle hound · 6 yrs",
    coatNoteZh: "温柔黑毛长耳犬 · 6岁",
    shelterRegion: "Selangor Community Care (Illustrative)",
    shelterRegionZh: "雪兰莪社区照护点（演示档案）",
    palette: {
      primary: "#2C2E35",
      secondary: "#6C707D",
      accent: "#D9A452",
      rgbNormalized: [0.17, 0.18, 0.21],
    },
    traits: { goofy: 52, shy: 64, cuddly: 80 },
    storyEn:
      "A loyal elder gentleman with silver eyebrows who loves slow park strolls and polite biscuit catches.",
    storyZh:
      "带着银色小眉毛的忠厚大叔犬，最爱慢悠悠逛公园和稳稳接住小饼干。",
    waitDays: 194,
    featureVector: [0, 2.11, 1, 1, 1, 0.2, 0, 1, 0, 1, 0, 0, 0.17, 0, 0.68, 0],
    careItems: [
      { id: "sh1", labelEn: "Senior Joint & Mobility Check", labelZh: "大龄关节与体检", goalUsd: 30, fundedUsd: 9 },
      { id: "sh2", labelEn: "Full Vaccine & Deworming", labelZh: "全套疫苗与驱虫", goalUsd: 18, fundedUsd: 6 },
      { id: "sh3", labelEn: "14-Day Warm Stew Meals", labelZh: "14天暖心主食罐", goalUsd: 18, fundedUsd: 4 },
    ],
  },
  {
    id: "buddy-sesame",
    name: "Sesame",
    nameZh: "黑芝麻",
    species: "cat",
    ageMonths: 40,
    coatNoteEn: "Tuxedo tripod explorer · 3.3 yrs",
    coatNoteZh: "三脚奶牛探险家 · 3岁",
    shelterRegion: "Melaka Rescue House (Illustrative)",
    shelterRegionZh: "马六甲救助小屋（演示档案）",
    palette: {
      primary: "#3D424A",
      secondary: "#ECEAE4",
      accent: "#D97F4A",
      rgbNormalized: [0.24, 0.26, 0.29],
    },
    traits: { goofy: 84, shy: 30, cuddly: 74 },
    storyEn:
      "Three paws never slowed Sesame down, and he still climbs the lowest hammock first whenever a treat tin opens.",
    storyZh:
      "三条腿丝毫挡不住小芝麻的热情，永远第一个跳上小吊床，一听见零食罐就欢呼。",
    waitDays: 138,
    featureVector: [1, 1.11, 1, 1, 0, 0.2, 1, 1, 1, 1, 0, 0, 0.5, 0, 0.76, 1],
    careItems: [
      { id: "se1", labelEn: "Physio Check & Soft Ramp Fund", labelZh: "步态复查与软垫", goalUsd: 24, fundedUsd: 10 },
      { id: "se2", labelEn: "Annual Health Booster", labelZh: "年度健康加强针", goalUsd: 12, fundedUsd: 4 },
      { id: "se3", labelEn: "14-Day Protein Meal Pack", labelZh: "14天高蛋白主粮", goalUsd: 15, fundedUsd: 6 },
    ],
  },
  {
    id: "buddy-clover",
    name: "Clover",
    nameZh: "三叶草",
    species: "dog",
    ageMonths: 44,
    coatNoteEn: "Cream-and-honey mixed pup · 3.6 yrs",
    coatNoteZh: "奶油蜂蜜田园犬 · 3岁半",
    shelterRegion: "Kuching Kindness Foster (Illustrative)",
    shelterRegionZh: "古晋善意寄养屋（演示档案）",
    palette: {
      primary: "#D6B78A",
      secondary: "#F7EFE0",
      accent: "#6B5237",
      rgbNormalized: [0.84, 0.72, 0.54],
    },
    traits: { goofy: 66, shy: 45, cuddly: 90 },
    storyEn:
      "Soft cream ears and the world's gentlest paw-shake. Clover loves curling near children reading on the living room rug.",
    storyZh:
      "拥有软绵绵的奶油耳朵和最轻柔的握手礼，最爱蜷在客厅地毯边陪人看书。",
    waitDays: 98,
    featureVector: [0, 1.22, 1, 0, 0, 0.4, 1, 1, 0, 0, 0, 0, 0.5, 0, 0.73, 1],
    careItems: [
      { id: "cl1", labelEn: "Spay / Neuter Voucher", labelZh: "绝育资助券", goalUsd: 30, fundedUsd: 14 },
      { id: "cl2", labelEn: "Core Vaccines & Microchip", labelZh: "疫苗与微芯片登记", goalUsd: 16, fundedUsd: 6 },
      { id: "cl3", labelEn: "14-Day Balanced Meals", labelZh: "14天均衡营养粮", goalUsd: 16, fundedUsd: 7 },
    ],
  },
  {
    id: "buddy-nutmeg",
    name: "Nutmeg",
    nameZh: "肉豆蔻",
    species: "dog",
    ageMonths: 84,
    coatNoteEn: "Warm chestnut senior · 7 yrs",
    coatNoteZh: "暖栗色大龄暖男 · 7岁",
    shelterRegion: "Kota Kinabalu Haven (Illustrative)",
    shelterRegionZh: "亚庇暖心驿站（演示档案）",
    palette: {
      primary: "#8C583A",
      secondary: "#DFC3A6",
      accent: "#3F2617",
      rgbNormalized: [0.55, 0.35, 0.23],
    },
    traits: { goofy: 34, shy: 52, cuddly: 92 },
    storyEn:
      "A calm grandpa dog who naps through afternoon thunderstorms and greets mornings with one polite tail thump.",
    storyZh:
      "稳重的老爷爷狗狗，雷雨午后会安稳打盹，每个清晨都会礼貌地摇一下尾巴问好。",
    waitDays: 210,
    featureVector: [0, 2.33, 1, 0, 1, 0.2, 1, 1, 1, 1, 0, 0, 0.17, 0, 0.74, 1],
    careItems: [
      { id: "nu1", labelEn: "Senior Blood Panel & Care", labelZh: "大龄血液体检护理", goalUsd: 32, fundedUsd: 10 },
      { id: "nu2", labelEn: "Orthopedic Nap Cushion", labelZh: "护脊午睡软垫支持", goalUsd: 18, fundedUsd: 6 },
      { id: "nu3", labelEn: "14-Day Senior Soft Food", labelZh: "14天大龄软质餐包", goalUsd: 18, fundedUsd: 5 },
    ],
  },
];

export const SUPPORT_TIERS: SupportTier[] = [
  {
    id: "seasonal_frame",
    priceUsd: 2,
    craftCostUsd: 0,
    titleEn: "Seasonal Blossom Frame",
    titleZh: "季节限定动态卡框",
    perkEn:
      "Locally rendered ($0 production cost): sunlit gold double-border and drifting petals on your PawCard and PNG export.",
    perkZh:
      "本地生成（0 制作成本）：为你的爪迹藏卡与导出纪念图解锁暖金双线卡框与飘落花瓣。",
  },
  {
    id: "guardian_seal",
    priceUsd: 3,
    craftCostUsd: 0,
    titleEn: "Guardian Certificate",
    titleZh: "鎏金守护",
    perkEn:
      "Locally rendered ($0 production cost): downloadable Gilded Guardian Certificate (with QR & dual portraits) plus embossed paw wax seal nameplate.",
    perkZh:
      "本地生成（0 制作成本）：颁发可下载高清鎏金守护证书（双宠肖像与可扫救助码），并点亮立体爪印火漆铭牌。",
  },
  {
    id: "dual_pet_film",
    priceUsd: 5,
    craftCostUsd: 0.25,
    titleEn: "Dual-Pet Film Pack",
    titleZh: "专属合拍包",
    perkEn:
      "Includes all $3 Guardian Certificate & wax seal perks, plus a custom 4s dual-pet film from your photos (only tier with $0.25 film production cost).",
    perkZh:
      "含全部 3 美元鎏金证书与火漆铭牌权益，并按实拍照片按需定制 4 秒双宠合拍短片（仅本档含 0.25 美元短片制作费）。",
  },
];
