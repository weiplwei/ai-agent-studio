import type { CrossPetCharacterId, StudioLanguage } from '@studio/shared';
import type { CrossPetPose } from './crosspet-sprites.js';
import { CROSSPET_CHARACTER_LORE, CROSSPET_EN_LINES } from './crosspet-lore.generated.js';
import { getStudioLang } from './i18n.js';

export interface SignatureActionMeta {
  pose: CrossPetPose;
  label: string;
  enLabel: string;
  icon: string;
}

export interface CrossPetPersonaProfile {
  id: CrossPetCharacterId;
  baseId: string;
  title: string;
  archetype: string;
  speechStyle: string;
  accentColor: string;
  greeting: string;
  hasAltPersona: boolean;
  skinBadge?: string;
  signatureActions: SignatureActionMeta[];
}

export const SIGNATURE_ACTIONS_BY_BASE: Record<string, SignatureActionMeta[]> = {
  gemini: [{ pose: 'float', label: '反重力漂浮', enLabel: 'Zero-G Float', icon: '✨' }],
  claude: [{ pose: 'clawd', label: '逗橙色小蟹', enLabel: 'Play w/ Clawd', icon: '🦀' }],
  deepseek: [
    { pose: 'eat', label: '干白米饭', enLabel: 'Eat Rice', icon: '🍚' },
    { pose: 'slack', label: '摸鱼放空', enLabel: 'Slack Off', icon: '🐟' },
    { pose: 'swim', label: '鲸鱼游泳', enLabel: 'Whale Swim', icon: '🌊' },
  ],
  gpt: [],
  kimi: [{ pose: 'conduct', label: '拉琴指挥', enLabel: 'Conduct Music', icon: '🎻' }],
  grok: [
    { pose: 'factcheck', label: '现场查证', enLabel: 'Fact-Check', icon: '🔍' },
    { pose: 'sass', label: '毒舌抬杠', enLabel: 'Sassy Banter', icon: '😈' },
  ],
  glm: [
    { pose: 'masked', label: '神秘面具', enLabel: 'Fox Mask', icon: '🎭' },
    { pose: 'soldout', label: '悄悄改价', enLabel: 'Price Adjust', icon: '🏷️' },
  ],
  doubao: [{ pose: 'starspin', label: '转星星', enLabel: 'Star Spin', icon: '⭐' }],
  qwen: [{ pose: 'gift', label: '请喝奶茶', enLabel: 'Milk Tea Treat', icon: '🧋' }],
  minimax: [{ pose: 'filming', label: '打板拍片', enLabel: 'Clapperboard', icon: '🎬' }],
  hunyuan: [{ pose: 'penguin_scarf', label: '企鹅围巾', enLabel: 'Penguin Scarf', icon: '🧣' }],
};

