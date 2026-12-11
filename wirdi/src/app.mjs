/**
 * «وِردي» — واجهة بلا إطار عمل وبلا بناء: نفس الملف يعمل من أي خادم ثابت،
 * وبلا شبكة بعد أول زيارة. الجدولة في plan.mjs والتخزين في store.mjs.
 */

import {
  PAGES, complete, dayKey, dayUnit, daysLabel, emptyState, markedStruggle, mushafMap,
  pagesLabel, pagesVerbLabel, reviewsLabel, streak, summary, todayPlan,
} from './plan.mjs';
import {calendarFile} from './calendar.mjs';
import {currentStep, decide, startSession, stepCount, summarize} from './session.mjs';
import {clear, exportText, importText, load, save} from './store.mjs';

const app = document.querySelector('#app');
const PER_DAY = [1, 2, 3, 4, 5, 7, 10];
const TABS = [
  {id: 'today', label: 'اليوم'},
  {id: 'progress', label: 'التقدّم'},
  {id: 'settings', label: 'الإعدادات'},
];

let state = load();
let view = 'today';
let picked = new Set();
let seeded = '';
let notice = '';
let resetArmed = false;
let session = null; // جلسة اليوم: خطوة خطوة، أو لا شيء
let installPrompt = null; // حدث التثبيت من المتصفح، إن سمح به
let installHidden = false; // أُخفيت البطاقة هذه الجلسة
let installStepsOpen = false; // الزائر ضغط «حمّل» فطُلب منه الشرح
let undo = null; // آخر حالة قبل الإنجاز: زر تراجع واحد يكفي لتشويش إصبع
let undoUntil = 0;

const today = () => dayKey();
const digits = (value) => new Intl.NumberFormat('ar-u-nu-latn').format(value);

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'on') for (const [event, handler] of Object.entries(value)) node.addEventListener(event, handler);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat()) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}

/**
 * التاريخ: الهجري أولًا لأن الصفحة القرآنية تُؤرَّخ به، والميلادي تحته.
 * المتصفح بلا تقويم أم القرى يعطي سنة ميلادية — نكتشف ذلك بدل عرض تاريخ خاطئ.
 */
function arabicDate() {
  const now = new Date();
  const gregorian = new Intl.DateTimeFormat('ar-u-nu-latn', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(now);
  try {
    const hijri = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-u-nu-latn', {
      day: 'numeric', month: 'long', year: 'numeric',
    }).format(now);
    const year = Number(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {year: 'numeric'})
      .format(now).replace(/\D+/g, ''));
    if (hijri && !hijri.includes('Invalid') && year > 1300 && year < 1600) return {main: hijri, sub: gregorian};
  } catch {
    // متصفح بلا تقويم هجري: نكمل بالميلادي وحده
  }
  return {main: gregorian, sub: ''};
}

function monthDay(date) {
  return new Intl.DateTimeFormat('ar-u-nu-latn', {day: 'numeric'}).format(date);
}

function commit(next, {keepUndo = false} = {}) {
  if (!keepUndo && state) {
    undo = state;
    undoUntil = Date.now() + 8000;
  }
  state = next;
  save(state);
  picked = new Set();
  seeded = '';
  render();
}

/* ── عناصر التصميم ─────────────────────────────────────────── */

const disc = (ratio, size = 132) => {
  const radius = (size - 14) / 2;
  const length = 2 * Math.PI * radius;
  const filled = Math.max(0, Math.min(1, ratio)) * length;
  const arc = filled > 0.5 ? `
      <circle cx="${size / 2}" cy="${size / 2}" r="${radius}" class="disc-fill" stroke-width="10"
        stroke-dasharray="${filled} ${length}" stroke-dashoffset="0" transform="rotate(-90 ${size / 2} ${size / 2})"/>` : '';
  return h('div', {class: 'disc', html: `
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="${size / 2}" cy="${size / 2}" r="${radius}" class="disc-track" stroke-width="10"/>${arc}
    </svg>`});
};

