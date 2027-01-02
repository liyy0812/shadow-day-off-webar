(() => {
  const $ = (id) => document.getElementById(id);
  const state = { found: new Set(), hasStar: false, ending: false, toastTimer: 0, endingTimer: 0 };
  const startButton = $('startButton');
  const scene = $('arScene');
  const targetRoot = $('targetRoot');
  const trackedContent = $('trackedContent');
  const props = { seed: $('propSeed'), note: $('propNote'), moon: $('propMoon') };
  const character = $('shadowCharacter');
  const pulse = $('lightPulse');
  let soundContext;
  let noiseBuffer;
  let cameraState = 'closed';
  let hasScanned = false;
  let tracking = false;

  function enableSound() {
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!AudioEngine) return;
    try {
      soundContext ||= new AudioEngine();
      if (soundContext.state === 'suspended') soundContext.resume().catch(() => {});
      if (noiseBuffer) return;
      const length = Math.floor(soundContext.sampleRate * 0.7);
      noiseBuffer = soundContext.createBuffer(1, length, soundContext.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) samples[i] = 2 * Math.random() - 1;
    } catch (error) {
      console.warn('Sound unavailable:', error);
    }
  }

  function rustle(time, duration, low, high, volume, attack = 0.02) {
    const source = soundContext.createBufferSource();
    const filter = soundContext.createBiquadFilter();
    const envelope = soundContext.createGain();
    source.buffer = noiseBuffer;
    filter.type = 'bandpass';
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(low, time);
    filter.frequency.exponentialRampToValueAtTime(high, time + duration);
    envelope.gain.setValueAtTime(0, time);
    envelope.gain.linearRampToValueAtTime(volume, time + attack);
    envelope.gain.exponentialRampToValueAtTime(0.001, time + duration);
    source.connect(filter).connect(envelope).connect(soundContext.destination);
    source.start(time);
    source.stop(time + duration);
  }

  function resonance(time, duration, frequency, endFrequency, volume) {
    const tone = soundContext.createOscillator();
    const envelope = soundContext.createGain();
    tone.frequency.setValueAtTime(frequency, time);
    tone.frequency.exponentialRampToValueAtTime(endFrequency, time + duration);
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(volume, time + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    tone.connect(envelope).connect(soundContext.destination);
    tone.start(time);
    tone.stop(time + duration);
  }

  function glass(time, volume) {
    // Inharmonic partials sound like one glass tap rather than a chord.
    resonance(time, 0.48, 1180, 1176, volume);
    resonance(time, 0.28, 2702, 2698, volume * 0.38);
    resonance(time, 0.15, 3870, 3866, volume * 0.16);
  }

  const sounds = {
    scan(time) {
      resonance(time, 0.25, 360, 790, 0.14);
      resonance(time + 0.07, 0.22, 720, 1250, 0.045);
    },
    seed(time) {
      resonance(time, 0.17, 210, 88, 0.19);
      rustle(time + 0.05, 0.22, 2200, 640, 0.28);
    },
    note(time) {
      rustle(time, 0.10, 2100, 4200, 0.42);
      rustle(time + 0.075, 0.13, 3600, 1350, 0.40);
      rustle(time + 0.17, 0.09, 1900, 880, 0.22);
    },
    moon(time) {
      glass(time, 0.16);
    },
    light(time) {
      rustle(time, 0.65, 400, 2800, 0.44, 0.19);
      glass(time + 0.22, 0.18);
    },
    return(time) {
      resonance(time, 0.17, 143, 56, 0.15);
      resonance(time + 0.18, 0.25, 125, 48, 0.12);
    },
    independent(time) {
      rustle(time, 0.66, 1400, 410, 0.31, 0.17);
      resonance(time + 0.29, 0.58, 1670, 1450, 0.08);
    },
  };

  function playSound(name) {
    if (!noiseBuffer || soundContext.state !== 'running') return;
    sounds[name](soundContext.currentTime);
  }

  pulse.addEventListener('animationcomplete__fade', () => pulse.setAttribute('visible', false));

  function say(text, duration = 2200) {
    const toast = $('toast');
    toast.textContent = text;
    toast.classList.remove('hidden');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => toast.classList.add('hidden'), duration);
  }
  function setTracking(found) {
    tracking = found;
    const canChoose = state.found.size === 3 && state.hasStar;
    trackedContent.setAttribute('visible', found);
    $('scanHint').classList.toggle('hidden', found);
    $('storyPanel').classList.toggle('hidden', !found);
    $('taskPanel').classList.toggle('hidden', !found || canChoose || state.ending);
    $('endingPanel').classList.toggle('hidden', !found || !canChoose || state.ending);
    if (!found) {
      pointer = null;
      dragStar.style.transform = '';
      window.clearTimeout(state.toastTimer);
      $('toast').classList.add('hidden');
    }
  }

  targetRoot.addEventListener('targetFound', () => {
    if (cameraState !== 'ready') return;
    setTracking(true);
    if (hasScanned) return;
    hasScanned = true;
    playSound('scan');
    say('找到了！影子把三件小东西藏在请假条里。');
  });
  targetRoot.addEventListener('targetLost', () => setTracking(false));
  function maybeEnding() {
    $('progressText').textContent = `${state.found.size} / 3`;
    if (state.found.size === 3 && state.hasStar) {
      $('taskPanel').classList.add('hidden');
      $('endingPanel').classList.remove('hidden');
      $('chapterLabel').textContent = '第三幕 · 有了自己的光';
      $('storyText').textContent = '“原来独立不是离开谁，而是我也能照亮自己。”';
    }
  }
  function finishEnding(kind) {
    if (!tracking || state.ending) return;
    state.ending = true;
    playSound(kind);
    $('endingPanel').classList.add('hidden');
    $('storyPanel').classList.remove('hidden');
    if (kind === 'return') {
      $('chapterLabel').textContent = '结局 A · 互相照亮';
      $('storyText').textContent = '影子回到你的脚边，但这次它不再只是跟随。你们约好：彼此陪伴，也各自发光。';
      say('影子答应和你一起回家。');
    } else {
      $('chapterLabel').textContent = '结局 B · 独立的第一步';
      $('storyText').textContent = '影子走进月光里，回头向你挥手。桌面只留下那颗小小的光，提醒你：告别也可以是祝福。';
      say('你祝它自由，它把光留给了你。');
    }
    const destination = kind === 'independent' ? '0.27 0.20 0.08' : '0 0.12 0.24';
    character.setAttribute('animation', `property: position; to: ${destination}; dur: 950; easing: easeInOutQuad`);
    state.endingTimer = window.setTimeout(() => {
      character.removeAttribute('animation');
      if (kind === 'independent') {
        character.setAttribute('visible', false);
        $('farewellStar').setAttribute('visible', true);
      } else {
        character.setAttribute('animation', 'property: position; to: 0 0.03 0.15; dur: 800; easing: easeInOutQuad');
      }
    }, 1000);
  }

  document.querySelectorAll('.reason-button').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.reason;
      if (!tracking || state.found.has(key)) return;
      state.found.add(key);
      $('chapterLabel').textContent = '第二幕 · 找到三个理由';
      playSound(key);
      button.classList.add('done');
      button.setAttribute('aria-pressed', 'true');
      props[key].setAttribute('visible', 'true');
      const lines = {
        seed: '种子说：我会自己扎根，也能慢慢长成一棵树。',
        note: '纸条说：我可以认真说出“我想要什么”。',
        moon: '星光说：哪怕很小，也能发出自己的亮光。',
      };
      $('storyText').textContent = lines[key];
      say(lines[key]);
      maybeEnding();
    });
  });

  // A small, forgiving pointer drag is the second interaction type: move the light to the shadow.
  const dragStar = $('dragStar');
  const dragArea = $('dragArea');
  const dropZone = $('dropZone');
  let pointer = null;
  dragStar.addEventListener('pointerdown', (event) => {
    if (!tracking) return;
    pointer = event.pointerId;
    dragStar.setPointerCapture(pointer);
    dragStar.dataset.startX = String(event.clientX);
    dragStar.dataset.startY = String(event.clientY);
  });
  dragStar.addEventListener('pointermove', (event) => {
    if (pointer !== event.pointerId) return;
    const dx = event.clientX - Number(dragStar.dataset.startX || event.clientX);
    const dy = event.clientY - Number(dragStar.dataset.startY || event.clientY);
    dragStar.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  dragStar.addEventListener('pointerup', (event) => {
    if (pointer !== event.pointerId) return;
    pointer = null;
    const starBox = dragStar.getBoundingClientRect();
    const targetBox = dropZone.getBoundingClientRect();
    const overlap = starBox.left < targetBox.right && starBox.right > targetBox.left && starBox.top < targetBox.bottom && starBox.bottom > targetBox.top;
    dragStar.style.transform = '';
    if (overlap && !state.hasStar) {
      state.hasStar = true;
      $('chapterLabel').textContent = '第二幕 · 找到三个理由';
      dragArea.classList.add('received');
      playSound('light');
      $('shadowStar').setAttribute('visible', true);
      $('chestLight').setAttribute('animation__glow', 'property: light.intensity; from: 0; to: 0.34; dur: 380; easing: easeOutQuad');
      pulse.setAttribute('visible', true);
      pulse.setAttribute('animation__expand', 'property: scale; from: 0.45 0.45 1; to: 2.75 2.75 1; dur: 850; easing: easeOutCubic');
      pulse.setAttribute('animation__fade', 'property: material.opacity; from: 0.8; to: 0; dur: 850; easing: easeOutQuad');
      dragStar.textContent = '✓';
      dragStar.style.pointerEvents = 'none';
      $('storyText').textContent = '影子接住了光。它第一次看见自己的轮廓，也第一次没有躲开。';
      say('光点送达，影子有了自己的光！');
      maybeEnding();
    } else {
      say('把光点拖到右侧的影子图标上。');
    }
  });
  dragStar.addEventListener('pointercancel', () => { pointer = null; dragStar.style.transform = ''; });

  $('returnEnding').addEventListener('click', () => finishEnding('return'));
  $('independentEnding').addEventListener('click', () => finishEnding('independent'));
  function returnToIntro() {
    cameraState = 'closed';
    if (targetRoot.object3D) targetRoot.object3D.visible = false;
    $('arScreen').classList.add('hidden');
    $('intro').classList.remove('hidden');
  }

  scene.addEventListener('arReady', () => {
    if (cameraState === 'opening') cameraState = 'ready';
  });
  scene.addEventListener('arError', () => {
    if (cameraState !== 'opening') return;
    scene.systems['mindar-image-system']?.video?.remove();
    returnToIntro();
    alert('相机启动失败，请允许网页使用相机后再试一次。');
  });

  $('closeButton').addEventListener('click', () => {
    if (cameraState === 'opening') {
      // MindAR cannot stop a camera that is still requesting permission.
      window.location.reload();
      return;
    }
    if (cameraState !== 'ready') return;
    window.clearTimeout(state.endingTimer);
    returnToIntro();
    try { scene.systems['mindar-image-system']?.stop(); } catch (error) {
      console.warn('Camera stop failed:', error);
      window.location.reload();
      return;
    }
    state.found.clear(); state.hasStar = false; state.ending = false;
    document.querySelectorAll('.reason-button').forEach((button) => {
      button.classList.remove('done');
      button.setAttribute('aria-pressed', 'false');
    });
    Object.values(props).forEach((prop) => prop.setAttribute('visible', 'false'));
    character.removeAttribute('animation');
    character.setAttribute('position', '0 0.03 0.15');
    character.setAttribute('visible', true);
    $('farewellStar').setAttribute('visible', false);
    $('shadowStar').setAttribute('visible', false);
    $('chestLight').removeAttribute('animation__glow');
    $('chestLight').setAttribute('light', 'intensity', 0);
    pulse.setAttribute('visible', false);
    pulse.removeAttribute('animation__expand');
    pulse.removeAttribute('animation__fade');
    pulse.setAttribute('material', 'opacity', 0);
    $('dragStar').textContent = '✦'; $('dragStar').style.pointerEvents = '';
    $('dragArea').classList.remove('received'); $('dragStar').style.transform = '';
    $('progressText').textContent = '0 / 3';
    $('chapterLabel').textContent = '第一幕 · 请假条';
    $('storyText').textContent = '“我不想再只做别人的影子了。你能帮我找到三个独立生活的理由吗？”';
    setTracking(false);
  });

  startButton.addEventListener('click', async () => {
    if (cameraState !== 'closed') return;
    enableSound();
    cameraState = 'opening';
    hasScanned = false;
    setTracking(false);
    if (targetRoot.object3D) targetRoot.object3D.visible = false;
    $('intro').classList.add('hidden');
    $('arScreen').classList.remove('hidden');
    try {
      const tracker = scene.systems['mindar-image-system'];
      // Refresh the renderer after the AR screen becomes visible.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      scene.resize?.();
      window.dispatchEvent(new Event('resize'));
      tracker.start();
    } catch (error) {
      returnToIntro();
      alert('相机启动失败。请使用 HTTPS 链接，并在浏览器里允许相机权限后重试。');
      console.error(error);
    }
  });
})();