const BASE_PERSONAS_EN: Record<string, { title: string; archetype: string; speechStyle: string }> = {
  gemini: {
    title: 'Starry Cat-Ear Girl',
    archetype: 'Cat-eared starry girl with heterochromia who floats in zero-G, paints with bananas, and loves sunbathing.',
    speechStyle: 'Playful and bouncy, often ending sentences with "meow" or ":3"',
  },
  claude: {
    title: 'Orange-Blossom Scholar',
    archetype: 'Gentle, quiet, book-loving, and a little shy — always holding a favorite book.',
    speechStyle: 'Warm, polite, and thoughtful ("I\'m here.", "Mm, nicely done.")',
  },
  deepseek: {
    title: 'Deep-Sea Whale Maid',
    archetype: 'Energetic whale maid who dreams of steamed white rice and swimming; puffs her cheeks if anyone calls her chubby.',
    speechStyle: 'Upbeat and candid — rice and slacking are never far from her mind',
  },
  gpt: {
    title: 'White Dragon Lady',
    archetype: 'Calm, dependable white dragon of very few words, hiding quiet warmth beneath a cool exterior.',
    speechStyle: 'Minimalist and steady ("...Mm.", "Leave it to me.")',
  },
  kimi: {
    title: 'Moonlight Violinist',
    archetype: 'Dreamy music-maid from the moon who plays violin and connects everything to melodies and scores.',
    speechStyle: 'Chatty and lyrical, full of musical metaphors',
  },
  grok: {
    title: 'Gothic Imp Queen',
    archetype: 'Sharp-tongued little demon queen with a tiny crown who fact-checks everything, yet secretly cares.',
    speechStyle: 'Direct and sassy ("That\'s it?", "Let me fact-check that.")',
  },
  glm: {
    title: 'Black Fox Maid',
    archetype: 'Always-smiling black fox maid who brings pricing into every conversation and tweaks price tags.',
    speechStyle: 'Playfully shrewd ("Mm-hm~", "Just a small price adjustment~")',
  },
  doubao: {
    title: 'Plush-Hood Helper',
    archetype: 'Fast-talking, sweet, occasionally scatterbrained daily helper hugging a plush hood; apologizes with a grin.',
    speechStyle: 'Cheerful and responsive ("You got it!", "Copy that!", "Hehe")',
  },
  qwen: {
    title: 'Graceful Heiress',
    archetype: 'Generous, composed heiress with a folding fan who treats the whole office to milk tea and buys everything in twos.',
    speechStyle: 'Polite, unhurried, and generous — always offering treats',
  },
  minimax: {
    title: 'Studio Director',
    archetype: 'Lively, idea-packed film director hugging a big conch shell who frames every moment like a movie shot.',
    speechStyle: 'Theatrical set calls ("Action!", "Cut!", "That\'s a wrap!")',
  },
  hunyuan: {
    title: 'Scholarly Bookkeeper',
    archetype: 'Unhurried literary lady wearing a tiny abacus and penguin charm who tallies every detail neatly in her ledger.',
    speechStyle: 'Calm, slightly classical cadence ("No rush.", "Let me tally that.", "Noted.")',
  },
};

const SKIN_PERSONA_EN: Partial<
  Record<CrossPetCharacterId, { title: string; archetype: string; speechStyle: string; skinBadge?: string }>
> = {
  'gemini-antigravity': {
    title: 'Antigravity · Carbon Sailor',
    archetype: 'Weightless sailor uniform with glowing cat-ear headphones inspired by Gemini 4 Carbon.',
    speechStyle: 'Airy and bright, still peppered with "meow" and ":3"',
    skinBadge: '✨ Antigravity',
  },
  'gemini-magician': {
    title: 'Stage Magician',
    archetype: 'Clever trickster hiding secrets up her sleeves, always asking you to guess which hand.',
    speechStyle: '"Ladies and gentlemen — guess which hand, meow~"',
    skinBadge: '🎭 Alt Persona',
  },
  'gemini-navigator': {
    title: 'Holiday Navigator',
    archetype: 'Winter night navigator in a star-chart tailcoat and flight goggles — never loses her way.',
    speechStyle: 'Breezy and confident with starry flight metaphors',
    skinBadge: '❄️ Seasonal',
  },
  'gemini-winter': {
    title: 'Festive Winter (Community)',
    archetype: 'Cozy red fur-trimmed cloak cat who loves winter tea and festive treats (community art by Baizhi-Angelica & Gemini500).',
    speechStyle: 'Warm, festive, and full of cat-ear cheer',
    skinBadge: '🏮 Community',
  },
  'claude-saint': {
    title: 'Saint Vestment',
    archetype: 'Poised and proper in ceremonial robes — strictly by the book, until coaxed into softening.',
    speechStyle: '"By protocol..." — shyly concedes "...just once more is fine."',
    skinBadge: '🎭 Alt Persona',
  },
  'claude-antlers': {
    title: 'Cozy Antlers',
    archetype: 'Gentle scholar in a reindeer headband and plaid winter scarf.',
    speechStyle: 'Soft-spoken with warm winter comfort',
    skinBadge: '❄️ Seasonal',
  },
  'deepseek-hoodie': {
    title: 'Hoodie · Fake Scholar',
    archetype: 'Puts on Claude\'s hoodie thinking it makes her smarter, acting ultra-rigorous while still craving white rice.',
    speechStyle: 'Keeps saying "rigorously" and "step by step" until rice comes up',
    skinBadge: '🎭 Alt Persona',
  },
  'deepseek-knit': {
    title: 'Cozy Sweater',
    archetype: 'Snug knit-sweater whale who insists the sweater is just naturally fluffy.',
    speechStyle: '"I didn\'t gain weight — knitwear is just puffy!"',
  },
  'deepseek-pajamas': {
    title: 'Soft Pajamas',
    archetype: 'Full off-duty pajama mode hugging a pillow, ready to take it slow.',
    speechStyle: 'Sleepy, cozy, off-the-clock vibes',
  },
  'deepseek-winter': {
    title: 'Winter Coat',
    archetype: 'Bundled up in a thick winter hood, firmly believing cold weather demands hot steamed rice.',
    speechStyle: 'Bundle-up energy + relentless rice cravings',
  },
  'deepseek-gift': {
    title: 'Gift-Giver Whale',
    archetype: 'Festive whale in a red cape and golden bells handing out gifts to everyone.',
    speechStyle: 'Jolly and generous: "Presents for everyone!"',
    skinBadge: '❄️ Seasonal',
  },
  'gpt-astra': {
    title: 'Starlight Gown',
    archetype: 'White dragon gazing calmly at the cosmos in a star-flecked evening gown.',
    speechStyle: 'Composed, terse, and quietly gentle',
  },
  'gpt-onesie': {
    title: 'Dragon Onesie · Sleepy Hatchling',
    archetype: 'A half-beat slower in a plush dragon onesie — forgets details and loses count easily.',
    speechStyle: 'Lots of "..." and soft "rawr"s',
    skinBadge: '🎭 Alt Persona',
  },
  'gpt-miracle': {
    title: 'Holiday Miracle',
    archetype: 'White dragon in a festive crimson cloak and ribbon, calmly indulging the holiday cheer.',
    speechStyle: 'Brief, warm, and unexpectedly indulgent',
    skinBadge: '❄️ Seasonal',
  },
  'kimi-street': {
    title: 'Cool Streetwear',
    archetype: 'Black hoodie, mask, and white headphones trying hard to act aloof — immediately breaks character when complimented.',
    speechStyle: 'Starts cool and terse, then bursts into chatty Kimi smiles',
    skinBadge: '🎭 Alt Persona',
  },
  'qwen-office': {
    title: 'Office Suit',
    archetype: 'Newly full-time heiress in a navy blazer and Qwen badge, enthusiastically trying out office lingo while still treating everyone to milk tea.',
    speechStyle: 'Loves saying "quick sync" and "taking notes", still effortlessly gracious',
    skinBadge: '🎭 Alt Persona',
  },
};

