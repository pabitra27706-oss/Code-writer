/* =============================================
   RECORDER.JS
   Canvas-based video recorder with:
   - 8 themes
   - 11 backgrounds
   - 11 aspect ratios / orientations
   - Watermark / branding
   - Minimap, activity bar, breadcrumb, remote indicator
   - Cursor styles, smooth scroll, typing-sound muxing
   - PNG frame capture
   ============================================= */

const Recorder = (function () {

    // ============================================================
    // BROWSER SUPPORT
    // ============================================================
    const BrowserSupport = {
        isSafari:  /^((?!chrome|android).)*safari/i.test(navigator.userAgent),
        isIOS:     /iPad|iPhone|iPod/.test(navigator.userAgent),
        isMobile:  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent),
        supportsMP4:  false,
        supportsWebM: false,
        preferredFormat: 'webm',
        availableFormats: [],

        init() {
            const mp4Types = [
                'video/mp4;codecs=avc1.42E01E',
                'video/mp4;codecs=h264',
                'video/mp4'
            ];
            for (const t of mp4Types) {
                if (window.MediaRecorder && MediaRecorder.isTypeSupported(t)) {
                    this.supportsMP4 = true;
                    this.availableFormats.push({ type: 'mp4', mime: t });
                    break;
                }
            }

            const webmTypes = [
                'video/webm;codecs=vp9',
                'video/webm;codecs=vp8',
                'video/webm'
            ];
            for (const t of webmTypes) {
                if (window.MediaRecorder && MediaRecorder.isTypeSupported(t)) {
                    this.supportsWebM = true;
                    this.availableFormats.push({ type: 'webm', mime: t });
                    break;
                }
            }

            if (this.isSafari && this.supportsMP4) {
                this.preferredFormat = 'mp4';
            } else if (this.supportsWebM) {
                this.preferredFormat = 'webm';
            } else if (this.supportsMP4) {
                this.preferredFormat = 'mp4';
            }
        },

        getMimeType(requestedFormat) {
            const found = this.availableFormats.find(f => f.type === requestedFormat);
            return found
                ? found.mime
                : (this.availableFormats[0] ? this.availableFormats[0].mime : null);
        },

        getRecommendedQuality() {
            if (this.isIOS)    return '1080p';
            if (this.isMobile) return '1080p';
            return '2k';
        }
    };

    BrowserSupport.init();

    // ============================================================
    // ASPECT RATIO PRESETS
    // ============================================================
    const AspectPresets = {
        'portrait-9-16':   { w: 1080, h: 1920, label: '9:16 Portrait'   },
        'landscape-16-9':  { w: 1920, h: 1080, label: '16:9 Landscape'  },
        'square-1-1':      { w: 1080, h: 1080, label: '1:1 Square'       },
        'portrait-4-5':    { w: 1080, h: 1350, label: '4:5 Portrait'     },
        'portrait-3-4':    { w: 1080, h: 1440, label: '3:4 Portrait'     },
        'landscape-4-3':   { w: 1440, h: 1080, label: '4:3 Landscape'    },
        // --- added round 2: more platform shapes ---
        'ultrawide-21-9':  { w: 2520, h: 1080, label: '21:9 Ultrawide'  },
        'landscape-16-10': { w: 1728, h: 1080, label: '16:10 Laptop'    },
        'landscape-3-2':   { w: 1620, h: 1080, label: '3:2 Classic'     },
        'portrait-2-3':    { w: 1080, h: 1620, label: '2:3 Photo'       },
        'portrait-19-5-9': { w: 1080, h: 2340, label: '19.5:9 Phone'    },
    };

    // ============================================================
    // QUALITY PRESETS
    // ============================================================
    const QualityPresets = {
        '720p': {
            label:       'HD 720p',
            bitrate:     2_500_000,
            fileSize:    '~25 MB/min',
            recommended: 'Fast drafts, WhatsApp/Telegram shares',
            warning:     ''
        },
        '1080p': {
            label:       'Full HD',
            bitrate:     5_000_000,
            fileSize:    '~50 MB/min',
            recommended: 'All devices',
            warning:     ''
        },
        '2k': {
            label:       '2K',
            bitrate:     10_000_000,
            fileSize:    '~100 MB/min',
            recommended: 'Desktop & tablets',
            warning:     'May be slower on older phones.'
        },
        '4k': {
            label:       '4K Ultra HD',
            bitrate:     18_000_000,
            fileSize:    '~180 MB/min',
            recommended: 'High-end devices',
            warning:     '4K uses high memory and may lag or fail on mobile.'
        }
    };

    // Code text is normalized to a 24 px Medium font at 1080p.
    // These scales MUST stay in step with the DOM preview sizes in
    // css/editor.css (--code-fs: 10 / 11 / 13 / 16 / 20 / 24 px), otherwise the
    // front preview and the recording visibly disagree — which is
    // exactly the "font size only works on the front" bug: the canvas
    // had its own, different scale table.
    //   xsmall   10px DOM  ratio .77
    //   small    11px DOM  ratio .85
    //   medium   13px DOM  ratio 1
    //   large    16px DOM  ratio 1.23
    //   xlarge   20px DOM  ratio 1.54
    //   xxlarge  24px DOM  ratio 1.85  (short lines / hooks / reels)
    const CODE_FONT_SIZE_SCALES = {
        xsmall:  0.77,
        small:   0.85,
        medium:  1,
        large:   1.23,
        xlarge:  1.54,
        xxlarge: 1.85
    };

    // ============================================================
    // BACKGROUNDS
    // ============================================================
    const BACKGROUNDS = {
        'solid-black':      { type: 'solid',    color: '#000000' },
        'solid-dark':       { type: 'solid',    color: '#0d1117' },
        'gradient-blue':    { type: 'gradient', stops: ['#0f0c29','#302b63','#24243e'], angle: 135 },
        'gradient-purple':  { type: 'gradient', stops: ['#1a0533','#7b2ff7','#f107a3'], angle: 135 },
        'gradient-green':   { type: 'gradient', stops: ['#0f3443','#34e89e','#0f3443'], angle: 160 },
        'gradient-sunset':  { type: 'gradient', stops: ['#1a1a2e','#e94560','#f5a623'], angle: 145 },
        'gradient-midnight':{ type: 'gradient', stops: ['#000000','#0f2027','#203a43','#2c5364'], angle: 180 },
        'mesh-dark':        { type: 'mesh',     colors: ['#0d1117','#1c2333','#161b22','#21262d'] },
        'mesh-purple':      { type: 'mesh',     colors: ['#1a0533','#2d1b69','#11001c','#4a0080'] },
        'dots-dark':        { type: 'dots',     bg: '#0d1117', dot: 'rgba(255,255,255,0.06)' },
        'custom-color':     { type: 'solid',    color: '#000000' },
    };

    // ============================================================
    // INTERNAL STATE
    // ============================================================
    let canvas       = null;
    let ctx          = null;
    let mediaRecorder = null;
    let chunks       = [];
    let rafId        = null;
    let recording    = false;
    let typingDone   = false;
    let lastFrameTime = 0;
    let smoothScroll = 0;
    let meshOffset   = 0; // for animated mesh
    let audioTrack   = null; // optional live AudioTrack (typing clicks) muxed into the video

    // Current theme colors (set from ThemeEngine)
    let C = {};

    let config = {
        width:      1080,
        height:     1920,
        fps:        30,
        bitrate:    5_000_000,
        format:     'webm',
        quality:    '1080p',
        aspect:     'portrait-9-16',
        fontSize:   'medium',
        background: 'solid-black',
        customBgColor: '#000000',
        theme:      'tokyo-night',
        cursorStyle:'line',
        showMinimap: false,
        watermark: {
            text:     '',
            position: 'bottom-right',
            opacity:  0.6
        },
        fontFamily: '"JetBrains Mono", Consolas, monospace',
        uiFont:     '"Inter", -apple-system, sans-serif',
    };

    // Layout metrics (computed)
    let L = {};
    let charW       = 0;
    let maxCharsPerRow = 0;
    let visibleRows = 0;
    let lineRowCounts = [];
    let lineStartRows = [];
    let fullDocumentRows = 0;

    // Animation state (synced from app.js)
    let state = {
        parsedData:   null,
        currentLine:  0,
        currentChar:  0,
        totalRevealed:0,
        totalChars:   0,
        fileName:     'index.js',
        language:     'JavaScript',
        scrollOffset: 0,
        symbol:       '',      // breadcrumb symbol (fn/class being typed in)
        _symbolLine:  -1,      // line the cached symbol was computed for
    };

    // ============================================================
    // SYNTAX COLOR MAP (built from theme)
    // ============================================================
    function buildSyntaxColorMap() {
        return {
            'keyword':         C.keyword    || C.text,
            'string':          C.string     || C.text,
            'number':          C.number     || C.text,
            'comment':         C.comment    || C.lineNum,
            'function':        C.func       || C.text,
            'title':           C.title      || C.text,
            'built_in':        C.built_in   || C.text,
            'literal':         C.literal    || C.text,
            'type':            C.type       || C.text,
            'params':          C.params     || C.text,
            'meta':            C.meta       || C.text,
            'attr':            C.attr       || C.text,
            'attribute':       C.attribute  || C.text,
            'selector-tag':    C.tag        || C.text,
            'selector-class':  C.string     || C.text,
            'selector-id':     C.func       || C.text,
            'variable':        C.variable   || C.text,
            'template-variable':C.variable  || C.text,
            'tag':             C.tag        || C.text,
            'name':            C.tag        || C.text,
            'operator':        C.operator   || C.text,
            'property':        C.property   || C.text,
            'punctuation':     C.punctuation|| C.text,
            'regexp':          C.regexp     || C.text,
            'symbol':          C.symbol     || C.text,
            'subst':           C.subst      || C.text,
        };
    }

    let syntaxColorMap = {};

    // ============================================================
    // INIT
    // ============================================================
    function init(opts) {
        if (opts) {
            // Quality
            if (opts.quality && QualityPresets[opts.quality]) {
                config.quality = opts.quality;
                config.bitrate = QualityPresets[opts.quality].bitrate;
            }

            // Aspect ratio
            if (opts.aspect && AspectPresets[opts.aspect]) {
                config.aspect = opts.aspect;
            }

            if (opts.fontSize && CODE_FONT_SIZE_SCALES[opts.fontSize]) {
                config.fontSize = opts.fontSize;
            }

            if (opts.format)      config.format      = opts.format;
            if (opts.fps)         config.fps         = opts.fps;
            if (opts.background)  config.background  = opts.background;
            if (opts.customBgColor) config.customBgColor = opts.customBgColor;
            if (opts.theme)       config.theme       = opts.theme;
            if (opts.cursorStyle) config.cursorStyle = opts.cursorStyle;
            if (opts.showMinimap !== undefined) config.showMinimap = opts.showMinimap;
            if (opts.watermark)   config.watermark   = { ...config.watermark, ...opts.watermark };
        }

        // Dimensions always follow the current aspect and quality.
        _computeDimensions();

        // Load theme colors
        C = ThemeEngine.getCanvasColors(config.theme);
        syntaxColorMap = buildSyntaxColorMap();

        // Create canvas
        canvas = document.createElement('canvas');
        canvas.width  = config.width;
        canvas.height = config.height;
        ctx = canvas.getContext('2d');

        computeLayout();
        measureChar();

        // A canvas created before the webfont arrives must be measured again.
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => {
                if (canvas && !recording) measureChar();
            }).catch(() => { /* non-critical */ });
        }
    }

    function _computeDimensions() {
        const aspect  = AspectPresets[config.aspect];
        const quality = config.quality;

        // Scale factor based on quality
        const scaleMap = { '720p': 2 / 3, '1080p': 1.0, '2k': 4 / 3, '4k': 2.0 };
        const scale    = scaleMap[quality] || 1.0;

        config.width  = Math.round(aspect.w * scale);
        config.height = Math.round(aspect.h * scale);
    }

    // ============================================================
    // LAYOUT
    // ============================================================
    function computeLayout() {
        const fullW = config.width;
        const fullH = config.height;

        // Every ratio uses the same normalized 1080p reference. In
        // particular, landscape output no longer gets a different font scale.
        const s = Math.min(fullW, fullH) / 1080;
        const fontScale = CODE_FONT_SIZE_SCALES[config.fontSize] || 1;
        const codePadTop = r(18 * fontScale * s);

        // The editor is a floating window inset from the frame edges,
        // like the DOM preview — NOT edge-to-edge. (The old shadow rect
        // started at y=-pad and overflowed the frame, so the chosen
        // background was almost entirely covered and the window had
        // no visible corners.) All drawing below uses window-relative
        // coordinates (L.W/L.H = window size) after a translate().
        const winPad = r(28 * s);
        const W = Math.max(1, fullW - winPad * 2);
        const H = Math.max(1, fullH - winPad * 2);
        const fontPx = r(24 * fontScale * s);

        L = {
            W, H, s,
            fullW, fullH,
            winX: winPad,
            winY: winPad,
            winR: r(14 * s),

            titleH:      r(44 * s),
            titlePadX:   r(14 * s),
            dotR:        r(6.5 * s),
            dotGap:      r(8 * s),
            titleFont:   r(13 * s),

            tabH:        r(38 * s),
            tabPadX:     r(16 * s),
            tabFont:     r(14 * s),
            tabAccent:   r(2.5 * s),

            // VS Code activity bar (left rail) + breadcrumb row.
            // Widths scale with the frame (s), NOT the code font size —
            // exactly like real VS Code.
            abW:         r(48 * s),
            breadcrumbH: r(24 * s),
            breadcrumbFont: r(12.5 * s),

            fontSize:    fontPx,
            lineH:       r(fontPx * 1.62),
            lineNumPadR: r(28 * s),
            lineNumGap:  r(10 * s),
            codePadTop:  codePadTop,
            codePadBottom: codePadTop,
            codePadR:    r(14 * s),

            sbW:         r(10 * s),
            sbPad:       r(3 * s),
            sbMinThumb:  r(32 * s),

            mmW:         config.showMinimap ? r(72 * s) : 0,

            statusH:     r(26 * s),
            statusFont:  r(12 * s),
            statusPadX:  r(14 * s),

            watermarkFont: r(22 * s),
            watermarkPad:  r(28 * s),

            cursorWidth: Math.max(1, r(2.2 * s)),
            cursorInset: r(2 * s),

            // Computed later
            lineNumW:     0,
            codeAreaY:    0,
            codeAreaH:    0,
            codeX:        0,
            codeW:        0,
            codeRight:    0,
            codeViewportW: 0,
            statusY:      0,
        };

        L.codeAreaY = L.titleH + L.tabH + L.breadcrumbH;
        L.codeAreaH = Math.max(1, H - L.codeAreaY - L.statusH);
        L.statusY   = H - L.statusH;
        // Code viewport excludes the activity rail on the left.
        L.codeViewportW = Math.max(1, W - L.abW - L.sbW - L.mmW);
        L.codeRight = L.abW + L.codeViewportW - L.codePadR;
    }

    function measureChar() {
        ctx.font = `${L.fontSize}px ${config.fontFamily}`;
        const sample = 'MMMMMMMMMM';
        const measured = ctx.measureText(sample).width / sample.length;
        charW = measured > 0 ? measured : L.fontSize * 0.6;
        recalcCodeMetrics();
    }

    function recalcCodeMetrics() {
        const digits = state.parsedData
            ? Math.max(2, String(state.parsedData.lines.length).length)
            : 2;

        L.lineNumW = r(digits * charW + L.lineNumPadR + L.lineNumGap);
        L.codeX    = L.abW + L.lineNumW;
        L.codeW    = Math.max(1, L.codeRight - L.codeX);
        maxCharsPerRow = Math.max(1, Math.floor(L.codeW / charW));
        visibleRows    = Math.max(1, Math.floor(
            (L.codeAreaH - L.codePadTop - L.codePadBottom) / L.lineH
        ));

        rebuildLineRowCache();
        if (state.parsedData) calcScroll();
    }

    function r(v) { return Math.round(v); }

    // All wrapping, cursor, scrolling, and scrollbar calculations use these
    // cached logical rows. A line always occupies at least one row, including
    // an empty line. The current cursor can occupy an additional row when a
    // line ends exactly on a wrap boundary.
    function rebuildLineRowCache() {
        const lines = state.parsedData ? state.parsedData.lines : [];
        lineRowCounts = lines.map(line => Math.max(1, Math.ceil(
            Math.max(0, line.charCount) / maxCharsPerRow
        )));
        lineStartRows = [];
        fullDocumentRows = 0;

        for (let i = 0; i < lines.length; i++) {
            lineStartRows.push(fullDocumentRows);
            fullDocumentRows += lineRowCounts[i];
        }
    }

    function getLineStartRow(lineIndex) {
        if (lineStartRows[lineIndex] !== undefined) return lineStartRows[lineIndex];

        let row = 0;
        const lines = state.parsedData ? state.parsedData.lines : [];
        for (let i = 0; i < lineIndex && i < lines.length; i++) {
            row += Math.max(1, Math.ceil(
                Math.max(0, lines[i].charCount) / maxCharsPerRow
            ));
        }
        return row;
    }

    function getCursorPosition(charCount) {
        if (!state.parsedData || !state.parsedData.lines.length) return null;

        const lines = state.parsedData.lines;
        const lineIndex = Math.max(0, Math.min(
            state.currentLine, lines.length - 1
        ));
        const line = lines[lineIndex];
        const requested = charCount === undefined ? state.currentChar : charCount;
        const chars = Math.max(0, Math.min(
            Math.floor(requested), line.charCount
        ));
        const startRow = getLineStartRow(lineIndex);
        const rowInLine = Math.floor(chars / maxCharsPerRow);

        return {
            lineIndex,
            chars,
            startRow,
            rowInLine,
            col: chars % maxCharsPerRow,
            row: startRow + rowInLine
        };
    }

    function getDocumentRowCount() {
        let rows = fullDocumentRows;
        const cursor = getCursorPosition();
        if (cursor && cursor.row >= rows) rows = cursor.row + 1;
        return Math.max(1, rows);
    }

    function getLineRenderRowCount(lineIndex) {
        const rows = lineRowCounts[lineIndex] || 1;
        if (lineIndex !== state.currentLine) return rows;

        const cursor = getCursorPosition();
        return cursor && cursor.lineIndex === lineIndex
            ? Math.max(rows, cursor.rowInLine + 1)
            : rows;
    }

    // ============================================================
    // STATE MANAGEMENT
    // ============================================================
    function setParsedData(data) {
        state.parsedData   = data;
        state.totalChars   = data.totalChars;
        state.currentLine  = 0;
        state.currentChar  = 0;
        state.totalRevealed = 0;
        state.scrollOffset  = 0;
        state.symbol        = '';
        state._symbolLine   = -1;
        smoothScroll        = 0;
        typingDone          = false;
        recalcCodeMetrics();
    }

    function setMeta(fn, lang) {
        state.fileName = fn   || 'untitled';
        state.language = lang || '';
    }

    // Breadcrumb symbol: last `function/class/def/... NAME` or
    // `const NAME =` at or above the current line. Kept in step with
    // the DOM preview logic in app.js (onLineComplete).
    const SYMBOL_PATTERNS = [
        /(?:function|class|def|fn|func|interface|enum|type)\s+([A-Za-z_$][\w$]*)/,
        /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/,
    ];

    function _lineText(tokens) {
        if (!tokens) return '';
        let out = '';
        for (const tk of tokens) if (tk.type === 'text') out += tk.char;
        return out;
    }

    function _refreshSymbol() {
        if (!state.parsedData || state._symbolLine === state.currentLine) return;
        state._symbolLine = state.currentLine;
        let found = '';
        const lines = state.parsedData.lines;
        for (let i = 0; i <= state.currentLine && i < lines.length; i++) {
            const text = _lineText(lines[i].tokens);
            for (const re of SYMBOL_PATTERNS) {
                const m = text.match(re);
                if (m) found = m[1];
            }
        }
        state.symbol = found;
    }

    function updateState(lineIdx, charCount, revealed, total) {
        state.currentLine   = lineIdx;
        state.currentChar   = charCount;
        state.totalRevealed = revealed;
        state.totalChars    = total;
        _refreshSymbol();
        calcScroll();
    }

    function setComplete(v) { typingDone = v; }

    function calcScroll() {
        const cursor = getCursorPosition();
        if (!cursor) return;

        const margin = Math.min(
            Math.max(2, Math.floor(visibleRows * 0.18)),
            Math.max(0, visibleRows - 1)
        );
        const needed = cursor.row - (visibleRows - margin - 1);
        const maxScroll = Math.max(0, getDocumentRowCount() - visibleRows);

        if (needed > state.scrollOffset) state.scrollOffset = needed;
        state.scrollOffset = Math.max(0, Math.min(state.scrollOffset, maxScroll));
    }

    // ============================================================
    // RECORDING CONTROL
    // ============================================================
    function startRecording() {
        return new Promise(async (resolve, reject) => {
            if (!canvas) {
                reject(new Error('Recorder not initialized'));
                return;
            }

            // Wait for the actual canvas font, then remeasure character cells.
            // This is required even when init() ran before JetBrains Mono loaded.
            try {
                if (document.fonts) {
                    if (document.fonts.load) {
                        await Promise.all([
                            document.fonts.load(`400 ${L.fontSize}px "JetBrains Mono"`),
                            document.fonts.load(`italic 400 ${L.fontSize}px "JetBrains Mono"`)
                        ]);
                    }
                    if (document.fonts.ready) await document.fonts.ready;
                }
            } catch (e) { /* non-critical */ }

            measureChar();
            chunks       = [];
            recording    = true;
            typingDone   = false;
            smoothScroll = 0;
            meshOffset   = 0;

            let stream;
            try {
                stream = canvas.captureStream(config.fps);
            } catch (e) {
                reject(new Error('captureStream unsupported: ' + e.message));
                return;
            }

            // Mux the typing-click audio track (if the user enabled
            // Sound) into the same stream. captureStream() alone is
            // video-only — that, plus app.js forcing sound off while
            // recording, is why recordings were always silent.
            const hasAudio = !!(audioTrack && audioTrack.readyState === 'live');
            if (hasAudio) {
                try { stream.addTrack(audioTrack); }
                catch (e) { /* fall through to video-only below */ }
            }

            mediaRecorder = _createMediaRecorder(stream, hasAudio);
            if (!mediaRecorder) {
                // Audio-capable muxers rejected: retry video-only.
                try {
                    mediaRecorder = _createMediaRecorder(canvas.captureStream(config.fps), false);
                } catch (e) { /* handled below */ }
            }
            if (!mediaRecorder) {
                reject(new Error('MediaRecorder failed: no supported mimeType for ' + config.format));
                return;
            }

            mediaRecorder.ondataavailable = e => {
                if (e.data && e.data.size > 0) chunks.push(e.data);
            };

            mediaRecorder.start(100);
            lastFrameTime = performance.now();
            tick(performance.now());
            resolve();
        });
    }

    // Try mimeTypes in order (audio-capable first when we have an
    // audio track). Returns null if the browser rejects them all.
    function _createMediaRecorder(stream, withAudio) {
        const candidates = [];
        if (withAudio) {
            if (config.format === 'mp4') {
                candidates.push(
                    'video/mp4;codecs=avc1.640028,mp4a.40.2',
                    'video/mp4;codecs=avc1,mp4a',
                    'video/mp4'
                );
            } else {
                candidates.push(
                    'video/webm;codecs=vp9,opus',
                    'video/webm;codecs=vp8,opus',
                    'video/webm'
                );
            }
        }
        const preferred = BrowserSupport.getMimeType(config.format);
        if (preferred) candidates.push(preferred);
        candidates.push('');

        for (const mime of candidates) {
            try {
                if (mime && typeof MediaRecorder.isTypeSupported === 'function'
                        && !MediaRecorder.isTypeSupported(mime)) continue;
                return new MediaRecorder(stream, {
                    mimeType: mime || undefined,
                    videoBitsPerSecond: config.bitrate,
                    ...(withAudio ? { audioBitsPerSecond: 128000 } : {}),
                });
            } catch (e) { /* try next candidate */ }
        }
        return null;
    }

    /** Attach (or detach, with null) a live typing-sound AudioTrack
        to be muxed into the next recording. */
    function setAudioTrack(track) {
        audioTrack = track || null;
    }

    /** Change the code font size. Works before init (stored in config),
        on an existing canvas, and even mid-recording (the render loop
        reads the layout each frame). This is what makes the setting
        actually apply to recordings, matching the DOM preview. */
    function setFontSize(size) {
        if (!CODE_FONT_SIZE_SCALES[size]) return;
        config.fontSize = size;
        if (!canvas || !ctx) return;
        computeLayout();
        measureChar();
    }

    function stopRecording() {
        return new Promise(resolve => {
            recording = false;

            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = null;
            }

            if (!mediaRecorder || mediaRecorder.state === 'inactive') {
                const type = _blobType();
                resolve(chunks.length ? new Blob(chunks, { type }) : null);
                return;
            }

            mediaRecorder.onstop = () => {
                const type = mediaRecorder.mimeType || _blobType();
                const blob = new Blob(chunks, { type });
                mediaRecorder = null;
                resolve(blob);
            };

            mediaRecorder.stop();
        });
    }

    function _blobType() {
        return config.format === 'mp4' ? 'video/mp4' : 'video/webm';
    }

    function isRecording() { return recording; }

    // ============================================================
    // RENDER LOOP
    // ============================================================
    function tick(ts) {
        if (!recording) return;

        const interval = 1000 / config.fps;
        if (ts - lastFrameTime >= interval) {
            lastFrameTime = ts - ((ts - lastFrameTime) % interval);
            render();
        }

        rafId = requestAnimationFrame(tick);
    }

    function render() {
        // Smooth scroll interpolation
        smoothScroll += (state.scrollOffset - smoothScroll) * 0.16;
        if (Math.abs(smoothScroll - state.scrollOffset) < 0.04) {
            smoothScroll = state.scrollOffset;
        }

        // Animate mesh offset
        meshOffset += 0.3;

        // Background fills the whole frame; the editor window floats
        // inset on top of it (window-relative drawing via translate).
        drawBackground();

        ctx.save();
        ctx.translate(L.winX, L.winY);
        drawEditorShadow(); // base fill + soft shadow, before clipping

        // Clip everything else to the window's rounded corners.
        rrect(0, 0, L.W, L.H, L.winR);
        ctx.clip();
        drawTitleBar();
        drawActivityBar();
        drawTabBar();
        drawBreadcrumb();
        drawCode();
        drawScrollbar();
        if (config.showMinimap) drawMinimap();
        drawStatusBar();
        if (config.watermark && config.watermark.text) drawWatermark();
        ctx.restore();
    }

    // ============================================================
    // BACKGROUND
    // ============================================================
    // Static backgrounds (solid / gradient / dots) are painted once
    // to an offscreen canvas and blitted per frame. Repainting a
    // full-frame gradient — or thousands of dots — every frame at
    // 30 fps competed with the typing timers and the MediaRecorder
    // encoder, another source of lurchy recorded typing. The
    // animated 'mesh' background stays live.
    let bgCache = null;
    let bgCacheKey = '';

    function _getBackgroundCache() {
        const bg = BACKGROUNDS[config.background] || BACKGROUNDS['solid-black'];
        if (bg.type === 'mesh') return null;
        const key = [config.background, config.customBgColor, L.fullW, L.fullH].join('|');
        if (bgCache && bgCacheKey === key) return bgCache;
        bgCache = document.createElement('canvas');
        bgCache.width = L.fullW;
        bgCache.height = L.fullH;
        const realCtx = ctx;
        ctx = bgCache.getContext('2d');
        _paintBackground();
        ctx = realCtx;
        bgCacheKey = key;
        return bgCache;
    }

    function drawBackground() {
        const cached = _getBackgroundCache();
        if (cached) {
            ctx.drawImage(cached, 0, 0);
            return;
        }
        _paintBackground();
    }

    function _paintBackground() {
        const bg = BACKGROUNDS[config.background] || BACKGROUNDS['solid-black'];
        // Full frame (not window-relative): drawn before translate().
        const W  = L.fullW || config.width;
        const H  = L.fullH || config.height;

        // Handle custom color
        if (config.background === 'custom-color') {
            ctx.fillStyle = config.customBgColor || '#000000';
            ctx.fillRect(0, 0, W, H);
            return;
        }

        if (bg.type === 'solid') {
            ctx.fillStyle = bg.color;
            ctx.fillRect(0, 0, W, H);

        } else if (bg.type === 'gradient') {
            const angle = (bg.angle || 135) * Math.PI / 180;
            const x1    = W / 2 - Math.cos(angle) * W / 2;
            const y1    = H / 2 - Math.sin(angle) * H / 2;
            const x2    = W / 2 + Math.cos(angle) * W / 2;
            const y2    = H / 2 + Math.sin(angle) * H / 2;

            const grad = ctx.createLinearGradient(x1, y1, x2, y2);
            const stops = bg.stops;
            stops.forEach((color, i) => {
                grad.addColorStop(i / (stops.length - 1), color);
            });
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, W, H);

        } else if (bg.type === 'mesh') {
            // Base color
            ctx.fillStyle = bg.colors[0] || '#0d1117';
            ctx.fillRect(0, 0, W, H);

            // Draw animated radial blobs
            const blobs = [
                { x: W * 0.2, y: H * 0.2, r: W * 0.6, c: bg.colors[1] || '#1c2333' },
                { x: W * 0.8, y: H * 0.5, r: W * 0.5, c: bg.colors[2] || '#161b22' },
                { x: W * 0.4, y: H * 0.8, r: W * 0.55,c: bg.colors[3] || '#21262d' },
            ];

            blobs.forEach((blob, i) => {
                const offsetX = Math.sin((meshOffset + i * 40) * 0.008) * W * 0.04;
                const offsetY = Math.cos((meshOffset + i * 60) * 0.006) * H * 0.04;

                const grad = ctx.createRadialGradient(
                    blob.x + offsetX, blob.y + offsetY, 0,
                    blob.x + offsetX, blob.y + offsetY, blob.r
                );
                grad.addColorStop(0, blob.c + 'aa');
                grad.addColorStop(1, 'transparent');
                ctx.fillStyle = grad;
                ctx.fillRect(0, 0, W, H);
            });

        } else if (bg.type === 'dots') {
            ctx.fillStyle = bg.bg || '#0d1117';
            ctx.fillRect(0, 0, W, H);

            const spacing = r(28 * L.s);
            const dotR    = r(1.5 * L.s);

            ctx.fillStyle = bg.dot || 'rgba(255,255,255,0.06)';
            for (let x = spacing; x < W; x += spacing) {
                for (let y = spacing; y < H; y += spacing) {
                    ctx.beginPath();
                    ctx.arc(x, y, dotR, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
    }

    // ============================================================
    // EDITOR SHADOW (glow behind editor window)
    // ============================================================
    function drawEditorShadow() {
        // Window-relative (already translated): exactly the window rect.
        ctx.save();
        ctx.shadowColor   = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur    = r(42 * L.s);
        ctx.shadowOffsetY = r(10 * L.s);

        ctx.fillStyle = C.editorBg || '#1a1b26';
        rrect(0, 0, L.W, L.H, L.winR);
        ctx.fill();
        ctx.restore();
    }

    // ============================================================
    // TITLE BAR
    // ============================================================
    function drawTitleBar() {
        const h = L.titleH;

        ctx.fillStyle = C.titleBar || C.editorBg;
        ctx.fillRect(0, 0, L.W, h);

        ctx.fillStyle = C.titleBorder || C.editorBg;
        ctx.fillRect(0, h - 1, L.W, 1);

        const cy = h / 2;
        const sx = L.titlePadX + L.dotR;
        const dotColors = [C.dotRed, C.dotYellow, C.dotGreen];

        for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            ctx.arc(sx + i * (L.dotR * 2 + L.dotGap), cy, L.dotR, 0, Math.PI * 2);
            ctx.fillStyle = dotColors[i];
            ctx.fill();
        }

        ctx.font         = `500 ${L.titleFont}px ${config.uiFont}`;
        ctx.fillStyle    = C.muted || '#484f58';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(state.fileName + ' — CodeType Studio', L.W / 2, cy);
        ctx.textAlign = 'left';
    }

    // ============================================================
    // TAB BAR
    // ============================================================
    function drawTabBar() {
        const y  = L.titleH;
        const h  = L.tabH;
        const x0 = L.abW; // tabs start right of the activity bar

        ctx.fillStyle = C.tabBg || C.editorBg;
        ctx.fillRect(x0, y, L.W - x0, h);
        ctx.fillStyle = C.titleBorder || C.editorBg;
        ctx.fillRect(x0, y + h - 1, L.W - x0, 1);

        ctx.font = `${L.tabFont}px ${config.uiFont}`;
        const tw  = ctx.measureText(state.fileName).width;
        const tabW = Math.min((L.W - x0) * 0.55, tw + L.tabPadX * 2 + r(28 * L.s));

        // Active tab background
        ctx.fillStyle = C.tabActive || C.editorBg;
        ctx.fillRect(x0, y, tabW, h);

        // Tab accent line
        ctx.fillStyle = C.tabAccent || '#58a6ff';
        ctx.fillRect(x0, y + h - L.tabAccent - 1, tabW, L.tabAccent);

        // Tab right border
        ctx.fillStyle = C.titleBorder || '#101014';
        ctx.fillRect(x0 + tabW, y, 1, h);

        // File name text
        ctx.font         = `${L.tabFont}px ${config.uiFont}`;
        ctx.fillStyle    = C.white || '#e6edf3';
        ctx.textBaseline = 'middle';
        ctx.textAlign    = 'left';
        ctx.fillText(state.fileName, x0 + L.tabPadX, y + h / 2);

        // Close × symbol
        ctx.fillStyle = C.muted || '#484f58';
        ctx.fillText('×', x0 + tabW - L.tabPadX * 0.8, y + h / 2);
    }

    // ============================================================
    // ACTIVITY BAR (VS Code left rail) + BREADCRUMB
    // Icons are drawn as simple strokes so the recording reads
    // "VS Code" on every platform (no emoji/font dependence).
    // ============================================================
    function drawActivityBar() {
        const x = 0, y = L.titleH, w = L.abW;
        const h = L.H - L.titleH - L.statusH;

        ctx.fillStyle = C.titleBar || C.editorBar || C.editorBg;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = C.titleBorder || C.editorBg;
        ctx.fillRect(x + w - 1, y, 1, h);

        const cx = x + w / 2;
        const box = r(20 * L.s);              // icon glyph box
        const step = r(46 * L.s);             // vertical spacing
        const topY = y + r(14 * L.s) + box / 2;
        const muted = C.lineNum || C.muted || '#484f58';
        const active = C.text || '#e6edf3';

        ctx.lineWidth = Math.max(1, r(1.6 * L.s));
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const icons = ['files', 'search', 'branch', 'run', 'extensions'];
        icons.forEach((name, i) => {
            _activityIcon(name, cx, topY + i * step, box, i === 0 ? active : muted);
        });
        // Active indicator (files is the selected view, like VS Code)
        ctx.fillStyle = active;
        ctx.fillRect(x, topY - box / 2, Math.max(1, r(2 * L.s)), box);

        // Bottom: account + gear
        _activityIcon('account', cx, y + h - step * 1.55, box, muted);
        _activityIcon('gear',    cx, y + h - r(18 * L.s) - box / 2, box, muted);
    }

    function _activityIcon(name, cx, cy, box, color) {
        const u = box / 20; // unit: design icons on a 20x20 grid
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.beginPath();
        switch (name) {
            case 'files':
                ctx.strokeRect(cx - 6 * u, cy - 7 * u, 11 * u, 13 * u);
                ctx.moveTo(cx - 2 * u, cy - 7 * u);
                ctx.lineTo(cx - 2 * u, cy + 3 * u);
                ctx.lineTo(cx + 7 * u, cy + 3 * u);
                ctx.lineTo(cx + 7 * u, cy - 3 * u);
                ctx.closePath();
                break;
            case 'search':
                ctx.arc(cx - 2 * u, cy - 2 * u, 5.5 * u, 0, Math.PI * 2);
                ctx.moveTo(cx + 2 * u, cy + 2 * u);
                ctx.lineTo(cx + 7 * u, cy + 7 * u);
                break;
            case 'branch':
                ctx.arc(cx - 4 * u, cy - 5 * u, 2.4 * u, 0, Math.PI * 2);
                ctx.arc(cx - 4 * u, cy + 6 * u, 2.4 * u, 0, Math.PI * 2);
                ctx.arc(cx + 5 * u, cy - 5 * u, 2.4 * u, 0, Math.PI * 2);
                ctx.moveTo(cx - 4 * u, cy - 2.6 * u);
                ctx.lineTo(cx - 4 * u, cy + 3.6 * u);
                ctx.moveTo(cx + 5 * u, cy - 2.6 * u);
                ctx.lineTo(cx + 5 * u, cy + 1 * u);
                ctx.quadraticCurveTo(cx + 5 * u, cy + 6 * u, cx - 1.6 * u, cy + 6 * u);
                break;
            case 'run':
                ctx.moveTo(cx - 4 * u, cy - 6 * u);
                ctx.lineTo(cx + 6 * u, cy);
                ctx.lineTo(cx - 4 * u, cy + 6 * u);
                ctx.closePath();
                // play+bug: small bug dot under the triangle is skipped;
                // the triangle alone reads as Run & Debug at video size.
                break;
            case 'extensions':
                ctx.strokeRect(cx - 7 * u, cy - 7 * u, 6 * u, 6 * u);
                ctx.strokeRect(cx + 1 * u, cy - 7 * u, 6 * u, 6 * u);
                ctx.strokeRect(cx - 7 * u, cy + 1 * u, 6 * u, 6 * u);
                ctx.strokeRect(cx + 1 * u, cy + 1 * u, 6 * u, 6 * u);
                break;
            case 'account':
                ctx.arc(cx, cy - 3.5 * u, 3.6 * u, 0, Math.PI * 2);
                ctx.moveTo(cx - 6.5 * u, cy + 7.5 * u);
                ctx.quadraticCurveTo(cx, cy + 0.5 * u, cx + 6.5 * u, cy + 7.5 * u);
                break;
            case 'gear':
                ctx.arc(cx, cy, 3.2 * u, 0, Math.PI * 2);
                for (let i = 0; i < 8; i++) {
                    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
                    ctx.moveTo(cx + Math.cos(a) * 4.6 * u, cy + Math.sin(a) * 4.6 * u);
                    ctx.lineTo(cx + Math.cos(a) * 7.2 * u, cy + Math.sin(a) * 7.2 * u);
                }
                break;
        }
        ctx.stroke();
    }

    function drawBreadcrumb() {
        const y = L.titleH + L.tabH;
        const x0 = L.abW;

        ctx.fillStyle = C.editorBg || '#1a1b26';
        ctx.fillRect(x0, y, L.W - x0, L.breadcrumbH);

        ctx.font         = `${L.breadcrumbFont}px ${config.uiFont}`;
        ctx.fillStyle    = C.muted || C.lineNum || '#484f58';
        ctx.textBaseline = 'middle';
        ctx.textAlign    = 'left';

        const tx = x0 + L.tabPadX;
        const ty = y + L.breadcrumbH / 2;
        ctx.fillText(state.fileName, tx, ty);

        if (state.symbol) {
            const fw = ctx.measureText(state.fileName).width;
            ctx.fillText('›', tx + fw + r(8 * L.s), ty);
            const sw = ctx.measureText('›').width;
            ctx.fillStyle = C.lineNumActive || C.text || '#a9b1d6';
            ctx.fillText(state.symbol, tx + fw + r(8 * L.s) + sw + r(8 * L.s), ty);
        }
    }

    // ============================================================
    // CODE AREA
    // ============================================================
    function drawCode() {
        if (!state.parsedData) return;

        const lines = state.parsedData.lines;
        const cursor = getCursorPosition();

        ctx.save();
        ctx.beginPath();
        ctx.rect(L.abW, L.codeAreaY, L.codeViewportW, L.codeAreaH);
        ctx.clip();

        for (let li = 0; li < lines.length && li <= state.currentLine; li++) {
            const line = lines[li];
            const startRow = getLineStartRow(li);
            const rows = getLineRenderRowCount(li);

            // Use the same row coordinates as rendering and scrolling. During
            // easing, a fractional row may be partially visible; at rest the
            // strict bounds prevent clipped slivers at either edge.
            if (startRow + rows <= smoothScroll) continue;
            if (startRow >= smoothScroll + visibleRows) break;

            const firstOff = startRow - smoothScroll;
            const show = li < state.currentLine
                ? line.charCount
                : (cursor && cursor.lineIndex === li ? cursor.chars : 0);

            // Highlight the physical row containing the shared cursor position.
            if (li === state.currentLine && cursor && cursor.lineIndex === li) {
                const hlOff = cursor.row - smoothScroll;
                if (hlOff > -1 && hlOff < visibleRows) {
                    const hlY = L.codeAreaY + L.codePadTop + hlOff * L.lineH;
                    ctx.fillStyle = C.currentLine || 'rgba(255,255,255,0.04)';
                    ctx.fillRect(L.abW, hlY, L.codeViewportW, L.lineH);
                }
            }

            // Line number belongs to the first row of a wrapped logical line.
            if (firstOff > -1 && firstOff < visibleRows) {
                const lnY = L.codeAreaY + L.codePadTop + firstOff * L.lineH + L.lineH / 2;
                ctx.fillStyle    = (li === state.currentLine)
                    ? (C.lineNumActive || '#c0caf5')
                    : (C.lineNum      || '#363b54');
                ctx.textAlign    = 'right';
                ctx.font         = `${L.fontSize}px ${config.fontFamily}`;
                ctx.textBaseline = 'middle';
                ctx.fillText(String(li + 1), L.abW + L.lineNumW - L.lineNumPadR, lnY);
                ctx.textAlign = 'left';
            }

            renderTokens(line.tokens, show, startRow);
            if (li === state.currentLine) {
                const nextChar = cursor ? _charAt(line.tokens, cursor.chars) : '';
                drawCursor(show, nextChar);
            }
        }

        ctx.restore();
    }

    function renderTokens(tokens, maxChars, startRow) {
        if (maxChars <= 0 || !tokens) return;

        let drawn = 0;
        const colorStack = [{ color: C.text || '#a9b1d6', italic: false }];

        ctx.font         = `${L.fontSize}px ${config.fontFamily}`;
        renderTokens._font = ctx.font;
        ctx.textAlign    = 'left';
        ctx.textBaseline = 'middle';

        for (let i = 0; i < tokens.length && drawn < maxChars; i++) {
            const tk = tokens[i];

            if (tk.type === 'open') {
                const cls = _hljsClass(tk.value);
                const color = cls ? (syntaxColorMap[cls] || C.text) : C.text;
                colorStack.push({ color, italic: cls === 'comment' });

            } else if (tk.type === 'close') {
                if (colorStack.length > 1) colorStack.pop();

            } else if (tk.type === 'text') {
                // Derive both coordinates from the character index. This is
                // the inverse of getCursorPosition() and avoids the old
                // right-edge condition that wrapped at a different column.
                const rowInLine = Math.floor(drawn / maxCharsPerRow);
                const col = drawn % maxCharsPerRow;
                const off = startRow + rowInLine - smoothScroll;

                if (off > -1 && off < visibleRows) {
                    const x = L.codeX + col * charW;
                    const y = L.codeAreaY + L.codePadTop + off * L.lineH + L.lineH / 2;
                    const style = colorStack[colorStack.length - 1];
                    const inComment = colorStack.some(item => item.italic);
                    const fontStyle = inComment ? 'italic ' : '';

                    // Only touch ctx.font when the style actually
                    // changes (setting it per-char forces re-parsing).
                    const wantFont = `${fontStyle}${L.fontSize}px ${config.fontFamily}`;
                    if (wantFont !== renderTokens._font) {
                        ctx.font = wantFont;
                        renderTokens._font = wantFont;
                    }
                    ctx.fillStyle = style.color || C.text || '#a9b1d6';
                    // A tab occupies one deterministic monospace cell here;
                    // drawing it as a space prevents an unpredictable advance.
                    ctx.fillText(tk.char === '\t' ? ' ' : tk.char, x, y);
                }

                drawn++;
            }
        }
    }

    // ============================================================
    // CURSOR
    // ============================================================
    // Visible char at index in a token list (for the block cursor).
    function _charAt(tokens, idx) {
        if (!tokens) return '';
        let n = 0;
        for (const tk of tokens) {
            if (tk.type === 'text') {
                if (n === idx) return tk.char;
                n++;
            }
        }
        return '';
    }

    function drawCursor(chars, nextChar) {
        const cursor = getCursorPosition(chars);
        if (!cursor) return;

        const off = cursor.row - smoothScroll;
        if (off <= -1 || off >= visibleRows) return;

        // Blink when done
        const blink = typingDone
            ? (Math.floor(performance.now() / 530) % 2 === 0)
            : true;
        if (!blink) return;

        const x  = L.codeX + cursor.col * charW;
        const y  = L.codeAreaY + L.codePadTop + off * L.lineH;
        const cColor = C.cursor || '#c0caf5';
        const inset = L.cursorInset;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        switch (config.cursorStyle) {
            case 'block': {
                // Solid block like VS Code: filled cell with the actual
                // character under the cursor knocked out in the editor
                // colour (previously a '█' glyph was stamped on top,
                // which read as a blob and hid the character).
                ctx.fillStyle = cColor;
                ctx.fillRect(x, y + inset, charW, L.lineH - inset * 2);
                if (nextChar && nextChar !== ' ' && nextChar !== '\t') {
                    ctx.fillStyle    = C.editorBg || '#1a1b26';
                    ctx.font         = `${L.fontSize}px ${config.fontFamily}`;
                    ctx.textBaseline = 'middle';
                    ctx.fillText(nextChar, x, y + L.lineH / 2);
                }
                break;
            }
            case 'underline': {
                const uh = Math.max(1, r(2.5 * L.s));
                ctx.fillStyle = cColor;
                ctx.fillRect(x, y + L.lineH - uh - inset, charW, uh);
                break;
            }
            case 'line':
            default: {
                ctx.fillStyle = cColor;
                ctx.fillRect(
                    x, y + inset, L.cursorWidth, L.lineH - inset * 2
                );
                break;
            }
        }
    }

    // ============================================================
    // SCROLLBAR
    // ============================================================
    function drawScrollbar() {
        if (!state.parsedData) return;

        const totalRows = getDocumentRowCount();
        if (totalRows <= visibleRows) return;

        const tX = L.W - L.sbW - L.mmW;
        const tY = L.codeAreaY;
        const tH = L.codeAreaH;

        ctx.fillStyle = C.scrollTrack || 'rgba(255,255,255,0.02)';
        ctx.fillRect(tX, tY, L.sbW, tH);

        const ratio  = visibleRows / totalRows;
        const thumbH = Math.min(tH, Math.max(L.sbMinThumb, tH * ratio));
        const maxSc  = totalRows - visibleRows;
        const pos    = maxSc > 0 ? Math.max(0, Math.min(1, smoothScroll / maxSc)) : 0;
        const thumbY = tY + pos * (tH - thumbH);

        ctx.fillStyle = C.scrollThumb || 'rgba(255,255,255,0.10)';
        rrect(
            tX + L.sbPad,
            thumbY,
            L.sbW - L.sbPad * 2,
            thumbH,
            (L.sbW - L.sbPad * 2) / 2
        );
        ctx.fill();
    }

    // ============================================================
    // MINIMAP
    // ============================================================
    function drawMinimap() {
        if (!state.parsedData || L.mmW <= 0) return;

        const lines = state.parsedData.lines;
        const x     = L.W - L.mmW;
        const y     = L.codeAreaY;
        const w     = L.mmW;
        const h     = L.codeAreaH;
        const totalRows = getDocumentRowCount();
        const rowH = h / totalRows;
        const pad = r(4 * L.s);
        const maxWidth = Math.max(1, w - pad * 2);

        // Background
        ctx.fillStyle = _hexAlpha(C.editorBar || '#16161e', 0.8);
        ctx.fillRect(x, y, w, h);

        // Left border
        ctx.fillStyle = C.titleBorder || '#101014';
        ctx.fillRect(x, y, Math.max(1, r(L.s)), h);

        // The viewport indicator uses wrapped rows, just like the scrollbar.
        const maxScroll = Math.max(0, totalRows - visibleRows);
        const viewH = Math.min(h, (visibleRows / totalRows) * h);
        const viewY = y + (Math.min(smoothScroll, maxScroll) / totalRows) * h;
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(x, viewY, w, viewH);

        // Mini lines retain their logical-line positions on the wrapped grid.
        lines.forEach((line, i) => {
            if (i > state.currentLine) return;

            const startRow = getLineStartRow(i);
            const rows = lineRowCounts[i] || 1;
            const ly = y + startRow * rowH;
            const lineH = rows * rowH;
            const lw = Math.min(maxWidth, (line.charCount / 60) * maxWidth);
            const barW = Math.min(maxWidth, Math.max(r(2 * L.s), lw));

            ctx.fillStyle = i === state.currentLine
                ? _hexAlpha(C.tabAccent || '#58a6ff', 0.6)
                : _hexAlpha(C.text || '#a9b1d6', 0.3);

            ctx.fillRect(
                x + pad,
                ly + lineH * 0.2,
                barW,
                Math.max(0.5, lineH * 0.6)
            );
        });
    }

    // ============================================================
    // STATUS BAR
    // ============================================================
    function drawStatusBar() {
        const y = L.statusY;
        const h = L.statusH;

        ctx.fillStyle = C.statusBg || C.editorBar;
        ctx.fillRect(0, y, L.W, h);

        ctx.fillStyle = C.statusBorder || C.editorBg;
        ctx.fillRect(0, y, L.W, 1);

        const mid = y + h / 2;
        ctx.font         = `${L.statusFont}px ${config.uiFont}`;
        ctx.textBaseline = 'middle';
        ctx.fillStyle    = C.muted || '#484f58';

        // VS Code "remote window" indicator block (far-left, accent bg)
        const remoteW = r(30 * L.s);
        ctx.fillStyle = C.tabAccent || '#58a6ff';
        ctx.fillRect(0, y, remoteW, h);
        ctx.fillStyle = C.editorBg || '#1a1b26';
        ctx.textAlign = 'center';
        ctx.font = `700 ${r(11 * L.s)}px ${config.uiFont}`;
        ctx.fillText('><', remoteW / 2, mid);
        ctx.font = `${L.statusFont}px ${config.uiFont}`;
        ctx.fillStyle = C.muted || '#484f58';

        // Left items
        ctx.textAlign = 'left';
        ctx.fillText(state.language, remoteW + L.statusPadX, mid);

        const langW = ctx.measureText(state.language).width;
        ctx.fillText('UTF-8', remoteW + L.statusPadX + langW + r(20 * L.s), mid);

        // Right items
        ctx.textAlign = 'right';
        const pos   = `Ln ${state.currentLine + 1}, Col ${state.currentChar + 1}`;
        ctx.fillText(pos, L.W - L.statusPadX, mid);

        const posW = ctx.measureText(pos).width;
        ctx.fillText('Spaces: 4', L.W - L.statusPadX - posW - r(24 * L.s), mid);

        ctx.textAlign = 'left';
    }

    // ============================================================
    // WATERMARK
    // ============================================================
    function drawWatermark() {
        const wm = config.watermark;
        if (!wm || !wm.text) return;

        ctx.font         = `600 ${L.watermarkFont}px ${config.uiFont}`;
        ctx.textBaseline = 'middle';
        ctx.globalAlpha  = wm.opacity || 0.6;

        const tw  = ctx.measureText(wm.text).width;
        const pad = L.watermarkPad;
        const mid = L.watermarkFont / 2 + r(4 * L.s);

        let x, y;
        switch (wm.position) {
            case 'top-left':
                x = pad;
                y = pad + mid;
                break;
            case 'top-right':
                x = L.W - pad - tw;
                y = pad + mid;
                break;
            case 'bottom-left':
                x = pad;
                y = L.statusY - pad - mid;
                break;
            case 'bottom-right':
            default:
                x = L.W - pad - tw;
                y = L.statusY - pad - mid;
                break;
        }

        // Background pill
        const pillPad = r(8 * L.s);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        rrect(
            x - pillPad, y - mid, tw + pillPad * 2,
            L.watermarkFont + r(8 * L.s), r(6 * L.s)
        );
        ctx.fill();

        // Text
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.fillText(wm.text, x, y);

        ctx.globalAlpha = 1;
        ctx.textAlign   = 'left';
    }

    // ============================================================
    // HELPERS
    // ============================================================
    function rrect(x, y, w, h, rad) {
        rad = Math.min(rad, Math.abs(w) / 2, Math.abs(h) / 2);
        if (rad < 0) rad = 0;
        if (w <= 0 || h <= 0) return;

        ctx.beginPath();
        ctx.moveTo(x + rad, y);
        ctx.lineTo(x + w - rad, y);
        ctx.arcTo(x + w, y,     x + w, y + rad,     rad);
        ctx.lineTo(x + w, y + h - rad);
        ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
        ctx.lineTo(x + rad, y + h);
        ctx.arcTo(x,     y + h, x,     y + h - rad, rad);
        ctx.lineTo(x,     y + rad);
        ctx.arcTo(x,     y,     x + rad, y,          rad);
        ctx.closePath();
    }

    function _hljsClass(tag) {
        const m = tag.match(/class="([^"]+)"/);
        if (!m) return null;
        for (const c of m[1].split(/\s+/)) {
            if (c.startsWith('hljs-')) return c.substring(5);
        }
        return null;
    }

    function _hexAlpha(hex, alpha) {
        // Add alpha to a hex color by returning rgba. Non-#rrggbb
        // inputs (rgba() strings, named colors) would otherwise
        // produce rgba(NaN,NaN,NaN,a), which canvas silently ignores.
        if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
        try {
            const r = parseInt(hex.slice(1, 3), 16);
            const g = parseInt(hex.slice(3, 5), 16);
            const b = parseInt(hex.slice(5, 7), 16);
            return `rgba(${r},${g},${b},${alpha})`;
        } catch (e) {
            return hex;
        }
    }

    /** Render the current frame and capture it as a PNG blob
        (thumbnail / README still). Works mid-animation and on the
        final frame after a recording. */
    function capturePNG() {
        return new Promise(resolve => {
            if (!canvas || !ctx) { resolve(null); return; }
            render();
            canvas.toBlob(b => resolve(b), 'image/png');
        });
    }

    function isSupported() {
        return !!(
            window.MediaRecorder &&
            HTMLCanvasElement.prototype.captureStream
        );
    }

    function getCanvas()  { return canvas; }
    function getConfig()  { return config; }

    // ============================================================
    // PUBLIC API
    // ============================================================
    return {
        init,
        setParsedData,
        setMeta,
        updateState,
        setComplete,
        startRecording,
        stopRecording,
        setAudioTrack,
        setFontSize,
        capturePNG,
        isRecording,
        isSupported,
        getCanvas,
        getConfig,
        getBrowserSupport:  () => BrowserSupport,
        getQualityPresets:  () => QualityPresets,
        getAspectPresets:   () => AspectPresets,
        getBackgrounds:     () => BACKGROUNDS,
    };

})();