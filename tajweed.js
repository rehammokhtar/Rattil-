
/* محرّك اكتشاف أحكام التجويد على الرسم العثماني (نص QuranEnc) */
const TJ = (() => {
  const VOWELS = "َُِ";            // فتحة ضمة كسرة
  const TANWEEN = "ًࣰٌࣱٍࣲٖٗٞ";
  const SHADDA = "ّ", SUKUN = "ْۡ", MADDAH = "ٓ", DAGGER = "ٰ", SILENT = "۟";
  const IQLAB_MARK = "ۭۢ";
  const HAMZA = "ءأإؤئ";
  const HALQ = "ءأإؤئهعحغخ";
  const QALQALA = "قطبجد";
  const isMark = c => /[ؐ-ًؚ-ٰٟۖ-ۜ۟-۪ۤۧۨ-ۭ࣓-ࣿ]/.test(c);
  const isWaqf = c => /[ۖ-ۜ]/.test(c);

  function clusters(word) {
    const out = [];
    for (const ch of word) {
      const last = out[out.length - 1];
      if ((isMark(ch) || ch === "\u0640") && last) { last.t += ch; if (!isWaqf(ch) && ch !== "\u0640") last.m += ch; }
      else out.push({ b: ch, m: "", t: ch });
    }
    return out;
  }
  const has = (c, set) => [...c.m].some(x => set.includes(x));
  const vowelOf = c => (c.m.match(/[\u064E\u064F\u0650\u064B-\u064D\u08F0-\u08F2\u0656\u0657\u065E]/) || [""])[0];
  const isBare = c => !has(c, VOWELS + TANWEEN + SHADDA + SUKUN + DAGGER + MADDAH);
  const silent = c => c.m.includes(SILENT);

  // الحرف المنطوق التالي بعد الموضع (w,k) في الوصل
  function nextSpoken(W, w, k) {
    let i = w, j = k + 1, crossed = false;
    while (i < W.length) {
      const cl = W[i];
      for (; j < cl.length; j++) {
        const c = cl[j];
        if (silent(c)) continue;
        if (j === 0 && i > w && c.b === "ٱ") return { wasl: true };
        if (isBare(c) && "اىو".includes(c.b) && !(i > w && j === 0)) continue; // ألف بعد تنوين الفتح وحروف المد الساكنة
        return { c, w: i, k: j, crossed };
      }
      i++; j = 0; crossed = true;
    }
    return null;
  }
  const norm = s => s.replace(/[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿـ]/g, "").replace(/[ٱأإآ]/g, "ا");

  function analyze(text) {
    const words = text.split(" ").filter(Boolean);
    const W = words.map(clusters);
    const R = [];   // {w,k,rule}
    const add = (w, k, rule, w2, k2) => R.push({ w, k, rule, w2, k2 });
    const lastW = W.length - 1;
    for (let w = 0; w < W.length; w++) {
      const cl = W[w];
      for (let k = 0; k < cl.length; k++) {
        const c = cl[k];
        // النون والميم المشددتان
        if ((c.b === "ن" || c.b === "م") && c.m.includes(SHADDA)) { add(w, k, "ghunna"); continue; }
        const tanween = has(c, TANWEEN);
        const noonSakin = c.b === "ن" && (has(c, SUKUN) || isBare(c)) && !(w === 0 && cl.length === 1);
        if (noonSakin || tanween) {
          if (has(c, IQLAB_MARK)) { const n = nextSpoken(W, w, k); add(w, k, "iqlab", n && n.w, n && n.k); }
          else {
            const n = nextSpoken(W, w, k);
            if (n && !n.wasl) {
              const L = n.c.b;
              if (HALQ.includes(L)) add(w, k, "izhar", n.w, n.k);
              else if (L === "ب") add(w, k, "iqlab", n.w, n.k);
              else if ("ينمو".includes(L)) { if (n.crossed) add(w, k, "idgham_g", n.w, n.k); }
              else if ("لر".includes(L)) { if (n.crossed) add(w, k, "idgham_ng", n.w, n.k); }
              else if (/[ء-ي]/.test(L)) add(w, k, "ikhfa", n.w, n.k);
            }
          }
        }
        // الميم الساكنة
        if (c.b === "م" && (has(c, SUKUN) || isBare(c)) && !tanween) {
          const n = nextSpoken(W, w, k);
          if (n && !n.wasl) {
            if (n.c.b === "ب") add(w, k, "ikhfa_sh", n.w, n.k);
            else if (n.c.b === "م") add(w, k, "idgham_sh", n.w, n.k);
            else if ("وف".includes(n.c.b) && has(c, SUKUN)) add(w, k, "izhar_sh");
          }
        }
        // القلقلة
        if (QALQALA.includes(c.b) && has(c, SUKUN)) add(w, k, "qalqala");
        else if (QALQALA.includes(c.b) && w === lastW && k === cl.length - 1) add(w, k, "qalqala_k");
        // المدود بعلامة المد
        if (c.m.includes(MADDAH)) {
          let nx = null; for (let j = k + 1; j < cl.length; j++) { if (!silent(cl[j])) { nx = cl[j]; break; } }
          if (nx && (HAMZA.includes(nx.b))) add(w, k, "madd_muttasil");
          else if (nx && (has(nx, SHADDA) || has(nx, SUKUN))) add(w, k, "madd_lazim");
          else if (!nx) {
            const n2 = W[w + 1] && W[w + 1][0];
            if (n2 && HAMZA.includes(n2.b)) add(w, k, "madd_munfasil");
            else add(w, k, "madd_lazim");
          } else add(w, k, "madd_lazim");
        }
        // اللام الشمسية وإدغام اللام
        if (c.b === "ل" && isBare(c) && !silent(c) && cl[k + 1] && cl[k + 1].m.includes(SHADDA)) add(w, k, k > 0 && cl[k - 1].b === "ٱ" ? "shamsiyya" : "idgham_l");
        if (silent(c)) add(w, k, "silent");
      }
    }
    // المد العارض للسكون ومد اللين (عند الوقف على آخر الآية)
    const L = W[lastW];
    if (L && L.length >= 2) {
      const last = L[L.length - 1];
      let pi = L.length - 2; while (pi > 0 && silent(L[pi])) pi--;
      const p = L[pi], pp = L[pi - 1];
      if (!last.m.includes(MADDAH) && !p.m.includes(MADDAH)) {
        const v = pp ? vowelOf(pp) : "";
        const maddLetter = (isBare(p) && ((p.b === "ا" && v === "َ") || (p.b === "و" && v === "ُ") || (p.b === "ي" && v === "ِ") || p.b === "ى")) || "ۥۦ".includes(p.b) || last.m.includes(DAGGER) && false;
        if (maddLetter) add(lastW, pi, "madd_arid");
        else if (p.m.includes(DAGGER)) add(lastW, pi, "madd_arid");
        else if ("وي".includes(p.b) && has(p, SUKUN) && v === "َ") add(lastW, pi, "madd_leen");
      }
    }
    // لام لفظ الجلالة
    for (let w = 0; w < W.length; w++) {
      const s = norm(words[w]);
      const m = s.match(/^(و|ف|ب|ت|ل|ا|اف|افب)?(ا)?(لله|الله)(م)?$/);
      if (!m) continue;
      const cl = W[w];
      const lk = cl.findIndex(c => c.b === "ل" && c.m.includes(SHADDA)); if (lk < 0) continue;
      let before = "";
      for (let j = lk - 1; j >= 0; j--) { const v = vowelOf(cl[j]); if (v) { before = v; break; } }
      if (!before && cl[0].b === "ٱ") {
        if (w === 0) before = "َ";
        else { const P = W[w - 1]; for (let j = P.length - 1; j >= 0; j--) { const v = vowelOf(P[j]); if (v) { before = v; break; } if (has(P[j], SUKUN)) { before = "ِ"; break; } } }
      }
      add(w, lk, /[\u0650\u064D\u08F2\u0656]/.test(before) ? "tarqeeq_j" : "tafkheem_j");
    }
    return { words, W, R };
  }
  const INFO = {
    ghunna: ["غنة", "g", "النون أو الميم المشددة: غُنّي بمقدار حركتين."],
    izhar: ["إظهار حلقي", "z", "انطقي النون واضحة دون غنة؛ لأن بعدها حرفًا حلقيًا."],
    idgham_g: ["إدغام بغنة", "g", "أدخلي النون في الحرف التالي مع غنة حركتين."],
    idgham_ng: ["إدغام بلا غنة", "g", "أدخلي النون في اللام أو الراء دون غنة."],
    iqlab: ["إقلاب", "g", "اقلبي النون ميمًا مخفاة مع غنة قبل الباء."],
    ikhfa: ["إخفاء", "g", "انطقي النون بين الإظهار والإدغام مع غنة."],
    ikhfa_sh: ["إخفاء شفوي", "g", "أخفي الميم عند الباء مع غنة، دون إطباق الشفتين بقوة."],
    idgham_sh: ["إدغام شفوي", "g", "أدخلي الميم في الميم مع غنة."],
    izhar_sh: ["إظهار شفوي", "z", "أظهري الميم بوضوح، خاصة قبل الواو والفاء."],
    qalqala: ["قلقلة صغرى", "q", "حرف قلقلة ساكن: انطقيه بنبرة واضحة دون حركة."],
    qalqala_k: ["قلقلة كبرى (عند الوقف)", "q", "عند الوقف على هذا الحرف تكون القلقلة أوضح."],
    madd_muttasil: ["مد متصل", "m", "مُدّي ٤ أو ٥ حركات."],
    madd_munfasil: ["مد منفصل", "m", "مُدّي ٤ أو ٥ حركات."],
    madd_lazim: ["مد لازم", "M", "مُدّي ٦ حركات."],
    madd_arid: ["مد عارض للسكون", "m", "عند الوقف: ٢ أو ٤ أو ٦ حركات."],
    madd_leen: ["مد لين", "m", "عند الوقف: ٢ أو ٤ أو ٦ حركات."],
    shamsiyya: ["لام شمسية", "s", "لا تنطقي اللام، وشدّدي الحرف الذي بعدها."],
    idgham_l: ["إدغام اللام", "s", "لا تنطقي اللام، وأدخليها في الحرف المشدد بعدها."],
    silent: ["حرف لا يُنطق", "s", "هذا الحرف يُكتب ولا يُقرأ."],
    tafkheem_j: ["تفخيم لام الجلالة", "t", "فخّمي اللام لأن قبلها فتح أو ضم."],
    tarqeeq_j: ["ترقيق لام الجلالة", "z", "رقّقي اللام لأن قبلها كسر."]
  };
  return { analyze, INFO };
})();
