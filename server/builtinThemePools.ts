export interface BuiltinPresetItem {
  zhName: string;
  enName: string;
  zhImageDesc: string;
  enImageDesc: string;
}

export interface CuratedThemePool {
  themeEnTitle: string;
  keywords: string[];
  items: BuiltinPresetItem[];
}

const CURATED_THEME_POOLS: CuratedThemePool[] = [
  {
    themeEnTitle: 'Dinosaur World',
    keywords: ['恐龙', 'dinosaur', 'dino'],
    items: [
      {
        zhName: '霸王龙',
        enName: 'T-Rex',
        zhImageDesc: '绿色大头短前肢恐龙，站在粗壮后腿上，圆胖肚子和大尾巴，开心微笑',
        enImageDesc: 'a cute friendly green baby T-Rex dinosaur standing on two sturdy back legs with tiny front arms, big head, plump belly, and smiling face',
      },
      {
        zhName: '三角龙',
        enName: 'Triceratops',
        zhImageDesc: '浅蓝色恐龙，头部有三个圆润突出的角和宽大的骨质颈盾，四条短腿',
        enImageDesc: 'a cute friendly light-blue baby triceratops dinosaur with three distinct rounded horns on its face, a wide scalloped neck frill, four short legs',
      },
      {
        zhName: '剑龙',
        enName: 'Stegosaurus',
        zhImageDesc: '柔和橘黄色恐龙，背部排列着两排醒目的菱形骨板，尾巴末端有小圆刺，四脚站立',
        enImageDesc: 'a cute friendly pastel-orange baby stegosaurus dinosaur walking on four legs with two neat rows of rounded diamond-shaped plates along its arched back',
      },
      {
        zhName: '腕龙',
        enName: 'Brachiosaurus',
        zhImageDesc: '温柔草绿色长脖子恐龙，前腿比后腿长，圆润身体和小脑袋，开心抬头微笑',
        enImageDesc: 'a cute friendly pastel-green baby brachiosaurus dinosaur with a very long graceful neck, tall front legs, rounded body, and gentle smiling face',
      },
      {
        zhName: '甲龙',
        enName: 'Ankylosaurus',
        zhImageDesc: '浅棕色圆背装甲恐龙，背部覆盖一排排圆润小骨甲，尾巴末端有一个圆球大锤',
        enImageDesc: 'a cute friendly tan baby ankylosaurus dinosaur walking on four sturdy legs with bumpy rounded armor plates on its back and a big round club at the tip of its tail',
      },
      {
        zhName: '迅猛龙',
        enName: 'Velociraptor',
        zhImageDesc: '活泼浅青色双足奔跑小恐龙，长长的平衡尾巴，轻巧后腿，好奇开心笑脸',
        enImageDesc: 'a cute friendly teal baby velociraptor dinosaur standing on two agile back legs with a long horizontal tail, little arms, and cheerful smiling expression',
      },
      {
        zhName: '翼龙',
        enName: 'Pteranodon',
        zhImageDesc: '柔和天蓝色会飞的翼龙，头顶有向后伸长的尖头冠，展开宽大的蝙蝠状皮膜翅膀',
        enImageDesc: 'a cute friendly sky-blue baby pteranodon flying reptile with a pointed head crest extending backward, long smooth beak, and wide leathery wing membranes',
      },
      {
        zhName: '副栉龙',
        enName: 'Parasaurolophus',
        zhImageDesc: '柔和薄荷绿色恐龙，头顶有一根向后弯弯的长管状头冠，鸭嘴般宽圆的嘴巴',
        enImageDesc: 'a cute friendly mint-green baby parasaurolophus dinosaur with a long smooth curved tube crest pointing backward from its head and a cute duck-billed snout',
      },
      {
        zhName: '棘龙',
        enName: 'Spinosaurus',
        zhImageDesc: '浅紫蓝色恐龙，背部高高竖起一片像半圆船帆一样的彩色背帆，长长嘴巴',
        enImageDesc: 'a cute friendly pastel-indigo baby spinosaurus dinosaur with a large rounded semicircular sail fin standing upright on its back and a long friendly snout',
      },
      {
        zhName: '蛇颈龙',
        enName: 'Plesiosaurus',
        zhImageDesc: '温柔浅蓝色水生恐龙，拥有超长弯弯的脖子、圆胖身体和四片桨状鳍肢',
        enImageDesc: 'a cute friendly pastel-blue baby plesiosaurus marine reptile with a very long curving neck, plump body, four big paddle flippers, gently smiling in a splash of pale blue water',
      },
      {
        zhName: '沧龙',
        enName: 'Mosasaurus',
        zhImageDesc: '深海青蓝色流线型海洋巨蜥恐龙，四片大鳍肢和扁宽尾巴，憨厚微笑',
        enImageDesc: 'a cute friendly ocean-blue baby mosasaurus prehistoric marine reptile with sleek rounded body, four large swimming flippers, broad tail fin, friendly smiling face',
      },
      {
        zhName: '肿头龙',
        enName: 'Pachycephalosaurus',
        zhImageDesc: '温暖杏黄色双足小恐龙，头顶有一个圆鼓鼓厚厚的亮光圆顶，短前肢长尾巴',
        enImageDesc: 'a cute friendly apricot-yellow baby pachycephalosaurus dinosaur standing on two legs with a thick shiny round dome-shaped helmet on top of its head and small bumpy fringe',
      },
    ],
  },
  {
    themeEnTitle: 'Ocean Animals',
    keywords: ['海洋', 'ocean', 'sea', 'underwater'],
    items: [
      {
        zhName: '鲸鱼',
        enName: 'Whale',
        zhImageDesc: '圆胖可爱的天蓝色大鲸鱼，白白圆肚子，头顶喷出小小爱心形水柱',
        enImageDesc: 'a cute plump smiling pastel-blue baby whale with a soft cream belly and a tiny joyful water spout spraying from the top of its head',
      },
      {
        zhName: '海豚',
        enName: 'Dolphin',
        zhImageDesc: '柔和灰蓝色可爱海豚，弯弯向上跃起的流线身体，尖尖笑笑的长吻',
        enImageDesc: 'a cute friendly pastel-blue baby dolphin happily arching upward with a curved dorsal fin, sleek tail fluke, and smiling snout',
      },
      {
        zhName: '章鱼',
        enName: 'Octopus',
        zhImageDesc: '粉橘色圆圆大脑袋小章鱼，下面卷曲着八条可爱触手，大眼睛笑眯眯',
        enImageDesc: 'a cute smiling pastel-coral baby octopus with a big round head and eight short curly tentacles with tiny suction dots',
      },
      {
        zhName: '海龟',
        enName: 'Sea Turtle',
        zhImageDesc: '温柔嫩绿色小海龟，背着花纹整齐的圆圆龟壳，伸出四片划水小鳍',
        enImageDesc: 'a cute smiling pastel-green baby sea turtle with a patterned rounded hexagonal shell and four soft swimming flippers',
      },
      {
        zhName: '小丑鱼',
        enName: 'Clownfish',
        zhImageDesc: '明亮橘色胖乎乎小丑鱼，身上有三条清晰白色宽条纹和圆圆鱼鳍',
        enImageDesc: 'a cute plump smiling bright-orange baby clownfish with three crisp white vertical stripes trimmed in thin brown outlines and rounded fins',
      },
      {
        zhName: '鲨鱼',
        enName: 'Shark',
        zhImageDesc: '憨厚浅灰蓝色宝宝小鲨鱼，三角形背鳍，白白圆肚子，弯弯可爱微笑',
        enImageDesc: 'a cute friendly smiling pastel grey-blue baby shark with a rounded dorsal fin, plump white belly, side gills, and gentle playful grin',
      },
      {
        zhName: '水母',
        enName: 'Jellyfish',
        zhImageDesc: '梦幻淡粉色半透明伞状小水母，下面飘着几条柔柔波浪小触须，微笑大眼',
        enImageDesc: 'a cute smiling pastel-pink baby jellyfish with a soft translucent bell-shaped dome cap and delicate wavy ribbon tentacles hanging below',
      },
      {
        zhName: '海星',
        enName: 'Starfish',
        zhImageDesc: '暖暖杏橙色五角胖海星，五个圆润角角，身体表面有可爱小白圆点',
        enImageDesc: 'a cute smiling pastel-orange plump five-pointed starfish with rounded arms and tiny decorative cream polka dots',
      },
      {
        zhName: '螃蟹',
        enName: 'Crab',
        zhImageDesc: '可爱珊瑚红色圆扁小螃蟹，高高举起两只圆鼓鼓大钳子，萌萌小脚脚',
        enImageDesc: 'a cute smiling coral-red baby crab with a wide rounded shell, two plump raised pincer claws, stalk eyes, and cute little side legs',
      },
      {
        zhName: '企鹅',
        enName: 'Penguin',
        zhImageDesc: '黑白配色圆滚滚小企鹅，胖胖白肚子，橘黄色扁嘴巴和小脚丫，张开小翅膀',
        enImageDesc: 'a cute smiling plump baby penguin with charcoal-grey back, round white belly, little orange beak and webbed feet, flapping tiny flippers',
      },
      {
        zhName: '海马',
        enName: 'Seahorse',
        zhImageDesc: '浅黄色精致小海马，卷卷的螺旋小尾巴，长长小管嘴和可爱小背鳍',
        enImageDesc: 'a cute smiling pastel-yellow baby seahorse floating upright with a curled spiral tail, tubular snout, tiny crown ridge, and delicate back fin',
      },
      {
        zhName: '海豹',
        enName: 'Seal',
        zhImageDesc: '浅奶油灰胖嘟嘟小海豹，圆脑袋，两撇可爱小胡须，趴着开心地招小鳍',
        enImageDesc: 'a cute plump smiling pastel light-grey baby seal resting happily with glossy round eyes, tiny whiskers, and small waving flippers',
      },
    ],
  },
  {
    themeEnTitle: 'Vegetables',
    keywords: ['蔬菜', 'vegetable', 'veggie'],
    items: [
      {
        zhName: '胡萝卜',
        enName: 'Carrot',
        zhImageDesc: '明亮橘色长锥形胖胡萝卜，头顶一簇翠绿蓬松叶子，可爱笑脸',
        enImageDesc: 'a cute smiling plump bright-orange carrot with a tuft of fresh green leafy stems on top and tiny subtle horizontal lines',
      },
      {
        zhName: '西红柿',
        enName: 'Tomato',
        zhImageDesc: '圆润饱满鲜红色西红柿，头顶有一朵五瓣绿色小蒂帽，红扑扑脸蛋微笑',
        enImageDesc: 'a cute smiling plump bright-red round tomato with a cute green five-leaf calyx stem on top and rosy cheeks',
      },
      {
        zhName: '西兰花',
        enName: 'Broccoli',
        zhImageDesc: '像绿色小大树一样蓬松可爱的西兰花，圆滚滚嫩绿花球和浅绿小粗茎',
        enImageDesc: 'a cute smiling fluffy green broccoli floret shaped like a tiny chubby tree with a plump light-green stalk',
      },
      {
        zhName: '玉米',
        enName: 'Corn',
        zhImageDesc: '金黄色颗粒饱满的大玉米棒，两侧拨开两片嫩绿色弯弯叶子包着',
        enImageDesc: 'a cute smiling golden-yellow ear of sweet corn with neat plump kernels wrapped halfway in two peeled-back pastel-green husks',
      },
      {
        zhName: '茄子',
        enName: 'Eggplant',
        zhImageDesc: '光亮柔和深紫色胖乎乎弯茄子，头顶戴着绿色花萼小帽子，萌萌笑脸',
        enImageDesc: 'a cute smiling plump glossy purple eggplant with a curved rounded bottom and a neat green leafy cap on top',
      },
      {
        zhName: '南瓜',
        enName: 'Pumpkin',
        zhImageDesc: '圆扁带一瓣瓣棱纹的暖橘色大南瓜，头顶一根棕色小弯藤和绿叶',
        enImageDesc: 'a cute smiling plump ribbed pastel-orange pumpkin with a short curly brown stem and one small green leaf on top',
      },
      {
        zhName: '蘑菇',
        enName: 'Mushroom',
        zhImageDesc: '圆圆大大红白波点伞盖的童话小蘑菇，奶白色胖菌柄，开心地微笑',
        enImageDesc: 'a cute smiling chubby fairytale mushroom with a rounded pastel-red cap dotted with cream circles and a plump cream stem',
      },
      {
        zhName: '大白菜',
        enName: 'Cabbage',
        zhImageDesc: '白白嫩绿层层包裹的圆胖大白菜，顶端卷出蓬松淡绿色菜叶',
        enImageDesc: 'a cute smiling plump napa cabbage with creamy white thick lower stems and ruffled soft light-green upper leaves',
      },
      {
        zhName: '黄瓜',
        enName: 'Cucumber',
        zhImageDesc: '清爽嫩绿色长圆棒小黄瓜，表面有柔和浅绿小圆点点，憨厚笑脸',
        enImageDesc: 'a cute smiling plump fresh green cucumber with rounded ends, soft light-green texture bumps, and rosy cheeks',
      },
      {
        zhName: '土豆',
        enName: 'Potato',
        zhImageDesc: '圆滚滚浅土黄色小土豆，表面有几个小小凹点点，憨萌眯眼微笑',
        enImageDesc: 'a cute smiling plump rounded golden-tan potato with a few tiny soft oval spots and sweet rosy cheeks',
      },
      {
        zhName: '洋葱',
        enName: 'Onion',
        zhImageDesc: '淡紫粉色水滴形圆润洋葱，顶上有小小尖芽和细细线条，温柔笑脸',
        enImageDesc: 'a cute smiling plump teardrop-shaped soft lavender-pink onion bulb with delicate vertical stripes and a tiny top sprout',
      },
      {
        zhName: '青椒',
        enName: 'Bell Pepper',
        zhImageDesc: '饱满方形圆角亮绿色甜青椒，头顶有一根短短弯曲的深绿把子',
        enImageDesc: 'a cute smiling chunky glossy bright-green bell pepper with smooth rounded lobes and a short curved green stem on top',
      },
    ],
  },
  {
    themeEnTitle: 'Construction Vehicles',
    keywords: ['工程车', '挖掘机', 'construction'],
    items: [
      {
        zhName: '挖掘机',
        enName: 'Excavator',
        zhImageDesc: '亮黄色胖乎乎履带挖掘机，长长弯折机械臂和金属小铲斗，大眼睛驾驶室',
        enImageDesc: 'a cute chunky smiling bright-yellow toy excavator digger with black caterpillar tracks, a hinged digging arm with scoop bucket, and rounded cab window',
      },
      {
        zhName: '推土机',
        enName: 'Bulldozer',
        zhImageDesc: '暖橙黄色厚实履带推土机，车头前面有一个宽大厚实的弯铲板',
        enImageDesc: 'a cute chunky smiling pastel-orange toy bulldozer with thick rubber tracks and a wide curved front pushing blade',
      },
      {
        zhName: '吊车',
        enName: 'Crane Truck',
        zhImageDesc: '天蓝色和黄色大轮子起重吊车，斜斜伸起高高吊臂并垂着圆润小挂钩',
        enImageDesc: 'a cute chunky smiling yellow and sky-blue toy crane truck with big rounded wheels, a tall diagonal boom arm, and a cute dangling hook',
      },
      {
        zhName: '搅拌车',
        enName: 'Mixer Truck',
        zhImageDesc: '亮橘色车头配白蓝螺旋条纹旋转大圆筒的水泥搅拌车，圆滚滚车轮',
        enImageDesc: 'a cute chunky smiling toy cement mixer truck with an orange cab and a big round rotating mixing drum painted with blue and white swirls',
      },
      {
        zhName: '翻斗车',
        enName: 'Dump Truck',
        zhImageDesc: '阳光黄色胖乎乎自卸翻斗卡车，后面大大的蓝色车斗微微抬起',
        enImageDesc: 'a cute chunky smiling yellow and blue toy dump truck with a big rounded open cargo bed slightly tilted at the back and big wheels',
      },
      {
        zhName: '压路机',
        enName: 'Road Roller',
        zhImageDesc: '明亮黄绿配色圆胖压路机，前面有一个大大的圆柱形光滑铁滚轮',
        enImageDesc: 'a cute chunky smiling bright-yellow toy road roller compactor with a giant wide smooth grey cylinder drum wheel in front',
      },
      {
        zhName: '叉车',
        enName: 'Forklift',
        zhImageDesc: '可爱珊瑚橙色迷你小叉车，车头前面伸出两根平平的小货叉',
        enImageDesc: 'a cute chunky smiling pastel-orange toy forklift truck with two neat front lifting forks on a vertical mast and tiny wheels',
      },
      {
        zhName: '拖拉机',
        enName: 'Tractor',
        zhImageDesc: '饱满鲜绿色农场小拖拉机，后轮特别大而圆，前轮小小个，可爱烟囱',
        enImageDesc: 'a cute chunky smiling pastel-green toy farm tractor with one huge round rear wheel, a small front wheel, and a tiny upright exhaust pipe',
      },
      {
        zhName: '消防车',
        enName: 'Fire Truck',
        zhImageDesc: '鲜红色圆滚滚消防车，车顶放着黄色小梯子和亮亮的小警灯',
        enImageDesc: 'a cute chunky smiling bright-red toy fire truck with a small silver ladder on the roof and a glowing yellow flashing beacon light',
      },
      {
        zhName: '救护车',
        enName: 'Ambulance',
        zhImageDesc: '纯奶白色胖乎乎救护车，车身侧面有温柔红色爱心十字标志，车顶蓝红小灯',
        enImageDesc: 'a cute chunky smiling cream-white toy ambulance van with a soft red cross emblem on its side, red stripe, and tiny roof beacon light',
      },
      {
        zhName: '警车',
        enName: 'Police Car',
        zhImageDesc: '蓝白配色圆润小警车，车顶有可爱的红蓝小圆警灯，微笑大车灯',
        enImageDesc: 'a cute chunky smiling blue-and-white toy police car with rounded headlights and a cute red-and-blue light bar on the roof',
      },
      {
        zhName: '垃圾车',
        enName: 'Garbage Truck',
        zhImageDesc: '清爽嫩绿色环保垃圾车，厚实大圆车厢和亮黄色小盖子，微笑车头',
        enImageDesc: 'a cute chunky smiling fresh-green toy recycling garbage truck with a big rounded rear compactor body and bright-yellow cab accents',
      },
    ],
  },
  {
    themeEnTitle: 'Musical Instruments',
    keywords: ['乐器', 'music', 'instrument'],
    items: [
      {
        zhName: '钢琴',
        enName: 'Piano',
        zhImageDesc: '温润奶棕色可爱小立式钢琴，整齐排列黑白琴键，萌萌微笑',
        enImageDesc: 'a cute smiling pastel warm-wood upright baby piano with neat black and white piano keys and rounded corners',
      },
      {
        zhName: '吉他',
        enName: 'Guitar',
        zhImageDesc: '浅蜜糖木色圆润小木吉他，中间圆圆音孔和几根精致琴弦',
        enImageDesc: 'a cute smiling honey-wood acoustic toy guitar with a plump figure-eight body, round sound hole, and neat strings',
      },
      {
        zhName: '小鼓',
        enName: 'Drum',
        zhImageDesc: '红白黄条纹圆圆宝宝小军鼓，鼓面上斜靠两根可爱圆头小鼓棒',
        enImageDesc: 'a cute smiling pastel-red and cream round toy drum with zigzag trim and two rounded wooden drumsticks resting on top',
      },
      {
        zhName: '小提琴',
        enName: 'Violin',
        zhImageDesc: '温暖焦糖色精致小提琴，旁边配着一根细细弯弯的小琴弓',
        enImageDesc: 'a cute smiling caramel-brown cartoon toy violin with curved wooden body, tiny strings, and a small bow leaning beside it',
      },
      {
        zhName: '小喇叭',
        enName: 'Trumpet',
        zhImageDesc: '闪亮柔和金黄色迷你小号喇叭，圆圆大喇叭口和三个可爱按键',
        enImageDesc: 'a cute smiling glossy golden-yellow toy trumpet horn with a big flared bell and three tiny round valves',
      },
      {
        zhName: '木琴',
        enName: 'Xylophone',
        zhImageDesc: '彩虹七彩颜色由长到短排列的宝宝小木琴，附带两根圆头小敲锤',
        enImageDesc: 'a cute smiling pastel-rainbow wooden toy xylophone with graduated colorful bars from long to short and two small round mallets',
      },
      {
        zhName: '手摇铃',
        enName: 'Maraca',
        zhImageDesc: '粉黄条纹圆鼓鼓彩色宝宝沙锤手摇铃，圆润木质小手柄',
        enImageDesc: 'a cute smiling colorful pastel striped toy maraca shaker with a plump round painted head and short smooth wooden handle',
      },
      {
        zhName: '笛子',
        enName: 'Flute',
        zhImageDesc: '温润浅竹黄色圆滑小竖笛，管身排着几个整齐小圆音孔',
        enImageDesc: 'a cute smiling light bamboo-wood toy recorder flute tilted slightly diagonally with neat round finger holes',
      },
      {
        zhName: '萨克斯',
        enName: 'Saxophone',
        zhImageDesc: '金灿灿向上弯成J字形的可爱小萨克斯管，闪亮圆润喇叭口',
        enImageDesc: 'a cute smiling glossy golden J-shaped toy saxophone with curved brass bell and tiny pastel keys',
      },
      {
        zhName: '铃鼓',
        enName: 'Tambourine',
        zhImageDesc: '浅木色圆圈宝宝小铃鼓，四周挂着一圈闪亮亮银色小金属摇片',
        enImageDesc: 'a cute smiling round light-wood toy tambourine decorated with shiny silver jingle discs around its rim and pastel painted dots',
      },
      {
        zhName: '手风琴',
        enName: 'Accordion',
        zhImageDesc: '可爱薄荷绿与奶白色小手风琴，中间褶皱风箱轻轻展开，圆圆按钮',
        enImageDesc: 'a cute smiling pastel mint-green and cream toy accordion with neatly pleated center bellows and tiny round buttons',
      },
      {
        zhName: '三角铁',
        enName: 'Triangle',
        zhImageDesc: '闪亮浅银色圆角三角形小乐器，顶部系着红色小提绳，配一根小敲棒',
        enImageDesc: 'a cute smiling shiny silver musical triangle instrument hanging from a soft red ribbon loop with a thin silver striker wand',
      },
    ],
  },
  {
    themeEnTitle: 'Daily Objects',
    keywords: ['日常', '用品', 'daily', 'object'],
    items: [
      {
        zhName: '水杯',
        enName: 'Cup',
        zhImageDesc: '圆胖淡蓝色宝宝双耳学饮水杯，杯身上画着一颗小黄星，可爱微笑',
        enImageDesc: 'a cute smiling pastel-blue baby drinking cup with rounded side handles and a tiny yellow star pattern',
      },
      {
        zhName: '牙刷',
        enName: 'Toothbrush',
        zhImageDesc: '柔和薄荷绿色圆润小牙刷，雪白柔软刷毛上挤着一团奶油牙膏泡泡',
        enImageDesc: 'a cute smiling pastel mint-green rounded toddler toothbrush with soft white bristles and a tiny swirl of cream toothpaste foam',
      },
      {
        zhName: '毛巾',
        enName: 'Towel',
        zhImageDesc: '软绵绵淡黄色折叠小方毛巾，边缘有波浪纹和小小蕾丝点点',
        enImageDesc: 'a cute smiling fluffy folded pastel-yellow baby bath towel with soft stitched borders and cute cloud-like texture',
      },
      {
        zhName: '小鞋子',
        enName: 'Shoe',
        zhImageDesc: '圆头胖乎乎珊瑚红配白色魔术贴宝宝小运动鞋，厚厚软白鞋底',
        enImageDesc: 'a cute smiling chunky pastel-red and white toddler sneaker shoe with round toe box, velcro strap, and soft thick white sole',
      },
      {
        zhName: '帽子',
        enName: 'Hat',
        zhImageDesc: '暖黄色圆顶宽檐宝宝小渔夫帽，帽带上系着可爱小蝴蝶结',
        enImageDesc: 'a cute smiling pastel-yellow rounded toddler sun bucket hat with a wide soft brim and tiny cream ribbon bow',
      },
      {
        zhName: '雨伞',
        enName: 'Umbrella',
        zhImageDesc: '粉蓝双色圆弧形打开的小雨伞，弯曲可爱黄色J字小伞柄',
        enImageDesc: 'a cute smiling open pastel pink-and-blue baby umbrella with rounded scalloped dome canopy and curved yellow handle',
      },
      {
        zhName: '书包',
        enName: 'Backpack',
        zhImageDesc: '天蓝色圆鼓鼓宝宝迷你双肩小书包，正面有一个暖黄色小口袋',
        enImageDesc: 'a cute smiling plump pastel sky-blue toddler backpack with a rounded sunny-yellow front pocket and cozy padded straps',
      },
      {
        zhName: '小闹钟',
        enName: 'Alarm Clock',
        zhImageDesc: '暖粉色圆圆双耳老式小闹钟，头顶两个金色小铃铛和简洁指针',
        enImageDesc: 'a cute smiling round pastel-pink vintage twin-bell alarm clock with tiny golden bells on top, clear clock hands, and stubby feet',
      },
      {
        zhName: '台灯',
        enName: 'Lamp',
        zhImageDesc: '柔和奶黄色圆锥灯罩小台灯，散发出温柔暖光，圆胖白色底座',
        enImageDesc: 'a cute smiling bedside table lamp with a softly glowing pastel-yellow dome shade and a plump rounded cream base',
      },
      {
        zhName: '勺子',
        enName: 'Spoon',
        zhImageDesc: '圆润浅粉色硅胶宝宝小汤勺，胖胖好握的小圆手柄',
        enImageDesc: 'a cute smiling chunky pastel-pink baby feeding spoon with a smooth wide rounded bowl and easy-grip fat handle',
      },
      {
        zhName: '枕头',
        enName: 'Pillow',
        zhImageDesc: '松软蓬松淡蓝色长方形云朵小枕头，四角圆润像棉花糖一样',
        enImageDesc: 'a cute smiling fluffy plump pastel-blue rectangular baby pillow with rounded puffy corners and tiny white star prints',
      },
      {
        zhName: '香皂',
        enName: 'Soap',
        zhImageDesc: '粉嫩圆角长方形宝宝小香皂，旁边飘着几颗透明彩虹小肥皂泡',
        enImageDesc: 'a cute smiling rounded pastel-pink bar of baby soap with several tiny glossy floating soap bubbles around it',
      },
    ],
  },
  {
    themeEnTitle: 'Animals',
    keywords: ['动物', 'animal'],
    items: [
      {
        zhName: '大象',
        enName: 'Elephant',
        zhImageDesc: '温柔浅灰蓝色圆胖小大象，一对大扇子耳朵，高高卷起长长小鼻子',
        enImageDesc: 'a cute smiling pastel blue-grey baby elephant with big floppy ears, plump round body, and playfully raised trunk',
      },
      {
        zhName: '长颈鹿',
        enName: 'Giraffe',
        zhImageDesc: '暖黄色带浅棕色圆斑点小长颈鹿，长长脖子和小小一对圆头角',
        enImageDesc: 'a cute smiling pastel-yellow baby giraffe with soft brown oval spots, long graceful neck, and tiny rounded ossicone horns',
      },
      {
        zhName: '狮子',
        enName: 'Lion',
        zhImageDesc: '蓬松暖棕色圆圈鬃毛的小狮子宝宝，乖巧坐着露出甜甜笑脸',
        enImageDesc: 'a cute smiling golden baby lion cub sitting happily with a big fluffy round warm-brown mane framing its cheerful face',
      },
      {
        zhName: '熊猫',
        enName: 'Panda',
        zhImageDesc: '圆滚滚黑白配色国宝大熊猫，抱着一小段翠绿竹子开心地坐着',
        enImageDesc: 'a cute smiling chubby black-and-white baby panda sitting happily with round dark ear patches, black eye rings, and a tiny green bamboo stalk',
      },
      {
        zhName: '小兔子',
        enName: 'Rabbit',
        zhImageDesc: '雪白奶呼呼小兔子，竖着两只长长粉嫩内耳，圆圆小绒球尾巴',
        enImageDesc: 'a cute smiling fluffy cream-white baby bunny rabbit sitting with two tall pink-lined ears and a tiny round cotton-ball tail',
      },
      {
        zhName: '猴子',
        enName: 'Monkey',
        zhImageDesc: '活泼暖棕色小猴子，圆圆大耳朵，卷卷翘翘长尾巴',
        enImageDesc: 'a cute smiling warm-brown baby monkey sitting playfully with big round ears, cream face heart patch, and a long curly tail',
      },
      {
        zhName: '小猪',
        enName: 'Pig',
        zhImageDesc: '粉嘟嘟圆滚滚小猪猪，大大的圆扁粉鼻头和卷卷小猪尾巴',
        enImageDesc: 'a cute smiling plump pastel-pink baby piglet sitting with a big round flat snout, floppy triangular ears, and tiny curly tail',
      },
      {
        zhName: '绵羊',
        enName: 'Sheep',
        zhImageDesc: '像白色软云朵一样蓬松卷毛的小绵羊，浅棕色小脸和可爱小短腿',
        enImageDesc: 'a cute smiling fluffy baby sheep lamb with a puffy cloud-like cream wool coat, gentle light-brown face, and stubby little hooves',
      },
      {
        zhName: '小鸭',
        enName: 'Duck',
        zhImageDesc: '嫩黄色毛茸茸胖小鸭子，橘黄色扁扁小嘴巴和两只扑扇小脚丫',
        enImageDesc: 'a cute smiling fluffy pastel-yellow baby duckling standing happily with a flat orange beak and tiny orange webbed feet',
      },
      {
        zhName: '小鸡',
        enName: 'Chick',
        zhImageDesc: '圆溜溜金黄色绒毛小鸡仔，小小三角橙色喙和两只可爱小短腿',
        enImageDesc: 'a cute smiling round fluffy sunny-yellow baby chick with tiny pointed orange beak, fluffy wings, and cute thin little legs',
      },
      {
        zhName: '老虎',
        enName: 'Tiger',
        zhImageDesc: '暖橘色带温和棕色圆条纹的小老虎宝宝，圆圆小耳朵和白肚子',
        enImageDesc: 'a cute smiling plump pastel-orange baby tiger cub sitting happily with soft brown stripes, fluffy cheeks, and round ears',
      },
      {
        zhName: '青蛙',
        enName: 'Frog',
        zhImageDesc: '清爽嫩绿色鼓腮帮小青蛙，头顶一对圆鼓鼓大眼睛，红晕笑脸',
        enImageDesc: 'a cute smiling plump fresh-green baby frog sitting with big glossy eyes on top of its head, pale belly, and rosy cheeks',
      },
    ],
  },
  {
    themeEnTitle: 'Fruits',
    keywords: ['水果', 'fruit'],
    items: [
      {
        zhName: '葡萄',
        enName: 'Grape',
        zhImageDesc: '一串饱满圆滚滚浅紫色大葡萄，顶端配一片嫩绿小叶子和卷须',
        enImageDesc: 'a cute smiling plump bunch of glossy pastel-purple grapes topped with one tiny green leaf and a curly stem vine',
      },
      {
        zhName: '橙子',
        enName: 'Orange',
        zhImageDesc: '圆圆饱满亮橙色大橙子，头顶带着一片翠绿圆润小叶子',
        enImageDesc: 'a cute smiling plump bright-orange round citrus orange fruit with tiny dimple dots and one green leaf on top',
      },
      {
        zhName: '樱桃',
        enName: 'Cherry',
        zhImageDesc: '两颗亮晶晶鲜红色连蒂小樱桃，细细绿梗相连，双倍可爱微笑',
        enImageDesc: 'a cute smiling pair of plump glossy bright-red cherries joined together by arched green stems and one small leaf',
      },
      {
        zhName: '菠萝',
        enName: 'Pineapple',
        zhImageDesc: '金黄色带菱形格子花纹的胖菠萝，头顶一簇翠绿尖尖叶冠',
        enImageDesc: 'a cute smiling plump golden-yellow pineapple with gentle criss-cross diamond pattern and a spiky fresh green leafy crown on top',
      },
      {
        zhName: '梨子',
        enName: 'Pear',
        zhImageDesc: '上窄下圆水滴形淡黄绿色大鸭梨，头顶一根小棕梗和一片嫩叶',
        enImageDesc: 'a cute smiling plump teardrop-shaped pastel yellow-green pear fruit with a short brown stem and small leaf on top',
      },
      {
        zhName: '桃子',
        enName: 'Peach',
        zhImageDesc: '粉扑扑心形圆润大水蜜桃，两片嫩绿小叶衬在头顶，甜美微笑',
        enImageDesc: 'a cute smiling plump heart-rounded pastel-pink peach fruit with soft blush gradient and two small green leaves on top',
      },
      {
        zhName: '猕猴桃',
        enName: 'Kiwi',
        zhImageDesc: '切开的圆圆翠绿色猕猴桃横切面，白色中心环绕一圈小黑籽',
        enImageDesc: 'a cute smiling sliced kiwi fruit half showing vibrant pastel-green flesh, soft cream center, ring of tiny dark seeds, and fuzzy brown rind',
      },
      {
        zhName: '蓝莓',
        enName: 'Blueberry',
        zhImageDesc: '饱满圆润宝蓝色大蓝莓，头顶有可爱五角星形小果冠',
        enImageDesc: 'a cute smiling plump pastel-indigo blueberry with a tiny star-shaped crown dimple on top and soft powdery highlight',
      },
      {
        zhName: '芒果',
        enName: 'Mango',
        zhImageDesc: '温暖金橘色椭圆微弯大芒果，光滑饱满带着淡淡红晕',
        enImageDesc: 'a cute smiling plump curved golden-orange mango fruit with a soft warm red blush and a small green leaf at the stem',
      },
      {
        zhName: '柠檬',
        enName: 'Lemon',
        zhImageDesc: '明亮淡黄色两端尖尖胖柠檬，表面有微微圆点质感，俏皮笑脸',
        enImageDesc: 'a cute smiling plump sunny-yellow oval lemon with gentle pointed ends, soft dimple dots, and a tiny green leaf',
      },
      {
        zhName: '椰子',
        enName: 'Coconut',
        zhImageDesc: '圆鼓鼓温暖棕色小椰子，插着一根粉白条纹吸管露出奶白色椰肉',
        enImageDesc: 'a cute smiling round warm-brown coconut showing a creamy white top opening with a cute pastel striped straw tucked inside',
      },
      {
        zhName: '火龙果',
        enName: 'Dragon Fruit',
        zhImageDesc: '玫粉色带嫩绿色弯鳞片的可爱火龙果，胖乎乎圆椭圆身材',
        enImageDesc: 'a cute smiling plump magenta-pink dragon fruit with soft curved green-tipped leafy scales and rosy cheeks',
      },
    ],
  },
  {
    themeEnTitle: 'Vehicles',
    keywords: ['交通', '汽车', 'vehicle', 'car'],
    items: [
      {
        zhName: '公交车',
        enName: 'Bus',
        zhImageDesc: '阳光黄色长圆润大公交车，整齐一排大大的浅蓝色圆角车窗',
        enImageDesc: 'a cute chunky smiling sunny-yellow city bus with a row of big rounded sky-blue windows and friendly round headlights',
      },
      {
        zhName: '消防车',
        enName: 'Fire Truck',
        zhImageDesc: '鲜红色圆滚滚消防车，车顶放着银色小梯子和黄色闪光警灯',
        enImageDesc: 'a cute chunky smiling bright-red toy fire truck with a small ladder on top and a glowing yellow flashing beacon light',
      },
      {
        zhName: '救护车',
        enName: 'Ambulance',
        zhImageDesc: '奶白色圆胖救护车，侧面有红色小十字标记，车顶有可爱小警灯',
        enImageDesc: 'a cute chunky smiling cream-white toy ambulance van with a neat red cross emblem on the side and small roof light',
      },
      {
        zhName: '警车',
        enName: 'Police Car',
        zhImageDesc: '蓝白配色圆润小警车，车顶红蓝双色小警灯，微笑大车灯',
        enImageDesc: 'a cute chunky smiling blue-and-white toy police car with rounded headlights and a cute red-and-blue roof light bar',
      },
      {
        zhName: '自行车',
        enName: 'Bicycle',
        zhImageDesc: '薄荷绿色迷你儿童小自行车，两个圆轮子，车把前挂着棕色小竹篮',
        enImageDesc: 'a cute smiling pastel mint-green toddler bicycle with two neat round wheels, small pedals, and a tiny woven front basket',
      },
      {
        zhName: '摩托车',
        enName: 'Motorcycle',
        zhImageDesc: '温暖珊瑚红色圆胖小踏板摩托车，大圆车灯和两个小胖轮胎',
        enImageDesc: 'a cute chunky smiling coral-red toy scooter motorcycle with a big round headlight, curved seat, and plump rounded tires',
      },
      {
        zhName: '直升机',
        enName: 'Helicopter',
        zhImageDesc: '天蓝色圆鼓鼓宝宝直升机，头顶旋转着两片大大螺旋桨叶',
        enImageDesc: 'a cute chunky smiling sky-blue toy helicopter flying happily with big top rotor blades, round bubble cockpit, and landing skids',
      },
      {
        zhName: '火箭',
        enName: 'Rocket',
        zhImageDesc: '银白色配鲜红色尖顶和尾翼的小火箭，圆圆舷窗，底部喷出小小暖橘色火焰',
        enImageDesc: 'a cute chunky smiling cream-white and bright-red cartoon toy rocket ship with a round porthole window, side fins, and gentle puff of orange flame',
      },
      {
        zhName: '热气球',
        enName: 'Hot Air Balloon',
        zhImageDesc: '柔和彩虹条纹大大圆形热气球，下面用细绳吊着可爱小藤编吊篮',
        enImageDesc: 'a cute smiling pastel rainbow-striped hot air balloon floating peacefully with a tiny woven brown basket hanging beneath',
      },
      {
        zhName: '帆船',
        enName: 'Sailboat',
        zhImageDesc: '温润木色圆底小帆船，高高挂起一片三角形奶白色大风帆，飘在浅蓝水波上',
        enImageDesc: 'a cute smiling wooden toy sailboat with a plump rounded hull and a crisp triangular cream sail gently bobbing on pale blue waves',
      },
      {
        zhName: '地铁',
        enName: 'Subway Train',
        zhImageDesc: '明亮湖蓝色流线型圆润小地铁列车，大大前窗和温柔微笑车头',
        enImageDesc: 'a cute chunky smiling pastel-cyan streamlined subway metro train with big rounded front window and smooth aerodynamic body',
      },
      {
        zhName: '校车',
        enName: 'School Bus',
        zhImageDesc: '暖暖亮黄色圆胖宝宝小校车，车身一道深棕线条和大大圆角车窗',
        enImageDesc: 'a cute chunky smiling warm-yellow toddler school bus with rounded windows, tiny side mirror, and plump black tires',
      },
    ],
  },
];

export function getCuratedThemePool(themeName: string): {
  themeEnTitle: string;
  items: BuiltinPresetItem[];
} | null {
  const normalized = themeName.trim().toLowerCase();
  if (!normalized) return null;

  for (const pool of CURATED_THEME_POOLS) {
    if (pool.keywords.some((kw) => normalized.includes(kw))) {
      return {
        themeEnTitle: pool.themeEnTitle,
        items: pool.items,
      };
    }
  }
  return null;
}
