export interface EmojiEntry {
  emoji: string;
  name: string;
  category: EmojiCategoryId;
  keywords: string[];
}

export type EmojiCategoryId =
  | 'smileys'
  | 'gestures'
  | 'hearts'
  | 'animals'
  | 'food'
  | 'activities'
  | 'travel'
  | 'objects'
  | 'symbols';

export interface EmojiCategoryMeta {
  id: EmojiCategoryId;
  label: string;
  icon: string;
}

export const EMOJI_CATEGORIES: EmojiCategoryMeta[] = [
  { id: 'smileys', label: 'Smileys', icon: '😀' },
  { id: 'gestures', label: 'Gestures', icon: '👋' },
  { id: 'hearts', label: 'Hearts', icon: '❤️' },
  { id: 'animals', label: 'Animals', icon: '🐱' },
  { id: 'food', label: 'Food', icon: '🍕' },
  { id: 'activities', label: 'Activities', icon: '🎮' },
  { id: 'travel', label: 'Travel', icon: '🚀' },
  { id: 'objects', label: 'Objects', icon: '💡' },
  { id: 'symbols', label: 'Symbols', icon: '✨' },
];

type CompactEmoji = [emoji: string, name: string, keywords?: string];

function expand(category: EmojiCategoryId, items: CompactEmoji[]): EmojiEntry[] {
  return items.map(([emoji, name, kw]) => ({
    emoji,
    name,
    category,
    keywords: kw ? kw.split(' ').filter(Boolean) : [],
  }));
}

