(function () {
  const t = (k, v) => (window.I18N && window.I18N.t) ? window.I18N.t(k, v) : k;
  const LANG = (window.I18N && window.I18N.getLang) ? window.I18N.getLang() : 'vi';
  function qtr(q) { return (window.QTR && window.QTR[LANG] && q) ? window.QTR[LANG][q.q] : null; }
  function pickExplain(q) {
    if (!q) return "";
    const tr = qtr(q); if (tr && tr.e) return tr.e;
    if (LANG === 'id' && q.explain_id) return q.explain_id;
    if (LANG === 'en' && q.explain_en) return q.explain_en;
    return q.explain || "";
  }
  function pickVi(q) {
    if (!q) return { text: "", translated: false };
    const tr = qtr(q); if (tr && tr.v) return { text: tr.v, translated: true };
    if (LANG === 'id' && q.vi_id) return { text: q.vi_id, translated: true };
    if (LANG === 'en' && q.vi_en) return { text: q.vi_en, translated: true };
    const fix = (window.QUESTION_VI_FIX || {})[q.q];
    return { text: fix || q.vi || "", translated: false };
  }
  function pickTip(q) {
    if (!q) return "";
    const tr = qtr(q); if (tr && tr.t) return tr.t;
    if (LANG === 'id' && q.tip_id) return q.tip_id;
    if (LANG === 'en' && q.tip_en) return q.tip_en;
    return q.tip || "";
  }
  if (['id','en','tl','my','ne','km','zh'].indexOf(LANG) >= 0 && !(window.QTR && window.QTR[LANG])) {
    const sc = document.createElement('script');
    sc.src = 'qtr-' + LANG + '.js';
    sc.onload = () => { try { if (typeof render === 'function') render(); } catch (e) {} };
    document.head.appendChild(sc);
  }
  const $ = (sel) => document.querySelector(sel);
  const params = new URLSearchParams(location.search);

  const setId = params.get("set");
  const practiceId = params.get("practice");
  // 📕 CHẾ ĐỘ SỔ CÂU SAI (exam.html?wrong=1): danh sách câu lấy từ exam_progress.wrong
  // sau khi tiến trình nạp xong (xem khối nạp tiến trình bên dưới) — không theo set/practice.
  const IS_DECK = params.get("wrong") === "1";
  // SỔ CÂU SAI TÁCH THEO NGÀNH (yêu cầu của anh 2026-12-06): trang chủ ngành nào
  // mở sổ với ?ind=tp (Thực phẩm) hoặc ?ind=xd (Xây dựng) thì buổi ôn CHỈ gồm
  // câu sai của ngành đó — trang nào ra trang đó, không lộn nhau. Thiếu ind
  // (link cũ) thì giữ hành vi cũ: gộp tất cả.
  const DECK_IND = params.get("ind") === "tp" ? "tp" : (params.get("ind") === "xd" ? "xd" : null);
  function deckKeyInIndustry(sk) {
    if (sk === 'set_mine') return true; // Bộ câu của tôi: không thuộc ngành nào — ôn ở cả hai trang
    if (!DECK_IND) return true;
    const isFood = sk.indexOf("practice_food_") === 0;
    return DECK_IND === "tp" ? isFood : !isFood;
  }
  // Giao diện SỔ CÂU SAI theo phương án B (thẻ gọn): mọi CSS riêng của buổi ôn
  // được scope dưới body.deck-mode trong exam.html — chế độ thi thường không đổi.
  if (IS_DECK) document.body.classList.add('deck-mode');
  // Giấy chibi: chỉ đề Xây dựng (body.paper do exam.html gắn); Thực phẩm giữ nguyên.
  const IS_PAPER = document.body.classList.contains('paper');
  const paperToggles = () => window.__paperToggles || { explain: true, translate: true };
  let DATA = [];

  // ================== HỖ TRỢ g1_ & g2_ ==================
  let normalizedPracticeId = practiceId;
  if (practiceId && (practiceId.startsWith("g1_") || practiceId.startsWith("g2_"))) {
    normalizedPracticeId = practiceId;
  }

  // ===== BỘ CÂU CỦA TÔI: câu học viên tự thêm, exam.html nạp từ Firestore
  // (users/{uid}/myQuestions) vào window.__MINE_QUESTIONS__ trước khi nạp
  // exam.js. Đăng ký thành bộ "mine" trong QUESTION_SETS để dùng chung mọi
  // luồng: làm bài (?set=mine), lưu tiến trình (set_mine) và Sổ câu sai
  // (resolveDeckItems tra bank theo khóa set_mine -> QUESTION_SETS['mine']).
  if (window.QUESTION_SETS && Array.isArray(window.__MINE_QUESTIONS__)) {
    window.QUESTION_SETS['mine'] = { questions: window.__MINE_QUESTIONS__ };
  }

  // ================== LẤY DỮ LIỆU ==================
  if (normalizedPracticeId && window.PRACTICE_SETS && window.PRACTICE_SETS[normalizedPracticeId]) {
    DATA = JSON.parse(JSON.stringify(window.PRACTICE_SETS[normalizedPracticeId]));
    window.questions = window.PRACTICE_SETS[normalizedPracticeId];
  }
  else if (setId && window.QUESTION_SETS && window.QUESTION_SETS[setId]) {
    DATA = JSON.parse(JSON.stringify(window.QUESTION_SETS[setId]));
    window.questions = window.QUESTION_SETS[setId];
  }
  else {
    DATA = [];
    window.questions = [];
  }

  const quizEl = $("#quiz");
  const resEl = $("#result");
  const submitBtn = $("#submitBtn");
  const redoBtn = $("#redoWrong");
  const timerEl = $("#timer");

  // ---------------- TIMER ----------------
  let timeLeft = 3600;
  const tick = () => {
    const m = Math.floor(timeLeft / 60);
    const s = timeLeft % 60;
    timerEl.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    if (timeLeft <= 0) { submitQuiz(); return; }
    timeLeft--;
    setTimeout(tick, 1000);
  };
  tick();

  // ---------------- SHUFFLE (Fisher-Yates) ----------------
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

// ================== KIỂM TRA CHẾ ĐỘ ĐẢO CÂU ==================
  // isShuffleActive được định nghĩa ở khối TẦNG NGƯỜI DÙNG bên dưới (sau khi biết tầng),
  // vì đảo câu chỉ dành cho Premium/Admin.
  let sourceQuestions = DATA.questions || DATA; // Chú ý: Đổi const thành let ở đây

  // ================== GIỚI HẠN THEO TẦNG NGƯỜI DÙNG ==================
  // Mọi đề đều mở cho tất cả, nhưng mỗi đề chỉ làm được FREE_LIMIT câu đầu nếu chưa Premium.
  // Chạm câu thứ FREE_LIMIT + 1 -> hiện "bức tường" theo tầng:
  // - guest (chưa đăng nhập): BẢNG ĐĂNG NHẬP (mời đăng nhập / đăng ký để học tiếp).
  // - free (đã đăng nhập): BẢNG NÂNG CẤP Premium.
  // - Premium / Admin (exam.html đã gộp admin vào cờ isPremium): không giới hạn, không đổi hành vi.
  // Tầng do exam.html / index.html ghi vào localStorage 'userTier'; thiếu thì suy ra:
  // isPremium=true -> 'premium', ngược lại -> 'guest' (người mới chưa từng đăng nhập).
  const FREE_LIMIT = 5;
  const storedTier = localStorage.getItem('userTier');
  const isPremiumUser = storedTier ? storedTier === 'premium' : (localStorage.getItem('isPremium') === 'true');
  const userTier = storedTier || (isPremiumUser ? 'premium' : 'guest');
  const isGuestUser = userTier === 'guest';
  const isFreeUser = !isPremiumUser; // cả guest lẫn free đều bị giới hạn FREE_LIMIT câu
  // Riêng SỔ CÂU SAI thì KHÔNG áp trần FREE_LIMIT: sổ chỉ chứa các câu người dùng
  // đã thực sự làm (với guest/free là trong 5 câu đầu của mỗi đề) nên ôn lại
  // không hề rò rỉ đáp án của câu chưa từng làm.
  // Bộ câu của tôi (?set=mine) cũng KHÔNG áp trần: đó là câu học viên tự thêm
  // của chính họ, không phải nội dung ngân hàng.
  const isCappedUser = isFreeUser && !IS_DECK && setId !== 'mine';

  function showUpgradeModal() {
    const modal = document.getElementById('premium-modal');
    if (modal) modal.style.display = 'flex';
  }

  function showLoginWall() {
    const modal = document.getElementById('login-wall-modal');
    if (modal) modal.style.display = 'flex';
  }

  // Chọn bức tường theo tầng người dùng
  function showLimitWall() {
    if (isGuestUser) showLoginWall();
    else showUpgradeModal();
  }

  // Đảo câu CHỈ dành cho Premium/Admin: khách & tài khoản free luôn làm bài theo
  // thứ tự gốc của ngân hàng, bất kể trạng thái công tắc đã lưu trên máy (user_shuffle).
  const isShuffleActive = isPremiumUser && localStorage.getItem('user_shuffle') === 'true';

  // ================== BUILD QUESTIONS ==================
  // Định danh ỔN ĐỊNH của câu hỏi trong ngân hàng (dùng để lưu/khôi phục tiến trình
  // và cho Sổ câu sai): ưu tiên field "id" của ngân hàng; câu nào thiếu id thì dùng
  // vị trí gốc trong bộ đề. Nhờ qid + oi (vị trí gốc của đáp án), khôi phục không
  // bao giờ tô nhầm đáp án sang câu khác — kể cả khi Premium bật đảo câu/đảo đáp án.
  function buildQ(q, bankIdx, noShuffle) {
    const correctIndex = q.answer;
    const qid = (q.id !== undefined && q.id !== null) ? ('id:' + q.id) : ('ix:' + bankIdx);

    let opts = q.options.map((t, i) => ({
      text: t,
      correct: i === correctIndex,
      oi: i
    }));

    if (isShuffleActive && !noShuffle) shuffle(opts);
    return { ...q, qid, bankIdx, options: opts };
  }
  let questions = sourceQuestions.map((q, bankIdx) => buildQ(q, bankIdx, false));

  if (isShuffleActive && !IS_DECK) shuffle(questions);

  let cur = 0;
  let user = new Array(questions.length).fill(null);

  // ================== LƯU TIẾN TRÌNH HỌC ==================
  // - Đã đăng nhập: Firestore users/{uid}.exam_progress (qua cầu nối window.__progressStore
  //   do exam.html cấp sau khi xác thực xong).
  // - Khách: cùng cấu trúc trong localStorage của máy (exam_progress_guest).
  // Cấu trúc: { sets: { <setKey>: { answers: {<qid>: <vị trí đáp án gốc>}, lastQid, lastPos,
  //               totalQ, bestScore, bestTotal, completed, updatedAt } },
  //             mockHistory: [ { at, score, total, mode } ] } — mới nhất trước, tối đa 20.
  // Đề ngẫu nhiên (randomExam / *_random): mỗi lần mở là một tổ hợp câu khác nhau nên
  // KHÔNG khôi phục giữa chừng — chỉ ghi điểm cao nhất + lịch sử thi thử khi nộp bài.
  const SET_KEY = IS_DECK ? 'wrong_deck' : (setId ? ('set_' + setId) : ('practice_' + (practiceId || '')));
  const IS_MOCK = setId === 'randomExam' || (!!practiceId && practiceId.endsWith('_random'));
  let PROG = { sets: {}, mockHistory: [], wrong: {} };
  let progRec = null;
  let progStore = null;
  let progressReady = false;
  let inRedo = false;
  let saveTimer = null;

  function normalizeProgress(raw) {
    const out = { sets: {}, mockHistory: [], wrong: {} };
    if (raw && typeof raw === 'object') {
      if (raw.sets && typeof raw.sets === 'object') out.sets = raw.sets;
      if (Array.isArray(raw.mockHistory)) out.mockHistory = raw.mockHistory;
      // Sổ câu sai sống CÙNG object exam_progress (không thêm field Firestore mới):
      // wrong: { <setKey>: { <qid>: { n: số lần sai, at: mốc sai gần nhất } } }
      if (raw.wrong && typeof raw.wrong === 'object') out.wrong = raw.wrong;
      // Từ vựng đã thuộc (trang tu-vung.html ghi cùng object): giữ lại khi chuẩn hóa,
      // tránh lần lưu tiến trình bài thi ghi đè mất vocabKnown.
      if (Array.isArray(raw.vocabKnown)) out.vocabKnown = raw.vocabKnown;
      // Giấy chibi: lịch sử lượt làm đề + hoạt động theo ngày (streak/hôm nay)
      if (Array.isArray(raw.history)) out.history = raw.history;
      if (raw.activity && typeof raw.activity === 'object') out.activity = raw.activity;
      // Hồ sơ cũ dạng khung {doboku: 0, kenchiku: 0} -> coi như chưa có tiến trình.
    }
    return out;
  }

  function ensureRec() {
    if (!PROG.sets[SET_KEY]) {
      PROG.sets[SET_KEY] = { answers: {}, lastQid: null, lastPos: 0, totalQ: questions.length, bestScore: null, bestTotal: null, completed: false, updatedAt: 0 };
    }
    progRec = PROG.sets[SET_KEY];
    return progRec;
  }

  function flushProgress() {
    if (!progStore) return;
    try {
      const r = progStore.save(JSON.parse(JSON.stringify(PROG)));
      if (r && r.catch) r.catch(() => {});
    } catch (e) {}
  }

  function saveProgress() {
    if (!progressReady || inRedo) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(flushProgress, 500);
  }

  function recordPosition() {
    if (!progressReady || IS_MOCK || IS_DECK || inRedo || !questions.length) return;
    const rec = ensureRec();
    rec.lastQid = questions[cur].qid;
    rec.lastPos = cur + 1;
    rec.totalQ = questions.length;
    rec.updatedAt = Date.now();
    saveProgress();
  }

  function paperDayKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function recordActivity() {
    if (!progressReady || IS_DECK) return;
    if (!PROG.activity || typeof PROG.activity !== 'object') PROG.activity = { days: {} };
    if (!PROG.activity.days) PROG.activity.days = {};
    const k = paperDayKey(new Date());
    PROG.activity.days[k] = (PROG.activity.days[k] || 0) + 1;
    // Giữ tối đa ~120 ngày gần nhất cho nhẹ hồ sơ
    const keys = Object.keys(PROG.activity.days).sort();
    while (keys.length > 120) delete PROG.activity.days[keys.shift()];
  }
  function paperSetMeta() {
    if (IS_MOCK) return { kind: 'mock', name: t('p_hist_mock') };
    if (practiceId) {
      const m = practiceId.match(/^g([123])_(\d+)$/);
      return { kind: 'practice', name: m ? (t('p_hist_practice') + ' · ' + t('p_practice_sub', { g: m[1] }) + ' · ' + t('p_set_name', { n: m[2] })) : t('p_hist_practice') };
    }
    if (setId === 'mine') return { kind: 'theory', name: t('p_mine_short') };
    return { kind: 'theory', name: t('p_hist_theory') + (setId ? ' · ' + t('p_set_name', { n: setId }) : '') };
  }
  function recordSubmit(correct, total) {
    if (!progressReady || inRedo || IS_DECK) return;
    const rec = ensureRec();
    if (rec.bestScore === null || rec.bestScore === undefined || correct > rec.bestScore) {
      rec.bestScore = correct;
      rec.bestTotal = total;
    }
    rec.completed = true;
    rec.answers = {};
    rec.lastQid = null;
    rec.updatedAt = Date.now();
    if (IS_MOCK) {
      PROG.mockHistory.unshift({ at: Date.now(), score: correct, total: total, mode: SET_KEY });
      if (PROG.mockHistory.length > 20) PROG.mockHistory.length = 20;
    }
    // Lịch sử luyện đề cho trang chủ giấy chibi (mọi đề, tối đa 50 lượt)
    if (!Array.isArray(PROG.history)) PROG.history = [];
    const meta = paperSetMeta();
    PROG.history.unshift({ at: Date.now(), kind: meta.kind, name: meta.name, score: correct, total: total, set: SET_KEY });
    if (PROG.history.length > 50) PROG.history.length = 50;
    if (saveTimer) clearTimeout(saveTimer);
    flushProgress();
  }

  // ================== SỔ ÔN CÂU SAI ==================
  // Deck nằm trong PROG.wrong: { <setKey nguồn>: { <qid>: { n, at } } }.
  // Mọi lần nộp bài đã chấm (đề thường / thực hành / thi thử / làm lại câu sai)
  // đều cập nhật sổ: trả lời SAI -> thêm câu vào sổ (n+1); riêng trong buổi ôn sổ,
  // trả lời ĐÚNG -> xóa câu khỏi sổ, sai -> ở lại (n+1).
  function deckAdd(sk, qid) {
    if (!PROG.wrong || typeof PROG.wrong !== 'object') PROG.wrong = {};
    if (!PROG.wrong[sk]) PROG.wrong[sk] = {};
    const prev = PROG.wrong[sk][qid];
    PROG.wrong[sk][qid] = { n: (prev && prev.n ? prev.n : 0) + 1, at: Date.now() };
  }

  function deckRemove(sk, qid) {
    if (PROG.wrong && PROG.wrong[sk]) {
      delete PROG.wrong[sk][qid];
      if (!Object.keys(PROG.wrong[sk]).length) delete PROG.wrong[sk];
    }
  }

  function deckHas(sk, qid) {
    return !!(PROG.wrong && PROG.wrong[sk] && PROG.wrong[sk][qid]);
  }

  function deckCount() {
    let n = 0;
    if (PROG.wrong) Object.keys(PROG.wrong).forEach(k => {
      if (IS_DECK && !deckKeyInIndustry(k)) return;
      n += Object.keys(PROG.wrong[k] || {}).length;
    });
    return n;
  }

  // Đề thi thử/ngẫu nhiên gộp câu từ nhiều bộ nguồn mà KHÔNG gắn thẻ nguồn.
  // Tìm lại nguồn của một câu bằng cách đối chiếu CHÍNH XÁC (nội dung câu + toàn bộ
  // đáp án + vị trí đáp án đúng) với các bộ nguồn; chỉ ghi sổ khi khớp DUY NHẤT
  // một câu nguồn (khớp 0 hoặc ≥2 -> bỏ qua, tránh ghi nhầm câu sang bộ khác).
  function resolveMockIdentity(q) {
    const regs = [];
    if (setId === 'randomExam') {
      Object.keys(window.QUESTION_SETS || {}).forEach(k => {
        if (k !== 'randomExam') regs.push({ reg: window.QUESTION_SETS[k], key: 'set_' + k });
      });
    } else if (practiceId) {
      const g = practiceId.split('_')[0]; // g1 / g2
      Object.keys(window.PRACTICE_SETS || {}).forEach(k => {
        if (k.startsWith(g + '_') && !k.endsWith('_random')) regs.push({ reg: window.PRACTICE_SETS[k], key: 'practice_' + k });
      });
    }
    const correctOi = (q.options.find(o => o.correct) || {}).oi;
    let found = null, count = 0;
    regs.forEach(({ reg, key }) => {
      const arr = (reg && (reg.questions || reg)) || [];
      arr.forEach((sq, idx) => {
        if (!sq || sq.q !== q.q) return;
        if (!Array.isArray(sq.options) || sq.options.length !== q.options.length) return;
        if (sq.answer !== correctOi) return;
        let ok = true;
        for (let i = 0; i < sq.options.length; i++) {
          const o = q.options.find(x => x.oi === i);
          if (!o || o.text !== sq.options[i]) { ok = false; break; }
        }
        if (!ok) return;
        count++;
        found = { setKey: key, qid: (sq.id !== undefined && sq.id !== null) ? ('id:' + sq.id) : ('ix:' + idx) };
      });
    });
    return count === 1 ? found : null;
  }

  // Định danh sổ của một câu trong lần nộp bài hiện tại:
  // - buổi ôn sổ: câu mang sẵn nguồn của nó (__deckSet/__deckQid gắn lúc dựng đề ôn);
  // - đề thi thử: truy nguồn bằng resolveMockIdentity (có thể null -> bỏ qua);
  // - đề thường/thực hành: chính SET_KEY + qid của câu.
  function deckIdentityOf(q) {
    if (IS_DECK) return (q.__deckSet && q.__deckQid) ? { setKey: q.__deckSet, qid: q.__deckQid } : null;
    if (IS_MOCK) return resolveMockIdentity(q);
    return { setKey: SET_KEY, qid: q.qid };
  }

  // Dựng danh sách câu ôn từ sổ: tra ngược setKey + qid về đúng câu trong ngân hàng.
  // Câu nào không còn tra được (dữ liệu ngân hàng đã đổi) thì bỏ qua — buổi ôn
  // CHỈ hiển thị đúng các câu có trong sổ, không bao giờ hiện câu ngoài sổ.
  function resolveDeckItems() {
    const items = [];
    const wrong = (PROG && PROG.wrong) || {};
    Object.keys(wrong).forEach(sk => {
      if (!deckKeyInIndustry(sk)) return;
      let bank = null;
      if (sk.startsWith('set_')) bank = (window.QUESTION_SETS || {})[sk.slice(4)];
      else if (sk.startsWith('practice_')) bank = (window.PRACTICE_SETS || {})[sk.slice(9)];
      const arr = bank ? (bank.questions || bank) : null;
      if (!arr) return;
      Object.keys(wrong[sk] || {}).forEach(qid => {
        let bankIdx = -1;
        if (qid.startsWith('id:')) {
          const idv = qid.slice(3);
          bankIdx = arr.findIndex(x => x && x.id !== undefined && x.id !== null && String(x.id) === idv);
        } else if (qid.startsWith('ix:')) {
          bankIdx = parseInt(qid.slice(3), 10);
          if (!(bankIdx >= 0 && bankIdx < arr.length)) bankIdx = -1;
        }
        if (bankIdx >= 0 && arr[bankIdx]) {
          items.push({ q: arr[bankIdx], bankIdx, setKey: sk, qid, at: (wrong[sk][qid] && wrong[sk][qid].at) || 0, n: (wrong[sk][qid] && wrong[sk][qid].n) || 1 });
        }
      });
    });
    items.sort((a, b) => a.at - b.at); // câu sai lâu nhất ôn trước
    return items;
  }

  // ===== ĐẦU BUỔI ÔN (phương án B): thanh tiến độ mảnh + "Câu X/Y câu cần ôn"
  // + thẻ "Đã sai N lần" của câu hiện tại — thay cho banner nâu cũ. =====
  function ensureDeckHead() {
    const main = document.querySelector('main.container');
    if (!main) return null;
    let head = document.getElementById('deck-head');
    if (!head) {
      head = document.createElement('div');
      head.id = 'deck-head';
      head.innerHTML = `
        <div class="deck-head-row">
          <div class="deck-head-label"></div>
          <span class="deck-wrong-tag" style="display:none"></span>
        </div>
        <div class="deck-progress"><div class="deck-progress-fill"></div></div>`;
      main.insertBefore(head, main.firstChild);
    }
    return head;
  }

  function updateDeckHead() {
    if (!IS_DECK || !questions.length) return;
    const head = ensureDeckHead();
    if (!head) return;
    head.style.display = '';
    head.querySelector('.deck-head-label').innerHTML =
      `<b>${t('deck_head_q', { a: cur + 1 })}</b> <span>${t('deck_head_total', { b: questions.length })}</span>`;
    const tag = head.querySelector('.deck-wrong-tag');
    const n = questions[cur] && questions[cur].__deckN;
    if (n) { tag.textContent = t('deck_wrong_times', { n }); tag.style.display = ''; }
    else tag.style.display = 'none';
    head.querySelector('.deck-progress-fill').style.width = ((cur + 1) / questions.length * 100) + '%';
  }

  // Thẻ GIẢI THÍCH riêng (phương án B): nằm NGOÀI thẻ câu hỏi, ngay dưới #quiz.
  // Vẫn mang id "explainBox" + class "explain-box" để dùng chung logic hiện/ẩn
  // và chuyển furigana với chế độ thường.
  function ensureDeckExplain() {
    let el = document.getElementById('explainBox');
    if (!el) {
      el = document.createElement('div');
      el.id = 'explainBox';
      el.className = 'card explain-box deck-explain';
      el.style.display = 'none';
      quizEl.after(el);
    }
    return el;
  }

  // Tách phần "Từ vựng:" đang nằm cuối field explain thành danh sách riêng để
  // trình bày dạng bảng 2 cột (thuật ngữ — nghĩa) trong thẻ giải thích.
  function splitVocab(explain) {
    if (!explain) return { main: explain || "", vocab: null };
    const lines = String(explain).split('\n');
    const idx = lines.findIndex(l => /^(Từ vựng|Kosakata|Vocabulary|Bokabularyo|ဝေါဟာရ|शब्दावली|វាក្យសព្ទ|词汇)\s*:/.test(l.trim()));
    if (idx < 0) return { main: explain, vocab: null };
    const main = lines.slice(0, idx).join('\n').trim();
    const vocabLines = lines.slice(idx + 1).map(s => s.trim()).filter(Boolean);
    const rest = lines[idx].trim().replace(/^(Từ vựng|Kosakata|Vocabulary|Bokabularyo|ဝေါဟာရ|शब्दावली|វាក្យសព្ទ|词汇)\s*:\s*/, '');
    if (rest && rest !== lines[idx].trim()) vocabLines.unshift(rest);
    return { main, vocab: vocabLines.length ? vocabLines : null };
  }

  function vocabRowHTML(line) {
    const m = line.match(/^(.+?)[:：]\s*(.+)$/);
    if (!m) return `<div class="deck-vocab-row"><div class="deck-vocab-term">${line}</div><div></div></div>`;
    return `<div class="deck-vocab-row"><div class="deck-vocab-term">${m[1].trim()}</div><div class="deck-vocab-mean">${m[2].trim()}</div></div>`;
  }

  // Khối dịch + giải thích + từ vựng + mẹo nhớ dùng cho thẻ giải thích của buổi ôn
  // và từng thẻ kết quả câu sai (cùng một ngôn ngữ trình bày của phương án B).
  function explainBlockHTML(q) {
    const viPick = pickVi(q);
    const tipText = pickTip(q);
    const parts = splitVocab(pickExplain(q));
    return `
      ${viPick.text ? `<div class="deck-tr-line">${viPick.translated ? t("label_translate_plain") : t("label_translate")} ${viPick.text}</div>` : ""}
      ${parts.main ? `<div class="deck-ex-text">${parts.main.replace(/\n/g, '<br>')}</div>` : ""}
      ${parts.vocab ? `<div class="deck-vocab">${parts.vocab.map(vocabRowHTML).join("")}</div>` : ""}
      ${tipText ? `<div class="tip">${tipText}</div>` : ""}
    `;
  }

  function initDeck() {
    const items = resolveDeckItems();
    questions = items.map(it => {
      const bq = buildQ(it.q, it.bankIdx, true); // buổi ôn giữ nguyên thứ tự đáp án gốc
      bq.__deckSet = it.setKey;
      bq.__deckQid = it.qid;
      bq.__deckN = it.n || 1; // số lần đã sai — hiện ở thẻ "Đã sai N lần" trên đầu buổi ôn
      return bq;
    });
    user = new Array(questions.length).fill(null);
    cur = 0;
    ensureDeckHead();
    render();
  }

  function showResumeNotice() {
    const main = document.querySelector('main.container');
    if (!main || document.getElementById('resume-notice')) return;
    const div = document.createElement('div');
    div.id = 'resume-notice';
    div.textContent = t('progress_resumed');
    div.style.cssText = 'background:#FBF0DA;border:1.5px solid #C9A24B;color:#2A2118;padding:10px 14px;border-radius:10px;margin-bottom:12px;font-size:14px;font-weight:600;text-align:center;';
    main.insertBefore(div, main.firstChild);
    setTimeout(() => { div.style.transition = 'opacity .5s'; div.style.opacity = '0'; setTimeout(() => div.remove(), 550); }, 4500);
  }

  function applyRestore() {
    if (IS_MOCK || !progRec || !progRec.answers) return;
    // Người dùng đã kịp trả lời trong lúc chờ nạp tiến trình -> tôn trọng phiên hiện tại.
    if (user.some(u => u !== null)) return;
    const answers = progRec.answers;
    let applied = 0;
    questions.forEach((q, pos) => {
      if (!Object.prototype.hasOwnProperty.call(answers, q.qid)) return;
      // Free/khách: chỉ khôi phục trong FREE_LIMIT câu đầu — đáp án của các câu sau
      // (vd còn sót từ thời Premium) không được hiển thị.
      if (isCappedUser && pos >= FREE_LIMIT) return;
      const j = q.options.findIndex(o => o.oi === answers[q.qid]);
      if (j >= 0) { user[pos] = j; applied++; }
    });
    if (!applied) return;
    let target = -1;
    if (progRec.lastQid) target = questions.findIndex(q => q.qid === progRec.lastQid);
    if (target < 0) {
      const firstBlank = user.findIndex(u => u === null);
      target = firstBlank >= 0 ? firstBlank : questions.length - 1;
    }
    if (isCappedUser && target >= FREE_LIMIT) target = FREE_LIMIT - 1;
    cur = Math.max(0, target);
    showResumeNotice();
    render();
  }

  if (!window.__progressStore) {
    // exam.js (script thường) chạy TRƯỚC module xác thực của exam.html (module bị defer),
    // nên tự tạo promise chờ ở đây; module sẽ resolve nó qua window.__resolveProgressStore.
    window.__progressStore = new Promise((resolve) => { window.__resolveProgressStore = resolve; });
  }
  if (window.__progressStore) {
    window.__progressStore.then(async (store) => {
      if (!store) return;
      progStore = store;
      try { PROG = normalizeProgress(await store.load()); }
      catch (e) { PROG = { sets: {}, mockHistory: [], wrong: {} }; }
      progRec = PROG.sets[SET_KEY] || null;
      progressReady = true;
      if (IS_DECK) initDeck();
      else applyRestore();
    }).catch(() => {});
  }

  // ================== FURIGANA ==================
  function convertFurigana(text) {
    if (!text) return text;
    return text.replace(
      /([一-龯々〆ヶ][一-龯々〆ヶぁ-んァ-ヶー]*)\s*[（(]([ぁ-んァ-ヶー]+)[）)]/g,
      (m, kanji, kana) => `<ruby>${kanji}<rt>${kana}</rt></ruby>`
    );
  }

  function applyFuriganaToPage() {
    // Công tắc furigana trong Cài đặt (mặc định BẬT theo quy tắc của anh)
    try { if (localStorage.getItem('tk_tgl_furigana') === 'false') return; } catch (e) {}
    document.querySelectorAll(".q-text, .opt, .answer-line, .explain-box, #explainBox, .p-explain").forEach(el => {
      el.innerHTML = convertFurigana(el.innerHTML);
    });
  }


  // ================== VIDEO GIẢI THÍCH (Cloudflare R2) ==================
  // window.QUESTION_VIDEOS (video-map.js): khóa "<setKey>|<bank id>" -> Drive file ID.
  // Lý thuyết bộ 1-6 + thực hành 3 nhóm có video (2026-12-17). Định danh câu lấy
  // qua deckIdentityOf (dùng chung đề thường / sổ câu sai / đề ngẫu nhiên).
  // Trang thi thử Prometric là file riêng, không nhúng.
  function videoEmbedHTML(q) {
    if (!window.QUESTION_VIDEOS) return "";
    let ident = null;
    try { ident = deckIdentityOf(q); } catch (e) { ident = null; }
    if (!ident || !ident.qid) return "";
    // id:<bank id> -> "<bank id>" (lý thuyết); ix:<vị trí trong bộ> -> "ix<vị trí>"
    // (thực hành g1/g2 không có id, g3 id trùng giữa các bộ nên dùng vị trí).
    const suffixes = [];
    if (ident.qid.indexOf("id:") === 0) suffixes.push(ident.qid.slice(3));
    if (ident.qid.indexOf("ix:") === 0) suffixes.push("ix" + ident.qid.slice(3));
    // bankIdx chỉ đúng bộ nguồn khi làm đề thường/sổ câu sai; đề ngẫu nhiên
    // bankIdx là vị trí trong đề trộn nên không dùng (tránh dính video câu khác).
    if (typeof q.bankIdx === "number" && (IS_DECK || ident.setKey === SET_KEY)) suffixes.push("ix" + q.bankIdx);
    let vid = null;
    for (const suf of suffixes) { vid = window.QUESTION_VIDEOS[ident.setKey + "|" + suf]; if (vid) break; }
    if (!vid) return "";
    // Nút gọn "Xem video giải thích" ở đầu câu hỏi (cho gọn trang):
    // bấm vào mở LỚP PHỦ phát video toàn màn hình ngay trong trang/app
    // (thẻ <video> gốc trong #vid-overlay của exam.html, file trên
    // Cloudflare R2) — không mở tab ngoài, không thoát app. Bản Drive cũ
    // có nút phát/tua to giữa màn hình che chữ trong video nên đã bỏ.
    return '<button type="button" class="q-video-btn" data-vid="' + vid + '">&#9654; Xem video giải thích</button>';
  }

  // Trình phát video toàn màn hình trong trang: mở lớp phủ + nạp file
  // MP4 trên Cloudflare R2 vào thẻ <video> gốc; đóng bằng nút ✕ (tạm
  // dừng + gỡ src để dừng phát hẳn). Khóa trong video-map.js vẫn là ID
  // Drive cũ — trên R2 tên file là "<ID>.mp4" nên dùng lại nguyên vẹn.
  const R2_VIDEO_BASE = "https://pub-0607caf5edbd46e886725b0de2195f0f.r2.dev";
  function openVideoOverlay(vid) {
    const ov = document.getElementById("vid-overlay");
    const pl = document.getElementById("vid-player");
    if (!ov || !pl) { window.open(R2_VIDEO_BASE + "/" + vid + ".mp4", "_blank"); return; }
    pl.src = R2_VIDEO_BASE + "/" + vid + ".mp4";
    ov.classList.add("open");
    ov.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    try { const pr = pl.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
  }
  function closeVideoOverlay() {
    const ov = document.getElementById("vid-overlay");
    const pl = document.getElementById("vid-player");
    if (pl) { try { pl.pause(); } catch (e) {} pl.removeAttribute("src"); try { pl.load(); } catch (e) {} }
    if (ov) { ov.classList.remove("open"); ov.setAttribute("aria-hidden", "true"); }
    document.body.style.overflow = "";
  }
  document.addEventListener("click", (e) => {
    const btn = (e.target && e.target.closest) ? e.target.closest(".q-video-btn[data-vid]") : null;
    if (btn) { e.preventDefault(); openVideoOverlay(btn.getAttribute("data-vid")); return; }
    if (e.target && e.target.id === "vid-close") closeVideoOverlay();
  });

  // Nghĩa Việt cạnh đáp án (công tắc Dịch): ngân hàng chưa có field dịch riêng
  // cho từng đáp án nên lấy từ phần "Từ vựng:" của chính câu đó — khớp nguyên
  // đáp án thì hiện nghĩa đầy đủ, khớp một thuật ngữ trong đáp án thì hiện
  // nghĩa của thuật ngữ đó.
  function stripForGloss(txt) {
    return String(txt || '').replace(/^\s*[1-4]\s*[．、)]\s*/, '').replace(/^\s*[1-4]\.(?!\d)\s*/, '')
      .replace(/[（(][^）)]*[）)]/g, '').replace(/\s+/g, '').trim();
  }
  function answerGloss(q, opText) {
    // Dữ liệu dịch từng đáp án (answer-vi.js) — đủ 100% đáp án; phần Từ vựng
    // chỉ còn là dự phòng cho câu học viên tự thêm (Bộ câu của tôi).
    const direct = LANG === 'vi' ? (window.ANSWER_VI || {})[stripForGloss(opText)] : null;
    if (direct) return direct;
    const parts = splitVocab(pickExplain(q));
    if (!parts.vocab) return "";
    const vocab = {};
    parts.vocab.forEach(line => {
      const m = line.match(/^(.+?)[:：]\s*(.+)$/);
      if (m) vocab[stripForGloss(m[1])] = m[2].trim();
    });
    const so = stripForGloss(opText);
    if (vocab[so]) return vocab[so];
    const keys = Object.keys(vocab).filter(k => k.length >= 2 && so.indexOf(k) >= 0)
      .sort((a, b) => b.length - a.length);
    return keys.length ? vocab[keys[0]] : "";
  }
  function paperExplainHTML(q) {
    const tipText = pickTip(q);
    const parts = splitVocab(pickExplain(q));
    return `<div class="p-explain">
      ${parts.main ? `<div class="p-explain-main"><b>${t("label_explain")}</b> ${parts.main.replace(/\n/g, '<br>')}</div>` : ""}
      ${parts.vocab ? `<div class="p-explain-vocab"><b>📚 ${t("label_vocab")}</b><div class="deck-vocab">${parts.vocab.map(vocabRowHTML).join("")}</div></div>` : ""}
      ${tipText ? `<div class="tip">${tipText}</div>` : ""}
    </div>`;
  }

  // ================== RENDER ================
  function render() {
    if (!questions.length) {
      // Buổi ôn sổ mà sổ trống (hoặc chưa nạp xong tiến trình): hiện thông báo riêng.
      // Bộ câu của tôi trống: phân biệt khách (cần đăng nhập) với học viên chưa thêm câu.
      if (IS_DECK) {
        quizEl.innerHTML = "<p style='text-align:center;font-size:16px;line-height:1.7;'>" + t("deck_empty") + "</p>";
      } else if (setId === 'mine') {
        quizEl.innerHTML = "<p style='text-align:center;font-size:16px;line-height:1.7;'>"
          + (Array.isArray(window.__MINE_QUESTIONS__) ? t("mine_empty") : t("mine_login_needed")) + "</p>";
      } else {
        quizEl.innerHTML = "<p>" + t("no_data") + "</p>";
      }
      return;
    }

    // Chốt an toàn: tài khoản free không bao giờ hiển thị câu quá FREE_LIMIT
    // (buổi ôn sổ câu sai được miễn trần này — xem isCappedUser)
    if (isCappedUser && cur >= FREE_LIMIT) cur = FREE_LIMIT - 1;

    const q = questions[cur];
    const hasAnswered = user[cur] !== null;
    const viPick = pickVi(q);
    const tipText = pickTip(q);

    // Buổi ôn (phương án B): đáp án có số thứ tự, dấu đúng/sai dạng chữ mảnh
    // (✓ Đúng / ✗ Bạn chọn) thay cho emoji; chế độ thường giữ nguyên ✅/❌.
    const optionsHTML = q.options.map((op,i)=>{
      let cls="opt", mark="";
      if(hasAnswered){
        if(op.correct){ cls+=" correct"; mark = IS_DECK ? ("✓ " + t("deck_mark_correct")) : "✅"; }
        else if(user[cur]===i){ cls+=" incorrect"; mark = IS_DECK ? ("✗ " + t("deck_mark_yours")) : "❌"; }
      }
      const num = IS_DECK ? `<span class="opt-num">${i+1}.</span> ` : "";
      // Vài câu trong ngân hàng đã có sẵn số "1." ở đầu đáp án — buổi ôn tự đánh số
      // nên gỡ tiền tố số cũ để không hiện trùng "1. 1.".
      const opText = (IS_DECK || IS_PAPER) ? String(op.text).replace(/^\s*\d+\s*[.．、)]\s*/, '') : op.text;
      if (IS_PAPER && !IS_DECK) {
        const gloss = paperToggles().translate ? answerGloss(q, op.text) : "";
        const letter = "ABCD"[i] || (i + 1);
        return `<div class="${cls}" data-idx="${i}"><span class="p-opt-letter">${letter}</span><span class="p-opt-body">${opText}${gloss ? `<span class="p-opt-vi"> · ${gloss}</span>` : ""}</span><span class="mark">${mark}</span></div>`;
      }
      return `<div class="${cls}" data-idx="${i}">${num}${opText} <span class="mark">${mark}</span></div>`;
    }).join("");

    const html = (IS_PAPER && !IS_DECK) ? `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap">
        <div class="q-index">📌 ${t("q_index", {a: cur+1, b: questions.length})}</div>
        ${videoEmbedHTML(q)}
      </div>
      <div class="p-q-card">
        <div class="q-text">${q.q}</div>
        ${q.hira ? `<div class="hira">${q.hira}</div>` : ""}
        ${q.img ? `<div class="q-img"><img src="${q.img}" style="max-width:100%;border:1px solid #ccc;border-radius:8px;margin:8px 0;"></div>`: ""}
        ${paperToggles().translate && viPick.text ? `<div class="p-q-vi">🌐 ${viPick.text}</div>` : ""}
      </div>
      <div class="options">${optionsHTML}</div>
      <div class="nav">
        <button class="btn" id="backBtn" ${cur===0?"disabled":""}>${t("btn_back")}</button>
        <button class="btn" id="nextBtn" ${cur===questions.length-1?"disabled":""}>${t("btn_next")}</button>
      </div>
      <div id="explainBox" class="explain-box" style="display:${hasAnswered && paperToggles().explain ? "block" : "none"};">
        ${paperExplainHTML(q)}
      </div>
    ` : IS_DECK ? `
      ${videoEmbedHTML(q)}
      <div class="q-text">${q.q}</div>
      ${q.hira ? `<div class="hira">${q.hira}</div>` : ""}
      ${q.img ? `<div class="q-img"><img src="${q.img}" style="max-width:100%;border:1px solid #ccc;border-radius:8px;margin:8px 0;"></div>`: ""}
      <div class="options">${optionsHTML}</div>
      <div class="nav">
        <button class="btn" id="backBtn" ${cur===0?"disabled":""}>${t("btn_back")}</button>
        <button class="btn" id="nextBtn" ${cur===questions.length-1?"disabled":""}>${t("btn_next")}</button>
      </div>
    ` : `
      ${videoEmbedHTML(q)}
      <div class="q-head"><div class="q-index">${t("q_index", {a: cur+1, b: questions.length})}</div></div>
      <div class="q-text">${q.q}</div>
      ${q.hira ? `<div class="hira">${q.hira}</div>` : ""}
      ${q.img ? `<div class="q-img"><img src="${q.img}" style="max-width:100%;border:1px solid #ccc;border-radius:8px;margin:8px 0;"></div>`: ""}
      <div class="options">${optionsHTML}</div>
      <div class="nav">
        <button class="btn" id="backBtn" ${cur===0?"disabled":""}>${t("btn_back")}</button>
        <button class="btn" id="explainBtn">${t("btn_explain")}</button>
        <button class="btn" id="nextBtn" ${cur===questions.length-1?"disabled":""}>${t("btn_next")}</button>
      </div>
      <div id="explainBox" class="explain-box" style="display:${hasAnswered?"block":"none"};">
        ${viPick.text ? `<div><b>${viPick.translated ? t("label_translate_plain") : t("label_translate")}</b> ${viPick.text}</div>` : ""}
       ${pickExplain(q) ? `<div><b>${t("label_explain")}</b> ${pickExplain(q).replace(/\n/g, '<br>')}</div>` : ""}
        ${tipText ? `<div class="tip">${tipText}</div>` : ""}
      </div>
    `;

    quizEl.innerHTML = html;
    if (IS_DECK) {
      updateDeckHead();
      // Thẻ giải thích riêng dưới thẻ câu hỏi — chỉ hiện sau khi đã trả lời.
      const exCard = ensureDeckExplain();
      exCard.innerHTML = `<div class="deck-explain-title">${t("deck_explain_title")}</div>` + explainBlockHTML(q);
      exCard.style.display = hasAnswered ? "block" : "none";
    }
    applyFuriganaToPage();

    quizEl.querySelectorAll(".opt").forEach(el => {
      el.addEventListener("click", () => {
        if (user[cur] !== null) return;
        const idx = parseInt(el.dataset.idx);
        user[cur] = idx;
        // Lưu tiến trình: ghi đáp án theo qid + vị trí đáp án gốc (oi)
        if (progressReady && !IS_MOCK && !IS_DECK && !inRedo) {
          const rec = ensureRec();
          rec.answers[questions[cur].qid] = questions[cur].options[idx].oi;
          rec.lastQid = questions[cur].qid;
          rec.lastPos = cur + 1;
          rec.totalQ = questions.length;
          rec.updatedAt = Date.now();
          saveProgress();
        }
        quizEl.querySelectorAll(".opt").forEach((optEl, j) => {
          const mark = optEl.querySelector(".mark");
          if (questions[cur].options[j].correct) {
            optEl.classList.add("correct");
            mark.textContent = IS_DECK ? ("✓ " + t("deck_mark_correct")) : "✅";
          } else if (j === idx) {
            optEl.classList.add("incorrect");
            mark.textContent = IS_DECK ? ("✗ " + t("deck_mark_yours")) : "❌";
          }
          optEl.style.pointerEvents = "none";
        });
        recordActivity();
        if (IS_PAPER && questions[cur].options[idx].correct && window.Paper) Paper.confetti();
        const eb = $("#explainBox");
        if (eb) eb.style.display = (IS_PAPER && !paperToggles().explain) ? "none" : "block";
        applyFuriganaToPage();
      });
    });

    $("#backBtn").onclick = () => { if (cur > 0) { cur--; recordPosition(); render(); } };

    // Nút Tiếp theo
    $("#nextBtn").onclick = () => {
      if (user[cur] === null) return;
      // Chưa Premium (guest/free): bấm qua câu thứ FREE_LIMIT + 1 -> hiện bức tường theo tầng
      // (khách: bảng đăng nhập; free: bảng nâng cấp), đứng yên ở câu cuối miễn phí
      if (isCappedUser && cur + 1 >= FREE_LIMIT) { showLimitWall(); return; }
      if (cur < questions.length - 1) {
        cur++;
        recordPosition();
        render();
      }
    };

    // Thanh tiến độ vàng trên đầu trang (giấy chibi)
    const pf = document.getElementById('p-exam-progress-fill');
    if (pf && questions.length) pf.style.width = Math.round((cur + 1) / questions.length * 100) + '%';
    window.__paperRerender = render;

    // Buổi ôn không có nút Giải thích riêng (thẻ giải thích tự hiện sau khi trả lời)
    const explainBtn = $("#explainBtn");
    if (explainBtn) {
      explainBtn.onclick = () => {
        const box = $("#explainBox");
        box.style.display = (box.style.display === "none") ? "block" : "none";
        applyFuriganaToPage();
      };
    }
  }

  render();
  submitBtn.onclick = submitQuiz;

  function submitQuiz() {
    if (IS_DECK && !questions.length) return; // sổ trống: không có gì để nộp
    // Chặn rò rỉ khi xem lại: tài khoản free chỉ được chấm & xem đáp án/giải thích
    // của FREE_LIMIT câu đầu — các câu sau không xuất hiện ở màn hình kết quả.
    // (Buổi ôn sổ câu sai miễn trần: scope = toàn bộ câu trong sổ.)
    const scope = isCappedUser ? questions.slice(0, FREE_LIMIT) : questions;
    let correct = 0;
    let deckCleared = 0;
    const wrongs = [];
    const html = scope.map((q,i)=>{
      const picked = user[i];
      const right = q.options.find(o=>o.correct);
      const isRight = picked!==null && q.options[picked] && q.options[picked].correct;
      if(isRight){ correct++; return ""; }
      wrongs.push(q);
      const viPick = pickVi(q);
      const tipText = pickTip(q);
      if (IS_DECK) {
        // Phương án B: mỗi câu sai là MỘT thẻ riêng, khối giải thích dùng chung
        // ngôn ngữ trình bày với thẻ giải thích của buổi ôn.
        return `
        <div class="card deck-result-item explain-box">
          <div class="q-text">${q.q}</div>
          ${q.hira?`<div class="hira">${q.hira}</div>`:""}
          ${q.img?`<div class="q-img"><img src="${q.img}" style="max-width:100%;border:1px solid #ccc;border-radius:8px;margin:8px 0;"></div>`:""}
          <div class="answer-line">❌ <b>${t("label_you_chose")}</b> ${picked!==null?q.options[picked].text:t("label_not_chosen")}</div>
          <div class="answer-line">✅ <b>${t("label_correct_answer")}</b> ${right.text}</div>
          ${explainBlockHTML(q)}
        </div>
      `;
      }
      if (IS_PAPER) {
        return `
        <div class="p-wrong-card explain-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap">
            <span class="p-wrong-tag">❌ ${t("q_index", {a: i+1, b: scope.length})}</span>
            ${videoEmbedHTML(q)}
          </div>
          <div class="q-text">${q.q}</div>
          ${q.hira?`<div class="hira">${q.hira}</div>`:""}
          ${q.img?`<div class="q-img"><img src="${q.img}" style="max-width:100%;border:1px solid #ccc;border-radius:8px;margin:8px 0;"></div>`:""}
          ${paperToggles().translate && viPick.text ? `<div class="p-q-vi">🌐 ${viPick.text}</div>` : ""}
          <div class="p-answer-line yours"><span style="font-weight:800;color:#C62828">✕ ${t("label_you_chose")}</span><span>${picked!==null?String(q.options[picked].text).replace(/^\s*\d+\s*[.．、)]\s*/,'') + (paperToggles().translate && answerGloss(q, q.options[picked].text) ? `<span class="p-opt-vi"> · ${answerGloss(q, q.options[picked].text)}</span>` : ""):t("label_not_chosen")}</span></div>
          <div class="p-answer-line right"><span style="font-weight:800;color:#2E7D32">✓ ${t("label_correct_answer")}</span><span>${String(right.text).replace(/^\s*\d+\s*[.．、)]\s*/,'')}${paperToggles().translate && answerGloss(q, right.text) ? `<span class="p-opt-vi"> · ${answerGloss(q, right.text)}</span>` : ""}</span></div>
          ${paperExplainHTML(q)}
        </div>
      `;
      }
      return `
        <div class="result-item">
          <div class="q-text">${q.q}</div>
          ${q.hira?`<div class="hira">${q.hira}</div>`:""}
          ${q.img?`<div class="q-img"><img src="${q.img}" style="max-width:100%;border:1px solid #ccc;border-radius:8px;margin:8px 0;"></div>`:""}
          <div class="answer-line">❌ <b>${t("label_you_chose")}</b> ${picked!==null?q.options[picked].text:t("label_not_chosen")}</div>
          <div class="answer-line">✅ <b>${t("label_correct_answer")}</b> ${right.text}</div>
          ${viPick.text?`<div><b>${viPick.translated ? t("label_translate_plain") : t("label_translate")}</b> ${viPick.text}</div>`:""}
         ${pickExplain(q) ? `<div><b>${t("label_explain")}</b> ${pickExplain(q).replace(/\n/g, '<br>')}</div>` : ""}
          ${tipText?`<div class="tip">${tipText}</div>`:""}
        </div>
      `;
    }).join("");

    // ===== Cập nhật SỔ CÂU SAI theo kết quả vừa chấm =====
    // Câu đã trả lời mà SAI -> vào sổ (n+1, cập nhật mốc thời gian); câu CHƯA trả lời
    // không tính. Riêng buổi ôn sổ: trả lời ĐÚNG -> xóa khỏi sổ (đếm vào deckCleared).
    // Làm lại câu sai (inRedo) cũng cập nhật sổ y như lần nộp đầu.
    if (progressReady) {
      let deckChanged = false;
      scope.forEach((q, i) => {
        const picked = user[i];
        if (picked === null || picked === undefined) return;
        const idn = deckIdentityOf(q);
        if (!idn) return; // câu thi thử không truy được nguồn duy nhất -> bỏ qua
        const isRight = !!(q.options[picked] && q.options[picked].correct);
        if (!isRight) { deckAdd(idn.setKey, idn.qid); deckChanged = true; }
        else if (IS_DECK && deckHas(idn.setKey, idn.qid)) { deckRemove(idn.setKey, idn.qid); deckCleared++; deckChanged = true; }
      });
      if (deckChanged) { if (saveTimer) clearTimeout(saveTimer); flushProgress(); }
    }

    // Ghi nhận kết quả vào tiến trình: điểm cao nhất + hoàn thành (+ lịch sử thi thử
    // nếu là đề ngẫu nhiên). Đáp án dở dang được xóa để lần làm sau bắt đầu sạch.
    recordSubmit(correct, scope.length);

    quizEl.style.display="none";

    const deckLine = IS_DECK
      ? (deckCount() === 0 && deckCleared > 0
          ? `<div class="deck-result-line">${t("deck_all_cleared")}</div>`
          : `<div class="deck-result-line">${t("deck_result", { a: deckCleared, b: deckCount() })}</div>`)
      : "";

    if (IS_DECK) {
      // Ẩn đầu buổi ôn + thẻ giải thích (nằm ngoài #quiz); cứu nút Làm lại câu sai
      // nếu lần nộp trước đã chuyển nó vào trong #result (ghi đè innerHTML sẽ xóa mất nút).
      const dh = document.getElementById('deck-head');
      if (dh) dh.style.display = 'none';
      const eb = document.getElementById('explainBox');
      if (eb) eb.style.display = 'none';
      if (redoBtn && redoBtn.parentNode === resEl) {
        document.body.appendChild(redoBtn);
        redoBtn.classList.remove('deck-redo-static');
      }
      resEl.classList.add('deck-result');
    }

    resEl.style.display="block";
    const paperStats = (() => {
      let skip = 0;
      scope.forEach((q, i) => { if (user[i] === null || user[i] === undefined) skip++; });
      return { skip, wrong: scope.length - correct - skip,
               pct: scope.length ? Math.round(correct / scope.length * 100) : 0 };
    })();
    resEl.innerHTML = (IS_PAPER && !IS_DECK) ? `
      <div id="p-result-summary">
        <div class="p-result-head">
          <div class="p-result-title">${t("p_result_title")}</div>
          <div class="p-result-sub">${paperSetMeta().name} · ${t("p_questions_n", { n: scope.length })}</div>
        </div>
        <div class="p-ring-card">
          <div class="p-ring" id="p-ring"><div class="p-ring-inner">
            <div class="p-ring-pct" id="p-ring-pct">0%</div>
            <div class="p-ring-label">${t("p_result_pct_label")}</div>
          </div></div>
          <div class="p-bubble">
            <div>${paperStats.pct >= 60 ? t("p_result_pass_msg") : t("p_result_fail_msg")}</div>
            <div class="p-bubble-cheer">${t("p_result_cheer")}</div>
          </div>
        </div>
        <div class="p-stats">
          <div class="p-stats-title">📊 ${t("result_score", {c: correct, n: scope.length})}</div>
          <div class="p-stats-grid">
            <div class="p-stat ok"><div class="p-stat-ico">✓</div><div><div class="p-stat-label">${t("p_stat_correct")}</div><div class="p-stat-num">${correct}</div></div></div>
            <div class="p-stat bad"><div class="p-stat-ico">✕</div><div><div class="p-stat-label">${t("p_stat_wrong")}</div><div class="p-stat-num">${paperStats.wrong}</div></div></div>
            <div class="p-stat skip"><div class="p-stat-ico">?</div><div><div class="p-stat-label">${t("p_stat_skip")}</div><div class="p-stat-num">${paperStats.skip}</div></div></div>
            <div class="p-stat total"><div class="p-stat-ico">▦</div><div><div class="p-stat-label">${t("p_stat_total")}</div><div class="p-stat-num">${scope.length}</div></div></div>
          </div>
        </div>
        <div class="p-stats">
          <div class="p-stats-title">${t("p_overview")}</div>
          <div class="p-overview-bar">
            <div style="width:${scope.length ? correct/scope.length*100 : 0}%;background:#43A047"></div>
            <div style="width:${scope.length ? paperStats.wrong/scope.length*100 : 0}%;background:#E53935"></div>
            <div style="width:${scope.length ? paperStats.skip/scope.length*100 : 0}%;background:#F9A825"></div>
          </div>
          <div class="p-overview-legend">
            <span>🟢 ${t("p_stat_correct")}: ${correct} (${paperStats.pct}%)</span>
            <span>🔴 ${t("p_stat_wrong")}: ${paperStats.wrong}</span>
            <span>🟡 ${t("p_stat_skip")}: ${paperStats.skip}</span>
          </div>
        </div>
        ${wrongs.length ? `<div class="p-tip-box"><div style="font-size:34px">💡</div><div>
          <div style="font-size:15px;font-weight:800;color:#E65100">${t("p_tip_title")}</div>
          <div style="font-size:13.5px;line-height:1.6;margin-top:3px">${t("p_tip_body")}</div>
        </div></div>` : `<div class="p-stats" style="text-align:center;font-weight:800">${t("result_perfect")}</div>`}
        <div class="p-result-btns">
          ${wrongs.length ? `<button type="button" class="p-btn-amber" id="p-view-wrong-btn">${t("p_view_wrong")} (${wrongs.length})</button>` : ""}
          <a class="p-btn-green" href="index-xay-dung.html">${t("p_home_btn")}</a>
        </div>
      </div>
      <div id="p-wrong-view" style="display:none">
        <div class="p-result-head">
          <div class="p-result-title">${t("p_wrong_title")}</div>
          <div class="p-result-sub">${paperSetMeta().name} · ${t("p_wrong_sub", { a: wrongs.length, b: scope.length })}</div>
        </div>
        ${html}
        <div class="p-result-btns">
          <button type="button" class="p-btn-amber" id="p-redo-btn">${t("p_redo_wrong_n", { n: wrongs.length })}</button>
          <a class="p-btn-green" href="index-xay-dung.html">${t("p_home_btn")}</a>
        </div>
        <div style="text-align:center;font-size:12px;color:#7A8B57;margin-top:12px">${t("p_deck_note", { n: wrongs.length })}</div>
      </div>
    ` : IS_DECK ? `
      <div class="card deck-result-head">
        <div class="result-title">${t("result_score", {c: correct, n: scope.length})}</div>
        ${deckLine}
      </div>
      ${wrongs.length?`<div class="deck-wrong-title">${t("result_wrong_list")}</div>${html}`:`<div class="card">${t("result_perfect")}</div>`}
    ` : `
      <div class="result-title">${t("result_score", {c: correct, n: scope.length})}</div>
      ${wrongs.length?`<div><b>${t("result_wrong_list")}</b></div>${html}`:`<div>${t("result_perfect")}</div>`}
    `;
    applyFuriganaToPage();
    if (IS_PAPER && !IS_DECK) {
      const ring = document.getElementById('p-ring');
      const pctEl = document.getElementById('p-ring-pct');
      if (window.Paper) Paper.countUp(pctEl, paperStats.pct, '%');
      if (ring) {
        let cur2 = 0;
        const stepRing = () => {
          cur2 += Math.max(1, paperStats.pct / 30);
          if (cur2 >= paperStats.pct) cur2 = paperStats.pct;
          ring.style.background = 'conic-gradient(#43A047 0% ' + cur2 + '%, #E4EFD2 ' + cur2 + '% 100%)';
          if (cur2 < paperStats.pct) requestAnimationFrame(stepRing);
        };
        requestAnimationFrame(stepRing);
      }
      if (paperStats.pct >= 60 && window.Paper) Paper.confetti();
      const viewBtn = document.getElementById('p-view-wrong-btn');
      if (viewBtn) viewBtn.onclick = () => {
        document.getElementById('p-result-summary').style.display = 'none';
        document.getElementById('p-wrong-view').style.display = 'block';
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
      const redo2 = document.getElementById('p-redo-btn');
      if (redo2) redo2.onclick = () => redoBtn.click();
      const pf2 = document.getElementById('p-exam-progress-fill');
      if (pf2) pf2.style.width = '100%';
    }
    redoBtn.style.display = (IS_PAPER && !IS_DECK) ? "none" : (wrongs.length ? "block" : "none");
    if (IS_DECK && wrongs.length) {
      // Phương án B: nút làm lại nằm TĨNH cuối thẻ kết quả, không nổi đè lên chữ.
      redoBtn.classList.add('deck-redo-static');
      resEl.appendChild(redoBtn);
    }
    redoBtn.onclick = () => {
      inRedo = true; // Làm lại câu sai là chế độ riêng — không ghi đè tiến trình của bộ đề gốc
      shuffle(wrongs);
      questions.length = 0;
      wrongs.forEach(q=>questions.push(q));
      cur = 0;
      user.length = questions.length;
      user.fill(null);
      quizEl.style.display="block";
      resEl.style.display="none";
      redoBtn.style.display="none";
      render();
    };
  }
})();
