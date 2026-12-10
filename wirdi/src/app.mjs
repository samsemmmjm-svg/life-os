/**
 * «وِردي» — واجهة بلا إطار عمل وبلا بناء: نفس الملف يعمل من أي خادم ثابت،
 * وبلا شبكة بعد أول زيارة. المنطق كله في plan.mjs وتخزينه في store.mjs.
 */

import {PAGES, complete, dayKey, emptyState, juzOf, summary, todayPlan} from './plan.mjs';
import {clear, exportText, importText, load, save} from './store.mjs';

const app = document.querySelector('#app');
const PER_DAY = [1, 2, 3, 4, 5, 7, 10];
const tabs = [
  {id: 'today', label: 'اليوم'},
  {id: 'progress', label: 'التقدّم'},
  {id: 'settings', label: 'الإعدادات'},
];

let state = load();
let view = 'today';
let picked = new Set();
let notice = '';
let resetArmed = false;

const today = () => dayKey();

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'on') for (const [event, handler] of Object.entries(value)) node.addEventListener(event, handler);
    else if (key === 'html') node.innerHTML = value;
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat()) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}

const dayName = () => new Intl.DateTimeFormat('ar-u-nu-latn', {weekday: 'long', day: 'numeric', month: 'long'}).format(new Date());
const digits = (value) => new Intl.NumberFormat('ar-u-nu-latn').format(value);

function commit(next) {
  state = next;
  save(state);
  picked = new Set();
  render();
}

function setup() {
  const startPage = 1;
  let page = startPage;
  let perDay = 1;
  let direction = 'forward';
  const start = () => commit(emptyState({startPage: page, pagesPerDay: perDay, direction, startDate: today()}));
  app.replaceChildren(
    h('main', {class: 'screen setup'},
      h('img', {class: 'mark', src: 'icon.svg', alt: ''}),
      h('h1', {text: 'وِردي'}),
      h('p', {class: 'lead', text: 'خطة حفظ ومراجعة. بلا حساب، وبلا إنترنت، وبياناتك في جهازك.'}),
      h('section', {class: 'card'},
        h('label', {class: 'field'},
          h('span', {text: 'من أي صفحة تبدأ؟'}),
          h('input', {
            type: 'number', min: '1', max: String(PAGES), value: String(page), inputmode: 'numeric',
            on: {input: (event) => {
              const value = Number(event.target.value);
              page = Number.isInteger(value) && value >= 1 && value <= PAGES ? value : page;
            }},
          }),
        ),
        h('p', {class: 'field-label', text: 'كم صفحة في اليوم؟'}),
        h('div', {class: 'chips'},
          PER_DAY.map((count) => h('button', {
            type: 'button', class: `chip${count === perDay ? ' is-on' : ''}`, text: String(count),
            'aria-pressed': String(count === perDay),
            on: {click: () => {perDay = count; setup();}},
          })),
        ),
        h('p', {class: 'field-label', text: 'الاتجاه'}),
        h('div', {class: 'chips'},
          [['forward', 'من البداية للنهاية'], ['backward', 'من النهاية للبداية']].map(([value, label]) => h('button', {
            type: 'button', class: `chip wide${value === direction ? ' is-on' : ''}`, text: label,
            'aria-pressed': String(value === direction),
            on: {click: () => {direction = value; setup();}},
          })),
        ),
      ),
      h('button', {type: 'button', class: 'primary', text: 'ابدأ الخطة', on: {click: start}}),
      h('p', {class: 'foot', text: 'مصحف المدينة · ٦٠٤ صفحات · الجزء ٢٠ صفحة'}),
    ),
  );
}

function chipRow(pages, kind) {
  return h('div', {class: 'chips'},
    pages.map((page) => {
      const on = picked.has(page);
      return h('button', {
        type: 'button', class: `page-chip${on ? ' is-on' : ''}`,
        'aria-pressed': String(on), 'aria-label': `صفحة ${page}`,
        on: {click: () => {
          if (picked.has(page)) picked.delete(page); else picked.add(page);
          render();
        }},
        onpointerdown: undefined,
      }, h('span', {class: 'num', text: digits(page)}), h('small', {text: `جزء ${digits(juzOf(page))}`}));
    }),
  );
}

