// 算数。問題は教材ファイルに書かず、「型」から毎回作る（数字の作り方は、分数が fraction.js、割合が ratio.js、混み具合が per.js、速さが speed.js、たしざん・ひきざん・九九・わり算が basic.js、2けたの計算・あまりのあるわり算・4年生の小数が middle.js、5年生の小数が decimal.js、かけ算の筆算が multiply.js、わり算の筆算が divide.js、とけいと時間が clock.js、長さ・かさ・重さが measure.js、図形の面積が area.js、1〜3年の文章題が story.js）。復習・段階は型ごとに、1周は単元ごとに数える（plan.js）
import {catalog} from '../catalog.js';
import {esc} from '../../core/util.js';
import {pickReview} from '../../core/mastery.js';
import {getMastery, attemptsOf} from '../../core/records.js';
import * as fraction from './fraction.js';
import * as basic from './basic.js';
import * as clock from './clock.js';
import * as measure from './measure.js';
import * as area from './area.js';
import * as story from './story.js';
import * as multiply from './multiply.js';
import * as divide from './divide.js';
import {renderCalc, steps, whole} from './calc.js';
import {renderWord, steps as wordSteps, kind} from './word.js';
import {renderSingle, steps as singleSteps, label as singleLabel} from './single.js';
import {renderBoxes, kit, steps as boxSteps, label as boxLabel} from './boxes.js';
import {renderRows, steps as rowSteps, label as rowLabel} from './rowsview.js';
import {renderDivide, steps as divideSteps, label as divideLabel} from './divideview.js';
import {renderClock, ICON, steps as clockSteps, label as clockLabel} from './clockview.js';
import {renderMeasure, label as measureLabel} from './measureview.js';
import {renderArea, ICON as SHAPES, steps as areaSteps, label as areaLabel} from './areaview.js';
import {renderStory, steps as storySteps, label as storyLabel} from './storyview.js';
import {laps, currentUnit, pickTypes} from './plan.js';

const ID = 'math', SIZE = 5, WORD = 'word-problem', CLOCK = 'measurement', GEO = 'geometry';
// 教材ファイルの types（{type, conceptId, title}）を、型の一覧にする。generated：数字はあとで決める問題のしるし。scenes：文章題の場面
const expand = (unit, {types = [], modeId = 'calculation', skill = 'calculate', scenes}) => types.map(t => ({questionId: `${unit.unitId}.${t.type}`, conceptId: t.conceptId, skill, modeId, type: t.type, prompt: t.title, generated: true, ...(scenes && {scenes})}));
const data = catalog('math', expand);
// そのモードの型を、単元ごとに分けたもの [{unit, types}]
const byUnit = async (from, modeId) => {
  const all = (await data.getQuestions(from)).filter(q => !modeId || q.modeId === modeId);
  return (from.parts || [from]).map(unit => ({unit, types: all.filter(q => q.unitId === unit.unitId)})).filter(u => u.types.length);
};