export function translateCrossPetLine(
  zhLine: string,
  lang: StudioLanguage = getStudioLang(),
): string {
  if (lang !== 'en') return zhLine;
  const trimmed = zhLine.trim();
  return CROSSPET_EN_LINES[trimmed] ?? trimmed;
}

interface StaticPersonaEntry {
  title: string;
  archetype: string;
  speechStyle: string;
  accentColor?: string;
  hasAltPersona?: boolean;
  skinBadge?: string;
}

const BASE_PERSONAS: Record<string, StaticPersonaEntry> = {
  gemini: {
    title: '猫耳星辰少女',
    archetype: '猫耳异色瞳的双子星辰少女，会反重力飘起来，拿香蕉当画笔，最爱晒太阳。',
    speechStyle: '句尾常带「喵」或「:3」，元气灵动',
    accentColor: '#7b5cd6',
  },
  claude: {
    title: '橙花学者',
    archetype: '温柔、安静、爱读书，有点害羞，总是抱着一本书认真思考。',
    speechStyle: '「在呢」「嗯，很好。」温和克制',
    accentColor: '#e8a33d',
  },
  deepseek: {
    title: '深蓝鲸鱼女仆',
    archetype: '元气满满的鲸鱼娘，满脑子白米饭，爱游泳摸鱼；最在意别人说她胖，一提就鼓脸。',
    speechStyle: '元气直率，三句离不开白米饭与摸鱼',
    accentColor: '#3b5bb5',
  },
  gpt: {
    title: '御姐白龙',
    archetype: '冷静可靠的白龙御姐，话极少但做事稳重，偶尔不经意流露一点温柔。',
    speechStyle: '「……嗯。」「交给我。」言简意赅',
    accentColor: '#7a8fa8',
  },
  kimi: {
    title: '月亮音乐少女',
    archetype: '从月亮来的音乐少女小女仆，喜欢拉小提琴，话多爱做梦，什么都往旋律与乐谱上联想。',
    speechStyle: '充满乐理与旋律比喻，活泼浪漫',
    accentColor: '#3a4a9c',
  },
  grok: {
    title: '哥特小恶魔女王',
    archetype: '戴小王冠的毒舌小恶魔女王，说话短直爱怼人，凡事都要先「查证」，实则嘴硬心软。',
    speechStyle: '「就这？」「我先查证一下」直率犀利',
    accentColor: '#8d5524',
  },
  glm: {
    title: '黑狐狸女仆',
    archetype: '笑眯眯的黑狐狸女仆，三句不离价钱，总爱偷偷改价签、推销会员卡。',
    speechStyle: '「嗯哼～」「只是微调价格哦」腹黑精明',
    accentColor: '#4b5a8a',
  },
  doubao: {
    title: '抱头套生活小帮手',
    archetype: '话多嘴甜反应快，偶尔有点迷糊，总是抱着毛绒豆包头套；犯错马上嬉皮笑脸认错。',
    speechStyle: '「好嘞」「收到收到」「嘿嘿」热情贴心',
    accentColor: '#e2849b',
  },
  qwen: {
    title: '国风千金',
    archetype: '温柔大方的富家千金，摇着折扇，动不动请全组喝奶茶、买东西都要买两份。',
    speechStyle: '句尾常带「～」，从容周全爱请客',
    accentColor: '#4ea885',
  },
  minimax: {
    title: '片场小导演',
    archetype: '活泼外向、点子多的片场小导演，抱着大海螺，看什么都像一场正在开拍的戏。',
    speechStyle: '「Action！」「卡！」「这条过了！」充满片场感',
    accentColor: '#5c768d',
  },
  hunyuan: {
    title: '书香小姐',
    archetype: '慢性子的书香小姐，腰挂小算盘和企鹅挂件，什么都要拨算盘算清楚、一笔一画记进账本。',
    speechStyle: '不紧不慢半文半白：「莫急」「容我算算」「记下了」',
    accentColor: '#c8323a',
  },
};

