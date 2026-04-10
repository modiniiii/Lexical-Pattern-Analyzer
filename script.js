/* ============================================================
   LEXICAL PATTERN ANALYZER — script.js
   Full DFA implementation: transition function, tokenizer,
   symbol table, frequency analysis, DFA state animation.
   ============================================================ */

"use strict";

// ──────────────────────────────────────────────────────────
//  1. TOKEN TYPES
// ──────────────────────────────────────────────────────────
const TT = {
    INTEGER:     "INTEGER",
    FLOAT:       "FLOAT",
    KEYWORD:     "KEYWORD",
    IDENTIFIER:  "IDENTIFIER",
    OPERATOR:    "OPERATOR",
    STRING:      "STRING",
    PUNCTUATION: "PUNCTUATION",
    ERROR:       "ERROR"
};

// ──────────────────────────────────────────────────────────
//  2. DFA STATES
// ──────────────────────────────────────────────────────────
const STATE = {
    START:        "START",
    IN_INT:       "IN_INT",
    IN_FLOAT_DOT: "IN_FLOAT_DOT",   // seen digits then '.'
    IN_FLOAT:     "IN_FLOAT",       // seen digits.digits
    IN_IDENT:     "IN_IDENT",
    IN_OP:        "IN_OP",
    IN_STR_DQ:    "IN_STR_DQ",      // inside "..."
    IN_STR_SQ:    "IN_STR_SQ",      // inside '...'
    ACCEPT:       "ACCEPT",
    ERROR:        "ERROR"
};

// ──────────────────────────────────────────────────────────
//  3. LANGUAGE DEFINITION
// ──────────────────────────────────────────────────────────
const KEYWORDS = new Set([
    "int","float","char","bool","void","string",
    "if","else","elif","while","for","do",
    "return","break","continue","pass",
    "def","class","import","from","as",
    "and","or","not","in","is",
    "True","False","None","null","true","false",
    "print","input","len","range","then","end"
]);

const MULTI_OPS = new Set([
    "==","!=","<=",">=","++","--","**","//",
    "+=","-=","*=","/=","->","=>","&&","||","<<"
]);

const SINGLE_OP_CHARS  = new Set("+-*/=<>!&|%^~@");
const PUNCTUATION_CHARS = new Set("(){}[];:,.");

// DFA-state → SVG element ID mapping
const STATE_TO_SVG = {
    [TT.INTEGER]:     "state-q1",
    [TT.FLOAT]:       "state-q2",
    [TT.IDENTIFIER]:  "state-q3",
    [TT.KEYWORD]:     "state-kw",
    [TT.OPERATOR]:    "state-q4",
    [TT.STRING]:      "state-q5",
    [TT.ERROR]:       "state-err",
};

// ──────────────────────────────────────────────────────────
//  4. DFA TRANSITION FUNCTION  δ(state, char) → next_state
// ──────────────────────────────────────────────────────────
function delta(state, ch) {
    switch (state) {
        case STATE.START:
            if (isDigit(ch))              return STATE.IN_INT;
            if (isLetter(ch) || ch==='_') return STATE.IN_IDENT;
            if (SINGLE_OP_CHARS.has(ch))  return STATE.IN_OP;
            if (ch === '"')               return STATE.IN_STR_DQ;
            if (ch === "'")               return STATE.IN_STR_SQ;
            if (PUNCTUATION_CHARS.has(ch))return STATE.ACCEPT;  // immediate accept
            if (isWhitespace(ch))         return STATE.ACCEPT;
            return STATE.ERROR;

        case STATE.IN_INT:
            if (isDigit(ch)) return STATE.IN_INT;
            if (ch === '.')  return STATE.IN_FLOAT_DOT;
            return STATE.ACCEPT;  // anything else → end of integer

        case STATE.IN_FLOAT_DOT:
            if (isDigit(ch)) return STATE.IN_FLOAT;
            return STATE.ACCEPT;  // e.g. "3." → valid float

        case STATE.IN_FLOAT:
            if (isDigit(ch)) return STATE.IN_FLOAT;
            return STATE.ACCEPT;

        case STATE.IN_IDENT:
            if (isAlNum(ch) || ch==='_') return STATE.IN_IDENT;
            return STATE.ACCEPT;

        case STATE.IN_OP:
            // handled by multi-op lookahead; default single-op
            return STATE.ACCEPT;

        case STATE.IN_STR_DQ:
            if (ch === '"') return STATE.ACCEPT;
            return STATE.IN_STR_DQ;

        case STATE.IN_STR_SQ:
            if (ch === "'") return STATE.ACCEPT;
            return STATE.IN_STR_SQ;

        default:
            return STATE.ERROR;
    }
}

