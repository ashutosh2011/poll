// Self-contained test for api/generate.ts: compiles it with esbuild, mocks fetch, checks parsing/validation.
// Run: npm run test:api
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = mkdtempSync(join(tmpdir(), 'ql-generate-'));
const outFile = join(outDir, 'generate.mjs');
await build({ entryPoints: [join(here, '..', 'generate.ts')], outfile: outFile, format: 'esm', platform: 'node', target: 'node18', bundle: true, logLevel: 'silent' });
const mod = await import(pathToFileURL(outFile).href);
rmSync(outDir, { recursive: true, force: true });

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`ok - ${name}`);
  } catch (err) {
    console.error(`not ok - ${name}`);
    throw err;
  }
}

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    end(b) { this.body = b ?? ''; },
    get json() { return JSON.parse(this.body); },
  };
}

function openAiReply(content) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

const sample = {
  questions: [
    { question: 'What is the capital of France?', options: ['Paris', 'Berlin', 'Rome', 'Madrid'], answer_index: 0, explanation: 'Paris is the capital.', tags: ['Geography'] },
    { question: 'Which planet is known as the Red Planet?', options: ['A) Venus', 'B) Mars', 'C) Jupiter', 'D) Saturn'], answer: 'B' },
    { question: 'Largest ocean?', options: ['Atlantic', 'Pacific', 'Indian', 'Arctic'], correct_answer: 'Pacific' },
    { question: 'Broken: only two options', options: ['Yes', 'No'], answer_index: 0 },
    { question: 'Duplicate options', options: ['A', 'a', 'B', 'C'], answer_index: 0 },
  ],
};

await test('extractJson handles code fences, prose and trailing commas', () => {
  const fenced = 'Sure! Here you go:\n```json\n{"questions": [{"question": "Q?", "options": ["a","b","c","d",], "answer_index": 1,}]}\n```\nEnjoy';
  const parsed = mod.extractJson(fenced);
  assert.equal(parsed.questions[0].answer_index, 1);
  assert.deepEqual(mod.extractJson('[1,2,3]'), [1, 2, 3]);
  assert.equal(mod.extractJson('no json here'), undefined);
});

await test('parseQuestions repairs and validates items', () => {
  const qs = mod.parseQuestions(JSON.stringify(sample), 10, ['geo']);
  assert.equal(qs.length, 3);
  const correctTexts = ['Paris', 'Mars', 'Pacific'];
  qs.forEach((q, i) => {
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    assert.ok(q.correctIndex >= 0 && q.correctIndex < 4);
    assert.equal(q.options[q.correctIndex], correctTexts[i]);
    assert.ok(q.options.every((o) => !/^[A-D]\)/.test(o)), 'letter prefixes stripped');
    assert.ok(q.id);
    assert.ok(q.tags.length >= 1 && q.tags.length <= 3);
  });
  assert.equal(qs[0].explanation, 'Paris is the capital.');
  assert.deepEqual(qs[0].tags, ['geography', 'geo']);
});

await test('options are shuffled so the answer is not always first', () => {
  const positions = new Set();
  for (let i = 0; i < 60; i++) {
    const [q] = mod.parseQuestions(JSON.stringify(sample), 1);
    positions.add(q.correctIndex);
  }
  assert.ok(positions.size >= 3, `answer positions seen: ${[...positions]}`);
});

await test('lengths are capped', () => {
  const long = 'x'.repeat(1000);
  const [q] = mod.parseQuestions(JSON.stringify([{ question: long, options: [long, 'b', 'c', 'd'], answer_index: 0, explanation: long }]), 1);
  assert.ok(q.text.length <= mod.LIMITS.maxQuestionChars);
  assert.ok(q.options.every((o) => o.length <= mod.LIMITS.maxOptionChars));
  assert.ok(q.explanation.length <= mod.LIMITS.maxExplanationChars);
});

await test('validateRequest clamps and rejects bad input', () => {
  const r = mod.validateRequest({ mode: 'topic', topic: ' Space  travel ', count: '99', difficulty: 'nope' });
  assert.equal(r.count, 20);
  assert.equal(r.difficulty, 'mixed');
  assert.equal(r.topic, 'Space travel');
  assert.equal(r.language, 'English');
  assert.throws(() => mod.validateRequest({ mode: 'topic', topic: '' }), /topic/i);
  assert.throws(() => mod.validateRequest({ mode: 'text', text: 'short' }), /more text/i);
  const t = mod.validateRequest({ mode: 'text', text: 'word '.repeat(5000), count: 0 });
  assert.equal(t.count, 1);
  assert.equal(t.truncated, true);
  assert.ok(t.text.length <= mod.LIMITS.maxTextChars);
});