export const EMOJI_CATALOG: EmojiEntry[] = [
  ...expand('smileys', [
    ['😀', 'grinning face', 'smile happy joy'],
    ['😃', 'grinning face big eyes', 'happy smile yay'],
    ['😄', 'grinning face smiling eyes', 'happy laugh'],
    ['😁', 'beaming face', 'grin teeth happy'],
    ['😆', 'grinning squinting face', 'laugh xd haha'],
    ['😅', 'grinning face sweat', 'nervous relief phew'],
    ['🤣', 'rolling on the floor laughing', 'rofl lol lmao'],
    ['😂', 'face with tears of joy', 'lol laugh cry funny'],
    ['🙂', 'slightly smiling face', 'smile ok'],
    ['🙃', 'upside down face', 'sarcasm silly'],
    ['🫠', 'melting face', 'hot cringe embarrass'],
    ['😉', 'winking face', 'wink flirt'],
    ['😊', 'smiling face smiling eyes', 'blush happy warm'],
    ['😇', 'smiling face halo', 'angel innocent'],
    ['🥰', 'smiling face hearts', 'love adore cute'],
    ['😍', 'heart eyes', 'love crush wow'],
    ['🤩', 'star struck', 'amazed wow excited'],
    ['😘', 'face blowing kiss', 'love kiss'],
    ['😗', 'kissing face', 'kiss'],
    ['☺️', 'smiling face', 'blush calm'],
    ['😚', 'kissing face closed eyes', 'kiss cute'],
    ['😙', 'kissing face smiling eyes', 'whistle kiss'],
    ['🥲', 'smiling face tear', 'proud bittersweet'],
    ['😋', 'face savoring food', 'yum tasty delicious'],
    ['😛', 'face with tongue', 'playful silly'],
    ['😜', 'winking face tongue', 'crazy prank wink'],
    ['🤪', 'zany face', 'goofy wild crazy'],
    ['😝', 'squinting face tongue', 'silly gross'],
    ['🤑', 'money mouth face', 'rich cash dollar'],
    ['🤗', 'hugging face', 'hug warm welcome'],
    ['🤭', 'face hand over mouth', 'oops giggle secret'],
    ['🫢', 'face open eyes hand mouth', 'gasp omg surprise'],
    ['🫣', 'face peeking eye', 'shy scared peek'],
    ['🤫', 'shushing face', 'quiet secret shh'],
    ['🤔', 'thinking face', 'hmm wonder think'],
    ['🫡', 'saluting face', 'respect yes sir salute'],
    ['🤐', 'zipper mouth face', 'secret quiet mute'],
    ['🤨', 'face raised eyebrow', 'sus doubt skeptical'],
    ['😐', 'neutral face', 'meh blank ok'],
    ['😑', 'expressionless face', 'bruh blank'],
    ['😶', 'face without mouth', 'speechless silent'],
    ['🫥', 'dotted line face', 'invisible hide fade'],
    ['😏', 'smirking face', 'smug slick'],
    ['😒', 'unamused face', 'annoyed meh sideeye'],
    ['🙄', 'face rolling eyes', 'eyeroll whatever'],
    ['😬', 'grimacing face', 'awkward yikes cringe'],
    ['😮‍💨', 'face exhaling', 'sigh relief tired'],
    ['🤥', 'lying face', 'lie pinocchio'],
    ['😌', 'relieved face', 'calm peace chill'],
    ['😔', 'pensive face', 'sad down sorry'],
    ['😪', 'sleepy face', 'tired nap'],
    ['🤤', 'drooling face', 'hungry want yum'],
    ['😴', 'sleeping face', 'sleep zzz tired bed'],
    ['😷', 'face medical mask', 'sick mask'],
    ['🤒', 'face thermometer', 'sick fever ill'],
    ['🤕', 'face head bandage', 'hurt ouch'],
    ['🤢', 'nauseated face', 'sick gross'],
    ['🤮', 'face vomiting', 'puke gross'],
    ['🤧', 'sneezing face', 'achoo cold'],
    ['🥵', 'hot face', 'sweat spicy summer'],
    ['🥶', 'cold face', 'freeze ice winter'],
    ['🥴', 'woozy face', 'dizzy drunk tired'],
    ['😵', 'face crossed out eyes', 'dead dizzy knockout'],
    ['😵‍💫', 'face spiral eyes', 'hypnotized confused'],
    ['🤯', 'exploding head', 'mindblown shock wow'],
    ['🤠', 'cowboy hat face', 'yeehaw western'],
    ['🥳', 'partying face', 'party birthday celebrate'],
    ['🥸', 'disguised face', 'glasses mustache spy'],
    ['😎', 'smiling face sunglasses', 'cool shades chill'],
    ['🤓', 'nerd face', 'glasses smart geek'],
    ['🧐', 'face monocle', 'inspect classy sus'],
    ['😕', 'confused face', 'huh unsure'],
    ['🫤', 'face diagonal mouth', 'meh unsure'],
    ['😟', 'worried face', 'concern anxious'],
    ['🙁', 'slightly frowning face', 'sad frown'],
    ['☹️', 'frowning face', 'sad'],
    ['😮', 'face open mouth', 'wow oh gasp'],
    ['😯', 'hushed face', 'surprise quiet'],
    ['😲', 'astonished face', 'shock omg'],
    ['😳', 'flushed face', 'blush shy oops'],
    ['🥺', 'pleading face', 'puppy please cute'],
    ['🥹', 'face holding back tears', 'touched emotional'],
    ['😦', 'frowning face open mouth', 'shock'],
    ['😧', 'anguished face', 'oh no'],
    ['😨', 'fearful face', 'scared fear'],
    ['😰', 'anxious face sweat', 'nervous panic'],
    ['😥', 'sad but relieved face', 'phew'],
    ['😢', 'crying face', 'sad tear cry'],
    ['😭', 'loudly crying face', 'sob cry laugh'],
    ['😱', 'face screaming fear', 'omg scream'],
    ['😖', 'confounded face', 'frustrated'],
    ['😣', 'persevering face', 'struggle'],
    ['😞', 'disappointed face', 'sad letdown'],
    ['😓', 'downcast face sweat', 'tired stress'],
    ['😩', 'weary face', 'exhausted groan'],
    ['😫', 'tired face', 'exhausted whine'],
    ['🥱', 'yawning face', 'bored sleepy'],
    ['😤', 'face steam from nose', 'triumph angry huff'],
    ['😡', 'pouting face', 'angry mad rage'],
    ['😠', 'angry face', 'mad annoyed'],
    ['🤬', 'face symbols mouth', 'swear rage curse'],
    ['😈', 'smiling face horns', 'devil evil grin'],
    ['👿', 'angry face horns', 'demon mad'],
    ['💀', 'skull', 'dead lol bruh rip'],
    ['☠️', 'skull crossbones', 'pirate danger'],
    ['💩', 'pile of poo', 'poop funny'],
    ['🤡', 'clown face', 'clown joke silly'],
    ['👹', 'ogre', 'monster oni'],
    ['👺', 'goblin', 'mask'],
    ['👻', 'ghost', 'boo spooky snap'],
    ['👽', 'alien', 'ufo space'],
    ['👾', 'alien monster', 'retro game pixel'],
    ['🤖', 'robot', 'bot tech ai'],
    ['😺', 'grinning cat', 'cat smile'],
    ['😸', 'grinning cat smiling eyes', 'cat happy'],
    ['😹', 'cat tears of joy', 'cat lol'],
    ['😻', 'smiling cat heart eyes', 'cat love'],
    ['😼', 'cat wry smile', 'cat smirk'],
    ['😽', 'kissing cat', 'cat kiss'],
    ['🙀', 'weary cat', 'cat shock'],
    ['😿', 'crying cat', 'cat sad'],
    ['😾', 'pouting cat', 'cat angry'],
    ['🙈', 'see no evil monkey', 'shy oops'],
    ['🙉', 'hear no evil monkey', 'ignore'],
    ['🙊', 'speak no evil monkey', 'secret oops'],
  ]),

  ...expand('gestures', [
    ['👋', 'waving hand', 'hi hello bye wave hey'],
    ['🤚', 'raised back of hand', 'stop hand'],
    ['🖐️', 'hand fingers splayed', 'five stop high five'],
    ['✋', 'raised hand', 'stop high five'],
    ['🖖', 'vulcan salute', 'spock live long'],
    ['🫱', 'rightwards hand', 'reach handshake'],
    ['🫲', 'leftwards hand', 'reach'],
    ['🫳', 'palm down hand', 'drop'],
    ['🫴', 'palm up hand', 'offer'],
    ['👌', 'ok hand', 'perfect nice good'],
    ['🤌', 'pinched fingers', 'italian chef kiss'],
    ['🤏', 'pinching hand', 'small tiny little'],
    ['✌️', 'victory hand', 'peace two'],
    ['🤞', 'crossed fingers', 'luck hope wish'],
    ['🫰', 'hand index thumb crossed', 'money finger heart'],
    ['🤟', 'love you gesture', 'ily rock'],
    ['🤘', 'sign of the horns', 'rock metal'],
    ['🤙', 'call me hand', 'shaka hang loose bro'],
    ['👈', 'backhand pointing left', 'left point'],
    ['👉', 'backhand pointing right', 'right point'],
    ['👆', 'backhand pointing up', 'up this'],
    ['🖕', 'middle finger', 'rude'],
    ['👇', 'backhand pointing down', 'down below'],
    ['☝️', 'index pointing up', 'one actually'],
    ['🫵', 'index pointing at viewer', 'you'],
    ['👍', 'thumbs up', 'yes ok good nice like'],
    ['👎', 'thumbs down', 'no bad dislike'],
    ['✊', 'raised fist', 'power punch'],
    ['👊', 'oncoming fist', 'brofist punch bump'],
    ['🤛', 'left facing fist', 'bump'],
    ['🤜', 'right facing fist', 'bump'],
    ['👏', 'clapping hands', 'applause bravo clap'],
    ['🙌', 'raising hands', 'hooray praise yay'],
    ['🫶', 'heart hands', 'love thanks care'],
    ['👐', 'open hands', 'jazz hug'],
    ['🤲', 'palms up together', 'prayer'],
    ['🤝', 'handshake', 'deal agree welcome'],
    ['🙏', 'folded hands', 'please thanks pray'],
    ['✍️', 'writing hand', 'note write'],
    ['💅', 'nail polish', 'slay sass queen'],
    ['🤳', 'selfie', 'phone camera'],
    ['💪', 'flexed biceps', 'strong gym muscle'],
    ['🦾', 'mechanical arm', 'cyborg strong'],
    ['🦵', 'leg', 'kick'],
    ['🦶', 'foot', 'step'],
    ['👂', 'ear', 'listen hear'],
    ['👃', 'nose', 'smell'],
    ['🧠', 'brain', 'smart iq think'],
    ['👀', 'eyes', 'look sus peek see'],
    ['👁️', 'eye', 'watch see'],
    ['👅', 'tongue', 'taste'],
    ['👄', 'mouth', 'lips'],
    ['🫦', 'biting lip', 'nervous flirt'],
    ['👶', 'baby', 'kid'],
    ['🧒', 'child', 'kid'],
    ['🧑', 'person', 'human'],
    ['🕺', 'man dancing', 'disco party dance'],
    ['💃', 'woman dancing', 'disco party dance'],
    ['🙇', 'person bowing', 'sorry respect'],
    ['🤷', 'person shrugging', 'idk shrug whatever'],
    ['🤦', 'person facepalming', 'bruh smh'],
    ['🙋', 'person raising hand', 'hi me pick'],
    ['🙆', 'person gesturing ok', 'yes'],
    ['🙅', 'person gesturing no', 'stop'],
    ['🏃', 'person running', 'fast sprint'],
    ['🧘', 'person lotus position', 'zen calm yoga'],
    ['🫂', 'people hugging', 'hug comfort friend'],
    ['👑', 'crown', 'king queen owner boss'],
  ]),

  ...expand('hearts', [
    ['❤️', 'red heart', 'love like'],
    ['🧡', 'orange heart', 'love warm'],
    ['💛', 'yellow heart', 'love gold friend'],
    ['💚', 'green heart', 'love emerald doom'],
    ['💙', 'blue heart', 'love cool'],
    ['💜', 'purple heart', 'love violet'],
    ['🖤', 'black heart', 'dark goth love'],
    ['🤍', 'white heart', 'pure love'],
    ['🤎', 'brown heart', 'love'],
    ['🩷', 'pink heart', 'cute love'],
    ['🩵', 'light blue heart', 'sky love'],
    ['🩶', 'grey heart', 'neutral love'],
    ['💔', 'broken heart', 'sad breakup hurt'],
    ['❤️‍🔥', 'heart on fire', 'passion hype'],
    ['❤️‍🩹', 'mending heart', 'heal better'],
    ['❣️', 'heart exclamation', 'love'],
    ['💕', 'two hearts', 'love cute'],
    ['💞', 'revolving hearts', 'love'],
    ['💓', 'beating heart', 'love pulse'],
    ['💗', 'growing heart', 'love'],
    ['💖', 'sparkling heart', 'love shiny'],
    ['💘', 'heart with arrow', 'cupid love'],
    ['💝', 'heart with ribbon', 'gift love'],
    ['💟', 'heart decoration', 'love'],
    ['💋', 'kiss mark', 'lips kiss'],
    ['💌', 'love letter', 'mail note'],
    ['💐', 'bouquet', 'flowers'],
    ['🌹', 'rose', 'flower love'],
    ['🌸', 'cherry blossom', 'sakura flower pink'],
    ['🌺', 'hibiscus', 'flower tropical'],
    ['🌻', 'sunflower', 'flower happy'],
    ['🌷', 'tulip', 'flower spring'],
  ]),

  ...expand('animals', [
    ['🐶', 'dog face', 'puppy pet woof'],
    ['🐱', 'cat face', 'kitty meow pet'],
    ['🐭', 'mouse face', 'rat'],
    ['🐹', 'hamster', 'cute pet'],
    ['🐰', 'rabbit face', 'bunny'],
    ['🦊', 'fox', 'clever'],
    ['🐻', 'bear', 'teddy'],
    ['🐼', 'panda', 'bamboo cute'],
    ['🐻‍❄️', 'polar bear', 'ice'],
    ['🐨', 'koala', 'cute'],
    ['🐯', 'tiger face', 'roar'],
    ['🦁', 'lion', 'king roar'],
    ['🐮', 'cow face', 'moo'],
    ['🐷', 'pig face', 'oink'],
    ['🐸', 'frog', 'pepe ribbit'],
    ['🐵', 'monkey face', 'ape'],
    ['🐔', 'chicken', 'bird'],
    ['🐧', 'penguin', 'ice cold'],
    ['🐦', 'bird', 'tweet'],
    ['🐥', 'front facing baby chick', 'cute bird'],
    ['🦆', 'duck', 'quack'],
    ['🦅', 'eagle', 'fly'],
    ['🦉', 'owl', 'wise night'],
    ['🦇', 'bat', 'spooky'],
    ['🐺', 'wolf', 'howl'],
    ['🐗', 'boar', 'pig'],
    ['🐴', 'horse face', 'pony'],
    ['🦄', 'unicorn', 'magic rainbow'],
    ['🐝', 'honeybee', 'bee buzz'],
    ['🐛', 'bug', 'code'],
    ['🦋', 'butterfly', 'pretty nature'],
    ['🐌', 'snail', 'slow'],
    ['🐞', 'lady beetle', 'bug luck'],
    ['🐜', 'ant', 'insect'],
    ['🕷️', 'spider', 'web spooky'],
    ['🦂', 'scorpion', 'desert'],
    ['🐢', 'turtle', 'slow cute'],
    ['🐍', 'snake', 'python'],
    ['🦎', 'lizard', 'gecko'],
    ['🦖', 't-rex', 'dinosaur dino'],
    ['🦕', 'sauropod', 'dinosaur dino'],
    ['🐙', 'octopus', 'sea'],
    ['🦑', 'squid', 'sea'],
    ['🦐', 'shrimp', 'sea'],
    ['🦞', 'lobster', 'sea'],
    ['🦀', 'crab', 'sea rave'],
    ['🐠', 'tropical fish', 'ocean'],
    ['🐟', 'fish', 'swim'],
    ['🐬', 'dolphin', 'ocean'],
    ['🐳', 'spouting whale', 'ocean big'],
    ['🦈', 'shark', 'ocean'],
    ['🐊', 'crocodile', 'gator'],
    ['🐆', 'leopard', 'fast'],
    ['🐘', 'elephant', 'big'],
    ['🦍', 'gorilla', 'ape strong'],
    ['🦒', 'giraffe', 'tall'],
    ['🦌', 'deer', 'forest'],
    ['🐕', 'dog', 'pet'],
    ['🐈', 'cat', 'pet'],
    ['🐈‍⬛', 'black cat', 'spooky'],
    ['🦩', 'flamingo', 'pink'],
    ['🦚', 'peacock', 'feathers'],
    ['🦜', 'parrot', 'party talk'],
    ['🐉', 'dragon', 'fire fantasy'],
    ['🐾', 'paw prints', 'cat dog'],
    ['🌲', 'evergreen tree', 'forest pine'],
    ['🌳', 'deciduous tree', 'nature'],
    ['🌴', 'palm tree', 'beach tropical'],
    ['🌵', 'cactus', 'desert'],
    ['🍀', 'four leaf clover', 'luck green'],
    ['🍁', 'maple leaf', 'fall autumn'],
    ['🌈', 'rainbow', 'color pride'],
    ['🌙', 'crescent moon', 'night sleep'],
    ['☀️', 'sun', 'bright sunny day'],
    ['⛈️', 'cloud lightning rain', 'storm thunder'],
    ['❄️', 'snowflake', 'snow ice cold'],
  ]),

  ...expand('food', [
    ['🍏', 'green apple', 'fruit'],
    ['🍎', 'red apple', 'fruit'],
    ['🍐', 'pear', 'fruit'],
    ['🍊', 'tangerine', 'orange fruit'],
    ['🍋', 'lemon', 'sour fruit'],
    ['🍌', 'banana', 'fruit'],
    ['🍉', 'watermelon', 'summer fruit'],
    ['🍇', 'grapes', 'fruit'],
    ['🍓', 'strawberry', 'fruit berry'],
    ['🫐', 'blueberries', 'fruit berry'],
    ['🍒', 'cherries', 'fruit'],
    ['🍑', 'peach', 'fruit'],
    ['🥭', 'mango', 'fruit tropical'],
    ['🍍', 'pineapple', 'fruit tropical'],
    ['🥥', 'coconut', 'fruit tropical'],
    ['🥝', 'kiwi fruit', 'fruit green'],
    ['🍅', 'tomato', 'veggie'],
    ['🥑', 'avocado', 'guac toast'],
    ['🥦', 'broccoli', 'green veggie'],
    ['🌶️', 'hot pepper', 'spicy chili'],
    ['🌽', 'ear of corn', 'corn'],
    ['🥕', 'carrot', 'veggie'],
    ['🥔', 'potato', 'spud'],
    ['🥐', 'croissant', 'bread french'],
    ['🥯', 'bagel', 'breakfast'],
    ['🍞', 'bread', 'toast loaf'],
    ['🧀', 'cheese wedge', 'cheese'],
    ['🥚', 'egg', 'breakfast'],
    ['🍳', 'cooking', 'egg pan breakfast'],
    ['🧇', 'waffle', 'breakfast'],
    ['🥞', 'pancakes', 'breakfast'],
    ['🥓', 'bacon', 'breakfast'],
    ['🍔', 'hamburger', 'burger fastfood'],
    ['🍟', 'french fries', 'fries snack'],
    ['🍕', 'pizza', 'slice cheese dinner'],
    ['🌭', 'hot dog', 'food'],
    ['🥪', 'sandwich', 'lunch'],
    ['🌮', 'taco', 'mexican'],
    ['🌯', 'burrito', 'wrap'],
    ['🥗', 'green salad', 'healthy'],
    ['🍝', 'spaghetti', 'pasta noodle'],
    ['🍜', 'steaming bowl', 'ramen noodle soup'],
    ['🍲', 'pot of food', 'stew soup'],
    ['🍛', 'curry rice', 'indian spicy'],
    ['🍣', 'sushi', 'japanese fish'],
    ['🍱', 'bento box', 'lunch'],
    ['🥟', 'dumpling', 'momo'],
    ['🍤', 'fried shrimp', 'tempura'],
    ['🍦', 'soft ice cream', 'dessert sweet'],
    ['🍧', 'shaved ice', 'dessert'],
    ['🍨', 'ice cream', 'dessert sweet'],
    ['🍩', 'doughnut', 'donut sweet'],
    ['🍪', 'cookie', 'snack sweet'],
    ['🎂', 'birthday cake', 'party bday'],
    ['🍰', 'shortcake', 'cake dessert'],
    ['🧁', 'cupcake', 'dessert sweet'],
    ['🍫', 'chocolate bar', 'sweet candy'],
    ['🍬', 'candy', 'sweet'],
    ['🍭', 'lollipop', 'candy sweet'],
    ['🍿', 'popcorn', 'movie snack'],
    ['☕', 'hot beverage', 'coffee tea cafe'],
    ['🍵', 'teacup without handle', 'tea matcha'],
    ['🧋', 'bubble tea', 'boba drink'],
    ['🥤', 'cup with straw', 'soda drink'],
    ['🧃', 'beverage box', 'juice drink'],
    ['🥛', 'glass of milk', 'milk drink'],
    ['🍹', 'tropical drink', 'juice'],
    ['🥂', 'clinking glasses', 'cheers toast party'],
  ]),

  ...expand('activities', [
    ['⚽', 'soccer ball', 'football sport'],
    ['🏀', 'basketball', 'hoops sport'],
    ['🏈', 'american football', 'sport'],
    ['⚾', 'baseball', 'sport'],
    ['🥎', 'softball', 'sport'],
    ['🎾', 'tennis', 'sport'],
    ['🏐', 'volleyball', 'sport'],
    ['🏉', 'rugby football', 'sport'],
    ['🎱', 'pool 8 ball', 'billiards'],
    ['🏓', 'ping pong', 'table tennis'],
    ['🏸', 'badminton', 'sport'],
    ['🏒', 'ice hockey', 'sport'],
    ['🏏', 'cricket game', 'bat ball sport'],
    ['⛳', 'flag in hole', 'golf'],
    ['🏹', 'bow and arrow', 'archery'],
    ['🥊', 'boxing glove', 'fight'],
    ['🥋', 'martial arts uniform', 'karate'],
    ['🛹', 'skateboard', 'skate'],
    ['🎿', 'skis', 'snow winter'],
    ['🏂', 'snowboarder', 'snow'],
    ['🏋️', 'person lifting weights', 'gym workout'],
    ['🎮', 'video game', 'controller gaming play'],
    ['🕹️', 'joystick', 'arcade game'],
    ['🎲', 'game die', 'dice board'],
    ['♟️', 'chess pawn', 'chess game'],
    ['🎯', 'bullseye', 'target dart win'],
    ['🎳', 'bowling', 'strike'],
    ['🎨', 'artist palette', 'art draw paint'],
    ['🎭', 'performing arts', 'drama theater'],
    ['🎬', 'clapper board', 'movie film'],
    ['🎤', 'microphone', 'sing karaoke'],
    ['🎧', 'headphone', 'audio sound'],
    ['🎸', 'guitar', 'rock'],
    ['🎹', 'musical keyboard', 'piano'],
    ['🥁', 'drum', 'beat'],
    ['🏆', 'trophy', 'win champion gg'],
    ['🥇', '1st place medal', 'gold win'],
    ['🥈', '2nd place medal', 'silver'],
    ['🥉', '3rd place medal', 'bronze'],
    ['🏅', 'sports medal', 'award'],
    ['🎉', 'party popper', 'congrats celebrate'],
    ['🎊', 'confetti ball', 'party'],
    ['🎈', 'balloon', 'birthday party'],
    ['🎁', 'wrapped gift', 'present dope'],
    ['🪩', 'mirror ball', 'disco party admin abuse'],
    ['🪁', 'kite', 'fly wind'],
    ['🧸', 'teddy bear', 'cute toy'],
    ['🧩', 'puzzle piece', 'brain'],
    ['🃏', 'joker', 'card'],
  ].filter((x) => x.length >= 2) as CompactEmoji[]),

  ...expand('travel', [
    ['🚗', 'automobile', 'car drive'],
    ['🚕', 'taxi', 'cab car'],
    ['🚙', 'sport utility vehicle', 'suv car'],
    ['🚌', 'bus', 'transit'],
    ['🏎️', 'racing car', 'f1 fast speed'],
    ['🚓', 'police car', 'cop'],
    ['🚑', 'ambulance', 'emergency'],
    ['🚒', 'fire engine', 'truck'],
    ['🚚', 'delivery truck', 'shipping'],
    ['🛵', 'motor scooter', 'vespa'],
    ['🏍️', 'motorcycle', 'bike fast'],
    ['🚲', 'bicycle', 'bike ride'],
    ['🛴', 'kick scooter', 'ride'],
    ['✈️', 'airplane', 'flight travel'],
    ['🚀', 'rocket', 'space launch moon hype'],
    ['🛸', 'flying saucer', 'ufo alien'],
    ['🚁', 'helicopter', 'fly'],
    ['⛵', 'sailboat', 'boat ocean'],
    ['🚤', 'speedboat', 'boat'],
    ['🚢', 'ship', 'cruise'],
    ['🚂', 'locomotive', 'train'],
    ['🗺️', 'world map', 'travel'],
    ['🧭', 'compass', 'explore'],
    ['🏠', 'house', 'home'],
    ['🏡', 'house garden', 'home'],
    ['🏢', 'office building', 'work'],
    ['🏫', 'school', 'class study'],
    ['🏰', 'castle', 'latveria royal'],
    ['🗼', 'tokyo tower', 'japan'],
    ['🗽', 'statue of liberty', 'nyc'],
    ['🏝️', 'desert island', 'beach vacation'],
    ['🏖️', 'beach umbrella', 'vacation'],
    ['🏔️', 'snow capped mountain', 'hike'],
    ['🌋', 'volcano', 'lava'],
    ['🏕️', 'camping', 'tent'],
    ['🌆', 'cityscape dusk', 'sunset city'],
    ['🌃', 'night with stars', 'city night'],
    ['🌅', 'sunrise', 'morning'],
    ['🌄', 'sunrise over mountains', 'morning'],
    ['🌍', 'globe europe africa', 'earth world'],
    ['🌎', 'globe americas', 'earth world'],
    ['🌏', 'globe asia australia', 'earth world'],
    ['🪐', 'ringed planet', 'saturn space'],
    ['⭐', 'star', 'favorite rate'],
    ['🌟', 'glowing star', 'shine sparkle'],
    ['🌠', 'shooting star', 'wish'],
  ]),

  ...expand('objects', [
    ['⌚', 'watch', 'time clock'],
    ['📱', 'mobile phone', 'iphone call'],
    ['💻', 'laptop', 'computer code dev'],
    ['⌨️', 'keyboard', 'type code'],
    ['🖥️', 'desktop computer', 'pc'],
    ['🖱️', 'computer mouse', 'click'],
    ['💾', 'floppy disk', 'save retro'],
    ['💿', 'optical disk', 'cd'],
    ['📷', 'camera', 'photo snap'],
    ['📸', 'camera with flash', 'photo'],
    ['📹', 'video camera', 'record'],
    ['🎥', 'movie camera', 'film'],
    ['📺', 'television', 'tv watch'],
    ['📻', 'radio', 'broadcast'],
    ['🎙️', 'studio microphone', 'voice podcast'],
    ['⏰', 'alarm clock', 'wake time'],
    ['⏳', 'hourglass not done', 'wait time'],
    ['💡', 'light bulb', 'idea bright'],
    ['🔦', 'flashlight', 'light'],
    ['🕯️', 'candle', 'mood'],
    ['🔋', 'battery', 'charge power'],
    ['🔌', 'electric plug', 'power'],
    ['💵', 'dollar banknote', 'money cash'],
    ['💰', 'money bag', 'rich cash dope'],
    ['💎', 'gem stone', 'diamond rare dope'],
    ['📦', 'package', 'box gift'],
    ['📧', 'e-mail', 'email mail'],
    ['📝', 'memo', 'note write'],
    ['📚', 'books', 'read study library'],
    ['📖', 'open book', 'read'],
    ['✏️', 'pencil', 'edit draw'],
    ['🖊️', 'pen', 'write'],
    ['📌', 'pushpin', 'pin'],
    ['📍', 'round pushpin', 'location map'],
    ['✂️', 'scissors', 'cut'],
    ['🔗', 'link', 'url chain'],
    ['🔒', 'locked', 'secure private'],
    ['🔓', 'unlocked', 'open'],
    ['🔑', 'key', 'access password'],
    ['🛡️', 'shield', 'protect avengers defense'],
    ['⚔️', 'crossed swords', 'battle fight'],
    ['🔨', 'hammer', 'mjolnir thor tool'],
    ['🧪', 'test tube', 'science lab'],
    ['🧲', 'magnet', 'pull'],
    ['🔮', 'crystal ball', 'magic future'],
    ['🧸', 'plush bear', 'toy'],
    ['🕶️', 'sunglasses', 'cool'],
  ]),

  ...expand('symbols', [
    ['✅', 'check mark button', 'yes done ok'],
    ['❌', 'cross mark', 'no wrong cancel'],
    ['❎', 'cross mark button', 'no'],
    ['✔️', 'check mark', 'yes'],
    ['➕', 'plus', 'add'],
    ['➖', 'minus', 'subtract'],
    ['♾️', 'infinity', 'forever unlimited'],
    ['‼️', 'double exclamation', 'urgent omg'],
    ['⁉️', 'exclamation question', 'what'],
    ['❓', 'question mark', 'help ask'],
    ['❗', 'exclamation mark', 'alert important'],
    ['💯', 'hundred points', '100 real facts keep'],
    ['💢', 'anger symbol', 'mad anime'],
    ['💭', 'thought balloon', 'think'],
    ['💬', 'speech balloon', 'chat talk'],
    ['💤', 'zzz', 'sleep tired'],
    ['💥', 'collision', 'boom bang pow'],
    ['💫', 'dizzy', 'star sparkle'],
    ['💦', 'sweat droplets', 'water'],
    ['💨', 'dashing away', 'fast wind'],
    ['🔥', 'fire', 'lit hot hype flame'],
    ['✨', 'sparkles', 'magic shiny aesthetic'],
    ['⚡', 'high voltage', 'lightning thor zap fast'],
    ['☢️', 'radioactive', 'danger'],
    ['⚠️', 'warning', 'caution alert'],
    ['🚫', 'prohibited', 'no ban stop'],
    ['♻️', 'recycling symbol', 'green'],
    ['🟢', 'green circle', 'online live'],
    ['🟣', 'purple circle', 'violet'],
    ['🔴', 'red circle', 'stop live'],
    ['🟡', 'yellow circle', 'idle'],
    ['🔵', 'blue circle', 'info'],
    ['🎵', 'musical note', 'sound vibe'],
    ['🎶', 'musical notes', 'vibe'],
    ['🔔', 'bell', 'notify alert'],
    ['🔕', 'bell slashed', 'mute dnd'],
    ['🏁', 'chequered flag', 'finish race'],
    ['🚩', 'triangular flag', 'red flag'],
    ['🇺🇸', 'flag united states', 'usa america'],
    ['🇮🇳', 'flag india', 'in'],
    ['🇬🇧', 'flag united kingdom', 'uk britain'],
    ['🇨🇦', 'flag canada', 'ca'],
    ['🇯🇵', 'flag japan', 'jp anime'],
    ['🇰🇷', 'flag south korea', 'kr'],
    ['🇩🇪', 'flag germany', 'de'],
    ['🇫🇷', 'flag france', 'fr'],
    ['🇧🇷', 'flag brazil', 'br'],
    ['🇦🇺', 'flag australia', 'au'],
    ['🇪🇸', 'flag spain', 'es'],
    ['🇮🇹', 'flag italy', 'it'],
    ['🇲🇽', 'flag mexico', 'mx'],
    ['🇸🇬', 'flag singapore', 'sg'],
  ]),
];

