import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const s = fs.readFileSync(new URL('../src/js/leetcode.js', import.meta.url), 'utf8');
const loader = s.slice(
  s.indexOf('const loader = (leetCode, suffix) => {'),
  s.indexOf('// Use MutationObserver'),
);
async function run({
  initError,
  writeError,
  busy = false,
  pending = false,
  domError = false,
} = {}) {
  let callback,
    notice,
    writes = 0,
    timer,
    failed = false,
    success = false;
  const el = () => ({
    style: {},
    children: [],
    setAttribute(k, v) {
      this[k] = v;
    },
    append(...x) {
      this.children.push(...x);
    },
    addEventListener(n, fn) {
      this.dismiss = fn;
    },
    remove() {
      if (notice === this) notice = undefined;
    },
  });
  const ctx = {
    document: {
      getElementById() {
        return notice;
      },
      createElement() {
        if (domError) throw Error('DOM');
        return el();
      },
      body: {
        append(n) {
          notice = n;
        },
      },
    },
    setTimeout(fn) {
      timer = fn;
    },
    hasLeetoGitContext: () => true,
    isLeetoGitContextError: () => false,
    showLeetoGitContextWarning() {},
    setInterval(fn) {
      callback = fn;
      return 1;
    },
    clearInterval() {},
    console: { log() {}, warn() {} },
    uploadState: {},
    difficulty: 'Easy',
    last_language: '',
    getTodaysDate: () => '',
    getCustomCommitMessage: async () => null,
    checkAlreadyCompleted: async () => false,
    btoa: s => Buffer.from(s).toString('base64'),
    unescape,
    encodeURIComponent,
    chrome: { storage: { local: { get: async () => ({ stats: { shas: {} } }) } } },
    uploadGit: async () => {
      writes++;
      if (writeError) throw Error('write');
    },
    updateReadmeTopicTagsWithProblem: async () => {
      writes++;
    },
    incrementStats: async () => {
      writes++;
    },
  };
  const lc = {
    leetoGitBusy: busy,
    startSpinner() {},
    getSuccessStateAndUpdate: () => !pending,
    init: async () => {
      if (initError) throw Error(initError);
    },
    parseStats: () => ({}),
    parseQuestion: () => 'statement',
    getProblemNameSlug: () => '0001-two-sum',
    getLanguageExtension: () => '.java',
    getLanguage: () => 'Java',
    getNotesIfAny: () => '',
    findAndUploadCode: async () => {
      writes++;
    },
    markUploaded() {
      success = true;
    },
    markUploadFailed() {
      failed = true;
    },
  };
  vm.createContext(ctx);
  vm.runInContext(loader + '\n globalThis.runLoader=loader;', ctx);
  ctx.runLoader(lc);
  if (callback) {
    for (let i = 0; i < (pending ? 10 : 1); i++) await callback();
  }
  return {
    get notice() {
      return notice;
    },
    writes,
    failed,
    success,
    timer,
  };
}
test('success toast after completed writes, auto dismisses', async () => {
  const r = await run();
  assert.equal(r.writes, 4);
  assert.match(r.notice.children[0].textContent, /Solution synchronized/);
  r.timer();
  assert.equal(r.notice, undefined);
});
test('rejected toast and no writes', async () => {
  const r = await run({ initError: 'Submission not accepted; GitHub upload skipped.' });
  assert.equal(r.writes, 0);
  assert.match(r.notice.children[0].textContent, /not accepted/);
  assert.equal(r.notice.style.top, '20px');
  assert.equal(r.notice.style.bottom, undefined);
  assert.equal(r.notice.children[2].textContent, '×');
  assert.equal(r.notice.children[2]['aria-label'], 'Dismiss LeetoGit notification');
  assert.equal(r.notice.children[2].style.position, 'absolute');
  r.notice.children[2].dismiss();
  assert.equal(r.notice, undefined);
});
test('unknown result does not claim rejection', async () => {
  const r = await run({ initError: 'Submission acceptance not verified; GitHub upload skipped.' });
  assert.equal(r.writes, 0);
  assert.match(r.notice.children[0].textContent, /not verified/);
});
test('write failure warns about partial upload', async () => {
  const r = await run({ writeError: true });
  assert.equal(r.success, false);
  assert.match(r.notice.children[0].textContent, /incomplete/);
});
test('busy and polling timeout are distinct', async () => {
  assert.match((await run({ busy: true })).notice.children[0].textContent, /not processed/);
  assert.match((await run({ pending: true })).notice.children[0].textContent, /not verified/);
});
test('notification rendering failure does not break uploads', async () => {
  const r = await run({ domError: true });
  assert.equal(r.success, true);
  assert.equal(r.failed, false);
  assert.equal(r.writes, 4);
});
