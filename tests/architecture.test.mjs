// Run with plain Node (no dependencies, no network):  node tests/architecture.test.mjs
// Checks the architecture explainer's data: every file a session step names exists in the
// skeleton, every governance row covers every role, and the drift model reports what it should.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const A = require('../js/architecture.js');

let passed = 0;
let failed = 0;
function check(name, fn) {
	try { fn(); passed += 1; console.log(`PASS  ${name}`); }
	catch (err) { failed += 1; console.log(`FAIL  ${name}\n      ${err.message}`); }
}

const ids = new Set();
(function walk(n) { ids.add(n.id); (n.children || []).forEach(walk); })(A.TREE);

check('skeleton ids are unique', () => {
	let count = 0;
	(function walk(n) { count += 1; (n.children || []).forEach(walk); })(A.TREE);
	assert.equal(count, ids.size);
});
check('every step reads and writes real skeleton files', () => {
	A.STEPS.forEach((s) => s.reads.concat(s.writes).forEach((id) => assert.ok(ids.has(id), `step ${s.n} names unknown file ${id}`)));
});
check('steps are numbered 1..n in order', () => {
	A.STEPS.forEach((s, i) => assert.equal(s.n, i + 1));
});
check('every governance row covers every role with a known access level', () => {
	A.GOV.forEach((g) => A.ROLES.forEach((r) => {
		assert.ok(Array.isArray(g[r.id]), `${g.file} missing ${r.id}`);
		assert.ok(['w', 'p', 'r', 'x'].includes(g[r.id][0]), `${g.file}/${r.id} bad level`);
	}));
});
const row = (f) => A.GOV.find((g) => g.file === f);
check('rules files change only through a proposal', () => {
	['Main Rules.md', '.context.md'].forEach((f) => {
		assert.notEqual(row(f).domain[0], 'w');
		assert.notEqual(row(f).root[0], 'w');
	});
});
check('sessions refresh baselines, and the lock is cleared in the close step', () => {
	assert.equal(row('.manifest_baseline.json').domain[0], 'w');
	const close = A.STEPS.find((s) => s.short === 'Close');
	assert.ok(close.writes.includes('baseline') && close.writes.includes('lock'));
});
check('the plan comes before any domain file is written', () => {
	const plan = A.STEPS.find((s) => s.short === 'Plan').n;
	A.STEPS.filter((s) => s.n <= plan).forEach((s) => assert.ok(!s.writes.some((id) => ['lock', 'staged', 'dstate', 'baseline'].includes(id))));
});
check('retired or private names stay off the page', () => {
	const page = ['../architecture.html', '../js/architecture.js'].map((p) => readFileSync(new URL(p, import.meta.url), 'utf8')).join('\n');
	['_manifest.md', '.drift_baseline', 'Client', 'Job_'].forEach((w) => assert.ok(!page.includes(w), `found ${w}`));
});
check('no change means no drift', () => {
	const f = A.initialFiles();
	assert.deepEqual(A.diff(A.snapshot(f), f), []);
});
check('the drift report lists added, modified and removed files and gives no reason', () => {
	const f = A.initialFiles();
	const base = A.snapshot(f);
	f['scripts/score.py'] += 5;
	f['new.csv'] = 700;
	delete f['notes/old_ideas.md'];
	assert.deepEqual(A.diff(base, f), [
		{ file: 'new.csv', kind: 'added' },
		{ file: 'notes/old_ideas.md', kind: 'removed' },
		{ file: 'scripts/score.py', kind: 'modified' },
	]);
});
check('a clean close leaves no drift', () => {
	const f = A.initialFiles();
	const s = A.closeSession(A.snapshot(f), f, 700);
	assert.equal(s.refreshed, true);
	assert.deepEqual(A.diff(s.baseline, f), []);
});
check('a close does not hide drift nobody explained', () => {
	const f = A.initialFiles();
	const base = A.snapshot(f);
	f['scripts/score.py'] += 5;
	const s = A.closeSession(base, f, 700);
	assert.equal(s.refreshed, false);
	assert.ok(A.diff(s.baseline, f).some((c) => c.file === 'scripts/score.py'));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
