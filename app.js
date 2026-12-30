'use strict';

const STORAGE_KEY = 'tw-car-license-practice.v1';
const STORAGE_VERSION = 2;
const ROUND_SIZE = 20;
const PUBLIC_SITE = 'https://alan000322.github.io/driving-license-practice/';
const INVALID_RECORD = '這份 JSON 有無法辨識的作答紀錄。';
const bank = globalThis.QUESTION_BANK;
const carQuestions = bank?.questions ?? [];
const hazardSource = 'https://www.cc-driving.com.tw/pdf/ZH-240823.pdf';
const hazardQuestions = globalThis.HAZARD_QUESTIONS ?? [];
const questions = [...carQuestions, ...hazardQuestions];

function sourcePage(question) {
  return (question.video ? hazardSource : bank.source) + '#page=' + question.page;
}

function questionLabel(question) {
  return question.video ? '機車 #' + question.number : '#' + question.id;
}
const questionById = new Map(questions.map(question => [question.id, question]));
// Image-only questions in this edition need the figure itself for classification.
const signFigures = new Set([
  1,2,3,59,60,101,102,103,104,105,106,107,108,109,110,111,112,113,114,
  129,130,131,132,133,134,135,136,176,177,183,184,185,202,211,212,247,
  252,261,273,279,299,305,306,425,426,427,428,429,430,431,432,433,434,
  435,436,437,438,439,440,523,528,529,534,570,571,572,573,574,575,576,
  577,578,579,605,606,610,655,656,657,658,659,660,661,662,663,664,665,
  666,667,668,669,677,678,679,680,681,682,683,684,685,686,687,688,690,
  715,717,723,728,731,733,740,756,758,772,773,855,856,884,885,886,887,915,969
]);
const markingFigures = new Set([
  115,116,117,118,119,120,121,122,123,124,125,126,127,128,137,138,
  214,235,242,248,445,446,531,580,670,671,672,673,674,725,760,774,779,
]);
const signalFigures = new Set([233,441,442,443,444,689]);
// Reviewed against the 2026-12-02 bank. Values are the zero-based distractor
// showing a higher fine, longer restriction, or more severe stated disposition.
const hasFineAmount = (q, text) => /罰鍰|罰金|罰款|處罰|處新臺幣|處新台幣/.test(text) && q.options.some(option => /[0-9０-９一二三四五六七八九十百千萬][\d０-９,，.萬千百十\s]*元/.test(option));
const heavierAlternative = new Map([
  [28,2],[48,0],[51,1],[52,0],[62,2],[78,0],[86,1],
  [100,0],[159,2],[168,0],[190,1],[200,1],[230,2],[239,0],[245,0],
  [302,2],[308,2],[326,1],[342,2],[343,0],
  [358,2],[367,2],[368,0],[373,2],[377,2],[378,1],[403,2],
  [464,0],[497,0],[588,2],[704,2],[705,1],[780,2],[804,1],[863,2],
  [878,2],[960,2],[963,2],[1037,0],
]);
// Reviewed mechanical systems, inspection, servicing and fault diagnosis in this edition.
const maintenanceQuestions = new Set([
  143,162,163,172,182,204,205,703,708,898,914,951,952,970,971,975,976,977,978,
  980,981,982,985,986,987,988,989,990,992,994,996,999,1000,1001,1002,1004,
  1005,1006,1007,1008,1009,1011,1012,1013,1014,1015,1016,1017,1018,1019,
  1020,1022,1023,1024,1025,1026,1031,1032,1038,1040,1041,1042,1043,1044,
  1045,1046,1047,1048,1049,1050,1051,1052,1053,1054,1055,1056,1057,1058,
  1065,1066,1070,1072,1073,1074,1075,1076,1077,1078,1079,1080,1081,1082,
  1083,1084,1088,
]);
const topics = [
  ['hazard', '機車危險感知', q => Boolean(q.video)],
  ['images', '全部圖片題', q => Boolean(q.images?.length || q.optionImages?.length)],
  ['maintenance', '汽車維修保養', q => maintenanceQuestions.has(q.id)],
  ['fine', '罰鍰金額', hasFineAmount],
  ['dui', '酒駕・毒駕', (_, text) => /酒駕|酒後|飲酒|酒精|酒測|醉酒|拒測|毒駕|毒品|毒性|吸毒|麻醉藥|迷幻藥/.test(text)],
  ['signals', '號誌圖片', q => signalFigures.has(q.id)],
  ['line-images', '標線圖片題', q => markingFigures.has(q.id)],
  ['lines', '道路標線', (q, text) => markingFigures.has(q.id) || /標線|雙實線|白實線|黃實線|黃虛線|白虛線|網狀線|停止線|分向限制線|路面邊線|槽化線|讓路線|斑馬線|車道線|近障礙物線/.test(text)],
  ['license', '吊扣・吊銷駕照', (_, text) => /(?:吊扣|吊銷)[^。！？]{0,24}(?:駕照|駕駛執照)|(?:駕照|駕駛執照)[^。！？]{0,12}(?:吊扣|吊銷)/.test(text)],
  ['signs', '標誌圖片', q => signFigures.has(q.id)],
  ['priority', '路口與行人路權', (_, text) => /優先通行|路權|停讓|禮讓行人|行人穿越道|無號誌交岔路口|幹支線/.test(text)],
  ['highway', '高速與快速公路', (_, text) => /高速公路|快速公路|國道|交流道|匝道/.test(text)],
  ['emergency', '事故與應變', (_, text) => /急救|事故現場|肇事|爆胎|煞車失靈|緊急避難|車輛失火/.test(text)],
];
topics.push(['exceptions', '正解非最重處分', q => heavierAlternative.has(q.id)]);
function exceptionNote(id) {
  const index = heavierAlternative.get(id);
  if (index === undefined) return '';
  const option = questionById.get(id).options[index];
  return `<aside class="exception-note"><strong>正解非最重處分</strong>
    <p>選項 ${index + 1} 寫得更重：「${escapeText(option)}」</p></aside>`;
}
const tagsById = new Map(questions.map(q => {
  const text = [q.prompt, ...q.options].join(' ');
  return [q.id, topics.filter(([key, , matches]) => (!q.video || key === 'hazard') && matches(q, text)).map(([key]) => key)];
}));
const chosenTopics = new Set();
function practicePool() {
  return chosenTopics.size ? questions.filter(q => tagsById.get(q.id).some(key => chosenTopics.has(key))) : carQuestions;
}
function topicLabels(id, answered) {
  return topics.filter(([key]) => key !== 'exceptions' && (key !== 'maintenance' || answered) && tagsById.get(id).includes(key))
    .map(([, label]) => '<span>' + label + '</span>').join('');
}
const app = document.querySelector('#app');
const countBadge = document.querySelector('#marked-count');
const reviewLink = document.querySelector('#review-link');
const storageNote = document.querySelector('#storage-note');
const announcement = document.querySelector('#announcement');