await test('provider chain: only configured providers, gateway opt-in', () => {
  assert.deepEqual(mod.buildProviders({}).map((p) => p.name), []);
  assert.deepEqual(mod.buildProviders({ VERCEL_OIDC_TOKEN: 't' }).map((p) => p.name), []);
  assert.deepEqual(mod.buildProviders({ VERCEL_OIDC_TOKEN: 't', ENABLE_AI_GATEWAY: '1' }).map((p) => p.name), ['vercel-ai-gateway']);
  const all = mod.buildProviders({ GROQ_API_KEY: 'g', GEMINI_API_KEY: 'k', OPENROUTER_API_KEY: 'o', AI_GATEWAY_API_KEY: 'a', POLLINATIONS_API_KEY: 'p' });
  assert.deepEqual([...new Set(all.map((p) => p.name))], ['groq', 'gemini', 'openrouter', 'vercel-ai-gateway', 'pollinations']);
});

await test('handler returns 503 when no provider is configured', async () => {
  const res = fakeRes();
  await mod.default({ method: 'GET', headers: { 'x-forwarded-for': '7.7.7.7' }, query: { mode: 'topic', topic: 'Space', count: '3' } }, res);
  assert.equal(res.statusCode, 503, res.body);
  assert.match(res.json.error, /not switched on/);
});

await test('handler POST falls back to the next provider and never leaks keys', async () => {
  process.env.GROQ_API_KEY = 'secret-groq-key';
  process.env.POLLINATIONS_API_KEY = 'poll-token';
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    if (String(url).includes('groq')) return new Response('upstream exploded secret-groq-key', { status: 500 });
    return openAiReply('```json\n' + JSON.stringify(sample) + '\n```');
  };
  const res = fakeRes();
  await mod.default({ method: 'POST', headers: { 'x-forwarded-for': '1.1.1.1' }, body: { mode: 'topic', topic: 'General knowledge', count: 3, difficulty: 'easy' } }, res);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json.provider, 'pollinations');
  assert.equal(res.json.model, 'openai');
  assert.equal(res.json.questions.length, 3);
  assert.ok(!res.body.includes('secret-groq-key'));
  assert.equal(calls[0].headers.Authorization, 'Bearer secret-groq-key');
  assert.ok(calls[1].url.startsWith('https://text.pollinations.ai/openai'));
  assert.equal(calls[1].headers.Authorization, 'Bearer poll-token');
  assert.ok(!res.body.includes('poll-token'));
  assert.equal(calls[1].body.model, 'openai');
  delete process.env.GROQ_API_KEY;
  delete process.env.POLLINATIONS_API_KEY;
});

await test('handler GET with query params, string bodies, and errors', async () => {
  process.env.GROQ_API_KEY = 'g';
  globalThis.fetch = async () => openAiReply(JSON.stringify(sample));
  let res = fakeRes();
  await mod.default({ method: 'GET', url: '/api/generate?mode=topic&topic=Oceans&count=2', headers: { 'x-forwarded-for': '2.2.2.2' } }, res);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json.questions.length, 2);

  res = fakeRes();
  await mod.default({ method: 'POST', headers: { 'x-forwarded-for': '2.2.2.3' }, body: '{"mode":"topic","topic":"Oceans","count":1}' }, res);
  assert.equal(res.statusCode, 200, res.body);

  res = fakeRes();
  await mod.default({ method: 'POST', headers: { 'x-forwarded-for': '2.2.2.4' }, body: { mode: 'topic' } }, res);
  assert.equal(res.statusCode, 400);
  assert.ok(res.json.error);

  res = fakeRes();
  await mod.default({ method: 'DELETE', headers: {} }, res);
  assert.equal(res.statusCode, 405);

  globalThis.fetch = async () => openAiReply('I cannot help with that.');
  res = fakeRes();
  await mod.default({ method: 'POST', headers: { 'x-forwarded-for': '2.2.2.5' }, body: { mode: 'topic', topic: 'x y z', count: 2 } }, res);
  assert.equal(res.statusCode, 502);
  assert.ok(!/stack|Error:/.test(res.body));
  delete process.env.GROQ_API_KEY;
});

await test('Gemini replies are read from candidates', async () => {
  globalThis.fetch = async (url, init) => {
    assert.ok(String(url).includes('generativelanguage.googleapis.com'));
    assert.equal(init.headers['x-goog-api-key'], 'gem-key');
    assert.ok(!String(url).includes('gem-key'), 'key is not put in the URL');
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(sample) }] } }] }), { status: 200 });
  };
  const providers = mod.buildProviders({ GEMINI_API_KEY: 'gem-key', DISABLE_POLLINATIONS: '1' });
  const out = await mod.generate({ mode: 'topic', topic: 'Science', count: 3, difficulty: 'mixed', language: 'English' }, providers);
  assert.equal(out.provider, 'gemini');
  assert.equal(out.questions.length, 3);
});

await test('rate limit kicks in per IP', () => {
  const t = Date.now();
  for (let i = 0; i < mod.LIMITS.rateLimitMax; i++) assert.equal(mod.rateLimited('9.9.9.9', t + i), false);
  assert.equal(mod.rateLimited('9.9.9.9', t + 100), true);
  assert.equal(mod.rateLimited('8.8.8.8', t + 100), false);
});

console.log(`\n${passed} tests passed`);