// Deduplicate while preserving order
const _seenEmoji = new Set<string>();
export const UNIQUE_EMOJI_CATALOG: EmojiEntry[] = EMOJI_CATALOG.filter((entry) => {
  if (_seenEmoji.has(entry.emoji)) return false;
  _seenEmoji.add(entry.emoji);
  return true;
});

export function searchEmojis(query: string, category?: EmojiCategoryId | 'all'): EmojiEntry[] {
  const q = query.trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  return UNIQUE_EMOJI_CATALOG.filter((entry) => {
    if (category && category !== 'all' && entry.category !== category) return false;
    if (terms.length === 0) return true;
    const haystack = `${entry.name} ${entry.category} ${entry.keywords.join(' ')} ${entry.emoji}`.toLowerCase();
    return terms.every((t) => haystack.includes(t));
  });
}

// ============================================================================
// Discord-Style Animated Stickers Catalog
// ============================================================================

export type StickerId =
  | 'wave_hi'
  | 'clap_hype'
  | 'salute_boss'
  | 'hug_warm'
  | 'welcome_banner'
  | 'high_five'
  | 'peeking_hi'
  | 'gm_sun'
  | 'laugh_cry'
  | 'mind_blown'
  | 'sus_peek'
  | 'sad_cat'
  | 'facepalm_bruh'
  | 'shook_spark'
  | 'sip_tea'
  | 'chef_kiss'
  | 'crying_river'
  | 'bonk_ham'
  | 'fire_hype'
  | 'gg_crown'
  | 'party_blob'
  | 'rocket_boom'
  | 'trophy_win'
  | 'disco_fever'
  | 'confetti_cannon'
  | 'goat_bolt'
  | 'money_rain'
  | 'heart_eyes'
  | 'cool_shades'
  | 'dance_vibe'
  | 'sleepy_zzz'
  | 'cat_bongo'
  | 'coffee_chill'
  | 'gaming_pro'
  | 'pizza_party'
  | 'ghost_boo';

