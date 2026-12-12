'use strict';

const STORAGE_KEY = 'tw-car-license-practice.v1';
const ROUND_SIZE = 20;
const bank = globalThis.QUESTION_BANK;
const questions = bank?.questions ?? [];
const questionById = new Map(questions.map(question => [question.id, question]));
const app = document.querySelector('#app');
const countBadge = document.querySelector('#marked-count');
const reviewLink = document.querySelector('#review-link');
const storageNote = document.querySelector('#storage-note');
const announcement = document.querySelector('#announcement');

let state = readState();
let draft = null;

function readState(fallback = { progress: {}, round: null }) {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.progress && typeof saved.progress === 'object' && !Array.isArray(saved.progress)) {
      const round = saved.round;
      if (round?.ids && (!Array.isArray(round.ids) || !round.ids.length ||
          !round.ids.every(id => questionById.has(id)))) {
        saved.round = null;
      }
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

function drawQuestions(pool, progress, count = ROUND_SIZE, random = Math.random) {
  const candidates = pool.flatMap(({ id }) => {
    const correct = progress[id]?.correct ?? 0;
    if (correct >= 2) return [];
    return [{ id, weight: correct === 1 ? 1 : 4 }];
  });
  const selection = [];
  while (selection.length < count && candidates.length) {
    const total = candidates.reduce((sum, item) => sum + item.weight, 0);
    let ticket = random() * total;
    const index = candidates.findIndex(item => (ticket -= item.weight) < 0);
    selection.push(candidates.splice(index, 1)[0].id);
  }
  return selection;
}

function startRound(current) {
  if (current.round && !current.round.completed) return true;
  const ids = drawQuestions(questions, current.progress);
  if (!ids.length) return false;
  current.round = { ids, index: 0, answers: {}, completed: false };
  return true;
}

function recordAnswer(current, id, choice) {
  const round = current.round;
  const question = questionById.get(id);
  if (!round || round.completed || round.ids[round.index] !== id ||
      Object.hasOwn(round.answers, id) || !Number.isInteger(choice) ||
      choice < 0 || choice >= question.options.length) return;
  round.answers[id] = choice;
  const progress = (current.progress[id] ??= {});
  if (choice === question.answer) progress.correct = Math.min(2, (progress.correct ?? 0) + 1);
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

function homeMarkup(markedCount) {
  const mastered = questions.filter(({ id }) => state.progress[id]?.correct >= 2).length;
  const available = questions.length - mastered;
  const round = state.round;
  const resume = round && !round.completed;
  const count = Math.min(ROUND_SIZE, available);
  const percent = mastered / questions.length * 100;
  const primaryLabel = resume ? '繼續練習' : `開始 ${count} 題練習`;
  const subtitle = resume
    ? `本輪已作答 ${Object.keys(round.answers).length}／${round.ids.length} 題`
    : (available ? `從公路局題庫隨機抽 ${count} 題。` : '題庫的每一題都已答對兩次。');

  return `<div class="dashboard">
    <section class="panel hero">
      ${icon('car')}
      <h1 tabindex="-1">汽車筆試</h1>
      <p>${subtitle}</p>
      ${resume || available ? `<button class="button primary" data-action="start">${icon('play')}${primaryLabel}</button>` : ''}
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
          <strong class="stat-value">${mastered.toLocaleString('zh-TW')} <span class="stat-total">／ ${questions.length.toLocaleString('zh-TW')}</span></strong>
          <span class="stat-label">累計答對兩次</span>
        </div>
      </div>
      <p class="stats-note">答對一次後較少抽到，答對兩次後停止出題。</p>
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
      <div class="quiz-meta"><span class="question-id">原題 #${id}</span>${markButton(question)}</div>
      <h1 class="question" tabindex="-1">${escapeText(prompt)}</h1>
      ${figuresMarkup(question)}
      ${submitted ? `<div class="option-list">${optionsMarkup(question, answer, false)}</div>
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
    <summary><span class="question-id">#${question.id}</span><span>${escapeText(prompt)}</span>${icon('chevron')}</summary>
    <div class="review-body">
      ${figuresMarkup(question)}
      <div class="option-list">${optionsMarkup(question, answer, false)}</div>
      <div class="review-controls">
        ${markButton(question, !Number.isInteger(answer))}
        <a href="${escapeText(bank.source)}#page=${question.page}" target="_blank" rel="noopener">原題 PDF 第 ${question.page} 頁</a>
      </div>
    </div>
  </details>`;
}

function reviewMarkup(marked, expanded) {
  return `<section class="study">
    <div class="page-heading"><h1 tabindex="-1">待複習</h1><span>${marked.length} 題</span></div>
    ${marked.length
      ? `<div class="review-list">${marked.map(question => reviewItem(question, undefined, expanded)).join('')}</div>`
      : '<div class="panel empty"><p>練習時點「標記不確定」，題目就會出現在這裡。</p><a class="button" href="#home">返回首頁</a></div>'}
  </section>`;
}

function resultsMarkup(round, expanded) {
  const wrong = round.ids.filter(id => round.answers[id] !== questionById.get(id).answer);
  const correct = round.ids.length - wrong.length;
  const remaining = questions.some(({ id }) => !(state.progress[id]?.correct >= 2));
  return `<section class="study">
    <div class="panel result">
      <h1 tabindex="-1">本輪結果</h1>
      <p>答對 <strong>${correct}／${round.ids.length}</strong> 題</p>
      <div class="result-actions">
        ${remaining ? '<button class="button primary" data-action="start">再練一輪</button>' : ''}
        <a class="button" href="#home">返回首頁</a>
      </div>
    </div>
    ${wrong.length ? `<h2>答錯的題目</h2><div class="review-list">
      ${wrong.map(id => reviewItem(questionById.get(id), round.answers[id], expanded)).join('')}</div>` : ''}
  </section>`;
}

function render(focusSelector = '') {
  const route = location.hash.slice(1);
  const round = state.round;
  const marked = questions.filter(({ id }) => state.progress[id]?.marked);
  const expanded = new Set([...app.querySelectorAll('details[open]')].map(item => Number(item.dataset.question)));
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
  if (action === 'start') {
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
