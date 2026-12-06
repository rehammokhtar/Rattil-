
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
    surah: store.get("surah", 1), size: store.get("size", "1.9rem"), meaning: store.get("meaning", false), words: store.get("words", false), reciter: store.get("reciter", "Husary_64kbps"),
    tj: store.get("tj", false), tTj: store.get("tTj", true),
    tSurah: store.get("tSurah", 1), tAyah: store.get("tAyah", 1), tTo: store.get("tTo", 1), veil: store.get("veil", false)
  };
  const hasAudio = s => true;

  /* ================= المشغّل ================= */
  const audio = new Audio(); let ACT = audio, PAUSED = false;
  audio.preload = "auto";
  try { audio.preservesPitch = true; } catch {}
  const P = { surah: 0, idx: 0, mode: "idle", reps: 1, repLeft: 0, talqeen: false, continuous: false, gapTimer: 0, onEnd: null };
  const pad3 = n => String(n).padStart(3, "0");
  const ayahURL = (s, a) => `https://everyayah.com/data/${P.rec || state.reciter || "Husary_64kbps"}/${pad3(s)}${pad3(a)}.mp3`;

  function highlight(s, i) {
    document.querySelectorAll(".ayah.playing, .wa.playing").forEach(e => e.classList.remove("playing"));
    if (location.hash === "#kids") {
      document.querySelectorAll(".kv.playing").forEach(e => e.classList.remove("playing"));
      const k = document.querySelector(`.kv[data-ka="${i + 1}"], .kv[data-sa="${i + 1}"]`);
      const stObj = kidView.tab === "stories" && kidView.story >= 0 ? allStories()[kidView.story] : null;
      const prObj = kidView.tab === "prophets" && kidView.prophet >= 0 && KM ? KM.prophets[kidView.prophet] : null;
      const curS = stObj ? stObj.s : prObj ? prObj.s : kidView.s;
      if (k && s === curS) { k.classList.add("playing"); k.scrollIntoView({ block: "center", behavior: "smooth" }); markKm(i + 1); }
      return;
    }
    // صفحات ورد اليوم في «متابعتي»: تلوين الآية التي تُتلى الآن
    if (location.hash === "#progress") {
      const w = document.querySelector(`.wa[data-s="${s}"][data-a="${i + 1}"]`);
      if (w) { w.classList.add("playing"); w.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
      return;
    }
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
    setRate(audio);
    audio.play().catch(() => { const cb = P.onErr; stopAll("تعذّر تشغيل الصوت. يُرجى التحقق من الاتصال بالإنترنت."); if (cb) cb(); });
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
      if (P.continuous && P.idx + 1 < total && (!P.until || P.idx + 1 < P.until)) { P.repLeft = P.reps; playRange(P.surah, P.idx + 1); return; }
      const cb = P.onEnd; stopAll(); if (cb) cb();
    };
    if (P.talqeen) {
      P.mode = "gap";
      const dur = (audio.duration || 5) / (+$("#p-rate").value) * 1.15 + 0.8;
      setNow(`<span class="turn">دور الترديد الآن: الآية ${arNum(P.idx + 1)} بصوتك…</span>`);
      P.gapNext = next; P.gapTimer = setTimeout(() => { P.gapNext = null; next(); }, dur * 1000);
    } else next();
  }
  function play(s, i, { continuous = false, reps, onEnd = null, until = 0, rec = null, onErr = null } = {}) {
    stopAll();
    P.reps = reps || +$("#p-rep").value; P.repLeft = P.reps; P.continuous = continuous; P.onEnd = onEnd; P.until = until; P.rec = rec; P.onErr = onErr;
    $("#player").hidden = false;
    const rb = document.getElementById("m-resume"); if (rb) rb.hidden = true;
    playRange(s, i);
  }
  // تفعيل التلقين مؤقتًا (الترديد ×٣) مع إرجاعه لحالته عند الانتهاء أو الإيقاف
  function tempTalqeen() { P.tqRestore = P.talqeen; P.talqeen = true; $("#p-talqeen").setAttribute("aria-pressed", "true"); }
  function endTalqeen() { if (P.tqRestore == null) return; P.talqeen = P.tqRestore; P.tqRestore = null; $("#p-talqeen").setAttribute("aria-pressed", P.talqeen); }
  function stopAll(msg) {
    endTalqeen();
    audio.pause(); clearTimeout(P.gapTimer); P.gapNext = null; PAUSED = false;
    P.mode = "idle"; P.onEnd = null; P.onErr = null;
    if (location.hash === "#mushaf" || !location.hash) setTimeout(() => { try { renderResume(); } catch {} }, 0);
    document.querySelectorAll(".ayah.playing").forEach(e => e.classList.remove("playing"));
    setNow(msg ? esc(msg) : ""); syncButtons();
  }
  // إيقاف مؤقت ومتابعة لأي صوت يعمل (التلاوة، التفسير الصوتي، السيرة…)
  const mediaBusy = () => PAUSED || P.mode !== "idle" || (ACT && !ACT.paused && !ACT.ended);
  function syncButtons() {
    const b = $("#p-play");
    b.textContent = PAUSED ? "▶ متابعة" : mediaBusy() ? "❚❚ إيقاف مؤقت" : "▶ تشغيل السورة";
    const v = location.hash.slice(1) || "mushaf";
    b.hidden = v !== "mushaf" && !mediaBusy();
  }
  function pauseAll() {
    if (P.mode === "gap") { clearTimeout(P.gapTimer); } else ACT.pause();
    try { if (NARR) speechSynthesis.pause(); } catch {}
    PAUSED = true; syncButtons();
  }
  function resumeAll() {
    PAUSED = false;
    try { if (NARR) speechSynthesis.resume(); } catch {}
    if (P.mode === "gap" && P.gapNext) { const n = P.gapNext; P.gapNext = null; n(); }
    else ACT.play().catch(() => {});
    syncButtons();
  }
  $("#p-play").addEventListener("click", () => {
    if (PAUSED) { resumeAll(); return; }
    if (mediaBusy()) { pauseAll(); return; }
    play(state.surah, Math.max(0, (+$("#p-from").value || 1) - 1), { continuous: true });
  });
  $("#p-stop").addEventListener("click", () => { if (KEQ) { stopKe(); return; } if (TFR) { stopAll(); stopTfa(); return; } if (NARR) stopNarration(); else stopAll(); });
  // السرعة: تُحفظ، وتُطبَّق على كل ملف جديد (المتصفح يعيدها لـ١ عند تغيير الملف)
  const rateNow = () => +$("#p-rate").value || 1;
  function setRate(el) { try { el.defaultPlaybackRate = rateNow(); el.playbackRate = rateNow(); el.preservesPitch = true; } catch {} }
  { const r = store.get("rate", 1); if ([...$("#p-rate").options].some(o => +o.value === r)) $("#p-rate").value = r; }
  $("#p-rate").addEventListener("change", () => { store.set("rate", rateNow()); MEDIA.forEach(setRate); });
  // شريط التقديم والتأخير لأي صوت يعمل الآن
  const MEDIA = [];
  const fmtT = t => { t = Math.max(0, Math.floor(t || 0)); return arNum(Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0")); };
  function syncSeek() { const d = ACT.duration, c = ACT.currentTime; $("#p-pos").value = isFinite(d) && d > 0 ? Math.round(1000 * c / d) : 0; $("#p-time").textContent = `${fmtT(c)} / ${fmtT(isFinite(d) ? d : 0)}`; }
  function regMedia(el) {
    MEDIA.push(el); setRate(el);
    el.addEventListener("loadedmetadata", () => { setRate(el); if (el === ACT) syncSeek(); });
    el.addEventListener("play", () => { ACT = el; PAUSED = false; setRate(el); $("#player").hidden = false; syncSeek(); syncButtons(); });
    el.addEventListener("ended", () => setTimeout(syncButtons, 50));
    el.addEventListener("timeupdate", () => { if (el === ACT) syncSeek(); });
  }
  regMedia(audio);
  $("#p-pos").addEventListener("input", e => { const d = ACT.duration; if (isFinite(d) && d > 0) ACT.currentTime = d * (+e.target.value) / 1000; });
  $("#p-back").addEventListener("click", () => { ACT.currentTime = Math.max(0, ACT.currentTime - 5); syncSeek(); });
  $("#p-fwd").addEventListener("click", () => { const d = ACT.duration; ACT.currentTime = Math.min(isFinite(d) ? d - 0.2 : ACT.currentTime + 5, ACT.currentTime + 5); syncSeek(); });
  $("#p-talqeen").addEventListener("click", e => { P.tqRestore = null; P.talqeen = !P.talqeen; e.currentTarget.setAttribute("aria-pressed", P.talqeen); });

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
    await metaP;
    if (state.surah !== s.id) return;
    if (META) $("#m-juz").value = juzOf(s.id, 1);
    box.innerHTML = s.v.map((v, i) => {
      const n = i + 1, sb = T && asbabFor(T, n).length;
      return `${markerHTML(s.id, n)}<div class="ayah" id="a-${n}" data-n="${n}">
        <div class="q">${state.tj ? tjHTML(v).join(" ") : v} <span class="num">${arNum(n)}</span></div>
        <div class="tj-tip" hidden></div>
        ${state.meaning && T ? `<div class="mline">${esc(T.m[i] || "")}</div>` : ""}
        ${state.words && T && T.g[n] ? `<div class="gline">${fmt(T.g[n].replace(/\s*\n\s*/g, "\n"))}</div>` : ""}
        <div class="tools">
          ${hasAudio(s.id) ? `<button class="btn" data-act="listen">▶ استماع</button><button class="btn" data-act="from">⏵ من هنا للنهاية</button>` : ""}
          <button class="btn" data-act="tafsir" aria-expanded="false">التفسير والمعاني</button>
          <button class="btn" data-act="recite">🎙 تسميع الآية</button>
          <button class="btn icon" data-act="bm" aria-pressed="${isBm(s.id, n)}" title="علامة للرجوع إلى الآية" aria-label="علامة">🔖</button>
          <button class="btn icon" data-act="mem" aria-pressed="${isMem(s.id, n)}" title="تعليم الآية كمحفوظة">✓ حفظتها</button>
          <button class="btn icon" data-act="wird" title="حفظ موضع القراءة في الورد">📍 وصلت هنا</button>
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
    renderWirdMini();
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
    if (b.dataset.act === "mem") { const on = !isMem(state.surah, n); setMem(state.surah, [n], on); b.setAttribute("aria-pressed", on); }
    if (b.dataset.act === "wird") {
      await metaP; const key = state.surah + ":" + n, force = wirdConfirm === key;
      const Wd = setWird(state.surah, n, force);
      if (Wd.pending) { wirdConfirm = key; toast("هذا الموضع بعيد عن آخر موضع في الختمة. للتأكيد: الضغط على «وصلت هنا» مرة أخرى."); return; }
      wirdConfirm = ""; renderWirdMini(); if (Wd.jumped) toast("تم نقل الموضع، ولم تُحسب صفحات القفزة في ورد اليوم.");
      b.textContent = "📍 تم حفظ الموضع"; setTimeout(() => { b.textContent = "📍 وصلت هنا"; }, 1500);
    }
    if (b.dataset.act === "bm") { b.setAttribute("aria-pressed", toggleBm(state.surah, n)); if (typeof renderProgressIfOpen === "function") renderProgressIfOpen(); }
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
  const MAX_RANGE = 20;
  function setTasmee(s, n) {
    state.tSurah = s; state.tAyah = n; state.tTo = n; store.set("tSurah", s); store.set("tAyah", n); store.set("tTo", n);
    $("#t-surah").value = s; fillAyahSelect(); $("#t-ayah").value = n; fillToSelect(); renderTasmee();
  }
  function setTasmeeTo(b) { state.tTo = Math.max(state.tAyah, Math.min(b, state.tAyah + MAX_RANGE - 1, Q[state.tSurah - 1].v.length)); store.set("tTo", state.tTo); fillToSelect(); renderTasmee(); }
  function fillAyahSelect() {
    const len = Q[state.tSurah - 1].v.length;
    $("#t-ayah").innerHTML = Array.from({ length: len }, (_, i) => `<option value="${i + 1}">${arNum(i + 1)}</option>`).join("");
  }
  function fillToSelect() {
    const len = Q[state.tSurah - 1].v.length, a = state.tAyah, last = Math.min(len, a + MAX_RANGE - 1);
    if (!(state.tTo >= a && state.tTo <= last)) state.tTo = a;
    $("#t-to").innerHTML = Array.from({ length: last - a + 1 }, (_, i) => `<option value="${a + i}">${i === 0 ? "نفس الآية" : arNum(a + i)}</option>`).join("");
    $("#t-to").value = state.tTo;
  }
  function renderTarget(marks) {
    const a0 = state.tAyah, b0 = Math.max(a0, state.tTo || a0), out = [];
    for (let a = a0; a <= b0; a++) {
      const text = Q[state.tSurah - 1].v[a - 1];
      const parts = state.tTj ? tjHTML(text) : text.split(" ").filter(Boolean);
      out.push(parts.map((w, i) => `<span class="w${marks && a === a0 && marks[i] ? " " + marks[i].t : ""}" data-a="${a}" data-i="${i}">${w}</span>`).join(" ") + ` <span class="num">${arNum(a)}</span>`);
    }
    const t = $("#t-target");
    t.classList.toggle("veiled", state.veil && !marks);
    t.innerHTML = out.join(" ");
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
    if (RV.open === "local" && RV.local && (RV.local.surah !== state.tSurah || RV.local.ayah !== state.tAyah || (RV.local.to || RV.local.ayah) !== state.tTo)) { RV.open = null; renderReviews(); }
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
  $("#t-surah").addEventListener("change", e => { state.tSurah = +e.target.value; state.tAyah = 1; state.tTo = 1; store.set("tSurah", state.tSurah); store.set("tAyah", 1); store.set("tTo", 1); fillAyahSelect(); fillToSelect(); renderTasmee(); });
  $("#t-ayah").addEventListener("change", e => { const len = state.tTo - state.tAyah; state.tAyah = +e.target.value; store.set("tAyah", state.tAyah); state.tTo = state.tAyah + Math.max(0, len); fillToSelect(); store.set("tTo", state.tTo); renderTasmee(); });
  $("#t-to").addEventListener("change", e => setTasmeeTo(+e.target.value));
  $("#t-veil").addEventListener("click", () => { state.veil = !state.veil; store.set("veil", state.veil); renderTasmee(); });
  $("#t-listen").addEventListener("click", () => play(state.tSurah, state.tAyah - 1, { reps: 1, continuous: state.tTo > state.tAyah, until: state.tTo }));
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
      { n: "الإظهار الشفوي", l: "باقي الحروف", x: "تُنطق الميم واضحة، مع الانتباه لإظهارها خاصة عند الواو والفاء.", ex: [105, 1, "أَلَمۡ تَرَ"] }
    ] },
    { t: "الغنة في النون والميم المشددتين", d: "كل نون أو ميم مشددة (نّ، مّ) تُغنّ بمقدار حركتين، والغنة صوت يخرج من الأنف.", rules: [
      { n: "النون المشددة", l: "نّ", x: "تُطال الغنة حركتين.", ex: [114, 1, "ٱلنَّاسِ"] },
      { n: "الميم المشددة", l: "مّ", x: "تُطال الغنة حركتين.", ex: [78, 1, "عَمَّ"] }
    ] },
    { t: "القلقلة", d: "اضطراب في الصوت عند نطق حروف «قطب جد» إذا كانت ساكنة، حتى يُسمع لها نبرة قوية.", rules: [
      { n: "القلقلة الصغرى", l: "ق ط ب ج د", x: "إذا كان الحرف ساكنًا في وسط الكلام.", ex: [112, 3, "لَمۡ يَلِدۡ"] },
      { n: "القلقلة الكبرى", l: "ق ط ب ج د", x: "إذا كان الحرف في آخر الكلمة ووُقف عليه، وتكون أوضح.", ex: [113, 1, "ٱلۡفَلَقِ"] },
      { n: "قلقلة الحرف المشدد عند الوقف", l: "ب", x: "عند الوقف على حرف مشدد من حروف القلقلة تكون القلقلة أقوى ما يكون.", ex: [111, 1, "وَتَبَّ"] }
    ] },
    { t: "المدود", d: "المد إطالة الصوت بحرف المد (ا، و، ي). يقاس المد بالحركات، والحركة بقدر قبض الإصبع أو بسطه.", rules: [
      { n: "المد الطبيعي — حركتان", l: "ا و ي", x: "حرف مد لا يأتي بعده همز ولا سكون.", ex: [1, 4, "مَٰلِكِ"] },
      { n: "المد المتصل — ٤ أو ٥ حركات", l: "مد + همزة في الكلمة نفسها", x: "يجب مدّه أربع أو خمس حركات، ويجوز ست عند الوقف إذا كانت الهمزة آخر الكلمة.", ex: [110, 1, "جَآءَ"] },
      { n: "المد المنفصل — ٤ أو ٥ حركات", l: "مد آخر كلمة + همزة أول التي بعدها", x: "يمد أربع أو خمس حركات في رواية حفص من طريق الشاطبية.", ex: [108, 1, "إِنَّآ أَعۡطَيۡنَٰكَ"] },
      { n: "المد العارض للسكون — ٢ أو ٤ أو ٦", l: "عند الوقف", x: "عند الوقف على كلمة قبل آخرها حرف مد.", ex: [1, 3, "ٱلرَّحِيمِ"] },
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
      play(s, a - 1, { reps: 3, onEnd: endTalqeen }); tempTalqeen();
    }
    if (b.dataset.act === "recite") { setTasmee(s, a); location.hash = "#tasmee"; }
  });

  /* ================= تلوين التجويد ================= */
  const PRI = { madd_lazim: 9, madd_ain: 8, madd_muttasil: 8, madd_munfasil: 7, iqlab: 7, idgham_g: 6, idgham_ng: 6, ikhfa: 6, ikhfa_sh: 6, idgham_sh: 6, ghunna: 5, qalqala: 5, qalqala_k: 5, tafkheem_j: 4, tarqeeq_j: 4, madd_arid: 4, madd_leen: 4, izhar: 3, izhar_sh: 3, shamsiyya: 2, idgham_l: 2, silent: 1 };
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
  function finishSession(session, events, s, a, b) {
    b = Math.max(a, b || a);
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
      if (w && w.surah === s && w.ayah >= a && w.ayah <= b) reached = Math.max(reached, w.ayah * 1000 + w.word);
    }
    const mistakes = ms.filter(m => m.location && m.location.surah === s && m.location.ayah >= a && m.location.ayah <= b)
      .map(m => ({ a: m.location.ayah, w: m.location.word, cls: m.errorClass, exp: m.expected || "", obs: m.observed || "", t: Math.round(m.timeMs || 0) }));
    let fine = null;
    try { if (locked || obs.length > 5) fine = fineCheck(s, a, b, obs, new Set(mistakes.filter(m => m.cls !== "added_word").map(m => m.a + ":" + m.w))); } catch (e) { console.error(e); }
    if (!locked && reached && fine && !fine.unclear && obs.length > 5) locked = true;
    return { v: 2, locked, reached, mistakes, fine };
  }
  async function analyze(blob, s, a, onStep, b) {
    b = Math.max(a, b || a);
    const tilawa = await loadEngine(onStep);
    onStep("أستمع إلى تلاوتك…");
    const { data, rate } = await decodeToMono(blob);
    const session = tilawa.startMemorization({ surah: s, fromAyah: a, toAyah: b }, { confirm: { after: "next-word" } });
    const events = []; session.subscribe(e => events.push(e));
    const step = Math.round(rate * 0.5);
    for (let i = 0; i < data.length; i += step) {
      await session.pushAudio(data.subarray(i, i + step), rate);
      onStep(`أحلّل تلاوتك… ${arNum(Math.min(100, Math.round(100 * (i + step) / data.length)))}٪`);
    }
    await session.end();
    return finishSession(session, events, s, a, b);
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
    b.innerHTML = on === "prep" ? "⏳ جارٍ تجهيز المحرّك…" : on ? "■ إنهاء التلاوة" : "🎙 بدء التلاوة";
    $("#t-target").classList.toggle("listening", on);
  }
  const MIC_ERR = {
    denied: "لم يُسمح باستخدام الميكروفون. يمكن السماح للموقع بالميكروفون من إعدادات المتصفح ثم إعادة المحاولة.",
    unavailable: "لم أجد ميكروفونًا يعمل في هذا الجهاز.",
    "insecure-context": "الميكروفون يحتاج فتح الموقع عبر https."
  };
  function liveWordIndex(s, a, w) { const rw = refWord(s, a, w); return rw.idx; }
  function onLiveEvent(e, s, a, b) {
    b = Math.max(a, b || a);
    const spans = [...$("#t-target").querySelectorAll(".w")];
    const find = (ay, w) => { const idx = liveWordIndex(s, ay, w); return spans.findIndex(sp => +sp.dataset.a === ay && +sp.dataset.i === idx); };
    if (e.type === "position") {
      const ref = e.expected || (e.observed && e.observed[0] && e.observed[0].word);
      if (ref && ref.surah === s && ref.ayah >= a && ref.ayah <= b) {
        const k = find(ref.ayah, ref.word);
        if (k >= 0) { spans.forEach((sp, i) => { sp.classList.toggle("cur", i === k); if (i < k) sp.classList.add("done"); }); if (b > a) spans[k].scrollIntoView({ block: "nearest" }); }
      }
    } else if (e.type === "checker" && e.location && e.location.surah === s && e.location.ayah >= a && e.location.ayah <= b) {
      const k = find(e.location.ayah, e.location.word);
      if (k >= 0) spans[k].classList.toggle("live-err", e.state === "suspected" || e.state === "confirmed");
    }
  }
  async function toggleLive() {
    if (LIVE) { if (LIVE.mic) stopLive(); return; }
    if (busy) return;
    stopAll();
    let prepared = null;
    try { if (window.TilawaLib) prepared = window.TilawaLib.prepareMicrophone(); } catch {}
    const s = state.tSurah, a = state.tAyah, b = Math.max(a, state.tTo || a);
    LIVE = { s, a, b, prepared, pcm: [], events: [] };
    setLiveBtn("prep"); setRec("جارٍ تجهيز محرّك التصحيح والميكروفون…"); renderTarget(null);
    try {
      const tilawa = await loadEngine(msg => setRec(msg));
      if (!prepared) prepared = window.TilawaLib.prepareMicrophone();
      const session = tilawa.startMemorization({ surah: s, fromAyah: a, toAyah: b }, { confirm: { after: "next-word" } });
      LIVE.session = session;
      session.subscribe(e => { if (LIVE && LIVE.session === session) { LIVE.events.push(e); onLiveEvent(e, s, a, b); } });
      session.onAudio(pcm => { if (LIVE && LIVE.session === session) LIVE.pcm.push(new Float32Array(pcm)); });
      LIVE.mic = await tilawa.listen(session, { prepared }); setLiveBtn(true);
      setRec(b > a ? "جارٍ الاستماع… وعند الانتهاء من الآيات: «إنهاء التلاوة»." : "جارٍ الاستماع… وعند الانتهاء من الآية: «إنهاء التلاوة».");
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
    try { await L.mic.stop(); auto = finishSession(L.session, L.events, L.s, L.a, L.b); setRec(""); }
    catch (e) { console.error(e); setRec("تعذّر تحليل التلاوة. يُرجى المحاولة مرة أخرى.", true); }
    busy = false;
    if (!L.pcm.length) return;
    const wav = pcmToWav(L.pcm, 16000);
    await showResult(wav, L.s, L.a, auto, L.b);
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
  function fineCheck(s, a, b, obs, skipWords) {
    b = Math.max(a, b || a);
    if (!ENG.ref || obs.length < 3) return null;
    // مرجع موحّد لكل آيات المقطع
    const R = { p: "", o: [], w: [], map: [] };
    for (let k = a; k <= b; k++) {
      const r = ENG.ref.ayahs.find(x => x.s === s && x.a === k); if (!r) return null;
      const base = [...R.p].length; r.o.forEach(x => R.o.push(base + x)); r.w.forEach((ww, i) => { R.w.push(ww); R.map.push([k, i + 1]); }); R.p += r.p;
    }
    if ([...R.p].length * obs.length > 1.6e7) return { unclear: false, tooLong: true, issues: [] };
    const E = [...R.p], O = obs.map(o => o.p), m = E.length, n = O.length, W = n + 1;
    const wordOf = new Int16Array(m); let wi = 0;
    for (let i = 0; i < m; i++) { while (wi + 1 < R.o.length && i >= R.o[wi + 1]) wi++; wordOf[i] = wi; }
    const sub = (e, o) => e === o ? 0 : (tokCls(e) === tokCls(o) ? (tokCls(e) === "v" ? 0.6 : 1) : 1.4);
    const del = i => (E[i] === E[i - 1] || E[i] === E[i + 1]) ? 0.45 : (tokCls(E[i]) === "q" ? 0.5 : 1);
    const ins = j => (O[j] === O[j - 1] || O[j] === O[j + 1]) ? 0.45 : 1;
    // الوقف على آخر الكلمة ثم الابتداء بهمزة الوصل جائز: لا يُحسب خطأ
    const ends = new Set(), waslStart = new Set();
    for (let k = 0; k < R.o.length; k++) { const e = (k + 1 < R.o.length ? R.o[k + 1] : m) - 1; ends.add(e); ends.add(e - 1); if (k > 0 && R.w[k] && R.w[k][0] === "\u0671") waslStart.add(R.o[k]); }
    // حدود الآيات داخل المقطع: الوصل بين الآيات جائز (حركة آخر الآية، وقصر مد الوقف)
    const ayahTail = new Set(), ayahStart = new Set();
    const optStart = new Set(); // همزة الوصل في أول الآية تسقط عند وصلها بما قبلها
    for (let k = 0; k + 1 < R.map.length; k++) if (R.map[k + 1][0] !== R.map[k][0]) {
      for (let q = R.o[k]; q < R.o[k + 1]; q++) ayahTail.add(q); ayahStart.add(R.o[k + 1]);
      if (R.w[k + 1] && R.w[k + 1][0] === "\u0671") { optStart.add(R.o[k + 1]); optStart.add(R.o[k + 1] + 1); }
    }
    // مواضع الوقف الجائز (علامات الوقف) وآخر المقطع: يُعذر فيها السكون وسقوط التنوين وقصر الغنة، وتشديد أول الكلمة التالية
    const stopTok = new Set(), afterStop = new Set();
    const lastW = R.o.length - 1;
    for (let k = 0; k < R.o.length; k++) {
      const [ia, iw] = R.map[k], tw = (Q[s - 1].v[ia - 1].split(" ")[iw - 1] || "");
      const e = k + 1 < R.o.length ? R.o[k + 1] : m;
      if (k === lastW || /[\u06D6-\u06D8\u06DA\u06DB]/.test(tw)) { for (let q = Math.max(R.o[k], e - 4); q < e; q++) stopTok.add(q); if (k + 1 < R.o.length) { afterStop.add(R.o[k + 1]); afterStop.add(R.o[k + 1] + 1); } }
    }
    const delOrig = del;
    const delC = i => i < 3 || optStart.has(i) ? 0.3 : (ends.has(i) && i < m - 1 && (tokCls(E[i]) === "v" || (E[i] === "\u0646" && tokCls(E[i - 1]) === "v"))) ? 0.2 : delOrig(i);
    const insC = (i, j) => ((waslStart.has(i) && (O[j] === "\u0621" || (tokCls(O[j]) === "v" && O[j - 1] === "\u0621"))) || (ayahStart.has(i) && tokCls(O[j]) !== "c")) ? 0.2 : ins(j);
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
    const add = (i0, kind, msg, tip) => { const [ia, iw] = R.map[wordOf[i0]]; if (skipWords.has(ia + ":" + iw)) return; const w = iw;
      if (ayahTail.has(i0) && ["حركة", "مد", "قلقلة"].includes(kind)) return;
      if (optStart.has(i0)) return;
      if (stopTok.has(i0) && (["حركة", "غنة", "إخفاء", "قلقلة"].includes(kind) || /^(سُكّن|سقط|زيادة في المد)/.test(msg))) return;
      if (afterStop.has(i0) && (kind === "شدة" || /^سقط/.test(msg))) return;
      if (i0 < 3 && (/^(سُكّن|سقط)/.test(msg) || kind === "مخرج")) return;
      if (ends.has(i0) && i0 < m - 1 && (/^(سُكّن|سقط)/.test(msg) || (kind === "مخرج" && msg.includes("«\u0621»")))) return; issues.push({ a: ia, w, kind, msg, tip: tip || "", t: timeOf(i0) }); };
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
    for (const x of issues) { const k = x.a + ":" + x.w; per[k] = (per[k] || 0) + 1; if (per[k] <= 3) out.push(x); }
    const wt = R.o.map((o, k) => { const e = k + 1 < R.o.length ? R.o[k + 1] : m; for (let q = o; q < e; q++) if (al[q] >= 0) return Math.round(obs[al[q]].t); return null; });
    const wtBy = {}; R.map.forEach(([ia], k) => { (wtBy[ia] = wtBy[ia] || []).push(wt[k]); });
    return { v: 3, unclear: false, issues: out.slice(0, 150), wtBy, heard: O.join("").slice(0, 3000), ref: R.p.slice(0, 3000) };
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
  async function saveRecording(blob, s, a, auto, b) {
    const id = "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await IDB.put(id, blob);
    RV.subs.unshift({ id, surah: s, ayah: a, to: b || a, createdAt: Date.now(), self: {}, auto });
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
  async function showResult(blob, s, a, auto, b) {
    b = Math.max(a, b || a);
    try { let anyMem = false; for (let k = a; k <= b; k++) if (isMem(s, k)) anyMem = true; if (auto && auto.locked && auto.mistakes.filter(m => m.cls !== "added_word").length <= Math.max(1, b - a) && anyMem) markReviewed(s); } catch {}
    try { window.goatcounter && window.goatcounter.count && window.goatcounter.count({ path: "tasmee", title: "تسميع آية", event: true }); } catch {}
    const url = URL.createObjectURL(blob);
    const studyBack = studyRecitationDone(s, a, b, auto);
    RV.local = { id: "local", surah: s, ayah: a, to: b, url, createdAt: Date.now(), self: {}, auto, studyBack };
    RV.open = "local"; RV.sel = null; RV.marking = false;
    renderDetail();
    $("#rv-detail").scrollIntoView({ block: "start", behavior: "smooth" });
    try { const id = await saveRecording(blob, s, a, auto, b); if (RV.open === "local") RV.local.savedId = id; } catch { setRec("تم التصحيح، لكن تعذّر حفظ التسجيل على الجهاز.", true); }
  }
  async function handleRecording(file) {
    if (LIVE) { setRec("يُرجى إنهاء التلاوة المباشرة أولًا، ثم رفع الملف.", true); return; }
    if (busy) return; busy = true;
    const s = state.tSurah, a = state.tAyah, b = Math.max(a, state.tTo || a);
    let auto = null;
    try { auto = await analyze(file, s, a, msg => setRec(msg), b); setRec(""); }
    catch (e) { setRec(ERRS[e && e.code] || "تعذّر التصحيح الآلي لهذا الملف.", true); if (!(e && e.code)) console.error(e); }
    busy = false;
    await showResult(file, s, a, auto, b);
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
      return `<button class="sub" data-id="${esc(x.id)}"><span class="t">${esc(su.ar)} <span>· ${x.to && x.to > x.ayah ? `الآيات ${arNum(x.ayah)}–${arNum(x.to)}` : `الآية ${arNum(x.ayah)}`}</span></span>${autoPill(x)}${teacher}<span class="small">${esc(fmtDate(x.createdAt))}</span></button>`;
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
    const iss = F.issues; // كل ملاحظة تُحسب تظهر هنا
    if (!iss.length) return `<div class="fine-head">الحركات والحروف والتجويد</div><div class="good-msg">لم ألحظ أخطاء في الحركات والشدة ومخارج الحروف والمدود والغنة.</div>` + dbg;
    const byW = {}; for (const it of iss) (byW[it.w] = byW[it.w] || []).push(it);
    return `<div class="fine-head">الحركات والحروف والتجويد <span class="pill wait">تقديري</span></div>
      <ul class="marks fine">${Object.keys(byW).map(w => { const rw = refWord(x.surah, x.ayah, +w); const its = byW[w];
        return `<li><span class="qq">${rw.text}</span>${its.map(it => `<span class="fi"><b>${esc(it.kind)}:</b> ${esc(it.msg)}${it.tip ? `<span class="small"> — ${esc(it.tip)}</span>` : ""}</span>`).join("")}
          <span class="acts" style="flex:1 1 100%">${hasAudio(x.surah) ? `<button class="btn" data-sh="1">▶ الشيخ</button>` : ""}<button class="btn" data-seek="${its[0].t + 2000}">▶ تلاوتي هنا</button></span></li>`; }).join("")}</ul>` + dbg;
  }
  const RK = { ghunna: ["غنة", "شدة"], idgham_g: ["غنة", "شدة"], idgham_sh: ["غنة", "شدة"], ikhfa: ["إخفاء", "غنة"], ikhfa_sh: ["إخفاء", "غنة"], iqlab: ["إخفاء", "غنة"],
    madd_muttasil: ["مد"], madd_munfasil: ["مد"], madd_lazim: ["مد"], qalqala: ["قلقلة"] }; // ما لا يقيسه المحرّك بدقة يُقارن بالسماع
  function tajweedCard(x, checks, A) {
    const AU = x.auto, F = AU && AU.fine;
    const measurable = !!(AU && AU.locked && F && !F.unclear) && refWord(x.surah, x.ayah, 1).idx >= 0;
    const wordErr = new Set(AU && AU.mistakes ? AU.mistakes.filter(m => m.cls !== "added_word").map(m => m.w) : []);
    let okN = 0, totN = 0;
    const rows = checks.map(({ r }) => {
      const I = TJ.INFO[r.rule], kinds = RK[r.rule], refW = r.w + 1;
      let v;
      const into = r.w2 != null && A.W[r.w2] && A.W[r.w2][r.k2];
      if (!kinds || (r.rule === "idgham_g" && into && "وي".includes(into.b))) v = { t: "ear", label: "المقارنة بالسماع" };
      else if (!measurable) v = { t: "na", label: "لم يُقيَّم" };
      else if (wordErr.has(refW)) { v = { t: "bad", label: "الكلمة نفسها قُرئت خطأ" }; totN++; }
      else {
        let its = F.issues.filter(it => it.w === refW && kinds.includes(it.kind));
        if (kinds[0] === "مد") { const c = A.W[r.w][r.k], L = c.b; if ("اوىيۥۦ".includes(L)) { const nm = /[\u064A\u0649\u06E6]/.test(L) ? MNAME["\u06E6"] : /[\u0648\u06E5]/.test(L) ? MNAME["\u06E5"] : MNAME["\u0627"]; its = its.filter(it => it.msg.includes(nm)); } }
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
      <div class="small">أقيّم آليًا: الغنة والإخفاء والإدغام والإقلاب والمد المتصل والمنفصل واللازم والقلقلة الصغرى. أما الإظهار والتفخيم والترقيق والمد العارض ومد اللين والقلقلة عند الوقف فتُقارن بالسماع؛ لأن المحرّك يكتب لام الجلالة المفخّمة والمرققة بالحرف نفسه، فلا يفرّق بينهما. التقييم تقديري وقد يخطئ، فيُستحسن الاستماع للشيخ عند كل حكم.</div>
    </div>`;
  }
  // نتيجة آية واحدة من تلاوة تشمل عدة آيات
  function subX(x, a) {
    const A = x.auto; if (!A) return { ...x, ayah: a, to: a, auto: null };
    const F = A.fine;
    const fine = F ? { ...F, issues: (F.issues || []).filter(i => (i.a || x.ayah) === a), wt: F.wtBy ? F.wtBy[a] : (a === x.ayah ? F.wt : null) } : null;
    return { ...x, ayah: a, to: a, auto: { ...A, mistakes: (A.mistakes || []).filter(m => (m.a || x.ayah) === a), fine } };
  }
  function ayahParts(x, a) {
    const sx = subX(x, a), su = Q[x.surah - 1], text = su.v[a - 1];
    const words = tjHTML(text), A = tjAnalyze(text);
    const aErr = new Set(), fErr = new Set();
    if (sx.auto) {
      for (const m of sx.auto.mistakes) { const rw = refWord(x.surah, a, m.w); if (rw.idx >= 0 && m.cls !== "added_word") aErr.add(rw.idx); }
      if (sx.auto.fine) for (const it of sx.auto.fine.issues) { const rw = refWord(x.surah, a, it.w); if (rw.idx >= 0) fErr.add(rw.idx); }
    }
    const checks = [], seen = new Set();
    for (const r of A.R) {
      if (r.rule === "silent" || r.rule === "shamsiyya" || r.rule === "idgham_l") continue;
      const key = `${r.w}:${r.k}:${r.rule}`; if (seen.has(key)) continue; seen.add(key); checks.push({ key, r });
    }
    const ayahHTML = `<div class="rv-ayah" data-a="${a}">${words.map((w, i) => `<span class="w${aErr.has(i) ? " a-err" : ""}${fErr.has(i) ? " f-err" : ""}" data-i="${i}">${w}</span>`).join(" ")} <span class="num">${arNum(a)}</span></div><div class="tj-tip" hidden></div>`;
    const nWrong = sx.auto ? sx.auto.mistakes.filter(m => m.cls !== "added_word").length : 0;
    const nFine = sx.auto && sx.auto.fine ? sx.auto.fine.issues.length : 0;
    return { sx, ayahHTML, body: `<div data-ayah="${a}">${autoSection(sx)}${tajweedCard(sx, checks, A)}</div>`, nWrong, nFine, total: text.split(" ").filter(Boolean).length };
  }
  function renderDetail() {
    const D = $("#rv-detail");
    const isLocal = RV.open === "local";
    const x = isLocal ? RV.local : RV.subs.find(s => s.id === RV.open);
    $("#rv-list-wrap").hidden = !!x; D.hidden = false;
    if (!x) { D.innerHTML = `<div class="card">لم تعد هذه التلاوة موجودة. <button class="btn" id="rv-back">رجوع للسجل</button></div>`; $("#rv-back").onclick = () => { RV.open = null; renderReviews(); }; return; }
    const su = Q[x.surah - 1], a0 = x.ayah, b0 = Math.max(a0, x.to || a0), multi = b0 > a0;
    const parts = []; for (let a = a0; a <= b0; a++) parts.push(ayahParts(x, a));
    const AU = x.auto, locked = !!(AU && AU.locked);
    const totW = parts.reduce((n, p) => n + p.total, 0), badW = parts.reduce((n, p) => n + p.nWrong, 0), fineN = parts.reduce((n, p) => n + p.nFine, 0);
    const range = []; for (let a = a0; a <= b0; a++) range.push(a);
    const allMem = range.every(a => isMem(x.surah, a));
    const head = `
      ${x.studyBack === "fail" ? `<div class="note warn">لم تُحسب هذه التلاوة في الاختبار لأن التصحيح الآلي لم يتعرّف عليها. يمكن إعادة التسجيل، أو العودة للاختبار. <button class="btn primary" id="rv-study">↩ العودة لنتيجة الاختبار</button></div>` : x.studyBack ? `<div class="note">تمت إضافة نتيجة التلاوة إلى الاختبار. <button class="btn primary" id="rv-study">↩ العودة لنتيجة الاختبار</button></div>` : ""}
      <div class="controls"><button class="btn" id="rv-back">${isLocal ? "إغلاق النتيجة" : "→ السجل"}</button>${!isLocal ? `<button class="btn ghost" id="rv-del">حذف هذه التلاوة</button>` : ""}</div>
      <div class="card">
        <div class="small">${esc(su.ar)} · ${multi ? `الآيات ${arNum(a0)}–${arNum(b0)}` : `الآية ${arNum(a0)}`} · ${esc(fmtDate(x.createdAt))}</div>
        ${multi ? (locked ? `<div class="result-score">الكلمات: ${arNum(totW - badW)} من ${arNum(totW)} صحيحة${fineN ? ` · ${arNum(fineN)} ملاحظة تشكيل وتجويد` : ""}</div>` : "") : parts[0].ayahHTML}
        <div class="rec-row"><span class="small">تلاوتي:</span><audio id="rv-audio" controls preload="metadata" src="${esc(x.url || "")}"></audio></div>
        <div class="tools">
          <button class="btn" id="rv-sheikh">▶ تلاوة الشيخ</button><button class="btn primary" id="rv-ab">مقارنة: الشيخ ثم تلاوتي</button>
          ${locked ? `<button class="btn" id="rv-mem"${allMem ? " disabled" : ""}>${allMem ? "✓ محفوظة" : `✓ تعليم ${multi ? "الآيات" : "الآية"} كمحفوظة`}</button>` : ""}
        </div>
      </div>`;
    const blocks = multi ? parts.map((p, i) => `<details class="card ayblock"${(p.nWrong || p.nFine) ? " open" : ""}>
        <summary><b>الآية ${arNum(a0 + i)}</b> ${!locked ? "" : p.nWrong ? `<span class="pill errs">${arNum(p.nWrong)} خطأ في الكلمات</span>` : `<span class="pill done">الكلمات صحيحة</span>`}${locked && p.nFine ? `<span class="pill wait">${arNum(p.nFine)} ملاحظة</span>` : ""}</summary>
        ${p.ayahHTML}${p.body}</details>`).join("") : parts[0].body;
    D.innerHTML = head + blocks;
    $("#rv-back").onclick = () => { RV.open = null; renderReviews(); };
    const sb = $("#rv-study"); if (sb) sb.onclick = () => { SV.phase = "result"; location.hash = "#study"; };
    const del = $("#rv-del"); if (del) del.onclick = () => confirmDelete(x);
    const au = () => $("#rv-audio");
    $("#rv-sheikh").onclick = () => play(x.surah, a0 - 1, { reps: 1, continuous: multi, until: b0 });
    $("#rv-ab").onclick = () => play(x.surah, a0 - 1, { reps: 1, continuous: multi, until: b0, onEnd: () => { const a = au(); if (a) { a.currentTime = 0; a.play().catch(() => {}); } } });
    const mb = $("#rv-mem"); if (mb) mb.onclick = () => { setMem(x.surah, range, true); mb.textContent = "✓ محفوظة"; mb.disabled = true; };
    D.querySelectorAll("[data-sh]").forEach(b => b.onclick = () => { const host = b.closest("[data-ayah]"); play(x.surah, (host ? +host.dataset.ayah : a0) - 1, { reps: 1 }); });
    D.querySelectorAll("[data-seek]").forEach(b => b.onclick = () => { stopAll(); const a = au(); if (!a) return; a.currentTime = Math.max(0, (+b.dataset.seek - 2500) / 1000); a.play().catch(() => {}); });
    D.querySelectorAll(".rv-ayah").forEach(el => el.addEventListener("click", e => {
      const t = e.target.closest(".tj"); if (t) showTip(el.nextElementSibling, t.dataset.r, x.surah, +el.dataset.a);
    }));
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
  /* ================= الأجزاء والأحزاب والصفحات ================= */
  let META = null, CUM = null, JUZ_AT = null, HQ_AT = null;
  const metaP = fetch("data/meta.json").then(r => r.json()).then(m => {
    META = m; JUZ_AT = new Map(m.juz.map((x, i) => [x[0] + ":" + x[1], i + 1])); HQ_AT = new Map(m.hq.map((x, i) => [x[0] + ":" + x[1], i])); return m;
  }).catch(() => null);
  function cum() { if (!CUM) { CUM = [0]; for (const s of Q) CUM.push(CUM[CUM.length - 1] + s.v.length); } return CUM; }
  const gIdx = (s, a) => cum()[s - 1] + a;
  function fromG(g) { const C = cum(); let s = 1; while (s < 114 && C[s] < g) s++; return [s, g - C[s - 1]]; }
  function startIndexOf(list, s, a) { const g = gIdx(s, a); let lo = 0, hi = list.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (gIdx(list[mid][0], list[mid][1]) <= g) lo = mid; else hi = mid - 1; } return lo; }
  const pageOf = (s, a) => META ? startIndexOf(META.page, s, a) + 1 : 0;
  const juzOf = (s, a) => META ? startIndexOf(META.juz, s, a) + 1 : 0;
  function markerHTML(s, a) {
    if (!META) return "";
    const k = s + ":" + a; let out = "";
    if (JUZ_AT.has(k) && !(s === 1 && a === 1)) out += `<div class="juz-sep">الجزء ${arNum(JUZ_AT.get(k))}</div>`;
    else if (HQ_AT.has(k) && !(s === 1 && a === 1)) { const q = HQ_AT.get(k), h = Math.floor(q / 4) + 1, part = q % 4; out += `<div class="hizb-sep">۞ ${["", "ربع ", "نصف ", "ثلاثة أرباع "][part]}الحزب ${arNum(h)}</div>`; }
    return out;
  }
  async function goTo(s, a) {
    if (location.hash !== "#mushaf") { location.hash = "#mushaf"; await new Promise(r => setTimeout(r, 0)); }
    stopAll();
    state.surah = s; store.set("surah", s); $("#m-surah").value = s;
    await renderMushaf();
    if (META) $("#m-juz").value = juzOf(s, a);
    const el = document.getElementById("a-" + a);
    if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1800); }
  }

  /* ================= القرّاء ================= */
  const RECITERS = [
    ["Husary_64kbps", "الحصري (مرتّل)"], ["Husary_Muallim_128kbps", "الحصري (المصحف المعلّم)"],
    ["Minshawy_Murattal_128kbps", "المنشاوي (مرتّل)"], ["Minshawy_Teacher_128kbps", "المنشاوي (المصحف المعلّم)"],
    ["Abdul_Basit_Murattal_64kbps", "عبد الباسط عبد الصمد (مرتّل)"], ["Alafasy_64kbps", "مشاري العفاسي"],
    ["Abdurrahmaan_As-Sudais_64kbps", "عبد الرحمن السديس"], ["Saood_ash-Shuraym_64kbps", "سعود الشريم"],
    ["Maher_AlMuaiqly_64kbps", "ماهر المعيقلي"], ["Yasser_Ad-Dussary_128kbps", "ياسر الدوسري"],
    ["Ghamadi_40kbps", "سعد الغامدي"], ["Muhammad_Ayyoub_64kbps", "محمد أيوب"],
    ["Hudhaify_64kbps", "علي الحذيفي"], ["Abdullah_Basfar_64kbps", "عبد الله بصفر"]
  ];
  $("#p-reciter").innerHTML = RECITERS.map(([k, n]) => `<option value="${k}">${n}</option>`).join("");
  if (!RECITERS.some(r => r[0] === state.reciter)) state.reciter = "Husary_64kbps";
  $("#p-reciter").value = state.reciter;
  $("#p-reciter").addEventListener("change", e => { state.reciter = e.target.value; store.set("reciter", state.reciter); stopAll(); });

  /* ================= العلامات ================= */
  const bms = () => store.get("bm", []);
  const isBm = (s, a) => bms().some(b => b.s === s && b.a === a);
  function toggleBm(s, a) { let L = bms(); if (L.some(b => b.s === s && b.a === a)) L = L.filter(b => !(b.s === s && b.a === a)); else L.unshift({ s, a, t: Date.now() }); store.set("bm", L); return L.some(b => b.s === s && b.a === a); }

  /* ================= البحث ================= */
  let SIDX = null;
  const skel2 = w => w.replace(/[اويىءؤئ]/g, "");
  function buildIdx() {
    SIDX = [];
    for (const su of Q) su.v.forEach((v, i) => { const ws = v.split(" ").filter(Boolean), nw = ws.map(norm); SIDX.push({ s: su.id, a: i + 1, ws, nw, sk: nw.map(skel2), nt: " " + nw.join(" ") + " ", st: " " + nw.map(skel2).join(" ") + " " }); });
  }
  function doSearch(q) {
    if (!SIDX) buildIdx();
    const qn = q.trim().split(/\s+/).map(norm).filter(Boolean); if (!qn.length) return { qn, res: [] };
    const qs = qn.join(" "), qk = qn.map(skel2).join(" ");
    const exact = [], loose = [];
    for (const r of SIDX) { if (r.nt.includes(qs)) exact.push(r); else if (qk.replace(/ /g, "").length >= 2 && r.st.includes(qk)) loose.push(r); }
    return { qn, res: exact.concat(loose) };
  }
  let searchLimit = 50, searchTimer = 0;
  function renderSearch() {
    const q = $("#q").value, box = $("#q-res");
    if (norm(q.replace(/\s/g, "")).length < 2) { box.innerHTML = `<div class="small">يكفي كتابة كلمتين أو جزء من آية (حرفان على الأقل). لا حاجة لكتابة التشكيل.</div>`; return; }
    const { qn, res } = doSearch(q);
    if (!res.length) { box.innerHTML = `<div class="small">لا توجد نتائج لـ«${esc(q.trim())}».</div>`; return; }
    const qk = qn.map(skel2).filter(x => x.length >= 2);
    box.innerHTML = `<div class="small">${arNum(res.length)} نتيجة</div>` + res.slice(0, searchLimit).map(r => {
      const words = r.ws.map((w, i) => (qn.some(t => r.nw[i].includes(t)) || qk.some(t => r.sk[i].includes(t))) ? `<mark>${w}</mark>` : w).join(" ");
      return `<button class="res" data-s="${r.s}" data-a="${r.a}"><span class="ref">${esc(Q[r.s - 1].ar)} : ${arNum(r.a)}</span><span class="rq">${words}</span></button>`;
    }).join("") + (res.length > searchLimit ? `<button class="btn" id="q-more">عرض المزيد (${arNum(res.length - searchLimit)})</button>` : "");
  }
  $("#m-search-btn").addEventListener("click", e => {
    const box = $("#search-box"); box.hidden = !box.hidden; e.currentTarget.setAttribute("aria-pressed", !box.hidden);
    if (!box.hidden) { $("#q").focus(); renderSearch(); }
  });
  $("#q").addEventListener("input", () => { clearTimeout(searchTimer); searchLimit = 50; searchTimer = setTimeout(renderSearch, 250); });
  $("#q-res").addEventListener("click", e => {
    if (e.target.closest("#q-more")) { searchLimit += 50; renderSearch(); return; }
    const b = e.target.closest(".res"); if (b) goTo(+b.dataset.s, +b.dataset.a);
  });
  $("#m-juz").innerHTML = Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}">الجزء ${arNum(i + 1)}</option>`).join("");
  $("#m-juz").addEventListener("change", async e => { await metaP; if (META) { const [s, a] = META.juz[+e.target.value - 1]; goTo(s, a); } });

  /* ================= الحفظ والمراجعة والورد ================= */
  const pad2 = n => String(n).padStart(2, "0");
  const dstr = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const today = () => dstr(new Date());
  const addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); return dstr(new Date(y, m - 1, d + n)); };
  const fmtNum = x => arNum((Math.round(x * 10) / 10).toString()).replace(".", "٫");
  const REV_INT = [1, 3, 7, 14, 30, 60, 90];
  const pctTxt = p => p < 10 ? fmtNum(p) : arNum(Math.round(p));
  const daysTxt = n => n === 1 ? "يوم واحد" : n === 2 ? "يومان متتاليان" : `${arNum(n)} أيام متتالية`;

  const memAll = () => store.get("mem", {});
  const isMem = (s, a) => (memAll()[s] || []).includes(a);
  function setMem(s, ayat, on) {
    const M = memAll(), M0 = memAll(), set = new Set(M[s] || []);
    for (const a of ayat) on ? set.add(a) : set.delete(a);
    if (set.size) M[s] = [...set].sort((x, y) => x - y); else delete M[s];
    store.set("mem", M);
    const R = store.get("rev", {});
    const added = on && ayat.some(a => !(M0[s] || []).includes(a));
    if (set.size && (!R[s] || added)) R[s] = { n: 0, last: today(), next: addDays(today(), 1) };
    if (!set.size) delete R[s];
    store.set("rev", R);
  }
  function markReviewed(s) {
    const R = store.get("rev", {}); const r = R[s] || { n: -1 };
    r.n = Math.min((r.n || 0) + (r.last === today() ? 0 : 1), REV_INT.length - 1); r.last = today(); r.next = addDays(today(), REV_INT[r.n]);
    R[s] = r; store.set("rev", R);
  }

  const wirdGet = () => { const W = store.get("wird", null), d = { goal: 2, pos: 0, start: "", log: {} }; if (!W || typeof W !== "object") return d; return { goal: +W.goal > 0 ? +W.goal : 2, pos: +W.pos >= 0 ? +W.pos : 0, start: typeof W.start === "string" ? W.start : "", log: W.log && typeof W.log === "object" ? W.log : {}, plan: W.plan && typeof W.plan === "object" ? W.plan : null }; };
  // موضع القراءة بالصفحات (بكسور الصفحة)
  function pagePos(g) {
    if (!g || !META) return 0;
    const [s, a] = fromG(g), p = pageOf(s, a);
    const st = gIdx(META.page[p - 1][0], META.page[p - 1][1]);
    const en = p < 604 ? gIdx(META.page[p][0], META.page[p][1]) : cum()[114] + 1;
    return (p - 1) + (g - st + 1) / (en - st);
  }
  // القفزة الكبيرة (أكثر من جزأين أو ضعف الهدف) تحتاج تأكيدًا، ولا تُحسب صفحاتها في ورد اليوم
  let wirdConfirm = "";
  function setWird(s, a, force) {
    const W = wirdGet(), g = gIdx(s, a);
    let jumped = false;
    if (g > W.pos) { const d = pagePos(g) - pagePos(W.pos); if (d <= Math.max(45, W.goal * 2)) W.log[today()] = (W.log[today()] || 0) + d; else jumped = true; }
    if (jumped && !force) return { ...W, jumped, pending: true };
    if (!W.start) W.start = today();
    W.pos = g; store.set("wird", W); return { ...W, jumped };
  }
  // ورد اليوم: يُحدَّد مرة في اليوم من آخر موضع، بعدد صفحات الهدف (حتى نهاية الصفحة)
  function pageEndG(p) { return p < 604 ? gIdx(META.page[p][0], META.page[p][1]) - 1 : cum()[114]; }
  function wirdPlan(W) {
    if (W.plan && W.plan.d === today() && W.plan.goal === W.goal) return W.plan;
    if (W.plan && W.plan.d === today() && W.pos < W.plan.to) { // تغيّر الهدف اليوم: يُعاد الحساب من بداية ورد اليوم
      const p1 = Math.min(604, W.plan.p0 + W.goal - 1 + (W.plan.extra || 0)); W.plan = { ...W.plan, goal: W.goal, p1, to: pageEndG(p1) }; store.set("wird", W); return W.plan;
    }
    const from = Math.min(W.pos + 1, cum()[114]), [fs, fa] = fromG(from), p0 = pageOf(fs, fa), p1 = Math.min(604, p0 + W.goal - 1);
    W.plan = { d: today(), goal: W.goal, from, to: pageEndG(p1), p0, p1 }; store.set("wird", W); return W.plan;
  }
  function wirdReaderHTML(plan) {
    const W = wirdGet(), pages = [];
    for (let g = plan.from; g <= plan.to; g++) {
      const [s1, a1] = fromG(g), p = pageOf(s1, a1);
      if (!pages.length || pages[pages.length - 1].p !== p) pages.push({ p, g0: g, g1: g, items: [] });
      const P2 = pages[pages.length - 1]; P2.g1 = g; P2.items.push([s1, a1, g]);
    }
    const body = pages.map(pg => {
      let txt = "";
      for (const [s1, a1, g] of pg.items) {
        if (a1 === 1) txt += `<div class="wsura">سورة ${esc(Q[s1 - 1].ar)}</div>${s1 !== 1 && s1 !== 9 ? `<div class="wbasm">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>` : ""}`;
        txt += `<span class="wa${g <= W.pos ? " read" : ""}" data-s="${s1}" data-a="${a1}">${Q[s1 - 1].v[a1 - 1]} <span class="num">${arNum(a1)}</span></span> `;
      }
      const [fs, fa] = fromG(pg.g0);
      return `<div class="wpage"><div class="wphead">صفحة ${arNum(pg.p)} · الجزء ${arNum(juzOf(fs, fa))}</div><div class="wptext">${txt}</div>
        <div class="tools"><button class="btn" data-wplay="${pg.g0}:${pg.g1}">▶ استماع الصفحة</button>${pg.g1 <= W.pos ? `<span class="pill done">✓ مقروءة</span>` : `<button class="btn" data-wdone="${pg.g1}">📍 وصلت لنهاية الصفحة</button>`}</div></div>`;
    }).join("");
    return `<div class="wreader"><div class="tools"><button class="btn primary" data-wplay="${plan.from}:${plan.to}">▶ استماع ورد اليوم كاملًا</button></div>${body}<div class="tools"><button class="btn primary" data-wdone="${plan.to}">✓ أنهيت ورد اليوم</button>${plan.p1 < 604 ? `<button class="btn" data-wmore="1">➕ صفحة إضافية</button>` : ""}<button class="btn ghost" id="pg-read-close">إغلاق</button></div></div>`;
  }
  // تشغيل مدى من الآيات قد يعبر أكثر من سورة
  function playG(g0, g1) {
    const [s1, a1] = fromG(g0), [s2, a2] = fromG(g1);
    const until = s1 === s2 ? a2 : Q[s1 - 1].v.length;
    play(s1, a1 - 1, { continuous: true, reps: 1, until, onEnd: () => { if (s1 !== s2) playG(gIdx(s1 + 1, 1), g1); } });
  }
  function streak(W) {
    let d = today(), n = 0;
    if (!(W.log[d] > 0)) d = addDays(d, -1);
    while (W.log[d] > 0) { n++; d = addDays(d, -1); }
    return n;
  }
  function renderWirdMini() {
    const box = $("#m-wird"); const W = wirdGet();
    if (!W.start || !META) { box.hidden = true; return; }
    const done = W.log[today()] || 0, pct = Math.min(100, 100 * pagePos(W.pos) / 604), st = streak(W);
    box.hidden = false;
    box.innerHTML = `<span>ورد اليوم: <b>${fmtNum(Math.min(done, 999))}</b> من ${arNum(W.goal)} ${W.goal === 1 ? "صفحة" : "صفحات"} · الختمة ${pctTxt(pct)}٪${st ? ` · ${daysTxt(st)} 🔥` : ""}</span> <button class="btn primary" id="m-wird-go">📖 متابعة الورد</button>`;
    $("#m-wird-go").onclick = () => { const g = Math.min(W.pos + 1, cum()[114]); const [s, a] = fromG(g); goTo(s, a); };
  }

  /* ===== قسم «متابعتي» ===== */
  function renderProgressIfOpen() { if (location.hash === "#progress") renderProgress(); }
  async function renderProgress() {
    await metaP;
    const W = wirdGet(), M = memAll(), R = store.get("rev", {}), td = today();
    const done = W.log[td] || 0, pp = pagePos(W.pos), pct = Math.min(100, 100 * pp / 604), st = streak(W);
    const [ps, pa] = W.pos ? fromG(W.pos) : [1, 0];
    const left = Math.max(0, 604 - pp), daysLeft = Math.ceil(left / W.goal);
    const goals = [[1, "صفحة يوميًا"], [2, "صفحتان يوميًا"], [5, "٥ صفحات يوميًا"], [10, "نصف جزء يوميًا"], [20, "جزء يوميًا (ختمة في شهر)"], [40, "جزءان يوميًا"]];
    const plan = W.start && W.pos < cum()[114] ? wirdPlan(W) : null;
    const gTxt = g => { const [s1, a1] = fromG(g); return `${esc(Q[s1 - 1].ar)} ${arNum(a1)}`; };
    const planDone = plan && W.pos >= plan.to;
    const planHTML = plan ? `<div class="wplan${planDone ? " done" : ""}"><b>${planDone ? "✓ أنهيت ورد اليوم" : "📖 ورد اليوم"}</b>: من ${gTxt(plan.from)} إلى ${gTxt(plan.to)} <span class="small">(${plan.p0 === plan.p1 ? `صفحة ${arNum(plan.p0)}` : `الصفحات ${arNum(plan.p0)}–${arNum(plan.p1)}`})</span></div>` : "";
    const wirdCard = `<div class="card">
      <b>الورد اليومي والختمة</b>
      <label class="sel">الهدف <select id="pg-goal">${goals.map(([v, l]) => `<option value="${v}"${v === W.goal ? " selected" : ""}>${l}</option>`).join("")}</select></label>
      ${W.start ? `
        <div class="stat-row">
          <div class="stat"><b>${fmtNum(done)}</b><span>من ${arNum(W.goal)} صفحات اليوم</span></div>
          <div class="stat"><b>${pctTxt(pct)}٪</b><span>من الختمة</span></div>
          <div class="stat"><b>${arNum(st)}</b><span>أيام القراءة المتتالية</span></div>
        </div>
        <div class="meter"><i style="width:${Math.min(100, 100 * done / W.goal)}%"></i></div>
        <div class="small">${W.pos ? `آخر موضع: سورة ${esc(Q[ps - 1].ar)}، الآية ${arNum(pa)} (صفحة ${arNum(pageOf(ps, pa))}، الجزء ${arNum(juzOf(ps, pa))}).` : ""} ${left ? `بهذا الهدف تنتهي الختمة بعد حوالي ${arNum(daysLeft)} ${daysLeft === 1 ? "يوم" : "يومًا"}.` : "ختمة مكتملة. تقبّل الله!"}</div>
        ${planHTML}
        <div class="tools">${plan ? `<button class="btn primary" id="pg-read">📖 قراءة ورد اليوم هنا</button>${plan.p1 < 604 ? `<button class="btn" data-wmore="1">➕ صفحة إضافية اليوم</button>` : ""}` : ""}<button class="btn" id="pg-go">فتح الموضع في المصحف</button><button class="btn ghost" id="pg-new">بدء ختمة جديدة</button></div>
        <div id="pg-reader"></div>`
      : `<div class="small">بعد بدء الختمة، يُضغط في المصحف على 📍 «وصلت هنا» تحت آخر آية تقرؤها في كل مرة. يحسب «رتّل» الصفحات ويحفظ موضعك.</div>
        <div class="tools"><button class="btn primary" id="pg-start">بدء الختمة من الفاتحة</button></div>`}
    </div>`;
    // الحفظ
    const surahs = Object.keys(M).map(Number).sort((a, b) => a - b);
    const total = surahs.reduce((n, s) => n + M[s].length, 0);
    const due = surahs.filter(s => R[s] && R[s].next <= td);
    const row = s => {
      const n = M[s].length, all = Q[s - 1].v.length, r = R[s];
      const dueTxt = r ? (r.next <= td ? `<span class="pill errs">للمراجعة اليوم</span>` : `<span class="pill done">المراجعة القادمة ${esc(fmtDay(r.next))}</span>`) : "";
      return `<li><div class="pr-top"><b>${esc(Q[s - 1].ar)}</b><span class="small">${arNum(n)} من ${arNum(all)} آية</span>${dueTxt}</div>
        <div class="meter"><i style="width:${100 * n / all}%"></i></div>
        <div class="tools"><button class="btn" data-rec="${s}">🎙 تسميع</button><button class="btn" data-rev="${s}">✓ راجعتها</button><button class="btn ghost" data-open="${s}">فتح السورة</button></div></li>`;
    };
    const memCard = `<div class="card">
      <b>الحفظ والمراجعة</b>
      <div class="stat-row"><div class="stat"><b>${arNum(total)}</b><span>آية محفوظة</span></div><div class="stat"><b>${arNum(surahs.filter(s => M[s].length === Q[s - 1].v.length).length)}</b><span>سورة كاملة</span></div><div class="stat"><b>${arNum(due.length)}</b><span>للمراجعة اليوم</span></div></div>
      ${surahs.length ? `${due.length ? `<div class="fine-head">للمراجعة اليوم</div><ul class="plist">${due.map(row).join("")}</ul>` : ""}
        <div class="fine-head">كل المحفوظ</div><ul class="plist">${surahs.filter(s => !due.includes(s)).map(row).join("") || `<li class="small">كل المحفوظ تمت مراجعته. ما شاء الله!</li>`}</ul>`
      : `<div class="small">في المصحف، يُضغط على ✓ «حفظتها» تحت كل آية تحفظها، أو بعد تسميع صحيح. يذكّرك «رتّل» بمراجعتها على فترات متباعدة (بعد يوم، ثم ٣ أيام، ثم أسبوع، ثم أسبوعين، ثم شهر، ثم شهرين، ثم ٣ أشهر) حتى تثبت.</div>`}
    </div>`;
    const B = bms();
    const bmCard = `<div class="card"><b>العلامات 🔖</b>${B.length ? `<ul class="plist">${B.map((b, i) => `<li class="bm-row"><button class="res" data-s="${b.s}" data-a="${b.a}"><span class="ref">${esc(Q[b.s - 1].ar)} : ${arNum(b.a)}</span><span class="rq">${Q[b.s - 1].v[b.a - 1].split(" ").slice(0, 8).join(" ")}${Q[b.s - 1].v[b.a - 1].split(" ").length > 8 ? " …" : ""}</span></button><button class="btn ghost" data-bmdel="${i}" aria-label="حذف العلامة">✕</button></li>`).join("")}</ul>` : `<div class="small">لا توجد علامات. في المصحف يُضغط على 🔖 تحت أي آية لحفظ علامة عليها.</div>`}</div>`;
    const bkCard = `<div class="card"><b>💾 النسخة الاحتياطية</b><div class="small">كل تقدّمك (الحفظ، والمراجعة، والورد، والعلامات، ونتائج الاختبارات، وركن الأطفال) محفوظ على هذا الجهاز. يمكن حفظ نسخة في ملف لاسترجاعها على أي جهاز أو بعد مسح المتصفح. التسجيلات الصوتية لا تدخل في النسخة لكبر حجمها.</div>
      <div class="tools"><button class="btn primary" id="bk-exp">⬇ حفظ نسخة احتياطية</button><label class="btn" for="bk-imp">⬆ استرجاع نسخة</label><input type="file" id="bk-imp" accept="application/json,.json" hidden></div><div id="bk-msg" class="small"></div></div>`;
    $("#pg").innerHTML = wirdCard + memCard + bmCard + bkCard;
  }
  const fmtDay = s => { const td = today(); if (s === addDays(td, 1)) return "غدًا"; const [y, m, d] = s.split("-").map(Number); try { return new Date(y, m - 1, d).toLocaleDateString("ar-EG", { day: "numeric", month: "long" }); } catch { return s; } };
  $("#pg").addEventListener("click", async e => {
    const t = e.target.closest("button"); if (!t) return;
    const W = wirdGet();
    if (t.id === "bk-exp") { exportBackup(); $("#bk-msg").textContent = "تم إنشاء الملف. يُستحسن حفظه في مكان آمن (مثلًا Google Drive)."; return; }
    if (t.id === "pg-start") { W.start = today(); W.pos = 0; store.set("wird", W); renderProgress(); return; }
    if (t.id === "pg-read") { const R = $("#pg-reader"); if (R.innerHTML) { R.innerHTML = ""; return; } R.innerHTML = wirdReaderHTML(wirdPlan(W)); R.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    if (t.id === "pg-read-close") { $("#pg-reader").innerHTML = ""; return; }
    if (t.dataset.wmore) {
      // زيادة ورد اليوم صفحة دون تغيير الهدف اليومي
      const P2 = wirdPlan(W); if (P2.p1 >= 604) return;
      P2.p1++; P2.to = pageEndG(P2.p1); P2.extra = (P2.extra || 0) + 1; W.plan = P2; store.set("wird", W);
      await renderProgress(); const R = $("#pg-reader"); R.innerHTML = wirdReaderHTML(wirdPlan(wirdGet()));
      const pgs = R.querySelectorAll(".wpage"); if (pgs.length) pgs[pgs.length - 1].scrollIntoView({ block: "start", behavior: "smooth" });
      toast(`أُضيفت صفحة ${arNum(P2.p1)} إلى ورد اليوم.`); return;
    }
    if (t.dataset.wplay) { const [g0, g1] = t.dataset.wplay.split(":").map(Number); playG(g0, g1); return; }
    if (t.dataset.wdone) {
      const g = +t.dataset.wdone, [s1, a1] = fromG(g); if (g > W.pos) setWird(s1, a1, true);
      const open = !!$("#pg-reader").innerHTML; await renderProgress(); renderWirdMini();
      const W2 = wirdGet(); if (W2.plan && W2.pos >= W2.plan.to) { toast("أنهيت ورد اليوم ✓ تقبّل الله"); }
      else if (open) { $("#pg-reader").innerHTML = wirdReaderHTML(wirdPlan(W2)); }
      return;
    }
    if (t.id === "pg-go") { const [s, a] = fromG(Math.min(W.pos + 1, cum()[114])); goTo(s, a); return; }
    if (t.id === "pg-new") { t.outerHTML = `<span class="small">بدء ختمة جديدة من الفاتحة؟</span> <button class="btn" id="pg-new-yes">نعم</button>`; return; }
    if (t.id === "pg-new-yes") { W.pos = 0; W.start = today(); store.set("wird", W); renderProgress(); return; }
    if (t.dataset.rev) { markReviewed(+t.dataset.rev); renderProgress(); return; }
    if (t.dataset.open) { const s = +t.dataset.open; goTo(s, (memAll()[s] || [1])[0]); return; }
    if (t.dataset.rec) { const s = +t.dataset.rec, L = memAll()[s] || [1]; startTasmeeRange(s, L[0], L[L.length - 1]); return; }
    if (t.dataset.bmdel != null) { const L = bms(); L.splice(+t.dataset.bmdel, 1); store.set("bm", L); renderProgress(); return; }
    if (t.classList.contains("res")) goTo(+t.dataset.s, +t.dataset.a);
  });
  $("#pg").addEventListener("change", e => { if (e.target.id === "bk-imp" && e.target.files && e.target.files[0]) importBackup(e.target.files[0]); });
  $("#pg").addEventListener("change", e => { if (e.target.id === "pg-goal") { const W = wirdGet(); W.goal = +e.target.value; store.set("wird", W); renderProgress(); renderWirdMini(); } });
  function startTasmeeRange(s, a, b) {
    location.hash = "#tasmee";
    setTimeout(() => { setTasmee(s, a); if (typeof setTasmeeTo === "function") setTasmeeTo(Math.min(b, a + 9)); }, 0);
  }

  /* ================= ركن الأطفال ================= */
  let KD = null;
  const kdP = () => KD ? Promise.resolve(KD) : fetch("data/kids.json").then(r => r.json()).then(d => (KD = d));
  const KID_AMMA = [1, ...Array.from({ length: 37 }, (_, i) => 114 - i)];
  const KID_TABARAK = Array.from({ length: 11 }, (_, i) => 67 + i);
  const KID_REC = [["Husary_Muallim_128kbps", "الحصري المعلّم (مع ترديد الأطفال)"], ["Minshawy_Teacher_128kbps", "المنشاوي المعلّم"], ["Husary_64kbps", "الحصري (مرتّل)"]];
  const kidsGet = () => store.get("kids", { list: [{ id: "k1", name: "" }], active: "k1", data: {} });
  function kidData(K) { K = K || kidsGet(); const d = K.data[K.active] || (K.data[K.active] = { stars: {}, prac: {}, quiz: 0 }); return d; }
  function kidsSave(K) { store.set("kids", K); }
  const starCount = d => Object.values(d.stars).reduce((n, x) => n + (x.l ? 1 : 0) + (x.p ? 1 : 0) + (x.m ? 1 : 0), 0) + Math.floor((d.quiz || 0) / 5);
  const LEVELS = [[0, "🌱", "بداية الطريق"], [5, "⭐", "نجم صغير"], [15, "🌙", "قمر منير"], [30, "🏅", "حافظ صغير"], [60, "🏆", "بطل جزء عمّ"], [100, "🌟", "نجم جزء تبارك"], [140, "👑", "تاج القرآن"]];
  const levelOf = n => { let L = LEVELS[0], next = null; for (let i = 0; i < LEVELS.length; i++) { if (n >= LEVELS[i][0]) { L = LEVELS[i]; next = LEVELS[i + 1] || null; } } return { L, next }; };
  let kidView = { tab: "hifz", s: 0, a: 1, story: -1, storyVid: 0, prophet: -1, prophetVid: 0, seeraMode: "vid", seeraSeries: 0, seeraEp: 0, letter: -1, showMeaning: false };
  function award(s, key) {
    const K = kidsGet(), d = kidData(K); const st = d.stars[s] || (d.stars[s] = {});
    if (st[key]) return false; st[key] = 1; kidsSave(K); celebrate(); return true;
  }
  function celebrate(msg) {
    const c = $("#kid-cele"); c.textContent = msg || ["ما شاء الله! 🌟", "رائع! ⭐", "ممتاز! 🌟", "بارك الله فيك! ⭐"][Math.floor(Math.random() * 4)];
    c.hidden = false; c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop");
    clearTimeout(celebrate.t); celebrate.t = setTimeout(() => { c.hidden = true; }, 2200);
  }
  const starsHTML = st => ["l", "p", "m"].map(k => `<span class="kstar${st && st[k] ? " on" : ""}">★</span>`).join("");
  // نطق الحروف بصوت المتصفح إن توفر صوت عربي
  let arVoice = null;
  function findVoice() { try { const vs = speechSynthesis.getVoices(); arVoice = vs.find(v => /^ar/i.test(v.lang)) || null; } catch { arVoice = null; } return arVoice; }
  const HAS_TTS = "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
  try { speechSynthesis.onvoiceschanged = () => { const had = !!arVoice; findVoice(); if (!had && arVoice && location.hash === "#kids" && !NARR) renderKids(); }; findVoice(); } catch {}
  const VOICE_HELP = `<div class="note warn kvhelp"><b>لم يبدأ الصوت.</b> يبدو أن الجهاز ليس فيه صوت عربي لتحويل النص إلى كلام. لتفعيله:
    <ul><li><b>أندرويد:</b> الإعدادات ← البحث عن «تحويل النص إلى كلام» (Text-to-speech) ← المحرك المفضّل: «خدمات Google للكلام» ← ⚙ ← «تثبيت بيانات الصوت» ← العربية ← تنزيل. ثم إغلاق التطبيق وفتحه من جديد. (قد يختلف المسار قليلًا حسب نوع الجوال.)</li>
    <li><b>آيفون:</b> الإعدادات ← تسهيلات الاستخدام ← المحتوى المنطوق ← الأصوات ← العربية ← تنزيل صوت.</li></ul>
    وحتى يُفعَّل الصوت، يمكن قراءة القصة للطفل من النص، والاستماع لتلاوة الآيات.</div>`;
  function say(t) { try { if (!HAS_TTS) return; findVoice(); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); try { u.voice = arVoice; } catch {} u.lang = (arVoice && arVoice.lang) || "ar"; u.rate = 0.8; speechSynthesis.speak(u); } catch {} }

  const LETTERS = [["ا", "ألف"], ["ب", "باء"], ["ت", "تاء"], ["ث", "ثاء"], ["ج", "جيم"], ["ح", "حاء"], ["خ", "خاء"], ["د", "دال"], ["ذ", "ذال"], ["ر", "راء"], ["ز", "زاي"], ["س", "سين"], ["ش", "شين"], ["ص", "صاد"], ["ض", "ضاد"], ["ط", "طاء"], ["ظ", "ظاء"], ["ع", "عين"], ["غ", "غين"], ["ف", "فاء"], ["ق", "قاف"], ["ك", "كاف"], ["ل", "لام"], ["م", "ميم"], ["ن", "نون"], ["ه", "هاء"], ["و", "واو"], ["ي", "ياء"]];
  const NOJOIN = "اددذرزو";
  const HARAKAT = [["\u064E", "فتحة", "صوت قصير بفتح الفم"], ["\u0650", "كسرة", "صوت قصير بخفض الفم"], ["\u064F", "ضمة", "صوت قصير بضم الشفتين"], ["\u0652", "سكون", "الحرف بلا حركة"], ["\u0651\u064E", "شدة", "الحرف مكرر مرتين"], ["\u064B", "تنوين فتح", "فتحتان: فتحة ثم نون ساكنة"], ["\u064D", "تنوين كسر", "كسرتان: كسرة ثم نون ساكنة"], ["\u064C", "تنوين ضم", "ضمتان: ضمة ثم نون ساكنة"]];
  const MADD = [["َا", "مد بالألف", "فتحة ثم ألف: صوت طويل"], ["ِي", "مد بالياء", "كسرة ثم ياء: صوت طويل"], ["ُو", "مد بالواو", "ضمة ثم واو: صوت طويل"]];
  let quiz = null;
  function newQuiz() { const pool = LETTERS.slice(); const ans = pool[Math.floor(Math.random() * pool.length)]; const opts = [ans]; while (opts.length < 4) { const c = pool[Math.floor(Math.random() * pool.length)]; if (!opts.includes(c)) opts.push(c); } opts.sort(() => Math.random() - 0.5); quiz = { ans, opts }; }

  /* ===== «ما لا يسع أطفال المسلمين جهله» (kids.islamenc.com): السيرة النبوية وتفسير السور للأطفال بالصوت ===== */
  let KE = null; const keP = () => KE ? Promise.resolve(KE) : fetch("data/kidsenc.json").then(r => r.json()).then(d => (KE = d)).catch(() => null);
  const keURL = id => `https://kids.islamenc.com/assets/audios/ar/${id}.mp3`;
  const keAudio = new Audio(); let KEQ = null; regMedia(keAudio);
  function stopKe() { KEQ = null; keAudio.pause(); document.querySelectorAll(".kseera li.narr").forEach(li => li.classList.remove("narr")); }
  function playKe(ids, onItem) {
    stopAll(); stopNarration(); stopKe();
    const my = KEQ = { i: 0 };
    const next = () => {
      if (KEQ !== my) return;
      if (my.i >= ids.length) { stopKe(); return; }
      const k = my.i++; if (onItem) onItem(k);
      keAudio.onended = next; keAudio.onerror = () => { toast("تعذّر تشغيل الصوت؛ يحتاج اتصالًا بالإنترنت."); stopKe(); };
      keAudio.src = keURL(ids[k]); keAudio.play().catch(() => { toast("تعذّر تشغيل الصوت؛ يحتاج اتصالًا بالإنترنت."); stopKe(); });
    };
    next();
  }
  const KE_SRC = `<div class="small">المصدر: «ما لا يسع أطفال المسلمين جهله» — منصة جمعية خدمة المحتوى الإسلامي باللغات (kids.islamenc.com). الصوت يُشغَّل من موقعهم ويحتاج إنترنت.</div>`;
  let KM = null; const kmP = () => KM ? Promise.resolve(KM) : fetch("data/kidsmedia.json").then(r => r.json()).then(d => (KM = d)).catch(() => null);
  const allStories = () => [...(KD ? KD.stories : []), ...(KM && KM.quranStories ? KM.quranStories : [])];
  const storyVideos = x => (x && x.videos && x.videos.length) ? x.videos : ((x && KM && KM.storyExtraVideos && KM.storyExtraVideos[`${x.s}:${x.a}`]) || []);
  function embedVideoHTML(id, title, src, note = "") {
    return `<div class="kvwrap"><iframe src="https://www.youtube-nocookie.com/embed/${esc(id)}?rel=0&modestbranding=1" title="${esc(title)}" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>
      <div class="small">${src ? `المصدر: ${esc(src)} على يوتيوب.` : ""}${note ? " " + note : ""} يُستحسن أن يشاهده أحد الوالدين أولًا. يحتاج اتصالًا بالإنترنت.</div>`;
  }
  function seeraHTML() {
    const modeBtns = `<div class="ksubtabs"><button class="kbtn" data-ksmode="vid" aria-pressed="${kidView.seeraMode === "vid"}">🎬 حلقات السيرة بالفيديو</button><button class="kbtn" data-ksmode="qa" aria-pressed="${kidView.seeraMode === "qa"}">🎧 أسئلة وأجوبة بالصوت</button></div>`;
    if (kidView.seeraMode === "vid") {
      if (!KM || !KM.seeraSeries || !KM.seeraSeries.length) return `${modeBtns}<div class="card">تعذّر تحميل حلقات السيرة. يُرجى التحقق من الاتصال.</div>`;
      const sIdx = Math.min(kidView.seeraSeries, KM.seeraSeries.length - 1);
      const ser = KM.seeraSeries[sIdx];
      const epIdx = Math.min(kidView.seeraEp, ser.episodes.length - 1);
      const ep = ser.episodes[epIdx];
      return `${modeBtns}
        <div class="card kcard" id="k-seera-player">
          <div class="ktitle">🕌 ${esc(ep.t)}</div>
          <div class="kvid-tabs">${KM.seeraSeries.map((sr, i) => `<button class="kbtn" data-kseries="${i}" aria-pressed="${i === sIdx}">${esc(sr.name)} (${arNum(sr.episodes.length)})</button>`).join("")}</div>
          <div class="small">${esc(ser.desc)}</div>
          ${embedVideoHTML(ep.id, ep.t, ser.name)}
          <div class="kbtns">
            <button class="kbtn" id="k-seera-prev"${epIdx <= 0 ? " disabled" : ""}>▶ الحلقة السابقة</button>
            <button class="kbtn" id="k-seera-next"${epIdx + 1 >= ser.episodes.length ? " disabled" : ""}>الحلقة التالية ◀</button>
          </div>
        </div>
        <div class="kepisodes">${ser.episodes.map((x, i) => `<button class="kep" data-ksep="${i}" aria-pressed="${i === epIdx}"><span>${esc(x.t)}</span><span class="small">${i === epIdx ? "▶ يُعرض الآن" : "🎬 مشاهدة"}</span></button>`).join("")}</div>`;
    }
    if (!KE) return `${modeBtns}<div class="card">تعذّر تحميل السيرة. يُرجى التحقق من الاتصال.</div>`;
    return `${modeBtns}<div class="card kcard"><div class="ktitle">🕌 السيرة النبوية للأطفال</div>
        <div class="small">أسئلة وأجوبة قصيرة عن حياة نبينا محمد ﷺ، مع صوت بشري لكل سؤال.</div>
        <div class="kbtns"><button class="kbtn big" id="ke-all">🎧 الاستماع للسيرة كاملة</button><button class="kbtn" id="ke-stop">■ إيقاف</button></div>${KE_SRC}</div>
      <ol class="kstory kseera">${KE.seera.map((x, i) => `<li data-ke="${i}"><div class="kq"><b>${esc(x.q)}</b></div><div class="kmean">${esc(x.a).replace(/\n/g, "<br>")}</div>${x.au ? `<button class="btn" data-keplay="${i}">🔊 استماع</button>` : ""}</li>`).join("")}</ol>`;
  }
  const keTafBtn = s => (KV && KV[s] ? `<button class="kbtn" data-kvid="${s}">🎬 تفسير بالفيديو</button>` : "");
  // فيديوهات تفسير جزأي تبارك وعمّ للأطفال من قناة «أطفالنا» على يوتيوب (تُشغَّل من يوتيوب نفسه)
  let KV = null; const kvP = () => KV ? Promise.resolve(KV) : fetch("data/kidsvid.json").then(r => r.json()).then(d => (KV = d)).catch(() => null);
  function kidVideoHTML(s) {
    return `<div class="card kcard kvid">${embedVideoHTML(KV[s], `تفسير سورة ${Q[s - 1].ar} للأطفال`, "قناة «أطفالنا»", "مراجع السلسلة حسب القناة: تفسير ابن كثير، وابن عثيمين، والطبري، والقرطبي، والسعدي.")}</div>`;
  }

  async function renderKids() {
    await kdP(); await keP(); await kvP(); await kmP();
    const K = kidsGet(), d = kidData(K), stars = starCount(d), { L, next } = levelOf(stars);
    const kid = K.list.find(k => k.id === K.active) || K.list[0];
    $("#kids-top").innerHTML = `
      <div class="kid-hero">
        <div class="kid-badge">${L[1]}</div>
        <div class="kid-who">
          <div class="kid-name">${kid.name ? esc(kid.name) : "ركن الأطفال"}</div>
          <div><b>${arNum(stars)}</b> نجمة · ${esc(L[2])}${next ? ` · باقٍ ${arNum(next[0] - stars)} للوسام ${next[1]}` : ""}</div>
        </div>
        <button class="btn ghost" id="kid-rename">✏️ الاسم</button>
        <label class="sel kid-sel">الطفل <select id="kid-pick">${K.list.map(k => `<option value="${k.id}"${k.id === K.active ? " selected" : ""}>${k.name ? esc(k.name) : "طفل " + arNum(K.list.indexOf(k) + 1)}</option>`).join("")}<option value="__new">+ إضافة طفل</option></select></label>
      </div>
      <div class="note kid-note">👨‍👩‍👧 <b>للوالدين:</b> التصحيح الآلي تجريبي مع أصوات الأطفال وقد يخطئ، فالحكم الأخير لكم. المعاني من «المختصر في تفسير القرآن الكريم» (مركز تفسير للدراسات القرآنية)، وأسباب النزول من «صحيح أسباب النزول».</div>
      <nav class="ktabs">${[["hifz", "🌟 الحفظ"], ["stories", "📚 قصص القرآن"], ["prophets", "🌿 قصص الأنبياء"], ["seera", "🕌 السيرة"], ["letters", "🔤 الحروف"]].map(([k, l]) => `<button data-kt="${k}" aria-pressed="${kidView.tab === k}">${l}</button>`).join("")}</nav>`;
    const B = $("#kids-body");
    const stObj = kidView.tab === "stories" && kidView.story >= 0 ? allStories()[kidView.story] : null;
    const prObj = kidView.tab === "prophets" && kidView.prophet >= 0 && KM ? KM.prophets[kidView.prophet] : null;
    const ks = kidView.tab === "hifz" ? kidView.s : stObj ? stObj.s : prObj ? prObj.s : 0;
    KT = ks ? await getTafsir(ks).catch(() => null) : null;
    if (kidView.tab === "hifz") B.innerHTML = kidView.s ? kidSurahHTML(d) : kidMapHTML(d);
    else if (kidView.tab === "stories") B.innerHTML = stObj ? storyHTML(stObj) : storiesHTML();
    else if (kidView.tab === "prophets") B.innerHTML = prObj ? prophetHTML(prObj) : prophetsHTML();
    else if (kidView.tab === "seera") B.innerHTML = seeraHTML();
    else B.innerHTML = lettersHTML(d);
  }
  function kidMapHTML(d) {
    const tiles = L => L.map(s => `<button class="ktile${d.stars[s] && d.stars[s].m ? " done" : ""}" data-ks="${s}"><span class="kname">${esc(Q[s - 1].ar)}</span><span class="kst">${starsHTML(d.stars[s])}</span></button>`).join("");
    const doneN = L => L.filter(s => d.stars[s] && d.stars[s].m).length;
    return `<div class="small">لكل سورة ٣ نجوم: ⭐ الاستماع للسورة كاملة، ⭐ الترديد بعد الشيخ لكل الآيات، ⭐ الحفظ (يؤكده الوالدان).</div>
      <div class="kjuz"><b>جزء عمّ</b><span class="small">من الفاتحة ثم من الناس صعودًا · حُفظ ${arNum(doneN(KID_AMMA))} من ${arNum(KID_AMMA.length)}</span></div>
      <div class="kmap">${tiles(KID_AMMA)}</div>
      <div class="kjuz"><b>جزء تبارك</b><span class="small">من الملك إلى المرسلات · حُفظ ${arNum(doneN(KID_TABARAK))} من ${arNum(KID_TABARAK.length)}</span></div>
      <div class="kmap">${tiles(KID_TABARAK)}</div>`;
  }
  // معاني الآيات تحت الآيات: «المختصر» + الكلمات الصعبة من «الميسر في غريب القرآن»
  let KT = null;
  function kidMeansHTML(s, a0, a1, key) {
    const means = (KD && KD.m && KD.m[s]) || (KT && KT.m) || [];
    let li = "";
    for (let a = a0; a <= a1; a++) {
      const g = KT && KT.g ? gharibPairs(KT.g[a]) : [];
      li += `<li class="kmrow" data-km="${a}"><span class="kmn">${arNum(a)}</span><div><div>${esc(means[a - 1] || "")}</div>${g.length ? `<div class="kwords">${g.map(([w, m]) => `<span class="kw"><b>${esc(w)}</b>: ${esc(m)}</span>`).join("")}</div>` : ""}</div></li>`;
    }
    const vidHint = KV && KV[s] ? ` للتفسير المبسّط للأطفال: «🎬 تفسير بالفيديو».` : "";
    return `<div class="card kcard"><b>💡 معاني الآيات</b><ol class="kmeans" data-kmk="${key}">${li}</ol>
      <div class="small">المعنى من «المختصر في تفسير القرآن الكريم»، ومعاني الكلمات من «الميسر في غريب القرآن».${vidHint}</div></div>`;
  }
  function kidSurahHTML(d) {
    const s = kidView.s, su = Q[s - 1], n = su.v.length, a = Math.min(kidView.a, n), st = d.stars[s] || {}, prac = new Set(d.prac[s] || []);
    const intro = KD.intro[s];
    const story = KD.stories.findIndex(x => x.s === s);
    return `<div class="controls"><button class="btn" id="k-back">→ كل السور</button><label class="sel">صوت الشيخ <select id="k-rec">${KID_REC.map(([k, l]) => `<option value="${k}"${k === (store.get("kidRec", KID_REC[0][0])) ? " selected" : ""}>${l}</option>`).join("")}</select></label></div>
      <div class="card kcard">
        <div class="ktitle">سورة ${esc(su.ar)} <span class="kst">${starsHTML(st)}</span></div>
        <div class="kflow">${s !== 1 && s !== 9 ? `<div class="wbasm">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>` : ""}${su.v.map((v, i) => `<span class="kv${i + 1 === a ? " cur" : ""}${prac.has(i + 1) ? " ok" : ""}" data-ka="${i + 1}" role="button" tabindex="0">${v} <span class="num">${arNum(i + 1)}</span></span>`).join(" ")}</div>
        <div class="small">الضغط على أي آية يختارها، ثم «استماع» أو «ترديد».</div>
        <div class="kbtns">
          <button class="kbtn" id="k-prev"${a <= 1 ? " disabled" : ""}>▶ السابقة</button>
          <button class="kbtn big" id="k-play">🔊 استماع</button>
          <button class="kbtn big" id="k-rep">🔁 ترديد ×٣</button>
          <button class="kbtn" id="k-next"${a >= n ? " disabled" : ""}>التالية ◀</button>
        </div>
        <div class="kbtns"><button class="kbtn" id="k-all">🎧 السورة كاملة</button>${story >= 0 ? `<button class="kbtn" data-kstory="${story}">📚 قصة السورة</button>` : ""}${keTafBtn(s)}</div>
      </div>
      ${kidMeansHTML(s, 1, n, "s")}
      <details class="card"><summary><b>📖 عن سورة ${esc(su.ar)} (للوالدين)</b></summary><p>${esc(intro.name)}</p><ul>${intro.goals.map(g => `<li>${esc(g)}</li>`).join("")}</ul><div class="small">المصدر: مقدمة السورة من نسخة «التفسير الميسر» في مشروع tafsir_api.</div></details>
      <div class="card kparent">
        <b>👨‍👩‍👧 للوالدين</b>
        <div class="small">بعد أن يقرأ الطفل السورة أمامكم من حفظه، أكّدوا حفظه لتُضاف النجمة الثالثة. يمكن أيضًا تجربة التسميع الآلي معه، والحكم الأخير لكم.</div>
        <div class="tools"><button class="btn" id="k-tasmee">🎙 تسميع آلي (تجريبي)</button><button class="btn primary" id="k-mem"${st.m ? " disabled" : ""}>${st.m ? "✓ تم تأكيد الحفظ" : "✓ حفظ الطفل السورة"}</button></div>
      </div>`;
  }
  function storiesHTML() {
    const card = (x, i) => `<button class="ktile story" data-kstory="${i}"><span class="kemo">${x.e}</span><span class="kname">${esc(x.t)}</span><span class="small">سورة ${esc(Q[x.s - 1].ar)}</span></button>`;
    const baseLen = KD.stories.length;
    const group = j => KD.stories.map((x, i) => (x.juz || (x.s >= 78 ? 30 : 29)) === j ? card(x, i) : "").join("");
    const extra = KM && KM.quranStories ? KM.quranStories.map((x, i) => card(x, baseLen + i)).join("") : "";
    return `<div class="small">قصص القرآن بتلاوة الشيخ وفيديوهات قصصية للأطفال بدون موسيقى، مع معاني الآيات للوالدين.</div>
      <div class="kjuz"><b>من جزء عمّ</b></div><div class="kmap stories">${group(30)}</div>
      <div class="kjuz"><b>من جزء تبارك</b></div><div class="kmap stories">${group(29)}</div>
      ${extra ? `<div class="kjuz"><b>من باقي سور القرآن</b><span class="small">فيديو مدمج + آيات القصة ومعانيها</span></div><div class="kmap stories">${extra}</div>` : ""}`;
  }
  function prophetsHTML() {
    if (!KM || !KM.prophets) return `<div class="card">تعذّر تحميل قصص الأنبياء. يُرجى التحقق من الاتصال.</div>`;
    return `<div class="small">قصص الأنبياء عليهم السلام بالفيديو المدمج من مصادر موثوقة بدون موسيقى وبدون قراءة آلية، مع الآيات القرآنية ومعانيها.</div>
      <div class="kmap stories">${KM.prophets.map((p, i) => `<button class="ktile story" data-kprophet="${i}"><span class="kemo">${p.e}</span><span class="kname">${esc(p.name)}</span><span class="small">${esc(p.sub)}</span></button>`).join("")}</div>`;
  }
  function prophetHTML(p) {
    const vids = p.videos || [];
    const vi = Math.min(kidView.prophetVid, Math.max(0, vids.length - 1));
    const curV = vids[vi];
    let ay = ""; for (let a = p.a; a <= p.b; a++) ay += `<span class="kv" data-sa="${a}">${Q[p.s - 1].v[a - 1]} <span class="num">${arNum(a)}</span></span> `;
    return `<div class="controls"><button class="btn" id="k-pback">→ كل الأنبياء</button></div>
      ${curV ? `<div class="card kcard"><div class="ktitle">${p.e} ${esc(p.name)}</div><div class="small">${esc(p.sub)}</div>
        ${vids.length > 1 ? `<div class="kvid-tabs">${vids.map((v, i) => `<button class="kbtn" data-kpvid="${i}" aria-pressed="${i === vi}">🎬 ${esc(v.title)}</button>`).join("")}</div>` : ""}
        ${embedVideoHTML(curV.id, curV.title, curV.src)}</div>` : ""}
      <div class="card kcard"><div class="ktitle">📖 من القرآن الكريم</div><div class="small">سورة ${esc(Q[p.s - 1].ar)} · الآيات ${arNum(p.a)}–${arNum(p.b)}</div>
        <div class="kbtns"><button class="kbtn big" data-kprophetplay="1">🎧 استماع للآيات بتلاوة الشيخ</button><button class="kbtn" id="k-nstop">■ إيقاف</button></div>
        <div class="kflow kstoryflow">${ay}</div></div>
      ${kidMeansHTML(p.s, p.a, p.b, "pr")}`;
  }
  // سرد القصة: (تلاوة الآية) ثم قراءة معناها بصوت الجهاز، آية بعد آية
  let NARR = null;
  function speakChunks(text, done) {
    const parts = text.replace(/\s+/g, " ").split(/(?<=[.،؛:!?؟])\s+/).reduce((acc, p) => { const last = acc[acc.length - 1]; if (last && (last + " " + p).length < 180) acc[acc.length - 1] = last + " " + p; else acc.push(p); return acc; }, []).filter(Boolean);
    let i = 0; const my = NARR;
    const next = () => {
      if (NARR !== my) return;
      if (i >= parts.length) { done(); return; }
      const u = new SpeechSynthesisUtterance(parts[i++]); if (arVoice) { try { u.voice = arVoice; } catch {} } u.lang = (arVoice && arVoice.lang) || "ar-SA"; u.rate = 0.85;
      u.onstart = () => { if (my) my.started = true; };
      u.onend = next; u.onerror = e => { if (my && !my.started && e && e.error && e.error !== "interrupted" && e.error !== "canceled") voiceFailed(); else next(); };
      speechSynthesis.speak(u);
    };
    next();
  }
  function markNarr(a) { document.querySelectorAll(".kstory li").forEach(li => li.classList.toggle("narr", +li.dataset.sa === a)); const el = document.querySelector(`.kstory li[data-sa="${a}"]`); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); }
  function stopNarration() { NARR = null; try { speechSynthesis.cancel(); } catch {} stopAll(); document.querySelectorAll(".kstory li.narr").forEach(li => li.classList.remove("narr")); }
  function voiceFailed() {
    if (!NARR) return; stopNarration();
    const box = document.getElementById("k-vhelp"); if (box) box.innerHTML = VOICE_HELP;
  }
  function narrateStory(x, withAyat) {
    stopNarration(); if (!HAS_TTS) { voiceFailed(); return; } findVoice();
    try { speechSynthesis.cancel(); speechSynthesis.resume(); } catch {}
    store.set("narrAyat", withAyat);
    const my = NARR = { x }; let a = x.a;
    const step = () => {
      if (NARR !== my) return;
      if (a > x.b) { NARR = null; markNarr(0); celebrate("انتهت القصة 🌟"); return; }
      const cur = a++; markNarr(cur);
      const meaning = () => speakChunks(KD.m[x.s][cur - 1], step);
      if (withAyat) play(x.s, cur - 1, { reps: 1, rec: "Husary_64kbps", onEnd: () => { if (NARR === my) meaning(); }, onErr: () => { if (NARR === my) meaning(); } });
      else meaning();
    };
    speakChunks(x.t, step);
    // لو لم يبدأ الصوت خلال ٤ ثوانٍ فالجهاز بلا صوت عربي
    setTimeout(() => { if (NARR === my && !my.started) { NARR = my; const box = document.getElementById("k-vhelp"); stopNarration(); if (box) box.innerHTML = VOICE_HELP; } }, 4000);
  }
  function storyHTML(x) {
    const vids = storyVideos(x);
    const vi = Math.min(kidView.storyVid, Math.max(0, vids.length - 1));
    const curV = vids[vi];
    let ay = ""; for (let a = x.a; a <= x.b; a++) ay += `<span class="kv" data-sa="${a}">${Q[x.s - 1].v[a - 1]} <span class="num">${arNum(a)}</span></span> `;
    return `<div class="controls"><button class="btn" id="k-sback">→ كل القصص</button></div>
      ${curV ? `<div class="card kcard"><div class="ktitle">🎬 ${esc(x.t)}</div>
        ${vids.length > 1 ? `<div class="kvid-tabs">${vids.map((v, i) => `<button class="kbtn" data-ksvid="${i}" aria-pressed="${i === vi}">${esc(v.title)}</button>`).join("")}</div>` : ""}
        ${embedVideoHTML(curV.id, curV.title, curV.src)}</div>` : ""}
      <div class="card kcard"><div class="ktitle">${x.e} ${esc(x.t)}</div><div class="small">سورة ${esc(Q[x.s - 1].ar)} · الآيات ${arNum(x.a)}–${arNum(x.b)}</div>
        <div class="kbtns"><button class="kbtn big" data-kstoryplay="1">🎧 استماع لآيات القصة</button>${keTafBtn(x.s)}<button class="kbtn" id="k-nstop">■ إيقاف</button></div>
        <div class="kflow kstoryflow">${ay}</div></div>
      ${kidMeansHTML(x.s, x.a, x.b, "st")}
      ${x.sab && x.sab.length ? `<details class="card"><summary><b>سبب النزول (للوالدين)</b></summary>${x.sab.map(o => `<p class="ksab">${fmt(o)}</p>`).join("")}<div class="small">المصدر: صحيح أسباب النزول — إبراهيم محمد العلي</div></details>` : ""}`;
  }
  // أمثلة قرآنية لكل حرف مع كل حركة (data/huruf.json) — نطق الكلمة من تسجيل quran.com كلمة بكلمة
  let HURUF = null;
  const hurufP = () => HURUF ? Promise.resolve(HURUF) : fetch("data/huruf.json").then(r => r.json()).then(d => (HURUF = d)).catch(() => null);
  const HK = [["f", "\u064E", "فتحة", "صوت قصير مفتوح"], ["k", "\u0650", "كسرة", "صوت قصير مكسور"], ["d", "\u064F", "ضمة", "صوت قصير مضموم"], ["s", "\u0652", "سكون", "الحرف ساكن بلا حركة"], ["sh", "\u0651\u064E", "شدة", "الحرف مكرر: ساكن ثم متحرك"],
    ["tf", "\u064B", "تنوين فتح", "فتحتان: فتحة ثم نون ساكنة"], ["tk", "\u064D", "تنوين كسر", "كسرتان: كسرة ثم نون ساكنة"], ["td", "\u064C", "تنوين ضم", "ضمتان: ضمة ثم نون ساكنة"],
    ["ma", "\u064Eا", "مد بالألف", "فتحة ثم ألف: صوت طويل حركتين"], ["my", "\u0650ي", "مد بالياء", "كسرة ثم ياء: صوت طويل حركتين"], ["mw", "\u064Fو", "مد بالواو", "ضمة ثم واو: صوت طويل حركتين"]];
  const wordAudio = new Audio(); regMedia(wordAudio);
  const wbwURL = (s, a, w) => `https://audio.qurancdn.com/wbw/${pad3(s)}_${pad3(a)}_${pad3(w)}.mp3`;
  function playWord(s, a, w) {
    stopAll(); try { speechSynthesis.cancel(); } catch {}
    wordAudio.src = wbwURL(s, a, w);
    wordAudio.play().catch(() => { toast("تعذّر تشغيل الكلمة وحدها، فتُشغَّل الآية كاملة بصوت الحصري المعلّم."); play(s, a - 1, { reps: 1, rec: "Husary_Muallim_128kbps" }); });
  }
  function exampleHTML(ex) {
    if (!ex) return `<span class="small">لا يوجد مثال مناسب في القرآن</span>`;
    const [s, a, w, word, ci] = ex; const cl = TJ.analyze(word).W[0];
    return `<span class="kex qq">${cl.map((c, k) => k === ci ? `<mark>${c.t}</mark>` : c.t).join("")}</span><span class="small">${esc(Q[s - 1].ar)} : ${arNum(a)}</span>`;
  }
  function lettersHTML(d) {
    if (!quiz) newQuiz();
    const sel = kidView.letter >= 0 ? LETTERS[kidView.letter] : null;
    const forms = l => { const j = !NOJOIN.includes(l); return [[l, "وحده"], [j ? l + "\u200D" : l, "أول الكلمة"], ["\u200D" + l + (j ? "\u200D" : ""), "وسط الكلمة"], ["\u200D" + l, "آخر الكلمة"]]; };
    const H = sel && HURUF ? HURUF[sel[0]] || {} : {};
    const syl = (L, k, h) => L === "ا" ? (k === "k" ? "إ\u0650" : k === "s" || k === "tk" || k === "td" ? "ء" + h : "أ" + h) : L + h;
    return `${sel ? `<div class="card kcard">
        <div class="kbig">${sel[0]}</div><div class="ktitle">حرف ${sel[1]}</div>
        <div class="kforms">${forms(sel[0]).map(([g, c]) => `<div><span class="kg">${g}</span><span class="small">${c}</span></div>`).join("")}</div>
        <div class="fine-head">الحركات على حرف ${sel[1]} — مع مثال من القرآن</div>
        <div class="small">الضغط على أي مربع يُسمِع كلمة المثال بصوت القارئ، والحرف المقصود مظلَّل فيها.</div>
        ${HURUF ? `<div class="kharakat">${HK.filter(([k]) => !(sel[0] === "ا" && ["sh", "ma", "my", "mw"].includes(k))).map(([k, h, n, t]) => { const ex = H[k];
          return `<button class="khk" ${ex ? `data-word="${ex[0]}:${ex[1]}:${ex[2]}"` : "disabled"}><span class="kg">${syl(sel[0], k, h)}</span><b>${n}</b><span class="small">${t}</span>${exampleHTML(ex)}${ex ? `<span class="kplay">🔊 من القرآن</span>` : ""}</button>`; }).join("")}</div>`
          : `<div class="loading">جارٍ تحميل الأمثلة…</div>`}
        <div class="small">نطق الكلمات من تسجيلات quran.com كلمة بكلمة، وإن تعذّر تُشغَّل الآية كاملة بصوت الحصري المعلّم. الأفضل دائمًا تعلّم النطق من معلّم.</div>
      </div>` : ""}
      <div class="kletters">${LETTERS.map(([l, n], i) => `<button class="kl${kidView.letter === i ? " cur" : ""}" data-kl="${i}"><span class="kg">${l}</span><span class="small">${n}</span></button>`).join("")}</div>
      <div class="card kcard kquiz">
        <div class="ktitle">🎯 أين حرف «${quiz.ans[1]}»؟</div>
        <div class="kq">${quiz.opts.map(o => `<button class="kqo" data-kq="${o[0]}">${o[0]}</button>`).join("")}</div>
        <div class="small">كل ٥ إجابات صحيحة = نجمة ⭐ · الإجابات الصحيحة: ${arNum(d.quiz || 0)}</div>
      </div>`;
  }
  // اختيار آية في ركن الأطفال دون إعادة رسم الصفحة
  function markKm(a) { document.querySelectorAll(".kmrow").forEach(r => r.classList.toggle("on", +r.dataset.km === a)); }
  function kidSelect(a) {
    kidView.a = a; markKm(a);
    document.querySelectorAll(".kflow .kv").forEach(v => v.classList.toggle("cur", +v.dataset.ka === a));
    const n = Q[kidView.s - 1].v.length, pv = $("#k-prev"), nx = $("#k-next"); if (pv) pv.disabled = a <= 1; if (nx) nx.disabled = a >= n;
  }
  $("#v-kids").addEventListener("click", async e => {
    const sv = e.target.closest(".kstoryflow .kv[data-sa]");
    if (sv) {
      const x = kidView.tab === "prophets" ? (KM && KM.prophets[kidView.prophet]) : allStories()[kidView.story];
      if (x) play(x.s, +sv.dataset.sa - 1, { reps: 1, rec: "Husary_64kbps" });
      return;
    }
    const t = e.target.closest("button, [data-ka]"); if (!t) return;
    const K = kidsGet(), d = kidData(K);
    if (t.id === "ke-all") { playKe(KE.seera.map(x => x.au).filter(Boolean), k => { document.querySelectorAll(".kseera li").forEach(li => li.classList.toggle("narr", +li.dataset.ke === k)); const el = document.querySelector(`.kseera li[data-ke="${k}"]`); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); }); return; }
    if (t.id === "ke-stop") { stopKe(); return; }
    if (t.dataset.keplay != null) { const i = +t.dataset.keplay; playKe([KE.seera[i].au], () => document.querySelectorAll(".kseera li").forEach(li => li.classList.toggle("narr", +li.dataset.ke === i))); return; }
    if (t.dataset.ksmode) { stopKe(); kidView.seeraMode = t.dataset.ksmode; renderKids(); return; }
    if (t.dataset.kseries != null) { kidView.seeraSeries = +t.dataset.kseries; kidView.seeraEp = 0; renderKids(); return; }
    if (t.dataset.ksep != null) { kidView.seeraEp = +t.dataset.ksep; renderKids(); const pl = $("#k-seera-player"); if (pl) pl.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    if (t.id === "k-seera-prev") { if (kidView.seeraEp > 0) { kidView.seeraEp--; renderKids(); } return; }
    if (t.id === "k-seera-next") { const ser = KM && KM.seeraSeries && KM.seeraSeries[kidView.seeraSeries]; if (ser && kidView.seeraEp + 1 < ser.episodes.length) { kidView.seeraEp++; renderKids(); } return; }
    if (t.dataset.kvid) { stopAll(); stopKe(); const host = t.closest(".kcard"); const old = document.querySelector(".kvid"); if (old) { old.remove(); if (old.dataset.s === t.dataset.kvid) return; } const div = document.createElement("div"); div.innerHTML = kidVideoHTML(+t.dataset.kvid); const el = div.firstElementChild; el.dataset.s = t.dataset.kvid; host.after(el); el.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    if (t.dataset.ketaf) { playKe([KE.tafsir[t.dataset.ketaf].au]); toast("تفسير السورة للأطفال بالصوت من «ما لا يسع أطفال المسلمين جهله»."); return; }
    if (t.dataset.kt) { stopKe(); stopAll(); kidView.tab = t.dataset.kt; kidView.story = -1; kidView.storyVid = 0; kidView.prophet = -1; kidView.prophetVid = 0; renderKids(); return; }
    if (t.dataset.ks) { kidView.s = +t.dataset.ks; kidView.a = 1; kidView.showMeaning = false; renderKids(); window.scrollTo(0, 0); return; }
    if (t.id === "k-back") { stopAll(); kidView.s = 0; renderKids(); return; }
    if (t.dataset.ka) { kidSelect(+t.dataset.ka); return; }
    const s = kidView.s, rec = store.get("kidRec", KID_REC[0][0]);
    if (t.id === "k-prev") { kidSelect(kidView.a - 1); return; }
    if (t.id === "k-next") { kidSelect(kidView.a + 1); return; }
    if (t.id === "k-mean") { kidView.showMeaning = !kidView.showMeaning; renderKids(); return; }
    if (t.id === "k-play") { play(s, kidView.a - 1, { reps: 1, rec }); return; }
    if (t.id === "k-rep") {
      const a = kidView.a;
      play(s, a - 1, { reps: 3, rec: "Husary_64kbps", onEnd: () => {
        endTalqeen(); const K2 = kidsGet(), d2 = kidData(K2), set = new Set(d2.prac[s] || []); set.add(a); d2.prac[s] = [...set]; kidsSave(K2);
        if (set.size >= Q[s - 1].v.length) award(s, "p"); else celebrate("رائع! ⭐");
        if (location.hash === "#kids") renderKids();
      } }); tempTalqeen();
      return;
    }
    if (t.id === "k-all") { play(s, 0, { continuous: true, reps: 1, rec, onEnd: () => { award(s, "l"); if (location.hash === "#kids") renderKids(); } }); return; }
    if (t.id === "k-mem") { award(s, "m"); renderKids(); return; }
    if (t.id === "k-tasmee") { const n = Q[s - 1].v.length; kidsTasmee = true; startTasmeeRange(s, 1, Math.min(n, 20)); return; }
    if (t.dataset.kstory) { kidView.tab = "stories"; kidView.story = +t.dataset.kstory; kidView.storyVid = 0; renderKids(); window.scrollTo(0, 0); return; }
    if (t.id === "k-sback") { stopNarration(); kidView.story = -1; kidView.storyVid = 0; renderKids(); return; }
    if (t.dataset.ksvid != null) { kidView.storyVid = +t.dataset.ksvid; renderKids(); return; }
    if (t.dataset.kprophet != null) { kidView.tab = "prophets"; kidView.prophet = +t.dataset.kprophet; kidView.prophetVid = 0; renderKids(); window.scrollTo(0, 0); return; }
    if (t.id === "k-pback") { stopAll(); kidView.prophet = -1; kidView.prophetVid = 0; renderKids(); return; }
    if (t.dataset.kpvid != null) { kidView.prophetVid = +t.dataset.kpvid; renderKids(); return; }
    if (t.dataset.kprophetplay) { stopAll(); const p = KM && KM.prophets[kidView.prophet]; if (p) play(p.s, p.a - 1, { continuous: true, reps: 1, until: p.b, rec: "Husary_64kbps" }); return; }
    if (t.dataset.kplay) { const [ss, aa] = t.dataset.kplay.split(":").map(Number); play(ss, aa - 1, { reps: 1, rec: store.get("kidRec", KID_REC[0][0]) }); return; }
    if (t.id === "k-narrate") { narrateStory(allStories()[kidView.story], $("#k-withayat") ? $("#k-withayat").checked : true); return; }
    if (t.id === "k-nstop") { stopNarration(); stopKe(); return; }
    if (t.dataset.kstoryplay) { stopNarration(); const x = allStories()[kidView.story]; if (x) play(x.s, x.a - 1, { continuous: true, reps: 1, until: x.b, rec: "Husary_64kbps" }); return; }
    if (t.dataset.kl) { kidView.letter = +t.dataset.kl; if (!HURUF) await hurufP(); renderKids(); return; }
    if (t.dataset.word) { const [ws, wa, ww] = t.dataset.word.split(":").map(Number); playWord(ws, wa, ww); return; }
    if (t.dataset.say) { say(t.dataset.say); return; }
    if (t.dataset.kq) {
      if (t.dataset.kq === quiz.ans[0]) { d.quiz = (d.quiz || 0) + 1; kidsSave(K); t.classList.add("right"); if (d.quiz % 5 === 0) celebrate("نجمة جديدة! ⭐"); else celebrate("صحيح! 🌟"); setTimeout(() => { newQuiz(); renderKids(); }, 900); }
      else { t.classList.add("wrong"); setTimeout(() => t.classList.remove("wrong"), 600); }
      return;
    }
  });
  $("#v-kids").addEventListener("change", e => {
    if (e.target.id === "k-rec") { store.set("kidRec", e.target.value); return; }
    if (e.target.id === "kid-pick") {
      const K = kidsGet();
      if (e.target.value === "__new") { const id = "k" + Date.now().toString(36); K.list.push({ id, name: "" }); K.active = id; kidsSave(K); kidView = { tab: "hifz", s: 0, a: 1, story: -1, storyVid: 0, prophet: -1, prophetVid: 0, seeraMode: "vid", seeraSeries: 0, seeraEp: 0, letter: -1, showMeaning: false }; renderKids(); setTimeout(() => renameKid(), 0); return; }
      K.active = e.target.value; kidsSave(K); kidView.s = 0; renderKids();
    }
  });
  function renameKid() {
    if ($("#kid-name")) { $("#kid-name").focus(); return; }
    const top = $("#kids-top"); const box = document.createElement("div"); box.className = "card";
    box.innerHTML = `<label class="sel">اسم الطفل <input type="text" id="kid-name" maxlength="30" placeholder="مثلًا: مريم"></label><div class="tools"><button class="btn primary" id="kid-name-ok">حفظ</button></div>`;
    top.appendChild(box); $("#kid-name").focus();
    $("#kid-name-ok").onclick = () => { const K = kidsGet(); const k = K.list.find(x => x.id === K.active); if (k) k.name = $("#kid-name").value.trim(); kidsSave(K); renderKids(); };
  }
  let kidsTasmee = false;

  $("#kids-top").addEventListener("click", e => { if (e.target.closest("#kid-rename")) renameKid(); });
  /* ================= تدبّر واختبر ================= */
  const MAX_STUDY = 10;
  const tdCache = {};
  const getTD = s => tdCache[s] || (tdCache[s] = fetch("data/tadabbur/" + s + ".json").then(r => r.ok ? r.json() : null).catch(() => { delete tdCache[s]; return null; }));
  const studyGet = () => store.get("study", { s: 1, a: 1, b: 7 });
  const tdProg = () => { const P = store.get("td", null); return { attempts: P && Array.isArray(P.attempts) ? P.attempts : [], learned: P && P.learned && typeof P.learned === "object" ? P.learned : {} }; };
  let SV = { phase: "pick", tab: {}, quiz: null, qi: 0, answers: [], attempt: null };
  let pendingStudy = null;
  const shorten = (t, n = 230) => t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "") + " …" : t;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const nWords = t => t.replace(/[﴿﴾()\[\]0-9٠-٩.,،:؛!?«»]/g, " ").split(/\s+/).map(norm).filter(w => w.length > 1);
  function relevant(qt, ayahText) {
    const q = nWords(qt), A = " " + nWords(ayahText).join(" ") + " ";
    if (!q.length) return false;
    for (let i = 0; i + 1 < q.length; i++) if (A.includes(" " + q[i] + " " + q[i + 1] + " ")) return true;
    return q.length === 1 && A.includes(" " + q[0] + " ");
  }
  function gharibPairs(txt) { const out = []; if (!txt) return out; const re = /﴿([^﴾]+)﴾\s*:\s*([^﴿]+)/g; let m; while ((m = re.exec(txt))) out.push([m[1].trim(), m[2].trim().replace(/\s+/g, " ")]); return out; }

  /* ----- الاختيار ----- */
  function studySelHTML() {
    const S = studyGet(), su = Q[S.s - 1], n = su.v.length, P = tdProg();
    const best = {}; for (const t of P.attempts) { const k = `${t.s}:${t.a}-${t.b}`; if (!best[k] || t.score > best[k].score) best[k] = t; }
    const recent = P.attempts.slice(-6).reverse();
    return `<div class="card">
      <b>اختيار المقطع (حتى ${arNum(MAX_STUDY)} آيات)</b>
      <div class="controls">
        <label class="sel">السورة <select id="st-s" class="surah-select">${Q.map(x => `<option value="${x.id}"${x.id === S.s ? " selected" : ""}>${arNum(x.id)}. ${esc(x.ar)}</option>`).join("")}</select></label>
        <label class="sel">من الآية <select id="st-a">${Array.from({ length: n }, (_, i) => `<option value="${i + 1}"${i + 1 === S.a ? " selected" : ""}>${arNum(i + 1)}</option>`).join("")}</select></label>
        <label class="sel">إلى الآية <select id="st-b">${Array.from({ length: Math.min(n, S.a + MAX_STUDY - 1) - S.a + 1 }, (_, i) => `<option value="${S.a + i}"${S.a + i === S.b ? " selected" : ""}>${arNum(S.a + i)}</option>`).join("")}</select></label>
      </div>
      <div class="small">المرحلة ١: بطاقات تعلّم لكل آية (المعنى، الكلمات، التفسير، سبب النزول، تدبّر وعمل، التجويد). المرحلة ٢: اختبار بنتيجة من ١٠٠: الفهم ٤٠ · التجويد ٢٠ · الحفظ ١٠ · التلاوة ٣٠.</div>
      <div class="tools"><button class="btn primary" id="st-learn">📖 بدء التعلّم</button><button class="btn" id="st-quiz">📝 الاختبار مباشرة</button></div>
    </div>
    ${recent.length ? `<div class="card"><b>آخر الاختبارات</b><ul class="plist">${recent.map(t => `<li><div class="pr-top"><b>${esc(Q[t.s - 1].ar)} ${arNum(t.a)}–${arNum(t.b)}</b><span class="pill ${t.score >= 80 ? "done" : t.score >= 50 ? "wait" : "errs"}">${arNum(t.score)} / ١٠٠</span><span class="small">${esc(fmtDate(t.date))}${t.rec == null ? " · بدون تلاوة" : ""}</span></div><div class="tools"><button class="btn" data-st-open="${t.s}:${t.a}:${t.b}">فتح المقطع</button></div></li>`).join("")}</ul></div>` : ""}`;
  }

  /* ----- بطاقات التعلّم ----- */
  const STABS = [["m", "المعنى"], ["g", "الكلمات"], ["s", "التفسير"], ["a", "سبب النزول"], ["d", "تدبّر وعمل"], ["t", "التجويد"]];
  async function learnHTML() {
    const S = studyGet(), su = Q[S.s - 1];
    const [T, TD] = await Promise.all([getTafsir(S.s), getTD(S.s)]);
    const L = tdProg().learned;
    let html = `<div class="controls"><button class="btn" id="st-back">→ اختيار مقطع</button><button class="btn primary" id="st-quiz">📝 بدء الاختبار</button><button class="btn" id="st-play">▶ استماع للمقطع</button><button class="btn" id="st-tfa">🎧 التلاوة مع التفسير الصوتي</button></div>
      <div id="st-tfabox"></div>
      <div class="card"><b>سورة ${esc(su.ar)} · الآيات ${arNum(S.a)}–${arNum(S.b)}</b><div class="meter"><i style="width:${100 * countLearned(S) / (S.b - S.a + 1)}%"></i></div><div class="small">فهمت ${arNum(countLearned(S))} من ${arNum(S.b - S.a + 1)} آيات</div></div>`;
    for (let a = S.a; a <= S.b; a++) {
      const k = SV.tab[a] || "m", done = L[S.s + ":" + a];
      html += `<div class="card stcard" data-sa="${a}">
        <div class="rv-ayah">${tjHTML(su.v[a - 1]).join(" ")} <span class="num">${arNum(a)}</span></div>
        <div class="tj-tip" hidden></div>
        <div class="ptabs" role="tablist">${STABS.map(([t, l]) => `<button role="tab" data-stab="${t}" aria-selected="${t === k}">${l}</button>`).join("")}</div>
        <div class="pbody stbody">${await studyBody(S.s, a, k, T, TD)}</div>
        <div class="tools"><button class="btn" data-stplay="${a}">▶ استماع</button><button class="btn${done ? " okb" : ""}" data-stdone="${a}" aria-pressed="${!!done}">${done ? "✓ فهمتها" : "فهمت الآية"}</button></div>
      </div>`;
    }
    return html;
  }
  /* ===== التفسير الميسر صوتيًا (مجمع الملك فهد، بصوت د. علي عطيف، عبر IslamHouse): ملف لكل آية ===== */
  // السور المتاحة صوتيًا (تُحدَّث شهريًا تلقائيًا عبر tools/check_sources.py)
  let TFA = {}; fetch("data/tfa.json").then(r => r.json()).then(d => { TFA = d; }).catch(() => {});
  // الفاتحة: الملف ١ الاستعاذة، و٢ التعريف بالسورة، ثم الآيات
  const tfaURL = (s, a) => { const g = TFA[s]; return s === 1 ? `https://d1.islamhouse.com/data/ar/ih_sounds/group/tafceer-moyassr-ayat/ar-001-${g}/ar-${pad2(a + 2)}-tafceer-${g}.mp3` : `https://d1.islamhouse.com/data/ar/ih_sounds/group/tafceer-moyassr-ayat/ar-${pad3(s)}-${g}/ar-${pad3(a)}-tafceer-${g}.mp3`; };
  const tfaAudio = new Audio(); let TFR = null; regMedia(tfaAudio);
  const muyCache = {}; const getMuy = s => muyCache[s] || (muyCache[s] = fetch(`data/muyassar/${s}.json`).then(r => r.json()).catch(() => { delete muyCache[s]; return null; }));
  async function showTfaText(s, a) {
    const card = document.querySelector(`.stcard[data-sa="${a}"]`); if (!card) return;
    const M = await getMuy(s); let t = M && M.t[a - 1], k = a;
    while (M && t === "" && k > 1) t = M.t[--k - 1];
    let box = card.querySelector(".tfatext"); if (!box) { box = document.createElement("div"); box.className = "tfatext"; card.querySelector(".rv-ayah").after(box); }
    box.innerHTML = t ? `${k !== a ? `<span class="small">تفسير هذه الآية مع ما قبلها:</span><br>` : ""}${fmt(t)}<span class="src">التفسير الميسر (النص المسموع)</span>` : "";
  }
  function markTfa(a) { document.querySelectorAll(".stcard").forEach(c => c.classList.toggle("narr", +c.dataset.sa === a)); const el = document.querySelector(`.stcard[data-sa="${a}"]`); if (el && a) el.scrollIntoView({ block: "start", behavior: "smooth" }); }
  function stopTfa(msg) { TFR = null; tfaAudio.pause(); markTfa(0); const el = $("#tfa-now"); if (el) el.textContent = msg || ""; }
  function tfaBoxHTML(S) {
    if (!TFA[S.s]) return `<div class="card"><b>🎧 التلاوة مع التفسير الصوتي</b><div class="small">التفسير الصوتي متاح حاليًا لـ${arNum(Object.keys(TFA).length)} سورة (حتى سورة ${esc(Q[Math.max(1, ...Object.keys(TFA).map(Number)) - 1].ar)})، حسب ما نشره المصدر حتى الآن. تُضاف السور الجديدة تلقائيًا عند نشرها.</div></div>`;
    return `<div class="card"><b>🎧 التلاوة مع التفسير الصوتي</b>
      <div class="small">لكل آية: تلاوة الشيخ، ثم تفسيرها من «التفسير الميسر» بصوت د. علي محمد عطيف (إنتاج مجمع الملك فهد لطباعة المصحف الشريف، عبر IslamHouse).</div>
      <div class="tools"><button class="btn primary" id="tfa-go">▶ تشغيل</button><button class="btn" id="tfa-next">⏭ الآية التالية</button><button class="btn ghost" id="tfa-stop">■ إيقاف</button></div>
      <div class="small" id="tfa-now"></div></div>`;
  }
  function startTfa(from) {
    const S = studyGet(); if (!TFA[S.s]) return;
    stopNarration(); stopTfa();
    const my = TFR = { a: Math.max(S.a, from || S.a) };
    const now = t => { const el = $("#tfa-now"); if (el) el.textContent = t; };
    const step = () => {
      if (TFR !== my) return;
      if (my.a > S.b) { stopTfa("انتهى ✓"); return; }
      const cur = my.a++; markTfa(cur); now(`الآية ${arNum(cur)}: تلاوة الشيخ…`);
      const tafsir = () => {
        if (TFR !== my) return; now(`الآية ${arNum(cur)}: التفسير…`);
        let done = false; const fin = ok => { if (done || TFR !== my) return; done = true; if (!ok) toast("تعذّر تشغيل تفسير هذه الآية؛ الانتقال للآية التالية."); setTimeout(step, 400); };
        tfaAudio.onended = () => fin(true); tfaAudio.onerror = () => fin(false);
        showTfaText(S.s, cur);
        tfaAudio.src = tfaURL(S.s, cur); tfaAudio.play().catch(() => fin(false));
      };
      play(S.s, cur - 1, { reps: 1, onEnd: tafsir, onErr: tafsir });
    };
    my.next = () => { if (TFR !== my) return; tfaAudio.pause(); stopAll(); TFR = my; step(); };
    step();
  }
  function countLearned(S) { const L = tdProg().learned; let n = 0; for (let a = S.a; a <= S.b; a++) if (L[S.s + ":" + a]) n++; return n; }
  async function studyBody(s, a, k, T, TD) {
    if (k === "m") return T ? `${esc(T.m[a - 1] || "")}<span class="src">المختصر في تفسير القرآن الكريم</span>` : "";
    if (k === "g") return T && T.g[a] ? `${fmt(T.g[a])}<span class="src">الميسر في غريب القرآن</span>` : "لا توجد كلمات غريبة في هذه الآية.";
    if (k === "s") return T ? (() => { const r = saadiFor(T, a); return r ? `${r.from !== a ? `<span class="small">تفسير هذه الآية مع ما قبلها ابتداءً من الآية ${arNum(r.from)}:</span>\n` : ""}${fmt(r.text)}<span class="src">تفسير السعدي</span>` : ""; })() : "";
    if (k === "a") { const sb = T ? asbabFor(T, a) : []; return sb.length ? sb.map(x => x.o.map(o => `<div class="occ">${fmt(o)}</div>`).join("")).join("") + `<span class="src">صحيح أسباب النزول</span>` : "لم يصح سبب نزول خاص لهذه الآية."; }
    if (k === "d") {
      const ay = Q[s - 1].v[a - 1], B = TD && TD.b.find(b => b.ayat.includes(a));
      if (!B) return "لا توجد وقفات لهذه الآية.";
      const W = B.w.filter(w => relevant(w.qt, ay)), G = B.g.filter(g => g.qt && relevant(g.qt, ay)), A2 = B.a.filter(x => x.qt && relevant(x.qt, ay));
      if (!W.length && !G.length && !A2.length) return "لا توجد وقفة خاصة بهذه الآية في هذه الصفحة؛ قد تكون الوقفات على آيات أخرى من نفس الصفحة.";
      return `${W.map(w => `<div class="occ"><b class="qq">${esc(w.qt)}</b>\n${fmt(w.b)}${w.q ? `<div class="stq">💭 سؤال للتأمل: ${esc(w.q)}</div>` : ""}</div>`).join("")}
        ${G.length ? `<div class="fine-head">التوجيهات</div><ul>${G.map(g => `<li>${esc(g.t)}</li>`).join("")}</ul>` : ""}
        ${A2.length ? `<div class="fine-head">العمل بالآيات</div><ul>${A2.map(x => `<li>${esc(x.t)}</li>`).join("")}</ul>` : ""}<span class="src">تدبّر وعمل</span>`;
    }
    if (k === "t") {
      const { words, W, R } = tjAnalyze(Q[s - 1].v[a - 1]); const seen = new Set();
      const rows = R.filter(r => !["silent", "shamsiyya", "idgham_l"].includes(r.rule)).filter(r => { const key = r.w + r.rule; if (seen.has(key)) return false; seen.add(key); return true; });
      return rows.length ? `<ul class="checks">${rows.map(r => `<li><span class="qq">${words[r.w]}</span><span class="rn tj-${TJ.INFO[r.rule][1]}">${TJ.INFO[r.rule][0]}</span><span class="tip">${esc(TJ.INFO[r.rule][2])}</span></li>`).join("")}</ul>` : "لا توجد أحكام بارزة في هذه الآية.";
    }
    return "";
  }

  /* ----- بناء الاختبار من المصادر ----- */
  const TJ_Q = ["izhar", "idgham_g", "idgham_ng", "iqlab", "ikhfa", "ikhfa_sh", "idgham_sh", "madd_muttasil", "madd_munfasil", "madd_lazim", "qalqala", "qalqala_k", "ghunna", "madd_arid"];
  // مقارنة النصوص بعد حذف التشكيل وعلامات الترقيم، حتى لا يظهر خيار خاطئ مطابق للصحيح
  const nq = t => String(t).replace(/<[^>]*>/g, "").replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[^\u0621-\u064A0-9]/g, "");
  function distinctPick(ok, pool, n) {
    const seen = new Set([nq(ok)]), out = [];
    for (const x of shuffle(pool.slice())) { const k = nq(x); if (!k || seen.has(k)) continue; seen.add(k); out.push(x); if (out.length >= n) break; }
    return out;
  }
  async function buildQuiz(S) {
    const T = await getTafsir(S.s), su = Q[S.s - 1], qs = [], range = []; for (let a = S.a; a <= S.b; a++) range.push(a);
    // الفهم: معنى الآية
    for (const a of shuffle(range.slice()).slice(0, Math.min(4, range.length))) {
      const ok = T.m[a - 1]; const others = distinctPick(ok, T.m.filter((m, i) => i !== a - 1), 3);
      if (others.length < 2) continue;
      const opts = shuffle([ok, ...others]);
      qs.push({ part: "f", kind: "معنى الآية", prompt: `<div class="rv-ayah sm">${su.v[a - 1]} <span class="num">${arNum(a)}</span></div>ما المعنى الصحيح لهذه الآية؟`, opts: opts.map(o => esc(shorten(o))), ans: opts.indexOf(ok), exp: esc(shorten(ok, 400)), src: "المختصر في تفسير القرآن الكريم" });
    }
    // الفهم: معاني الكلمات
    const pairsIn = range.flatMap(a => gharibPairs(T.g[a]).map(p => [...p, a])), pairsAll = Object.keys(T.g).flatMap(k => gharibPairs(T.g[k]));
    for (const [w, m, a] of shuffle(pairsIn).slice(0, 3)) {
      // استبعاد معاني الكلمة نفسها في مواضع أخرى (قد تكون صحيحة أيضًا)
      const others = distinctPick(m, pairsAll.filter(p => nq(p[0]) !== nq(w)).map(p => p[1]), 3);
      if (others.length < 3) continue;
      const opts = shuffle([m, ...others]);
      qs.push({ part: "f", kind: "معنى كلمة", prompt: `ما معنى <span class="qq">﴿${esc(w)}﴾</span> في الآية ${arNum(a)}؟`, opts: opts.map(o => esc(shorten(o, 120))), ans: opts.indexOf(m), exp: `﴿${esc(w)}﴾: ${esc(m)}`, src: "الميسر في غريب القرآن" });
    }
    // الفهم: سبب النزول
    const withSab = range.filter(a => asbabFor(T, a).length), noSab = range.filter(a => !asbabFor(T, a).length);
    if (withSab.length && noSab.length >= 2) {
      const a = pick(withSab), opts = shuffle([a, ...shuffle(noSab.slice()).slice(0, 3)]);
      qs.push({ part: "f", kind: "سبب النزول", prompt: "أيّ هذه الآيات صحّ لها سبب نزول خاص؟", opts: opts.map(x => `<span class="qq">${shorten(su.v[x - 1], 80)}</span> (${arNum(x)})`), ans: opts.indexOf(a), exp: esc(shorten(asbabFor(T, a)[0].o[0], 300)), src: "صحيح أسباب النزول" });
    }
    // التجويد
    const occ = [];
    for (const a of range) { const A = tjAnalyze(su.v[a - 1]); for (const r of A.R) if (TJ_Q.includes(r.rule)) occ.push({ a, r, A }); }
    const usedRules = new Set();
    for (const o of shuffle(occ)) {
      if (usedRules.has(o.r.rule) || qs.filter(q => q.part === "t").length >= 4) continue;
      usedRules.add(o.r.rule);
      const I = TJ.INFO[o.r.rule], cl = o.A.W[o.r.w];
      const word = cl.map((c, k) => k === o.r.k ? `<mark>${c.t}</mark>` : c.t).join("");
      // لا نعرض حكمًا آخر ينطبق على الحرف نفسه كخيار خاطئ
      const also = new Set(o.A.R.filter(r => r.w === o.r.w && r.k === o.r.k && TJ.INFO[r.rule]).map(r => TJ.INFO[r.rule][0]));
      const labels = [...new Set(TJ_Q.map(r => TJ.INFO[r][0]))].filter(l => l !== I[0] && !also.has(l));
      const opts = shuffle([I[0], ...shuffle(labels).slice(0, 3)]);
      qs.push({ part: "t", kind: "حكم تجويد", prompt: `ما حكم الحرف المظلَّل في <span class="qq big">${word}</span> (الآية ${arNum(o.a)})؟`, opts: opts.map(esc), ans: opts.indexOf(I[0]), exp: `${esc(I[0])}: ${esc(I[2])}`, src: "أحكام التجويد" });
    }
    // الحفظ: الآية التالية / إكمال الآية (الخيارات الخاطئة من السورة، ثم من السور المجاورة عند الحاجة)
    const extra = [S.s + 1, S.s - 1, S.s + 2].filter(x => x >= 1 && x <= 114).flatMap(x => Q[x - 1].v);
    if (range.length >= 2) {
      // نتجنّب آية يتكرر نصها في السورة (مثل «فبأي آلاء ربكما تكذبان») لأن ما يليها يختلف
      const uniq = range.slice(0, -1).filter(x => su.v.filter(v => nq(v) === nq(su.v[x - 1])).length === 1);
      const a = uniq.length ? pick(uniq) : 0, ok = a ? su.v[a] : "";
      let others = a ? distinctPick(ok, su.v.filter((v, i) => i !== a && i !== a - 1), 3) : [];
      if (a && others.length < 3) others = others.concat(distinctPick(ok, extra.filter(v => !others.some(o => nq(o) === nq(v))), 3 - others.length));
      if (a && others.length >= 2) { const opts = shuffle([ok, ...others]); qs.push({ part: "h", kind: "الآية التالية", prompt: `<div class="rv-ayah sm">${su.v[a - 1]} <span class="num">${arNum(a)}</span></div>ما الآية التي تليها؟`, opts: opts.map(o => `<span class="qq">${shorten(o, 90)}</span>`), ans: opts.indexOf(ok), exp: `<span class="qq">${ok}</span>`, src: "المصحف" }); }
    }
    const longA = range.filter(a => su.v[a - 1].split(" ").length >= 6);
    if (longA.length) {
      const a = pick(longA), w = su.v[a - 1].split(" "), cut = Math.ceil(w.length / 2), ok = w.slice(cut).join(" ");
      const half = v => { const x = v.split(" "); return x.slice(Math.ceil(x.length / 2)).join(" "); };
      // نستبعد تكملة تكوّن مع البداية نفسها آية أخرى صحيحة
      const pre = w.slice(0, cut).join(" "), real = new Set(su.v.map(nq));
      let others = distinctPick(ok, su.v.filter((v, i) => i !== a - 1 && v.split(" ").length >= 4).map(half).filter(h => !real.has(nq(pre + " " + h))), 3);
      if (others.length < 3) others = others.concat(distinctPick(ok, extra.filter(v => v.split(" ").length >= 4).map(half).filter(v => !others.some(o => nq(o) === nq(v))), 3 - others.length));
      if (others.length >= 2) { const opts = shuffle([ok, ...others]); qs.push({ part: "h", kind: "أكمل الآية", prompt: `<div class="rv-ayah sm">${w.slice(0, cut).join(" ")} …</div>إكمال الآية ${arNum(a)}:`, opts: opts.map(o => `<span class="qq">${shorten(o, 90)}</span>`), ans: opts.indexOf(ok), exp: `<span class="qq">${su.v[a - 1]}</span>`, src: "المصحف" }); }
    }
    const order = { f: 0, t: 1, h: 2 };
    return qs.sort((x, y) => order[x.part] - order[y.part]);
  }
  function scoreOf(att) {
    const part = p => { const qs = att.qs.filter(q => q.part === p); if (!qs.length) return null; return qs.filter(q => att.ans[att.qs.indexOf(q)] === q.ans).length / qs.length; };
    const W = { f: 40, t: 20, h: 10 }, parts = {}; let got = 0, max = 0;
    for (const p of ["f", "t", "h"]) { const v = part(p); parts[p] = v; if (v != null) { got += v * W[p]; max += W[p]; } }
    if (att.rec != null) { got += att.rec * 30 / 100; max += 30; }
    return { total: max ? Math.round(100 * got / max) : 0, parts };
  }
  function quizHTML() {
    const Z = SV.quiz, q = Z.qs[SV.qi], chosen = Z.ans[SV.qi];
    const label = { f: "الفهم", t: "التجويد", h: "الحفظ" }[q.part];
    return `<div class="controls"><button class="btn" id="st-back">→ إنهاء</button><span class="small">السؤال ${arNum(SV.qi + 1)} من ${arNum(Z.qs.length)} · ${label} · ${esc(q.kind)}</span></div>
      <div class="meter"><i style="width:${100 * SV.qi / Z.qs.length}%"></i></div>
      <div class="card stquiz"><div class="stprompt">${q.prompt}</div>
        <div class="stopts">${q.opts.map((o, i) => `<button class="stopt${chosen != null ? (i === q.ans ? " right" : i === chosen ? " wrong" : "") : ""}" data-sto="${i}"${chosen != null ? " disabled" : ""}>${o}</button>`).join("")}</div>
        ${chosen != null ? `<div class="${chosen === q.ans ? "good-msg" : "err-msg"}">${chosen === q.ans ? "إجابة صحيحة ✓" : "الإجابة الصحيحة مظلّلة بالأخضر."}</div><div class="small">${q.exp}<span class="src">${esc(q.src)}</span></div>
          <div class="tools"><button class="btn primary" id="st-next">${SV.qi + 1 < Z.qs.length ? "السؤال التالي" : "النتيجة"}</button></div>` : ""}
      </div>`;
  }
  function resultHTML() {
    const Z = SV.quiz, { total, parts } = scoreOf(Z), S = Z.S;
    const bar = (l, v, w) => v == null ? "" : `<div class="strow"><span>${l} (${arNum(w)}٪)</span><div class="meter"><i style="width:${Math.round(100 * v)}%"></i></div><b>${arNum(Math.round(100 * v))}٪</b></div>`;
    const wrong = Z.qs.map((q, i) => ({ q, i })).filter(x => Z.ans[x.i] !== x.q.ans);
    return `<div class="card stres">
        <div class="stscore ${total >= 80 ? "hi" : total >= 50 ? "mid" : "lo"}">${arNum(total)}<span>/ ١٠٠</span></div>
        <div class="small">سورة ${esc(Q[S.s - 1].ar)} · الآيات ${arNum(S.a)}–${arNum(S.b)}${Z.rec == null ? " · النتيجة بدون التلاوة (أُعيد حسابها من ٧٠)" : ""}</div>
        ${bar("الفهم", parts.f, 40)}${bar("التجويد", parts.t, 20)}${bar("الحفظ", parts.h, 10)}${Z.rec != null ? bar("التلاوة", Z.rec / 100, 30) : ""}
        <div class="tools">${Z.rec == null ? `<button class="btn primary" id="st-rec">🎙 تسميع المقطع (٣٠٪)</button>` : ""}<button class="btn" id="st-again">إعادة الاختبار</button><button class="btn" id="st-learn">📖 مراجعة البطاقات</button><button class="btn ghost" id="st-back">اختيار مقطع آخر</button></div>
        ${Z.rec != null ? `<div class="small">التلاوة تقديرية من التصحيح الآلي.</div>` : ""}
      </div>
      ${wrong.length ? `<div class="card"><b>مراجعة الأخطاء</b><ul class="plist">${wrong.map(({ q }) => `<li><div class="stprompt sm">${q.prompt}</div><div class="good-msg">الصحيح: ${q.opts[q.ans]}</div><div class="small">${q.exp}<span class="src">${esc(q.src)}</span></div></li>`).join("")}</ul></div>` : `<div class="card good-msg">كل إجاباتك صحيحة. ما شاء الله!</div>`}`;
  }
  function saveAttempt() {
    const Z = SV.quiz, { total, parts } = scoreOf(Z), P = tdProg();
    const rec = { id: Z.id, s: Z.S.s, a: Z.S.a, b: Z.S.b, date: Z.date, score: total, parts, rec: Z.rec == null ? null : Z.rec };
    const i = P.attempts.findIndex(x => x.id === Z.id); if (i >= 0) P.attempts[i] = rec; else P.attempts.push(rec);
    P.attempts = P.attempts.slice(-200); store.set("td", P);
  }
  async function renderStudy() {
    const B = $("#st-body");
    if (SV.phase === "pick") B.innerHTML = studySelHTML();
    else if (SV.phase === "learn") { B.innerHTML = `<div class="loading">جارٍ تحميل البطاقات…</div>`; B.innerHTML = await learnHTML(); }
    else if (SV.phase === "quiz") B.innerHTML = quizHTML();
    else if (SV.phase === "result") B.innerHTML = resultHTML();
  }
  async function startQuiz() {
    const S = studyGet(); $("#st-body").innerHTML = `<div class="loading">جارٍ إعداد الأسئلة…</div>`;
    const qs = await buildQuiz(S);
    SV.quiz = { id: "q" + Date.now().toString(36), S, qs, ans: [], rec: null, date: Date.now() }; SV.qi = 0; SV.phase = "quiz"; renderStudy(); window.scrollTo(0, 0);
  }
  $("#st-body").addEventListener("click", async e => {
    const t = e.target.closest("button"); if (!t) return;
    const S = studyGet();
    if (t.id === "st-learn") { SV.phase = "learn"; renderStudy(); window.scrollTo(0, 0); return; }
    if (t.id === "st-quiz" || t.id === "st-again") { startQuiz(); return; }
    if (t.id === "st-back") { stopTfa(); stopNarration(); SV.phase = "pick"; renderStudy(); return; }
    if (t.id === "st-tfa") { const b = $("#st-tfabox"); if (b.innerHTML) { stopTfa(); b.innerHTML = ""; document.querySelectorAll(".tfatext").forEach(x => x.remove()); } else b.innerHTML = tfaBoxHTML(S); return; }
    if (t.id === "tfa-go") { startTfa(); return; }
    if (t.id === "tfa-next") { if (TFR) TFR.next(); return; }
    if (t.id === "tfa-stop") { stopAll(); stopTfa(); return; }
    if (t.id === "st-play") { stopTfa(); stopNarration(); play(S.s, S.a - 1, { continuous: true, reps: 1, until: S.b }); return; }
    if (t.dataset.stplay) { stopTfa(); stopNarration(); play(S.s, +t.dataset.stplay - 1, { reps: 1 }); return; }
    if (t.dataset.stOpen) { const [s, a, b] = t.dataset.stOpen.split(":").map(Number); store.set("study", { s, a, b }); SV.phase = "learn"; renderStudy(); return; }
    if (t.dataset.stdone) { const P = tdProg(), k = S.s + ":" + t.dataset.stdone; if (P.learned[k]) delete P.learned[k]; else P.learned[k] = 1; store.set("td", P); SV.phase = "learn"; renderStudy(); return; }
    if (t.dataset.stab) { const card = t.closest("[data-sa]"), a = +card.dataset.sa; SV.tab[a] = t.dataset.stab; card.querySelectorAll("[data-stab]").forEach(b => b.setAttribute("aria-selected", b === t)); const [T, TD] = await Promise.all([getTafsir(S.s), getTD(S.s)]); card.querySelector(".stbody").innerHTML = await studyBody(S.s, a, t.dataset.stab, T, TD); return; }
    if (t.dataset.sto != null && SV.quiz) { SV.quiz.ans[SV.qi] = +t.dataset.sto; renderStudy(); return; }
    if (t.id === "st-next") { if (SV.qi + 1 < SV.quiz.qs.length) { SV.qi++; renderStudy(); } else { SV.phase = "result"; saveAttempt(); renderStudy(); } window.scrollTo(0, 0); return; }
    if (t.id === "st-rec") { pendingStudy = { id: SV.quiz.id, s: S.s, a: S.a, b: S.b }; startTasmeeRange(S.s, S.a, S.b); return; }
  });
  $("#st-body").addEventListener("click", e => {
    const el = e.target.closest(".tj"); if (!el) return; const card = el.closest("[data-sa]"); if (!card) return;
    showTip(card.querySelector(".tj-tip"), el.dataset.r, studyGet().s, +card.dataset.sa);
  });
  $("#st-body").addEventListener("change", e => {
    const S = studyGet();
    if (e.target.id === "st-s") { S.s = +e.target.value; S.a = 1; S.b = Math.min(Q[S.s - 1].v.length, MAX_STUDY); }
    else if (e.target.id === "st-a") { const len = S.b - S.a; S.a = +e.target.value; S.b = Math.min(Q[S.s - 1].v.length, S.a + Math.max(0, len), S.a + MAX_STUDY - 1); }
    else if (e.target.id === "st-b") S.b = +e.target.value;
    else return;
    store.set("study", S); renderStudy();
  });
  // نتيجة التسميع تعود للاختبار
  function studyRecitationDone(s, a, b, auto) {
    if (!pendingStudy || pendingStudy.s !== s || pendingStudy.a !== a || pendingStudy.b !== b || !SV.quiz || SV.quiz.id !== pendingStudy.id) return false;
    if (!(auto && auto.locked)) return "fail"; // لم يُتعرَّف على التلاوة: لا تُحسب، ويمكن إعادة المحاولة
    let sc = 0;
    {
      let tot = 0; for (let k = a; k <= b; k++) tot += Q[s - 1].v[k - 1].split(" ").filter(Boolean).length;
      const bad = auto.mistakes.filter(m => m.cls !== "added_word").length, fine = auto.fine && auto.fine.issues ? auto.fine.issues.length : 0;
      sc = Math.max(0, Math.round(100 * (tot - bad) / tot) - 3 * fine);
    }
    SV.quiz.rec = sc; saveAttempt(); pendingStudy = null; return true;
  }

  /* ================= النسخة الاحتياطية ================= */
  function exportBackup() {
    const data = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("rattil:")) data[k] = localStorage.getItem(k); } } catch {}
    const blob = new Blob([JSON.stringify({ app: "rattil", v: 1, date: new Date().toISOString(), data })], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `rattil-backup-${today()}.json`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  async function importBackup(file) {
    try {
      const j = JSON.parse(await file.text()); if (!j || j.app !== "rattil" || !j.data || typeof j.data !== "object") throw 0;
      const E = Object.entries(j.data).filter(([k, v]) => k.startsWith("rattil:") && typeof v === "string");
      for (const [, v] of E) JSON.parse(v); // كل قيمة يجب أن تكون JSON صالحًا
      if (!E.length) throw 0;
      const old = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("rattil:")) old.push(k); }
      old.forEach(k => localStorage.removeItem(k));
      for (const [k, v] of E) localStorage.setItem(k, v);
      location.reload();
    } catch { const m = $("#bk-msg"); if (m) { m.textContent = "الملف غير صالح. يُرجى اختيار ملف نسخة احتياطية من «رتّل»."; m.className = "err-msg"; } }
  }

  /* ================= مشاركة التطبيق ================= */
  const APP_URL = "https://rehammokhtar.github.io/Rattil-/";
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600); }
  // المشاركة: نافذة فيها رمز QR والرابط، مع المشاركة المباشرة أو النسخ
  const SHARE_DATA = { title: "رتّل — تعلّم القرآن الكريم", text: "تطبيق مجاني لتعلّم القرآن: المصحف والتفسير، ١٤ قارئًا، تسميع بتصحيح آلي، تدبّر واختبار، وتلاوة مع التفسير الصوتي. وركن للأطفال فيه حفظ جزء عمّ وتبارك، وتفسير بالفيديو والصوت، وقصص القرآن والسيرة النبوية.", url: APP_URL };
  function closeShare() { const m = $("#share-sheet"); if (m) m.remove(); }
  $("#share-app").addEventListener("click", () => {
    closeShare();
    const m = document.createElement("div"); m.id = "share-sheet"; m.className = "sheet-bg";
    m.innerHTML = `<div class="sheet" role="dialog" aria-label="مشاركة التطبيق">
      <b>مشاركة «رتّل»</b>
      <img src="icons/qr.svg" alt="رمز QR لرابط التطبيق" class="qrimg" width="220" height="220">
      <div class="small">امسح الرمز بكاميرا الجوال لفتح التطبيق</div>
      <div class="qrlink" dir="ltr">${APP_URL}</div>
      <div class="tools">${navigator.share ? `<button class="btn primary" id="sh-share">↗ مشاركة</button>` : ""}<button class="btn${navigator.share ? "" : " primary"}" id="sh-copy">نسخ الرابط</button><a class="btn" href="icons/qr.png" download="rattil-qr.png">تنزيل رمز QR</a><button class="btn ghost" id="sh-close">إغلاق</button></div>
    </div>`;
    document.body.appendChild(m);
    m.addEventListener("click", async e => {
      if (e.target === m || e.target.id === "sh-close") { closeShare(); return; }
      if (e.target.id === "sh-share") { try { await navigator.share(SHARE_DATA); closeShare(); } catch (er) { if (!(er && er.name === "AbortError")) toast("تعذّرت المشاركة؛ يمكن نسخ الرابط."); } return; }
      if (e.target.id === "sh-copy") { try { await navigator.clipboard.writeText(APP_URL); toast("تم نسخ رابط التطبيق ✓"); } catch { toast(APP_URL); } }
    });
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeShare(); });
  /* ================= التنقل ================= */
  const VIEWS = ["mushaf", "tasmee", "study", "tajweed", "progress", "kids"];
  let lessonsDone = false;
  function route() {
    let v = location.hash.slice(1); if (!VIEWS.includes(v)) v = "mushaf";
    VIEWS.forEach(x => { $("#v-" + x).hidden = x !== v; });
    document.querySelectorAll("nav.tabs a").forEach(a => { if (a.getAttribute("href") === "#" + v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    syncButtons();
    $("#p-from").hidden = v !== "mushaf";
    if (v === "mushaf") renderMushaf();
    if (v === "tasmee") renderTasmee();
    if (v === "tasmee") { if (RV.open !== "local") RV.open = null; RV.open ? renderDetail() : renderReviews(); }
    if (v === "progress") renderProgress();
    if (v === "study") renderStudy();
    if (v === "kids") { kidsTasmee = false; renderKids(); }
    if (v !== "kids" && NARR) stopNarration();
    if (v === "mushaf") kidsTasmee = false;
    $("#t-kids").hidden = !(v === "tasmee" && kidsTasmee);
    if (v === "tajweed" && !lessonsDone) { lessonsDone = true; renderLessons(); }
  }
  window.addEventListener("hashchange", () => { route(); window.scrollTo(0, 0); });

  function init() {
    surahOptions($("#m-surah")); surahOptions($("#t-surah"));
    $("#m-surah").value = state.surah; $("#m-size").value = state.size;
    $("#m-meaning").setAttribute("aria-pressed", state.meaning);
    $("#m-words").setAttribute("aria-pressed", state.words);
    $("#m-words").addEventListener("click", e => { state.words = !state.words; store.set("words", state.words); e.currentTarget.setAttribute("aria-pressed", state.words); renderMushaf(); });
    $("#t-surah").value = state.tSurah; fillAyahSelect(); $("#t-ayah").value = state.tAyah; fillToSelect();
    $("#m-surah").addEventListener("change", e => { stopAll(); state.surah = +e.target.value; store.set("surah", state.surah); renderMushaf(); });
    $("#m-size").addEventListener("change", e => { state.size = e.target.value; store.set("size", state.size); $("#m-ayat").style.setProperty("--qsize", state.size); });
    $("#m-meaning").addEventListener("click", e => { state.meaning = !state.meaning; store.set("meaning", state.meaning); e.currentTarget.setAttribute("aria-pressed", state.meaning); renderMushaf(); });
    $("#m-tj").setAttribute("aria-pressed", state.tj); $("#t-tj").setAttribute("aria-pressed", state.tTj);
    $("#m-tj").addEventListener("click", e => { state.tj = !state.tj; store.set("tj", state.tj); e.currentTarget.setAttribute("aria-pressed", state.tj); renderMushaf(); });
    $("#t-tj").addEventListener("click", e => { state.tTj = !state.tTj; store.set("tTj", state.tTj); e.currentTarget.setAttribute("aria-pressed", state.tTj); renderTarget(null); });
    $("#t-target").addEventListener("click", e => { const el = e.target.closest(".tj"), w = e.target.closest(".w"); if (el && !$("#t-target").classList.contains("veiled")) showTip($("#t-tip"), el.dataset.r, state.tSurah, w ? +w.dataset.a : state.tAyah); });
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