export type StickerCategory = 'all' | 'greetings' | 'reactions' | 'hype' | 'vibes';

export interface StickerMeta {
  id: StickerId;
  name: string;
  caption: string;
  category: Exclude<StickerCategory, 'all'>;
  keywords: string[];
  accentHex: string;
}

export const STICKER_CATEGORIES: { id: StickerCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'greetings', label: 'Greetings' },
  { id: 'reactions', label: 'Reactions' },
  { id: 'hype', label: 'Hype' },
  { id: 'vibes', label: 'Vibes' },
];

export const STICKER_CATALOG: StickerMeta[] = [
  {
    id: 'wave_hi',
    name: 'Waving Hi',
    caption: 'Hi!',
    category: 'greetings',
    keywords: ['hi', 'hello', 'hey', 'wave', 'welcome', 'greet', 'yo', 'sup', 'dm'],
    accentHex: '#9CFC33',
  },
  {
    id: 'clap_hype',
    name: 'Big Clap',
    caption: 'Bravo!',
    category: 'greetings',
    keywords: ['clap', 'applause', 'bravo', 'nice', 'respect', 'congrats', 'welcome'],
    accentHex: '#38bdf8',
  },
  {
    id: 'salute_boss',
    name: 'Respect Salute',
    caption: 'Yes sir!',
    category: 'greetings',
    keywords: ['salute', 'respect', 'boss', 'sir', 'ay', 'roger', 'duty', 'greet'],
    accentHex: '#34d399',
  },
  {
    id: 'hug_warm',
    name: 'Big Hug',
    caption: 'Come here!',
    category: 'greetings',
    keywords: ['hug', 'warm', 'friend', 'comfort', 'cute', 'welcome', 'love'],
    accentHex: '#fb7185',
  },
  {
    id: 'welcome_banner',
    name: 'Welcome In',
    caption: 'Welcome!',
    category: 'greetings',
    keywords: ['welcome', 'join', 'new', 'hey', 'hi', 'star', 'cheer'],
    accentHex: '#facc15',
  },
  {
    id: 'high_five',
    name: 'High Five',
    caption: 'Up top!',
    category: 'greetings',
    keywords: ['high five', 'highfive', 'clap', 'slap', 'nice', 'team', 'friend', 'yay', 'agree'],
    accentHex: '#fde047',
  },
  {
    id: 'peeking_hi',
    name: 'Shy Peek',
    caption: 'Psst... hi!',
    category: 'greetings',
    keywords: ['peek', 'shy', 'hello', 'hi', 'hey', 'cute', 'hi there', 'psst', 'creep'],
    accentHex: '#34d399',
  },
  {
    id: 'gm_sun',
    name: 'Good Morning',
    caption: 'GM!',
    category: 'greetings',
    keywords: ['gm', 'morning', 'good morning', 'sun', 'sunrise', 'wake', 'hello', 'bright'],
    accentHex: '#fbbf24',
  },
  {
    id: 'laugh_cry',
    name: 'ROFL Laugh',
    caption: 'Haha!',
    category: 'reactions',
    keywords: ['lol', 'lmao', 'rofl', 'laugh', 'funny', 'cry', 'haha', 'joke'],
    accentHex: '#facc15',
  },
  {
    id: 'mind_blown',
    name: 'Mind Blown',
    caption: 'Whoa!',
    category: 'reactions',
    keywords: ['wow', 'omg', 'mindblown', 'shock', 'explode', 'crazy', 'insane'],
    accentHex: '#f472b6',
  },
  {
    id: 'sus_peek',
    name: 'Wait What?',
    caption: 'Sus...',
    category: 'reactions',
    keywords: ['sus', 'eyes', 'peek', 'what', 'doubt', 'hmm', 'confused', 'sideeye'],
    accentHex: '#c084fc',
  },
  {
    id: 'sad_cat',
    name: 'Big Sad',
    caption: 'Aww...',
    category: 'reactions',
    keywords: ['sad', 'cry', 'please', 'aww', 'sorry', 'rip', 'puppy', 'tears'],
    accentHex: '#60a5fa',
  },
  {
    id: 'facepalm_bruh',
    name: 'Bruh Moment',
    caption: 'Bruh...',
    category: 'reactions',
    keywords: ['bruh', 'facepalm', 'smh', 'oops', 'fail', 'seriously', 'cringe'],
    accentHex: '#fb923c',
  },
  {
    id: 'shook_spark',
    name: 'No Way!',
    caption: 'Shook!',
    category: 'reactions',
    keywords: ['shook', 'shock', 'no way', 'wtf', 'zap', 'lightning', 'surprise', 'omg'],
    accentHex: '#38bdf8',
  },
  {
    id: 'sip_tea',
    name: 'Spill Tea',
    caption: 'Sip...',
    category: 'reactions',
    keywords: ['tea', 'sip', 'drama', 'smug', 'quiet', 'chill', 'mood', 'unbothered'],
    accentHex: '#4ade80',
  },
  {
    id: 'chef_kiss',
    name: 'Chef’s Kiss',
    caption: 'Mwah!',
    category: 'reactions',
    keywords: ['chef', 'kiss', 'mwah', 'perfect', 'perfection', 'peak', 'masterpiece', 'delicious'],
    accentHex: '#fb7185',
  },
  {
    id: 'crying_river',
    name: 'Sobbing River',
    caption: 'NOOO!',
    category: 'reactions',
    keywords: ['sob', 'cry', 'river', 'waterfall', 'tears', 'sad', 'drama', 'anime', 'nooo'],
    accentHex: '#38bdf8',
  },
  {
    id: 'bonk_ham',
    name: 'BONK!',
    caption: 'Bonk!',
    category: 'reactions',
    keywords: ['bonk', 'hammer', 'mallet', 'stop', 'no', 'silly', 'meme', 'hit', 'thwack'],
    accentHex: '#f59e0b',
  },
  {
    id: 'fire_hype',
    name: 'Pure Fire',
    caption: 'Lit!',
    category: 'hype',
    keywords: ['fire', 'lit', 'hot', 'hype', 'flame', 'boom', 'clutch'],
    accentHex: '#fb923c',
  },
  {
    id: 'gg_crown',
    name: 'GG Crown',
    caption: 'GG!',
    category: 'hype',
    keywords: ['gg', 'win', 'crown', 'king', 'queen', 'owner', 'boss', 'champion'],
    accentHex: '#fde047',
  },
  {
    id: 'party_blob',
    name: 'Party Time',
    caption: 'Wooo!',
    category: 'hype',
    keywords: ['party', 'celebrate', 'disco', 'admin', 'abuse', 'confetti', 'birthday'],
    accentHex: '#e879f9',
  },
  {
    id: 'rocket_boom',
    name: 'Blast Off',
    caption: 'Let’s go!',
    category: 'hype',
    keywords: ['rocket', 'moon', 'launch', 'fast', 'lfg', 'lets go', 'space'],
    accentHex: '#34d399',
  },
  {
    id: 'trophy_win',
    name: 'Victory Cup',
    caption: 'W!',
    category: 'hype',
    keywords: ['trophy', 'win', 'victory', 'cup', 'first', 'goat', 'champion', 'w'],
    accentHex: '#fbbf24',
  },
  {
    id: 'disco_fever',
    name: 'Disco Fever',
    caption: 'Party!',
    category: 'hype',
    keywords: ['disco', 'party', 'admin abuse', 'ball', 'rainbow', 'lights', 'vibe'],
    accentHex: '#f472b6',
  },
  {
    id: 'confetti_cannon',
    name: 'Confetti Pop',
    caption: 'Tada!',
    category: 'hype',
    keywords: ['confetti', 'popper', 'tada', 'celebrate', 'congrats', 'party', 'yay', 'birthday'],
    accentHex: '#a855f7',
  },
  {
    id: 'goat_bolt',
    name: 'GOAT Mode',
    caption: 'GOAT!',
    category: 'hype',
    keywords: ['goat', 'lightning', 'bolt', 'cracked', 'pro', 'legend', 'energy', 'insane', 'clutch'],
    accentHex: '#9CFC33',
  },
  {
    id: 'money_rain',
    name: 'Make It Rain',
    caption: 'Rich!',
    category: 'hype',
    keywords: ['money', 'cash', 'coin', 'coins', 'dope', 'dopes', 'rich', 'bag', 'stonks', 'flex'],
    accentHex: '#34d399',
  },
  {
    id: 'heart_eyes',
    name: 'Big Love',
    caption: 'Love it!',
    category: 'vibes',
    keywords: ['love', 'heart', 'cute', 'thanks', 'adore', 'sweet', 'wholesome'],
    accentHex: '#fb7185',
  },
  {
    id: 'cool_shades',
    name: 'Cool Shades',
    caption: 'Too cool',
    category: 'vibes',
    keywords: ['cool', 'shades', 'sunglasses', 'chill', 'smooth', 'boss', 'flex'],
    accentHex: '#22d3ee',
  },
  {
    id: 'dance_vibe',
    name: 'Vibe Check',
    caption: 'Vibing',
    category: 'vibes',
    keywords: ['dance', 'vibe', 'disco', 'groove', 'happy', 'party', 'headphones'],
    accentHex: '#a78bfa',
  },
  {
    id: 'sleepy_zzz',
    name: 'Sleepy Zzz',
    caption: 'Goodnight',
    category: 'vibes',
    keywords: ['sleep', 'zzz', 'tired', 'gn', 'goodnight', 'nap', 'brb', 'afk'],
    accentHex: '#818cf8',
  },
  {
    id: 'cat_bongo',
    name: 'Bongo Cat',
    caption: 'Tap tap!',
    category: 'vibes',
    keywords: ['bongo', 'cat', 'kitty', 'drum', 'cute', 'meme', 'tap', 'vibe'],
    accentHex: '#e879f9',
  },
  {
    id: 'coffee_chill',
    name: 'Chill Sip',
    caption: 'Cozy',
    category: 'vibes',
    keywords: ['coffee', 'mug', 'cozy', 'morning', 'chill', 'relax', 'cafe', 'gm'],
    accentHex: '#f59e0b',
  },
  {
    id: 'gaming_pro',
    name: 'Game On',
    caption: 'Queue up!',
    category: 'vibes',
    keywords: ['game', 'gaming', 'controller', 'play', 'queue', 'squad', 'gg', 'gamer', 'arcade'],
    accentHex: '#a855f7',
  },
  {
    id: 'pizza_party',
    name: 'Pizza Slice',
    caption: 'Yum!',
    category: 'vibes',
    keywords: ['pizza', 'food', 'slice', 'cheese', 'yum', 'party', 'hungry', 'snack'],
    accentHex: '#f97316',
  },
  {
    id: 'ghost_boo',
    name: 'Lil Boo',
    caption: 'Boo!',
    category: 'vibes',
    keywords: ['ghost', 'boo', 'spooky', 'cute', 'halloween', 'float', 'shy', 'vibe'],
    accentHex: '#c4b5fd',
  },
];