// 型に数字を入れて、1問にする。数字は問題の番号に入れるので、記録に新しい項目はいらない
const isStory = q => story.STORY.includes(q.type), isWord = q => q.modeId === WORD && !isStory(q), isMeasure = q => measure.MEASURE.includes(q.type), isClock = q => q.modeId === CLOCK, isArea = q => q.modeId === GEO, isBasic = q => basic.BASIC.includes(q.type), isBoxes = q => !!kit(q.type), isRows = q => multiply.MULTIPLY.includes(q.type), isDivide = q => divide.DIVIDE.includes(q.type);
const make = (q, skip, used) => isStory(q) ? story.make(q.type, q.scenes, skip, used) : isWord(q) ? kind(q.type).make(q.type, q.scenes, skip, used) : isMeasure(q) ? measure.make(q.type, skip) : isClock(q) ? clock.make(q.type, skip) : isArea(q) ? area.make(q.type, skip) : isBasic(q) ? basic.make(q.type, skip) : isBoxes(q) ? kit(q.type).make(q.type, skip) : isRows(q) ? multiply.make(q.type, skip) : isDivide(q) ? divide.make(q.type, skip) : fraction.SAFE[q.type] ? fraction.make(q.type, skip) : null;
const toItem = (q, p) => isWord(q) ? {...q, questionId: `${q.questionId}:${p.key}`, p, hint: kind(q.type).hint(p), labelHTML: `<span class="wlabel">${esc(kind(q.type).label(p))}</span>`}
  : isStory(q) ? {...q, questionId: `${q.questionId}:${p.key}`, p, hint: p.hint, labelHTML: storyLabel(p)}
  : isMeasure(q) ? {...q, questionId: `${q.questionId}:${p.key}`, p, hint: p.hint, labelHTML: measureLabel(p)}
  : isClock(q) ? {...q, questionId: `${q.questionId}:${p.key}`, p, hint: p.hint, labelHTML: clockLabel(p)}
  : isArea(q) ? {...q, questionId: `${q.questionId}:${p.key}`, p, hint: p.hint, labelHTML: areaLabel(p)}
  : isBasic(q) ? {...q, questionId: `${q.questionId}:${p.key}`, p, hint: basic.help(p).hint, labelHTML: singleLabel(p)}
  : isBoxes(q) ? {...q, questionId: `${q.questionId}:${p.key}`, p, hint: kit(q.type).help(p).hint, labelHTML: boxLabel(p)}
  : isRows(q) ? {...q, questionId: `${q.questionId}:${p.key}`, p, hint: multiply.help(p).hint, labelHTML: rowLabel(p)}
  : isDivide(q) ? {...q, questionId: `${q.questionId}:${p.key}`, p, hint: divide.hint(p, divide.replay(p, [])), labelHTML: divideLabel(p)}
  : {...q, questionId: `${q.questionId}:${fraction.key(p)}`, p, hint: fraction.hint(p), labelHTML: whole(p)};

