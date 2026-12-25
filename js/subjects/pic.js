// 問題の絵。すぐ横に文字があるので、読み上げ用の説明は付けない。絵を読みこめないときは文字だけにする
import {esc} from '../core/util.js';

export const picHTML = item => item.image ? `<img class="pic" src="${esc(item.image)}" alt="">` : '';
export const wirePic = el => el.querySelectorAll('.pic').forEach(i => { i.onerror = () => i.remove(); });