let state = readState();
let draft = null;
let importNotice = null;

function readState(fallback = { version: STORAGE_VERSION, progress: {}, round: null }) {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.progress && typeof saved.progress === 'object' && !Array.isArray(saved.progress)) {
      const round = saved.round;
      if (round && (!Array.isArray(round.ids) || !round.ids.length ||
          !round.ids.every(id => questionById.has(id)))) {
        saved.round = null;
      }
      if ((saved.version ?? 1) < STORAGE_VERSION) {
        for (const id of roundWrongIds(saved.round)) {
          recordWrongAnswer(saved.progress[id] ??= {}, saved.round.answers[id]);
        }
        saved.version = STORAGE_VERSION;
      }
      reconcileRound(saved);
      return saved;
    }
  } catch {
    // The current tab can still be used when storage is blocked or unavailable.
  }
  return fallback;
}

function changeState(update) {
  const apply = () => {
    state = readState(state);
    const result = update(state);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      storageNote.textContent = '瀏覽器無法儲存進度，請保留此分頁。';
    }
    return result;
  };

  if (location.protocol !== 'file:' && navigator.locks) {
    return navigator.locks.request(STORAGE_KEY, apply);
  }
  return Promise.resolve(apply());
}

function isMastered(progress, id) {
  return progress[id]?.correct >= 1;
}

