/* architecture.html: interactive HAMS explainer. Vanilla JS, no dependencies.
   Data first (also exported for tests/architecture.test.mjs), then the browser wiring. */
(function (root) {
	'use strict';

	// ---- Data -----------------------------------------------------------------------------
	// status: 'live' = running on my PC today, 'proposal' = being packaged or still an idea.
	var TREE = {
		id: 'root', name: 'workspace/', dir: true, open: true, status: 'live',
		title: 'Workspace root',
		what: 'One folder for everything. The root session works here and is the only one that looks across domains. It coordinates; it does not do domain work.',
		writer: 'Root session', reader: 'Everyone', when: 'Always present',
		children: [
			{ id: 'rules', name: 'Main Rules.md', status: 'live', title: 'Shared rules',
				what: 'The single source of truth for how agents behave here: plan first, stage changes, record the session, ask before anything leaves the workspace. Files such as CLAUDE.md and GEMINI.md only point an agent to it.',
				writer: 'Root, with my approval', reader: 'Every agent at open', when: 'Rarely, as a new version' },
			{ id: 'system', name: '_SYSTEM/DEV/', dir: true, open: true, status: 'live',
				title: 'Engine',
				what: 'The scripts that do the checking and syncing. Agents run them. A change to one is staged, tested against the governance test suite, and goes in only with my approval.',
				writer: 'Root, with my approval', reader: 'Every agent', when: 'When a change is approved',
				children: [
					{ id: 'driftps', name: 'check_drift_baseline.ps1', status: 'live', title: 'Drift check script',
						what: 'Lists every file under a folder with its last-modified time and compares that with the folder\'s saved baseline. It reports files added, modified and removed. It does not read file contents or journals, so it says what changed and never why.',
						writer: 'Root, with my approval', reader: 'Every agent', when: 'Check at open, refresh at close' },
					{ id: 'auditps', name: 'audit_directives.ps1', status: 'live', title: 'Sentinel Scan',
						what: 'Hashes each domain\'s rules file with SHA-256 and compares it with the pinned value, so an edited, missing or renamed rules file raises an alert. It also checks that each governed folder has its four files.',
						writer: 'Root, with my approval', reader: 'Root session', when: 'When a root session opens' },
					{ id: 'syncps', name: 'sync_dashboard.ps1', status: 'live', title: 'Dashboard sync',
						what: 'Reads the state files, status files and inbox and rebuilds the dashboard data, including which inbox entries are still open.',
						writer: 'Root, with my approval', reader: 'Root session', when: 'After records change' },
					{ id: 'templates', name: 'domain template', dir: true, status: 'proposal', title: 'Domain template',
						what: 'The empty set of governance files a new domain starts with. Packaging this with the engine is what turns my workspace into a reusable skeleton that installs on a fresh machine.',
						writer: 'Root, with my approval', reader: 'Installer', when: 'When a domain is created' }
				] },
			{ id: 'rstate', name: 'STATE.json', status: 'live', title: 'Root state',
				what: 'Where the whole workspace stands. Its "next" field holds the decisions waiting for me. For any single project the domain\'s own state file wins if the two disagree.',
				writer: 'Root session', reader: 'Me, dashboard sync', when: 'Every root close' },
			{ id: 'rinbox', name: 'INBOX.md', status: 'live', title: 'Shared inbox',
				what: 'Notes to root, to me or to a domain. Every session checks it at open. A note is information, not an instruction: an agent shows it to me and acts only when I say so. The addressee closes it by adding where it went; entries are never deleted.',
				writer: 'Me and any agent (append)', reader: 'Every session at open', when: 'Milestones, reminders, outside decisions' },
			{ id: 'rjournal', name: 'JOURNAL.md', status: 'live', title: 'Root journal',
				what: 'Append-only log of what root sessions did: briefs sent, reviews, approvals carried out.',
				writer: 'Root session (append only)', reader: 'Me, later sessions', when: 'Every root close' },
			{ id: 'dash', name: 'dashboard.html', status: 'live', title: 'Dashboard',
				what: 'One view of all domains: status, what waits on me, open inbox entries. The data behind it is generated, never typed in.',
				writer: 'Dashboard sync', reader: 'Me', when: 'After each sync' },
			{ id: 'd01', name: '01_Research/', dir: true, open: true, status: 'live', title: 'A domain (example: research)',
				what: 'Each numbered folder is a domain with its own agent role and its own copy of the governance files. The agent works only inside its domain. The files below are the same in every domain.',
				writer: 'Its domain agent', reader: 'Root session', when: 'Always present',
				children: [
					{ id: 'context', name: '.context.md', status: 'live', pinned: true, title: 'Role and rules file (hash-pinned)',
						what: 'The domain\'s role, focus, limits and local rules. Its SHA-256 hash is pinned, so an edit shows up in the next Sentinel Scan. Agents write changes to a proposed_ copy; after I approve, the file is replaced and root pins the new hash.',
						writer: 'Agents propose, I approve', reader: 'Domain agent at every open', when: 'Rarely' },
					{ id: 'dstate', name: 'STATE.json', status: 'live', title: 'Domain state',
						what: 'Machine-readable status: phase, health, last action, blockers, and the "next" field the following session starts from. Agents patch single fields and never rewrite the file.',
						writer: 'Domain agent (patch only)', reader: 'Root, dashboard sync', when: 'Every close' },
					{ id: 'djournal', name: 'JOURNAL.md', status: 'live', title: 'Domain journal',
						what: 'Append-only record of every session: what changed, what was tested, what is left. When the drift check finds a change, this is where a person or an agent looks for the reason.',
						writer: 'Domain agent (append only)', reader: 'Root, later sessions, me', when: 'Every close' },
					{ id: 'status', name: 'PROJECT_STATUS.md', status: 'live', title: 'Project status',
						what: 'The plain-English version of the state file: where the work is and what is next, written for a person.',
						writer: 'Domain agent', reader: 'Me, root, dashboard sync', when: 'Every close' },
					{ id: 'staged', name: 'proposed_* / patch_*', status: 'live', title: 'Staged changes',
						what: 'Agents do not overwrite active files without my approval. They write the new version next to the old one under one of these prefixes, and I review it before it is merged.',
						writer: 'Domain agent', reader: 'Me', when: 'Before a change to an active file' },
					{ id: 'lock', name: '.session_lock', status: 'live', title: 'Session lock',
						what: 'Written before a session changes its first file, with the start time, the agent and the task. Deleted as the very last step of the close. If a new session finds one, the last session did not finish: the agent asks me what happened before it writes anything.',
						writer: 'Domain agent (take and clear)', reader: 'Every agent at open', when: 'First change to end of close' },
					{ id: 'baseline', name: '.manifest_baseline.json', status: 'live', title: 'Drift baseline',
						what: 'Every file in the folder and its last-modified time, as of the last clean close. The drift check compares against it. Only the script writes it.',
						writer: 'Drift script, run by the closing session', reader: 'Drift script', when: 'Refreshed at every close' },
					{ id: 'projects', name: '<project>/', dir: true, status: 'live', title: 'Nested project',
						what: 'A big project inside a domain can carry its own rules, state, journal, lock and baseline. An agent opened there follows that folder\'s files.',
						writer: 'Domain agent', reader: 'Root', when: 'As needed' },
					{ id: 'darchive', name: '_archive/', dir: true, status: 'live', title: 'Archive',
						what: 'Where replaced files and finished proposals go, in dated folders. Archiving is the default. Deleting needs my approval.',
						writer: 'Domain agent or root', reader: 'Me', when: 'During cleanups' }
				] },
			{ id: 'others', name: '0N_<domain>/', dir: true, status: 'live', title: 'The other domains',
				what: 'Projects, GitHub repositories and the rest follow the same pattern: same governance files, a different role, its own agent.', writer: 'Its domain agent', reader: 'Root session', when: 'Always present' }
		]
	};

	var STEPS = [
		{ n: 1, short: 'Brief', who: 'Me + root',
			title: 'Start from a brief',
			body: 'I open a domain myself, or root writes a short brief for it: the domain, where it stands, what to do, and what needs my yes.',
			reads: ['rstate', 'rinbox'], writes: ['rjournal'],
			guard: 'Root hands work over. It does not do domain work itself.' },
		{ n: 2, short: 'Handshake', who: 'Domain agent',
			title: 'Handshake: load and check',
			body: 'The agent reads its role file, its state file and the shared rules. Then it runs the drift check, looks for a leftover lock and checks the inbox. It opens with a status block that shows all of this.',
			reads: ['context', 'dstate', 'rules', 'driftps', 'baseline', 'lock', 'rinbox'], writes: [],
			guard: 'Unexplained drift or a leftover lock is shown to me with a question. The agent does not guess the reason.' },
		{ n: 3, short: 'Plan', who: 'Domain agent + me',
			title: 'Plan first, then my approval',
			body: 'The agent states what it will do, with benefits, drawbacks, cost and security impact. I approve, change or stop it.',
			reads: ['rules', 'dstate'], writes: [],
			guard: 'Nothing is written or changed before I approve.' },
		{ n: 4, short: 'Work', who: 'Domain agent',
			title: 'Take the lock and do the work',
			body: 'The agent writes the lock before its first change and works only inside its own domain. Changes to active files are staged as proposed_ or patch_ copies, or on a local git branch.',
			reads: ['context'], writes: ['lock', 'staged', 'projects'],
			guard: 'No push, publish, send or payment without my yes in the session.' },
		{ n: 5, short: 'Record', who: 'Domain agent',
			title: 'Write it down',
			body: 'The agent patches the state file, adds one journal entry and updates the project status. If something root tracks was finished or moved, it also leaves a note for root in the inbox.',
			reads: [], writes: ['dstate', 'djournal', 'status', 'rinbox'],
			guard: 'Journals are append-only. Earlier entries are never edited.' },
		{ n: 6, short: 'Close', who: 'Domain agent',
			title: 'Refresh the baseline, clear the lock',
			body: 'The agent refreshes the baseline of every folder it touched, so its own explained changes do not show as drift next time. Clearing the lock comes last, which is what makes an interrupted session visible.',
			reads: ['driftps'], writes: ['baseline', 'lock'],
			guard: 'If drift was found and nobody explained it, the baseline is not refreshed and the flag stays up.' },
		{ n: 7, short: 'Review', who: 'Root + me',
			title: 'Root reviews, I decide',
			body: 'Root folds the notes addressed to it into its own state, closes them, checks its copy of deadlines against the domains, and syncs the dashboard. What is waiting for me is in its "next" field.',
			reads: ['rinbox', 'dstate', 'syncps', 'auditps'], writes: ['rstate', 'rjournal', 'rinbox', 'dash'],
			guard: 'Human gate: nothing leaves the workspace until I say yes.' }
	];

	// Access per role: w = writes, p = proposes only, r = reads, x = not used.
	var ROLES = [
		{ id: 'me', label: 'Me', note: 'I approve plans, rule changes and everything that leaves the workspace. I mostly read; my writing is answers and inbox notes.' },
		{ id: 'root', label: 'Root session', note: 'Root coordinates. It keeps the root files, closes the inbox notes addressed to it and pins rule hashes I approved. It does not do domain work.' },
		{ id: 'domain', label: 'Domain agent', note: 'After I approve its plan, a domain agent works inside its own domain, keeps that domain\'s records and closes its own session. It can only propose rule changes.' },
		{ id: 'engine', label: 'Engine scripts', note: 'The scripts decide nothing. They list, compare and render. They write only baselines, pinned hashes and dashboard data.' }
	];

	var GOV = [
		{ file: 'Main Rules.md', q: 'How does every agent behave?',
			me: ['w', 'Approves every change'], root: ['p', 'Merges after I approve'], domain: ['r', 'At every open'], engine: ['x', ''] },
		{ file: '.context.md', q: 'What is this domain\'s role, and its limits?',
			me: ['w', 'Approves every change'], root: ['p', 'Pins the new hash after I approve'], domain: ['p', 'proposed_ copy only'], engine: ['r', 'Compares it with the pinned hash'] },
		{ file: 'STATE.json', q: 'Where are we, and what is next?',
			me: ['r', 'Answers the "next" field'], root: ['w', 'Root state; reads domain states'], domain: ['w', 'Own domain, patch only'], engine: ['r', 'Feeds the dashboard'] },
		{ file: 'JOURNAL.md', q: 'What happened, and which session did it?',
			me: ['r', ''], root: ['w', 'Root journal, append only'], domain: ['w', 'Own domain, append only'], engine: ['r', 'Checks that it exists, not what it says'] },
		{ file: 'PROJECT_STATUS.md', q: 'Where does the work stand, in plain words?',
			me: ['r', ''], root: ['r', ''], domain: ['w', 'Own domain, every close'], engine: ['r', 'Feeds the dashboard'] },
		{ file: 'INBOX.md', q: 'What should root, a domain or I know?',
			me: ['w', 'Adds notes'], root: ['w', 'Adds notes, closes its own'], domain: ['w', 'Adds notes, closes its own'], engine: ['r', 'Lists open entries'] },
		{ file: '.session_lock', q: 'Did the last session here finish?',
			me: ['r', 'Explains a leftover one'], root: ['w', 'Its own'], domain: ['w', 'Its own'], engine: ['r', 'Can report it, never clears it'] },
		{ file: '.manifest_baseline.json', q: 'What did this folder look like at the last clean close?',
			me: ['r', ''], root: ['w', 'Through the script, for folders it touched'], domain: ['w', 'Through the script, for folders it touched'], engine: ['w', 'Records files and times'] },
		{ file: 'dashboard data', q: 'What is the state of everything, at a glance?',
			me: ['r', ''], root: ['r', 'Runs the sync'], domain: ['x', ''], engine: ['w', 'Generated'] }
	];

	var ACCESS_LABEL = { w: 'Writes', p: 'Proposes', r: 'Reads', x: 'Not used' };

	// ---- Drift model (pure, testable) ----------------------------------------------------
	// Like the real script: a file is a path and a last-modified time. Contents are never read.
	var RULES_FILE = '.context.md';

	function clock(minutes) {
		var h = Math.floor(minutes / 60) % 24, m = minutes % 60;
		return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
	}

	function initialFiles() {
		return { '.context.md': 485, 'STATE.json': 552, 'JOURNAL.md': 552, 'drafts/section2.md': 547, 'scripts/score.py': 530, 'notes/old_ideas.md': 498 };
	}

	function snapshot(files) {
		var out = {};
		Object.keys(files).forEach(function (k) { out[k] = files[k]; });
		return out;
	}

	function diff(baseline, files) {
		var changes = [];
		Object.keys(files).forEach(function (k) {
			if (!(k in baseline)) changes.push({ file: k, kind: 'added' });
			else if (baseline[k] !== files[k]) changes.push({ file: k, kind: 'modified' });
		});
		Object.keys(baseline).forEach(function (k) {
			if (!(k in files)) changes.push({ file: k, kind: 'removed' });
		});
		changes.sort(function (a, b) { return a.file < b.file ? -1 : 1; });
		return changes;
	}

	// A session edits a draft, writes its records and closes. It refreshes the baseline only if
	// there was no unexplained drift when it opened. Changes files; returns the baseline to keep.
	function closeSession(baseline, files, time) {
		var clean = diff(baseline, files).length === 0;
		files['drafts/section2.md'] = time;
		files['STATE.json'] = time + 1;
		files['JOURNAL.md'] = time + 1;
		return { refreshed: clean, baseline: clean ? snapshot(files) : baseline };
	}

	var api = { TREE: TREE, STEPS: STEPS, ROLES: ROLES, GOV: GOV, clock: clock, initialFiles: initialFiles, snapshot: snapshot, diff: diff, closeSession: closeSession };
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
		if (!ids.length) return el('span', { cls: 'muted', text: 'Nothing' });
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
	var files, baseline, journal, lastReport, now, added;
	var filesEl = document.getElementById('sim-files');
	var ledgerEl = document.getElementById('sim-ledger');
	var reportEl = document.getElementById('sim-report');
	var refreshBtn = document.getElementById('btn-refresh');

	function say(cls, text) { reportEl.appendChild(el('span', { cls: 'row ' + cls, text: text })); }

	function reset() {
		files = initialFiles();
		baseline = snapshot(files);
		journal = [];
		lastReport = null;
		now = 600;
		added = 0;
		refreshBtn.disabled = true;
		reportEl.innerHTML = '';
		say('muted', 'Baseline saved at the last clean close. Make a change, then run the check.');
		renderSim();
	}

	function renderSim() {
		filesEl.innerHTML = '';
		Object.keys(files).sort().forEach(function (k) {
			filesEl.appendChild(el('li', { cls: (baseline[k] !== files[k] ? 'changed' : '') + (k === RULES_FILE ? ' pinned' : '') }, [
				el('span', { text: k }), el('span', { cls: 'h', text: clock(files[k]) })
			]));
		});
		ledgerEl.innerHTML = '';
		if (!journal.length) ledgerEl.appendChild(el('li', { cls: 'empty', text: 'No new entries' }));
		journal.forEach(function (t) { ledgerEl.appendChild(el('li', { text: t })); });
	}

	function act(kind) {
		if (kind === 'check') return runCheck();
		if (kind === 'refresh') return refresh();
		if (kind === 'reset') return reset();
		now += 7;
		reportEl.innerHTML = '';
		say('muted', 'Something changed. Run the check to see what it finds.');
		if (kind === 'session') {
			var s = closeSession(baseline, files, now);
			baseline = s.baseline;
			journal.push(clock(now + 1) + ' edited drafts/section2.md');
			reportEl.innerHTML = '';
			if (s.refreshed) say('ok', 'Session closed: journal written, baseline refreshed.');
			else say('warn', 'Session closed, but it found drift nobody has explained. The baseline was not refreshed, so its own files show up too.');
		} else if (kind === 'edit') {
			files['scripts/score.py'] = now;
		} else if (kind === 'added') {
			added += 1;
			files['export_' + added + '.csv'] = now;
		} else if (kind === 'removed') {
			var victim = Object.keys(files).filter(function (k) { return /^(notes\/|export_)/.test(k); })[0];
			if (victim) delete files[victim];
			else { reportEl.innerHTML = ''; say('muted', 'No spare file left to delete in this demo.'); }
		} else if (kind === 'rules') {
			files[RULES_FILE] = now;
		}
		lastReport = null;
		refreshBtn.disabled = true;
		renderSim();
	}

	function runCheck() {
		var changes = diff(baseline, files);
		reportEl.innerHTML = '';
		lastReport = changes;
		refreshBtn.disabled = !changes.length;
		if (!changes.length) {
			say('ok', 'No drift detected.');
			return;
		}
		changes.forEach(function (c) { say(c.kind === 'removed' ? 'bad' : 'warn', c.kind.toUpperCase() + '  ' + c.file); });
		say('muted', changes.length + ' change(s) since the baseline. The script can\'t say who or why, so the agent lists them and asks me.');
		if (changes.some(function (c) { return c.file === RULES_FILE; })) {
			say('warn', 'The rules file is also hash-pinned: the next Sentinel Scan at root raises its own alert.');
		}
	}

	function refresh() {
		if (!lastReport) return;
		var n = lastReport.length;
		baseline = snapshot(files);
		now += 1;
		journal.push(clock(now) + ' ' + n + ' change(s) explained');
		lastReport = null;
		refreshBtn.disabled = true;
		reportEl.innerHTML = '';
		say('ok', n + ' change(s) explained and written down. Baseline refreshed.');
		renderSim();
	}

	document.querySelectorAll('.sim-actions [data-act]').forEach(function (b) {
		b.addEventListener('click', function () { act(b.getAttribute('data-act')); });
	});
	reset();
})(this);