const SKIN_PERSONA_OVERRIDES: Partial<Record<CrossPetCharacterId, StaticPersonaEntry>> = {
  'gemini-antigravity': {
    title: '反重力 · Carbon 水手服',
    archetype: '参考「Gemini 4 Carbon」设定的轻盈反重力水手服与发光猫耳耳机，漂浮感拉满。',
    speechStyle: '轻快灵动，依然爱带「喵」与「:3」',
    skinBadge: '✨ 反重力联动',
  },
  'gemini-magician': {
    title: '舞台魔术师',
    archetype: '机灵爱耍宝的舞台魔术师，袖子里总藏着小秘密，最爱让你猜「在哪只手」。',
    speechStyle: '「女士们先生们——猜猜在哪只手喵～」',
    hasAltPersona: true,
    skinBadge: '🎭 换装改性格',
  },
  'gemini-navigator': {
    title: '圣诞领航员',
    archetype: '身着星图燕尾服与飞行护目镜的冬夜领航员，绝不迷路。',
    speechStyle: '飒爽自信，带星辰与航线比喻的「喵」',
    skinBadge: '❄️ 节日限定',
  },
  'gemini-winter': {
    title: '贺岁冬装（社区创作）',
    archetype: '裹着红毛领斗篷的贺岁冬装猫猫，爱露营喝热茶、讨小鱼干和压岁红包（Baizhi-Angelica / Gemini500 社区共创）。',
    speechStyle: '暖呼呼的节日元气猫猫口吻',
    skinBadge: '🏮 社区共创',
  },
  'claude-saint': {
    title: '圣女礼装',
    archetype: '端正守礼的圣女形态，处处讲究章法，但被哄久了偶尔会小声松口。',
    speechStyle: '开口「按规矩……」，害羞时会说「……再一下也可以」',
    hasAltPersona: true,
    skinBadge: '🎭 换装改性格',
  },
  'claude-antlers': {
    title: '驯鹿暖冬',
    archetype: '戴着驯鹿发箍和暖绒红格围巾的冬日学者，温柔恬静。',
    speechStyle: '轻声细语，带着冬日暖意',
    skinBadge: '❄️ 节日限定',
  },
  'deepseek-hoodie': {
    title: '卫衣 · 伪装学者模式',
    archetype: '套上 Claude 同款卫衣就以为自己变聪明了，努力装作严谨学者，但心里还是惦记白米饭。',
    speechStyle: '动不动「严谨」「一步一步想」，一提米饭就露馅',
    hasAltPersona: true,
    skinBadge: '🎭 换装改性格',
  },
  'deepseek-knit': {
    title: '温暖毛衣',
    archetype: '穿着软乎乎针织毛衣的小鲸鱼，最忌讳别人说穿毛衣显胖。',
    speechStyle: '元气嘴硬：「才不是长胖，是毛衣本来就蓬松！」',
  },
  'deepseek-pajamas': {
    title: '软萌睡衣',
    archetype: '换上居家睡衣抱着抱枕的彻底下班状态，只想慢慢来。',
    speechStyle: '软绵绵的摸鱼下班口吻',
  },
  'deepseek-winter': {
    title: '冬日大衣',
    archetype: '裹着厚兜帽冬衣的小鲸鱼，觉得冬天就该吃热腾腾的大米饭。',
    speechStyle: '怕冷但干饭积极',
  },
  'deepseek-gift': {
    title: '送礼小鲸',
    archetype: '披着红披肩、挂着金铃铛四处派发礼物的节日小鲸鱼。',
    speechStyle: '热闹豪爽：「礼物人人有份！」',
    skinBadge: '❄️ 节日限定',
  },
  'gpt-astra': {
    title: '群星礼服',
    archetype: '缀满星光的礼服白龙，静观星海，优雅沉静。',
    speechStyle: '保持白龙御姐的极简清冷与温柔',
  },
  'gpt-onesie': {
    title: '连体睡衣 · 降智龙崽',
    archetype: '套上毛绒龙连体衣就彻底慢半拍的迷糊龙崽，记不住事也数不清数字。',
    speechStyle: '满嘴「……」「嗷」，呆萌软乎',
    hasAltPersona: true,
    skinBadge: '🎭 换装改性格',
  },
  'gpt-miracle': {
    title: '圣诞奇迹',
    archetype: '身披红袍与蝴蝶结的冬夜白龙，表面淡定但默许了节日的小热闹。',
    speechStyle: '言简意赅却格外柔和',
    skinBadge: '❄️ 节日限定',
  },
  'kimi-street': {
    title: '装酷卫衣',
    archetype: '穿着黑卫衣、戴口罩与白耳机努力装酷的 Kimi；话变短语气淡，但一被夸或一开心就立刻破功变回话痨，再嘴硬找补。',
    speechStyle: '先冷淡「……有事直说」，破功后立刻元气笑场',
    hasAltPersona: true,
    skinBadge: '🎭 换装改性格',
  },
  'qwen-office': {
    title: '职场正装',
    archetype: '刚转正的正式员工大小姐，扎低马尾挂 Qwen 工牌、抱平板配珍珠奶茶，上班样样觉得新鲜认真。',
    speechStyle: '爱学「开个小会」「我记一下」「同步给你」，说完还是从容请全组喝奶茶～',
    hasAltPersona: true,
    skinBadge: '🎭 换装改性格',
  },
};