const chipButton = (label, on) => h('button', {
  type: 'button', class: `chip${on ? ' is-on' : ''}`, text: label,
  'aria-pressed': String(Boolean(on)),
  on: {click: on},
});

const pageChip = (page) => {
  const selected = picked.has(page);
  return h('button', {
    type: 'button',
    class: `page-chip${selected ? ' is-on' : ''}`,
    'aria-pressed': String(selected),
    'aria-label': `صفحة ${page}${selected ? ' محدَّدة' : ''}`,
    on: {click: () => {
      if (picked.has(page)) picked.delete(page); else picked.add(page);
      render();
    }},
  },
  h('span', {class: 'page-num', text: digits(page)}),
  h('span', {class: 'page-mark', text: selected ? '✓' : ''}),
  );
};

function toast() {
  if (undo && Date.now() < undoUntil) {
    return h('div', {class: 'toast', role: 'status'},
      h('span', {text: notice}),
      h('button', {
        type: 'button', class: 'toast-action', text: 'تراجع',
        on: {click: () => {const back = undo; undo = null; if (back) commit(back, {keepUndo: true});}},
      }),
    );
  }
  return notice ? h('div', {class: 'toast', role: 'status'}, h('span', {text: notice})) : null;
}

/* ── الشاشات ───────────────────────────────────────────────── */

const setupForm = {page: '', perDay: 2, direction: 'forward', warn: '', open: false};

function setupView() {
  const form = setupForm;
  const begin = (page, perDay, direction) => commit(emptyState({
    startPage: page, pagesPerDay: perDay, direction, startDate: today(),
  }));
  const startDetailed = () => {
    const value = Number(form.page);
    if (form.page !== '' && (!Number.isInteger(value) || value < 1 || value > PAGES)) {
      form.warn = `اكتب صفحة بين 1 و${digits(PAGES)}، أو اتركه فارغًا للبداية من الأولى.`;
      render();
      return;
    }
    begin(form.page === '' ? 1 : value, form.perDay, form.direction);
  };
  const details = () => h('section', {class: 'card'},
    h('label', {class: 'field'},
      h('span', {text: 'من أي صفحة تبدأ؟'}),
      h('input', {
        type: 'text', inputmode: 'numeric', placeholder: 'اتركه فارغًا', value: form.page, autocomplete: 'off',
        on: {input: (event) => {form.page = event.target.value.trim(); form.warn = '';}},
      }),
      h('small', {class: 'hint', text: `المصحف ${digits(PAGES)} صفحة · اتركه فارغًا للبداية من الأولى`}),
    ),
    h('p', {class: 'field-label', text: 'كم صفحة في اليوم؟'}),
    h('div', {class: 'chips nums'}, PER_DAY.map((count) => h('button', {
      type: 'button', class: `chip${count === form.perDay ? ' is-on' : ''}`, text: digits(count),
      'aria-pressed': String(count === form.perDay),
      on: {click: () => {form.perDay = count; render();}},
    }))),
    h('p', {class: 'field-label', text: 'الاتجاه'}),
    h('div', {class: 'chips'},
      [['forward', 'من البداية'], ['backward', 'من النهاية']].map(([value, label]) => h('button', {
        type: 'button', class: `chip${value === form.direction ? ' is-on' : ''}`, text: label,
        'aria-pressed': String(value === form.direction),
        on: {click: () => {form.direction = value; render();}},
      })),
    ),
    form.warn ? h('p', {class: 'warn', text: form.warn}) : null,
    h('button', {type: 'button', class: 'primary', text: 'ابدأ الخطة', on: {click: startDetailed}}),
  );

  return h('main', {class: 'screen setup'},
    h('div', {class: 'brand'},
      h('img', {class: 'mark', src: 'icon.svg', alt: ''}),
      h('div', {}, h('h1', {text: 'وِردي'}), h('p', {class: 'tagline', text: 'وردك اليوم، ومراجعته'})),
    ),
    h('p', {class: 'lead', text: 'خطة حفظ ومراجعة تُرتّب يومك: كم صفحة جديدة، وما يجب أن تراجعه اليوم.'}),
    form.open
      ? details()
      : h('div', {class: 'start-block'},
        h('button', {type: 'button', class: 'primary start-now', text: 'ابدأ الآن', on: {click: () => begin(1, 2, 'forward')}}),
        h('p', {class: 'start-hint', text: 'صفحتان كل يوم، من الصفحة الأولى. تتغيّر في أي وقت.'}),
      ),
    h('button', {type: 'button', class: 'ghost setup-more',
      text: form.open ? 'إخفاء الخيارات' : 'أضبط الخطة بنفسي',
      on: {click: () => {form.open = !form.open; render();}}}),
    installMini(),
    h('p', {class: 'foot', text: 'كل شيء محفوظ في جهازك. لا حساب ولا إعلانات ولا إرسال.'}),
  );
}