// ──────────────────────────────────────────────────────────
//  5. CHARACTER HELPERS
// ──────────────────────────────────────────────────────────
const isDigit      = c => c >= '0' && c <= '9';
const isLetter     = c => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
const isAlNum      = c => isDigit(c) || isLetter(c);
const isWhitespace = c => c === ' ' || c === '\t' || c === '\n' || c === '\r';

// ──────────────────────────────────────────────────────────
//  6. CLASSIFY final state → TokenType
// ──────────────────────────────────────────────────────────
function classify(value, finalState) {
    if (finalState === STATE.IN_INT)                       return TT.INTEGER;
    if (finalState === STATE.IN_FLOAT_DOT
     || finalState === STATE.IN_FLOAT)                     return TT.FLOAT;
    if (finalState === STATE.IN_IDENT) {
        return KEYWORDS.has(value) ? TT.KEYWORD : TT.IDENTIFIER;
    }
    if (finalState === STATE.IN_OP)                        return TT.OPERATOR;
    if (finalState === STATE.IN_STR_DQ
     || finalState === STATE.IN_STR_SQ)                    return TT.STRING;
    if (PUNCTUATION_CHARS.has(value))                      return TT.PUNCTUATION;
    if (isWhitespace(value))                               return null; // skip whitespace
    return TT.ERROR;
}

// ──────────────────────────────────────────────────────────
//  7. DESCRIPTIONS
// ──────────────────────────────────────────────────────────
const DESCRIPTIONS = {
    [TT.INTEGER]:     "Integer constant — sequence of decimal digits",
    [TT.FLOAT]:       "Floating-point constant — digits with decimal point",
    [TT.KEYWORD]:     "Reserved word — has special meaning in the language",
    [TT.IDENTIFIER]:  "Identifier — user-defined name (variable, function, etc.)",
    [TT.OPERATOR]:    "Operator — arithmetic, relational or logical symbol",
    [TT.STRING]:      "String literal — sequence of characters in quotes",
    [TT.PUNCTUATION]: "Punctuation — delimiter or structural symbol",
    [TT.ERROR]:       "Lexical error — character/sequence not in the language",
};

const DFA_STATE_NAMES = {
    [TT.INTEGER]:     "q₁ (IN_INT → ACCEPT)",
    [TT.FLOAT]:       "q₂ (IN_FLOAT → ACCEPT)",
    [TT.IDENTIFIER]:  "q₃ (IN_IDENT → ACCEPT)",
    [TT.KEYWORD]:     "q₃ₖ (IN_IDENT → KW_CHECK → ACCEPT)",
    [TT.OPERATOR]:    "q₄ (IN_OP → ACCEPT)",
    [TT.STRING]:      "q₅ (IN_STR → ACCEPT)",
    [TT.PUNCTUATION]: "q₀ → ACCEPT (single char)",
    [TT.ERROR]:       "qₑ (ERROR — dead state)",
};

