// 算数。問題は教材ファイルに書かず、「型」から毎回作る（数字の作り方は fraction.js）。復習・段階・1周は、型ごとに数える（plan.js）
import {catalog} from '../catalog.js';
import {pickReview} from '../../core/mastery.js';
import {getMastery, attemptsOf} from '../../core/records.js';
import {SAFE, make, build, key, parse} from './fraction.js';
import {renderCalc, steps, whole} from './calc.js';
import {laps, pickTypes} from './plan.js';

const ID = 'math', SIZE = 5;
// 教材ファイルの types（{type, conceptId, title}）を、型の一覧にする。generated：数字はあとで決める問題のしるし
const expand = (unit, {types = []}) => types.map(t => ({questionId: `${unit.unitId}.${t.type}`, conceptId: t.conceptId, skill: 'calculate', modeId: 'calculation', type: t.type, prompt: t.title, generated: true}));
const data = catalog('math', expand);
const calcTypes = async unit => (await data.getQuestions(unit)).filter(q => q.modeId === 'calculation');

// 型に数字を入れて、1問にする。数字は問題の番号に入れるので、記録に新しい項目はいらない
const toItem = (q, p) => ({...q, questionId: `${q.questionId}:${key(p)}`, p, hint: `分母を ${p.l}に そろえてみよう`, labelHTML: whole(p)});

export default {
  ...data, expand,
  canMake: q => !!SAFE[q.type] && !!make(q.type), // 教材チェックで使う
  rangeText: 'いくつでも えらべるよ。えらんだ中から、問題が出るよ。',
  modes: {
    calculation: {title: '計算道場', icon: '＋−', desc: '数字を入れて 計算しよう', status: 'open', generated: true},
    review: {title: '復習', icon: '復', desc: 'もう一度やってみよう', status: 'open', all: true, empty: {title: 'きょうの復習は おやすみ！', text: 'まちがえた計算や、しばらくたった計算が、数字をかえて ここに出るよ。計算道場で あそぼう'}},
  },
  // from：出すはんい、unit：公開中の全部（復習は、はんいに関係なく出す）
  async buildSession({unit, from, modeId, profileId}) {
    const [mastery, attempts] = await Promise.all([getMastery(profileId), attemptsOf(profileId, ID)]);
    const picked = modeId === 'review' ? pickReview(await data.getQuestions(unit), ID, mastery, SIZE) : pickTypes(await calcTypes(from), ID, mastery, attempts, SIZE);
    const skip = attempts.slice(-60).map(a => a.questionId.split(':').slice(1).join(':')); // このごろ出した数字は出さない
    return picked.map(q => toItem(q, make(q.type, skip)));
  },
  renderItem: renderCalc,
  explainHTML: item => steps(item.p),
  // 記録に残った番号から、同じ問題を作り直す（結果の画面に出すため）
  restore(id, questions) {
    const i = id.indexOf(':'), q = questions.find(x => x.questionId === id.slice(0, i)), p = q && build(q.type, parse(id.slice(i + 1)));
    return p ? toItem(q, p) : null;
  },
  async tileNotes({unit, all, profileId}) {
    const [mastery, attempts, types] = await Promise.all([getMastery(profileId), attemptsOf(profileId, ID), calcTypes(unit)]);
    const {n, clear} = laps(types, attempts), due = pickReview(await data.getQuestions(all || unit), ID, mastery).length;
    return {calculation: `${n + 1}周目 ${clear.size}／${types.length}`, review: due ? `きょうの復習 ${due}もん` : 'きょうの復習は おやすみ'};
  },
  // 結果の画面に足すもの：1周のどこまで来たか。next：「つづきを やる」の代わりの言葉
  async resultNote({session, unit, profileId}) {
    const types = await calcTypes(unit), all = await attemptsOf(profileId, ID), end = all.findLastIndex(a => a.sessionId === session.sessionId);
    const {n, clear, ended} = laps(types, all.slice(0, end + 1)), lap = ended.lastIndexOf(session.sessionId) + 1, review = session.modeId === 'review';
    if (review && !lap) return null;
    const dots = got => `<div class="dots" aria-hidden="true">${types.map((_, i) => `<i class="${i < got ? 'on' : ''}">${i < got ? '★' : ''}</i>`).join('')}</div>`;
    return lap ? {html: `<div class="lap"><p><b>${lap}周 できたよ！</b></p>${dots(types.length)}<p>${types.length}つの型を ぜんぶ 正解したよ</p></div>`, next: review ? '' : `${n + 1}周目をやる`}
      : {html: `<div class="lap"><p>${n + 1}周目 ${clear.size}／${types.length}</p>${dots(clear.size)}</div>`};
  },
};