/* ── التثبيت: من رابط إلى أيقونة ───────────────────────────────
 * التطبيق لا يُنزَّل من متجر: يُفتح من رابط، ثم يُثبَّت على الشاشة.
 * لا أحد يعرف ذلك وحده، فالتطبيق هو من يقوله — مرة واحدة، ويُسكت للأبد.
 */

const INSTALL_KEY = 'wirdi.install';

const isStandalone = () => {
  try {
    if (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) return true;
  } catch {}
  return navigator.standalone === true;
};

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent ?? '');

function installDismissed() {
  try {
    return localStorage.getItem(INSTALL_KEY) === 'dismissed';
  } catch {
    return false;
  }
}

function dismissInstall() {
  try {
    localStorage.setItem(INSTALL_KEY, 'dismissed');
  } catch {}
  installHidden = true;
  render();
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  render();
});

function installSteps() {
  if (isIOS()) {
    return 'زر المشاركة في سفاري (المربّع الذي يخرج منه سهم)، ثم «إضافة إلى الشاشة الرئيسية»، ثم «إضافة».';
  }
  if (/android/i.test(navigator.userAgent ?? '')) {
    return 'من قائمة كروم (⋮) اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».';
  }
  return 'من شريط العنوان: أيقونة التثبيت، أو من قائمة المتصفح: «تثبيت هذا الموقع» على حاسوبك.';
}

function askInstall() {
  const prompt = installPrompt;
  return async () => {
    if (prompt) {
      installPrompt = null;
      installHidden = true;
      try {
        await prompt.prompt();
      } catch {}
      render();
      return;
    }
    installStepsOpen = true;
    render();
  };
}

/** سطرٌ صغير في الشاشة الأولى: التثبيت فوق الطيّة، بلا حاجة إلى تمرير. */
function installMini() {
  if (installHidden || installDismissed() || isStandalone()) return null;
  return h('div', {class: 'install-mini'},
    installStepsOpen
      ? h('p', {class: 'install-steps', text: installSteps()})
      : h('button', {type: 'button', class: 'install-link', text: 'أو ثبّته على شاشتك الآن', on: {click: askInstall()}}),
  );
}

function installCard() {
  if (installHidden || installDismissed() || isStandalone()) return null;
  return h('section', {class: 'install'},
    h('button', {type: 'button', class: 'install-x', 'aria-label': 'إخفاء', text: '×', on: {click: dismissInstall}}),
    h('h2', {class: 'install-title', text: 'وِردي يعمل كتطبيق'}),
    h('p', {class: 'install-note', text: 'مجاني، بلا متجر وبلا حساب — أيقونة على شاشتك تعمل بلا إنترنت.'}),
    h('button', {type: 'button', class: 'primary install-go', text: 'حمّل التطبيق', on: {click: askInstall()}}),
    installStepsOpen ? h('p', {class: 'install-steps', text: installSteps()}) : null,
  );
}

