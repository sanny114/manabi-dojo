// 英語。モードの画面は modes.js、教材ファイルの読み方は content.js
import {catalog, loadJSON} from '../catalog.js';
import {expand} from './content.js';
import {modes, required, buildSession, renderItem, tileNotes} from './modes.js';

const load = unit => loadJSON(`content/english/${unit.unitId}.json`);
const getQuestions = async unit => expand(unit, await load(unit));
export default {
  ...catalog('english'),
  modes, expand, required, getQuestions, renderItem,
  getWords: async unit => (await load(unit)).words || [],
  buildSession: async x => buildSession(await getQuestions(x.unit), x),
  tileNotes: async x => { const data = await load(x.unit); return tileNotes(expand(x.unit, data), data.words || [], x); },
};
