// 英語。モードの中身はこれから作る（できたものから status を open にする）
import {catalog} from '../catalog.js';

const soon = (title, icon, desc) => ({title, icon, desc, status: 'coming'});
export default {
  ...catalog('english'),
  modes: {
    flashcards: soon('単語カード', '札', '絵と音で ことばをおぼえよう'),
    spelling: soon('スペルパズル', '組', '文字をならべて 単語をつくろう'),
    'sentence-order': soon('英文パズル', '文', 'ことばをならべて 文をつくろう'),
    dialogue: soon('英会話チャレンジ', '話', 'ぴったりの返事をえらぼう'),
    listening: soon('リスニング', '聞', '英語をきいて えらぼう'),
    pronunciation: soon('発音チャレンジ', '声', 'お手本をきいて 言ってみよう'),
    review: soon('復習', '復', 'もう一度やってみよう'),
    collection: soon('単語図鑑', '図', '見つけたことばを ながめよう'),
  },
};