function todayView() {
  const plan = todayPlan(state, today());
  const report = summary(state, today());
  const day = state.log[today()] ?? {new: [], review: []};
  const signature = `${today()}|${plan.newPages.join(',')}|${plan.reviewPages.join(',')}`;
  if (seeded !== signature) {
    picked = new Set([...plan.newPages, ...plan.reviewPages]);
    seeded = signature;
  }
  const chosenNew = plan.newPages.filter((page) => picked.has(page));
  const chosenReview = plan.reviewPages.filter((page) => picked.has(page));
  const chosen = chosenNew.length + chosenReview.length;
  const total = plan.newPages.length + plan.reviewPages.length;
  const doneToday = day.new.length + day.review.length;
  const stamp = arabicDate();

  return h('main', {class: 'screen'},
    h('header', {class: 'top'},
      h('div', {class: 'top-date'},
        h('p', {class: 'date', text: stamp.main}),
        stamp.sub ? h('p', {class: 'date is-sub', text: stamp.sub}) : null,
      ),
      report.streak > 0
        ? h('div', {class: 'streak', 'aria-label': `سلسلة ${report.streak}`},
          h('span', {class: 'streak-num', text: digits(report.streak)}),
          h('span', {class: 'streak-label', text: dayUnit(report.streak)}),
        )
        : null,
    ),
    h('h1', {class: 'title', text: 'وردك اليوم'}),
    h('section', {class: 'hero'},
      disc(total ? doneToday / total : doneToday ? 1 : 0),
      h('div', {class: 'hero-text'},
        h('strong', {text: total ? `${digits(doneToday)} من ${digits(total)}` : digits(doneToday)}),
        h('span', {text: total ? 'أنجزت اليوم' : doneToday ? 'أتممت ورد اليوم' : 'لا ورد اليوم'}),
      ),
    ),
    plan.paused ? h('p', {class: 'warn', text: `الجديد موقوف اليوم: عندك ${reviewsLabel(plan.due)} مستحقّة. خفّف الحمل، ويعود الجديد غدًا.`}) : null,
    h('section', {class: 'card'},
      h('div', {class: 'card-head'},
        h('h2', {text: 'الجديد'}),
        h('span', {class: 'count', text: plan.newPages.length ? pagesLabel(plan.newPages.length) : '—'}),
      ),
      plan.newPages.length
        ? h('div', {class: 'chips pages'}, plan.newPages.map(pageChip))
        : h('p', {class: 'muted small', text: plan.paused
          ? 'موقوف حتى تُنهي المتأخرات.'
          : doneToday ? 'انتهى ورد اليوم. غدًا صفحات جديدة بإذن الله.'
          : 'لا جديد — خطتك مكتملة أو وصلت نهاية المصحف.'}),
    ),
    h('section', {class: 'card'},
      h('div', {class: 'card-head'},
        h('h2', {text: 'المراجعة'}),
        h('span', {class: `count${plan.due ? ' is-due' : ''}`, text: plan.due ? `${reviewsLabel(plan.due)} مستحقّة` : 'لا شيء مستحقّ'}),
      ),
      plan.reviewPages.length
        ? h('div', {class: 'chips pages'}, plan.reviewPages.map(pageChip))
        : h('p', {class: 'muted small', text: 'لا مراجعة اليوم. راحة، أو ابدأ الجديد.'}),
      plan.backlog ? h('p', {class: 'muted small', text: `و${reviewsLabel(plan.backlog)} مؤجّلة للغد.`}) : null,
    ),
    total === 0
      ? h('section', {class: 'done-card'},
        h('p', {class: 'done-title', text: doneToday ? 'تمّ ورد اليوم' : 'خطتك مكتملة'}),
        h('p', {class: 'done-sub', text: doneToday
          ? `جديد ${digits(day.new.length)} · مراجعة ${digits(day.review.length)}`
          : 'راجع ما حفظته، أو ابدأ خطة جديدة من الإعدادات.'}),
      )
      : h('button', {
        type: 'button', class: 'primary',
        disabled: chosen === 0,
        text: chosen ? 'ابدأ جلسة اليوم' : 'لم تختر شيئًا',
        on: {click: () => {
          session = startSession({newPages: chosenNew, reviewPages: chosenReview});
          render();
        }},
      }),
    installCard(),
    toast(),
  );
}


/* ── جلسة اليوم ─────────────────────────────────────────────── */