function todayView() {
  const plan = todayPlan(state, today());
  const report = summary(state, today());
  const finished = plan.newPages.length === 0 && plan.reviewPages.length === 0;
  if (picked.size === 0 && !finished) {
    // كل شيء محدَّد افتراضيًا: لمسة واحدة تُنهي اليوم، واللمس على صفحة يستثنيها.
    for (const page of [...plan.newPages, ...plan.reviewPages]) picked.add(page);
  }
  const chosenNew = plan.newPages.filter((page) => picked.has(page));
  const chosenReview = plan.reviewPages.filter((page) => picked.has(page));

  const doneNew = state.log[today()]?.new.length ?? 0;
  const doneReview = state.log[today()]?.review.length ?? 0;

  return h('main', {class: 'screen'},
    h('header', {class: 'top'},
      h('div', {},
        h('h1', {text: 'وِردي'}),
        h('p', {class: 'muted', text: dayName()}),
      ),
      h('div', {class: 'streak', title: 'أيام متتابعة'},
        h('strong', {text: digits(report.streak)}),
        h('small', {text: 'متتابع'}),
      ),
    ),
    notice ? h('p', {class: 'notice', text: notice}) : null,
    plan.paused
      ? h('p', {class: 'warn', text: `توقّف الجديد اليوم: عندك ${digits(plan.due)} مراجعة مستحقّة. أنهِ ما تستطيع ثم يعود الجديد.`})
      : null,
    h('section', {class: 'card'},
      h('div', {class: 'card-head'},
        h('h2', {text: 'الجديد'}),
        h('span', {class: 'count', text: plan.newPages.length ? `${digits(plan.newPages.length)} صفحة` : '—'}),
      ),
      plan.newPages.length
        ? chipRow(plan.newPages, 'new')
        : h('p', {class: 'muted small', text: plan.paused ? 'موقوف حتى تُنهي المتأخرات.' : 'لا جديد في هذه الخطة.'}),
    ),
    h('section', {class: 'card'},
      h('div', {class: 'card-head'},
        h('h2', {text: 'المراجعة'}),
        h('span', {class: 'count', text: plan.due ? `${digits(plan.due)} مستحقّة` : 'لا شيء مستحقّ'}),
      ),
      plan.reviewPages.length
        ? chipRow(plan.reviewPages, 'review')
        : h('p', {class: 'muted small', text: 'لا مراجعة اليوم. أعطِ نفسك راحة، أو ابدأ الجديد.'}),
      plan.backlog ? h('p', {class: 'muted small', text: `و${digits(plan.backlog)} مراجعة مؤجّلة للغد.`}) : null,
    ),
    finished
      ? h('p', {class: 'done-card', text: 'أكملت خطتك كلها. ما شاء الله — راجع بانتظام أو ابدأ خطة جديدة من الإعدادات.'})
      : h('button', {
        type: 'button', class: 'primary',
        text: chosenNew.length + chosenReview.length ? `أنجزت ${digits(chosenNew.length + chosenReview.length)} صفحة` : 'لم تختر شيئًا',
        disabled: chosenNew.length + chosenReview.length === 0,
        on: {click: () => {
          notice = `تمّ اليوم · جديد ${digits(chosenNew.length)} · مراجعة ${digits(chosenReview.length)}`;
          commit(complete(state, {newPages: chosenNew, reviewPages: chosenReview}, today()));
        }},
      }),
    (doneNew || doneReview) ? h('p', {class: 'muted small center', text: `أنجزت اليوم: جديد ${digits(doneNew)} · مراجعة ${digits(doneReview)}`}) : null,
  );
}