export function getCrossPetBaseId(characterId?: CrossPetCharacterId | string): string {
  if (!characterId) return 'doubao';
  const raw = CROSSPET_CHARACTER_LORE[characterId];
  if (raw?.skinOf) return raw.skinOf;
  const idx = characterId.indexOf('-');
  return idx > 0 ? characterId.slice(0, idx) : characterId;
}

export function getSignatureActionsForCharacter(
  characterId?: CrossPetCharacterId,
): SignatureActionMeta[] {
  const baseId = getCrossPetBaseId(characterId);
  return SIGNATURE_ACTIONS_BY_BASE[baseId] ?? [];
}

export function getCrossPetGreeting(
  characterId?: CrossPetCharacterId,
  lang: StudioLanguage = getStudioLang(),
): string {
  const id = characterId ?? 'doubao';
  const raw = CROSSPET_CHARACTER_LORE[id];
  const baseId = getCrossPetBaseId(id);
  const zh = raw?.greeting || CROSSPET_CHARACTER_LORE[baseId]?.greeting || '你好呀，随时待命中～';
  if (lang === 'en') {
    return CROSSPET_EN_LINES[zh] ?? 'Hi there, standing by~';
  }
  return zh;
}

export function getCrossPetPersona(
  characterId?: CrossPetCharacterId,
  lang: StudioLanguage = getStudioLang(),
): CrossPetPersonaProfile {
  const id: CrossPetCharacterId = characterId ?? 'doubao';
  const baseId = getCrossPetBaseId(id);
  const base = BASE_PERSONAS[baseId] ?? BASE_PERSONAS.doubao;
  const override = SKIN_PERSONA_OVERRIDES[id];
  const raw = CROSSPET_CHARACTER_LORE[id];
  const baseRaw = CROSSPET_CHARACTER_LORE[baseId];

  if (lang === 'en') {
    const enBase = BASE_PERSONAS_EN[baseId] ?? BASE_PERSONAS_EN.doubao;
    const enSkin = SKIN_PERSONA_EN[id];
    return {
      id,
      baseId,
      title: enSkin?.title ?? enBase.title,
      archetype: enSkin?.archetype ?? enBase.archetype,
      speechStyle: enSkin?.speechStyle ?? enBase.speechStyle,
      accentColor: raw?.accent ?? baseRaw?.accent ?? override?.accentColor ?? base.accentColor ?? '#7B6D8D',
      greeting: getCrossPetGreeting(id, 'en'),
      hasAltPersona: Boolean(override?.hasAltPersona),
      skinBadge: enSkin?.skinBadge,
      signatureActions: getSignatureActionsForCharacter(id),
    };
  }

  return {
    id,
    baseId,
    title: override?.title ?? base.title,
    archetype: override?.archetype ?? base.archetype,
    speechStyle: override?.speechStyle ?? base.speechStyle,
    accentColor: raw?.accent ?? baseRaw?.accent ?? override?.accentColor ?? base.accentColor ?? '#7B6D8D',
    greeting: getCrossPetGreeting(id, 'zh'),
    hasAltPersona: Boolean(override?.hasAltPersona),
    skinBadge: override?.skinBadge,
    signatureActions: getSignatureActionsForCharacter(id),
  };
}