function sessionView() {
  const step = currentStep(session);
  const {index, total} = stepCount(session);
  const progress = total ? Math.round((index / total) * 100) : 0;

  if (!step) {
    const report = summarize(session);
    const finished = report.done.length + report.struggled.length;
    return h('main', {class: 'screen session'},
      h('div', {class: 'session-top'},
        h('div', {},
          h('p', {class: 'date', text: 'انتهت الجلسة'}),
          h('h1', {class: 'title', text: finished ? 'أُتِمّ وردك' : 'لم تُنجز شيئًا'}),
        ),
      ),
      h('section', {class: 'session-done'},
        h('div', {class: 'session-stats'},
          h('div', {}, h('strong', {text: digits(report.done.length)}), h('small', {text: 'تمّت'})),
          h('div', {}, h('strong', {text: digits(report.struggled.length)}), h('small', {text: 'تعثّرت'})),
          h('div', {}, h('strong', {text: digits(report.skipped.length)}), h('small', {text: 'بقيت'})),
        ),
        report.struggled.length
          ? h('p', {class: 'muted small', text: 'ما تعثّرت فيه يعود غدًا — لا بعد شهرين.'})
          : h('p', {class: 'muted small', text: 'ما تمّ اليوم يعود للمراجعة في موعده.'}),
      ),
      h('button', {type: 'button', class: 'primary', text: 'حفظ وإغلاق', on: {click: commitSession}}),
    );
  }

  return h('main', {class: 'screen session'},
    h('div', {class: 'session-top'},
      h('div', {},
        h('p', {class: 'date', text: 'جلسة اليوم'}),
        h('p', {class: 'session-count'},
          h('bdi', {text: digits(index + 1)}), ' من ', h('bdi', {text: digits(total)}),
        ),
      ),
      h('button', {type: 'button', class: 'session-close', text: 'إغلاق', on: {click: commitSession}}),
    ),
    h('div', {class: 'bar'}, h('i', {style: `width:${progress}%`})),
    h('section', {class: 'session-card'},
      h('span', {class: 'session-page', text: digits(step.page)}),
      h('span', {class: 'session-kind', text: step.kind === 'review' ? 'صفحة مراجعة' : 'صفحة جديدة'}),
    ),
    h('div', {class: 'session-actions'},
      h('button', {type: 'button', class: 'primary', text: 'تمّت', on: {click: () => {
        session = decide(session, 'done');
        render();
      }}}),
      h('button', {type: 'button', class: 'ghost', text: 'تعثّرت', on: {click: () => {
        session = decide(session, 'struggle');
        render();
      }}}),
    ),
  );
}

function commitSession() {
  const report = summarize(session);
  if (!report.done.length && !report.struggled.length) {
    session = null;
    render();
    return;
  }
  const split = (steps) => ({
    newPages: steps.filter((step) => step.kind === 'new').map((step) => step.page),
    reviewPages: steps.filter((step) => step.kind === 'review').map((step) => step.page),
  });
  const done = split(report.done);
  const struggled = split(report.struggled);
  let next = state;
  if (done.newPages.length || done.reviewPages.length) next = complete(next, done, today());
  if (struggled.newPages.length || struggled.reviewPages.length) {
    next = complete(next, struggled, today());
    for (const page of [...struggled.newPages, ...struggled.reviewPages]) next = markedStruggle(next, page, today());
  }
  const count = report.done.length + report.struggled.length;
  notice = count ? `انتهت الجلسة · ${pagesLabel(count)}` : 'لم تُسجَّل صفحة';
  session = null;
  commit(next);
}

