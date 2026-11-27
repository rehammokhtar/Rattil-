
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const store = {
    get(k, d) { try { const v = localStorage.getItem("rattil:" + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("rattil:" + k, JSON.stringify(v)); } catch {} }
  };
  const DIG = "٠١٢٣٤٥٦٧٨٩";
  const arNum = n => String(n).replace(/\d/g, d => DIG[d]);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const BASMALA = "بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ";

  let Q = [], TIMES = {};
  const tafsirCache = {};
  const state = {
    surah: store.get("surah", 1), size: store.get("size", "1.9rem"), meaning: store.get("meaning", false), words: store.get("words", false),
    tj: store.get("tj", false), tTj: store.get("tTj", true),
    tSurah: store.get("tSurah", 1), tAyah: store.get("tAyah", 1), veil: store.get("veil", false)
  };
  const hasAudio = s => true;

  /* ================= المشغّل ================= */
  const audio = new Audio();
  audio.preload = "auto";
  try { audio.preservesPitch = true; } catch {}
  const P = { surah: 0, idx: 0, mode: "idle", reps: 1, repLeft: 0, talqeen: false, continuous: false, gapTimer: 0, onEnd: null };
  const pad3 = n => String(n).padStart(3, "0");
  const ayahURL = (s, a) => `https://everyayah.com/data/Husary_64kbps/${pad3(s)}${pad3(a)}.mp3`;

  function highlight(s, i) {
    document.querySelectorAll(".ayah.playing").forEach(e => e.classList.remove("playing"));
    if (s === state.surah && location.hash !== "#tasmee" && location.hash !== "#tajweed") {
      const el = document.getElementById("a-" + (i + 1));
      if (el) { el.classList.add("playing"); el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
    }
  }
  function setNow(html) { $("#p-now").innerHTML = html; }
  function playRange(s, i) {
    P.surah = s; P.idx = i; P.mode = "playing";
    store.set("last", { s, a: i + 1, t: Date.now() });
    { const pf = document.getElementById("p-from"); if (pf && +pf.dataset.s === s) pf.value = i + 1; }
    audio.src = ayahURL(s, i + 1);
    audio.playbackRate = +$("#p-rate").value;
    audio.play().catch(() => stopAll("تعذّر تشغيل الصوت. يُرجى التحقق من الاتصال بالإنترنت."));
    highlight(s, i);
    setNow(`<b>${esc(Q[s - 1].ar)}</b> · الآية ${arNum(i + 1)}${P.reps > 1 ? ` · التكرار ${arNum(P.reps - P.repLeft + 1)} من ${arNum(P.reps)}` : ""}`);
    syncButtons();
  }
  audio.addEventListener("ended", () => { if (P.mode === "playing") afterAyah(); });
  audio.addEventListener("ratechange", () => {});
  function afterAyah() {
    const total = Q[P.surah - 1].v.length;
    const next = () => {
      if (P.repLeft > 1) { P.repLeft--; playRange(P.surah, P.idx); return; }
      if (P.continuous && P.idx + 1 < total) { P.repLeft = P.reps; playRange(P.surah, P.idx + 1); return; }
      const cb = P.onEnd; stopAll(); if (cb) cb();
    };
    if (P.talqeen) {
      P.mode = "gap";
      const dur = (audio.duration || 5) / (+$("#p-rate").value) * 1.15 + 0.8;
      setNow(`<span class="turn">دور الترديد الآن: الآية ${arNum(P.idx + 1)} بصوتك…</span>`);
      P.gapTimer = setTimeout(next, dur * 1000);
    } else next();
  }
  function play(s, i, { continuous = false, reps, onEnd = null } = {}) {
    stopAll();
    P.reps = reps || +$("#p-rep").value; P.repLeft = P.reps; P.continuous = continuous; P.onEnd = onEnd;
    $("#player").hidden = false;
    const rb = document.getElementById("m-resume"); if (rb) rb.hidden = true;
    playRange(s, i);
  }
  function stopAll(msg) {
    audio.pause(); clearTimeout(P.gapTimer);
    P.mode = "idle"; P.onEnd = null;
    if (location.hash === "#mushaf" || !location.hash) setTimeout(() => { try { renderResume(); } catch {} }, 0);
    document.querySelectorAll(".ayah.playing").forEach(e => e.classList.remove("playing"));
    setNow(msg ? esc(msg) : ""); syncButtons();
  }
  function syncButtons() {
    const busy = P.mode !== "idle";
    $("#p-play").textContent = busy ? "❚❚ إيقاف مؤقت" : "▶ تشغيل السورة";
  }
  $("#p-play").addEventListener("click", () => {
    if (P.mode !== "idle") { stopAll(); return; }
    play(state.surah, Math.max(0, (+$("#p-from").value || 1) - 1), { continuous: true });
  });
  $("#p-stop").addEventListener("click", () => stopAll());
  $("#p-rate").addEventListener("change", e => { audio.playbackRate = +e.target.value; });
  $("#p-talqeen").addEventListener("click", e => { P.talqeen = !P.talqeen; e.currentTarget.setAttribute("aria-pressed", P.talqeen); });

  /* ================= المصحف والتفسير ================= */
  function surahOptions(sel) {
    sel.innerHTML = Q.map(s => `<option value="${s.id}">${arNum(s.id)}. ${esc(s.ar)}</option>`).join("");
  }
  async function getTafsir(s) {
    if (!tafsirCache[s]) tafsirCache[s] = fetch("data/t/" + s + ".json").then(r => { if (!r.ok) throw 0; return r.json(); });
    try { return await tafsirCache[s]; } catch { delete tafsirCache[s]; return null; }
  }
  function asbabFor(T, n) { return T.a.filter(x => x.ayahs.includes(n)); }
  function fmt(text) {
    return esc(text).replace(/\{([^}]*)\}/g, '<span class="qq">﴿$1﴾</span>').replace(/﴿([^﴾]*)﴾/g, (m, a) => m.startsWith('<') ? m : `<span class="qq">﴿${a}﴾</span>`);
  }
  function saadiFor(T, n) {
    if (T.s[n]) return { text: T.s[n], from: n };
    for (let k = n - 1; k >= 1; k--) if (T.s[k]) return { text: T.s[k], from: k };
    return null;
  }
  // متابعة الاستماع من آخر آية
  function renderResume() {
    const L = store.get("last", null), box = $("#m-resume");
    if (!L || !Q[L.s - 1] || P.mode !== "idle") { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `<span>آخر استماع: سورة ${esc(Q[L.s - 1].ar)}، الآية ${arNum(L.a)}</span> <button class="btn primary" id="m-resume-btn">▶ متابعة من حيث التوقف</button>`;
    $("#m-resume-btn").onclick = async () => {
      if (state.surah !== L.s) { state.surah = L.s; store.set("surah", L.s); $("#m-surah").value = L.s; await renderMushaf(); }
      box.hidden = true;
      play(L.s, Math.min(L.a, Q[L.s - 1].v.length) - 1, { continuous: true });
    };
  }
  async function renderMushaf() {
    const s = Q[state.surah - 1];
    $("#m-head").innerHTML = `<div class="ar">سُورَةُ ${esc(s.ar)}</div>
      <div class="meta">${s.type === "meccan" ? "مكية" : "مدنية"} · عدد آياتها ${arNum(s.v.length)}</div>
      ${s.id !== 1 && s.id !== 9 ? `<div class="basmala">${BASMALA}</div>` : ""}`;
    const note = $("#m-audio-note");
    if (hasAudio(s.id)) { note.hidden = true; }
    else { note.hidden = false; note.innerHTML = `التلاوة الصوتية داخل التطبيق متوفرة حاليًا لسورة الفاتحة وجزء عمّ (من النبأ إلى الناس). يمكنك الاستماع لهذه السورة على <a href="https://quran.com/${s.id}" target="_blank" rel="noopener">quran.com ↗</a>، والتفسير والتسميع متاحان لكل السور.`; }
    const box = $("#m-ayat");
    box.style.setProperty("--qsize", state.size);
    const T = await getTafsir(s.id);
    if (state.surah !== s.id) return;
    box.innerHTML = s.v.map((v, i) => {
      const n = i + 1, sb = T && asbabFor(T, n).length;
      return `<div class="ayah" id="a-${n}" data-n="${n}">
        <div class="q">${state.tj ? tjHTML(v).join(" ") : v} <span class="num">${arNum(n)}</span></div>
        <div class="tj-tip" hidden></div>
        ${state.meaning && T ? `<div class="mline">${esc(T.m[i] || "")}</div>` : ""}
        ${state.words && T && T.g[n] ? `<div class="gline">${fmt(T.g[n].replace(/\s*\n\s*/g, "\n"))}</div>` : ""}
        <div class="tools">
          ${hasAudio(s.id) ? `<button class="btn" data-act="listen">▶ استماع</button><button class="btn" data-act="from">⏵ من هنا للنهاية</button>` : ""}
          <button class="btn" data-act="tafsir" aria-expanded="false">التفسير والمعاني</button>
          <button class="btn" data-act="recite">🎙 تسميع الآية</button>
          ${sb ? `<span class="badge">لها سبب نزول</span>` : ""}
        </div>
        <div class="panel-slot"></div>
      </div>`;
    }).join("");
    $("#p-play").disabled = !hasAudio(s.id);
    $("#m-legend").hidden = !state.tj;
    const pf = $("#p-from");
    if (+pf.dataset.s !== s.id) { pf.innerHTML = s.v.map((_, i) => `<option value="${i + 1}">من الآية ${arNum(i + 1)}</option>`).join(""); pf.dataset.s = s.id; }
    renderResume();
    syncButtons();
  }
  function panelHTML(T, n) {
    const sb = asbabFor(T, n);
    const tabs = [["m", "المعنى"], ["g", "معاني الكلمات"], ["s", "التفسير"], ["a", "سبب النزول"]];
    return `<div class="panel"><div class="ptabs" role="tablist">${tabs.map(([k, l], j) =>
      `<button role="tab" data-k="${k}" aria-selected="${j === 0}">${l}${k === "a" && sb.length ? " •" : ""}</button>`).join("")}</div>
      <div class="pbody" role="tabpanel"></div></div>`;
  }
  function panelBody(T, n, k) {
    if (k === "m") return `${esc(T.m[n - 1] || "")}<span class="src">المصدر: المختصر في تفسير القرآن الكريم — مركز تفسير للدراسات القرآنية</span>`;
    if (k === "g") return T.g[n] ? `${fmt(T.g[n])}<span class="src">المصدر: الميسر في غريب القرآن</span>` : `لا توجد كلمات غريبة في هذه الآية تحتاج إلى شرح؛ المعنى في تبويب «المعنى».`;
    if (k === "s") {
      const r = saadiFor(T, n);
      if (!r) return "لم يرد تفسير لهذه الآية في المصدر.";
      return `${r.from !== n ? `<span class="small">فسّر الشيخ هذه الآية مع ما قبلها، ابتداءً من الآية ${arNum(r.from)}:</span>\n` : ""}${fmt(r.text)}<span class="src">المصدر: تيسير الكريم الرحمن في تفسير كلام المنان — عبد الرحمن السعدي</span>`;
    }
    const sb = asbabFor(T, n);
    if (!sb.length) return `لم يصح سبب نزول خاص لهذه الآية في كتاب «صحيح أسباب النزول». أغلب آيات القرآن نزلت ابتداءً دون سبب خاص.`;
    return sb.map(x => x.o.map(o => `<div class="occ">${fmt(o)}</div>`).join("")).join("") +
      `<span class="src">المصدر: صحيح أسباب النزول — إبراهيم محمد العلي${sb[0].ayahs.length > 1 ? ` (يشمل الآيات ${sb[0].ayahs.map(arNum).join("، ")})` : ""}</span>`;
  }
  $("#m-ayat").addEventListener("click", async e => {
    const ay = e.target.closest(".ayah"); if (!ay) return;
    const n = +ay.dataset.n;
    const tjEl = e.target.closest(".tj");
    if (tjEl) { showTip(ay.querySelector(".tj-tip"), tjEl.dataset.r, state.surah, n); return; }
    const tab = e.target.closest(".ptabs button");
    if (tab) {
      const T = await getTafsir(state.surah); if (!T) return;
      ay.querySelectorAll(".ptabs button").forEach(b => b.setAttribute("aria-selected", b === tab));
      ay.querySelector(".panel .pbody").innerHTML = panelBody(T, n, tab.dataset.k);
      return;
    }
    const b = e.target.closest("button[data-act]"); if (!b) return;
    if (b.dataset.act === "listen") play(state.surah, n - 1);
    if (b.dataset.act === "from") { $("#p-from").value = n; play(state.surah, n - 1, { continuous: true }); }
    if (b.dataset.act === "recite") { setTasmee(state.surah, n); location.hash = "#tasmee"; }
    if (b.dataset.act === "tafsir") {
      const slot = ay.querySelector(".panel-slot");
      if (slot.innerHTML) { slot.innerHTML = ""; b.setAttribute("aria-expanded", "false"); return; }
      const T = await getTafsir(state.surah);
      if (!T) { slot.innerHTML = `<div class="note warn">تعذّر تحميل التفسير. يُرجى التحقق من الاتصال والمحاولة مرة أخرى.</div>`; return; }
      slot.innerHTML = panelHTML(T, n); b.setAttribute("aria-expanded", "true");
      slot.querySelector(".panel .pbody").innerHTML = panelBody(T, n, "m");
    }
  });

  /* ================= التسميع ================= */
  const STRIP = /[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿـ]/g;
  function norm(w) {
    return w.replace(STRIP, "").replace(/[ٱأإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
      .replace(/[^ء-ي]/g, "");
  }
  const skel = w => w.replace(/[اويء]/g, "");
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
    return prev[n];
  }
  function same(a, b) {
    if (a === b) return 1;
    const sa = skel(a), sb = skel(b);
    if (sa && sa === sb) return 1;
    const sim = 1 - lev(a, b) / Math.max(a.length, b.length);
    return sim >= 0.75 ? 1 : sim >= 0.5 ? 0.5 : 0;
  }
  function align(exp, got) {
    // محاذاة الكلمات (برمجة ديناميكية): مطابقة، إبدال، حذف، زيادة
    const m = exp.length, n = got.length, D = [], B = [];
    for (let i = 0; i <= m; i++) { D[i] = []; B[i] = []; for (let j = 0; j <= n; j++) {
      if (!i && !j) { D[0][0] = 0; continue; }
      let best = Infinity, how = "";
      if (i && j) { const s = same(exp[i - 1], got[j - 1]); const c = D[i - 1][j - 1] + (s === 1 ? 0 : s === 0.5 ? 0.6 : 1.2); if (c < best) { best = c; how = s === 1 ? "ok" : "sub"; } }
      if (i && D[i - 1][j] + 1 < best) { best = D[i - 1][j] + 1; how = "miss"; }
      if (j && D[i][j - 1] + 1 < best) { best = D[i][j - 1] + 1; how = "extra"; }
      D[i][j] = best; B[i][j] = how;
    } }
    const out = Array(m).fill(null); let i = m, j = n, extra = 0;
    while (i || j) {
      const h = B[i][j];
      if (h === "ok" || h === "sub") { out[i - 1] = { t: h, heard: got[j - 1] }; i--; j--; }
      else if (h === "miss") { out[i - 1] = { t: "miss" }; i--; }
      else { extra++; j--; }
    }
    return { marks: out, extra };
  }
  function ayahWords(s, n) { return Q[s - 1].v[n - 1].split(" ").filter(w => norm(w)); }
  function setTasmee(s, n) {
    state.tSurah = s; state.tAyah = n; store.set("tSurah", s); store.set("tAyah", n);
    $("#t-surah").value = s; fillAyahSelect(); $("#t-ayah").value = n; renderTasmee();
  }
  function fillAyahSelect() {
    const len = Q[state.tSurah - 1].v.length;
    $("#t-ayah").innerHTML = Array.from({ length: len }, (_, i) => `<option value="${i + 1}">${arNum(i + 1)}</option>`).join("");
  }
  function renderTarget(marks) {
    const text = Q[state.tSurah - 1].v[state.tAyah - 1];
    const parts = state.tTj ? tjHTML(text) : text.split(" ").filter(Boolean);
    const t = $("#t-target");
    t.classList.toggle("veiled", state.veil && !marks);
    t.innerHTML = parts.map((w, i) => `<span class="w${marks && marks[i] ? " " + marks[i].t : ""}">${w}</span>`).join(" ") + ` <span class="num">${arNum(state.tAyah)}</span>`;
    $("#t-tip").hidden = true;
  }
  function renderTasmee() {
    renderTarget(null);
    $("#t-result").hidden = true; $("#t-heard").textContent = "";
    $("#t-typed").value = "";
    $("#t-listen").disabled = !hasAudio(state.tSurah);
    $("#t-listen").title = hasAudio(state.tSurah) ? "" : "التلاوة الصوتية متوفرة حاليًا للفاتحة وجزء عمّ";
    $("#t-prev").disabled = state.tAyah <= 1 && state.tSurah <= 1;
    $("#t-veil").setAttribute("aria-pressed", state.veil);
    if (RV.open === "local" && RV.local && (RV.local.surah !== state.tSurah || RV.local.ayah !== state.tAyah)) { RV.open = null; renderReviews(); }
  }
  function grade(text) {
    const exp = ayahWords(state.tSurah, state.tAyah).map(norm);
    const got = text.split(/\s+/).map(norm).filter(Boolean);
    const { marks, extra } = align(exp, got);
    renderTarget(marks);
    const words = ayahWords(state.tSurah, state.tAyah);
    const ok = marks.filter(m => m.t === "ok").length, pct = Math.round(100 * ok / exp.length);
    const fixes = marks.map((m, i) => ({ m, w: words[i] })).filter(x => x.m.t !== "ok");
    const r = $("#t-result"); r.hidden = false;
    const verdict = pct === 100 && !extra ? "ما شاء الله! تلاوة صحيحة لكلمات الآية كلها." :
      pct >= 80 ? "قريبة جدًا. تُراجع الكلمات الملوّنة ثم تُعاد المحاولة." : "تحتاج إلى مراجعة. يُستحسن الاستماع للشيخ أولًا ثم إعادة التلاوة.";
    r.innerHTML = `<div class="result-score">${arNum(ok)} من ${arNum(exp.length)} كلمة صحيحة (${arNum(pct)}٪)</div>
      <div>${verdict}${extra ? ` <span class="small">سُمعت ${arNum(extra)} كلمة زائدة ليست في الآية.</span>` : ""}</div>
      <div class="legend"><span class="l1">صحيحة</span><span class="l2">نُطقت بشكل مختلف</span><span class="l3">لم تُقرأ</span></div>
      ${fixes.length ? `<ul class="fixlist">${fixes.map(x => `<li><span class="qq">${x.w}</span> — ${x.m.t === "miss" ? "لم تُسمع هذه الكلمة" : `سُمعت: «${esc(x.m.heard)}»`}</li>`).join("")}</ul>` : ""}
      <div class="tools">
        ${hasAudio(state.tSurah) ? `<button class="btn primary" id="t-hear-fix">▶ الاستماع للتلاوة الصحيحة</button>` : `<a href="https://quran.com/${state.tSurah}/${state.tAyah}" target="_blank" rel="noopener">الاستماع للآية على quran.com ↗</a>`}
        <button class="btn" id="t-again">إعادة المحاولة</button>
      </div>`;
    const hf = $("#t-hear-fix"); if (hf) hf.onclick = () => play(state.tSurah, state.tAyah - 1, { reps: 1 });
    $("#t-again").onclick = () => renderTasmee();
  }

  let dict = null, finalText = "", partialText = "", listening = false;
  function setMic(on) {
    listening = on; $("#t-mic").classList.toggle("on", on);
    $("#t-mic").setAttribute("aria-label", on ? "إنهاء التلاوة" : "بدء التلاوة");
    $("#t-state").textContent = on ? "جارٍ الاستماع… والضغط مرة أخرى عند انتهاء الآية." : "الضغط على الميكروفون يبدأ التلاوة، والضغط مرة أخرى ينهيها.";
  }
  const ERR = {
    not_granted: "لم يُسمح باستخدام الميكروفون. يمكنك تفعيله من قائمة الأذونات في هذه الصفحة.",
    dismissed: "أُغلقت نافذة الإذن. الضغط على الميكروفون مرة أخرى يعيد طلب الإذن.",
    unavailable: "خدمة التعرّف على الصوت باللغة العربية غير متاحة في هذا المتصفح أو الحساب.",
    rate_limited: "الخدمة مشغولة الآن. يُرجى المحاولة بعد لحظات.",
    upstream_error: "تعذّر الوصول إلى الميكروفون أو خدمة الصوت. يُرجى المحاولة مرة أخرى.",
    no_gesture: "يبدأ التسميع بالضغط على زر الميكروفون مباشرة."
  };
  $("#t-mic").addEventListener("click", () => {
    if (!dict) { $("#t-state").textContent = "التسميع بالصوت يعمل في متصفح كروم أو إيدج على الكمبيوتر، أو في تطبيق Claude لسطح المكتب. لا يعمل في سفاري أو تطبيق الجوال."; return; }
    if (listening) {
      $("#t-state").textContent = "جارٍ التحليل…";
      dict.stop().then(() => { setMic(false); const txt = (finalText + " " + partialText).trim(); if (txt) grade(txt); else $("#t-state").textContent = "لم يُسمع شيء. يُرجى التأكد من الميكروفون والمحاولة مرة أخرى."; });
      return;
    }
    stopAll();
    finalText = ""; partialText = ""; $("#t-heard").textContent = ""; $("#t-result").hidden = true; renderTarget(null);
    dict.start({ language: "ar" }).then(() => setMic(true)).catch(err => { setMic(false); $("#t-state").textContent = ERR[err && err.code] || ERR.upstream_error; });
  });
  function wireDictation(d) {
    dict = d;
    $("#t-mic-card").hidden = false;
    $("#t-kb-title").textContent = "أو التسميع بميكروفون لوحة المفاتيح (مناسب للجوال)";
    d.onPartial(({ text }) => { partialText = text; $("#t-heard").textContent = (finalText + " " + text).trim(); });
    d.onFinal(({ text }) => { finalText = (finalText + " " + text).trim(); partialText = ""; $("#t-heard").textContent = finalText; });
    d.onState(({ state: st, reason }) => {
      if (st === "idle" && listening) {
        setMic(false);
        const txt = (finalText + " " + partialText).trim();
        if (txt) grade(txt);
        else if (reason && ERR[reason]) $("#t-state").textContent = ERR[reason];
      }
    });
  }
  $("#t-surah").addEventListener("change", e => { state.tSurah = +e.target.value; state.tAyah = 1; store.set("tSurah", state.tSurah); store.set("tAyah", 1); fillAyahSelect(); renderTasmee(); });
  $("#t-ayah").addEventListener("change", e => { state.tAyah = +e.target.value; store.set("tAyah", state.tAyah); renderTasmee(); });
  $("#t-veil").addEventListener("click", () => { state.veil = !state.veil; store.set("veil", state.veil); renderTasmee(); });
  $("#t-listen").addEventListener("click", () => play(state.tSurah, state.tAyah - 1, { reps: 1 }));
  $("#t-check").addEventListener("click", () => {
    const txt = $("#t-typed").value.trim();
    if (!txt) { $("#t-typed").focus(); return; }
    $("#t-typed").blur();
    grade(txt);
    $("#t-result").scrollIntoView({ block: "start", behavior: "smooth" });
  });
  $("#t-clear").addEventListener("click", () => { $("#t-typed").value = ""; renderTarget(null); $("#t-result").hidden = true; });
  $("#t-next").addEventListener("click", () => {
    if (state.tAyah < Q[state.tSurah - 1].v.length) setTasmee(state.tSurah, state.tAyah + 1);
    else if (state.tSurah < 114) setTasmee(state.tSurah + 1, 1);
  });
  $("#t-prev").addEventListener("click", () => {
    if (state.tAyah > 1) setTasmee(state.tSurah, state.tAyah - 1);
    else if (state.tSurah > 1) setTasmee(state.tSurah - 1, Q[state.tSurah - 2].v.length);
  });

  /* ================= دروس التجويد ================= */
  // كل مثال: [سورة، آية، الجزء المقصود من الآية كما هو في المصحف]
  const LESSONS = [
    { t: "أحكام النون الساكنة والتنوين", d: "إذا جاءت نون ساكنة (نْ) أو تنوين (ـً ـٍ ـٌ) فلها أربعة أحكام بحسب الحرف الذي بعدها.", rules: [
      { n: "الإظهار الحلقي", l: "ء هـ ع ح غ خ", x: "تُنطق النون واضحة بلا غنة زائدة إذا جاء بعدها حرف من حروف الحلق.", ex: [106, 4, "مِّنۡ خَوۡفِۭ"] },
      { n: "الإدغام بغنة", l: "ي ن م و", x: "تدخل النون في الحرف الذي بعدها مع غنة بمقدار حركتين.", ex: [99, 7, "فَمَن يَعۡمَلۡ"] },
      { n: "الإدغام بغير غنة", l: "ل ر", x: "تدخل النون في اللام أو الراء إدغامًا كاملًا دون غنة.", ex: [112, 4, "يَكُن لَّهُۥ"] },
      { n: "الإقلاب", l: "ب", x: "تُقلب النون ميمًا مخفاة مع الغنة إذا جاء بعدها باء.", ex: [104, 4, "لَيُنۢبَذَنَّ"] },
      { n: "الإخفاء", l: "ص ذ ث ك ج ش ق س د ط ز ف ت ض ظ", x: "تُنطق النون بين الإظهار والإدغام مع غنة، وذلك مع بقية الحروف الخمسة عشر.", ex: [113, 2, "مِن شَرِّ"] }
    ] },
    { t: "أحكام الميم الساكنة", d: "للميم الساكنة (مْ) ثلاثة أحكام.", rules: [
      { n: "الإخفاء الشفوي", l: "ب", x: "تُخفى الميم عند الباء مع غنة.", ex: [105, 4, "تَرۡمِيهِم بِحِجَارَةٖ"] },
      { n: "الإدغام الشفوي (المثلين)", l: "م", x: "تُدغم الميم الساكنة في الميم التي بعدها مع غنة.", ex: [106, 4, "أَطۡعَمَهُم مِّن"] },
      { n: "الإظهار الشفوي", l: "باقي الحروف", x: "تُنطق الميم واضحة، وانتبه لإظهارها خاصة عند الواو والفاء.", ex: [105, 1, "أَلَمۡ تَرَ"] }
    ] },
    { t: "الغنة في النون والميم المشددتين", d: "كل نون أو ميم مشددة (نّ، مّ) تُغنّ بمقدار حركتين، والغنة صوت يخرج من الأنف.", rules: [
      { n: "النون المشددة", l: "نّ", x: "أطل الغنة حركتين.", ex: [114, 1, "ٱلنَّاسِ"] },
      { n: "الميم المشددة", l: "مّ", x: "أطل الغنة حركتين.", ex: [78, 1, "عَمَّ"] }
    ] },
    { t: "القلقلة", d: "اضطراب في الصوت عند نطق حروف «قطب جد» إذا كانت ساكنة، حتى يُسمع لها نبرة قوية.", rules: [
      { n: "القلقلة الصغرى", l: "ق ط ب ج د", x: "إذا كان الحرف ساكنًا في وسط الكلام.", ex: [112, 3, "لَمۡ يَلِدۡ وَلَمۡ يُولَدۡ"] },
      { n: "القلقلة الكبرى", l: "ق ط ب ج د", x: "إذا كان الحرف في آخر الكلمة ووقفت عليه، وتكون أوضح.", ex: [113, 1, "ٱلۡفَلَقِ"] },
      { n: "قلقلة الحرف المشدد عند الوقف", l: "ب", x: "عند الوقف على حرف مشدد من حروف القلقلة تكون القلقلة أقوى ما يكون.", ex: [111, 1, "وَتَبَّ"] }
    ] },
    { t: "المدود", d: "المد إطالة الصوت بحرف المد (ا، و، ي). يقاس المد بالحركات، والحركة بقدر قبض الإصبع أو بسطه.", rules: [
      { n: "المد الطبيعي — حركتان", l: "ا و ي", x: "حرف مد لا يأتي بعده همز ولا سكون.", ex: [1, 4, "مَٰلِكِ"] },
      { n: "المد المتصل — ٤ أو ٥ حركات", l: "مد + همزة في الكلمة نفسها", x: "يجب مدّه أربع أو خمس حركات.", ex: [110, 1, "جَآءَ"] },
      { n: "المد المنفصل — ٤ أو ٥ حركات", l: "مد آخر كلمة + همزة أول التي بعدها", x: "يمد أربع أو خمس حركات في رواية حفص من طريق الشاطبية.", ex: [108, 1, "إِنَّآ أَعۡطَيۡنَٰكَ"] },
      { n: "المد العارض للسكون — ٢ أو ٤ أو ٦", l: "عند الوقف", x: "إذا وقفت على كلمة قبل آخرها حرف مد.", ex: [1, 3, "ٱلرَّحِيمِ"] },
      { n: "المد اللازم — ٦ حركات", l: "مد + حرف مشدد", x: "يجب مده ست حركات دائمًا.", ex: [1, 7, "وَلَا ٱلضَّآلِّينَ"] },
      { n: "مد اللين — عند الوقف", l: "وْ يْ بعد فتح", x: "واو أو ياء ساكنة قبلها فتح، يجوز مدها عند الوقف ٢ أو ٤ أو ٦.", ex: [106, 3, "ٱلۡبَيۡتِ"] }
    ] },
    { t: "اللام الشمسية والقمرية", d: "لام «ال» التعريف لها حالتان.", rules: [
      { n: "اللام الشمسية", l: "تُدغم", x: "لا تُنطق اللام ويُشدَّد الحرف الذي بعدها.", ex: [91, 1, "وَٱلشَّمۡسِ"] },
      { n: "اللام القمرية", l: "تُظهر", x: "تُنطق اللام ساكنة واضحة.", ex: [91, 2, "وَٱلۡقَمَرِ"] }
    ] },
    { t: "تفخيم وترقيق لام لفظ الجلالة", d: "لام اسم «الله» تُفخم أو تُرقق بحسب ما قبلها.", rules: [
      { n: "التفخيم", l: "بعد فتح أو ضم", x: "تُنطق اللام ممتلئة مفخمة.", ex: [112, 1, "هُوَ ٱللَّهُ"] },
      { n: "الترقيق", l: "بعد كسر", x: "تُنطق اللام رقيقة.", ex: [1, 1, "بِسۡمِ ٱللَّهِ"] }
    ] }
  ];
  function renderLessons() {
    $("#lessons").innerHTML = LESSONS.map((L, li) => `<details class="lesson"${li === 0 ? " open" : ""}>
      <summary><h3>${L.t}</h3><span class="small">${arNum(L.rules.length)} ${L.rules.length > 2 ? "أحكام" : "حكمان"}</span></summary>
      <div class="lesson-body"><div>${L.d}</div>
      ${L.rules.map(r => {
        const [s, a, partRaw] = r.ex, full = Q[s - 1].v[a - 1].normalize("NFD"), part = partRaw.normalize("NFD");
        const shown = full.includes(part) ? full.replace(part, `<mark>${part}</mark>`) : full;
        return `<div class="rule"><b>${r.n}</b>
          <div><span class="small">الحروف:</span> <span class="letters">${r.l}</span></div>
          <div>${r.x}</div>
          <div class="ex"><span class="qq">${shown} <span class="num">${arNum(a)}</span></span>
            <span class="small">${esc(Q[s - 1].ar)} : ${arNum(a)}</span>
            <button class="btn" data-s="${s}" data-a="${a}" data-act="hear">▶ استماع</button>
            <button class="btn" data-s="${s}" data-a="${a}" data-act="talqeen">ترديد بعد الشيخ ×٣</button>
            <button class="btn ghost" data-s="${s}" data-a="${a}" data-act="recite">🎙 تسميع</button>
          </div></div>`;
      }).join("")}</div></details>`).join("");
  }
  $("#lessons").addEventListener("click", e => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const s = +b.dataset.s, a = +b.dataset.a;
    if (b.dataset.act === "hear") play(s, a - 1, { reps: 1 });
    if (b.dataset.act === "talqeen") {
      const was = P.talqeen; P.talqeen = true; $("#p-talqeen").setAttribute("aria-pressed", "true");
      play(s, a - 1, { reps: 3, onEnd: () => { P.talqeen = was; $("#p-talqeen").setAttribute("aria-pressed", was); } });
    }
    if (b.dataset.act === "recite") { setTasmee(s, a); location.hash = "#tasmee"; }
  });

  /* ================= تلوين التجويد ================= */
  const PRI = { madd_lazim: 9, madd_muttasil: 8, madd_munfasil: 7, iqlab: 7, idgham_g: 6, idgham_ng: 6, ikhfa: 6, ikhfa_sh: 6, idgham_sh: 6, ghunna: 5, qalqala: 5, qalqala_k: 5, tafkheem_j: 4, tarqeeq_j: 4, madd_arid: 4, madd_leen: 4, izhar: 3, izhar_sh: 3, shamsiyya: 2, idgham_l: 2, silent: 1 };
  const tjCache = new Map();
  function tjAnalyze(text) { if (!tjCache.has(text)) tjCache.set(text, TJ.analyze(text)); return tjCache.get(text); }
  function tjHTML(text) {
    const { W, R } = tjAnalyze(text), map = {};
    for (const r of R) { const k = r.w + ":" + r.k; if (!map[k] || PRI[r.rule] > PRI[map[k]]) map[k] = r.rule; }
    return W.map((cl, w) => cl.map((c, k) => { const r = map[w + ":" + k]; return r ? `<span class="tj tj-${TJ.INFO[r][1]}" data-r="${r}">${c.t}</span>` : c.t; }).join(""));
  }
  function showTip(box, rule, s, a) {
    const I = TJ.INFO[rule]; if (!box || !I) return;
    box.hidden = false;
    box.innerHTML = `<b>${I[0]}:</b>${esc(I[2])} ${hasAudio(s) ? `<button class="btn" style="margin-right:6px">▶ الاستماع للشيخ</button>` : ""}`;
    const b = box.querySelector("button"); if (b) b.onclick = () => play(s, a - 1, { reps: 1 });
  }

  /* ================= محرّك التصحيح الآلي (Tilawa) ================= */
  const ENG = { p: null, ref: null };
  function loadEngine(onStep) {
    if (ENG.p) return ENG.p;
    ENG.p = (async () => {
      for (let i = 0; i < 50 && !window.TilawaLib; i++) await new Promise(r => setTimeout(r, 100));
      if (!window.TilawaLib) throw { code: "lib" };
      onStep("تجهيز محرّك التصحيح…");
      if (!ENG.ref) { const r = await fetch("engine/reference/ref-v2.json"); if (!r.ok) throw { code: "download" }; ENG.ref = await r.json(); }
      return window.TilawaLib.createTilawa({
        tier: "lite", assetBase: new URL("engine/", location.href).href, reference: ENG.ref,
        providers: ["wasm"], threads: 1, recordEvidence: true,
        onProgress: p => {
          if (p.stage === "model" && !p.fromCache && p.fraction < 1) onStep(`تحميل محرّك التصحيح لأول مرة… ${arNum(Math.round(p.fraction * 100))}٪`);
          else if (p.stage === "warmup") onStep("تجهيز المحرّك…");
        }
      });
    })();
    ENG.p.catch(() => { ENG.p = null; });
    return ENG.p;
  }
  async function decodeToMono(blob) {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    try {
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      if (buf.duration > 300) throw { code: "too_long" };
      const n = buf.length, out = new Float32Array(n);
      for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) out[i] += d[i] / buf.numberOfChannels; }
      return { data: out, rate: buf.sampleRate };
    } catch (e) { throw e && e.code ? e : { code: "bad_format" }; }
    finally { try { ctx.close(); } catch {} }
  }
  // يجمع نتائج جلسة منتهية: أخطاء الكلمات + فحص التشكيل والتجويد
  function finishSession(session, events, s, a) {
    const ms = session.mistakes();
    let obs = [];
    try {
      const seen = new Set();
      for (const chunk of session.evidence() || []) { const fm = chunk.frameMs || 40; for (const ph of chunk.phonemes || []) { const k = ph.start + ":" + ph.p; if (seen.has(k)) continue; seen.add(k); obs.push({ p: ph.p, t: ph.start * fm, conf: ph.conf == null ? 1 : ph.conf }); } }
      obs.sort((x, y) => x.t - y.t);
    } catch {}
    try { session.dispose(); } catch {}
    let reached = 0, locked = false;
    for (const e of events) if (e.type === "position") {
      if (e.state === "locked") locked = true;
      const w = e.observed && e.observed[0] && e.observed[0].word;
      if (w && w.surah === s && w.ayah === a) reached = Math.max(reached, w.word);
    }
    const mistakes = ms.filter(m => m.location && m.location.surah === s && m.location.ayah === a)
      .map(m => ({ w: m.location.word, cls: m.errorClass, exp: m.expected || "", obs: m.observed || "", t: Math.round(m.timeMs || 0) }));
    let fine = null;
    try { if (locked || obs.length > 5) fine = fineCheck(s, a, obs, new Set(mistakes.filter(m => m.cls !== "added_word").map(m => m.w))); } catch (e) { console.error(e); }
    if (!locked && fine && !fine.unclear && obs.length > 5) locked = true;
    return { v: 2, locked, reached, mistakes, fine };
  }
  async function analyze(blob, s, a, onStep) {
    const tilawa = await loadEngine(onStep);
    onStep("أستمع إلى تلاوتك…");
    const { data, rate } = await decodeToMono(blob);
    const session = tilawa.startMemorization({ surah: s, fromAyah: a, toAyah: a }, { confirm: { after: "next-word" } });
    const events = []; session.subscribe(e => events.push(e));
    const step = Math.round(rate * 0.5);
    for (let i = 0; i < data.length; i += step) {
      await session.pushAudio(data.subarray(i, i + step), rate);
      onStep(`أحلّل تلاوتك… ${arNum(Math.min(100, Math.round(100 * (i + step) / data.length)))}٪`);
    }
    await session.end();
    return finishSession(session, events, s, a);
  }

  /* ===== التسجيل المباشر من الميكروفون ===== */
  let LIVE = null;
  function pcmToWav(chunks, rate) {
    let n = 0; for (const c of chunks) n += c.length;
    const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const W = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    W(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); W(8, "WAVE"); W(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); W(36, "data"); v.setUint32(40, n * 2, true);
    let o = 44; for (const c of chunks) for (let i = 0; i < c.length; i++) { const x = Math.max(-1, Math.min(1, c[i])); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); o += 2; }
    return new Blob([buf], { type: "audio/wav" });
  }
  function setLiveBtn(on) {
    const b = $("#live-btn");
    b.classList.toggle("on", on);
    b.innerHTML = on ? "■ إنهاء التلاوة" : "🎙 بدء التلاوة";
    $("#t-target").classList.toggle("listening", on);
  }
  const MIC_ERR = {
    denied: "لم يُسمح باستخدام الميكروفون. يمكن السماح للموقع بالميكروفون من إعدادات المتصفح ثم إعادة المحاولة.",
    unavailable: "لم أجد ميكروفونًا يعمل في هذا الجهاز.",
    "insecure-context": "الميكروفون يحتاج فتح الموقع عبر https."
  };
  function liveWordIndex(s, a, w) { const rw = refWord(s, a, w); return rw.idx; }
  function onLiveEvent(e, s, a) {
    const spans = $("#t-target").querySelectorAll(".w");
    if (e.type === "position") {
      const ref = e.expected || (e.observed && e.observed[0] && e.observed[0].word);
      if (ref && ref.surah === s && ref.ayah === a) {
        const idx = liveWordIndex(s, a, ref.word);
        spans.forEach((sp, i) => { sp.classList.toggle("cur", i === idx); if (i < idx) sp.classList.add("done"); });
      }
    } else if (e.type === "checker" && e.location && e.location.surah === s && e.location.ayah === a) {
      const idx = liveWordIndex(s, a, e.location.word); const sp = spans[idx];
      if (sp) { sp.classList.toggle("live-err", e.state === "suspected" || e.state === "confirmed"); }
    }
  }
  async function toggleLive() {
    if (LIVE) { if (LIVE.mic) stopLive(); return; }
    if (busy) return;
    stopAll();
    let prepared = null;
    try { if (window.TilawaLib) prepared = window.TilawaLib.prepareMicrophone(); } catch {}
    const s = state.tSurah, a = state.tAyah;
    LIVE = { s, a, prepared, pcm: [], events: [] };
    setLiveBtn(true); renderTarget(null);
    try {
      const tilawa = await loadEngine(msg => setRec(msg));
      if (!prepared) prepared = window.TilawaLib.prepareMicrophone();
      const session = tilawa.startMemorization({ surah: s, fromAyah: a, toAyah: a }, { confirm: { after: "next-word" } });
      LIVE.session = session;
      session.subscribe(e => { if (LIVE && LIVE.session === session) { LIVE.events.push(e); onLiveEvent(e, s, a); } });
      session.onAudio(pcm => { if (LIVE && LIVE.session === session) LIVE.pcm.push(new Float32Array(pcm)); });
      LIVE.mic = await tilawa.listen(session, { prepared });
      setRec("جارٍ الاستماع… وعند الانتهاء من الآية: «إنهاء التلاوة».");
    } catch (e) {
      try { prepared && prepared.release(); } catch {}
      LIVE = null; setLiveBtn(false);
      setRec(MIC_ERR[e && e.reason] || ERRS[e && e.code] || "تعذّر تشغيل الميكروفون أو محرّك التصحيح. يُرجى إعادة تحميل الصفحة والمحاولة مرة أخرى.", true);
      if (!(e && (e.reason || e.code))) console.error(e);
    }
  }
  async function stopLive() {
    const L = LIVE; LIVE = null; setLiveBtn(false);
    busy = true; setRec("أحلّل تلاوتك…");
    let auto = null;
    try { await L.mic.stop(); auto = finishSession(L.session, L.events, L.s, L.a); setRec(""); }
    catch (e) { console.error(e); setRec("تعذّر تحليل التلاوة. يُرجى المحاولة مرة أخرى.", true); }
    busy = false;
    if (!L.pcm.length) return;
    const wav = pcmToWav(L.pcm, 16000);
    await showResult(wav, L.s, L.a, auto);
  }
  // وصف الفرق بين النطق الصحيح وما سُمع
  const PHN = { "َ": "الفتحة", "ُ": "الضمة", "ِ": "الكسرة", "ا": "مد الألف", "ۦ": "مد الياء", "ۥ": "مد الواو", "ڇ": "القلقلة", "ں": "غنة النون", "۾": "غنة الميم" };
  const phName = c => PHN[c] || `حرف «${c}»`;
  const MAKH = {
    "حه": "الحاء من وسط الحلق بصوت مبحوح قوي، والهاء من أقصى الحلق خفيفة.",
    "عء": "العين من وسط الحلق بصوت مجهور، والهمزة من أقصى الحلق بانحباس الصوت.",
    "صس": "الصاد مفخّمة بإطباق اللسان على سقف الفم، والسين مرققة.",
    "ضد": "الضاد من حافة اللسان مع الأضراس العليا مفخّمة، والدال من طرف اللسان مرققة.",
    "طت": "الطاء مفخّمة بإطباق، والتاء مرققة؛ ومخرجهما من طرف اللسان مع أصول الثنايا العليا.",
    "قك": "القاف من أقصى اللسان مع ما يحاذيه من الحنك مفخّمة، والكاف أسفل منها قليلًا مرققة.",
    "ذز": "الذال بطرف اللسان مع أطراف الثنايا العليا (يخرج طرف اللسان قليلًا)، والزاي من طرف اللسان خلف الثنايا.",
    "ثس": "الثاء بطرف اللسان مع أطراف الثنايا العليا (يخرج طرف اللسان قليلًا)، والسين من طرف اللسان خلف الثنايا.",
    "ظز": "الظاء مفخّمة ويخرج طرف اللسان مع أطراف الثنايا العليا، والزاي مرققة من خلف الثنايا.",
    "ظذ": "الظاء والذال من مخرج واحد، لكن الظاء مفخّمة والذال مرققة.",
    "خغ": "الخاء مهموسة والغين مجهورة، وكلاهما من أدنى الحلق."
  };
  function makhTip(x, y) { return MAKH[x + y] || MAKH[y + x] || ""; }
  function diffOps(e, o) {
    const A = [...e], B = [...o], m = A.length, n = B.length, D = [];
    for (let i = 0; i <= m; i++) { D[i] = [i]; for (let j = 1; j <= n; j++) D[i][j] = i ? Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1)) : j; }
    const ops = []; let i = m, j = n;
    while (i || j) {
      if (i && j && D[i][j] === D[i - 1][j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1)) { if (A[i - 1] !== B[j - 1]) ops.push({ t: "sub", e: A[i - 1], o: B[j - 1], prev: A[i - 2] }); i--; j--; }
      else if (i && D[i][j] === D[i - 1][j] + 1) { ops.push({ t: "del", e: A[i - 1], prev: A[i - 2], next: A[i] }); i--; }
      else { ops.push({ t: "ins", o: B[j - 1], prev: B[j - 2], next: B[j] }); j--; }
    }
    return ops.reverse();
  }
  function describe(exp, obs) {
    if (!exp && !obs) return { lines: [], tips: [] };
    const lines = [], tips = new Set();
    for (const op of diffOps(exp, obs).slice(0, 5)) {
      if (op.t === "sub") { lines.push(`نُطق ${phName(op.o)} بدل ${phName(op.e)}`); const t = makhTip(op.e, op.o); if (t) tips.add(t); }
      else if (op.t === "del") lines.push(op.prev === op.e || op.next === op.e ? `قِصَر في ${phName(op.e)}` : `سقط ${phName(op.e)}`);
      else lines.push(op.prev === op.o || op.next === op.o ? `زيادة في ${phName(op.o)}` : `زيادة ${phName(op.o)}`);
    }
    return { lines: [...new Set(lines)], tips: [...tips] };
  }
  const pretty = p => p.replace(/ۦ/g, "ي").replace(/ۥ/g, "و").replace(/ں/g, "ن").replace(/۾/g, "م").replace(/ڇ/g, "").replace(/(.)\1+/g, "$1");
  function refWord(s, a, w) {
    const words = Q[s - 1].v[a - 1].split(" ").filter(Boolean);
    const R = ENG.ref && ENG.ref.ayahs.find(x => x.s === s && x.a === a);
    if (R && R.w.length !== words.length) return { text: R.w[w - 1] || "", idx: -1 };
    return { text: words[w - 1] || (R && R.w[w - 1]) || "", idx: w - 1 };
  }

  /* ===== فحص التشكيل والتجويد من تسلسل الأصوات المسموعة (تقديري) ===== */
  const FV = "َُِ", FM = "اۦۥ", FG = "ں۾";
  const tokCls = c => FV.includes(c) ? "v" : FM.includes(c) ? "m" : c === "ڇ" ? "q" : FG.includes(c) ? "g" : "c";
  const VNAME = { "َ": "فتحة", "ُ": "ضمة", "ِ": "كسرة" };
  const MNAME = { "ا": "مد الألف", "ۦ": "مد الياء", "ۥ": "مد الواو" };
  function fineCheck(s, a, obs, skipWords) {
    const R = ENG.ref && ENG.ref.ayahs.find(x => x.s === s && x.a === a);
    if (!R || obs.length < 3) return null;
    const E = [...R.p], O = obs.map(o => o.p), m = E.length, n = O.length, W = n + 1;
    const wordOf = new Int16Array(m); let wi = 0;
    for (let i = 0; i < m; i++) { while (wi + 1 < R.o.length && i >= R.o[wi + 1]) wi++; wordOf[i] = wi; }
    const sub = (e, o) => e === o ? 0 : (tokCls(e) === tokCls(o) ? (tokCls(e) === "v" ? 0.6 : 1) : 1.4);
    const del = i => (E[i] === E[i - 1] || E[i] === E[i + 1]) ? 0.45 : (tokCls(E[i]) === "q" ? 0.5 : 1);
    const ins = j => (O[j] === O[j - 1] || O[j] === O[j + 1]) ? 0.45 : 1;
    // الوقف على آخر الكلمة ثم الابتداء بهمزة الوصل جائز: لا يُحسب خطأ
    const ends = new Set(), waslStart = new Set();
    for (let k = 0; k < R.o.length; k++) { const e = (k + 1 < R.o.length ? R.o[k + 1] : m) - 1; ends.add(e); ends.add(e - 1); if (k > 0 && R.w[k] && R.w[k][0] === "\u0671") waslStart.add(R.o[k]); }
    const delOrig = del;
    const delC = i => i < 3 ? 0.3 : (ends.has(i) && i < m - 1 && (tokCls(E[i]) === "v" || (E[i] === "\u0646" && tokCls(E[i - 1]) === "v"))) ? 0.2 : delOrig(i);
    const insC = (i, j) => (waslStart.has(i) && (O[j] === "\u0621" || (tokCls(O[j]) === "v" && O[j - 1] === "\u0621"))) ? 0.2 : ins(j);
    const D = new Float32Array((m + 1) * W), B = new Uint8Array((m + 1) * W);
    for (let i = 1; i <= m; i++) { D[i * W] = D[(i - 1) * W] + delC(i - 1); B[i * W] = 2; }
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      let best = D[(i - 1) * W + j - 1] + sub(E[i - 1], O[j - 1]), how = 1;
      const d = D[(i - 1) * W + j] + delC(i - 1); if (d < best) { best = d; how = 2; }
      const s2 = D[i * W + j - 1] + insC(i, j - 1); if (s2 < best) { best = s2; how = 3; }
      D[i * W + j] = best; B[i * W + j] = how;
    }
    let jEnd = 0; for (let j = 1; j <= n; j++) if (D[m * W + j] < D[m * W + jEnd]) jEnd = j;
    const al = new Array(m).fill(-1), insAt = Array.from({ length: m + 1 }, () => []);
    let i = m, j = jEnd;
    while (i > 0) {
      const h = B[i * W + j];
      if (h === 1) { al[i - 1] = j - 1; i--; j--; }
      else if (h === 2) { i--; }
      else { insAt[i].push(j - 1); j--; }
    }
    // جودة المحاذاة: لو كانت التكلفة عالية جدًا فالتسجيل غير واضح
    if (D[m * W + jEnd] / m > 0.45) return { unclear: true, issues: [] };
    const conf = k => k >= 0 ? obs[k].conf : 0;
    const timeOf = i0 => { for (let k = i0; k >= 0; k--) if (al[k] >= 0) return Math.round(obs[al[k]].t); return 0; };
    const prevCons = i0 => { for (let k = i0 - 1; k >= 0; k--) if (tokCls(E[k]) === "c") return E[k]; return ""; };
    const issues = [];
    const add = (i0, kind, msg, tip) => { const w = wordOf[i0] + 1; if (skipWords.has(w)) return;
      if (i0 < 3 && (/^(سُكّن|سقط)/.test(msg) || kind === "مخرج")) return;
      if (ends.has(i0) && i0 < m - 1 && (/^(سُكّن|سقط)/.test(msg) || (kind === "مخرج" && msg.includes("«\u0621»")))) return; issues.push({ w, kind, msg, tip: tip || "", t: timeOf(i0) }); };
    // على مستوى المقاطع المكررة: المد والغنة والشدة
    for (let s0 = 0; s0 < m;) {
      let e0 = s0; while (e0 + 1 < m && E[e0 + 1] === E[s0]) e0++;
      const ch = E[s0], cnt = e0 - s0 + 1, cl = tokCls(ch);
      let got = 0, confSum = 0, seen = 0;
      for (let k = s0; k <= e0; k++) { if (al[k] >= 0) { seen++; confSum += conf(al[k]); if (O[al[k]] === ch) got++; } }
      for (let k = s0; k <= e0 + 1; k++) for (const jj of insAt[k] || []) if (O[jj] === ch) got++;
      const nearOk = (al[s0 - 1] >= 0 ? conf(al[s0 - 1]) : 0.6) >= 0.5 && (al[e0 + 1] >= 0 ? conf(al[e0 + 1]) : 0.6) >= 0.5;
      const C = prevCons(s0);
      if (cl === "m" && cnt >= 2 && nearOk) {
        if (cnt >= 4 && got <= cnt - 2) add(s0, "مد", `${MNAME[ch]}${C ? ` بعد «${C}»` : ""} أقصر من المطلوب: حوالي ${arNum(Math.max(got, 1))} بدل ${arNum(cnt)} حركات`, "المد المتصل والمنفصل ٤ أو ٥ حركات، واللازم ٦ حركات.");
        else if (cnt === 2 && got === 0) add(s0, "مد", `لم يُمدّ ${MNAME[ch]}${C ? ` بعد «${C}»` : ""}`, "المد الطبيعي حركتان.");
        else if (cnt === 2 && got >= 4) add(s0, "مد", `زيادة في المد الطبيعي${C ? ` بعد «${C}»` : ""}`, "المد الطبيعي حركتان فقط.");
      } else if (cl === "g" && nearOk) {
        if (got === 0) {
          const cand = []; for (let k = s0; k <= e0; k++) { if (al[k] >= 0) cand.push(al[k]); for (const jj of insAt[k] || []) cand.push(jj); } for (const jj of insAt[e0 + 1] || []) cand.push(jj);
          const j0 = cand.find(k => (O[k] === "\u0646" || O[k] === "\u0645") && conf(k) >= 0.55);
          if (j0 !== undefined) add(s0, "إخفاء", `أُظهرت ${O[j0] === "\u0646" ? "النون" : "الميم"} والصواب إخفاؤها مع الغنة`, "الإخفاء: صوت بين الإظهار والإدغام مع غنة بمقدار حركتين.");
          else add(s0, "غنة", "لم تظهر غنة الإخفاء بوضوح", "تُطال الغنة حركتين من الخيشوم.");
        }
      } else if (cl === "c" && cnt >= 3 && (ch === "ن" || ch === "م") && nearOk) {
        if (got <= cnt - 2) add(s0, "غنة", `غنة ${ch === "ن" ? "النون" : "الميم"} أقصر من المطلوب`, "الغنة في النون والميم المشددتين وفي الإدغام بغنة: حركتان.");
      } else if (cl === "c" && cnt === 2 && nearOk && seen >= 1) {
        if (got <= 1) add(s0, "شدة", `لم يُشدَّد «${ch}»`, "الحرف المشدد حرفان: الأول ساكن والثاني متحرك.");
      } else if (cl === "q" && nearOk) {
        if (got === 0) add(s0, "قلقلة", `لم تظهر قلقلة «${C}»`, "حروف القلقلة (قطب جد) إذا سكنت تُنطق بنبرة واضحة.");
      }
      // على مستوى الحرف الواحد
      if (cnt === 1) {
        const j0 = al[s0];
        if (cl === "v") {
          const ctxOk = k => k >= 0 && k < m && al[k] >= 0 && O[al[k]] === E[k] && conf(al[k]) >= 0.7;
          if (j0 >= 0 && tokCls(O[j0]) === "v" && O[j0] !== ch && conf(j0) >= 0.8 && ctxOk(s0 - 1) && (s0 + 1 >= m || tokCls(E[s0 + 1]) !== "c" || ctxOk(s0 + 1))) add(s0, "حركة", `نُطقت ${VNAME[O[j0]]} بدل ${VNAME[ch]} على «${C}»`, "");
          else if (j0 < 0 && ctxOk(s0 - 1) && ctxOk(s0 + 1) && !(insAt[s0 + 1] || []).some(k => tokCls(O[k]) === "v")) add(s0, "حركة", `سُكّن «${C}» والصواب ${VNAME[ch]}`, "");
        } else if (cl === "c") {
          if (j0 >= 0 && tokCls(O[j0]) === "c" && O[j0] !== ch && conf(j0) >= 0.6) add(s0, "مخرج", `نُطق «${O[j0]}» بدل «${ch}»`, makhTip(ch, O[j0]));
          else if (j0 < 0 && nearOk) add(s0, "حرف", `سقط حرف «${ch}»`, "");
          // حركة زائدة على حرف ساكن
          const nx = E[s0 + 1];
          if (nx && tokCls(nx) === "c" && (insAt[s0 + 1] || []).some(k => tokCls(O[k]) === "v" && conf(k) >= 0.6)) add(s0, "حركة", `حُرّك «${ch}» والصواب أنه ساكن`, "");
        }
      }
      s0 = e0 + 1;
    }
    // حد أقصى ٣ ملاحظات لكل كلمة
    const per = {}; const out = [];
    for (const x of issues) { per[x.w] = (per[x.w] || 0) + 1; if (per[x.w] <= 3) out.push(x); }
    const wt = R.o.map((o, k) => { const e = k + 1 < R.o.length ? R.o[k + 1] : m; for (let q = o; q < e; q++) if (al[q] >= 0) return Math.round(obs[al[q]].t); return null; });
    return { unclear: false, issues: out.slice(0, 40), wt, heard: O.join("").slice(0, 3000), ref: R.p };
  }

  /* ================= سجل التلاوات (محفوظ على هذا الجهاز) ================= */
  const RV = { db: null, canSubs: true, canReview: false, subs: [], reviews: {}, open: null, sel: null, ready: true, err: "", local: null, marking: false };
  const ERR_TYPES = [];
  const fmtDate = t => { try { return new Date(t).toLocaleDateString("ar-EG", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }); } catch { return ""; } };
  const setRec = (msg, err) => { const el = $("#rec-state"); el.textContent = msg; el.className = err ? "err-msg" : "small"; };
  // IndexedDB للتسجيلات الصوتية
  const IDB = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => { try { const r = indexedDB.open("rattil", 1); r.onupgradeneeded = () => r.result.createObjectStore("rec"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }));
    const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction("rec", mode); const st = t.objectStore("rec"); const q = fn(st); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
    return { put: (k, v) => tx("readwrite", s => s.put(v, k)), get: k => tx("readonly", s => s.get(k)), del: k => tx("readwrite", s => s.delete(k)) };
  })();
  function loadSubs() { RV.subs = store.get("subs", []); }
  function saveSubs() { store.set("subs", RV.subs.slice(0, 150)); }
  function wireReviews() { loadSubs(); }
  function renderReviewsIfOpen() { if (location.hash === "#tasmee" && Q.length) { if (RV.open) renderDetail(); else renderReviews(); } }
  async function saveRecording(blob, s, a, auto) {
    const id = "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await IDB.put(id, blob);
    RV.subs.unshift({ id, surah: s, ayah: a, createdAt: Date.now(), self: {}, auto });
    saveSubs();
    return id;
  }
  const ERRS = {
    lib: "لم يُحمَّل محرّك التصحيح. يُرجى إعادة تحميل الصفحة، ويُفضَّل متصفح كروم.",
    download: "تعذّر تحميل محرّك التصحيح. يُرجى التحقق من الاتصال ثم إعادة المحاولة.",
    too_long: "التسجيل أطول من ٥ دقائق. الأفضل تسجيل آية واحدة في كل مرة.",
    bad_format: "لم أستطع قراءة صيغة هذا الملف."
  };
  let busy = false;
  async function showResult(blob, s, a, auto) {
    try { window.goatcounter && window.goatcounter.count && window.goatcounter.count({ path: "tasmee", title: "تسميع آية", event: true }); } catch {}
    const url = URL.createObjectURL(blob);
    RV.local = { id: "local", surah: s, ayah: a, url, createdAt: Date.now(), self: {}, auto };
    RV.open = "local"; RV.sel = null; RV.marking = false;
    renderDetail();
    $("#rv-detail").scrollIntoView({ block: "start", behavior: "smooth" });
    try { const id = await saveRecording(blob, s, a, auto); if (RV.open === "local") RV.local.savedId = id; } catch { setRec("تم التصحيح، لكن تعذّر حفظ التسجيل على الجهاز.", true); }
  }
  async function handleRecording(file) {
    if (busy || LIVE) return; busy = true;
    const s = state.tSurah, a = state.tAyah;
    let auto = null;
    try { auto = await analyze(file, s, a, msg => setRec(msg)); setRec(""); }
    catch (e) { setRec(ERRS[e && e.code] || "تعذّر التصحيح الآلي لهذا الملف.", true); if (!(e && e.code)) console.error(e); }
    busy = false;
    await showResult(file, s, a, auto);
  }
  async function openSaved(id) {
    const x = RV.subs.find(v => v.id === id); if (!x) return;
    if (!x.url) { try { const b = await IDB.get(id); if (b) x.url = URL.createObjectURL(b); } catch {} }
    RV.open = id; RV.sel = null; RV.marking = false; renderDetail(); $("#rv-detail").scrollIntoView({ block: "start" });
  }
  function autoPill(x) {
    const A = x.auto; if (!A) return "";
    if (!A.locked) return `<span class="pill wait">لم يتعرّف على الآية</span>`;
    const nf = A.fine && A.fine.issues ? A.fine.issues.length : 0;
    return (A.mistakes.length ? `<span class="pill errs">${arNum(A.mistakes.length)} خطأ في الكلمات</span>` : `<span class="pill done">الكلمات صحيحة</span>`) + (nf ? `<span class="pill wait">${arNum(nf)} ملاحظة تجويد</span>` : "");
  }
  function renderReviews() {
    $("#rv-detail").hidden = true; $("#rv-list-wrap").hidden = false;
    const L = $("#rv-list");
    if (!RV.ready) { L.innerHTML = `<div class="small">جارٍ تحميل السجل…</div>`; return; }
    if (RV.err) { L.innerHTML = `<div class="small">${esc(RV.err)}</div>`; return; }
    if (!RV.subs.length) { L.innerHTML = `<div class="small">لا توجد تلاوات محفوظة بعد. يبدأ التسجيل من زر «بدء التلاوة» بالأعلى.</div>`; return; }
    L.innerHTML = RV.subs.map(x => {
      const su = Q[x.surah - 1]; if (!su) return "";
      const rv = RV.reviews[x.id], n = rv && rv.marks ? rv.marks.length : 0;
      const teacher = rv && rv.done ? (n ? `<span class="pill errs">المعلّمة: ${arNum(n)} ملاحظة</span>` : `<span class="pill done">المعلّمة: لا أخطاء</span>`) : n ? `<span class="pill errs">المعلّمة: ${arNum(n)} ملاحظة</span>` : "";
      return `<button class="sub" data-id="${esc(x.id)}"><span class="t">${esc(su.ar)} <span>· الآية ${arNum(x.ayah)}</span></span>${autoPill(x)}${teacher}<span class="small">${esc(fmtDate(x.createdAt))}</span></button>`;
    }).join("") + `<div class="tools" id="rv-clear-row"><button class="btn ghost" id="rv-clear">🗑 مسح السجل كله</button></div>`;
  }
  $("#rv-list").addEventListener("click", async e => {
    if (e.target.closest("#rv-clear")) {
      $("#rv-clear-row").innerHTML = `<span class="err-msg">مسح كل التلاوات (${arNum(RV.subs.length)}) نهائيًا من هذا الجهاز؟</span> <button class="btn" id="rv-clear-yes">نعم، مسح الكل</button> <button class="btn" id="rv-clear-no">إلغاء</button>`;
      return;
    }
    if (e.target.closest("#rv-clear-no")) { renderReviews(); return; }
    if (e.target.closest("#rv-clear-yes")) {
      const ids = RV.subs.map(v => v.id); RV.subs = []; saveSubs();
      for (const id of ids) { try { await IDB.del(id); } catch {} }
      RV.open = null; renderReviews(); return;
    }
    const b = e.target.closest(".sub"); if (!b) return; openSaved(b.dataset.id);
  });

  function autoSection(x) {
    const A = x.auto, su = Q[x.surah - 1];
    if (!A) return `<div class="card"><b>التصحيح الآلي</b><div class="small">لم يتم التصحيح الآلي لهذه التلاوة.</div></div>`;
    const total = su.v[x.ayah - 1].split(" ").filter(Boolean).length;
    if (!A.locked) return `<div class="card"><b>التصحيح الآلي</b><div class="err-msg">لم أتعرّف على تلاوة سورة ${esc(su.ar)} الآية ${arNum(x.ayah)} في هذا التسجيل.</div><div class="small">يُرجى التأكد من اختيار الآية الصحيحة، ومن وضوح الصوت وهدوء المكان، والبدء بالآية مباشرة دون الاستعاذة أو البسملة.</div></div>`;
    const wrongIdx = new Set(A.mistakes.filter(m => m.cls !== "added_word").map(m => m.w));
    const ok = Math.max(0, total - wrongIdx.size);
    const NAMES = { wrong_word: "نطق مختلف", omitted_word: "كلمة لم تُقرأ", added_word: "زيادة", skipped_passage: "تخطّي جزء من الآية" };
    const items = A.mistakes.map((m, j) => {
      const rw = refWord(x.surah, x.ayah, m.w), d = describe(m.exp, m.obs);
      return `<li><span class="qq">${rw.text}</span><b>${NAMES[m.cls] || "خطأ"}</b>
        ${m.cls === "omitted_word" ? `<span>لم أسمع هذه الكلمة.</span>` : ""}
        ${m.cls === "added_word" ? `<span>سمعتُ كلامًا زائدًا بعد هذه الكلمة.</span>` : ""}
        ${d.lines.length ? `<span class="tip" style="flex:1 1 100%">${d.lines.map(esc).join("، ")}.</span>` : ""}
        ${m.exp || m.obs ? `<span class="small" style="flex:1 1 100%">الصحيح: <span class="ph">${esc(pretty(m.exp))}</span> · سمعتُ: <span class="ph">${esc(pretty(m.obs)) || "—"}</span></span>` : ""}
        ${d.tips.map(t => `<span class="small" style="flex:1 1 100%">💡 ${esc(t)}</span>`).join("")}
        <span class="acts" style="flex:1 1 100%">${hasAudio(x.surah) ? `<button class="btn" data-sh="1">▶ الشيخ</button>` : ""}<button class="btn" data-seek="${m.t}">▶ تلاوتي عند الخطأ</button></span></li>`;
    }).join("");
    return `<div class="card">
      <b>التصحيح الآلي</b>
      <div class="result-score">الكلمات: ${arNum(ok)} من ${arNum(total)} صحيحة</div>
      ${A.mistakes.length ? `<ul class="marks auto">${items}</ul>` : `<div class="good-msg">كلمات الآية كلها صحيحة${A.fine && A.fine.issues && A.fine.issues.length ? "؛ وملاحظات التشكيل والتجويد بالأسفل." : "."}</div>`}
      ${fineHTML(x)}
      <div class="small">الكلمات يفحصها المحرّك مباشرة. أما ملاحظات التشكيل والتجويد فهي تقديرية: أستخرجها بمقارنة الأصوات التي سمعها المحرّك بالقراءة الصحيحة، وقد تخطئ أحيانًا، خصوصًا مع الضوضاء. يُستحسن الاستماع للشيخ عند كل ملاحظة قبل اعتمادها.</div>
    </div>`;
  }

  function fineHTML(x) {
    const F = x.auto && x.auto.fine;
    if (!F) return `<div class="small">فحص التشكيل والتجويد غير متاح لهذا التسجيل.</div>`;
    const dbg = F.heard ? `<details class="small dbg"><summary>تفاصيل ما سمعه المحرّك</summary><div>الصحيح: <span class="ph">${esc(pretty(F.ref || ""))}</span></div><div>سمعتُ: <span class="ph">${esc(pretty(F.heard))}</span></div></details>` : "";
    if (F.unclear) return dbg + `<div class="note warn">الصوت غير واضح بما يكفي لفحص التشكيل والتجويد. يُستحسن إعادة التسجيل قريبًا من الجوال في مكان هادئ.</div>`;
    const iss = F.issues.filter(it => ["حركة", "مخرج", "حرف", "شدة"].includes(it.kind));
    if (!iss.length) return `<div class="fine-head">الحركات والحروف</div><div class="good-msg">لم ألحظ أخطاء في الحركات والشدة ومخارج الحروف.</div>` + dbg;
    const byW = {}; for (const it of iss) (byW[it.w] = byW[it.w] || []).push(it);
    return `<div class="fine-head">الحركات والحروف <span class="pill wait">تقديري</span></div>
      <ul class="marks fine">${Object.keys(byW).map(w => { const rw = refWord(x.surah, x.ayah, +w); const its = byW[w];
        return `<li><span class="qq">${rw.text}</span>${its.map(it => `<span class="fi"><b>${esc(it.kind)}:</b> ${esc(it.msg)}${it.tip ? `<span class="small"> — ${esc(it.tip)}</span>` : ""}</span>`).join("")}
          <span class="acts" style="flex:1 1 100%">${hasAudio(x.surah) ? `<button class="btn" data-sh="1">▶ الشيخ</button>` : ""}<button class="btn" data-seek="${its[0].t + 2000}">▶ تلاوتي هنا</button></span></li>`; }).join("")}</ul>` + dbg;
  }
  const RK = { ghunna: ["غنة", "شدة"], idgham_g: ["غنة", "شدة"], idgham_sh: ["غنة", "شدة"], ikhfa: ["إخفاء", "غنة"], ikhfa_sh: ["إخفاء", "غنة"], iqlab: ["إخفاء", "غنة"],
    madd_muttasil: ["مد"], madd_munfasil: ["مد"], madd_lazim: ["مد"], madd_arid: ["مد"], madd_leen: ["مد"], qalqala: ["قلقلة"], qalqala_k: ["قلقلة"] };
  function tajweedCard(x, checks, A) {
    const AU = x.auto, F = AU && AU.fine;
    const measurable = !!(AU && AU.locked && F && !F.unclear) && refWord(x.surah, x.ayah, 1).idx >= 0;
    const wordErr = new Set(AU && AU.mistakes ? AU.mistakes.filter(m => m.cls !== "added_word").map(m => m.w) : []);
    let okN = 0, totN = 0;
    const rows = checks.map(({ r }) => {
      const I = TJ.INFO[r.rule], kinds = RK[r.rule], refW = r.w + 1;
      let v;
      if (!kinds) v = { t: "ear", label: "المقارنة بالسماع" };
      else if (!measurable) v = { t: "na", label: "لم يُقيَّم" };
      else if (wordErr.has(refW)) { v = { t: "bad", label: "الكلمة نفسها قُرئت خطأ" }; totN++; }
      else {
        let its = F.issues.filter(it => it.w === refW && kinds.includes(it.kind));
        if (kinds[0] === "مد") { const c = A.W[r.w][r.k], L = c.b; const nm = /[\u064A\u06E6]/.test(L) ? MNAME["\u06E6"] : /[\u0648\u06E5]/.test(L) ? MNAME["\u06E5"] : MNAME["\u0627"]; its = its.filter(it => it.msg.includes(nm)); }
        totN++; if (its.length) v = { t: "bad", label: its.map(it => it.msg).join("، ") }; else { v = { t: "ok", label: "صحيح" }; okN++; }
      }
      const t = F && F.wt && F.wt[r.w] != null ? F.wt[r.w] : null;
      return `<li class="v-${v.t}"><span class="qq">${A.words[r.w]}</span><span class="rn tj-${I[1]}">${I[0]}</span>
        <span class="verdict">${v.t === "ok" ? "✓ " : v.t === "bad" ? "✗ " : v.t === "ear" ? "👂 " : ""}${esc(v.label)}</span>
        <span class="acts">${hasAudio(x.surah) ? `<button class="btn" data-sh="1">▶ الشيخ</button>` : ""}${t != null ? `<button class="btn" data-seek="${t + 2500}">▶ تلاوتي هنا</button>` : ""}</span>
        <span class="tip">${esc(I[2])}</span></li>`;
    }).join("");
    return `<div class="card">
      <b>أحكام التجويد في الآية</b>
      ${measurable && totN ? `<div class="result-score">التجويد: ${arNum(okN)} من ${arNum(totN)} صحيحة <span class="pill wait">تقديري</span></div>` : ""}
      ${!AU ? `<div class="small">بعد تسجيل التلاوة يقيّم «رتّل» كل حكم آليًا.</div>` : !measurable ? `<div class="small">تعذّر تقييم الأحكام آليًا لهذا التسجيل؛ المقارنة هنا بالسماع.</div>` : ""}
      ${checks.length ? `<ul class="checks">${rows}</ul>` : `<div class="small">لا توجد أحكام بارزة في هذه الآية.</div>`}
      <div class="small">أقيّم آليًا: الغنة والإخفاء والإدغام والإقلاب والمدود والقلقلة. أما الإظهار والتفخيم والترقيق فتُقارن بالسماع؛ لأن المحرّك يكتب لام الجلالة المفخّمة والمرققة بالحرف نفسه، فلا يفرّق بينهما. التقييم تقديري وقد يخطئ، فيُستحسن الاستماع للشيخ عند كل حكم.</div>
    </div>`;
  }
  function renderDetail() {
    const D = $("#rv-detail");
    const isLocal = RV.open === "local";
    const x = isLocal ? RV.local : RV.subs.find(s => s.id === RV.open);
    $("#rv-list-wrap").hidden = !!x; D.hidden = false;
    if (!x) { D.innerHTML = `<div class="card">لم تعد هذه التلاوة موجودة. <button class="btn" id="rv-back">رجوع للسجل</button></div>`; $("#rv-back").onclick = () => { RV.open = null; renderReviews(); }; return; }
    const savedId = isLocal ? x.savedId : x.id;
    const su = Q[x.surah - 1], text = su.v[x.ayah - 1];
    const words = tjHTML(text), A = tjAnalyze(text);
    const rv = (savedId && RV.reviews[savedId]) || {}, marks = rv.marks || [], self = x.self || {};
    const tErr = new Set(marks.map(m => m.i)), sErr = new Set(), aErr = new Set();
    if (x.auto && x.auto.mistakes) for (const m of x.auto.mistakes) { const rw = refWord(x.surah, x.ayah, m.w); if (rw.idx >= 0 && m.cls !== "added_word") aErr.add(rw.idx); }
    const fErr = new Set(); if (x.auto && x.auto.fine && x.auto.fine.issues) for (const it of x.auto.fine.issues) { const rw = refWord(x.surah, x.ayah, it.w); if (rw.idx >= 0) fErr.add(rw.idx); }
    const checks = []; const seen = new Set();
    for (const r of A.R) {
      if (r.rule === "silent" || r.rule === "shamsiyya" || r.rule === "idgham_l") continue;
      const key = `${r.w}:${r.k}:${r.rule}`; if (seen.has(key)) continue; seen.add(key);
      checks.push({ key, r }); if (self[key] === "err") sErr.add(r.w);
    }
    const canSelf = isLocal || RV.canSubs;
    const src = x.url || "";
    D.innerHTML = `
      <div class="controls"><button class="btn" id="rv-back">${isLocal ? "إغلاق النتيجة" : "→ السجل"}</button>${!isLocal && RV.canSubs ? `<button class="btn ghost" id="rv-del">حذف هذه التلاوة</button>` : ""}</div>
      <div class="card">
        <div class="small">${esc(su.ar)} · الآية ${arNum(x.ayah)} · ${esc(fmtDate(x.createdAt))}</div>
        <div class="rv-ayah${RV.canReview && RV.marking ? " marking" : ""}" id="rv-ayah">${words.map((w, i) => `<span class="w${aErr.has(i) ? " a-err" : ""}${fErr.has(i) ? " f-err" : ""}${tErr.has(i) ? " t-err" : ""}${sErr.has(i) ? " s-err" : ""}${RV.sel === i ? " sel" : ""}" data-i="${i}">${w}</span>`).join(" ")} <span class="num">${arNum(x.ayah)}</span></div>
        <div class="tj-tip" id="rv-tip" hidden></div>
        <div class="rec-row"><span class="small">تلاوتي:</span><audio id="rv-audio" controls preload="metadata" src="${esc(src)}"></audio></div>
        <div class="tools">
          ${hasAudio(x.surah) ? `<button class="btn" id="rv-sheikh">▶ تلاوة الشيخ</button><button class="btn primary" id="rv-ab">مقارنة: الشيخ ثم تلاوتي</button>` : `<a href="https://quran.com/${x.surah}/${x.ayah}" target="_blank" rel="noopener">تلاوة الشيخ على quran.com ↗</a>`}
        </div>
      </div>
      ${autoSection(x)}
      ${tajweedCard(x, checks, A)}
      ${savedId && RV.db ? `<div class="card">
        <b>تصحيح المعلّمة (اختياري)</b>
        ${marks.length ? `<ul class="marks">${marks.map((m, j) => `<li><span class="qq">${A.words[m.i] || ""}</span><b>${esc(m.type)}</b>${m.note ? `<span>${esc(m.note)}</span>` : ""}${RV.canReview ? `<button class="btn ghost" data-del="${j}" style="margin-right:auto">إزالة</button>` : ""}</li>`).join("")}</ul>`
          : `<div class="small">${rv.done ? "راجعت المعلّمة التلاوة ولم تسجّل أخطاء." : "عند مشاركة التطبيق مع المعلّم بصلاحية «مساهم» يستطيع الاستماع للتلاوة وتعليم الخطأ على الكلمة نفسها."}</div>`}
        ${RV.canReview ? `<div class="tools"><button class="btn${RV.marking ? " primary" : ""}" id="rv-mark">${RV.marking ? "إنهاء التعليم" : "✎ تعليم خطأ على كلمة"}</button>${!rv.done ? `<button class="btn" id="rv-done">✓ تمت المراجعة</button>` : ""}</div><div id="rv-form"></div>` : ""}
      </div>` : ""}`;
    $("#rv-back").onclick = () => { RV.open = null; RV.marking = false; renderReviews(); };
    const del = $("#rv-del"); if (del) del.onclick = () => confirmDelete(x);
    const au = () => $("#rv-audio");
    const sh = $("#rv-sheikh"); if (sh) sh.onclick = () => play(x.surah, x.ayah - 1, { reps: 1 });
    const ab = $("#rv-ab"); if (ab) ab.onclick = () => play(x.surah, x.ayah - 1, { reps: 1, onEnd: () => { const a = au(); if (a) { a.currentTime = 0; a.play().catch(() => {}); } } });
    D.querySelectorAll("[data-sh]").forEach(b => b.onclick = () => play(x.surah, x.ayah - 1, { reps: 1 }));
    D.querySelectorAll("[data-seek]").forEach(b => b.onclick = () => { stopAll(); const a = au(); if (!a) return; a.currentTime = Math.max(0, (+b.dataset.seek - 2500) / 1000); a.play().catch(() => {}); });
    D.querySelectorAll("[data-k]").forEach(b => b.onclick = async () => {
      if (!canSelf) return;
      const next = { ...(x.self || {}) }; const k = b.dataset.k;
      if (next[k] === b.dataset.v) delete next[k]; else next[k] = b.dataset.v;
      x.self = next;
      const id = isLocal ? x.savedId : x.id;
      if (id) { const sub = RV.subs.find(v => v.id === id); if (sub) { sub.self = next; saveSubs(); } }
      if (!isLocal) renderDetail();
      if (isLocal) renderDetail();
    });
    $("#rv-ayah").addEventListener("click", e => {
      const w = e.target.closest(".w"); if (!w) return;
      if (RV.marking) { RV.sel = +w.dataset.i; renderDetail(); return; }
      const t = e.target.closest(".tj"); if (t) showTip($("#rv-tip"), t.dataset.r, x.surah, x.ayah);
    });
    const mk = $("#rv-mark"); if (mk) mk.onclick = () => { RV.marking = !RV.marking; RV.sel = null; renderDetail(); };
    const dn = $("#rv-done"); if (dn) dn.onclick = () => saveReview(savedId, { ...rv, marks, done: true });
    D.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { const m = marks.slice(); m.splice(+b.dataset.del, 1); saveReview(savedId, { ...rv, marks: m }); });
    if (RV.marking) showMarkForm(x, savedId);
  }
  function showMarkForm(x, savedId) {
    const F = $("#rv-form"); if (!F) return;
    const A = tjAnalyze(Q[x.surah - 1].v[x.ayah - 1]);
    if (RV.sel == null) { F.innerHTML = `<div class="small">الضغط على الكلمة التي فيها الخطأ في الآية بالأعلى.</div>`; return; }
    let type = "";
    F.innerHTML = `<div class="card" style="padding:12px"><div>الكلمة: <span style="font-family:var(--f-quran);font-size:1.4rem">${A.words[RV.sel]}</span></div>
      <div class="types">${ERR_TYPES.map(t => `<button class="chip" data-t="${t}" aria-pressed="false">${t}</button>`).join("")}</div>
      <input type="text" id="rv-note" placeholder="ملاحظة اختيارية: مثلًا «الحاء خرجت هاءً»" maxlength="300">
      <div class="tools"><button class="btn primary" id="rv-save" disabled>حفظ الخطأ</button><button class="btn" id="rv-cancel">إلغاء</button></div></div>`;
    F.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { type = b.dataset.t; F.querySelectorAll("[data-t]").forEach(c => c.setAttribute("aria-pressed", c === b)); $("#rv-save").disabled = false; });
    $("#rv-cancel").onclick = () => { RV.sel = null; renderDetail(); };
    $("#rv-save").onclick = () => {
      const rv = RV.reviews[savedId] || {};
      const marks = (rv.marks || []).concat({ i: RV.sel, type, note: $("#rv-note").value.trim() });
      RV.sel = null; saveReview(savedId, { ...rv, marks });
    };
  }
  async function saveReview(id, data) {
    if (!id || !RV.db) return;
    try { await RV.db.doc("reviews/" + id).set({ marks: data.marks || [], comment: data.comment || "", done: !!data.done, updatedAt: Date.now() }); }
    catch (e) {
      const F = $("#rv-form"); const msg = e && (e.code === "permission_denied" || e.code === "not_granted") ? "لا توجد صلاحية للتصحيح. تلزم مشاركة التطبيق بصلاحية «مساهم» أو «محرر»." : "تعذّر حفظ التصحيح. يُرجى المحاولة مرة أخرى.";
      if (F) F.innerHTML = `<div class="err-msg">${msg}</div>`;
    }
  }
  function confirmDelete(x) {
    const D = $("#rv-detail");
    const box = document.createElement("div"); box.className = "note warn";
    box.innerHTML = `حذف هذه التلاوة نهائيًا من هذا الجهاز؟ <button class="btn" id="rv-yes">نعم، حذف</button> <button class="btn" id="rv-no">إلغاء</button>`;
    D.prepend(box);
    $("#rv-no").onclick = () => box.remove();
    $("#rv-yes").onclick = async () => {
      RV.subs = RV.subs.filter(v => v.id !== x.id); saveSubs();
      try { await IDB.del(x.id); } catch {}
      RV.open = null; renderReviews();
    };
  }
  /* ================= التنقل ================= */
  const VIEWS = ["mushaf", "tasmee", "tajweed"];
  let lessonsDone = false;
  function route() {
    let v = location.hash.slice(1); if (!VIEWS.includes(v)) v = "mushaf";
    VIEWS.forEach(x => { $("#v-" + x).hidden = x !== v; });
    document.querySelectorAll("nav.tabs a").forEach(a => { if (a.getAttribute("href") === "#" + v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    $("#p-play").hidden = v !== "mushaf";
    $("#p-from").hidden = v !== "mushaf";
    if (v === "mushaf") renderMushaf();
    if (v === "tasmee") renderTasmee();
    if (v === "tasmee") { if (RV.open !== "local") RV.open = null; RV.open ? renderDetail() : renderReviews(); }
    if (v === "tajweed" && !lessonsDone) { lessonsDone = true; renderLessons(); }
  }
  window.addEventListener("hashchange", () => { route(); window.scrollTo(0, 0); });

  function init() {
    surahOptions($("#m-surah")); surahOptions($("#t-surah"));
    $("#m-surah").value = state.surah; $("#m-size").value = state.size;
    $("#m-meaning").setAttribute("aria-pressed", state.meaning);
    $("#m-words").setAttribute("aria-pressed", state.words);
    $("#m-words").addEventListener("click", e => { state.words = !state.words; store.set("words", state.words); e.currentTarget.setAttribute("aria-pressed", state.words); renderMushaf(); });
    $("#t-surah").value = state.tSurah; fillAyahSelect(); $("#t-ayah").value = state.tAyah;
    $("#m-surah").addEventListener("change", e => { stopAll(); state.surah = +e.target.value; store.set("surah", state.surah); renderMushaf(); });
    $("#m-size").addEventListener("change", e => { state.size = e.target.value; store.set("size", state.size); $("#m-ayat").style.setProperty("--qsize", state.size); });
    $("#m-meaning").addEventListener("click", e => { state.meaning = !state.meaning; store.set("meaning", state.meaning); e.currentTarget.setAttribute("aria-pressed", state.meaning); renderMushaf(); });
    $("#m-tj").setAttribute("aria-pressed", state.tj); $("#t-tj").setAttribute("aria-pressed", state.tTj);
    $("#m-tj").addEventListener("click", e => { state.tj = !state.tj; store.set("tj", state.tj); e.currentTarget.setAttribute("aria-pressed", state.tj); renderMushaf(); });
    $("#t-tj").addEventListener("click", e => { state.tTj = !state.tTj; store.set("tTj", state.tTj); e.currentTarget.setAttribute("aria-pressed", state.tTj); renderTarget(null); });
    $("#t-target").addEventListener("click", e => { const el = e.target.closest(".tj"); if (el && !$("#t-target").classList.contains("veiled")) showTip($("#t-tip"), el.dataset.r, state.tSurah, state.tAyah); });
    $("#rec-file").addEventListener("change", e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) handleRecording(f); });
    $("#player").hidden = false;
    $("#loading").hidden = true;
    route();
  }
  Promise.all([
    fetch("data/quran-ar.json").then(r => { if (!r.ok) throw 0; return r.json(); }),
    Promise.resolve({})
  ]).then(([q, t]) => { Q = q; TIMES = t; init(); })
    .catch(() => { $("#loading").textContent = "تعذّر تحميل المصحف. يُرجى التحقق من الاتصال ثم إعادة تحميل الصفحة."; });

  wireReviews();
  $("#live-btn").addEventListener("click", () => toggleLive());
})();
