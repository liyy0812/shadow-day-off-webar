(() => {
  const $ = (id) => document.getElementById(id);
  const state = { found: new Set(), greeted: false, reply: null, ending: false, toastTimer: 0, endingTimer: 0 };
  const startButton = $('startButton');
  const scene = $('arScene');
  const targetRoot = $('targetRoot');
  const trackedContent = $('trackedContent');
  const props = { seed: $('propSeed'), note: $('propNote'), moon: $('propMoon') };
  const character = $('shadowCharacter');
  const shadowModel = $('shadowModel');
  const openingLine = $('storyText').textContent;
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
      const length = Math.floor(soundContext.sampleRate * 2);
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
      resonance(time, 0.12, 580, 210, 0.12);
      resonance(time + 0.083, 0.09, 490, 160, 0.076);
      rustle(time + 0.15, 0.18, 1600, 760, 0.17);
    },
    note(time) {
      rustle(time, 0.16, 880, 1460, 0.24, 0.035);
      rustle(time + 0.10, 0.15, 1700, 690, 0.19, 0.04);
      resonance(time + 0.20, 0.08, 210, 125, 0.045);
    },
    moon(time) {
      resonance(time, 0.22, 950, 943, 0.086);
      resonance(time, 0.12, 1550, 1535, 0.048);
      resonance(time, 0.07, 2410, 2385, 0.027);
    },
    greeting(time) {
      resonance(time, 0.10, 390, 650, 0.09);
      resonance(time + 0.08, 0.22, 660, 360, 0.085);
      resonance(time + 0.09, 0.17, 1250, 730, 0.025);
    },
    reply(time) {
      resonance(time, 0.10, 420, 180, 0.09);
      rustle(time + 0.07, 0.075, 2600, 4900, 0.28);
      rustle(time + 0.12, 0.145, 3400, 1400, 0.26);
    },
    return(time) {
      resonance(time, 0.17, 143, 56, 0.15);
      rustle(time, 0.14, 1150, 320, 0.27);
      resonance(time + 0.34, 0.21, 135, 61, 0.12);
      rustle(time + 0.34, 0.15, 1050, 370, 0.20);
    },
    independent(time) {
      glass(time, 0.077);
      resonance(time + 0.18, 0.65, 2700, 2695, 0.021);
    },
  };

  function playSound(name) {
    if (!noiseBuffer || soundContext.state !== 'running') return;
    sounds[name](soundContext.currentTime);
  }

  function say(text, duration = 2200) {
    const toast = $('toast');
    toast.textContent = text;
    toast.classList.remove('hidden');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => toast.classList.add('hidden'), duration);
  }
  function setTracking(found) {
    tracking = found;
    const canChoose = state.found.size === 3;
    trackedContent.setAttribute('visible', found);
    $('scanHint').classList.toggle('hidden', found);
    $('storyPanel').classList.toggle('hidden', !found);
    $('taskPanel').classList.toggle('hidden', !found || !state.greeted || canChoose || state.ending);
    $('endingPanel').classList.toggle('hidden', !found || !canChoose || state.ending);
    if (!found) {
      pointer = null;
      turnGesture = null;
      dragLetter.style.transform = '';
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
  });
  targetRoot.addEventListener('targetLost', () => setTracking(false));

  let raycaster;
  function hitsShadow(x, y) {
    const mesh = shadowModel.getObject3D('mesh');
    if (!mesh || !scene.camera || !scene.canvas) return false;
    const bounds = scene.canvas.getBoundingClientRect();
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return false;
    const { THREE } = AFRAME;
    raycaster ||= new THREE.Raycaster();
    const point = new THREE.Vector2(
      (x - bounds.left) / bounds.width * 2 - 1,
      1 - (y - bounds.top) / bounds.height * 2
    );
    raycaster.setFromCamera(point, scene.camera);
    return raycaster.intersectObject(mesh, true).length > 0;
  }

  function greetShadow() {
    if (state.greeted) return;
    state.greeted = true;
    shadowModel.pause();
    shadowModel.object3D.rotation.y = 0;
    character.setAttribute('animation__greet', 'property: position; from: 0 0.03 0.15; to: 0 0.07 0.15; dur: 230; dir: alternate; loop: 1; easing: easeOutQuad');
    playSound('greeting');
    $('storyText').textContent = '“今天能借我一点时间吗？我本来想写上原因，却把那一页藏起来了。你愿意先看看我留下的东西吗？”';
    setTracking(true);
  }

  const arScreen = $('arScreen');
  let turnGesture = null;
  arScreen.addEventListener('pointerdown', (event) => {
    if (!tracking || state.ending || turnGesture ||
        event.target.closest('button, header, .story-panel, .task-panel, .ending-panel, .toast')) return;
    if (!hitsShadow(event.clientX, event.clientY)) return;
    turnGesture = {
      id: event.pointerId, x: event.clientX, y: event.clientY, moved: false,
      rotation: shadowModel.object3D.rotation.y,
    };
    arScreen.setPointerCapture(event.pointerId);
  });
  arScreen.addEventListener('pointermove', (event) => {
    if (turnGesture?.id !== event.pointerId) return;
    const movement = event.clientX - turnGesture.x;
    if (Math.abs(movement) < 6 && !turnGesture.moved) return;
    if (!turnGesture.moved) {
      turnGesture.moved = true;
      shadowModel.pause();
    }
    shadowModel.object3D.rotation.y = (turnGesture.rotation + movement * 0.022) % (2 * Math.PI);
  });
  arScreen.addEventListener('pointerup', (event) => {
    if (turnGesture?.id !== event.pointerId) return;
    const tap = !turnGesture.moved && Math.hypot(event.clientX - turnGesture.x, event.clientY - turnGesture.y) < 8;
    turnGesture = null;
    if (tap && tracking) greetShadow();
  });
  arScreen.addEventListener('lostpointercapture', (event) => {
    if (turnGesture?.id === event.pointerId) turnGesture = null;
  });

  function updateProgress() {
    $('progressText').textContent = `${state.found.size} / 3`;
    if (state.found.size === 3) {
      $('storyText').append(document.createElement('br'), '“现在你知道我为什么请假了。你想对我说什么？”');
      setTracking(tracking);
    }
  }
  function finishEnding(kind) {
    if (!tracking || state.ending) return;
    state.ending = true;
    playSound('reply');
    $('receivedLetter').setAttribute('visible', true);
    $('endingPanel').classList.add('hidden');
    $('storyPanel').classList.remove('hidden');
    if (kind === 'return') {
      $('chapterLabel').textContent = '结局 A · 约好明天见';
      $('storyText').textContent = '“好。我先到的话，就给你留个位置。”';
    } else {
      $('chapterLabel').textContent = '结局 B · 送它出发';
      $('storyText').textContent = '“那我想先去看看操场的星星，再去窗边。回来的时候，我有两件事可以讲给你听了。”';
    }
    const destination = kind === 'independent' ? '0.27 0.20 0.08' : '-0.32 0.10 0.12';
    character.setAttribute('animation', `property: position; to: ${destination}; dur: 1350; delay: 650; easing: easeInOutQuad`);
    character.setAttribute('animation__depart', 'property: scale; to: 0.05 0.05 0.05; dur: 500; delay: 1500; easing: easeInQuad');
    state.endingTimer = window.setTimeout(() => {
      if (tracking) playSound(kind);
      character.setAttribute('visible', false);
      $('farewellStar').setAttribute('visible', true);
      const caption = kind === 'return'
        ? '这一次，你们约好在窗边见。'
        : '请假条上没有写归期。落款还是你的影子。';
      $('storyText').append(document.createElement('br'), caption);
    }, 2000);
  }

  document.querySelectorAll('.reason-button').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.reason;
      if (!tracking || state.found.has(key)) return;
      state.found.add(key);
      $('chapterLabel').textContent = '第二幕 · 读懂请假条';
      playSound(key);
      button.classList.add('done');
      button.setAttribute('aria-pressed', 'true');
      props[key].setAttribute('visible', 'true');
      if (key === 'seed') {
        $('seedSprout').setAttribute('animation__grow', 'property: scale; from: 0.2 0.12 0.2; to: 1 1 1; dur: 710; easing: easeOutQuad');
      }
      const lines = {
        seed: '“我在窗边埋了一粒种子。每天早上，我刚想停下来看看，你就背着书包走了。明天早上，我想自己去看看它。”',
        moon: '“昨晚我看见操场那边亮着一颗星。我想绕过去看看，可你的脚已经转弯了。那是我第一次想走一条自己的路。”',
        note: '“我原本写的是‘明天我想自己走’，后来改成了‘请假一天’。我怕你以为，我不想再跟你做朋友了。”',
      };
      $('storyText').textContent = lines[key];
      if (state.found.size === 3) {
        $('chapterLabel').textContent = '第三幕 · 给影子回信';
      }
      updateProgress();
    });
  });

  const dragLetter = $('dragLetter');
  const dragArea = $('dragArea');
  const dropZone = $('dropZone');
  const returnEnding = $('returnEnding');
  const independentEnding = $('independentEnding');
  let pointer = null;
  dragLetter.addEventListener('pointerdown', (event) => {
    if (!tracking || !state.reply || state.ending) return;
    pointer = event.pointerId;
    dragLetter.setPointerCapture(pointer);
    dragLetter.dataset.startX = String(event.clientX);
    dragLetter.dataset.startY = String(event.clientY);
  });
  dragLetter.addEventListener('pointermove', (event) => {
    if (pointer !== event.pointerId) return;
    const dx = event.clientX - Number(dragLetter.dataset.startX);
    const dy = event.clientY - Number(dragLetter.dataset.startY);
    dragLetter.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  dragLetter.addEventListener('pointerup', (event) => {
    if (pointer !== event.pointerId) return;
    pointer = null;
    const letterBox = dragLetter.getBoundingClientRect();
    const targetBox = dropZone.getBoundingClientRect();
    const overlap = letterBox.left < targetBox.right && letterBox.right > targetBox.left && letterBox.top < targetBox.bottom && letterBox.bottom > targetBox.top;
    dragLetter.style.transform = '';
    if (overlap || hitsShadow(event.clientX, event.clientY)) {
      finishEnding(state.reply);
    } else {
      say('把回信拖到镜头里的猫影，或右侧的「猫影」。');
    }
  });
  dragLetter.addEventListener('pointercancel', () => { pointer = null; dragLetter.style.transform = ''; });

  function chooseReply(kind, button) {
    if (!tracking || state.ending) return;
    state.reply = kind;
    returnEnding.setAttribute('aria-pressed', String(kind === 'return'));
    independentEnding.setAttribute('aria-pressed', String(kind === 'independent'));
    $('replyText').textContent = button.textContent;
    dragArea.classList.remove('hidden');
  }
  returnEnding.addEventListener('click', () => chooseReply('return', returnEnding));
  independentEnding.addEventListener('click', () => chooseReply('independent', independentEnding));
  dragLetter.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (state.reply) finishEnding(state.reply);
  });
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
    state.found.clear(); state.greeted = false; state.reply = null; state.ending = false;
    document.querySelectorAll('.reason-button').forEach((button) => {
      button.classList.remove('done');
      button.setAttribute('aria-pressed', 'false');
    });
    Object.values(props).forEach((prop) => prop.setAttribute('visible', 'false'));
    $('seedSprout').removeAttribute('animation__grow');
    character.removeAttribute('animation');
    character.removeAttribute('animation__depart');
    character.removeAttribute('animation__greet');
    shadowModel.object3D.rotation.y = -Math.PI / 12;
    shadowModel.play();
    character.setAttribute('position', '0 0.03 0.15');
    character.setAttribute('scale', '1 1 1');
    character.setAttribute('visible', true);
    $('farewellStar').setAttribute('visible', false);
    $('receivedLetter').setAttribute('visible', false);
    dragArea.classList.add('hidden');
    dragLetter.style.transform = '';
    returnEnding.setAttribute('aria-pressed', 'false');
    independentEnding.setAttribute('aria-pressed', 'false');
    $('progressText').textContent = '0 / 3';
    $('chapterLabel').textContent = '第一幕 · 请假条';
    $('storyText').textContent = openingLine;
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