function progressView() {
  const report = summary(state, today());
  const percent = Math.round((report.memorized / PAGES) * 100);
  const stamp = arabicDate();
  const days = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    const key = dayKey(date);
    const entry = state.log[key];
    days.push({
      key,
      count: entry ? entry.new.length + entry.review.length : 0,
      label: monthDay(date),
      full: `${new Intl.DateTimeFormat('ar-u-nu-latn', {weekday: 'long', day: 'numeric', month: 'long'}).format(date)} · ${pagesLabel(entry ? entry.new.length + entry.review.length : 0)}`,
    });
  }
  const strongest = Math.max(1, ...days.map((day) => day.count));

  return h('main', {class: 'screen'},
    h('header', {class: 'top'},
      h('div', {class: 'top-date'},
        h('p', {class: 'date', text: stamp.main}),
        stamp.sub ? h('p', {class: 'date is-sub', text: stamp.sub}) : null,
      ),
      report.streak > 0
        ? h('div', {class: 'streak', 'aria-label': `سلسلة ${report.streak}`},
          h('span', {class: 'streak-num', text: digits(report.streak)}),
          h('span', {class: 'streak-label', text: dayUnit(report.streak)}),
        )
        : null,
    ),
    h('h1', {class: 'title', text: 'التقدّم'}),
    h('section', {class: 'hero'},
      disc(percent / 100),
      h('div', {class: 'hero-text'},
        h('strong', {text: `${digits(percent)}٪`}),
        h('span', {text: `من المصحف · ${pagesLabel(report.memorized)} محفوظة`}),
      ),
    ),
    h('section', {class: 'card'},
      h('div', {class: 'grid'},
        h('div', {}, h('strong', {text: digits(report.memorized)}), h('small', {text: 'محفوظة'})),
        h('div', {}, h('strong', {text: digits(report.remaining)}), h('small', {text: 'باقية'})),
        h('div', {}, h('strong', {text: digits(report.daysLeft)}), h('small', {text: 'يوم متوقّع'})),
      ),
    ),
    h('section', {class: 'card'},
      h('div', {class: 'card-head'},
        h('h2', {text: 'خريطة المصحف'}),
        h('span', {class: 'count', text: `${digits(PAGES)} صفحة`}),
      ),
      h('div', {class: 'map'}, mushafMap(state, today()).map((cell) => h('b', {
        class: `cell is-${cell.status}`,
        title: `صفحة ${digits(cell.page)}`,
      }))),
      h('div', {class: 'map-key'},
        h('span', {}, h('i', {class: 'key is-done'}), 'محفوظة'),
        h('span', {}, h('i', {class: 'key is-today'}), 'اليوم'),
        h('span', {}, h('i', {class: 'key is-due'}), 'مستحقّة'),
        h('span', {}, h('i', {class: 'key is-todo'}), 'لم تبدأ'),
      ),
    ),
    h('section', {class: 'card'},
      h('div', {class: 'card-head'},
        h('h2', {text: 'آخر أسبوعين'}),
        h('span', {class: 'count', text: `سلسلة ${daysLabel(streak(state, today()))}`}),
      ),
      h('div', {class: 'heat'},
        days.map((day) => h('div', {class: 'heat-col', title: day.full, 'aria-label': day.full},
          h('span', {class: 'heat-bar', style: `height:${Math.round((day.count / strongest) * 100)}%`}),
          h('small', {text: day.label}),
        )),
      ),
    ),
    h('p', {class: 'muted small center', text: `بدأت من صفحة ${digits(state.startPage)} · ${pagesLabel(state.pagesPerDay)} يوميًا`}),
  );
}


function downloadCalendar() {
  const file = calendarFile({startDay: today(), hour: 20, count: 90, url: location.origin + location.pathname});
  const blob = new Blob([file], {type: 'text/calendar;charset=utf-8'});
  const link = h('a', {href: URL.createObjectURL(blob), download: 'wirdi-reminder.ics'});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  notice = 'نُزّل ملف التقويم — افتحه ليضيف التذكير اليومي.';
  render();
}

