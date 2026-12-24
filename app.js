/* ==========================================================================
   OrbitHub — interface controller
   Rendering, scan flow, report tabs, dialogs, and motion.
   ========================================================================== */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const state = {
    demo: null,
    report: null,
    signal: 'docs',
    scanning: false,
    scan: null,
    currentFix: null,
    toastTimer: null,
    menuTimer: null,
  };

  const SIGNAL_COPY = {
    docs: {
      title: 'Can a stranger understand this repo?',
      note: 'Documentation is the first trust signal. OrbitHub reads the README, license, setup path, and contribution guidance, then shows exactly what is missing.',
    },
    activity: {
      title: 'Is the project still moving?',
      note: 'Activity is read from the last 12 weeks of commits and the last push date. Consistency matters more than a single burst of work.',
    },
    risk: {
      title: 'What could hurt trust or safety?',
      note: 'Risk looks at licensing, ignore rules, a security reporting path, archived state, and obvious secret patterns in public text.',
    },
    community: {
      title: 'Who else can find and use it?',
      note: 'Community reads the description, topics, homepage, contribution path, license, and whether a release gives the work a stable reference point.',
    },
  };

  const XRAY_SEVERITY = { critical: 'high', high: 'high', medium: 'med', low: 'low' };
  const XRAY_TITLES = {
    'no-readme': 'README.md is missing',
    'no-license': 'License file is missing',
    'big-file': 'Large file in the repository',
    'junk-files': 'Committed junk files',
    'env-commit': 'Environment file committed',
  };
  const SEVERITY_ORDER = { high: 0, med: 1, low: 2, info: 3 };

  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[char]));
  }

  function icon(name, extraClass) {
    return `<svg class="octicon${extraClass ? ' ' + extraClass : ''}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function initials(name) {
    return String(name || 'OH').split(/\s+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
  }

  function severityLabel(severity) {
    return { high: 'HIGH', med: 'MED', low: 'LOW', info: 'INFO' }[severity] || 'FIX';
  }

  function formatDate(iso) {
    if (!iso) return 'just now';
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function statusIcon(status) {
    if (status === 'good') return 'check-circle';
    if (status === 'warn') return 'alert';
    return 'x-circle';
  }

  function levelFor(index) {
    const value = Math.sin(index * 12.9898 + 78.233) * 43758.5453;
    const fraction = value - Math.floor(value);
    if (fraction > 0.93) return 4;
    if (fraction > 0.82) return 3;
    if (fraction > 0.64) return 2;
    if (fraction > 0.38) return 1;
    return 0;
  }

  function fillGrid(element, count, options) {
    if (!element) return;
    const accent = Boolean(options && options.accent);
    const cells = [];
    for (let i = 0; i < count; i += 1) {
      const tone = accent && i % 41 === 7 ? ' data-tone="lilac"' : '';
      cells.push(`<i data-level="${levelFor(i)}"${tone}></i>`);
    }
    element.innerHTML = cells.join('');
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    area.remove();
    return ok;
  }

  function downloadFile(filename, content, type) {
    const blob = new Blob([content], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function toast(message, iconName) {
    const element = $('#toast');
    const content = $('#toast-content');
    if (!element || !content) return;
    content.innerHTML = `${icon(iconName || 'check-circle')}<span>${esc(message)}</span>`;
    element.classList.add('is-visible');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => element.classList.remove('is-visible'), 3400);
  }

  /* ------------------------------------------------------------------------
     Hero + decorative grids
     ------------------------------------------------------------------------ */
  function updateHero(report) {
    const attention = report.findings.filter((finding) => finding.severity === 'high' || finding.severity === 'med').length;
    const ring = $('#hero-score-ring');
    if (ring) ring.style.setProperty('--score', report.score);
    const score = $('#hero-score');
    if (score) score.textContent = report.score;
    const label = $('#hero-health-label');
    if (label) label.textContent = report.verdict;
    const findings = $('#hero-findings');
    if (findings) {
      findings.textContent = report.findings.length
        ? `${report.findings.length} finding${report.findings.length === 1 ? '' : 's'} · ${attention} need attention`
        : 'No blocking findings';
    }
    const meter = $('#hero-meter');
    if (meter) meter.style.width = report.score + '%';
    const badge = $('#hero-mode-badge');
    if (badge) {
      badge.textContent = report.mode === 'live' ? 'Live' : 'Sample';
      badge.classList.toggle('is-live', report.mode === 'live');
    }
    const total = $('#hero-contrib-total');
    if (total) total.textContent = OrbitHub.formatNumber(report.activity.last12);
    const heatmap = $('#hero-heatmap');
    if (heatmap) {
      heatmap.innerHTML = report.activity.heatmap.map((level) => `<i data-level="${level}"></i>`).join('');
    }
    const momentum = $('#hero-momentum');
    if (momentum) {
      const value = report.activity.momentum;
      momentum.textContent = `${value >= 0 ? '+' : ''}${value}%`;
    }
  }

  /* ------------------------------------------------------------------------
     Signal atlas
     ------------------------------------------------------------------------ */
  function renderSignals(report, key) {
    const metric = report.metrics.find((item) => item.key === key) || report.metrics[0];
    const copy = SIGNAL_COPY[metric.key] || SIGNAL_COPY.docs;
    const panel = $('#signal-panel-content');
    if (!panel) return;

    const checks = metric.checks.map((check) => `
      <div class="signal-check is-${check.status}">
        ${icon(statusIcon(check.status))}
        <div>
          <b>${esc(check.label)}</b>
          <small>${esc(check.detail)}</small>
        </div>
        <span>${check.status === 'good' ? 'pass' : check.status === 'warn' ? 'review' : 'fix'}</span>
      </div>`).join('');

    panel.innerHTML = `
      <div class="signal-panel-head">
        <span class="signal-tab-icon">${icon(metric.icon)}</span>
        <div>
          <p class="kicker">${esc(metric.label)} · ${metric.checks.length} checks</p>
          <h3>${esc(copy.title)}</h3>
        </div>
        <div class="signal-panel-score"><b>${metric.score}</b><small>/100</small></div>
      </div>
      <div class="signal-checks">${checks}</div>
      <div class="signal-note">${icon('info')}<p>${esc(copy.note)}</p></div>`;

    const panelContainer = $('#signal-panel');
    if (panelContainer) panelContainer.setAttribute('aria-labelledby', 'signal-tab-' + metric.key);
    const foot = $('#signal-foot-note');
    if (foot) {
      foot.innerHTML = report.mode === 'live'
        ? `${icon('info')} Live data from ${esc(report.repo.fullName)}.`
        : `${icon('info')} Sample data shown until you scan a repository.`;
    }
    state.signal = metric.key;
  }

  function initSignalTabs() {
    const tabs = $$('.signal-tab');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        tabs.forEach((item) => item.setAttribute('aria-selected', String(item === tab)));
        renderSignals(state.report || state.demo, tab.dataset.signal);
      });
      tab.addEventListener('keydown', (event) => {
        const index = tabs.indexOf(tab);
        let next = null;
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
        if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = tabs[(index - 1 + tabs.length) % tabs.length];
        if (event.key === 'Home') next = tabs[0];
        if (event.key === 'End') next = tabs[tabs.length - 1];
        if (!next) return;
        event.preventDefault();
        next.focus();
        next.click();
      });
    });
  }

  /* ------------------------------------------------------------------------
     Report rendering
     ------------------------------------------------------------------------ */
  function findingUrl(finding, report) {
    const base = report.repo.url;
    if (['description', 'topics', 'homepage', 'archived'].includes(finding.key)) return base + '/settings';
    if (finding.key === 'releases') return base + '/releases/new';
    if (finding.key === 'activity') return base + '/commits';
    if (finding.key === 'secrets') return 'https://docs.github.com/en/code-security/secret-scanning';
    return '';
  }

  function findingMarkup(finding, report) {
    const fix = finding.fixId ? report.fixes.find((item) => item.id === finding.fixId) : null;
    const url = !fix ? findingUrl(finding, report) : '';
    const tag = fix ? 'button' : url ? 'a' : 'div';
    const attributes = fix
      ? `type="button" data-fix="${esc(fix.id)}"`
      : url
        ? `href="${esc(url)}" target="_blank" rel="noopener noreferrer"`
        : '';
    const action = fix
      ? `Preview ${icon('arrow-right')}`
      : url
        ? `Open ${icon('arrow-up-right')}`
        : '';
    return `
      <${tag} class="finding" ${attributes}>
        <span class="severity is-${esc(finding.severity)}">${severityLabel(finding.severity)}</span>
        <span class="finding-copy">
          <b>${esc(finding.title)}</b>
          <small>${esc(finding.detail)}</small>
        </span>
        ${action ? `<span class="finding-action">${action}</span>` : ''}
      </${tag}>`;
  }

  function branchPlanMarkup(report) {
    const plan = report.branchPlan;
    const summary = plan.summary || {};
    const ops = Array.isArray(plan.operations) ? plan.operations : [];
    const suggestions = Array.isArray(plan.suggestions) ? plan.suggestions : [];
    const warnings = Array.isArray(plan.warnings) ? plan.warnings : [];
    const stats = [
      ['operations', ops.length],
      ['created', summary.createdCount || 0],
      ['moved', summary.movedCount || 0],
      ['updated', summary.updatedCount || 0],
      ['deleted', summary.deletedCount || 0],
    ];
    const opType = (type) => ['create', 'update', 'move', 'delete'].includes(type) ? type : 'update';
    const opRows = ops.length ? ops.map((op) => {
      const pathLabel = op.type === 'move' ? `${op.oldPath} -> ${op.path}` : op.path;
      const content = typeof op.content === 'string' && op.content
        ? `<details><summary>View ${op.type === 'create' ? 'generated file' : 'new content'}</summary><pre>${esc(op.content.slice(0, 6000))}</pre></details>`
        : '';
      return `<div class="branch-op"><span class="branch-op-type is-${opType(op.type)}">${esc(op.type)}</span><div><b>${esc(pathLabel)}</b><small>${esc(op.reason || '')}</small>${content}</div></div>`;
    }).join('') : `<div class="engine-empty">${icon('check-circle')}<span>No file operations. The planner found nothing safe to change.</span></div>`;
    const suggestionRows = suggestions.length
      ? `<div class="branch-suggestions"><h5>Suggestions · never executed</h5><ul>${suggestions.map((suggestion) => `<li>${esc(suggestion.kind === 'keep_in_place' ? 'Keep in place' : 'Suggested move')}: ${esc((suggestion.paths || []).join(', '))}${suggestion.target ? ` -> ${esc(suggestion.target)}` : ''}. ${esc(suggestion.reason || '')}</li>`).join('')}</ul></div>`
      : '';
    const blockers = Array.isArray(plan.blockers) && plan.blockers.length ? plan.blockers.map(esc).join(' · ') : 'None';
    const stack = Array.isArray(plan.detectedStack) && plan.detectedStack.length ? plan.detectedStack.join(', ') : 'Not detected';
    const warningRows = warnings.length ? `<p class="engine-note">${warnings.map(esc).join(' · ')}</p>` : '';
    return `<div class="engine-panel">
      <div class="engine-head">
        <div>
          <p class="kicker">Branch · local backend</p>
          <h4>${esc(plan.proposedBranchName)}</h4>
          <p>Base branch <code>${esc(plan.baseBranch)}</code> stays untouched. The TypeScript planner produced this cleanup plan from public GitHub data, and the C++17 guard checked the branch and operations.</p>
        </div>
        <span class="engine-pill ${plan.executable ? 'is-ready' : 'is-alert'}">${plan.executable ? 'Preview ready' : 'Not executable'}</span>
      </div>
      <div class="engine-stats">${stats.map(([label, value]) => `<div><b>${esc(value)}</b><span>${esc(label)}</span></div>`).join('')}</div>
      <div class="branch-layout">
        <div>
          <div class="branch-ops">${opRows}</div>
          ${suggestionRows}
        </div>
        <aside class="plan-side">
          <div class="plan-branch">${icon('git-branch')} ${esc(plan.proposedBranchName)} <small>not pushed</small></div>
          <div class="branch-facts">
            <div><span>Detected stack</span><b>${esc(stack)}</b></div>
            <div><span>Blockers</span><b>${esc(blockers)}</b></div>
            <div><span>Warnings</span><b>${warnings.length}</b></div>
          </div>
          <ol class="plan-steps">
            <li>The gateway mounts Branch preview only; nothing was written.</li>
            <li>Their execute and rollback handlers stay in the repo API and need a GitHub App plus PostgreSQL.</li>
            <li>When executed, Branch opens a PR on <code>orbithub/cleanup-*</code> and never writes main.</li>
          </ol>
          <div class="plan-actions">
            <button class="btn btn-secondary" type="button" data-copy-branch>${icon('copy')} Copy plan</button>
            <button class="btn btn-dark" type="button" data-export>${icon('download')} Export</button>
          </div>
          <p class="plan-note">Read-only preview. No branch, commit, or pull request was created.</p>
        </aside>
      </div>
      ${warningRows}
    </div>`;
  }

  function identityPanelMarkup(report) {
    const identity = report.identityBackend;
    const analysis = identity.analysis || {};
    const specs = Array.isArray(analysis.specializations) ? analysis.specializations : [];
    const checklist = Array.isArray(analysis.profileChecklist) ? analysis.profileChecklist : [];
    const roadmap = Array.isArray(identity.roadmap) ? identity.roadmap : [];
    const top = specs[0] || { name: analysis.topSpecialization || 'Unknown', percentage: 0 };
    const rows = specs.map((spec) => {
      const width = Math.max(0, Math.min(100, Number(spec.percentage) || 0));
      return `<div class="track-row"><span>${esc(spec.name)}</span><i style="--w:${width}%"></i><b>${esc(spec.percentage)}%</b><small>${esc(spec.reason || '')}</small></div>`;
    }).join('');
    const checks = checklist.map((item) => `<li class="${item.passed ? 'is-pass' : 'is-fail'}">${icon(item.passed ? 'check-circle' : 'x-circle')}<span><b>${esc(item.item)}</b><br />${esc(item.suggestion)}</span></li>`).join('');
    const steps = roadmap.map((step) => `<li><span><b>${esc(step.skillTitle)}</b><small>${esc(step.description)}</small></span></li>`).join('');
    return `<div class="engine-panel">
      <div class="engine-head">
        <div>
          <p class="kicker">Identity · local backend</p>
          <h4>${esc(top.name)} is the strongest track</h4>
          <p>${esc(identity.repositoriesAnalyzed || 0)} repos analyzed · ${identity.source === 'graphql' ? 'team GraphQL query' : 'public REST data'} · C++ Identity engine.</p>
        </div>
        <div class="engine-score"><b>${esc(analysis.confidenceScore ?? 0)}%</b><small>confidence</small></div>
      </div>
      <div class="track-list">${rows || `<div class="engine-empty">${icon('info')}<span>No language data was returned.</span></div>`}</div>
      <div class="engine-columns">
        <section><h5>Profile checklist</h5><ul class="check-list">${checks || '<li>No checklist items.</li>'}</ul></section>
        <section><h5>Roadmap</h5><ol class="roadmap-list">${steps || '<li>No roadmap steps.</li>'}</ol></section>
      </div>
      <details class="engine-readme"><summary>Generated profile README · team generator</summary><pre>${esc(identity.readmeMarkdown || '')}</pre><button class="btn btn-secondary btn-sm" type="button" data-copy-readme>${icon('copy')} Copy README</button></details>
    </div>`;
  }

  function profilePanelMarkup(report) {
    const data = report.profileBackend;
    const profile = data.profile || {};
    const checklist = data.checklist || {};
    const repos = Array.isArray(profile.repositories) ? profile.repositories : [];
    const pins = Array.isArray(profile.pinned) ? profile.pinned : [];
    const items = Array.isArray(checklist.items) ? checklist.items : [];
    const avatar = profile.avatarUrl
      ? `<img class="profile-avatar" src="${esc(profile.avatarUrl)}" alt="" loading="lazy" />`
      : `<span class="profile-avatar profile-avatar--fallback" aria-hidden="true">${initials(profile.name || profile.username)}</span>`;
    const repoRows = repos.slice(0, 6).map((repo) => `<li><a href="${esc(repo.url)}" target="_blank" rel="noopener noreferrer">${esc(repo.name)}</a><span>${esc(repo.stars || 0)} stars${repo.primaryLanguage ? ' · ' + esc(repo.primaryLanguage) : ''}</span></li>`).join('');
    const pinRows = pins.length ? pins.map((name) => `<span>${esc(name)}</span>`).join('') : '<span>No pinned repositories found</span>';
    const checks = items.map((item) => `<li class="${item.passed ? 'is-pass' : 'is-fail'}">${icon(item.passed ? 'check-circle' : 'x-circle')}<span><b>${esc(item.name)}</b><br />${esc(item.suggestion)}</span></li>`).join('');
    return `<div class="engine-panel">
      <div class="profile-head">
        ${avatar}
        <div>
          <p class="kicker">Profile · local backend</p>
          <h4>${esc(profile.name || profile.username)} <span>@${esc(profile.username)}</span></h4>
          <p>${esc(profile.bio || 'No bio set.')}</p>
          <div class="profile-meta"><span>${esc(profile.followersCount || 0)} followers</span><span>${esc(profile.followingCount || 0)} following</span><span>${esc(profile.totalRepositoriesCount || 0)} repos</span>${profile.location ? `<span>${esc(profile.location)}</span>` : ''}</div>
        </div>
        <span class="engine-pill">${data.source === 'cache' ? 'Redis cache' : data.source === 'rest' ? 'Public REST' : 'GraphQL'}</span>
      </div>
      <div class="engine-columns">
        <section>
          <h5>Profile Core checklist · ${esc(checklist.score)}/${esc(checklist.total)}</h5>
          <ul class="check-list">${checks || '<li>No checklist items.</li>'}</ul>
          <p class="engine-note">Thresholds: avatar, non-empty bio, 3 pinned repos, description and topics on every checked repo.</p>
        </section>
        <section>
          <h5>Pinned repositories</h5>
          <div class="profile-pins">${pinRows}</div>
          <h5>Top repositories</h5>
          <ul class="repo-list">${repoRows || '<li>No public repositories returned.</li>'}</ul>
        </section>
      </div>
      <p class="engine-note">Profile data comes from the team Profile pipeline${data.source === 'rest' ? ' through public REST' : ' through GraphQL'}. Profile Core is their C++ checklist library.</p>
    </div>`;
  }

  function secretsPanelMarkup(report) {
    const data = report.secretScan;
    const findings = Array.isArray(data.findings) ? data.findings : [];
    const rows = findings.map((finding) => `<div class="secret-finding">
      <span class="secret-type">${esc(finding.type)}</span>
      <div><b>${esc(finding.file)}:${esc(finding.line)}</b><code>${esc(finding.masked)}</code><small>${esc(finding.warning || '')}</small></div>
      ${finding.requiresRevocation ? '<em>revoke</em>' : ''}
    </div>`).join('');
    return `<div class="engine-panel">
      <div class="engine-head">
        <div>
          <p class="kicker">Secret Scanner · local backend</p>
          <h4>${findings.length ? `${findings.length} pattern${findings.length === 1 ? '' : 's'} found` : 'No patterns found'}</h4>
          <p>${esc(data.scannedFiles)} files · ${esc(data.scannedBytes)} bytes scanned · ${esc(data.rules)} regex rules · commit ${esc(data.commit)}${data.truncated ? ' · file cap reached' : ''}</p>
        </div>
        <span class="engine-pill ${findings.length ? 'is-alert' : 'is-ready'}">${findings.length ? 'Review now' : 'Clean'}</span>
      </div>
      ${rows ? `<div class="secret-findings">${rows}</div>` : `<div class="engine-empty">${icon('check-circle')}<span>No API keys, tokens, passwords, AWS keys, GitHub tokens, or private key headers matched in the scanned files.</span></div>`}
      <p class="engine-note">The team scanner masks every match and flags credentials to revoke. It reads selected text files from the repo tree, not every file. Rotate anything exposed.</p>
    </div>`;
  }

  function reportMarkup(report) {
    const attention = report.findings.filter((finding) => finding.severity === 'high' || finding.severity === 'med').length;
    const avatar = report.repo.avatar
      ? `<img class="report-avatar" src="${esc(report.repo.avatar)}" alt="" loading="lazy" />`
      : `<span class="report-avatar report-avatar--fallback" aria-hidden="true">${initials(report.owner.name || report.repo.owner)}</span>`;
    const mode = report.backend ? 'Local API' : report.mode === 'live' ? 'Live' : 'Sample';

    const findings = report.findings.length
      ? report.findings.map((finding) => findingMarkup(finding, report)).join('')
      : `<div class="finding-empty">${icon('check-circle')}<div><b>No blocking findings</b><p>The signals OrbitHub checks are in good shape. Keep the README and activity current as the project grows.</p></div></div>`;

    const languages = report.languages.length
      ? report.languages.slice(0, 6).map((language) => `
          <div class="language-row">
            <i style="--lang:${esc(language.color)}"></i>
            <span>${esc(language.name)}</span>
            <b>${language.percent}%</b>
            <div class="language-bar" style="--lang:${esc(language.color)};--w:${language.percent}%"><i></i></div>
          </div>`).join('')
      : '<p class="plan-note">No language data reported yet.</p>';

    const heatmap = report.activity.heatmap.map((level) => `<i data-level="${level}"></i>`).join('');

    const metricRows = report.metrics.map((metric) => {
      const status = metric.score < 50 ? 'is-bad' : metric.score < 70 ? 'is-warn' : '';
      return `
        <div class="report-metric ${status}">
          <span>${esc(metric.label)}</span>
          <b>${metric.score}</b>
          <i class="mini-meter" style="--v:${metric.score}%"></i>
        </div>`;
    }).join('');

    const signalCards = report.metrics.map((metric) => `
      <article class="signal-metric">
        <div class="signal-metric-head">
          <span class="signal-tab-icon">${icon(metric.icon)}</span>
          <div><b>${esc(metric.label)}</b><small>${metric.checks.length} checks</small></div>
          <div class="signal-panel-score"><b>${metric.score}</b><small>/100</small></div>
        </div>
        <div class="signal-metric-checks">
          ${metric.checks.map((check) => `<span class="is-${check.status}">${icon(statusIcon(check.status))}${esc(check.label)}</span>`).join('')}
        </div>
      </article>`).join('');

    const planFiles = report.fixes.length
      ? report.fixes.map((fix) => `
          <div class="plan-file">
            <span class="plan-file-icon">${icon('file')}</span>
            <div><b>${esc(fix.file)}</b><small>${esc(fix.title)}</small></div>
            <button class="btn btn-secondary btn-sm" type="button" data-fix="${esc(fix.id)}">Preview</button>
          </div>`).join('')
      : `<div class="plan-empty">${icon('check-circle')}<div><b>No files needed</b><p>Review the remaining findings manually. OrbitHub only generates files when a clear, safe addition exists.</p></div></div>`;

    const extraTabs = [];
    const extraPanels = [];
    if (report.branchPlan) {
      const planOps = Array.isArray(report.branchPlan.operations) ? report.branchPlan.operations.length : 0;
      extraTabs.push(`<button class="report-tab" id="report-tab-branch" role="tab" aria-selected="false" aria-controls="report-panel-branch" data-report-tab="branch" tabindex="-1">Branch plan <span class="count-pill">${planOps}</span></button>`);
      extraPanels.push(`<div class="report-panel" id="report-panel-branch" role="tabpanel" aria-labelledby="report-tab-branch" data-report-panel="branch" hidden>${branchPlanMarkup(report)}</div>`);
    }
    if (report.identityBackend) {
      const track = report.identityBackend.analysis && report.identityBackend.analysis.topSpecialization;
      extraTabs.push(`<button class="report-tab" id="report-tab-identity" role="tab" aria-selected="false" aria-controls="report-panel-identity" data-report-tab="identity" tabindex="-1">Identity${track ? ` <span class="count-pill">${esc(track)}</span>` : ''}</button>`);
      extraPanels.push(`<div class="report-panel" id="report-panel-identity" role="tabpanel" aria-labelledby="report-tab-identity" data-report-panel="identity" hidden>${identityPanelMarkup(report)}</div>`);
    }
    if (report.profileBackend) {
      extraTabs.push('<button class="report-tab" id="report-tab-profile" role="tab" aria-selected="false" aria-controls="report-panel-profile" data-report-tab="profile" tabindex="-1">Profile</button>');
      extraPanels.push(`<div class="report-panel" id="report-panel-profile" role="tabpanel" aria-labelledby="report-tab-profile" data-report-panel="profile" hidden>${profilePanelMarkup(report)}</div>`);
    }
    if (report.secretScan) {
      const secretCount = Array.isArray(report.secretScan.findings) ? report.secretScan.findings.length : 0;
      extraTabs.push(`<button class="report-tab" id="report-tab-secrets" role="tab" aria-selected="false" aria-controls="report-panel-secrets" data-report-tab="secrets" tabindex="-1">Secrets <span class="count-pill">${secretCount}</span></button>`);
      extraPanels.push(`<div class="report-panel" id="report-panel-secrets" role="tabpanel" aria-labelledby="report-tab-secrets" data-report-panel="secrets" hidden>${secretsPanelMarkup(report)}</div>`);
    }
    const hasSuite = Boolean(report.branchPlan || report.identityBackend || report.profileBackend || report.secretScan);
    const footSource = report.backend && hasSuite
      ? 'OrbitHub backend suite'
      : report.backend
        ? 'OrbitHub X-Ray engine'
        : report.mode === 'live'
          ? 'public GitHub API'
          : 'sample data';

    return `
      <article class="report" aria-label="Repository X-Ray report for ${esc(report.repo.fullName)}">
        <header class="report-head">
          <div class="report-repo">
            ${avatar}
            <div class="report-repo-copy">
              <p class="kicker">Repo X-Ray <span class="report-mode ${report.backend || report.mode === 'live' ? 'is-live' : ''}">${mode}</span></p>
              <h3><a href="${esc(report.repo.url)}" target="_blank" rel="noopener noreferrer">${esc(report.repo.fullName)}</a></h3>
              <p>${esc(report.repo.description || 'No description set. Add one so the repository is legible in search and link previews.')}</p>
            </div>
          </div>
          <dl class="report-meta">
            <div><dt>Stars</dt><dd>${OrbitHub.formatNumber(report.repo.stars)}</dd></div>
            <div><dt>Forks</dt><dd>${OrbitHub.formatNumber(report.repo.forks)}</dd></div>
            <div><dt>Updated</dt><dd>${esc(OrbitHub.timeAgo(report.repo.pushedAt))}</dd></div>
            <div><dt>License</dt><dd title="${esc(report.repo.licenseName || 'None')}">${esc(report.repo.license || 'None')}</dd></div>
          </dl>
          <div class="report-actions">
            <button class="btn btn-secondary" type="button" data-export>${icon('download')} Export</button>
            <a class="btn btn-dark" href="${esc(report.repo.url)}" target="_blank" rel="noopener noreferrer">${icon('mark-github')} Open</a>
          </div>
        </header>

        <div class="report-summary">
          <div class="report-score">
            <div class="score-ring score-ring--lg" style="--score:${report.score}">
              <div class="score-ring-inner"><b>${report.score}</b><small>/100</small></div>
            </div>
            <div class="report-score-copy">
              <p class="kicker">Health score</p>
              <strong>${esc(report.verdict)}</strong>
              <p>${report.findings.length
                ? `${report.findings.length} finding${report.findings.length === 1 ? '' : 's'} · ${attention} need attention`
                : 'No blocking findings across the four signal families.'}</p>
            </div>
          </div>
          <div class="report-metrics">${metricRows}</div>
        </div>

        <div class="report-tabs" role="tablist" aria-label="Report sections">
          <button class="report-tab" id="report-tab-findings" role="tab" aria-selected="true" aria-controls="report-panel-findings" data-report-tab="findings">Findings <span class="count-pill">${report.findings.length}</span></button>
          <button class="report-tab" id="report-tab-signals" role="tab" aria-selected="false" aria-controls="report-panel-signals" data-report-tab="signals" tabindex="-1">Signals</button>
          <button class="report-tab" id="report-tab-plan" role="tab" aria-selected="false" aria-controls="report-panel-plan" data-report-tab="plan" tabindex="-1">Safe plan <span class="count-pill">${report.fixes.length}</span></button>
          ${extraTabs.join('')}
        </div>

        <div class="report-panel" id="report-panel-findings" role="tabpanel" aria-labelledby="report-tab-findings" data-report-panel="findings">
          <div class="findings-layout">
            <div class="finding-list">${findings}</div>
            <aside class="report-side">
              <section class="report-card">
                <div class="report-card-head">
                  <div><p class="kicker">Language mix</p><h4>What the repo is made of</h4></div>
                  ${icon('graph')}
                </div>
                <div class="language-list">${languages}</div>
              </section>
              <section class="report-card">
                <div class="report-card-head">
                  <div><p class="kicker">Commit signal</p><h4>${report.activity.last12} commits · 12 weeks</h4></div>
                  ${icon('pulse')}
                </div>
                <div class="report-heatmap" role="img" aria-label="Commit activity over the last 12 weeks">${heatmap}</div>
                <div class="heatmap-legend">
                  <span>${report.activity.last4} in the last 4 weeks</span>
                  <span>less <i data-level="1"></i><i data-level="2"></i><i data-level="3"></i><i data-level="4"></i> more</span>
                </div>
              </section>
            </aside>
          </div>
        </div>

        <div class="report-panel" id="report-panel-signals" role="tabpanel" aria-labelledby="report-tab-signals" data-report-panel="signals" hidden>
          <div class="signal-metric-grid">${signalCards}</div>
        </div>

        <div class="report-panel" id="report-panel-plan" role="tabpanel" aria-labelledby="report-tab-plan" data-report-panel="plan" hidden>
          <div class="plan-layout">
            <div class="plan-file-list">${planFiles}</div>
            <aside class="plan-side">
              <div class="plan-branch">${icon('git-branch')} orbithub/preview <small>not pushed</small></div>
              <ol class="plan-steps">
                <li>Review each generated file. Nothing is written to GitHub.</li>
                <li>Create <code>orbithub/preview</code> locally and apply only the files you approve.</li>
                <li>Commit and open a pull request when the change reads clearly.</li>
              </ol>
              <div class="plan-actions">
                <button class="btn btn-secondary" type="button" data-export>${icon('download')} Export report</button>
                <button class="btn btn-dark" type="button" data-copy-plan>${icon('copy')} Copy plan</button>
              </div>
              <p class="plan-note">This plan is generated in your browser. OrbitHub has no write access and never pushes a branch.</p>
            </aside>
          </div>
        </div>
        ${extraPanels.join('')}

        <footer class="report-foot">
          <span>${icon('clock')} Scanned ${esc(formatDate(report.scannedAt))} · ${footSource}</span>
          <span>${icon('shield-check')} 0 writes · main branch untouched</span>
        </footer>
      </article>`;
  }

  function selectReportTab(key) {
    const dashboard = $('#dashboard');
    if (!dashboard) return;
    $$('.report-tab', dashboard).forEach((tab) => {
      const selected = tab.dataset.reportTab === key;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    $$('.report-panel', dashboard).forEach((panel) => {
      panel.hidden = panel.dataset.reportPanel !== key;
    });
  }

  function bindReport(report) {
    const dashboard = $('#dashboard');
    if (!dashboard) return;

    $$('.report-tab', dashboard).forEach((tab) => {
      tab.addEventListener('click', () => selectReportTab(tab.dataset.reportTab));
      tab.addEventListener('keydown', (event) => {
        const tabs = $$('.report-tab', dashboard);
        const index = tabs.indexOf(tab);
        let next = null;
        if (event.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
        if (event.key === 'ArrowLeft') next = tabs[(index - 1 + tabs.length) % tabs.length];
        if (event.key === 'Home') next = tabs[0];
        if (event.key === 'End') next = tabs[tabs.length - 1];
        if (!next) return;
        event.preventDefault();
        next.focus();
        next.click();
      });
    });

    $$('[data-fix]', dashboard).forEach((button) => {
      button.addEventListener('click', () => openFix(button.dataset.fix, report));
    });
    $$('[data-export]', dashboard).forEach((button) => {
      button.addEventListener('click', () => exportReport(report));
    });
    $$('[data-copy-plan]', dashboard).forEach((button) => {
      button.addEventListener('click', () => {
        const lines = [
          `OrbitHub safe plan: ${report.repo.fullName}`,
          `Preview branch: orbithub/preview (not pushed)`,
          '',
          ...report.fixes.map((fix, index) => `${index + 1}. Add ${fix.file}: ${fix.why}`),
        ];
        copyText(lines.join('\n')).then((ok) => toast(ok ? 'Plan copied to clipboard.' : 'Could not copy the plan.'));
      });
    });
    $$('[data-copy-branch]', dashboard).forEach((button) => {
      button.addEventListener('click', () => {
        const plan = report.branchPlan || {};
        const operations = Array.isArray(plan.operations) ? plan.operations : [];
        const lines = [
          `OrbitHub Branch preview: ${report.repo.fullName}`,
          `Base branch: ${plan.baseBranch || 'main'} (untouched)`,
          `Proposed branch: ${plan.proposedBranchName || 'orbithub/cleanup-*'} (not pushed)`,
          '',
          ...operations.map((op, index) => {
            const where = op.type === 'move' ? `${op.oldPath} -> ${op.path}` : op.path;
            return `${index + 1}. [${op.type}] ${where}${op.reason ? ` - ${op.reason}` : ''}`;
          }),
          ...(Array.isArray(plan.blockers) && plan.blockers.length ? ['', `Blockers: ${plan.blockers.join('; ')}`] : []),
        ];
        copyText(lines.join('\n')).then((ok) => toast(ok ? 'Branch plan copied to clipboard.' : 'Could not copy the branch plan.'));
      });
    });
    $$('[data-copy-readme]', dashboard).forEach((button) => {
      button.addEventListener('click', () => {
        const markdown = report.identityBackend ? report.identityBackend.readmeMarkdown || '' : '';
        copyText(markdown).then((ok) => toast(ok ? 'README copied to clipboard.' : 'Could not copy the README.'));
      });
    });
  }

  function renderReport(report, tabKey) {
    state.report = report;
    const dashboard = $('#dashboard');
    if (dashboard) {
      dashboard.innerHTML = reportMarkup(report);
      bindReport(report);
      const tabs = $$('.report-tab', dashboard);
      const wanted = tabKey && tabs.some((tab) => tab.dataset.reportTab === tabKey) ? tabKey : 'findings';
      if (tabs.length) selectReportTab(wanted);
    }
    renderSignals(report, state.signal);
    renderIdentity(report);
    updateHero(report);
    updateRateStatus();
  }

  function exportReport(report) {
    const filename = `orbithub-${report.repo.owner}-${report.repo.name}.md`.replace(/[^a-z0-9._-]+/gi, '-');
    downloadFile(filename, OrbitHub.exportMarkdown(report), 'text/markdown;charset=utf-8');
    toast('Report exported as Markdown.');
  }

  /* ------------------------------------------------------------------------
     Dashboard states
     ------------------------------------------------------------------------ */
  function renderEmpty() {
    const dashboard = $('#dashboard');
    if (!dashboard) return;
    dashboard.innerHTML = `
      <div class="dashboard-empty">
        <div class="dashboard-empty-grid" aria-hidden="true" id="dashboard-empty-grid"></div>
        <span class="dashboard-empty-icon">${icon('search-24')}</span>
        <p class="kicker">Awaiting input</p>
        <h3>Your report will appear here.</h3>
        <p>Paste a public repository above, or open a sample report to see how the four signal families read. The scan is read-only and needs no sign-in.</p>
        <div class="empty-steps">
          <span>${icon('mark-github')} Public repo</span>
          <span>${icon('pulse')} Live signals</span>
          <span>${icon('shield-check')} 0 writes</span>
        </div>
      </div>`;
    fillGrid($('#dashboard-empty-grid'), 192);
  }

  function renderLoading(fullName) {
    const dashboard = $('#dashboard');
    if (!dashboard) return;
    dashboard.innerHTML = `
      <div class="scan-loading" role="status">
        <div class="scan-loading-head">
          <span class="scan-squares" aria-hidden="true"><i></i><i></i><i></i></span>
          <div>
            <b>Scanning ${esc(fullName)}</b>
            <small id="scan-status">Starting a read-only pass…</small>
          </div>
        </div>
        <div class="scan-progress"><i id="scan-progress-bar"></i></div>
        <ul class="scan-log" id="scan-log"></ul>
      </div>`;
  }

  function updateLoading(label, percent) {
    const status = $('#scan-status');
    if (status) status.textContent = label + '…';
    const bar = $('#scan-progress-bar');
    if (bar) bar.style.width = Math.max(4, Math.min(96, percent)) + '%';
    const log = $('#scan-log');
    if (!log) return;
    const previous = log.lastElementChild;
    if (previous) {
      previous.classList.add('is-done');
      previous.innerHTML = `${icon('check-circle')}<span>${esc(previous.dataset.label || '')}</span>`;
    }
    const item = document.createElement('li');
    item.dataset.label = label;
    item.innerHTML = `${icon('clock')}<span>${esc(label)}</span>`;
    log.appendChild(item);
  }

  function renderScanError(error, fullName) {
    const dashboard = $('#dashboard');
    if (!dashboard) return;
    const rateLimited = error && error.code === 'rate-limit';
    dashboard.innerHTML = `
      <div class="scan-error" role="alert">
        <span class="scan-error-icon">${icon('alert')}</span>
        <div>
          <b>${rateLimited ? 'GitHub rate limit reached' : 'Could not scan ' + esc(fullName)}</b>
          <p>${esc(error && error.message ? error.message : 'Something went wrong while reading the repository.')}</p>
        </div>
        ${rateLimited ? `<button class="btn btn-secondary btn-sm" type="button" data-open-token>Add token</button>` : ''}
        <button class="btn btn-secondary btn-sm" type="button" data-retry>Try again</button>
      </div>`;
    const retry = $('[data-retry]', dashboard);
    if (retry) retry.addEventListener('click', () => $('#scan-form').requestSubmit());
    const tokenButton = $('[data-open-token]', dashboard);
    if (tokenButton) tokenButton.addEventListener('click', openTokenDialog);
  }

  function scrollToDashboard() {
    const dashboard = $('#dashboard');
    if (!dashboard) return;
    const top = dashboard.getBoundingClientRect().top + window.scrollY - 90;
    window.scrollTo({ top, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  }

  /* ------------------------------------------------------------------------
     Scan flow
     ------------------------------------------------------------------------ */
  /* ------------------------------------------------------------------------
     X-Ray backend engine (local gateway mounts backend/orbithub-xray)
     ------------------------------------------------------------------------ */
  function verdictForScore(score) {
    if (score >= 85) return 'Excellent signal';
    if (score >= 70) return 'Good foundation';
    if (score >= 50) return 'Needs attention';
    return 'High friction';
  }

  const BACKEND_TIMEOUT = 15000;

  /* Optional backend routes get their own deadline so a slow repo can never hold the report hostage. */
  function timedSignal(parent, timeoutMs) {
    const controller = new AbortController();
    const forward = () => controller.abort();
    if (parent) {
      if (parent.aborted) controller.abort();
      else parent.addEventListener('abort', forward, { once: true });
    }
    const timer = setTimeout(() => controller.abort(), timeoutMs || BACKEND_TIMEOUT);
    return {
      signal: controller.signal,
      release() {
        clearTimeout(timer);
        if (parent) parent.removeEventListener('abort', forward);
      },
    };
  }

  async function fetchBackendJson(url, signal, validate, timeoutMs) {
    const gate = timedSignal(signal, timeoutMs);
    try {
      const response = await fetch(url, {
        signal: gate.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) return null;
      const data = await response.json();
      return data && validate(data) ? data : null;
    } catch (error) {
      return null;
    } finally {
      gate.release();
    }
  }

  function fetchBackendXray(fullName, signal) {
    return fetchBackendJson(
      `/api/xray?repo=${encodeURIComponent(fullName)}`,
      signal,
      (data) => typeof data.score === 'number' && Array.isArray(data.findings),
      15000
    );
  }

  function startBackendSuite(parsed, signal) {
    const repo = encodeURIComponent(parsed.fullName);
    const user = encodeURIComponent(parsed.owner);
    return {
      branch: fetchBackendJson(`/api/branch/preview?repo=${repo}`, signal, (data) => Boolean(data.plan) && typeof data.plan === 'object', 22000),
      identity: fetchBackendJson(`/api/identity?username=${user}`, signal, (data) => Boolean(data.analysis) && typeof data.analysis === 'object'),
      profile: fetchBackendJson(`/api/profile?username=${user}`, signal, (data) => Boolean(data.profile) && typeof data.profile === 'object'),
      secrets: fetchBackendJson(`/api/secrets?repo=${repo}`, signal, (data) => Array.isArray(data.findings) && typeof data.scannedFiles === 'number'),
    };
  }

  function mapBackendFinding(finding) {
    const key = finding.id || 'rule';
    const severity = XRAY_SEVERITY[finding.severity] || 'low';
    const message = String(finding.message || 'X-Ray finding');
    const where = finding.path && !message.includes(finding.path)
      ? ` at ${finding.path}${finding.line ? ':' + finding.line : ''}`
      : '';
    const detail = `${message}${where}${finding.fix ? ' ' + finding.fix : ''}`;
    return {
      key: `xray:${key}`,
      severity,
      title: XRAY_TITLES[key] || key.replace(/-/g, ' ').replace(/^./, (char) => char.toUpperCase()),
      detail,
      fixId: key === 'no-readme' ? 'readme' : key === 'no-license' ? 'license' : null,
      metric: 'xray',
      source: 'xray',
    };
  }

  function applyBackendXray(report, xray) {
    const mapped = xray.findings.map(mapBackendFinding);
    const backendKeys = new Set(mapped.map((finding) => finding.key));
    const duplicates = { readme: 'xray:no-readme', license: 'xray:no-license' };
    const kept = report.findings.filter((finding) => {
      const twin = duplicates[finding.key];
      return !(twin && backendKeys.has(twin));
    });
    report.score = Math.max(0, Math.min(100, Math.round(xray.score)));
    report.verdict = verdictForScore(report.score);
    report.findings = mapped.concat(kept).sort((a, b) =>
      (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9)
    );
    report.backend = {
      engine: 'orbithub-xray',
      score: report.score,
      scannedAt: xray.scannedAt || null,
      languages: xray.languages || {},
    };
  }

  function initScan() {
    const form = $('#scan-form');
    if (!form) return;
    const input = $('#repo-url');
    const wrap = $('#scan-input-wrap');
    const button = $('#scan-button');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (state.scanning) return;

      let parsed;
      try {
        parsed = OrbitHub.parseRepoInput(input.value);
      } catch (error) {
        wrap.classList.add('is-error');
        input.focus();
        toast(error.message, 'alert');
        return;
      }
      wrap.classList.remove('is-error');
      input.value = parsed.fullName;

      if (state.scan) {
        state.scan.active = false;
        state.scan.controller.abort();
      }
      const scan = {
        active: true,
        controller: new AbortController(),
        report: null,
        applied: {},
        pending: {},
        suiteReady: 0,
      };
      state.scan = scan;
      state.scanning = true;
      button.disabled = true;
      button.classList.add('is-loading');
      const label = $('.btn-label', button);
      if (label) label.textContent = 'Scanning…';
      renderLoading(parsed.fullName);
      scrollToDashboard();

      const dashboard = $('#dashboard');
      const isCurrent = () => state.scan === scan && scan.active;

      const applyToReport = (key, data) => {
        if (key === 'xray') applyBackendXray(scan.report, data);
        else if (key === 'branch') scan.report.branchPlan = data.plan;
        else if (key === 'identity') scan.report.identityBackend = data;
        else if (key === 'profile') scan.report.profileBackend = data;
        else if (key === 'secrets') scan.report.secretScan = data;
      };

      const rerender = () => {
        if (!isCurrent() || !scan.report || !dashboard) return;
        const active = $('.report-tab[aria-selected="true"]', dashboard);
        renderReport(scan.report, active ? active.dataset.reportTab : 'findings');
      };

      const applyBackend = (key, data) => {
        if (!data || !isCurrent() || scan.applied[key]) return;
        scan.applied[key] = true;
        if (key !== 'xray') scan.suiteReady += 1;
        if (!scan.report) {
          scan.pending[key] = data;
          return;
        }
        applyToReport(key, data);
        rerender();
      };

      const announce = () => {
        if (!isCurrent() || !scan.report) return;
        const remaining = scan.report.rateLimit && scan.report.rateLimit.remaining;
        toast(`X-Ray ready for ${parsed.fullName}${scan.suiteReady ? ` · backend suite ${scan.suiteReady}/4` : ''}${remaining !== null && remaining !== undefined ? ` · ${remaining} API calls left` : ''}`);
      };

      const suite = startBackendSuite(parsed, scan.controller.signal);
      const pendingBackends = [
        fetchBackendXray(parsed.fullName, scan.controller.signal).then((data) => applyBackend('xray', data)),
        ...['branch', 'identity', 'profile', 'secrets'].map((key) => suite[key].then((data) => applyBackend(key, data))),
      ];
      Promise.allSettled(pendingBackends).then(announce);

      try {
        const report = await OrbitHub.scanRepo({
          owner: parsed.owner,
          repo: parsed.repo,
          signal: scan.controller.signal,
          onProgress: updateLoading,
        });
        if (!isCurrent()) return;
        scan.report = report;
        Object.keys(scan.pending).forEach((key) => applyToReport(key, scan.pending[key]));
        scan.pending = {};
        // Show the browser scan as soon as it is ready. Optional backends keep merging in and rerender.
        renderReport(report);
        announce();
      } catch (error) {
        if (!isCurrent()) return;
        if (error && error.code === 'aborted') {
          renderEmpty();
          return;
        }
        scan.active = false;
        scan.controller.abort();
        renderScanError(error, parsed.fullName);
      } finally {
        state.scanning = false;
        button.disabled = false;
        button.classList.remove('is-loading');
        if (label) label.textContent = 'Run the scan';
      }
    });

    input.addEventListener('input', () => wrap.classList.remove('is-error'));

    $$('.chip[data-sample]').forEach((chip) => {
      chip.addEventListener('click', () => {
        input.value = chip.dataset.sample;
        form.requestSubmit();
      });
    });

    const sampleCta = $('#sample-cta');
    if (sampleCta) {
      sampleCta.addEventListener('click', () => {
        if (state.scan) {
          state.scan.active = false;
          state.scan.controller.abort();
        }
        state.report = state.demo;
        input.value = state.demo.repo.fullName;
        renderReport(state.demo);
        toast('Showing a sample report. Scan your own repository when ready.');
        scrollToDashboard();
      });
    }
  }

  /* ------------------------------------------------------------------------
     API status + token dialog
     ------------------------------------------------------------------------ */
  function updateRateStatus() {
    const status = $('#api-status');
    const text = $('#api-status-text');
    const button = $('#token-button');
    const token = OrbitHub.getToken();
    const limit = OrbitHub.getRateLimit();
    const known = limit.remaining !== null && limit.remaining !== undefined;
    const engine = document.documentElement.dataset.xrayEngine === 'local';
    if (status) status.classList.toggle('is-token', Boolean(token));
    if (text) {
      if (token) text.textContent = known ? `Token active · ${limit.remaining} requests left` : 'Token active · read-only';
      else if (engine) text.textContent = known ? `Local backend · ${limit.remaining} GitHub API calls left` : 'Local backend · ready';
      else text.textContent = known ? `Public API · ${limit.remaining} requests left` : 'Public API · 60 requests/hour';
    }
    if (button) button.textContent = token ? 'Update token' : 'Add token';
  }

  const BACKEND_ROWS = {
    'orbithub-xray': 'backend-xray',
    'orbithub-branch': 'backend-branch',
    'orbithub-identity': 'backend-identity',
    'orbithub-profile': 'backend-profile',
    'orbithub-profile-core': 'backend-profile-core',
    'orbithub-secret-scanner': 'backend-secret-scanner',
  };

  function applyBackendHealth(health) {
    const modules = health && health.modules ? health.modules : {};
    Object.entries(BACKEND_ROWS).forEach(([name, id]) => {
      const row = document.getElementById(id);
      const info = modules[name];
      if (!row || !info) return;
      row.dataset.moduleState = info.status;
      const badge = row.querySelector('[data-status-badge]');
      if (!badge) return;
      const ready = info.status === 'ready';
      badge.textContent = ready ? badge.dataset.liveLabel || 'Runs here' : 'Needs setup';
      badge.className = ready ? 'is-ready' : 'is-build';
    });
  }

  async function initBackendStatus() {
    let health = null;
    try {
      const response = await fetch('/api/health', { headers: { Accept: 'application/json' } });
      if (response.ok) health = await response.json();
    } catch (error) {
      health = null;
    }
    if (!health || !health.xray || !health.xray.ready) return;
    document.documentElement.dataset.xrayEngine = 'local';
    applyBackendHealth(health);
    updateRateStatus();
  }

  function openTokenDialog() {
    const dialog = $('#token-dialog');
    if (!dialog) return;
    const input = $('#token-input');
    const error = $('#token-error');
    const remove = $('#token-remove');
    const token = OrbitHub.getToken();
    if (input) {
      input.value = token;
      input.type = 'password';
    }
    if (error) {
      error.textContent = '';
      error.hidden = true;
    }
    if (remove) remove.hidden = !token;
    if (!dialog.open) dialog.showModal();
    setTimeout(() => { if (input) input.focus(); }, 30);
  }

  function initToken() {
    const dialog = $('#token-dialog');
    if (!dialog) return;
    const form = $('#token-form');
    const input = $('#token-input');
    const error = $('#token-error');
    const reveal = $('#token-reveal');
    const remove = $('#token-remove');

    const button = $('#token-button');
    if (button) button.addEventListener('click', openTokenDialog);

    if (reveal) {
      reveal.addEventListener('click', () => {
        const visible = input.type === 'text';
        input.type = visible ? 'password' : 'text';
        reveal.setAttribute('aria-label', visible ? 'Show token' : 'Hide token');
        reveal.innerHTML = icon(visible ? 'eye' : 'eye-closed');
      });
    }

    if (remove) {
      remove.addEventListener('click', () => {
        OrbitHub.removeToken();
        updateRateStatus();
        dialog.close();
        toast('Token removed from this tab.');
      });
    }

    if (form) {
      form.addEventListener('submit', (event) => {
        if (event.submitter && event.submitter.value === 'cancel') return;
        event.preventDefault();
        const token = input.value.trim();
        if (token && !/^(gh[pousr]_|github_pat_)/.test(token)) {
          if (error) {
            error.textContent = 'That does not look like a GitHub token. It should start with ghp_, gho_, ghu_, ghs_, ghr_, or github_pat_.';
            error.hidden = false;
          }
          input.focus();
          return;
        }
        if (token) {
          OrbitHub.setToken(token);
          toast('Read-only token saved for this tab.');
        } else {
          OrbitHub.removeToken();
          toast('Token removed from this tab.');
        }
        updateRateStatus();
        dialog.close();
      });
    }

    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  /* ------------------------------------------------------------------------
     Fix preview dialog
     ------------------------------------------------------------------------ */
  function openFix(fixId, report) {
    const dialog = $('#fix-dialog');
    if (!dialog) return;
    const fixes = report.fixes || [];
    if (!fixes.length) {
      toast('No generated file for this finding.', 'info');
      return;
    }
    state.fixReport = report;
    const select = $('#fix-select');
    if (select) {
      select.innerHTML = fixes.map((fix) => `<option value="${esc(fix.id)}">${esc(fix.file)}: ${esc(fix.title)}</option>`).join('');
      select.value = fixes.some((fix) => fix.id === fixId) ? fixId : fixes[0].id;
    }
    renderFix(report);
    if (!dialog.open) dialog.showModal();
  }

  function renderFix(report) {
    const select = $('#fix-select');
    if (!select) return;
    const fix = report.fixes.find((item) => item.id === select.value) || report.fixes[0];
    if (!fix) return;
    state.currentFix = fix;
    const finding = report.findings.find((item) => item.fixId === fix.id);
    const severity = finding ? finding.severity : 'info';
    const badge = $('#fix-severity');
    if (badge) {
      badge.textContent = severityLabel(severity);
      badge.className = 'severity is-' + severity;
    }
    const title = $('#fix-title');
    if (title) title.textContent = fix.title;
    const kicker = $('#fix-kicker');
    if (kicker) kicker.textContent = 'Suggested fix · ' + fix.file;
    const body = $('#fix-body');
    if (body) {
      body.innerHTML = `
        <div class="fix-summary">
          <span class="fix-file-chip">${icon('file')} ${esc(fix.file)}</span>
          <span class="fix-file-chip">${icon('shield-check')} Local preview</span>
        </div>
        <p class="fix-why">${esc(fix.why)}</p>
        <pre class="fix-code"><code>${esc(fix.content)}</code></pre>`;
    }
  }

  function initFix() {
    const dialog = $('#fix-dialog');
    if (!dialog) return;
    const close = $('#fix-close');
    if (close) close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    const select = $('#fix-select');
    if (select) {
      select.addEventListener('change', () => {
        if (state.fixReport) renderFix(state.fixReport);
      });
    }
    const copy = $('#fix-copy');
    if (copy) {
      copy.addEventListener('click', () => {
        if (!state.currentFix) return;
        copyText(state.currentFix.content).then((ok) => {
          toast(ok ? `Copied ${state.currentFix.file}.` : 'Could not copy the file.');
        });
      });
    }
    const download = $('#fix-download');
    if (download) {
      download.addEventListener('click', () => {
        if (!state.currentFix) return;
        const name = state.currentFix.file.split('/').pop();
        downloadFile(name, state.currentFix.content);
        toast(`Downloaded ${name}.`);
      });
    }
  }

  /* ------------------------------------------------------------------------
     Identity map
     ------------------------------------------------------------------------ */
  function renderIdentity(report) {
    const identity = OrbitHub.buildIdentity(report);
    const initialsElement = $('#identity-initials');
    if (initialsElement) initialsElement.textContent = identity.initials;
    const avatar = $('#identity-avatar');
    if (avatar) {
      if (identity.avatar) {
        avatar.src = identity.avatar;
        avatar.alt = identity.name;
        avatar.hidden = false;
      } else {
        avatar.removeAttribute('src');
        avatar.alt = '';
        avatar.hidden = true;
      }
    }
    const nodes = $('#identity-nodes');
    if (nodes) {
      nodes.innerHTML = identity.nodes.map((node) => `
        <span class="identity-node" style="--x:${node.x}%;--y:${node.y}%;--c:${esc(node.color)};--delay:${node.delay}ms" title="${esc(node.label)} · ${esc(node.value)}">
          <i></i><span>${esc(node.label)} <small>${esc(node.value)}</small></span>
        </span>`).join('');
    }
    const notes = $('#identity-notes');
    if (notes) {
      notes.innerHTML = identity.notes.map((note, index) => `
        <div class="identity-note">
          <span>0${index + 1}</span>
          <b>${esc(note.label)}</b>
          <p>${esc(note.text)}</p>
        </div>`).join('');
    }
    const hint = $('#identity-hint');
    if (hint) {
      hint.innerHTML = report.mode === 'live'
        ? `${icon('info')} Built from ${esc(report.repo.fullName)} and its owner profile.`
        : `${icon('info')} Sample profile shown until you scan a repository.`;
    }
  }

  function initIdentity() {
    const button = $('#identity-button');
    if (!button) return;
    button.addEventListener('click', () => {
      const report = state.report || state.demo;
      renderIdentity(report);
      toast(report.mode === 'live' ? 'Profile snapshot refreshed from the latest scan.' : 'Sample profile refreshed.');
    });
  }

  /* ------------------------------------------------------------------------
     Header, mobile menu, reveal, and pointer motion
     ------------------------------------------------------------------------ */
  function initHeader() {
    const header = $('#site-header');
    const progress = $('#scroll-progress');
    const links = $$('.main-nav a');
    const sections = links.map((link) => {
      const id = link.getAttribute('href');
      return id && id.startsWith('#') ? document.querySelector(id) : null;
    }).filter(Boolean);

    function onScroll() {
      const top = window.scrollY;
      if (header) header.classList.toggle('is-scrolled', top > 8);
      if (progress) {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        progress.style.width = (max > 0 ? Math.min(100, (top / max) * 100) : 0) + '%';
      }
      let active = null;
      sections.forEach((section) => {
        if (section.getBoundingClientRect().top <= 140) active = section;
      });
      links.forEach((link) => {
        link.classList.toggle('is-active', Boolean(active) && link.getAttribute('href') === '#' + active.id);
      });
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
  }

  function initMenu() {
    const toggle = $('#menu-toggle');
    const menu = $('#mobile-menu');
    if (!toggle || !menu) return;

    function open() {
      clearTimeout(state.menuTimer);
      menu.hidden = false;
      requestAnimationFrame(() => menu.classList.add('is-open'));
      toggle.setAttribute('aria-expanded', 'true');
      toggle.setAttribute('aria-label', 'Close menu');
      document.body.classList.add('menu-open');
    }

    function close(immediate) {
      menu.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open menu');
      document.body.classList.remove('menu-open');
      clearTimeout(state.menuTimer);
      if (immediate) {
        menu.hidden = true;
      } else {
        state.menuTimer = setTimeout(() => { menu.hidden = true; }, 260);
      }
    }

    toggle.addEventListener('click', () => {
      if (menu.classList.contains('is-open')) close();
      else open();
    });

    $$('a', menu).forEach((link) => link.addEventListener('click', () => close()));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menu.classList.contains('is-open')) close();
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1024) close(true);
    });
  }

  function initReveal() {
    const elements = $$('.reveal');
    if (!elements.length) return;
    if (reduceMotion.matches || !('IntersectionObserver' in window)) {
      elements.forEach((element) => element.classList.add('is-visible'));
      return;
    }
    elements.forEach((element, index) => {
      element.style.setProperty('--reveal-delay', `${(index % 4) * 60}ms`);
    });
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });
    elements.forEach((element) => observer.observe(element));
  }

  function initMagnetic() {
    if (reduceMotion.matches || !window.matchMedia('(pointer: fine)').matches) return;
    $$('.btn-magnetic').forEach((button) => {
      button.addEventListener('pointermove', (event) => {
        const rect = button.getBoundingClientRect();
        const x = event.clientX - rect.left - rect.width / 2;
        const y = event.clientY - rect.top - rect.height / 2;
        button.style.transform = `translate(${(x * 0.07).toFixed(1)}px, ${(y * 0.11).toFixed(1)}px)`;
      });
      button.addEventListener('pointerleave', () => { button.style.transform = ''; });
    });
  }

  function initTilt() {
    if (reduceMotion.matches || !window.matchMedia('(pointer: fine)').matches) return;
    $$('[data-tilt]').forEach((card) => {
      card.addEventListener('pointermove', (event) => {
        const rect = card.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        card.style.transform = `perspective(1000px) rotateX(${(-y * 2.6).toFixed(2)}deg) rotateY(${(x * 2.6).toFixed(2)}deg)`;
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
    });
  }

  /* ------------------------------------------------------------------------
     Contribution skyline embed
     The vendored 21st.dev component runs as-is in an iframe. We only size the
     frame to its content (so it never shows an inner scrollbar) and make the
     demo page backdrop transparent, so its card floats on the hero paper.
     ------------------------------------------------------------------------ */
  function initSkylineFrame() {
    const frame = $('#skyline-frame');
    if (!frame) return;
    let lastHeight = 0;
    let observer = null;
    let seenSection = null;

    const fit = () => {
      let doc;
      try {
        doc = frame.contentDocument;
      } catch (error) {
        return;
      }
      if (!doc || !doc.head) return;
      if (!doc.getElementById('orbit-embed-style')) {
        const style = doc.createElement('style');
        style.id = 'orbit-embed-style';
        style.textContent = 'html,body{background:transparent!important}.bg-background{background:transparent!important}';
        doc.head.appendChild(style);
      }
      const section = doc.querySelector('section');
      if (!section) return;
      /* The demo mounts after the iframe's load event, so the card is observed
         when it first appears rather than when the frame is wired up. Watching
         it keeps the tray snug across the flat/3D toggle. */
      if (observer && seenSection !== section) {
        seenSection = section;
        observer.observe(section);
      }
      const band = section.parentElement && section.parentElement.parentElement;
      let padding = 0;
      if (band) {
        const bandStyle = doc.defaultView.getComputedStyle(band);
        padding = (parseFloat(bandStyle.paddingTop) || 0) + (parseFloat(bandStyle.paddingBottom) || 0);
      }
      const height = Math.ceil(section.getBoundingClientRect().height + padding);
      if (height < 240) return;
      /* The demo animates its 3D chart only once the chart is visible, so an
         off-screen frame reports a half-built card. Until it paints, reserve the
         height its own layout math will land on (chart + stats + band padding)
         so the tray never collapses. */
      const canvas = doc.querySelector('canvas');
      const wrap = canvas && canvas.parentElement;
      const is3d = Boolean(doc.querySelector('button[aria-label="3D skyline"][aria-pressed="true"]'));
      const painted = !is3d || !wrap || wrap.getBoundingClientRect().height >= canvas.getBoundingClientRect().height * 0.7;
      if (!painted) {
        const width = wrap.clientWidth;
        if (!width) return;
        const chart = 0.628 * (width - 40) + 40;
        const reserved = Math.ceil(Math.max(Math.min(chart, width * 0.72, 620), Math.min(chart, 240)) + 226);
        if (Math.abs(reserved - lastHeight) < 2) return;
        lastHeight = reserved;
        frame.style.height = `${reserved}px`;
        return;
      }
      if (Math.abs(height - lastHeight) < 2) return;
      lastHeight = height;
      frame.style.height = `${height}px`;
    };

    const sync = () => {
      fit();
      requestAnimationFrame(fit);
    };

    /* The demo caches its chart height from whatever width it saw first. Inside
       an iframe that first pass can be undersized, and it only re-measures when
       its width changes — so nudge the frame by a pixel when the chart is still
       collapsed, then restore it on the next frame. */
    const kick = () => {
      let doc;
      try {
        doc = frame.contentDocument;
      } catch (error) {
        return;
      }
      if (!doc) return;
      const canvas = doc.querySelector('canvas');
      const wrap = canvas && canvas.parentElement;
      if (!wrap) return;
      const collapsed = wrap.getBoundingClientRect().height < canvas.getBoundingClientRect().height * 0.7;
      if (!collapsed) return;
      const width = frame.style.width;
      frame.style.width = 'calc(100% - 2px)';
      requestAnimationFrame(() => {
        frame.style.width = width;
        requestAnimationFrame(sync);
      });
    };

    const watch = () => {
      sync();
      const doc = frame.contentDocument;
      if (!doc) return;
      if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(sync).catch(() => {});
      if (observer) observer.disconnect();
      seenSection = null;
      if ('ResizeObserver' in window) {
        observer = new ResizeObserver(sync);
        observer.observe(doc.documentElement);
      }
      [160, 700, 1600, 3000].forEach((delay) => setTimeout(kick, delay));
    };

    frame.addEventListener('load', watch);
    if (frame.contentDocument && frame.contentDocument.readyState === 'complete') watch();
    window.addEventListener('resize', sync, { passive: true });

    /* The demo's chart animation is screen-driven, so nudge it the first time
       the tray scrolls into view and re-fit once it has painted. */
    if ('IntersectionObserver' in window) {
      const stage = frame.closest('.skyline-stage') || frame;
      const watcher = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          kick();
          sync();
        });
      }, { rootMargin: '200px' });
      watcher.observe(stage);
    }
  }

  /* ------------------------------------------------------------------------
     Liquid glass
     ------------------------------------------------------------------------ */
  function initLiquidGlass() {
    const engine = window.OrbitGlass;
    if (!engine || typeof engine.createLiquidGlass !== 'function') return;
    if (window.matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
    if (window.matchMedia('(prefers-contrast: more)').matches) return;

    const hosts = [
      {
        element: $('#header-glass'),
        options: { radius: 999, rim: 1.4, blur: 3, saturate: 1.3, reflect: true, promote: false },
      },
      {
        element: $('#toast-glass'),
        options: { radius: 999, rim: 1.2, blur: 8, saturate: 1.2, reflect: false, promote: false },
      },
      {
        element: $('#skyline-stage'),
        options: { radius: 30, rim: 1.35, blur: 1.2, saturate: 1.5, reflect: false, promote: false },
      },
    ];

    hosts.forEach(({ element, options }) => {
      if (!element) return;
      let glass;
      try {
        glass = engine.createLiquidGlass(element, options);
      } catch (error) {
        return;
      }
      if (!glass) return;
      const refresh = () => {
        try { glass.refresh(); } catch (error) { /* glass detached */ }
      };
      if ('ResizeObserver' in window) new ResizeObserver(refresh).observe(element);
      const frame = $('#skyline-frame');
      if (frame) frame.addEventListener('load', refresh);
    });
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  function init() {
    state.demo = OrbitHub.demoReport();
    renderSignals(state.demo, 'docs');
    renderIdentity(state.demo);
    fillGrid($('#cta-contrib'), 200, { accent: true });
    fillGrid($('#mobile-menu-grid'), 48, { accent: true });
    renderEmpty();
    initSignalTabs();
    initScan();
    initToken();
    initFix();
    initIdentity();
    initHeader();
    initMenu();
    initReveal();
    initMagnetic();
    initTilt();
    initSkylineFrame();
    initLiquidGlass();
    updateRateStatus();
    initBackendStatus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
