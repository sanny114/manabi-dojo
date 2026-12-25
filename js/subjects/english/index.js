// 英語。モードの画面は modes.js、教材ファイルの読み方は content.js
import {catalog, loadJSON} from '../catalog.js';
import {expand} from './content.js';
import {modes, required, buildSession, renderItem} from './modes.js';

const soon = (title, icon, desc) => ({title, icon, desc, status: 'coming'});
const getQuestions = async unit => expand(unit, await loadJSON(`content/english/${unit.unitId}.json`));
export default {
  ...catalog('english'),
  modes: {
    ...modes,
    listening: soon('リスニング', '聞', '英語をきいて えらぼう'),
    pronunciation: soon('発音チャレンジ', '声', 'お手本をきいて 言ってみよう'),
    review: soon('復習', '復', 'もう一度やってみよう'),
    collection: soon('単語図鑑', '図', '見つけたことばを ながめよう'),
  },
  expand, required, getQuestions, renderItem,
  buildSession: async x => buildSession(await getQuestions(x.unit), x),
};
