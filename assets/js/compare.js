function escapeHtml(str) {
    if (str === undefined || str === null) return "";
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function buildLinesHtml(lines, matched) {
    let gutterLines = [];
    let codeLines = [];
    for (let i = 0; i < lines.length; i++) {
        let num = i + 1;
        let isMatched = matched && matched[i];
        let text = lines[i] === undefined || lines[i] === null ? "" : lines[i];
        let safe = escapeHtml(text);
        let lineClass = 'line' + (isMatched ? '' : (safe === '' ? ' empty' : ' diff'));
        gutterLines.push("<div class='gutter-line'>" + num + "</div>");
        codeLines.push("<div class='" + lineClass + "' data-line='" + num + "'>" + (safe === '' ? '' : safe) + "</div>");
    }
    return { gutter: gutterLines.join(''), code: codeLines.join('') };
}

// Compute LCS and return matched boolean arrays for a and b
function computeLCS(a, b) {
    // normalize lines for comparison so whitespace differences don't break matching
    function normalizeLine(s) {
        if (s === undefined || s === null) return '';
        return String(s).trim().replace(/\s+/g, ' ');
    }
    let m = a.length, n = b.length;
    let aNorm = Array(m);
    let bNorm = Array(n);
    for (let i = 0; i < m; i++) aNorm[i] = normalizeLine(a[i]);
    for (let j = 0; j < n; j++) bNorm[j] = normalizeLine(b[j]);

    let dp = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) {
        for (let j = n - 1; j >= 0; j--) {
            if (aNorm[i] !== '' && aNorm[i] === bNorm[j]) dp[i][j] = 1 + dp[i+1][j+1];
            else dp[i][j] = Math.max(dp[i+1][j], dp[i][j+1]);
        }
    }
    let i = 0, j = 0;
    let matchedA = Array(m).fill(false);
    let matchedB = Array(n).fill(false);
    while (i < m && j < n) {
        if (aNorm[i] !== '' && aNorm[i] === bNorm[j]) {
            matchedA[i] = true;
            matchedB[j] = true;
            i++; j++;
        } else if (dp[i+1][j] >= dp[i][j+1]) {
            i++;
        } else {
            j++;
        }
    }
    return { matchedA, matchedB };
}

function syncScroll(src, targets) {
    src.addEventListener('scroll', function() {
        targets.forEach(function(t) { if (t) t.scrollTop = src.scrollTop; });
    });
}

function renderEditors(a, b, matchedA, matchedB, showSummary) {
    let left = buildLinesHtml(a, matchedA);
    let right = buildLinesHtml(b, matchedB);

    // render code panels as contenteditable so user can paste directly into them
    let html = "<div class='editor-container'>" +
        "<div class='editor' id='editorA'>" +
            "<div class='header'>1. Kod</div>" +
            "<div class='body'>" +
                "<div class='gutter' id='gutterA'>" + left.gutter + "</div>" +
                "<div class='code-panel' id='codeA' contenteditable='true' spellcheck='false'>" + left.code + "</div>" +
            "</div>" +
        "</div>" +
        "<div class='editor' id='editorB'>" +
            "<div class='header'>2. Kod</div>" +
            "<div class='body'>" +
                "<div class='gutter' id='gutterB'>" + right.gutter + "</div>" +
                "<div class='code-panel' id='codeB' contenteditable='true' spellcheck='false'>" + right.code + "</div>" +
            "</div>" +
        "</div>" +
    "</div>";

    if (showSummary) {
        html += "<div class='diff-summary'><h3>Farklı Satırlar</h3>";
        for (let i = 0; i < a.length; i++) {
            if (!matchedA[i]) {
                let n = i + 1;
                let leftLine = a[i] === '' ? '(boş)' : escapeHtml(a[i]);
                html += "<div class='diff-entry' data-side='a' data-line='" + n + "'>" +
                        "<div class='meta'>1. Kod Satır: " + n + "</div>" +
                        "<div class='diff-line removed'>- " + leftLine + "</div>" +
                    "</div>";
            }
        }
        for (let j = 0; j < b.length; j++) {
            if (!matchedB[j]) {
                let n = j + 1;
                let rightLine = b[j] === '' ? '(boş)' : escapeHtml(b[j]);
                html += "<div class='diff-entry' data-side='b' data-line='" + n + "'>" +
                        "<div class='meta'>2. Kod Satır: " + n + "</div>" +
                        "<div class='diff-line added'>+ " + rightLine + "</div>" +
                    "</div>";
            }
        }
        html += "</div>";
    }

    return html;
}