// ──────────────────────────────────────────────────────────
//  8. TOKENIZER — runs the DFA over the whole source
// ──────────────────────────────────────────────────────────
function tokenize(src) {
    const tokens = [];
    let i = 0, line = 1, col = 1;
    const n = src.length;

    while (i < n) {
        const ch = src[i];

        // Skip pure whitespace (but track line numbers)
        if (isWhitespace(ch)) {
            if (ch === '\n') { line++; col = 1; } else { col++; }
            i++; continue;
        }

        const tokLine = line, tokCol = col;

        // ── Check multi-char operators FIRST (greedy/maximal munch) ──
        if (SINGLE_OP_CHARS.has(ch) && i+1 < n
            && MULTI_OPS.has(ch + src[i+1])) {
            tokens.push({ type: TT.OPERATOR, value: ch + src[i+1],
                          state: "q₄", line: tokLine, col: tokCol });
            i += 2; col += 2; continue;
        }

        // ── Run DFA from START ──
        let state  = STATE.START;
        let lexeme = "";

        while (i < n) {
            const c = src[i];
            const next = delta(state, c);

            if (state === STATE.START && next === STATE.ERROR) {
                // Unrecognised char — emit error token, skip it
                tokens.push({ type: TT.ERROR, value: c,
                              state: "qₑ", line: tokLine, col: col });
                i++; col++; break;
            }

            // String: accumulate until closing quote
            if (state === STATE.IN_STR_DQ || state === STATE.IN_STR_SQ) {
                lexeme += c;
                const closing = (state === STATE.IN_STR_DQ) ? '"' : "'";
                if (c === closing) {
                    tokens.push({ type: TT.STRING, value: lexeme,
                                  state: "q₅", line: tokLine, col: tokCol });
                    i++; col++; break;
                }
                i++; col++;
                if (c === '\n') { line++; col = 1; }
                continue;
            }

            if (next === STATE.ACCEPT) {
                // Token complete — flush lexeme
                if (lexeme) {
                    const type = classify(lexeme, state);
                    if (type) tokens.push({ type, value: lexeme,
                                            state: DFA_STATE_NAMES[type] || "",
                                            line: tokLine, col: tokCol });
                }
                // Single-char tokens (punctuation / single op)
                if (state === STATE.START) {
                    const type = classify(c, STATE.ACCEPT);
                    if (type) tokens.push({ type, value: c,
                                            state: DFA_STATE_NAMES[type] || "",
                                            line: tokLine, col: col });
                    i++; col++;
                }
                break;
            }

            if (next === STATE.ERROR) {
                // Partial lexeme ended by invalid char — flush what we have
                if (lexeme) {
                    const type = classify(lexeme, state);
                    if (type) tokens.push({ type, value: lexeme,
                                            state: DFA_STATE_NAMES[type] || "",
                                            line: tokLine, col: tokCol });
                }
                break;
            }

            lexeme += c;
            state   = next;
            i++; col++;
        }

        // EOF flush
        if (lexeme && state !== STATE.START) {
            const type = classify(lexeme, state);
            if (type) tokens.push({ type, value: lexeme,
                                    state: DFA_STATE_NAMES[type] || "",
                                    line: tokLine, col: tokCol });
            lexeme = "";
        }
    }

    return tokens;
}

// ──────────────────────────────────────────────────────────
//  9. BUILD SYMBOL TABLE  (identifiers only)
// ──────────────────────────────────────────────────────────
function buildSymbolTable(tokens) {
    const table = {};
    tokens.forEach(tok => {
        if (tok.type === TT.IDENTIFIER) {
            if (!table[tok.value]) {
                table[tok.value] = { firstLine: tok.line, count: 0 };
            }
            table[tok.value].count++;
        }
    });
    return table;
}

// ──────────────────────────────────────────────────────────
//  10. FREQUENCY ANALYSIS
// ──────────────────────────────────────────────────────────
function buildFrequency(tokens) {
    const freq = {};
    tokens.forEach(t => { freq[t.type] = (freq[t.type] || 0) + 1; });
    return freq;
}

// ──────────────────────────────────────────────────────────
//  11. DFA STATE ANIMATION  (SVG glow effects)
// ──────────────────────────────────────────────────────────
let animQueue = [];
let animTimer = null;

function resetDFAStates() {
    document.querySelectorAll(".dfa-state").forEach(el => {
        el.classList.remove("active", "active-err");
    });
    // Always keep q0 (START) lit
    const q0 = document.getElementById("state-q0");
    if (q0) q0.classList.add("active");
}

function flashState(svgId, isError) {
    const el = document.getElementById(svgId);
    if (!el) return;
    if (isError) el.classList.add("active-err");
    else         el.classList.add("active");
    setTimeout(() => {
        if (!isError) el.classList.remove("active");
        else          el.classList.remove("active-err");
    }, 1000);
}

function animateStates(tokens) {
    clearTimeout(animTimer);
    resetDFAStates();
    let i = 0;
    const unique = tokens.reduce((acc, tok) => {
        const id = STATE_TO_SVG[tok.type];
        if (id && acc[acc.length-1] !== id) acc.push(id);
        return acc;
    }, []);

    function next() {
        if (i >= unique.length) return;
        const id = unique[i++];
        flashState(id, id === "state-err");
        animTimer = setTimeout(next, 400);
    }
    setTimeout(next, 300);
}