export default {
  ...data, expand,
  canMake: q => !!make(q), // 教材チェックで使う
  rangeText: 'いくつでも えらべるよ。えらんだ中から、問題が出るよ。',
  modes: {
    calculation: {title: '計算道場', icon: '＋−', desc: '数字を入れて 計算しよう', status: 'open', generated: true},
    [WORD]: {title: '文章題たんてい', icon: '？', desc: '文章を 読んで 答えを 見つけよう', status: 'open', generated: true},
    [CLOCK]: {title: 'とけい・たんい', iconHTML: ICON, desc: 'とけいや めもりを 読もう', status: 'open', generated: true},
    [GEO]: {title: '図形こうぼう', iconHTML: SHAPES, desc: '図を 見て 面積を もとめよう', status: 'open', generated: true},
    review: {title: '復習', icon: '復', desc: 'もう一度やってみよう', status: 'open', all: true, empty: {title: 'きょうの復習は おやすみ！', text: 'まちがえた問題や、しばらくたった問題が、数字をかえて ここに出るよ。計算道場や 文章題たんてい、とけい・たんい、図形こうぼうで あそぼう'}},
  },
  // from：出すはんい、unit：公開中の全部（復習は、はんいに関係なく出す）
  async buildSession({unit, from, modeId, profileId}) {
    const [mastery, attempts] = await Promise.all([getMastery(profileId), attemptsOf(profileId, ID)]);
    const picked = modeId === 'review' ? pickReview(await data.getQuestions(unit), ID, mastery, SIZE) : pickTypes(currentUnit(await byUnit(from, modeId), attempts)?.types || [], ID, mastery, attempts, SIZE);
    const skip = attempts.slice(-60).map(a => a.questionId.split(':').slice(1).join(':')), used = []; // skip：このごろ出した数字は出さない、used：同じ回では、なるべく別の場面にする
    return picked.map(q => { const p = make(q, skip, used); used.push(p.scene); return toItem(q, p); });
  },
  renderItem: (el, item, x) => (isStory(item) ? renderStory : isWord(item) ? renderWord : isMeasure(item) ? renderMeasure : isClock(item) ? renderClock : isArea(item) ? renderArea : isBasic(item) ? renderSingle : isBoxes(item) ? renderBoxes : isRows(item) ? renderRows : isDivide(item) ? renderDivide : renderCalc)(el, item, x),
  explainHTML: item => { item.reveal?.(); return (isStory(item) ? storySteps : isWord(item) ? wordSteps : isClock(item) ? clockSteps : isArea(item) ? areaSteps : isBasic(item) ? singleSteps : isBoxes(item) ? boxSteps : isRows(item) ? rowSteps : isDivide(item) ? divideSteps : steps)(item.p); },
  // 記録に残った番号から、同じ問題を作り直す（結果の画面に出すため）
  restore(id, questions) {
    const i = id.indexOf(':'), q = questions.find(x => x.questionId === id.slice(0, i)), key = id.slice(i + 1), p = q && (isStory(q) ? story.build(q.type, q.scenes, key) : isWord(q) ? kind(q.type).build(q.type, q.scenes, key) : isMeasure(q) ? measure.build(q.type, key) : isClock(q) ? clock.build(q.type, key) : isArea(q) ? area.build(q.type, key) : isBasic(q) ? basic.build(q.type, key) : isBoxes(q) ? kit(q.type).build(q.type, key) : isRows(q) ? multiply.build(q.type, key) : isDivide(q) ? divide.build(q.type, key) : fraction.build(q.type, fraction.parse(key)));
    return p ? toItem(q, p) : null;
  },
  async tileNotes({unit, all, profileId}) {
    const [mastery, attempts] = await Promise.all([getMastery(profileId), attemptsOf(profileId, ID)]), notes = {};
    for (const id of ['calculation', WORD, CLOCK, GEO]) {
      const units = await byUnit(unit, id), now = currentUnit(units, attempts);
      if (now) notes[id] = `${units.length > 1 ? `${now.unit.title} ` : ''}${now.lap.n + 1}周目 ${now.lap.clear.size}／${now.types.length}`;
    }
    const due = pickReview(await data.getQuestions(all || unit), ID, mastery).length;
    return {...notes, review: due ? `きょうの復習 ${due}もん` : 'きょうの復習は おやすみ'};
  },
  // 結果の画面に足すもの：その単元の1周のどこまで来たか。復習では、1周が終わった単元だけ出す。next：「つづきを やる」の代わりの言葉。
  // 1周が終わったとき、つぎに出るのが別の単元なら、その名前を出す（from：「つづき」で出すはんい。出す単元の決め方は buildSession と同じ）
  async resultNote({session, from, profileId}) {
    const all = await attemptsOf(profileId, ID), upTo = all.slice(0, all.findLastIndex(a => a.sessionId === session.sessionId) + 1), review = session.modeId === 'review';
    const now = review || !from ? null : currentUnit(await byUnit(from, session.modeId), all);
    const solved = new Set(upTo.filter(a => a.sessionId === session.sessionId).map(a => a.unitId)), units = (await byUnit(await data.getUnit('all'))).filter(u => solved.has(u.unit.unitId));
    const notes = units.map(({unit, types}) => {
      const {n, clear, ended} = laps(types, upTo), lap = ended.lastIndexOf(session.sessionId) + 1, name = `${esc(unit.title)} `;
      const dots = got => `<div class="dots" style="--n:${types.length}" aria-hidden="true">${types.map((_, i) => `<i class="${i < got ? 'on' : ''}">${i < got ? '★' : ''}</i>`).join('')}</div>`;
      return lap ? {html: `<div class="lap"><p><b>${name}${lap}周 できたよ！</b></p>${dots(types.length)}<p>${types.length}つの型を ぜんぶ 正解したよ</p></div>`, next: review ? '' : now && now.unit.unitId !== unit.unitId ? `つぎの「${esc(now.unit.title)}」へ` : `${(now?.lap.n ?? n) + 1}周目をやる`}
        : review ? null : {html: `<div class="lap"><p>${name}${n + 1}周目 ${clear.size}／${types.length}</p>${dots(clear.size)}</div>`};
    }).filter(Boolean);
    return notes.length ? {html: notes.map(x => x.html).join(''), next: notes[0].next} : null;
  },
};
