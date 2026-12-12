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
    controller: null,
    currentFix: null,
    toastTimer: null,
    menuTimer: null,
  };

  const SIGNAL_COPY = {
    docs: {
      title: 'Can a stranger understand this repo?',
      note: 'Documentation is the first trust signal. OrbitHub reads the README, license, setup path, and contribution guidance — then shows exactly what is missing.',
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
    if (!element) return;
    element.innerHTML = `${icon(iconName || 'check-circle')}<span>${esc(message)}</span>`;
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

  function initHero(report) {
    updateHero(report);
    fillGrid($('#hero-fallback'), 81);
    fillGrid($('#cta-contrib'), 200, { accent: true });
    fillGrid($('#mobile-menu-grid'), 48, { accent: true });
    fillGrid($('#dashboard-empty-grid'), 192);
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

  function reportMarkup(report) {
    const attention = report.findings.filter((finding) => finding.severity === 'high' || finding.severity === 'med').length;
    const avatar = report.repo.avatar
      ? `<img class="report-avatar" src="${esc(report.repo.avatar)}" alt="" loading="lazy" />`
      : `<span class="report-avatar report-avatar--fallback" aria-hidden="true">${initials(report.owner.name || report.repo.owner)}</span>`;
    const mode = report.mode === 'live' ? 'Live' : 'Sample';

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

    return `
      <article class="report" aria-label="Repository X-Ray report for ${esc(report.repo.fullName)}">
        <header class="report-head">
          <div class="report-repo">
            ${avatar}
            <div class="report-repo-copy">
              <p class="kicker">Repo X-Ray <span class="report-mode ${report.mode === 'live' ? 'is-live' : ''}">${mode}</span></p>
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

        <footer class="report-foot">
          <span>${icon('clock')} Scanned ${esc(formatDate(report.scannedAt))} · ${report.mode === 'live' ? 'public GitHub API' : 'sample data'}</span>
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
          `OrbitHub safe plan — ${report.repo.fullName}`,
          `Preview branch: orbithub/preview (not pushed)`,
          '',
          ...report.fixes.map((fix, index) => `${index + 1}. Add ${fix.file} — ${fix.why}`),
        ];
        copyText(lines.join('\n')).then((ok) => toast(ok ? 'Plan copied to clipboard.' : 'Could not copy the plan.'));
      });
    });
  }

  function renderReport(report) {
    state.report = report;
    const dashboard = $('#dashboard');
    if (dashboard) {
      dashboard.innerHTML = reportMarkup(report);
      bindReport(report);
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

      state.scanning = true;
      state.controller = new AbortController();
      button.disabled = true;
      button.classList.add('is-loading');
      const label = $('.btn-label', button);
      if (label) label.textContent = 'Scanning…';
      renderLoading(parsed.fullName);
      scrollToDashboard();

      try {
        const report = await OrbitHub.scanRepo({
          owner: parsed.owner,
          repo: parsed.repo,
          signal: state.controller.signal,
          onProgress: updateLoading,
        });
        renderReport(report);
        const remaining = report.rateLimit && report.rateLimit.remaining;
        toast(`X-Ray ready for ${parsed.fullName}${remaining !== null && remaining !== undefined ? ` · ${remaining} API calls left` : ''}`);
      } catch (error) {
        if (error && error.code === 'aborted') {
          renderEmpty();
          return;
        }
        renderScanError(error, parsed.fullName);
      } finally {
        state.scanning = false;
        state.controller = null;
        button.disabled = false;
        button.classList.remove('is-loading');
        if (label) label.textContent = 'Run X-Ray';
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
    if (status) status.classList.toggle('is-token', Boolean(token));
    if (text) {
      if (token) text.textContent = known ? `Token active · ${limit.remaining} requests left` : 'Token active · read-only';
      else text.textContent = known ? `Public API · ${limit.remaining} requests left` : 'Public API · 60 requests/hour';
    }
    if (button) button.textContent = token ? 'Update token' : 'Add token';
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
      select.innerHTML = fixes.map((fix) => `<option value="${esc(fix.id)}">${esc(fix.file)} — ${esc(fix.title)}</option>`).join('');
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
     Boot
     ------------------------------------------------------------------------ */
  function init() {
    state.demo = OrbitHub.demoReport();
    initHero(state.demo);
    renderSignals(state.demo, 'docs');
    renderIdentity(state.demo);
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
    updateRateStatus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
