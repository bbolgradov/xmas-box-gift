/* Game logic. All text the player sees is in Bulgarian. */
{
  "use strict";

  const C = window.GAME_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const body = document.body;

  let pz;
  try {
    pz = Puzzle.generate(C.code, C.seed);
  } catch (e) {
    const p = document.createElement("p");
    p.className = "lead";
    p.textContent = "Грешка в настройките (config.js): " + e.message;
    document.querySelector("main").replaceChildren(p);
    throw e;
  }

  const Q = pz.questions;
  const S = pz.steps;
  const KEY = "zaklyucheniyat-podarak";
  const FP = pz.code + "/" + (C.seed == null ? 1 : C.seed) + "/" + Q.map((q) => q.a + "x" + q.b).join(",");
  const PRAISE = ["Браво!", "Точно така!", "Супер!", "Отлично!", "Страхотно!", "Вярно!", "Чудесно!"];
  const sym = (sign) => (sign < 0 ? "−" : "+");
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  /* ---------- Saved progress (one device only) ---------- */
  const fresh = () => ({ fp: FP, phase: "intro", q: 0, s: 0 });
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && d.fp === FP) return d;
    } catch (e) { /* no storage: start fresh */ }
    return fresh();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ }
  }

  let st = load();

  // Open the page with #reset at the end of the address to clear the progress.
  function resetIfAsked() {
    if (location.hash !== "#reset") return false;
    st = fresh();
    save();
    history.replaceState(null, "", location.pathname + location.search);
    return true;
  }
  resetIfAsked();
  addEventListener("hashchange", () => { if (resetIfAsked()) location.reload(); });

  let view = "intro";   // what is on the screen now
  let input = "";
  let wrong = 0;
  let busy = false;

  /* ---------- Sound (made in the browser, no files) ---------- */
  let muted = false;
  try { muted = localStorage.getItem(KEY + "-mute") === "1"; } catch (e) { /* ignore */ }
  let ac = null;

  function audio() {
    if (muted) return;
    try {
      if (!ac) {
        const A = window.AudioContext || window.webkitAudioContext;
        if (!A) return;
        ac = new A();
      }
      if (ac.state === "suspended") ac.resume();
    } catch (e) { ac = null; }
  }
  function tone(f, at, dur, type, vol) {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    g.connect(ac.destination);
    o.start(at);
    o.stop(at + dur + 0.05);
  }
  function sound(kind) {
    if (muted || !ac || ac.state !== "running") return;
    const t = ac.currentTime + 0.01;
    if (kind === "tap") tone(660, t, 0.06, "triangle", 0.05);
    if (kind === "ok") { tone(1046.5, t, 0.25, "sine", 0.18); tone(1568, t + 0.1, 0.45, "sine", 0.15); }
    if (kind === "bad") { tone(196, t, 0.25, "triangle", 0.2); tone(165, t + 0.13, 0.3, "triangle", 0.2); }
    if (kind === "win") {
      // "Jingle Bells" (traditional, public domain): E E E, E E E, E G C D E
      const E = 659.3, G = 784, Cn = 523.3, D = 587.3;
      const notes = [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [Cn, 1.5], [D, 0.5], [E, 4]];
      let at = t;
      for (const [f, d] of notes) {
        tone(f, at, d * 0.2 + 0.15, "sine", 0.16);
        tone(f * 2, at, d * 0.12 + 0.05, "triangle", 0.03);
        at += d * 0.21;
      }
    }
  }

  const muteBtn = $("mute");
  function setMute(m) {
    muted = m;
    muteBtn.setAttribute("aria-pressed", String(m));
    try { localStorage.setItem(KEY + "-mute", m ? "1" : "0"); } catch (e) { /* ignore */ }
  }
  setMute(muted);
  muteBtn.addEventListener("click", () => {
    setMute(!muted);
    if (!muted) { audio(); sound("tap"); }
  });

  /* ---------- Static parts ---------- */
  $("garland").innerHTML = Q.map((_, i) => `<li style="--i:${i}"><span class="bulb"></span></li>`).join("");

  const ICON_DEL = '<svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="M12 9.5l5 5M17 9.5l-5 5"/></svg>';
  const ICON_OK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  $("pad").innerHTML = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "del", "0", "ok"].map((k) =>
    k === "del" ? `<button type="button" class="del" data-k="del" aria-label="Изтрий">${ICON_DEL}</button>`
    : k === "ok" ? `<button type="button" class="ok" data-k="ok" aria-label="Провери">${ICON_OK}</button>`
    : `<button type="button" data-k="${k}">${k}</button>`
  ).join("");

  function lightBulbs(n) {
    [...$("garland").children].forEach((li, i) => li.classList.toggle("on", i < n));
  }

  /* ---------- Screens ---------- */
  function render(showIntro) {
    view = showIntro ? "intro" : st.phase;
    body.dataset.phase = view;
    $("intro").hidden = view !== "intro";
    $("formula").hidden = view !== "formula";
    $("game").hidden = !(view === "mult" || view === "steps" || view === "done");
    lightBulbs(st.phase === "intro" ? 0 : st.phase === "mult" ? st.q : Q.length);

    if (view === "intro") renderIntro();
    if (view === "formula") renderFormula();
    if (view === "mult" || view === "steps") renderQuestion();
    window.scrollTo(0, 0);
  }

  function renderIntro() {
    $("hello").textContent = C.name ? "Здравей, " + C.name + "!" : "Здравей!";
    const resume = st.phase !== "intro";
    $("start").textContent = resume ? "Продължи" : "Започни";
    $("restart").hidden = !resume;
  }

  function current() {
    if (st.phase === "mult") {
      const q = Q[st.q];
      return { text: q.a + " × " + q.b, want: q.p };
    }
    const s = S[st.s];
    return { text: s.x + " " + sym(s.sign) + " " + s.y, want: s.r };
  }

  function renderQuestion() {
    $("lock").classList.remove("open", "right", "shake");
    $("qx").textContent = current().text;
    $("label").textContent = st.phase === "mult"
      ? `Задача ${st.q + 1} от ${Q.length}`
      : `Стъпка ${st.s + 1} от ${S.length}`;
    input = "";
    showAns();
    const first = (st.phase === "mult" && st.q === 0) || (st.phase === "steps" && st.s === 0);
    setMsg(first ? "Напиши отговора и натисни зеления бутон." : "");
    if (st.phase === "steps") renderStrip();
  }

  function renderStrip() {
    const strip = $("strip");
    const cur = st.s + 1;
    strip.innerHTML = Q.map((q, i) =>
      `<li class="${i < cur ? "done" : i === cur ? "cur" : ""}">${i ? sym(q.sign) + " " : ""}${q.p}</li>`
    ).join("");
    const el = strip.children[cur];
    if (el) strip.scrollTo({ left: el.offsetLeft - strip.clientWidth / 2 + el.offsetWidth / 2, behavior: "smooth" });
  }

  function renderFormula() {
    $("tags").innerHTML = Q.map((q, i) =>
      `<li class="${q.sign < 0 ? "minus" : "plus"}"><b>${i ? `<i>${sym(q.sign)}</i> ` : ""}${q.p}</b><small>${q.a} × ${q.b}</small></li>`
    ).join("");
  }

  function renderDone(celebrate) {
    body.dataset.phase = view = "done";
    const digits = pz.code.split("");
    $("codeText").textContent = digits.join(" – ");
    $("label").textContent = "Кодът на катинара";
    const strip = "0123456789".repeat(3).split("").map((d) => `<li>${d}</li>`).join("");
    $("wheels").innerHTML = digits.map(() => `<div class="wheel"><ol>${strip}</ol></div>`).join("");
    const lists = [...$("wheels").querySelectorAll("ol")];
    requestAnimationFrame(() => requestAnimationFrame(() => {
      lists.forEach((ol, i) => {
        ol.style.transitionDelay = i * 0.35 + "s";
        ol.style.transform = `translateY(${(-(10 + Number(digits[i])) * 100) / 30}%)`;
      });
    }));
    setTimeout(() => {
      $("lock").classList.add("open");
      if (celebrate) sound("win");
    }, celebrate ? 2300 : 300);
  }

  /* ---------- Answering ---------- */
  function showAns() {
    const a = $("ans");
    a.textContent = input || "?";
    a.classList.toggle("empty", !input);
  }

  function setMsg(text, good) {
    const m = $("msg");
    m.textContent = text;
    m.classList.toggle("good", !!good);
  }

  function hint() {
    if (st.phase === "mult") {
      const q = Q[st.q];
      const n = Math.min(q.a, q.b);
      const m = Math.max(q.a, q.b);
      return `Подсказка:\n${q.a} × ${q.b} = ${Array(n).fill(m).join(" + ")}`;
    }
    const s = S[st.s];
    const op = sym(s.sign);
    const tens = s.y - (s.y % 10);
    const ones = s.y % 10;
    if (tens && ones) {
      const mid = s.x + s.sign * tens;
      return `Подсказка:\nпърво ${s.x} ${op} ${tens} = ${mid}, после ${mid} ${op} ${ones} = ?`;
    }
    if (tens) {
      const n = tens / 10;
      const word = n === 1 ? "десетица" : "десетици";
      const verb = s.sign > 0 ? `Добави ${n === 1 ? "я" : "ги"} към` : `Извади ${n === 1 ? "я" : "ги"} от`;
      return `Подсказка:\n${tens} е ${n} ${word}. ${verb} ${s.x}.`;
    }
    return `Подсказка:\nпреброй ${ones} ${s.sign > 0 ? "напред" : "назад"} от ${s.x}.`;
  }

  function check() {
    if (!input) return;
    const lock = $("lock");
    if (Number(input) === current().want) {
      busy = true;
      wrong = 0;
      sound("ok");
      lock.classList.add("right");
      setMsg(pick(PRAISE), true);
      if (st.phase === "mult") lightBulbs(st.q + 1);
      setTimeout(() => { busy = false; next(); }, 900);
    } else {
      wrong++;
      sound("bad");
      lock.classList.remove("shake");
      void lock.offsetWidth; // restart the shake animation
      lock.classList.add("shake");
      setMsg(wrong >= 2 ? hint() : "Не е вярно. Опитай пак!");
      input = "";
      showAns();
    }
  }

  function next() {
    if (st.phase === "mult") {
      st.q++;
      if (st.q >= Q.length) st.phase = "formula";
    } else if (st.phase === "steps") {
      st.s++;
      if (st.s >= S.length) st.phase = "done";
    }
    save();
    if (st.phase === "done") {
      render();
      renderDone(true);
    } else {
      render();
    }
  }

  function press(k) {
    if (busy || (view !== "mult" && view !== "steps")) return;
    if (k === "ok") return check();
    if (k === "del") input = input.slice(0, -1);
    else if (input.length < 4) input += k;
    sound("tap");
    showAns();
  }

  $("pad").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    audio();
    press(b.dataset.k);
  });

  addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (view !== "mult" && view !== "steps") return;
    const k = /^[0-9]$/.test(e.key) ? e.key : e.key === "Backspace" ? "del" : e.key === "Enter" ? "ok" : null;
    if (!k) return;
    e.preventDefault();
    audio();
    press(k);
    const b = $("pad").querySelector(`[data-k="${k}"]`);
    if (b) { b.classList.add("press"); setTimeout(() => b.classList.remove("press"), 120); }
  });

  $("start").addEventListener("click", () => {
    audio();
    if (st.phase === "intro") { st.phase = "mult"; save(); }
    render();
  });
  $("restart").addEventListener("click", () =>
    askReset("Ще загубиш напредъка си и ще започнеш от първата задача.", "mult"));
  $("toSteps").addEventListener("click", () => {
    audio();
    st.phase = "steps";
    st.s = 0;
    save();
    render();
  });
  $("again").addEventListener("click", () =>
    askReset("Кодът ще се скрие и ще трябва да решиш всички задачи отново.", "intro"));

  // Ask before the progress or the result is cleared.
  const ask = $("confirm");
  let resetTo = "intro"; // the phase that starts after "yes"
  function askReset(text, phase) {
    $("confirmText").textContent = text;
    resetTo = phase;
    ask.showModal();
  }
  $("confirmNo").addEventListener("click", () => ask.close());
  ask.addEventListener("click", (e) => { if (e.target === ask) ask.close(); }); // tap outside the box
  $("confirmYes").addEventListener("click", () => {
    audio();
    ask.close();
    st = fresh();
    st.phase = resetTo;
    save();
    render();
  });

  /* ---------- Falling snow ---------- */
  const cv = $("snow");
  const cx = cv.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const flakes = [];
  let W = 0, H = 0, last = 0;

  function size() {
    const r = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth;
    H = innerHeight;
    cv.width = Math.round(W * r);
    cv.height = Math.round(H * r);
    cx.setTransform(r, 0, 0, r, 0, 0);
    if (still) draw(0);
  }
  for (let i = 0; i < 70; i++) {
    flakes.push({ x: Math.random(), y: Math.random() * innerHeight, r: 1 + Math.random() * 2.6, v: 0.3 + Math.random() * 0.7, p: Math.random() * 6.3 });
  }
  function draw(t) {
    const dt = last ? Math.min(50, t - last) / 16.7 : 1;
    last = t;
    cx.clearRect(0, 0, W, H);
    cx.fillStyle = "rgba(255,255,255,0.85)";
    cx.beginPath();
    for (const f of flakes) {
      if (!still) {
        f.y += f.v * (0.6 + f.r * 0.3) * dt;
        if (f.y > H + 6) { f.y = -6; f.x = Math.random(); }
      }
      const x = f.x * W + Math.sin(t / 1400 + f.p) * 14;
      cx.moveTo(x + f.r, f.y);
      cx.arc(x, f.y, f.r, 0, Math.PI * 2);
    }
    cx.fill();
    if (!still) requestAnimationFrame(draw);
  }
  addEventListener("resize", size);
  size();
  if (!still) requestAnimationFrame(draw);

  /* ---------- Start ---------- */
  if (st.phase === "done") {
    render();
    renderDone(false);
  } else {
    render(st.phase !== "intro"); // mid-game: show "Продължи" first
  }
}
