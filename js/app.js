(function () {
  const root = document.documentElement;
  const body = document.body;
  const page = body.dataset.page || "timeline";
  const storedTheme = localStorage.getItem("dp-theme");
  const storedCrt = localStorage.getItem("dp-crt");
  const dot = document.querySelector(".cursor-dot");
  const ring = document.querySelector(".cursor-ring");
  const titleEl = document.querySelector("[data-track-title]");
  const progressEl = document.querySelector("[data-progress]");
  const effectsPanel = document.querySelector(".effects-panel");

  const tracks = {
    formation: { title: "1993 Formation", bpm: 118, notes: [110, 147, 165, 220] },
    homework: { title: "Homework", bpm: 124, notes: [98, 131, 147, 196] },
    discovery: { title: "Discovery", bpm: 120, notes: [164, 196, 246, 329] },
    human: { title: "Human After All", bpm: 126, notes: [82, 110, 123, 164] },
    alive: { title: "Alive 2007", bpm: 128, notes: [130, 164, 196, 261] },
    tron: { title: "TRON: Legacy", bpm: 100, notes: [65, 98, 130, 196] },
    ram: { title: "Random Access Memories", bpm: 116, notes: [123, 155, 185, 246] },
    epilogue: { title: "2021 Epilogue", bpm: 96, notes: [73, 110, 146, 220] }
  };

  let audioCtx;
  let master;
  let ambientGain;
  let playerGain;
  let ambientOscs = [];
  let sequencer;
  let playing = false;
  let ambientOn = false;
  let currentTrack = tracks.alive;
  let step = 0;
  let progress = 8;

  if (storedTheme === "light") {
    body.dataset.theme = "light";
  }

  if (storedCrt === "off") {
    body.classList.add("crt-off");
  }

  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.setAttribute("aria-pressed", body.dataset.theme === "light" ? "true" : "false");
  });

  document.querySelectorAll("[data-crt-toggle]").forEach((button) => {
    const off = body.classList.contains("crt-off");
    button.textContent = off ? "CRT Off" : "CRT On";
    button.setAttribute("aria-pressed", off ? "false" : "true");
  });

  document.querySelectorAll("[data-nav]").forEach((link) => {
    if (link.dataset.nav === page) link.classList.add("active");
  });

  document.addEventListener("mousemove", (event) => {
    body.classList.add("cursor-ready");
    if (dot) {
      dot.style.transform = `translate(${event.clientX}px, ${event.clientY}px) translate(-50%, -50%)`;
    }
    if (ring) {
      ring.animate(
        { transform: `translate(${event.clientX}px, ${event.clientY}px) translate(-50%, -50%)` },
        { duration: 240, fill: "forwards", easing: "cubic-bezier(.2,.8,.2,1)" }
      );
    }
  });

  document.querySelectorAll("a, button, input").forEach((node) => {
    node.addEventListener("mouseenter", () => body.classList.add("cursor-hover"));
    node.addEventListener("mouseleave", () => body.classList.remove("cursor-hover"));
  });

  function ensureAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      master = audioCtx.createGain();
      master.gain.value = 0.52;
      master.connect(audioCtx.destination);

      ambientGain = audioCtx.createGain();
      ambientGain.gain.value = 0;
      ambientGain.connect(master);

      playerGain = audioCtx.createGain();
      playerGain.gain.value = 0.2;
      playerGain.connect(master);
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function clickSound(type) {
    ensureAudio();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type === "soft" ? "triangle" : "square";
    osc.frequency.setValueAtTime(type === "soft" ? 420 : 760, now);
    osc.frequency.exponentialRampToValueAtTime(type === "soft" ? 220 : 190, now + 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  function startAmbient() {
    ensureAudio();
    if (!ambientOscs.length) {
      [55, 82.41, 110].forEach((freq, index) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = index === 1 ? "triangle" : "sine";
        osc.frequency.value = freq;
        gain.gain.value = index === 0 ? 0.35 : 0.18;
        osc.connect(gain);
        gain.connect(ambientGain);
        osc.start();
        ambientOscs.push({ osc, gain });
      });
    }
    ambientGain.gain.cancelScheduledValues(audioCtx.currentTime);
    ambientGain.gain.setTargetAtTime(0.22, audioCtx.currentTime, 0.5);
    ambientOn = true;
    document.querySelectorAll("[data-audio-toggle]").forEach((btn) => btn.setAttribute("aria-pressed", "true"));
  }

  function stopAmbient() {
    if (!audioCtx || !ambientGain) return;
    ambientGain.gain.cancelScheduledValues(audioCtx.currentTime);
    ambientGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.35);
    ambientOn = false;
    document.querySelectorAll("[data-audio-toggle]").forEach((btn) => btn.setAttribute("aria-pressed", "false"));
  }

  function ambientIsOn() {
    return ambientOn;
  }

  function playNote(freq, duration) {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();
    osc.type = step % 3 === 0 ? "sawtooth" : "square";
    osc.frequency.setValueAtTime(freq, now);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(900 + (step % 4) * 220, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.17, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(playerGain);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  function tick() {
    const notes = currentTrack.notes;
    const note = notes[step % notes.length] * (step % 8 === 7 ? 2 : 1);
    playNote(note, 0.16);
    step += 1;
    progress = (progress + 3.2) % 100;
    if (progressEl) progressEl.style.width = `${progress}%`;
  }

  function startPlayer(trackName) {
    ensureAudio();
    if (trackName && tracks[trackName]) currentTrack = tracks[trackName];
    if (titleEl) titleEl.textContent = `${currentTrack.title} / BPM ${currentTrack.bpm}.00`;
    body.classList.add("is-playing");
    playing = true;
    clearInterval(sequencer);
    tick();
    sequencer = setInterval(tick, Math.round(60000 / currentTrack.bpm / 2));
  }

  function stopPlayer() {
    playing = false;
    body.classList.remove("is-playing");
    clearInterval(sequencer);
  }

  document.addEventListener("click", (event) => {
    const interactive = event.target.closest("a, button, input");
    if (interactive) clickSound(interactive.matches("a") ? "soft" : "sharp");
  });

  document.querySelectorAll("[data-audio-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      if (ambientIsOn()) stopAmbient();
      else startAmbient();
    });
  });

  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const next = body.dataset.theme === "light" ? "dark" : "light";
      body.dataset.theme = next;
      localStorage.setItem("dp-theme", next);
      button.setAttribute("aria-pressed", next === "light" ? "true" : "false");
    });
  });

  document.querySelectorAll("[data-track]").forEach((button) => {
    button.addEventListener("click", () => {
      const trackName = button.dataset.track;
      startAmbient();
      startPlayer(trackName);
      document.querySelectorAll(".year-node, .history-item").forEach((node) => node.classList.remove("active"));
      button.classList.add("active");
    });
  });

  document.querySelectorAll("[data-player-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      if (playing) stopPlayer();
      else {
        startAmbient();
        startPlayer();
      }
    });
  });

  document.querySelectorAll("[data-effects-open]").forEach((button) => {
    button.addEventListener("click", () => effectsPanel && effectsPanel.classList.add("open"));
  });

  document.querySelectorAll("[data-effects-close]").forEach((button) => {
    button.addEventListener("click", () => effectsPanel && effectsPanel.classList.remove("open"));
  });

  document.querySelectorAll("[data-effect]").forEach((input) => {
    const key = input.dataset.effect;
    root.style.setProperty(`--${key === "scan" ? "scan-opacity" : key === "grain" ? "grain-opacity" : "glow"}`, input.value);
    input.addEventListener("input", () => {
      root.style.setProperty(`--${key === "scan" ? "scan-opacity" : key === "grain" ? "grain-opacity" : "glow"}`, input.value);
    });
  });

  document.querySelectorAll("[data-crt-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      body.classList.toggle("crt-off");
      const off = body.classList.contains("crt-off");
      localStorage.setItem("dp-crt", off ? "off" : "on");
      button.textContent = off ? "CRT Off" : "CRT On";
      button.setAttribute("aria-pressed", off ? "false" : "true");
    });
  });

  window.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() === "g") {
      effectsPanel && effectsPanel.classList.toggle("open");
    }
  });
})();