// ──────────────────────────────────────────────────────────
//  12. RENDER TOKEN TABLE
// ──────────────────────────────────────────────────────────
function renderTable(tokens) {
    const tbody = document.getElementById("tokenBody");
    tbody.innerHTML = "";

    tokens.forEach((tok, idx) => {
        const tr = document.createElement("tr");
        if (tok.type === TT.ERROR) tr.classList.add("row-error");

        tr.innerHTML = `
            <td class="line-num">${idx + 1}</td>
            <td><span class="lexeme-val">${escapeHtml(tok.value)}</span></td>
            <td><span class="type-pill pill-${tok.type}">${tok.type}</span></td>
            <td class="dfa-state-tag">${escapeHtml(tok.state || "")}</td>
            <td class="line-num">${tok.line}</td>
            <td class="desc-text">${DESCRIPTIONS[tok.type] || ""}</td>
        `;
        tbody.appendChild(tr);
    });
}

// ──────────────────────────────────────────────────────────
//  13. RENDER STATS CHIPS
// ──────────────────────────────────────────────────────────
const PILL_COLORS = {
    [TT.INTEGER]:     { bg:"rgba(79,195,247,.15)",  color:"#4fc3f7" },
    [TT.FLOAT]:       { bg:"rgba(77,208,225,.15)",  color:"#4dd0e1" },
    [TT.IDENTIFIER]:  { bg:"rgba(129,199,132,.15)", color:"#81c784" },
    [TT.KEYWORD]:     { bg:"rgba(247,201,72,.15)",  color:"#f7c948" },
    [TT.OPERATOR]:    { bg:"rgba(255,140,66,.15)",  color:"#ff8c42" },
    [TT.STRING]:      { bg:"rgba(180,142,255,.15)", color:"#b48eff" },
    [TT.PUNCTUATION]: { bg:"rgba(136,153,170,.15)", color:"#8899aa" },
    [TT.ERROR]:       { bg:"rgba(255,77,109,.15)",  color:"#ff4d6d" },
};

function renderStats(freq) {
    const row = document.getElementById("statsRow");
    row.innerHTML = "";
    const total = Object.values(freq).reduce((a,b)=>a+b,0);
    const chip = document.createElement("span");
    chip.className = "stat-chip";
    chip.style.cssText = "background:rgba(255,255,255,.05);color:#aac;border-color:#2a3f55;";
    chip.textContent = `${total} tokens`;
    row.appendChild(chip);

    Object.entries(freq).forEach(([type, count]) => {
        const c = PILL_COLORS[type] || {};
        const s = document.createElement("span");
        s.className = "stat-chip";
        s.style.cssText = `background:${c.bg||"rgba(255,255,255,.05)"};color:${c.color||"#aac"};border-color:${c.color||"#aac"}40;`;
        s.textContent = `${type}: ${count}`;
        row.appendChild(s);
    });
}