function compare() {
    // read content directly from editable code panels if present, otherwise fallback
    let codeAEl = document.getElementById('codeA');
    let codeBEl = document.getElementById('codeB');
    let rawA = '';
    let rawB = '';
    if (codeAEl && codeBEl) {
        // use innerText to preserve line breaks
        rawA = codeAEl.innerText || '';
        rawB = codeBEl.innerText || '';
    } else {
        // fallback to hidden textareas (if any)
        let ta1 = document.getElementById('text1');
        let ta2 = document.getElementById('text2');
        rawA = ta1 ? ta1.value : '';
        rawB = ta2 ? ta2.value : '';
    }
    let a = rawA.split('\n');
    let b = rawB.split('\n');

    // use LCS to find matching lines so moved/shifted blocks don't mark everything as different
    let { matchedA, matchedB } = computeLCS(a, b);

    let out = document.getElementById('output');

    // check for empty inputs
    function allEmpty(arr) { return arr.length === 0 || arr.every(function(s){ return String(s).trim() === ''; }); }
    let emptyA = allEmpty(a);
    let emptyB = allEmpty(b);

    // if both empty -> show editors (empty) and a message saying no comparison
    if (emptyA && emptyB) {
        out.innerHTML = renderEditors(a, b, [], [], false) + "<div style='padding:10px;margin-top:12px;background:#fff4e6;border-radius:6px;text-align:center;'>Karşılaştırma yok — her iki alan da boş.</div>";
        // wire up editable handlers and scroll sync
        let gutterA = document.getElementById('gutterA');
        let gutterB = document.getElementById('gutterB');
        let codeA = document.getElementById('codeA');
        let codeB = document.getElementById('codeB');
        if (codeA && codeB && gutterA && gutterB) {
            syncScroll(codeA, [codeB, gutterA, gutterB]);
            syncScroll(codeB, [codeA, gutterA, gutterB]);
            syncScroll(gutterA, [gutterB, codeA, codeB]);
            syncScroll(gutterB, [gutterA, codeA, codeB]);
        }
        return;
    }

    // if everything matched (and not both empty) -> show editors and a success message
    let allMatched = matchedA.length > 0 && matchedB.length > 0 && matchedA.every(Boolean) && matchedB.every(Boolean);
    if (allMatched) {
        out.innerHTML = renderEditors(a, b, matchedA, matchedB, false) + "<div style='padding:10px;margin-top:12px;background:#d4f7d8;border-radius:6px;text-align:center;'>✔ İki kod tamamen aynı!</div>";
        let gutterA = document.getElementById('gutterA');
        let gutterB = document.getElementById('gutterB');
        let codeA = document.getElementById('codeA');
        let codeB = document.getElementById('codeB');
        if (codeA && codeB && gutterA && gutterB) {
            syncScroll(codeA, [codeB, gutterA, gutterB]);
            syncScroll(codeB, [codeA, gutterA, gutterB]);
            syncScroll(gutterA, [gutterB, codeA, codeB]);
            syncScroll(gutterB, [gutterA, codeA, codeB]);
        }
        return;
    }

    // default: show editors with summary of differences
    out.innerHTML = renderEditors(a, b, matchedA, matchedB, true);

    let gutterA = document.getElementById('gutterA');
    let gutterB = document.getElementById('gutterB');
    let codeA = document.getElementById('codeA');
    let codeB = document.getElementById('codeB');

    if (codeA && codeB && gutterA && gutterB) {
        syncScroll(codeA, [codeB, gutterA, gutterB]);
        syncScroll(codeB, [codeA, gutterA, gutterB]);
        syncScroll(gutterA, [gutterB, codeA, codeB]);
        syncScroll(gutterB, [gutterA, codeA, codeB]);
    }

    // clicking a summary entry scrolls both panes to that line
    document.querySelectorAll('.diff-entry').forEach(function(el) {
        el.addEventListener('click', function() {
            let ln = parseInt(el.getAttribute('data-line'), 10);
            let targetA = document.querySelector("#codeA .line[data-line='" + ln + "']");
            let targetB = document.querySelector("#codeB .line[data-line='" + ln + "']");
            if (targetA) targetA.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (targetB) targetB.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
    });
}

document.addEventListener('DOMContentLoaded', function() {
    let btn = document.getElementById('compareBtn');
    if (btn) btn.addEventListener('click', compare);
    // Ctrl+Enter triggers compare
    ['text1','text2'].forEach(function(id){
        let t = document.getElementById(id);
        if (t) t.addEventListener('keydown', function(e){ if (e.ctrlKey && e.key === 'Enter') compare(); });
    });

    // live preview is handled directly in the editable code panels; set up focus styles and basic keyboard helpers
    function setupEditableHandlers() {
        let codeA = document.getElementById('codeA');
        let codeB = document.getElementById('codeB');
        if (!codeA || !codeB) return;

        // ensure keyboard paste (Ctrl+V) works naturally — browser handles it inside contenteditable.
        // add keyboard helper: Ctrl+Enter in code panel triggers compare
        [codeA, codeB].forEach(function(el){
            el.addEventListener('keydown', function(e){ if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); compare(); } });
        });
    }

    // initial preview on load using empty editors
    (function initialPreview(){
        let a = [];
        let b = [];
        document.getElementById('output').innerHTML = renderEditors(a, b, [], [], false);
        // after rendering, wire up editable handlers
        setupEditableHandlers();
    })();

    // after any compare rendering we need to reattach handlers — wrap original compare to call setupEditableHandlers
    let originalCompare = compare;
    compare = function() {
        originalCompare();
        // reattach editable handlers after re-render
        setupEditableHandlers();
    };
});