// Older rounds can still have previously mastered questions waiting to be answered.
function reconcileRound(current) {
  const { round, progress } = current;
  if (!round || round.completed) return;
  round.ids = round.ids.filter(id => Object.hasOwn(round.answers, id) || !isMastered(progress, id));
  if (!round.ids.length) {
    current.round = null;
  } else if (round.index >= round.ids.length) {
    round.index = round.ids.length - 1;
    round.completed = true;
  }
}

function drawQuestions(pool, progress, count = ROUND_SIZE, random = Math.random) {
  const candidates = pool.filter(({ id }) => !isMastered(progress, id));
  const selection = [];
  while (selection.length < count && candidates.length) {
    const index = Math.floor(random() * candidates.length);
    selection.push(candidates[index].id);
    candidates[index] = candidates[candidates.length - 1];
    candidates.pop();
  }
  return selection;
}

function startRound(current, replaceRound = false) {
  if (!replaceRound && current.round && !current.round.completed) return true;
  const ids = drawQuestions(practicePool(), current.progress);
  if (!ids.length) return false;
  current.round = { ids, index: 0, answers: {}, completed: false };
  return true;
}

function roundWrongIds(round) {
  if (!round) return [];
  return round.ids.filter(id => {
    const choice = round.answers?.[id];
    return validChoice(id, choice) && choice !== questionById.get(id).answer;
  });
}

function validChoice(id, choice) {
  return Number.isInteger(choice) && choice >= 0 && choice < (questionById.get(id)?.options.length ?? 0);
}

function recordWrongAnswer(progress, choice) {
  progress.wrongCount = Math.min(Number.MAX_SAFE_INTEGER, (progress.wrongCount ?? 0) + 1);
  progress.lastWrongChoice = choice;
}

function recordAnswer(current, id, choice) {
  const round = current.round;
  const question = questionById.get(id);
  if (!round || round.completed || round.ids[round.index] !== id ||
      Object.hasOwn(round.answers, id) || !validChoice(id, choice)) return;
  round.answers[id] = choice;
  const progress = (current.progress[id] ??= {});
  if (choice === question.answer) progress.correct = Math.min(2, (progress.correct ?? 0) + 1);
  else recordWrongAnswer(progress, choice);
}

function exportData(current, category, now) {
  const header = {
    version: 1,
    category,
    exportedAt: now.toISOString(),
    source: { name: '交通部公路局', revision: bank.revision, url: bank.source },
  };
  if (category === 'progress') {
    const progress = Object.fromEntries(Object.entries(current.progress).filter(([, record]) =>
      record.correct || record.wrongCount || record.marked));
    return { ...header, count: Object.keys(progress).length, progress, round: current.round };
  }

  const fromRound = category === 'round-wrong';
  const selected = fromRound
    ? roundWrongIds(current.round).map(id => questionById.get(id))
    : questions.filter(({ id }) => category === 'marked'
      ? current.progress[id]?.marked : current.progress[id]?.wrongCount > 0);
  return {
    ...header,
    count: selected.length,
    questions: selected.map(question => {
      const progress = current.progress[question.id] ?? {};
      const choice = fromRound ? current.round.answers[question.id] : progress.lastWrongChoice;
      return {
        id: question.id,
        prompt: question.prompt || '這個圖示代表什麼？',
        sourcePage: question.page,
        sourceUrl: sourcePage(question),
        ...(question.video && { videoUrl: question.video, sourceNumber: question.number }),
        imageUrls: (question.images ?? []).map(path => new URL(path, PUBLIC_SITE).href),
        options: question.options.map((text, index) => ({
          number: index + 1,
          text,
          imageUrl: question.optionImages ? new URL(question.optionImages[index], PUBLIC_SITE).href : null,
        })),
        correctOption: question.answer + 1,
        correctCount: progress.correct ?? 0,
        wrongOption: Number.isInteger(choice) ? choice + 1 : null,
        wrongCount: progress.wrongCount ?? 0,
        marked: !!progress.marked,
      };
    }),
  };
}

