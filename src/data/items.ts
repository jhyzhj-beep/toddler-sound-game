export type ThemeId = string;
export type ItemTheme = string;
export type LanguageMode = 'zh' | 'en' | 'bilingual';
export type CardCountSetting = 2 | 3 | 4 | 'auto';
export type AiProviderMode = 'free' | 'siliconflow';

export interface GameItem {
  id: string;
  theme: ItemTheme;
  zhName: string;
  enName: string;
  zhPrompt: string;
  enPrompt: string;
  zhPraise: string;
  enPraise: string;
  image: string;
  bgTint: string;
  borderTint: string;
  isCustom?: boolean;
  imagePrompt?: string;
  enImagePrompt?: string;
}

export interface ThemeMeta {
  id: ThemeId;
  zhTitle: string;
  enTitle: string;
  subtitle: string;
  cardBg: string;
  cardBorder: string;
  accent: string;
  previewIds: string[];
  previewImages?: string[];
  itemCount?: number;
  isCustom?: boolean;
}

export interface GameSettings {
  language: LanguageMode;
  cardCount: CardCountSetting;
  eggInterval: number;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  hintAfterTwoMisses: boolean;
  clonedVoiceUri?: string;
  clonedVoiceName?: string;
  clonedVoiceEnabled: boolean;
  siliconFlowApiKey?: string;
  aiProvider: AiProviderMode;
  llmModel: string;
  imageModel: string;
  hiddenThemeIds: string[];
}

export interface EasterEggPhoto {
  id: string;
  src: string;
  caption: string;
  source: 'bundled' | 'local';
}

export const DEFAULT_LLM_MODEL = 'Qwen/Qwen3-30B-A3B-Instruct-2507';
export const DEFAULT_IMAGE_MODEL = 'Kwai-Kolors/Kolors';

export const DEFAULT_SETTINGS: GameSettings = {
  language: 'zh',
  cardCount: 2,
  eggInterval: 3,
  soundEnabled: true,
  voiceEnabled: true,
  hintAfterTwoMisses: true,
  clonedVoiceEnabled: true,
  aiProvider: 'free',
  llmModel: DEFAULT_LLM_MODEL,
  imageModel: DEFAULT_IMAGE_MODEL,
  hiddenThemeIds: [],
};

export const PRAISE_RECORDING_KEY = '__praise__';
export const DEFAULT_EGG_CAPTION = '哇！宝宝太棒啦！';
export const DEFAULT_TROPHY_IMAGE = './assets/default-trophy.jpg';

export const THEMES: ThemeMeta[] = [
  {
    id: 'animals',
    zhTitle: '可爱动物',
    enTitle: 'Animals',
    subtitle: '小马、小猫、小狗、奶牛',
    cardBg: 'bg-[#FFF0DB]',
    cardBorder: 'border-[#F7B977]',
    accent: 'text-[#D97706]',
    previewIds: ['horse', 'cat'],
  },
  {
    id: 'fruits',
    zhTitle: '美味水果',
    enTitle: 'Fruits',
    subtitle: '苹果、香蕉、草莓、西瓜',
    cardBg: 'bg-[#FFE8EC]',
    cardBorder: 'border-[#F99DB0]',
    accent: 'text-[#E11D48]',
    previewIds: ['strawberry', 'banana'],
  },
  {
    id: 'vehicles',
    zhTitle: '交通工具',
    enTitle: 'Vehicles',
    subtitle: '小汽车、火车、飞机、轮船',
    cardBg: 'bg-[#E3F3FF]',
    cardBorder: 'border-[#89C7F7]',
    accent: 'text-[#0284C7]',
    previewIds: ['car', 'airplane'],
  },
  {
    id: 'all',
    zhTitle: '全部混合',
    enTitle: 'Mix All',
    subtitle: '12个图案大挑战',
    cardBg: 'bg-[#EFE8FF]',
    cardBorder: 'border-[#BFA4F5]',
    accent: 'text-[#7C3AED]',
    previewIds: ['horse', 'airplane'],
  },
];

