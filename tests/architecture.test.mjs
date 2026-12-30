// Run with plain Node (no dependencies, no network):  node tests/architecture.test.mjs
// Checks the architecture explainer's data: every file a session step names exists in the
// skeleton, every governance row covers every role, and the drift model reports what it should.
import assert from 'node:assert/strict';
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
check('domain agents can never refresh a baseline or write the rules file', () => {
	const row = (f) => A.GOV.find((g) => g.file.startsWith(f));
	assert.notEqual(row('.drift_baseline').domain[0], 'w');
	assert.notEqual(row('CLAUDE.md').domain[0], 'w');
});
check('hash is stable and changes with content', () => {
	assert.equal(A.hash('abc'), A.hash('abc'));
	assert.notEqual(A.hash('abc'), A.hash('abd'));
	assert.match(A.hash('x'), /^[0-9a-f]{8}$/);
});
check('no change means no drift', () => {
	const f = A.initialFiles();
	assert.deepEqual(A.diff(A.snapshot(f), f, []), []);
});
check('drift report separates recorded, untracked and pinned changes', () => {
	const f = A.initialFiles();
	const base = A.snapshot(f);
	f['drafts/section2.md'] = 'v2';
	f['scripts/score.py'] = 'changed';
	f['new.csv'] = 'x';
	delete f['notes/old_ideas.md'];
	f['CLAUDE.md'] = 'edited';
	const ledger = [{ file: 'drafts/section2.md', text: 'logged' }];
	const by = Object.fromEntries(A.diff(base, f, ledger).map((c) => [c.file, c]));
	assert.equal(by['drafts/section2.md'].kind, 'modified');
	assert.equal(by['drafts/section2.md'].recorded, true);
	assert.equal(by['scripts/score.py'].recorded, false);
	assert.equal(by['new.csv'].kind, 'added');
	assert.equal(by['notes/old_ideas.md'].kind, 'removed');
	assert.equal(by['CLAUDE.md'].pinned, true);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