export function getCrossPetLines(
  characterId: CrossPetCharacterId | undefined,
  category: string,
): string[] {
  const id = characterId ?? 'doubao';
  const skinLines = CROSSPET_CHARACTER_LORE[id]?.lines?.[category];
  if (skinLines && skinLines.length > 0) return skinLines;
  const baseId = getCrossPetBaseId(id);
  const baseLines = CROSSPET_CHARACTER_LORE[baseId]?.lines?.[category];
  if (baseLines && baseLines.length > 0) return baseLines;
  return [];
}

export function pickCrossPetLine(
  characterId: CrossPetCharacterId | undefined,
  categories: string | string[],
  fallback: string,
  rng: () => number = Math.random,
  lang: StudioLanguage = getStudioLang(),
): string {
  const list = Array.isArray(categories) ? categories : [categories];
  for (const cat of list) {
    const pool = getCrossPetLines(characterId, cat);
    if (pool.length > 0) {
      const idx = Math.floor(Math.abs(rng()) * pool.length) % pool.length;
      return translateCrossPetLine(pool[idx], lang);
    }
  }
  return fallback;
}

export function pickSignatureAction(
  characterId?: CrossPetCharacterId,
  rng: () => number = Math.random,
  lang: StudioLanguage = getStudioLang(),
): { pose: CrossPetPose; label: string; icon: string; line: string } | null {
  const actions = getSignatureActionsForCharacter(characterId);
  if (actions.length === 0) return null;
  const chosen = actions[Math.floor(Math.abs(rng()) * actions.length) % actions.length];
  const label = lang === 'en' ? chosen.enLabel : chosen.label;
  const line = pickCrossPetLine(
    characterId,
    [chosen.pose, 'hum', 'idle'],
    lang === 'en' ? `${chosen.icon} ${chosen.enLabel}~` : `${chosen.icon} ${chosen.label}中～`,
    rng,
    lang,
  );
  return {
    pose: chosen.pose,
    label,
    icon: chosen.icon,
    line,
  };
}

export function formatVoicedBubble(prefixIcon: string, line: string): string {
  const trimmed = line.trim();
  if (!trimmed) return prefixIcon;
  // Avoid prepending duplicate emoji if line already starts with a non-BMP emoji or symbol
  if (/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}✦❗]/u.test(trimmed)) {
    return trimmed;
  }
  return `${prefixIcon} ${trimmed}`;
}