function downloadExport(category) {
  const now = new Date();
  const data = exportData(readState(state), category, now);
  if (!data.count && category !== 'progress') return;
  const file = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = `driving-license-${category}-${now.toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  // Keep the URL alive while the browser starts the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  announcement.textContent = category === 'progress' ? '已匯出作答進度備份' : `已匯出 ${data.count} 題`;
}

function isRecord(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function importRecord(id, record) {
  if (!questionById.has(id) || !isRecord(record)) throw new Error(INVALID_RECORD);
  const { correct = 0, wrongCount = 0, lastWrongChoice = null, marked = false } = record;
  if (!Number.isInteger(correct) || correct < 0 || correct > 2 ||
      !Number.isSafeInteger(wrongCount) || wrongCount < 0 || typeof marked !== 'boolean' ||
      (lastWrongChoice !== null && (!wrongCount || !validChoice(id, lastWrongChoice) ||
        lastWrongChoice === questionById.get(id).answer))) {
    throw new Error(INVALID_RECORD);
  }
  return { correct, wrongCount, lastWrongChoice, marked };
}

function importRound(round) {
  if (round === null) return null;
  if (!isRecord(round)) throw new Error(INVALID_RECORD);
  const { ids, index, answers, completed } = round;
  if (!Array.isArray(ids) || !ids.length || ids.length > ROUND_SIZE ||
      new Set(ids).size !== ids.length || !ids.every(id => questionById.has(id)) ||
      !Number.isInteger(index) || index < 0 || index >= ids.length ||
      typeof completed !== 'boolean' || !isRecord(answers)) {
    throw new Error(INVALID_RECORD);
  }
  const allowedIds = new Set(ids.slice(0, index + 1).map(String));
  if (Object.entries(answers).some(([id, choice]) => !allowedIds.has(id) || !validChoice(Number(id), choice)) ||
      !ids.slice(0, index).every(id => Object.hasOwn(answers, id)) ||
      (completed && (index !== ids.length - 1 || !Object.hasOwn(answers, ids[index])))) {
    throw new Error(INVALID_RECORD);
  }
  return { ids, index, answers, completed };
}

function parseImport(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('檔案不是有效的 JSON。');
  }
  if (data?.version !== 1 || data.source?.url !== bank.source || data.source?.revision !== bank.revision) {
    throw new Error('請選擇由這個題庫匯出的 JSON。');
  }
  if (data.category === 'progress' && isRecord(data.progress)) {
    const progress = Object.fromEntries(Object.entries(data.progress).map(([key, record]) => {
      const id = Number(key);
      if (String(id) !== key) throw new Error(INVALID_RECORD);
      return [id, importRecord(id, record)];
    }));
    return { progress, round: importRound(data.round) };
  }
  if (!['wrong', 'round-wrong', 'marked'].includes(data.category) || !Array.isArray(data.questions)) {
    throw new Error('請選擇作答進度備份、錯題或已標記題目的 JSON。');
  }
  const progress = {};
  for (const question of data.questions) {
    if (!isRecord(question) || !questionById.has(question.id) || Object.hasOwn(progress, question.id)) {
      throw new Error(INVALID_RECORD);
    }
    const { id, correctCount, wrongOption, wrongCount, marked } = question;
    if (wrongOption != null && !Number.isInteger(wrongOption)) throw new Error(INVALID_RECORD);
    progress[id] = importRecord(id, {
      correct: correctCount,
      wrongCount,
      lastWrongChoice: wrongOption == null ? null : wrongOption - 1,
      marked: data.category === 'marked' ? true : marked,
    });
  }
  return { progress, round: null };
}

function mergeImport(current, incoming) {
  for (const [id, record] of Object.entries(incoming.progress)) {
    const existing = current.progress[id] ??= {};
    const existingWrong = existing.wrongCount ?? 0;
    if (record.lastWrongChoice !== null &&
        (record.wrongCount > existingWrong || !Number.isInteger(existing.lastWrongChoice))) {
      existing.lastWrongChoice = record.lastWrongChoice;
    }
    existing.correct = Math.max(existing.correct ?? 0, record.correct);
    existing.wrongCount = Math.max(existingWrong, record.wrongCount);
    existing.marked = !!(existing.marked || record.marked);
  }
  const restored = !!incoming.round && (!current.round || (current.round.completed && !incoming.round.completed));
  if (restored) current.round = incoming.round;
  reconcileRound(current);
  return restored && !!current.round;
}

async function importProgress(file) {
  try {
    const incoming = parseImport(await file.text());
    const count = Object.keys(incoming.progress).length;
    const restored = await changeState(current => mergeImport(current, incoming));
    let message = count ? `已匯入 ${count} 題的作答紀錄。` : '這份備份沒有逐題作答紀錄。';
    if (restored) message += ' 已帶回備份中的練習。';
    else if (incoming.round && state.round) message += ' 已保留本機這一輪的練習。';
    importNotice = { message, error: false };
  } catch (error) {
    importNotice = { message: error.message || '無法讀取這個檔案。', error: true };
  }
  render('#import-trigger');
}

function icon(name, extra = 'icon') {
  return `<svg class="${extra}" aria-hidden="true"><use href="#${name}"/></svg>`;
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function imageMarkup(path, description) {
  return `<img src="./${escapeText(path)}" alt="${escapeText(description)}">`;
}

function figuresMarkup(question) {
  if (question.video) {
    return `<div class="question-figures"><a class="button" href="${escapeText(question.video)}" target="_blank" rel="noopener">${icon('play')}觀看影片 ${question.id}</a></div>`;
  }
  if (!question.images) return '';
  const multiple = question.images.length > 1;
  return `<div class="question-figures">${question.images.map((path, index) =>
    `<figure>${imageMarkup(path, multiple ? `圖 ${index + 1}` : `原題第 ${question.id} 題附圖`)}
      ${multiple ? `<figcaption>圖 ${index + 1}</figcaption>` : ''}</figure>`
  ).join('')}</div>`;
}

function optionsMarkup(question, answer, interactive) {
  return question.options.map((option, index) => {
    const correct = !interactive && question.answer === index;
    const incorrect = !interactive && answer === index && !correct;
    const chosen = !interactive && answer === index;
    const label = question.optionImages
      ? imageMarkup(question.optionImages[index], `選項 ${index + 1} 圖示`)
      : `<span>${escapeText(option)}</span>`;
    const contents = `<span class="option-num">${index + 1}</span>${label}`;
    if (interactive) {
      return `<label class="option"><input type="radio" name="choice" value="${index}"
        ${draft?.id === question.id && draft.choice === index ? 'checked' : ''}>${contents}</label>`;
    }
    const result = correct ? (chosen ? '你答對了' : '正確答案') : (incorrect ? '你的選擇' : '');
    return `<div class="option ${correct ? 'correct' : ''} ${incorrect ? 'incorrect' : ''}">${contents}
      ${result ? `<span class="option-state">${result}</span>` : ''}</div>`;
  }).join('');
}

function markButton(question, remove = false) {
  const marked = !!state.progress[question.id]?.marked;
  const label = remove ? '移除標記' : (marked ? '已標記' : '標記不確定');
  return `<button type="button" class="button${marked ? ' marked' : ''}" data-action="mark"
    data-id="${question.id}" ${remove ? '' : `aria-pressed="${marked}"`}>${icon('bookmark')}${label}</button>`;
}

function progressPool() {
  if (chosenTopics.has('hazard')) return chosenTopics.size === 1 ? hazardQuestions : questions;
  const round = state.round;
  if (!chosenTopics.size && round && (!round.completed || location.hash === '#results')) {
    const hazardCount = round.ids.filter(id => questionById.get(id).video).length;
    if (hazardCount) return hazardCount === round.ids.length ? hazardQuestions : questions;
  }
  return carQuestions;
}

function homeMarkup(markedCount) {
  const pool = progressPool();
  const mastered = pool.filter(({ id }) => isMastered(state.progress, id)).length;
  const available = practicePool().filter(q => !isMastered(state.progress, q.id)).length;
  const round = state.round;
  const resume = round && !round.completed;
  const count = Math.min(ROUND_SIZE, available);
  const percent = mastered / pool.length * 100;
  const primaryLabel = resume ? '繼續練習' : `開始 ${count} 題練習`;
  const subtitle = resume
    ? `本輪已作答 ${Object.keys(round.answers).length}／${round.ids.length} 題`
    : (available ? `${chosenTopics.size ? '加強練習' : '一般練習'} · ${count} 題` : '目前範圍已全部掌握。');

  return `<div class="dashboard">
    <section class="panel hero">
      ${icon('car')}
      <h1 tabindex="-1">${pool === hazardQuestions ? '機車危險感知' : pool === questions ? '汽機車練習' : '汽車筆試'}</h1>
      <p>${subtitle}</p>
      <div class="practice-actions">
        ${resume || carQuestions.some(q => !isMastered(state.progress, q.id)) ? `<button class="button primary" data-action="start">${icon('play')}${resume ? primaryLabel : pool === carQuestions ? '一般練習' : '汽車一般練習'}</button>` : ''}
        <details class="topic-picker" ${chosenTopics.size ? 'open' : ''}>
          <summary class="button">${icon('sliders')}加強練習${icon('chevron')}</summary>
          <fieldset><legend class="sr-only">加強題型，可複選</legend>
            ${topics.map(([key,label]) => `<label class="chip"><input type="checkbox" data-topic="${key}" ${chosenTopics.has(key) ? 'checked' : ''}>${label}</label>`).join('')}
          </fieldset>
          <button class="button" data-action="focused" ${!chosenTopics.size || !available ? 'disabled' : ''}>
            ${resume ? '結束本輪，開始加強' : '開始加強'}${chosenTopics.size ? ` · ${count} 題` : ''}
          </button>
        </details>
      </div>
      ${round?.completed ? '<a class="last-round" href="#results">查看上輪結果</a>' : ''}
    </section>
    <section class="panel stats">
      <h2>掌握進度</h2>
      <div class="stats-main">
        <svg class="ring" viewBox="0 0 68 68" aria-hidden="true">
          <circle class="ring-track" cx="34" cy="34" r="29"/>
          ${mastered ? `<circle class="ring-value" cx="34" cy="34" r="29" pathLength="100" stroke-dasharray="${percent} 100"/>` : ''}
        </svg>
        <div>
          <strong class="stat-value">${mastered.toLocaleString('zh-TW')} <span class="stat-total">／ ${pool.length.toLocaleString('zh-TW')}</span></strong>
          <span class="stat-label">已答對題數</span>
        </div>
      </div>
      <p class="stats-note">答對一次後，該題就不再出現。</p>
    </section>
    <a class="panel review-shortcut" href="#review">${icon('bookmark')}
      <span>待複習</span><span class="shortcut-total">${markedCount} 題</span>
    </a>
  </div>`;
}

function practiceMarkup(round) {
  const id = round.ids[round.index];
  const question = questionById.get(id);
  const answer = round.answers[id];
  const submitted = answer !== undefined;
  const correct = answer === question.answer;
  const atEnd = round.index + 1 === round.ids.length;
  const prompt = question.prompt || '這個圖示代表什麼？';
  return `<section class="study" aria-label="本輪練習">
    <div class="quiz-top"><span>第 ${round.index + 1}／${round.ids.length} 題</span><a href="#home">返回首頁</a></div>
    <progress aria-label="本輪已作答題數" value="${Object.keys(round.answers).length}" max="${round.ids.length}"></progress>
    <article class="panel quiz">
      <div class="quiz-meta"><span class="question-id">原題 ${questionLabel(question)}</span>${markButton(question)}</div>
      <div class="topic-tags">${topicLabels(id, submitted)}</div>
      <h1 class="question" tabindex="-1">${escapeText(prompt)}</h1>
      ${figuresMarkup(question)}
      ${submitted ? `<div class="option-list">${optionsMarkup(question, answer, false)}</div>
        ${exceptionNote(id)}
        <div class="quiz-controls">
          <p class="feedback${correct ? '' : ' incorrect'}" tabindex="-1">${icon(correct ? 'check' : 'x')}${correct ? '答對了' : '答錯了'}</p>
          <button class="button primary" data-action="next" data-id="${id}">${atEnd ? '查看結果' : '下一題'}</button>
        </div>` : `<form id="answer-form" data-id="${id}">
        <fieldset class="option-list"><legend class="sr-only">選擇答案</legend>${optionsMarkup(question, undefined, true)}</fieldset>
        <div class="quiz-controls"><button type="submit" class="button primary" ${draft?.id === id ? '' : 'disabled'}>確認答案</button></div>
      </form>`}
    </article>
  </section>`;
}

function reviewItem(question, answer, expanded) {
  const prompt = question.prompt || '這個圖示代表什麼？';
  return `<details class="review-item" data-question="${question.id}" ${expanded.has(question.id) ? 'open' : ''}>
    <summary><span class="question-id">${questionLabel(question)}</span><span>${escapeText(prompt)}</span>${icon('chevron')}</summary>
    <div class="review-body">
      <div class="topic-tags">${topicLabels(question.id, Number.isInteger(answer) || state.progress[question.id]?.correct || state.progress[question.id]?.wrongCount)}</div>
      ${figuresMarkup(question)}
      <div class="option-list">${optionsMarkup(question, answer, false)}</div>
      ${Number.isInteger(answer) || state.progress[question.id]?.correct || state.progress[question.id]?.wrongCount ? exceptionNote(question.id) : ''}
      <div class="review-controls">
        ${markButton(question, !Number.isInteger(answer))}
        <a href="${escapeText(sourcePage(question))}" target="_blank" rel="noopener">原題 PDF 第 ${question.page} 頁</a>
      </div>
    </div>
  </details>`;
}

function reviewMarkup(marked, expanded) {
  const wrongCount = questions.filter(({ id }) => state.progress[id]?.wrongCount > 0).length;
  return `<section class="study">
    <div class="page-heading">
      <div class="heading-count"><h1 tabindex="-1">待複習</h1><span>${marked.length} 題</span></div>
      <div class="transfer-actions">
        <input type="file" id="import-file" accept=".json,application/json" hidden>
        <button type="button" class="button" id="import-trigger" data-action="import">${icon('upload')}匯入 JSON</button>
        <details class="export-options">
          <summary class="button">${icon('download')}匯出 JSON</summary>
          <div class="export-options-panel">
            <button class="button" data-action="export" data-category="wrong" ${wrongCount ? '' : 'disabled'}>曾答錯的題目<span>${wrongCount} 題</span></button>
            <button class="button" data-action="export" data-category="marked" ${marked.length ? '' : 'disabled'}>已標記的題目<span>${marked.length} 題</span></button>
            <button class="button" data-action="export" data-category="progress">完整作答進度</button>
          </div>
        </details>
      </div>
    </div>
    ${importNotice ? `<p class="import-notice${importNotice.error ? ' incorrect' : ''}" role="status">
      ${icon(importNotice.error ? 'x' : 'check')}${escapeText(importNotice.message)}</p>` : ''}
    ${marked.length
      ? `<div class="review-list">${marked.map(question => reviewItem(question, undefined, expanded)).join('')}</div>`
      : '<div class="panel empty"><p>練習時點「標記不確定」，題目就會出現在這裡。</p><a class="button" href="#home">返回首頁</a></div>'}
  </section>`;
}

function resultsMarkup(round, expanded) {
  const wrong = roundWrongIds(round);
  const correct = round.ids.length - wrong.length;
  const remaining = questions.some(({ id }) => !isMastered(state.progress, id));
  return `<section class="study">
    <div class="panel result">
      <h1 tabindex="-1">本輪結果</h1>
      <p>答對 <strong>${correct}／${round.ids.length}</strong> 題</p>
      <div class="result-actions">
        ${remaining ? '<button class="button primary" data-action="configure">再練一輪</button>' : ''}
        <a class="button" href="#home">返回首頁</a>
      </div>
    </div>
    ${wrong.length ? `<div class="page-heading">
      <h2>答錯的題目</h2><button class="button" data-action="export" data-category="round-wrong">${icon('download')}匯出 JSON</button>
    </div><div class="review-list">
      ${wrong.map(id => reviewItem(questionById.get(id), round.answers[id], expanded)).join('')}</div>` : ''}
  </section>`;
}

function render(focusSelector = '') {
  const route = location.hash.slice(1);
  const round = state.round;
  const marked = questions.filter(({ id }) => state.progress[id]?.marked);
  const expanded = new Set([...app.querySelectorAll('.review-item[open]')].map(item => Number(item.dataset.question)));
  const pool = progressPool();
  const answered = pool.filter(({ id }) => state.progress[id]?.correct || state.progress[id]?.wrongCount ||
    Object.hasOwn(round?.answers ?? {}, id)).length;
  const coverage = document.querySelector('#coverage');
  coverage.max = pool.length || 1;
  coverage.value = answered;
  coverage.title = `已作答 ${answered}／${pool.length} 題（${(100 * answered / coverage.max).toFixed(1)}%）`;
  coverage.setAttribute('aria-valuetext', coverage.title);
  countBadge.textContent = marked.length;
  countBadge.hidden = !marked.length;
  if (route === 'review') reviewLink.setAttribute('aria-current', 'page');
  else reviewLink.removeAttribute('aria-current');

  if (!questions.length) {
    app.innerHTML = '<section class="panel empty"><h1>題庫載入失敗</h1><p>請重新整理頁面。</p></section>';
  } else if (route === 'review') {
    app.innerHTML = reviewMarkup(marked, expanded);
  } else if (route === 'practice' && round && !round.completed) {
    app.innerHTML = practiceMarkup(round);
  } else if (route === 'results' && round?.completed) {
    app.innerHTML = resultsMarkup(round, expanded);
  } else {
    app.innerHTML = homeMarkup(marked.length);
  }

  if (focusSelector) (app.querySelector(focusSelector) || app.querySelector('h1'))?.focus();
}

function show(route) {
  if (location.hash === `#${route}`) render('h1');
  else location.hash = route;
}