function progressView() {
  const report = summary(state, today());
  const percent = Math.round((report.memorized / PAGES) * 100);
  const lastDays = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const day = new Date();
    day.setDate(day.getDate() - offset);
    const key = dayKey(day);
    const entry = state.log[key];
    const count = entry ? entry.new.length + entry.review.length : 0;
    lastDays.push({key, count, label: new Intl.DateTimeFormat('ar-u-nu-latn', {day: 'numeric'}).format(day)});
  }
  const strongest = Math.max(1, ...lastDays.map((day) => day.count));
  return h('main', {class: 'screen'},
    h('header', {class: 'top'}, h('h1', {text: 'التقدّم'}), h('div', {class: 'streak'}, h('strong', {text: `${digits(percent)}٪`}), h('small', {text: 'من المصحف'}))),
    h('section', {class: 'card'},
      h('div', {class: 'bar'}, h('span', {style: `width:${percent}%`})),
      h('div', {class: 'grid'},
        h('div', {}, h('strong', {text: digits(report.memorized)}), h('small', {text: 'صفحة محفوظة'})),
        h('div', {}, h('strong', {text: digits(report.remaining)}), h('small', {text: 'صفحة باقية'})),
        h('div', {}, h('strong', {text: digits(report.daysLeft)}), h('small', {text: 'يوم متوقّع'})),
      ),
    ),
    h('section', {class: 'card'},
      h('h2', {text: 'آخر أسبوعين'}),
      h('div', {class: 'heat'},
        lastDays.map((day) => h('div', {class: 'heat-col', title: `${day.key} · ${day.count}`},
          h('span', {class: 'heat-bar', style: `height:${Math.round((day.count / strongest) * 100)}%`}),
          h('small', {text: day.label}),
        )),
      ),
    ),
    h('p', {class: 'muted small center', text: `بدأت من صفحة ${digits(state.startPage)} · ${digits(state.pagesPerDay)} صفحة يوميًا`}),
  );
}

function settingsView() {
  const change = (patch) => commit({...state, ...patch});
  const download = () => {
    const blob = new Blob([exportText(state)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const link = h('a', {href: url, download: `wirdi-${today()}.json`});
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };
  return h('main', {class: 'screen'},
    h('header', {class: 'top'}, h('h1', {text: 'الإعدادات'})),
    h('section', {class: 'card'},
      h('p', {class: 'field-label', text: 'صفحات في اليوم'}),
      h('div', {class: 'chips'},
        PER_DAY.map((count) => h('button', {
          type: 'button', class: `chip${count === state.pagesPerDay ? ' is-on' : ''}`, text: String(count),
          'aria-pressed': String(count === state.pagesPerDay),
          on: {click: () => change({pagesPerDay: count})},
        })),
      ),
      h('p', {class: 'field-label', text: 'الاتجاه'}),
      h('div', {class: 'chips'},
        [['forward', 'من البداية'], ['backward', 'من النهاية']].map(([value, label]) => h('button', {
          type: 'button', class: `chip wide${state.direction === value ? ' is-on' : ''}`, text: label,
          on: {click: () => change({direction: value})},
        })),
      ),
    ),
    h('section', {class: 'card'},
      h('h2', {text: 'نسختك الاحتياطية'}),
      h('p', {class: 'muted small', text: 'ملف واحد يحمل خطتك كلها. احفظه في مكان آمن، أو انقله إلى جهاز آخر.'}),
      h('div', {class: 'row'},
        h('button', {type: 'button', class: 'ghost', text: 'تنزيل نسخة', on: {click: download}}),
        h('label', {class: 'ghost file'},
          'استيراد',
          h('input', {
            type: 'file', accept: 'application/json,.json',
            on: {change: async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              try {
                commit(importText(await file.text()));
                notice = 'استُعيدت خطتك من الملف.';
              } catch (error) {
                notice = error.message;
                render();
              }
            }},
          }),
        ),
      ),
      notice ? h('p', {class: 'notice', text: notice}) : null,
    ),
    h('section', {class: 'card'},
      h('h2', {text: 'البداية من جديد'}),
      h('p', {class: 'muted small', text: 'يمسح الخطة والسجلّ من هذا الجهاز. صدّر نسخة أولًا.'}),
      h('button', {
        type: 'button', class: 'danger',
        text: resetArmed ? 'اضغط مرة أخرى للتأكيد' : 'مسح كل شيء',
        on: {click: () => {
          if (!resetArmed) {resetArmed = true; render(); return;}
          clear();
          state = null;
          resetArmed = false;
          notice = '';
          picked = new Set();
          render();
        }},
      }),
    ),
    h('p', {class: 'muted small center', text: 'وِردي · بلا حساب · بلا إعلانات · بلا شبكة'}),
  );
}

function tabBar() {
  return h('nav', {class: 'tabs'},
    tabs.map((tab) => h('button', {
      type: 'button', class: `tab${view === tab.id ? ' is-on' : ''}`, text: tab.label,
      'aria-current': view === tab.id ? 'page' : 'false',
      on: {click: () => {view = tab.id; notice = ''; resetArmed = false; render();}},
    })),
  );
}

function render() {
  if (!state) return setup();
  app.replaceChildren(
    view === 'today' ? todayView() : view === 'progress' ? progressView() : settingsView(),
    tabBar(),
  );
}

render();