const STICKER_MAP = new Map<StickerId, StickerMeta>(STICKER_CATALOG.map((s) => [s.id, s]));

export function getStickerById(id: string | null | undefined): StickerMeta | null {
  if (!id) return null;
  return STICKER_MAP.get(id as StickerId) ?? null;
}

export function searchStickers(query: string, category: StickerCategory = 'all'): StickerMeta[] {
  const q = query.trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  return STICKER_CATALOG.filter((sticker) => {
    if (category !== 'all' && sticker.category !== category) return false;
    if (terms.length === 0) return true;
    const haystack = `${sticker.name} ${sticker.caption} ${sticker.category} ${sticker.keywords.join(' ')}`.toLowerCase();
    return terms.every((t) => haystack.includes(t));
  });
}

// Clean inline message token format (works automatically across localStorage, Supabase, and live WebSockets)
const STICKER_TOKEN_REGEX = /^\[\[sticker:([a-z0-9_]+)\]\](?:\s+([\s\S]*))?$/i;

export function encodeStickerMessage(stickerId: StickerId, optionalText?: string): string {
  const clean = (optionalText ?? '').trim();
  return clean ? `[[sticker:${stickerId}]] ${clean}` : `[[sticker:${stickerId}]]`;
}

export interface ParsedStickerMessage {
  sticker: StickerMeta;
  text: string;
}

export function parseStickerMessage(content: string | null | undefined): ParsedStickerMessage | null {
  if (!content) return null;
  const match = STICKER_TOKEN_REGEX.exec(content.trim());
  if (!match) return null;
  const sticker = getStickerById(match[1].toLowerCase());
  if (!sticker) return null;
  return {
    sticker,
    text: (match[2] ?? '').trim(),
  };
}

export function formatMessagePreview(
  content: string | null | undefined,
  media?: { image_url?: string | null; voice_url?: string | null },
): string {
  const parsed = parseStickerMessage(content);
  if (parsed) {
    return parsed.text ? `${parsed.text} · ${parsed.sticker.name} sticker` : `${parsed.sticker.name} sticker`;
  }
  if (content && content.trim()) return content.trim();
  if (media?.image_url) return '[image]';
  if (media?.voice_url) return '[voice message]';
  return '[message]';
}

export const RECENT_EMOJIS_STORAGE_KEY = 'doomsday_recent_emojis_v1';
export const MAX_RECENT_EMOJIS = 16;

export function pushRecentEmoji(list: string[], emoji: string): string[] {
  const next = [emoji, ...list.filter((e) => e !== emoji)];
  return next.slice(0, MAX_RECENT_EMOJIS);
}