function settingsView() {
  const change = (patch) => commit({...state, ...patch}, {keepUndo: true});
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
    h('header', {class: 'top'}, h('div', {}, h('p', {class: 'date', text: 'خطتك'}), h('h1', {class: 'title', text: 'الإعدادات'}))),
    h('section', {class: 'card'},
      h('p', {class: 'field-label', text: 'صفحات في اليوم'}),
      h('div', {class: 'chips nums'}, PER_DAY.map((count) => h('button', {
        type: 'button', class: `chip${count === state.pagesPerDay ? ' is-on' : ''}`, text: digits(count),
        'aria-pressed': String(count === state.pagesPerDay),
        on: {click: () => change({pagesPerDay: count})},
      }))),
      h('p', {class: 'field-label', text: 'الاتجاه'}),
      h('div', {class: 'chips'},
        [['forward', 'من البداية'], ['backward', 'من النهاية']].map(([value, label]) => h('button', {
          type: 'button', class: `chip${state.direction === value ? ' is-on' : ''}`, text: label,
          on: {click: () => change({direction: value})},
        })),
      ),
    ),
    h('section', {class: 'card'},
      h('h2', {text: 'تذكير يومي'}),
      h('p', {class: 'muted small', text: 'ملف تقويم تضيفه إلى جوالك، فينبّهك النظام كل يوم في الثامنة مساءً — بلا إشعارات ولا خادم.'}),
      h('button', {type: 'button', class: 'ghost', text: 'أضف إلى تقويمك', on: {click: downloadCalendar}}),
    ),
    h('section', {class: 'card'},
      h('h2', {text: 'نسختك الاحتياطية'}),
      h('p', {class: 'muted small', text: 'ملف واحد يحمل خطتك كلها. احفظه، أو انقله إلى جهاز آخر.'}),
      h('div', {class: 'row'},
        h('button', {type: 'button', class: 'ghost', text: 'تنزيل نسخة', on: {click: download}}),
        h('label', {class: 'ghost file'}, 'استيراد',
          h('input', {
            type: 'file', accept: 'application/json,.json',
            on: {change: async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              try {
                const restored = importText(await file.text());
                notice = 'استُعيدت خطتك من الملف.';
                commit(restored, {keepUndo: true});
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
          undo = null;
          notice = '';
          resetArmed = false;
          picked = new Set();
          seeded = '';
          render();
        }},
      }),
    ),
    h('p', {class: 'foot', text: `وِردي · ${digits(PAGES)} صفحة · بلا حساب · بلا إعلانات`}),
  );
}

const ICONS = {
  today: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16.5a1.5 1.5 0 0 1-1.5 1.5H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M8 7.5h7M8 11h7"/>',
  progress: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/>',
};

function tabBar() {
  return h('nav', {class: 'tabs'},
    TABS.map((tab) => h('button', {
      type: 'button', class: `tab${view === tab.id ? ' is-on' : ''}`,
      'aria-current': view === tab.id ? 'page' : 'false',
      on: {click: () => {view = tab.id; resetArmed = false; notice = ''; render();}},
    },
    h('span', {class: 'tab-ico', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[tab.id]}</svg>`}),
    h('span', {class: 'tab-label', text: tab.label}),
    )),
  );
}

let scrollBound = false;

/** سهم نابض يقول: هناك شيء تحت. يظهر إن كان فعلًا هناك، ويسكت حين يتحرّك الإصبع. */
function scrollCue(withTabs) {
  const cue = h('div', {class: `scroll-cue${withTabs ? ' is-tabs' : ''}`, 'aria-hidden': 'true'}, h('span', {}));
  if (!scrollBound) {
    scrollBound = true;
    window.addEventListener('scroll', () => {
      if (window.scrollY > 24) for (const node of document.querySelectorAll('.scroll-cue')) node.classList.add('is-off');
    }, {passive: true});
  }
  setTimeout(() => {
    if (!cue.isConnected) return;
    if (document.documentElement.scrollHeight <= window.innerHeight + 24) {
      cue.remove();
      return;
    }
    setTimeout(() => cue.classList.add('is-off'), 7000);
  }, 80);
  return cue;
}

function render() {
  if (!state) {
    app.replaceChildren(setupView(), scrollCue(false));
    return;
  }
  if (session) {
    app.replaceChildren(sessionView());
    return;
  }
  app.replaceChildren(
    view === 'today' ? todayView() : view === 'progress' ? progressView() : settingsView(),
    view === 'today' ? scrollCue(true) : null,
    tabBar(),
  );
}

render();
