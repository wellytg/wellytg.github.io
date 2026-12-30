/* architecture.html: interactive HAMS explainer. Vanilla JS, no dependencies.
   Data first (also exported for tests/architecture.test.mjs), then the browser wiring. */
(function (root) {
	'use strict';

	// ---- Data -----------------------------------------------------------------------------
	// status: 'live' = running on my PC today, 'proposal' = being packaged or still an idea.
	var TREE = {
		id: 'root', name: 'workspace/', dir: true, open: true, status: 'live',
		title: 'Workspace root',
		what: 'One folder for everything. The root session works here and is the only agent that looks across domains.',
		writer: 'Root session', reader: 'Everyone', when: 'Always present',
		children: [
			{ id: 'system', name: '_SYSTEM/', dir: true, open: true, status: 'live',
				title: 'Engine',
				what: 'The scripts that make the protocol work. Agents run them; they never edit them.',
				writer: 'Me, by hand', reader: 'Root and domain agents', when: 'Changes only with my yes',
				children: [
					{ id: 'driftps', name: 'drift_check.ps1', status: 'live', title: 'Drift check script',
						what: 'Hashes every file under a folder and compares the result with that folder\'s saved baseline. Reports added, modified and removed files, and flags any change that no agent session recorded. -Check reports; -Refresh saves a new baseline.',
						writer: 'Me', reader: 'Root (refresh), domain agents (check)', when: 'At session open and at close' },
					{ id: 'syncps', name: 'sync_dashboard.ps1', status: 'live', title: 'Dashboard sync',
						what: 'Reads every STATE.json and the root inbox and rebuilds the dashboard, including how many inbox entries are still unreconciled.',
						writer: 'Me', reader: 'Root session', when: 'Last step of a close' },
					{ id: 'backups', name: 'backups/', dir: true, status: 'live', title: 'Backups',
						what: 'Dated copies taken before any cleanup or bulk edit, so every change can be rolled back.',
						writer: 'Root session', reader: 'Me', when: 'Before cleanups' },
					{ id: 'templates', name: 'templates/', dir: true, status: 'proposal', title: 'Domain template',
						what: 'The empty set of governance files a new domain starts with. Packaging this with the engine is what turns my workspace into a reusable skeleton that installs on a fresh machine.',
						writer: 'Me', reader: 'Installer', when: 'When a domain is created' }
				] },
			{ id: 'rstate', name: 'STATE.json', status: 'live', title: 'Root state',
				what: 'The workspace dashboard in data form. Its "next" list holds every decision that is waiting for me, grouped by domain.',
				writer: 'Root session', reader: 'Me, dashboard sync', when: 'Every close' },
			{ id: 'rinbox', name: 'INBOX.md', status: 'live', title: 'Root inbox',
				what: 'Where domain agents leave messages for root or for me: finished work, questions, things another domain needs. Root marks each one reconciled.',
				writer: 'Domain agents (append), root (reconcile)', reader: 'Root session', when: 'At each domain close' },
			{ id: 'rjournal', name: 'JOURNAL.md', status: 'live', title: 'Root journal',
				what: 'Append-only log of what the root session did: dispatches, closes, archived locks, refreshed baselines.',
				writer: 'Root session', reader: 'Me, drift check', when: 'Every session' },
			{ id: 'dash', name: 'dashboard', status: 'live', title: 'Dashboard',
				what: 'Generated view of all domains: what is in progress, what waits on me, open inbox entries. Never edited by hand.',
				writer: 'Dashboard sync', reader: 'Me', when: 'After every close' },
			{ id: 'd01', name: '01_Research/', dir: true, open: true, status: 'live', title: 'A domain (example: research)',
				what: 'Each numbered folder is a domain with its own agent and its own copy of the governance files. The agent works only inside its domain. The files below are the same in every domain.',
				writer: 'Its domain agent', reader: 'Root session', when: 'Always present',
				children: [
					{ id: 'context', name: 'CLAUDE.md', status: 'live', pinned: true, title: 'Rules file (hash-pinned)',
						what: 'The domain\'s instructions: scope, conventions, what needs my yes. Its hash is pinned, so any edit shows up at the next handshake. Agents may only propose changes in a separate file; I review and root re-pins the hash.',
						writer: 'Me (agents propose)', reader: 'Domain agent at every open', when: 'Rarely' },
					{ id: 'dstate', name: 'STATE.json', status: 'live', title: 'Domain state',
						what: 'Machine-readable status: current task, blockers, and a "next" field the following session starts from.',
						writer: 'Domain agent', reader: 'Root, dashboard sync', when: 'Every close' },
					{ id: 'djournal', name: 'JOURNAL.md', status: 'live', title: 'Domain journal',
						what: 'Append-only record of every session: what changed, which files, why. The drift check uses it to tell recorded changes from unrecorded ones.',
						writer: 'Domain agent (append only)', reader: 'Root, drift check, me', when: 'Every close' },
					{ id: 'status', name: 'PROJECT_STATUS.md', status: 'live', title: 'Project status',
						what: 'The plain-English version of STATE.json: where the project is and what is next, written for a person.',
						writer: 'Domain agent', reader: 'Me, other agents', when: 'When something meaningful changes' },
					{ id: 'manifest', name: '_manifest.md', status: 'live', title: 'Manifest',
						what: 'Lists the files an agent generated and what generated them, so generated output is never mistaken for hand-written work.',
						writer: 'Domain agent', reader: 'Drift check, me', when: 'When output is generated' },
					{ id: 'lock', name: '.session_lock', status: 'live', title: 'Session lock',
						what: 'Exists only while a session is working here. It names the session and the time it started. A second agent that finds it stops. A lock left by a crashed session is archived by root, never deleted.',
						writer: 'Domain agent (take and release)', reader: 'Every agent at open', when: 'Open to close' },
					{ id: 'baseline', name: '.drift_baseline', status: 'live', title: 'Drift baseline',
						what: 'Hashes of every file in the domain as of the last reviewed close. The drift check compares against it.',
						writer: 'Drift check, run by root after review', reader: 'Drift check', when: 'Refreshed at close' },
					{ id: 'projects', name: 'Drafts/<project>/', dir: true, status: 'live', title: 'Nested project',
						what: 'A big project inside a domain can carry its own journal, lock and baseline. Baselines nest: project, then domain, then root.',
						writer: 'Domain agent', reader: 'Root', when: 'As needed' },
					{ id: 'darchive', name: '_archive/', dir: true, status: 'live', title: 'Archive',
						what: 'Where stale locks, superseded files and old outputs go, in dated folders, with a journal line saying why. Nothing in the workspace is deleted outright.',
						writer: 'Domain agent or root', reader: 'Me', when: 'During cleanups' }
				] },
			{ id: 'd02', name: '02_Projects/', dir: true, status: 'live', title: 'Domain: projects',
				what: 'Builds and hackathon work. Same governance files as the research domain, its own agent.', writer: 'Its domain agent', reader: 'Root session', when: 'Always present' },
			{ id: 'd06', name: '06_Client_Work/', dir: true, status: 'live', title: 'Domain: client work',
				what: 'Consulting and advisory work. Same files, its own agent. Client material never leaves this domain.', writer: 'Its domain agent', reader: 'Root session', when: 'Always present' },
			{ id: 'd07', name: '07_Job_Pipeline/', dir: true, status: 'live', title: 'Domain: job pipeline',
				what: 'Resume adaptation and applications. Same files, its own agent.', writer: 'Its domain agent', reader: 'Root session', when: 'Always present' }
		]
	};

	var STEPS = [
		{ n: 1, short: 'Brief', who: 'Me + chat',
			title: 'Think it through, then write a brief',
			body: 'Ideas get worked out in a chat first. The result is a short task brief: the goal, which domain and files it may touch, and what to report back.',
			reads: [], writes: [],
			guard: 'The brief says what needs my yes. An agent never widens its own scope.' },
		{ n: 2, short: 'Dispatch', who: 'Root session',
			title: 'Root picks it up and dispatches',
			body: 'The root session reads its state and inbox, picks the domain, and starts that domain\'s agent in its own terminal with the brief. It logs the dispatch.',
			reads: ['rstate', 'rinbox'], writes: ['rjournal'],
			guard: 'One agent per domain at a time. Root does not do domain work itself.' },
		{ n: 3, short: 'Handshake', who: 'Domain agent',
			title: 'Handshake: open the session',
			body: 'The domain agent reads its rules file and checks the hash against the pinned value, reads STATE.json and the project status, runs a drift check on its domain, and only then takes the lock.',
			reads: ['context', 'dstate', 'status', 'baseline', 'driftps'], writes: ['lock'],
			guard: 'If the rules hash is wrong, drift is found, or a lock already exists, the agent stops and reports to root instead of working.' },
		{ n: 4, short: 'Work', who: 'Domain agent',
			title: 'Do the work, inside the domain',
			body: 'The agent edits only inside its own domain. Anything it generates goes in the manifest. A change it wants to the rules goes in a proposal file, not the rules file.',
			reads: ['context'], writes: ['manifest', 'projects'],
			guard: 'No push, publish, send or payment. Those are staged and wait for my yes.' },
		{ n: 5, short: 'Record', who: 'Domain agent',
			title: 'Record and close',
			body: 'The close checklist: append a journal entry, update STATE.json and its "next" field, update the project status and manifest, leave a summary in the root inbox, then release the lock.',
			reads: [], writes: ['djournal', 'dstate', 'status', 'manifest', 'rinbox', 'lock'],
			guard: 'Work that is not in the journal counts as drift at the next check.' },
		{ n: 6, short: 'Review', who: 'Root + me',
			title: 'Root reviews, I decide',
			body: 'Root reconciles the inbox, looks for stale locks and archives them, and moves anything that needs a decision into its own STATE.json "next" list. I answer those in a session.',
			reads: ['rinbox', 'dstate', 'lock'], writes: ['rstate', 'rjournal', 'darchive'],
			guard: 'Human gate: nothing leaves the workspace until I say yes.' },
		{ n: 7, short: 'Baseline', who: 'Engine, run by root',
			title: 'Refresh baselines, sync the dashboard',
			body: 'Root refreshes the baselines from the inside out (project, domain, root), runs one final check at the top to confirm no drift is left, and syncs the dashboard.',
			reads: ['driftps', 'djournal'], writes: ['baseline', 'dash'],
			guard: 'A baseline is only refreshed after the changes behind it were reviewed.' }
	];

	// Access per role: w = writes, p = proposes only, r = reads, x = must not touch.
	var ROLES = [
		{ id: 'me', label: 'Me', note: 'I own the rules and every decision that leaves the workspace. I mostly read; my writing is answering the "next" list and approving rule changes.' },
		{ id: 'root', label: 'Root session', note: 'Root coordinates. It writes only root files, reconciles the inbox, archives stale locks and refreshes baselines after review. It does not do domain work.' },
		{ id: 'domain', label: 'Domain agent', note: 'A domain agent writes freely inside its own domain, appends to its journal and the root inbox, and can only propose rule changes.' },
		{ id: 'engine', label: 'Engine scripts', note: 'The scripts never decide anything. They hash, compare and render, and they only write baselines and the dashboard.' }
	];

	var GOV = [
		{ file: 'CLAUDE.md (rules)', q: 'What are the rules here?',
			me: ['w', 'Approves every change'], root: ['p', 'Re-pins the hash after I approve'], domain: ['p', 'Proposal file only'], engine: ['r', 'Checks the pinned hash'] },
		{ file: 'STATE.json', q: 'Where are we, and what is next?',
			me: ['r', 'Answers the "next" list'], root: ['w', 'Root state; reads domain states'], domain: ['w', 'Own domain only'], engine: ['r', 'Feeds the dashboard'] },
		{ file: 'JOURNAL.md', q: 'What happened, and which session did it?',
			me: ['r', ''], root: ['w', 'Append only'], domain: ['w', 'Append only, own domain'], engine: ['r', 'Matches changes to sessions'] },
		{ file: 'PROJECT_STATUS.md', q: 'Where does the project stand, in plain words?',
			me: ['r', ''], root: ['r', ''], domain: ['w', 'Own domain'], engine: ['x', ''] },
		{ file: 'INBOX.md', q: 'What do domains need from root or from me?',
			me: ['r', ''], root: ['w', 'Marks entries reconciled'], domain: ['w', 'Appends a message'], engine: ['r', 'Counts open entries'] },
		{ file: '.session_lock', q: 'Who is working here right now?',
			me: ['r', ''], root: ['w', 'Archives stale locks'], domain: ['w', 'Takes and releases its own'], engine: ['x', ''] },
		{ file: '_manifest.md', q: 'Which files were generated, and by what?',
			me: ['r', ''], root: ['r', ''], domain: ['w', 'Own domain'], engine: ['r', ''] },
		{ file: '.drift_baseline', q: 'What did this folder look like when last reviewed?',
			me: ['r', ''], root: ['w', 'Refreshes after review'], domain: ['r', 'Runs the check, never refreshes'], engine: ['w', 'Computes the hashes'] },
		{ file: 'dashboard', q: 'What is the state of everything, at a glance?',
			me: ['r', ''], root: ['r', 'Runs the sync'], domain: ['x', ''], engine: ['w', 'Generated'] }
	];

	var ACCESS_LABEL = { w: 'Writes', p: 'Proposes', r: 'Reads', x: 'No access' };

	// ---- Drift model (pure, testable) ----------------------------------------------------
	function hash(text) {
		// FNV-1a, 32-bit, shown as 8 hex characters. Stands in for SHA-256 in the demo.
		var h = 0x811c9dc5;
		for (var i = 0; i < text.length; i++) {
			h ^= text.charCodeAt(i);
			h = Math.imul(h, 0x01000193) >>> 0;
		}
		return ('0000000' + h.toString(16)).slice(-8);
	}

	function initialFiles() {
		return {
			'CLAUDE.md': 'rules v3',
			'STATE.json': '{"next":["draft section 2"]}',
			'JOURNAL.md': 'session 41: outline',
			'drafts/section2.md': 'outline only',
			'scripts/score.py': 'def score(): pass',
			'notes/old_ideas.md': 'parked ideas'
		};
	}

	function snapshot(files) {
		var out = {};
		Object.keys(files).forEach(function (k) { out[k] = hash(files[k]); });
		return out;
	}

	function diff(baseline, files, ledger) {
		var now = snapshot(files);
		var changes = [];
		Object.keys(now).forEach(function (k) {
			if (!(k in baseline)) changes.push({ file: k, kind: 'added' });
			else if (baseline[k] !== now[k]) changes.push({ file: k, kind: 'modified' });
		});
		Object.keys(baseline).forEach(function (k) {
			if (!(k in now)) changes.push({ file: k, kind: 'removed' });
		});
		changes.forEach(function (c) {
			c.recorded = ledger.some(function (l) { return l.file === c.file; });
			c.pinned = c.file === 'CLAUDE.md';
		});
		changes.sort(function (a, b) { return a.file < b.file ? -1 : 1; });
		return changes;
	}

	var api = { TREE: TREE, STEPS: STEPS, ROLES: ROLES, GOV: GOV, hash: hash, initialFiles: initialFiles, snapshot: snapshot, diff: diff };
	if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
	if (typeof document === 'undefined') { return; }

	// ---- Browser wiring --------------------------------------------------------------------
	function el(tag, attrs, children) {
		var e = document.createElement(tag);
		if (attrs) Object.keys(attrs).forEach(function (k) {
			if (k === 'text') e.textContent = attrs[k];
			else if (k === 'cls') e.className = attrs[k];
			else e.setAttribute(k, attrs[k]);
		});
		(children || []).forEach(function (c) { if (c) e.appendChild(c); });
		return e;
	}

	var index = {};
	(function walk(node, path) {
		node.path = path + node.name;
		index[node.id] = node;
		(node.children || []).forEach(function (c) { walk(c, node.path); });
	})(TREE, '');

	// Skeleton tree
	var treeEl = document.getElementById('tree');
	var treeDetail = document.getElementById('tree-detail');
	var nodeButtons = {};

	function renderTree(node) {
		var btn = el('button', { type: 'button', cls: 'node' + (node.dir ? ' dir' : ''), 'aria-pressed': 'false', 'data-id': node.id }, [
			el('span', { cls: 'ico', 'aria-hidden': 'true', text: node.dir ? '▸' : '·' }),
			el('span', { text: node.name }),
			node.status === 'proposal' ? el('span', { cls: 'hint', text: 'proposal' }) : (node.pinned ? el('span', { cls: 'hint', text: 'pinned' }) : null)
		]);
		btn.addEventListener('click', function () { selectNode(node.id); });
		nodeButtons[node.id] = btn;
		var li = el('li', null, [btn]);
		if (node.children && node.open) {
			li.appendChild(el('ul', null, node.children.map(renderTree)));
		}
		return li;
	}

	function selectNode(id, flash) {
		var n = index[id];
		if (!n) return;
		Object.keys(nodeButtons).forEach(function (k) { nodeButtons[k].setAttribute('aria-pressed', k === id ? 'true' : 'false'); });
		treeDetail.innerHTML = '';
		treeDetail.appendChild(el('h3', { text: n.title }));
		treeDetail.appendChild(el('p', { cls: 'path', text: n.path }));
		treeDetail.appendChild(el('span', { cls: 'badge ' + (n.status === 'proposal' ? 'proposal' : 'live'), text: n.status === 'proposal' ? 'Proposal' : 'Running today' }));
		treeDetail.appendChild(el('p', { text: n.what, style: 'margin-top:10px' }));
		var dl = el('dl');
		[['Written by', n.writer], ['Read by', n.reader], ['When', n.when]].forEach(function (pair) {
			dl.appendChild(el('dt', { text: pair[0] }));
			dl.appendChild(el('dd', { text: pair[1] }));
		});
		treeDetail.appendChild(dl);
		var used = STEPS.filter(function (s) { return s.reads.concat(s.writes).indexOf(id) !== -1; });
		if (used.length) {
			treeDetail.appendChild(el('dt', { cls: 'tag', text: 'Used in session steps', style: 'margin-top:12px' }));
			treeDetail.appendChild(el('div', { cls: 'chips' }, used.map(function (s) {
				var c = el('button', { type: 'button', cls: 'chip', text: s.n + '. ' + s.short });
				c.addEventListener('click', function () { selectStep(s.n - 1); document.getElementById('lifecycle').scrollIntoView(); });
				return c;
			})));
		}
		if (flash) {
			var b = nodeButtons[id];
			b.classList.add('flash');
			setTimeout(function () { b.classList.remove('flash'); }, 900);
		}
	}

	treeEl.appendChild(el('ul', null, [renderTree(TREE)]));
	selectNode('context');

	// Lifecycle
	var flowEl = document.getElementById('flow');
	var flowDetail = document.getElementById('flow-detail');
	var stepButtons = [];
	var current = 0;

	STEPS.forEach(function (s, i) {
		var b = el('button', { type: 'button', cls: 'step', 'aria-pressed': 'false' }, [
			el('span', { cls: 'n', text: String(s.n) }),
			el('span', { text: s.short }),
			el('span', { cls: 'who', text: s.who })
		]);
		b.addEventListener('click', function () { selectStep(i); });
		stepButtons.push(b);
		flowEl.appendChild(el('li', null, [b]));
	});

	function fileChips(ids) {
		if (!ids.length) return el('span', { cls: 'muted', text: 'Nothing in the workspace yet' });
		return el('div', { cls: 'chips' }, ids.map(function (id) {
			var n = index[id];
			var c = el('button', { type: 'button', cls: 'chip', text: n.name, title: 'Show ' + n.name + ' in the skeleton' });
			c.addEventListener('click', function () {
				selectNode(id, true);
				document.getElementById('skeleton').scrollIntoView();
			});
			return c;
		}));
	}

	function selectStep(i) {
		current = Math.max(0, Math.min(STEPS.length - 1, i));
		var s = STEPS[current];
		stepButtons.forEach(function (b, j) {
			b.setAttribute('aria-pressed', j === current ? 'true' : 'false');
			b.classList.toggle('done', j < current);
		});
		flowDetail.innerHTML = '';
		flowDetail.appendChild(el('span', { cls: 'tag', text: 'Step ' + s.n + ' of ' + STEPS.length + ' · ' + s.who }));
		flowDetail.appendChild(el('h3', { text: s.title }));
		flowDetail.appendChild(el('p', { text: s.body }));
		var dl = el('dl');
		dl.appendChild(el('dt', { text: 'Reads' }));
		dl.appendChild(el('dd', null, [fileChips(s.reads)]));
		dl.appendChild(el('dt', { text: 'Writes' }));
		dl.appendChild(el('dd', null, [fileChips(s.writes)]));
		flowDetail.appendChild(dl);
		flowDetail.appendChild(el('div', { cls: 'guard' }, [el('span', { cls: 'tag', text: 'Guard' }), el('span', { text: s.guard })]));
		document.getElementById('flow-prev').disabled = current === 0;
		document.getElementById('flow-next').textContent = current === STEPS.length - 1 ? 'Start over' : 'Next step';
	}
	document.getElementById('flow-prev').addEventListener('click', function () { selectStep(current - 1); });
	document.getElementById('flow-next').addEventListener('click', function () { selectStep(current === STEPS.length - 1 ? 0 : current + 1); });
	selectStep(0);

	// Governance
	var rolesEl = document.getElementById('roles');
	var govBody = document.querySelector('#gov-table tbody');
	var roleButtons = {};
	ROLES.forEach(function (r) {
		var b = el('button', { type: 'button', cls: 'role', 'aria-pressed': 'false', text: r.label });
		b.addEventListener('click', function () { selectRole(r.id); });
		roleButtons[r.id] = b;
		rolesEl.appendChild(b);
	});
	function selectRole(id) {
		var role = ROLES.filter(function (r) { return r.id === id; })[0];
		Object.keys(roleButtons).forEach(function (k) { roleButtons[k].setAttribute('aria-pressed', k === id ? 'true' : 'false'); });
		document.getElementById('gov-role-head').textContent = role.label + ' can';
		govBody.innerHTML = '';
		GOV.forEach(function (g) {
			var a = g[id];
			var cell = el('td', null, [el('span', { cls: 'acc ' + a[0], text: ACCESS_LABEL[a[0]] })]);
			if (a[1]) cell.appendChild(el('span', { cls: 'acc-why', text: a[1] }));
			govBody.appendChild(el('tr', null, [el('td', { text: g.file }), el('td', { text: g.q }), cell]));
		});
		document.getElementById('role-note').textContent = role.note;
	}
	selectRole('domain');

	// Drift simulator
	var files, baseline, ledger, lastReport, counter;
	var filesEl = document.getElementById('sim-files');
	var ledgerEl = document.getElementById('sim-ledger');
	var reportEl = document.getElementById('sim-report');
	var refreshBtn = document.getElementById('btn-refresh');

	function reset() {
		files = initialFiles();
		baseline = snapshot(files);
		ledger = [];
		lastReport = null;
		counter = 0;
		refreshBtn.disabled = true;
		reportEl.innerHTML = '';
		reportEl.appendChild(el('span', { cls: 'row muted', text: 'Baseline saved at the last reviewed close. Make a change, then run the check.' }));
		renderSim();
	}

	function renderSim() {
		var now = snapshot(files);
		filesEl.innerHTML = '';
		Object.keys(files).sort().forEach(function (k) {
			var changed = baseline[k] !== now[k];
			filesEl.appendChild(el('li', { cls: (changed ? 'changed' : '') + (k === 'CLAUDE.md' ? ' pinned' : '') }, [
				el('span', { text: k }), el('span', { cls: 'h', text: now[k] })
			]));
		});
		ledgerEl.innerHTML = '';
		if (!ledger.length) ledgerEl.appendChild(el('li', { cls: 'empty', text: 'No entries since the baseline' }));
		ledger.forEach(function (l) { ledgerEl.appendChild(el('li', { text: l.text })); });
	}

	function act(kind) {
		counter += 1;
		if (kind === 'logged') {
			files['drafts/section2.md'] = 'draft v' + counter;
			ledger.push({ file: 'drafts/section2.md', text: 'd01: edited drafts/section2.md (draft v' + counter + ')' });
		} else if (kind === 'unlogged') {
			files['scripts/score.py'] = 'def score(): return ' + counter;
		} else if (kind === 'added') {
			files['tmp_export_' + counter + '.csv'] = 'rows ' + counter;
		} else if (kind === 'removed') {
			var victim = Object.keys(files).filter(function (k) { return k.indexOf('notes/') === 0; })[0] || Object.keys(files).filter(function (k) { return k.indexOf('tmp_export') === 0; })[0];
			if (victim) delete files[victim];
		} else if (kind === 'pinned') {
			files['CLAUDE.md'] = 'rules v3 + edit ' + counter;
		} else if (kind === 'check') {
			return runCheck();
		} else if (kind === 'refresh') {
			return refresh();
		} else if (kind === 'reset') {
			return reset();
		}
		lastReport = null;
		refreshBtn.disabled = true;
		renderSim();
	}

	function runCheck() {
		var changes = diff(baseline, files, ledger);
		reportEl.innerHTML = '';
		lastReport = changes;
		if (!changes.length) {
			reportEl.appendChild(el('span', { cls: 'row ok', text: 'No drift. The workspace matches the baseline.' }));
			refreshBtn.disabled = true;
			return;
		}
		var untracked = 0;
		changes.forEach(function (c) {
			var label = c.kind.toUpperCase() + '  ' + c.file + '  ';
			var cls, note;
			if (c.pinned) { cls = 'warn'; note = 'pinned rules file changed: needs my review'; untracked += 1; }
			else if (c.recorded) { cls = 'ok'; note = 'recorded by a session'; }
			else { cls = 'bad'; note = 'UNTRACKED by any agent session'; untracked += 1; }
			reportEl.appendChild(el('span', { cls: 'row ' + cls, text: label + '→ ' + note }));
		});
		reportEl.appendChild(el('span', { cls: 'row muted', text: changes.length + ' change(s), ' + untracked + ' need review before the baseline can be refreshed.' }));
		refreshBtn.disabled = false;
	}

	function refresh() {
		if (!lastReport) return;
		baseline = snapshot(files);
		var n = lastReport.length;
		ledger = [];
		lastReport = null;
		refreshBtn.disabled = true;
		reportEl.innerHTML = '';
		reportEl.appendChild(el('span', { cls: 'row ok', text: 'Reviewed ' + n + ' change(s). Baseline refreshed and logged in the root journal.' }));
		renderSim();
	}

	document.querySelectorAll('.sim-actions [data-act]').forEach(function (b) {
		b.addEventListener('click', function () { act(b.getAttribute('data-act')); });
	});
	reset();
})(this);