app.addEventListener('change', event => {
  if (event.target.dataset.topic) {
    const key = event.target.dataset.topic;
    if (event.target.checked) chosenTopics.add(key);
    else chosenTopics.delete(key);
    render();
    app.querySelector('.topic-picker').open = true;
    app.querySelector(`[data-topic="${key}"]`).focus();
    return;
  }
  if (event.target.id === 'import-file') {
    const [file] = event.target.files;
    event.target.value = '';
    if (file) void importProgress(file);
    return;
  }
  if (event.target.name !== 'choice') return;
  const form = event.target.form;
  draft = { id: Number(form.dataset.id), choice: Number(event.target.value) };
  form.querySelector('[type="submit"]').disabled = false;
});

app.addEventListener('submit', async event => {
  if (event.target.id !== 'answer-form') return;
  event.preventDefault();
  const choice = new FormData(event.target).get('choice');
  if (choice === null) return;
  event.submitter?.setAttribute('disabled', '');
  await changeState(current => recordAnswer(current, Number(event.target.dataset.id), Number(choice)));
  draft = null;
  render('.feedback');
});

app.addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const id = Number(button.dataset.id);
  const action = button.dataset.action;
  if (action === 'configure') {
    show('home');
  } else if (action === 'focused') {
    if (chosenTopics.size && await changeState(current => startRound(current, true))) {
      chosenTopics.clear();
      draft = null;
      show('practice');
    } else render('h1');
  } else if (action === 'start') {
    chosenTopics.clear();
    if (await changeState(startRound)) show('practice');
    else render('h1');
  } else if (action === 'next') {
    const completed = await changeState(current => {
      const round = current.round;
      if (!round || round.completed || round.ids[round.index] !== id ||
          !Object.hasOwn(round.answers, id)) return false;
      if (round.index + 1 === round.ids.length) round.completed = true;
      else round.index += 1;
      return round.completed;
    });
    draft = null;
    if (completed) show('results');
    else render('h1');
  } else if (action === 'import') {
    app.querySelector('#import-file').click();
  } else if (action === 'export') {
    downloadExport(button.dataset.category);
    const menu = button.closest('.export-options');
    if (menu) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  } else if (action === 'mark') {
    const marked = await changeState(current => {
      const progress = (current.progress[id] ??= {});
      progress.marked = !progress.marked;
      return progress.marked;
    });
    render(`[data-action="mark"][data-id="${id}"]`);
    announcement.textContent = marked ? '已加入待複習' : '已移除標記';
  }
});

window.addEventListener('hashchange', () => {
  importNotice = null;
  render('h1');
  window.scrollTo(0, 0);
});
window.addEventListener('storage', event => {
  if (event.key === STORAGE_KEY) {
    state = readState();
    render();
  }
});

if (bank) document.querySelector('#source-link').href = bank.source;
render();
