// 英語。モードの画面は modes.js、教材ファイルの読み方は content.js
import {catalog} from '../catalog.js';
import {expand} from './content.js';
import {modes, required, buildSession, renderItem, tileNotes} from './modes.js';

const data = catalog('english', expand);
export default {
  ...data,
  modes, expand, required, renderItem,
  buildSession: async x => buildSession(await data.getQuestions(x.unit), x),
  tileNotes: async x => tileNotes(await data.getQuestions(x.all || x.unit), await data.getWords(x.unit), x), // 復習は、はんいに関係なく全部の単元から
};