export const GAME_ITEMS: GameItem[] = [
  // Animals (4)
  {
    id: 'horse',
    theme: 'animals',
    zhName: '小马',
    enName: 'Horse',
    zhPrompt: '哪一个是小马呀？',
    enPrompt: 'Where is the horse?',
    zhPraise: '太棒啦！这就是小马！',
    enPraise: 'Yay! That is the horse!',
    image: './assets/cards/horse.jpg',
    bgTint: '#FFF6E8',
    borderTint: '#F4C08A',
  },
  {
    id: 'cat',
    theme: 'animals',
    zhName: '小猫',
    enName: 'Cat',
    zhPrompt: '找一找小猫在哪里？',
    enPrompt: 'Where is the cat?',
    zhPraise: '真聪明！这是小猫，喵喵！',
    enPraise: 'Great job! That is the cat!',
    image: './assets/cards/cat.jpg',
    bgTint: '#FFF1E0',
    borderTint: '#F5B57C',
  },
  {
    id: 'dog',
    theme: 'animals',
    zhName: '小狗',
    enName: 'Dog',
    zhPrompt: '哪一个是小狗呀？',
    enPrompt: 'Where is the dog?',
    zhPraise: '答对啦！这是小狗，汪汪！',
    enPraise: 'Awesome! That is the dog!',
    image: './assets/cards/dog.jpg',
    bgTint: '#FFF8E1',
    borderTint: '#F1C86A',
  },
  {
    id: 'cow',
    theme: 'animals',
    zhName: '奶牛',
    enName: 'Cow',
    zhPrompt: '点一点奶牛在哪里？',
    enPrompt: 'Where is the cow?',
    zhPraise: '太厉害啦！这是奶牛，哞哞！',
    enPraise: 'Hooray! That is the cow!',
    image: './assets/cards/cow.jpg',
    bgTint: '#F3F7EC',
    borderTint: '#B6D094',
  },

  // Fruits (4)
  {
    id: 'apple',
    theme: 'fruits',
    zhName: '苹果',
    enName: 'Apple',
    zhPrompt: '哪一个是苹果呀？',
    enPrompt: 'Where is the apple?',
    zhPraise: '真棒！这是红红的苹果！',
    enPraise: 'Yay! That is the apple!',
    image: './assets/cards/apple.jpg',
    bgTint: '#FFECEE',
    borderTint: '#F49EA7',
  },
  {
    id: 'banana',
    theme: 'fruits',
    zhName: '香蕉',
    enName: 'Banana',
    zhPrompt: '找一找香蕉在哪里？',
    enPrompt: 'Where is the banana?',
    zhPraise: '太聪明啦！这是黄黄的香蕉！',
    enPraise: 'Great job! That is the banana!',
    image: './assets/cards/banana.jpg',
    bgTint: '#FFFBE2',
    borderTint: '#F0D066',
  },
  {
    id: 'strawberry',
    theme: 'fruits',
    zhName: '草莓',
    enName: 'Strawberry',
    zhPrompt: '哪一个是草莓呀？',
    enPrompt: 'Where is the strawberry?',
    zhPraise: '好厉害！这是甜甜的草莓！',
    enPraise: 'Yummy! That is the strawberry!',
    image: './assets/cards/strawberry.jpg',
    bgTint: '#FFE8EE',
    borderTint: '#F699B1',
  },
  {
    id: 'watermelon',
    theme: 'fruits',
    zhName: '西瓜',
    enName: 'Watermelon',
    zhPrompt: '点一点西瓜在哪里？',
    enPrompt: 'Where is the watermelon?',
    zhPraise: '答对啦！这是大大的西瓜！',
    enPraise: 'Awesome! That is the watermelon!',
    image: './assets/cards/watermelon.jpg',
    bgTint: '#ECF9F0',
    borderTint: '#95CFA8',
  },

  // Vehicles (4)
  {
    id: 'car',
    theme: 'vehicles',
    zhName: '小汽车',
    enName: 'Car',
    zhPrompt: '哪一个是小汽车呀？',
    enPrompt: 'Where is the car?',
    zhPraise: '太棒啦！这是小汽车，嘀嘀！',
    enPraise: 'Yay! That is the car!',
    image: './assets/cards/car.jpg',
    bgTint: '#E9F5FF',
    borderTint: '#8FC8F5',
  },
  {
    id: 'train',
    theme: 'vehicles',
    zhName: '火车',
    enName: 'Train',
    zhPrompt: '找一找火车在哪里？',
    enPrompt: 'Where is the train?',
    zhPraise: '答对啦！这是火车，呜呜！',
    enPraise: 'Choo choo! That is the train!',
    image: './assets/cards/train.jpg',
    bgTint: '#FFEDE9',
    borderTint: '#F2A394',
  },
  {
    id: 'airplane',
    theme: 'vehicles',
    zhName: '飞机',
    enName: 'Airplane',
    zhPrompt: '哪一个是飞机呀？',
    enPrompt: 'Where is the airplane?',
    zhPraise: '好厉害！这是飞上天的飞机！',
    enPraise: 'Zoom! That is the airplane!',
    image: './assets/cards/airplane.jpg',
    bgTint: '#E7F8FA',
    borderTint: '#8DD3DA',
  },
  {
    id: 'boat',
    theme: 'vehicles',
    zhName: '轮船',
    enName: 'Boat',
    zhPrompt: '点一点轮船在哪里？',
    enPrompt: 'Where is the boat?',
    zhPraise: '真聪明！这是水里游的轮船！',
    enPraise: 'Great job! That is the boat!',
    image: './assets/cards/boat.jpg',
    bgTint: '#E8F3FF',
    borderTint: '#90BFEF',
  },
];

export function getItemsByTheme(theme: ThemeId, allItems: readonly GameItem[] = GAME_ITEMS): GameItem[] {
  if (theme === 'all') return [...allItems];
  return allItems.filter((item) => item.theme === theme);
}

export function getItemById(id: string, allItems: readonly GameItem[] = GAME_ITEMS): GameItem | undefined {
  return allItems.find((item) => item.id === id);
}
