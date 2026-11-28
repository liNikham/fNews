/* ==========================================================================
   THE DEEP WALK — continuous reader renderer
   Four parts, one read: fact -> what it is really saying -> real-world
   ripple -> what you can do. No formula chapter, no machine tour, no frame.
   ========================================================================== */
(function () {
    'use strict';

    const CHAPTERS = [
        { key: 'what', num: '01', label: 'The fact', nav: 'Fact' },
        { key: 'meaning', num: '02', label: 'What it is really saying', nav: 'Really saying' },
        { key: 'ripple', num: '03', label: 'The real-world ripple', nav: 'Ripple' },
        { key: 'action', num: '04', label: 'What you can do', nav: 'Action' }
    ];

    const cache = new Map();
    let active = null;
    let scrollHandler = null;
    let rafId = null;

    // ----------------------------------------------------------------------
    // Safe text rendering
    // ----------------------------------------------------------------------

    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function plainText(value) {
        return String(value || '')
            .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$1')
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/[ \t]+/g, ' ')
            .trim();
    }

    function formatInline(text, terms) {
        let html = text
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');

        html = html.replace(/\u0000TERM(\d+)\u0000/g, function (match, index) {
            const term = terms[Number(index)];
            if (!term) return '';
            const definition = escapeHtml(term.def);
            return `<span class="glossary-term" tabindex="0" role="note" data-def="${definition}">${escapeHtml(term.term)}<span class="glossary-tip">${definition}</span></span>`;
        });
        return html;
    }

    function renderRichText(raw) {
        if (!raw) return '';
        const terms = [];
        const marked = String(raw).replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, function (match, term, definition) {
            const index = terms.length;
            terms.push({ term: term.trim(), def: definition.trim() });
            return `\u0000TERM${index}\u0000`;
        });

        const escaped = escapeHtml(marked);
        const blocks = escaped.split(/\n{2,}/);
        let html = '';

        blocks.forEach(function (block) {
            const lines = block.split('\n').map(function (line) { return line.trim(); }).filter(Boolean);
            if (!lines.length) return;

            let paragraph = [];
            let listType = null;
            let listItems = [];

            function flushParagraph() {
                if (paragraph.length) {
                    html += `<p>${formatInline(paragraph.join(' '), terms)}</p>`;
                    paragraph = [];
                }
            }

            function flushList() {
                if (listType && listItems.length) {
                    html += `<${listType}>${listItems.map(function (item) {
                        return `<li>${formatInline(item, terms)}</li>`;
                    }).join('')}</${listType}>`;
                }
                listType = null;
                listItems = [];
            }

            lines.forEach(function (line) {
                const bullet = line.match(/^[-•]\s+(.+)$/);
                const numbered = line.match(/^\d+[.)]\s+(.+)$/);
                if (bullet) {
                    flushParagraph();
                    if (listType !== 'ul') flushList();
                    listType = 'ul';
                    listItems.push(bullet[1]);
                } else if (numbered) {
                    flushParagraph();
                    if (listType !== 'ol') flushList();
                    listType = 'ol';
                    listItems.push(numbered[1]);
                } else {
                    flushList();
                    paragraph.push(line);
                }
            });

            flushParagraph();
            flushList();
        });

        return html;
    }

    function safeHttpUrl(url) {
        const raw = String(url || '').trim();
        if (!raw) return '';
        try {
            const parsed = new URL(raw, window.location.origin);
            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href;
        } catch (error) {
            // Ignore malformed URLs.
        }
        return '';
    }

    // ----------------------------------------------------------------------
    // Part renderers
    // ----------------------------------------------------------------------

    function chapterHeader(meta, data) {
        return `
            <div class="chapter-eyebrow">
                <span class="chapter-num">${meta.num}</span>
                <span class="chapter-label">${escapeHtml(meta.label)}</span>
            </div>
            <h3 class="chapter-title">${escapeHtml(data.title || meta.label)}</h3>
            ${data.kicker ? `<p class="chapter-kicker">${escapeHtml(data.kicker)}</p>` : ''}
            ${data.bridge ? `<div class="chapter-bridge">${renderRichText(data.bridge)}</div>` : ''}
        `;
    }

    function prose(body) {
        return `<div class="chapter-prose">${renderRichText(body)}</div>`;
    }

    function renderWhat(data) {
        return `${chapterHeader(CHAPTERS[0], data)}${prose(data.body)}`;
    }

    function verdictMeta(verdict) {
        const value = String(verdict || 'mixed').toLowerCase();
        if (value === 'information') return { label: 'Information', cls: 'signal-signal' };
        if (value === 'noise') return { label: 'Mostly noise', cls: 'signal-noise' };
        return { label: 'Mixed', cls: 'signal-mixed' };
    }

    function renderMeaning(data) {
        let html = chapterHeader(CHAPTERS[1], data);

        if (data.honest_translation) {
            html += `
                <div class="honest-translation">
                    <div class="translation-label">The honest translation</div>
                    <div class="translation-text">${renderRichText(data.honest_translation)}</div>
                </div>
            `;
        }

        const verdict = verdictMeta(data.verdict);
        if (data.verdict_reason) {
            html += `
                <div class="verdict-row">
                    <span class="signal-badge ${verdict.cls}">${verdict.label}</span>
                    <div class="verdict-reason">${renderRichText(data.verdict_reason)}</div>
                </div>
            `;
        }

        html += prose(data.body);
        return html;
    }

    function renderRipple(data) {
        let html = chapterHeader(CHAPTERS[2], data);
        if (data.intro) html += prose(data.intro);

        const sections = data.sections || [];
        if (sections.length) {
            html += '<div class="ripple-map">';
            sections.forEach(function (section) {
                html += `
                    <div class="ripple-stop">
                        <div class="ripple-marker"><span class="ripple-dot"></span></div>
                        <div class="ripple-content">
                            <div class="ripple-who">${escapeHtml(section.who)}</div>
                            <div class="chapter-prose ripple-prose">${renderRichText(section.body)}</div>
                        </div>
                    </div>
                `;
            });
            html += '</div>';
        }

        if (data.you) {
            html += `
                <div class="ripple-you">
                    <div class="ripple-you-label">Where you sit</div>
                    <div class="chapter-prose">${renderRichText(data.you)}</div>
                </div>
            `;
        }

        return html;
    }

    function renderAction(data) {
        let html = chapterHeader(CHAPTERS[3], data);
        if (data.body) html += prose(data.body);

        if (data.small_action) {
            html += `
                <div class="action-callout">
                    <div class="action-label">One small action this week</div>
                    <div class="action-text">${renderRichText(data.small_action)}</div>
                </div>
            `;
        }

        if (data.ignore && data.ignore.length) {
            html += `
                <div class="ignore-box">
                    <div class="action-label">What you can ignore</div>
                    <ul>${data.ignore.map(function (item) {
                        return `<li>${renderRichText(item)}</li>`;
                    }).join('')}</ul>
                </div>
            `;
        }

        if (data.durable_lesson) {
            html += `<div class="lesson-line">${renderRichText(data.durable_lesson)}</div>`;
        }

        return html;
    }

    function renderInvite() {
        const steps = [
            ['01', 'The fact', 'What actually happened, in plain language, with every financial term decoded where it appears.'],
            ['02', 'What it is really saying', 'The headline against the substance: who is speaking, what is omitted, and whether the urgency is earned.'],
            ['03', 'The real-world ripple', 'Who feels it from the bottom of the ladder to the top, across sectors, inside finance, and through the state and the world. Where you sit.'],
            ['04', 'What you can do', 'The long-term lesson, the blind spot it exposes, and one small action for this week.']
        ];
        return `
            <section class="walk-invite">
                <div class="walk-invite-kicker">The full walk covers</div>
                <h3 class="walk-invite-title">Four parts, one continuous read.</h3>
                <div class="walk-invite-grid">
                    ${steps.map(function (step) {
                        return `<div class="walk-invite-step"><span class="walk-invite-num">${step[0]}</span><div><strong>${step[1]}</strong><p>${step[2]}</p></div></div>`;
                    }).join('')}
                </div>
                <button type="button" class="btn btn-primary" onclick="triggerModalOnDemandSimplify()">Build the full walk</button>
            </section>
        `;
    }

    function renderChapter(meta, walk) {
        const data = walk[meta.key];
        if (!data) return '';
        let inner = '';
        switch (meta.key) {
            case 'what': inner = renderWhat(data); break;
            case 'meaning': inner = renderMeaning(data); break;
            case 'ripple': inner = renderRipple(data); break;
            case 'action': inner = renderAction(data); break;
            default: inner = '';
        }
        return `<section class="walk-chapter walk-chapter-${meta.key}" id="chapter-${meta.key}">${inner}</section>`;
    }

    // ----------------------------------------------------------------------
    // Header, banners, nav, scroll spy
    // ----------------------------------------------------------------------

    function availableChapters(walk) {
        return CHAPTERS.filter(function (meta) { return walk && walk[meta.key]; });
    }

    function setText(id, value) {
        const element = document.getElementById(id);
        if (element) element.textContent = value;
    }

    function sourceLabel(source, walk) {
        const meta = (walk && walk.meta) || {};
        if (meta.generator === 'local') return 'Offline walk';
        if (source === 'unexplained') return 'Not walked yet';
        if (meta.needs_rebuild || source === 'legacy') return 'Partial older walk';
        return 'Deep walk';
    }

    function bannerHtml(source, walk) {
        const meta = (walk && walk.meta) || {};
        if (meta.generator === 'local') {
            return `<div class="walk-banner banner-offline"><strong>Offline walk.</strong> The live AI could not be reached${meta.fallback_reason ? ` (${escapeHtml(meta.fallback_reason)})` : ''}. The real-world channels and questions are here; the story-specific reporting is not. Rebuild when the AI is available.</div>`;
        }
        if (source === 'unexplained') {
            return `<div class="walk-banner banner-unexplained"><strong>This story has not been walked yet.</strong> Start the Deep Walk to get the fact, the real meaning, the real-world ripple across society, and one useful next step.</div>`;
        }
        if (meta.needs_rebuild || source === 'legacy') {
            return `<div class="walk-banner banner-legacy"><strong>Partial older walk.</strong> This was rebuilt from an older analysis. The real-world ripple map is missing, and the older formula and frame chapters are gone. Rebuild it for the full four-part walk.</div>`;
        }
        return '';
    }

    function setHeader(article, walk, source) {
        const meta = (walk && walk.meta) || {};
        setText('modalCategory', article.category || 'Finance');
        setText('modalImportance', `Score ${article.importance_score || 8}/10`);
        setText('modalSource', `${article.source_name || 'Publisher'} • ${sourceLabel(source, walk)}`);

        const minutes = (walk && walk.reading_minutes) || 0;
        if (source === 'unexplained') {
            setText('modalReadTime', 'Summary only');
        } else {
            setText('modalReadTime', minutes ? `${minutes} min read` : 'Deep walk');
        }

        const title = document.getElementById('modalTitle');
        if (title) title.textContent = article.title || 'Financial story';

        const banner = document.getElementById('walkBanner');
        if (banner) banner.innerHTML = bannerHtml(source, walk || {});

        const link = document.getElementById('modalOriginalLink');
        const safeUrl = safeHttpUrl(article.link);
        if (link) {
            if (safeUrl) {
                link.href = safeUrl;
                link.style.display = '';
            } else {
                link.style.display = 'none';
            }
        }

        const simplifyBtn = document.getElementById('modalSimplifyBtn');
        if (simplifyBtn) {
            const label = simplifyBtn.querySelector('span');
            if (label) {
                const needsBuild = source === 'unexplained' || meta.needs_rebuild || source === 'legacy';
                label.textContent = needsBuild ? 'Build the full walk' : 'Re-walk with AI';
            }
            simplifyBtn.disabled = false;
        }
    }

    function resetProgress() {
        const fill = document.getElementById('walkProgress');
        if (fill) fill.style.width = '0%';
        const root = document.getElementById('walkScrollRoot');
        if (root) root.scrollTop = 0;
    }

    function updateSpy() {
        const root = document.getElementById('walkScrollRoot');
        const nav = document.getElementById('walkNav');
        if (!root || !nav) return;

        const chapters = Array.prototype.slice.call(root.querySelectorAll('.walk-chapter'));
        if (!chapters.length) return;

        const rootTop = root.getBoundingClientRect().top;
        let activeId = chapters[0].id;
        chapters.forEach(function (chapter) {
            const offset = chapter.getBoundingClientRect().top - rootTop;
            if (offset <= 120) activeId = chapter.id;
        });

        nav.querySelectorAll('.walk-nav-btn').forEach(function (button) {
            button.classList.toggle('active', button.dataset.target === activeId);
        });

        const activeButton = nav.querySelector('.walk-nav-btn.active');
        if (activeButton) {
            const navLeft = activeButton.offsetLeft;
            const navRight = navLeft + activeButton.offsetWidth;
            if (navLeft < nav.scrollLeft || navRight > nav.scrollLeft + nav.clientWidth) {
                nav.scrollTo({ left: navLeft - nav.clientWidth / 2 + activeButton.offsetWidth / 2, behavior: 'smooth' });
            }
        }

        const maxScroll = root.scrollHeight - root.clientHeight;
        const progress = maxScroll > 0 ? (root.scrollTop / maxScroll) * 100 : 0;
        const fill = document.getElementById('walkProgress');
        if (fill) fill.style.width = `${Math.max(0, Math.min(100, progress))}%`;
    }

    function bindReaderEvents() {
        const root = document.getElementById('walkScrollRoot');
        const nav = document.getElementById('walkNav');
        if (!root) return;

        if (scrollHandler) root.removeEventListener('scroll', scrollHandler);
        scrollHandler = function () {
            if (rafId) return;
            rafId = window.requestAnimationFrame(function () {
                rafId = null;
                updateSpy();
            });
        };
        root.addEventListener('scroll', scrollHandler, { passive: true });

        if (nav && !nav.dataset.bound) {
            nav.dataset.bound = '1';
            nav.addEventListener('click', function (event) {
                const button = event.target.closest('.walk-nav-btn');
                if (!button) return;
                const target = document.getElementById(button.dataset.target);
                if (!target) return;
                const rootRect = root.getBoundingClientRect();
                const targetRect = target.getBoundingClientRect();
                root.scrollTo({
                    top: root.scrollTop + (targetRect.top - rootRect.top) - 10,
                    behavior: 'smooth'
                });
            });
        }

        if (!root.dataset.glossaryBound) {
            root.dataset.glossaryBound = '1';
            root.addEventListener('click', function (event) {
                const chip = event.target.closest('.glossary-term');
                if (!chip) return;
                const wasOpen = chip.classList.contains('open');
                root.querySelectorAll('.glossary-term.open').forEach(function (element) {
                    element.classList.remove('open');
                });
                if (!wasOpen) chip.classList.add('open');
            });
            root.addEventListener('keydown', function (event) {
                if (event.key === 'Escape') {
                    root.querySelectorAll('.glossary-term.open').forEach(function (element) {
                        element.classList.remove('open');
                    });
                }
            });
        }
    }

    function teardownReader() {
        const root = document.getElementById('walkScrollRoot');
        if (root && scrollHandler) root.removeEventListener('scroll', scrollHandler);
        if (rafId) window.cancelAnimationFrame(rafId);
        scrollHandler = null;
        rafId = null;
    }

    // ----------------------------------------------------------------------
    // Public rendering API
    // ----------------------------------------------------------------------

    function showSkeleton(article) {
        active = null;
        setText('modalCategory', (article && article.category) || 'Finance');
        setText('modalImportance', `Score ${(article && article.importance_score) || 8}/10`);
        setText('modalSource', `${(article && article.source_name) || 'Publisher'} • Opening`);
        setText('modalReadTime', 'Deep walk');
        const title = document.getElementById('modalTitle');
        if (title) title.textContent = (article && article.title) || 'Financial story';

        const banner = document.getElementById('walkBanner');
        if (banner) banner.innerHTML = '';
        const nav = document.getElementById('walkNav');
        if (nav) nav.innerHTML = '';
        const body = document.getElementById('walkBody');
        if (body) {
            body.innerHTML = `
                <div class="walk-loading">
                    <div class="spinner"></div>
                    <div class="walk-loading-title">Opening the Deep Walk…</div>
                    <div class="walk-loading-sub">Fetching the fact, the framing, the real-world ripple, and the next step.</div>
                </div>
            `;
        }
        const simplifyBtn = document.getElementById('modalSimplifyBtn');
        if (simplifyBtn) simplifyBtn.disabled = true;
        resetProgress();

        const link = document.getElementById('modalOriginalLink');
        if (link) link.style.display = 'none';
    }

    function render(article, walk, source) {
        active = { article: article || {}, walk: walk || {}, source: source || 'deep' };
        setHeader(active.article, walk, active.source);

        const nav = document.getElementById('walkNav');
        const body = document.getElementById('walkBody');
        const chapters = availableChapters(walk);

        if (nav) {
            nav.innerHTML = chapters.map(function (meta) {
                return `<button type="button" class="walk-nav-btn" data-target="chapter-${meta.key}"><span class="walk-nav-num">${meta.num}</span><span>${escapeHtml(meta.nav)}</span></button>`;
            }).join('');
        }

        if (body) {
            body.innerHTML = chapters.map(function (meta) {
                return renderChapter(meta, walk);
            }).join('') + (active.source === 'unexplained' ? renderInvite() : '');
        }

        bindReaderEvents();
        resetProgress();
        window.setTimeout(updateSpy, 40);
    }

    function renderError(article, message, retry) {
        setText('modalSource', `${(article && article.source_name) || 'Publisher'} • Unavailable`);
        const nav = document.getElementById('walkNav');
        if (nav) nav.innerHTML = '';
        const body = document.getElementById('walkBody');
        if (body) {
            body.innerHTML = `
                <div class="walk-error">
                    <div class="walk-error-title">The walk could not open</div>
                    <div class="walk-error-text">${escapeHtml(message || 'The server did not return this story.')}</div>
                    <button type="button" class="btn btn-primary" id="walkRetryBtn">Retry</button>
                </div>
            `;
            const retryBtn = document.getElementById('walkRetryBtn');
            if (retryBtn && typeof retry === 'function') retryBtn.addEventListener('click', retry);
        }
        const simplifyBtn = document.getElementById('modalSimplifyBtn');
        if (simplifyBtn) simplifyBtn.disabled = false;
    }

    function close() {
        teardownReader();
        active = null;
    }

    function getReadableText() {
        if (!active || !active.walk) return '';
        const walk = active.walk;
        const parts = [active.article && active.article.title ? active.article.title : ''];

        CHAPTERS.forEach(function (meta) {
            const chapter = walk[meta.key];
            if (!chapter) return;
            parts.push(chapter.title || meta.label);
            if (chapter.bridge) parts.push(plainText(chapter.bridge));

            if (meta.key === 'meaning') {
                if (chapter.honest_translation) parts.push(plainText(chapter.honest_translation));
                if (chapter.verdict_reason) parts.push(plainText(chapter.verdict_reason));
                if (chapter.body) parts.push(plainText(chapter.body));
            } else if (meta.key === 'ripple') {
                if (chapter.intro) parts.push(plainText(chapter.intro));
                (chapter.sections || []).forEach(function (section) {
                    parts.push(section.who);
                    parts.push(plainText(section.body));
                });
                if (chapter.you) parts.push(plainText(chapter.you));
            } else if (meta.key === 'action') {
                if (chapter.body) parts.push(plainText(chapter.body));
                if (chapter.small_action) parts.push(plainText(chapter.small_action));
                (chapter.ignore || []).forEach(function (item) { parts.push(plainText(item)); });
                if (chapter.durable_lesson) parts.push(plainText(chapter.durable_lesson));
            } else if (chapter.body) {
                parts.push(plainText(chapter.body));
            }
        });

        return parts.filter(Boolean).join('. ');
    }

    async function fetchArticle(articleId) {
        if (cache.has(articleId)) return cache.get(articleId);
        const response = await fetch(`/api/article/${articleId}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        if (payload.status !== 'success' || !payload.walk) throw new Error('Malformed article payload');
        const value = {
            article: payload.article,
            walk: payload.walk,
            source: payload.walk_source || 'deep'
        };
        cache.set(articleId, value);
        return value;
    }

    function put(articleId, payload) {
        if (articleId && payload) cache.set(articleId, payload);
    }

    function invalidate(articleId) {
        cache.delete(articleId);
    }

    window.DeepWalk = {
        fetch: fetchArticle,
        put: put,
        invalidate: invalidate,
        showSkeleton: showSkeleton,
        render: render,
        renderError: renderError,
        close: close,
        getReadableText: getReadableText
    };
})();