// ──────────────────────────────────────────────────────────
//  14. RENDER SYMBOL TABLE
// ──────────────────────────────────────────────────────────
function renderSymbolTable(symTable) {
    const tbody = document.getElementById("symbolBody");
    tbody.innerHTML = "";
    const entries = Object.entries(symTable);
    if (!entries.length) {
        document.getElementById("symbolSection").style.display = "none";
        return;
    }
    entries.sort((a,b) => a[0].localeCompare(b[0]));
    entries.forEach(([name, info]) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td><span class="lexeme-val">${escapeHtml(name)}</span></td>
            <td class="line-num">${info.firstLine}</td>
            <td class="line-num">${info.count}</td>
            <td><span class="type-pill pill-IDENTIFIER">IDENTIFIER</span></td>
        `;
        tbody.appendChild(tr);
    });
    document.getElementById("symbolSection").style.display = "block";
}

// ──────────────────────────────────────────────────────────
//  15. RENDER FREQUENCY CHART
// ──────────────────────────────────────────────────────────
function renderFreqChart(freq) {
    const container = document.getElementById("freqChart");
    container.innerHTML = "";
    const max = Math.max(...Object.values(freq), 1);
    const order = [TT.IDENTIFIER, TT.KEYWORD, TT.INTEGER, TT.FLOAT,
                   TT.OPERATOR, TT.STRING, TT.PUNCTUATION, TT.ERROR];

    order.forEach(type => {
        const count = freq[type] || 0;
        if (!count) return;
        const pct = Math.round((count / max) * 100);
        const div = document.createElement("div");
        div.className = "freq-row";
        div.innerHTML = `
            <div class="freq-label">
                <span class="type-pill pill-${type}" style="font-size:9px">${type}</span>
            </div>
            <div class="freq-bar-wrap">
                <div class="freq-bar fbar-${type}" style="width:${pct}%">${count}</div>
            </div>
            <div class="freq-count">${count}</div>
        `;
        container.appendChild(div);
    });
    document.getElementById("freqSection").style.display = "block";
}

// ──────────────────────────────────────────────────────────
//  16. MAIN ANALYZE FUNCTION  (called by button)
// ──────────────────────────────────────────────────────────
function analyze() {
    const src = document.getElementById("code").value;

    if (!src.trim()) {
        showError(["Please enter some source code to analyze."]);
        return;
    }

    // Show scanner animation
    const scanBar = document.getElementById("scannerBar");
    scanBar.classList.add("show");
    document.getElementById("outputSection").style.display = "block";
    document.getElementById("errorArea").style.display = "none";

    // Small delay for UX then process
    setTimeout(() => {
        const tokens = tokenize(src);
        scanBar.classList.remove("show");

        // Filter only non-whitespace tokens for display
        const displayTokens = tokens.filter(t => t.type !== undefined);

        renderTable(displayTokens);
        renderStats(buildFrequency(displayTokens));
        renderSymbolTable(buildSymbolTable(displayTokens));
        renderFreqChart(buildFrequency(displayTokens));
        animateStates(displayTokens);

        // Show errors if any
        const errors = displayTokens.filter(t => t.type === TT.ERROR);
        if (errors.length) {
            const ea = document.getElementById("errorArea");
            ea.style.display = "flex";
            ea.innerHTML = `
                <div>
                    <strong style="color:#ff4d6d">⚠ Lexical Errors Detected (${errors.length})</strong>
                    <ul style="margin-top:8px">
                        ${errors.map(e =>
                            `<li>Line ${e.line}: Unexpected character <code style="background:#1a0a0f;padding:1px 6px;border-radius:4px">${escapeHtml(e.value)}</code> — not part of any valid token pattern</li>`
                        ).join("")}
                    </ul>
                </div>`;
        } else {
            const ea = document.getElementById("errorArea");
            ea.style.display = "flex";
            ea.style.background = "rgba(0,229,160,.06)";
            ea.style.borderColor = "rgba(0,229,160,.2)";
            ea.innerHTML = `<span style="color:var(--accent)">✓ No lexical errors — all tokens successfully recognized by the DFA.</span>`;
        }

        document.getElementById("outputSection").scrollIntoView({ behavior:"smooth" });
    }, 500);
}

// ──────────────────────────────────────────────────────────
//  17. UTILITIES
// ──────────────────────────────────────────────────────────
function escapeHtml(str) {
    return String(str)
        .replace(/&/g,"&amp;")
        .replace(/</g,"&lt;")
        .replace(/>/g,"&gt;")
        .replace(/"/g,"&quot;");
}

function showError(messages) {
    document.getElementById("outputSection").style.display = "block";
    const ea = document.getElementById("errorArea");
    ea.style.display = "flex";
    ea.innerHTML = `<ul>${messages.map(m=>`<li>${m}</li>`).join("")}</ul>`;
}

function clearAll() {
    document.getElementById("code").value = "";
    document.getElementById("tokenBody").innerHTML = "";
    document.getElementById("outputSection").style.display = "none";
    document.getElementById("symbolSection").style.display = "none";
    document.getElementById("freqSection").style.display = "none";
    document.getElementById("statsRow").innerHTML = "";
    document.getElementById("freqChart").innerHTML = "";
    updateLineNumbers();
    resetDFAStates();
}

function loadSample() {
    document.getElementById("code").value =
`int x = 5 + 3;
float pi = 3.14159;
if x >= 10 then
    return x * 2;
else
    while x != 0 do
        x = x - 1;
name = "Alice";
total_count = x + pi;
invalid@ = 99;`;
    updateLineNumbers();
}

function updateLineNumbers() {
    const ta = document.getElementById("code");
    const lines = ta.value.split("\n").length;
    const nums = document.getElementById("lineNumbers");
    nums.textContent = Array.from({length: lines}, (_,i) => i+1).join("\n");
}

// ──────────────────────────────────────────────────────────
//  18. INIT
// ──────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
    updateLineNumbers();
    // Highlight q0 (START) by default
    const q0 = document.getElementById("state-q0");
    if (q0) q0.classList.add("active");
});