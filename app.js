(() => {
  const $ = (id) => document.getElementById(id);
  const state = { found: new Set(), greeted: false, reply: null, ending: false,
    trail: 'locked', farewell: 'hidden', toastTimer: 0, sceneTimer: 0 };
  const startButton = $('startButton');
  const scene = $('arScene');
  const targetRoot = $('targetRoot');
  const trackedContent = $('trackedContent');
  const props = { seed: $('propSeed'), moon: $('propMoon') };
  const character = $('shadowCharacter');
  const shadowModel = $('shadowModel');
  const shadowTurn = $('shadowTurn');
  const hiddenLetter = $('hiddenLetter');
  const footprints = $('footprints');
  const farewellNote = $('farewellNote');
  const hiddenClue = $('hiddenClue');
  const stars = [$('starOne'), $('starTwo')];
  const litStars = new Set();
  let activeClue = null;
  const openingLine = $('storyText').textContent;
  let soundContext;
  let noiseBuffer;
  let cameraState = 'closed';
  let hasScanned = false;
  let tracking = false;
  let hallwayTimer = 0;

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
    hallway(time) {
      rustle(time, 0.17, 350, 190, 0.045, 0.031);
      resonance(time + 0.08, 0.21, 153, 88, 0.035);
      rustle(time + 0.38, 0.13, 310, 160, 0.030, 0.022);
      resonance(time + 0.49, 0.23, 127, 67, 0.021);
    },
    leaf(time) {
      rustle(time, 0.11, 2200, 1150, 0.18);
      rustle(time + 0.06, 0.14, 1270, 680, 0.13);
    },
    heartbeat(time) {
      resonance(time, 0.20, 112, 63, 0.14);
      resonance(time + 0.29, 0.23, 105, 57, 0.105);
    },
    lantern(time) {
      glass(time, 0.075);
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

  function updateAmbience() {
    if (!tracking || state.ending || state.found.size === 3) {
      window.clearTimeout(hallwayTimer);
      hallwayTimer = 0;
      return;
    }
    if (hallwayTimer) return;
    hallwayTimer = window.setTimeout(() => {
      hallwayTimer = 0;
      playSound('hallway');
      updateAmbience();
    }, 4200 + Math.random() * 7000);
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
    updateAmbience();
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
  function hits(element, x, y) {
    if (!element || !scene.camera || !scene.canvas) return false;
    const bounds = scene.canvas.getBoundingClientRect();
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return false;
    const { THREE } = AFRAME;
    raycaster ||= new THREE.Raycaster();
    const point = new THREE.Vector2(
      (x - bounds.left) / bounds.width * 2 - 1,
      1 - (y - bounds.top) / bounds.height * 2
    );
    raycaster.setFromCamera(point, scene.camera);
    return raycaster.intersectObject(element, true).length > 0;
  }
  function hitsShadow(x, y) {
    return hits(shadowModel.getObject3D('mesh'), x, y);
  }
  function hitsProp(entity, event) {
    return hits(entity.object3D, event.clientX, event.clientY);
  }

  function greetShadow() {
    if (state.greeted) return;
    state.greeted = true;
    shadowModel.pause();
    shadowModel.object3D.rotation.y = 0;
    character.setAttribute('animation__greet', 'property: position; from: 0 0.03 0.15; to: 0 0.07 0.15; dur: 230; dir: alternate; loop: 1; easing: easeOutQuad');
    playSound('greeting');
    $('storyText').textContent = '“你回来找我了？我有件事，没敢写在请假条上。先看看我留下的种子和星光吧。”';
    setTracking(true);
  }

  const arScreen = $('arScreen');
  let turnGesture = null;
  arScreen.addEventListener('pointerdown', (event) => {
    if (!tracking || turnGesture ||
        event.target.closest('button, header, .story-panel, .task-panel, .ending-panel, .toast')) return;
    const action = getSceneAction(event);
    if (!action && (state.ending || state.trail === 'walking')) return;
    if (action) {
      turnGesture = { id: event.pointerId, x: event.clientX, y: event.clientY, action };
      arScreen.setPointerCapture(event.pointerId);
      return;
    }
    if (!hitsShadow(event.clientX, event.clientY)) return;
    turnGesture = {
      id: event.pointerId, x: event.clientX, y: event.clientY, moved: false,
      rotation: shadowTurn.object3D.rotation.y,
    };
    arScreen.setPointerCapture(event.pointerId);
  });
  arScreen.addEventListener('pointermove', (event) => {
    if (turnGesture?.id !== event.pointerId || turnGesture.action) return;
    const movement = event.clientX - turnGesture.x;
    if (Math.abs(movement) < 6 && !turnGesture.moved) return;
    if (!turnGesture.moved) {
      turnGesture.moved = true;
      shadowModel.pause();
    }
    shadowTurn.object3D.rotation.y = (turnGesture.rotation + movement * 0.022) % (2 * Math.PI);
  });
  arScreen.addEventListener('pointerup', (event) => {
    if (turnGesture?.id !== event.pointerId) return;
    const tap = !turnGesture.moved && Math.hypot(event.clientX - turnGesture.x, event.clientY - turnGesture.y) < 8;
    const action = turnGesture.action;
    turnGesture = null;
    if (tap && tracking) (action || greetShadow)();
  });
  arScreen.addEventListener('lostpointercapture', (event) => {
    if (turnGesture?.id === event.pointerId) turnGesture = null;
  });

  function getSceneAction(event) {
    if (state.farewell === 'ready' && hitsProp(farewellNote, event)) return openFarewell;
    if (state.farewell === 'opened' && hitsProp(farewellNote, event)) return flipFarewell;
    if (activeClue === 'seed' && hitsProp(props.seed, event)) return uncoverSeed;
    if (activeClue === 'moon') {
      const star = stars.find((item) => !litStars.has(item) && hitsProp(item, event));
      if (star) return () => lightStar(star);
    }
    if (state.trail === 'ready' && hitsProp(footprints, event)) return followFootprints;
    if (state.trail === 'walked' && !state.found.has('note') &&
        Math.cos(shadowTurn.object3D.rotation.y) < -0.35 && hitsProp(hiddenLetter, event)) return openHiddenLetter;
    return null;
  }

  function followFootprints() {
    state.trail = 'walking';
    $('storyText').textContent = '“以前你一走，我就得跟上。你看。”';
    character.removeAttribute('animation__greet');
    character.setAttribute('animation__walk', 'property: position; from: 0 0.03 0.15; to: 0.12 0.06 0.16; dur: 1250; easing: easeInOutSine');
    playSound('return');
    state.sceneTimer = window.setTimeout(() => {
      if (tracking) playSound('moon');
      state.trail = 'walked';
      footprints.setAttribute('visible', false);
      hiddenLetter.setAttribute('visible', true);
      hiddenClue.querySelector('small').textContent = '转到背面，再点纸条';
      $('storyText').textContent = '“那天我想停下来看看，你的脚却已经转弯了。后来我才写了请假条。还有一句没写完，藏在我背后。”';
    }, 1500);
  }

  function openHiddenLetter() {
    state.found.add('note');
    hiddenClue.classList.add('done');
    hiddenLetter.setAttribute('visible', false);
    playSound('note');
    $('chapterLabel').textContent = '第三幕 · 给影子回信';
    $('storyText').textContent = '“我原本写的是‘明天我想自己走’，后来只敢写‘请假一天’。如果我明天不跟着你，你还会来找我吗？”';
    updateProgress();
  }

  function openFarewell() {
    state.farewell = 'opened';
    playSound('note');
    farewellNote.setAttribute('animation__open', 'property: scale; to: 1.5 1.5 1.5; dur: 310; easing: easeOutQuad');
    farewellNote.setAttribute('rotation', '0 0 0');
    $('chapterLabel').textContent = '尾声 · 影子的便条';
    $('storyText').textContent = state.reply === 'return'
      ? '“我先到的话，就给你留个位置。”'
      : '“等我回来，我想告诉你，操场那边的星星是什么样的。”';
    $('storyText').append(document.createElement('br'), '再点一下，看看便条背面。');
  }

  function flipFarewell() {
    state.farewell = 'flipped';
    const atWindow = state.reply === 'return';
    $(atWindow ? 'windowSketch' : 'schoolSketch').setAttribute('visible', true);
    farewellNote.setAttribute('animation__flip', 'property: rotation; from: 0 0 0; to: 0 180 0; dur: 420; easing: easeInOutQuad');
    playSound('leaf');
    $('storyText').textContent = atWindow
      ? '便条背面画着一盆嫩芽，旁边留了两个位置。'
      : '便条背面画着操场的看台，上面有一颗歪歪的星。';
    $('storyText').append(document.createElement('br'), '体验结束');
  }

  function updateProgress() {
    $('progressText').textContent = `${state.found.size} / 3`;
    if (state.found.size === 3) {
      setTracking(tracking);
    }
  }
  function finishEnding(kind) {
    if (!tracking || state.ending) return;
    state.ending = true;
    playSound('heartbeat');
    updateAmbience();
    $('endingPanel').classList.add('hidden');
    $('storyText').textContent = '影子伸出爪子，又停了一下。';
    character.removeAttribute('animation__walk');
    shadowTurn.object3D.rotation.y = 0;
    character.setAttribute('animation__hesitate', 'property: position; to: 0.09 0.06 0.12; dur: 360; easing: easeOutSine');
    state.sceneTimer = window.setTimeout(() => acceptReply(kind), 700);
  }

  function acceptReply(kind) {
    character.removeAttribute('animation__hesitate');
    if (tracking) {
      playSound('reply');
      playSound('lantern');
    }
    $('receivedLetter').setAttribute('visible', true);
    $('lanternGlow').setAttribute('animation__answer', 'property: material.emissiveIntensity; from: 0.65; to: 1.25; dur: 450');
    $('chapterLabel').textContent = kind === 'return' ? '结局 A · 约好明天见' : '结局 B · 送它出发';
    $('storyText').textContent = kind === 'return' ? '“好，明天在窗边见。”' : '“好，那我先去看看操场那颗星。”';
    const destination = kind === 'independent' ? '0.27 0.20 0.08' : '-0.32 0.10 0.12';
    character.setAttribute('animation', `property: position; to: ${destination}; dur: 1350; delay: 650; easing: easeInOutQuad`);
    character.setAttribute('animation__depart', 'property: scale; to: 0.05 0.05 0.05; dur: 500; delay: 1500; easing: easeInQuad');
    state.sceneTimer = window.setTimeout(() => {
      if (tracking) playSound(kind);
      character.setAttribute('visible', false);
      $('farewellStar').setAttribute('visible', true);
      farewellNote.setAttribute('visible', true);
      state.farewell = 'ready';
      $('storyText').textContent = '猫影走了，石台上多了一张便条。点开看看。';
    }, 2000);
  }

  function completeClue(key, text) {
    activeClue = null;
    state.found.add(key);
    const button = document.querySelector(`[data-reason="${key}"]`);
    button.classList.add('done');
    button.setAttribute('aria-pressed', 'true');
    $('storyText').textContent = text;
    if (state.found.size === 2) {
      state.trail = 'ready';
      footprints.setAttribute('visible', true);
      hiddenClue.querySelector('small').textContent = '先看脚印';
      $('storyText').append(document.createElement('br'), '点石台旁的脚印，看看那天发生了什么。');
    }
    updateProgress();
  }

  function uncoverSeed() {
    $('dryLeaf').setAttribute('animation__lift', 'property: position; to: -0.09 0.034 0.024; dur: 480; easing: easeOutQuad');
    $('seedSprout').setAttribute('visible', true);
    $('seedSprout').setAttribute('animation__grow', 'property: scale; from: 0.2 0.12 0.2; to: 1 1 1; dur: 710; easing: easeOutQuad');
    playSound('leaf');
    completeClue('seed', '“原来已经发芽了。我每天经过窗边，却一次都没来得及仔细看。”');
  }

  function lightStar(star) {
    litStars.add(star);
    star.setAttribute('material', 'color', '#ffe1a0');
    star.setAttribute('material', 'emissiveIntensity', 0.78);
    playSound('moon');
    if (litStars.size < 2) {
      $('storyText').textContent = '一颗亮了。再点另一颗，看看它们会连到哪里。';
      return;
    }
    $('starRoute').setAttribute('visible', true);
    completeClue('moon', '“我就想去那边的看台。上次只看了一眼，还不知道从哪边能走过去。”');
  }

  document.querySelectorAll('[data-reason]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.reason;
      if (!tracking || state.found.has(key)) return;
      if (activeClue) {
        say(activeClue === 'seed' ? '点镜头里的花盆，拨开枯叶。' : '点镜头里的两颗小星星。');
        return;
      }
      activeClue = key;
      $('chapterLabel').textContent = '第二幕 · 读懂请假条';
      playSound(key);
      props[key].setAttribute('visible', 'true');
      const lines = {
        seed: '“我在窗边埋了一粒种子。能帮我拨开枯叶吗？” 点镜头里的花盆。',
        moon: '“昨晚操场那边亮着两颗星。你能帮我把它们点亮吗？” 点镜头里的两颗小星星。',
      };
      $('storyText').textContent = lines[key];
    });
  });
  hiddenClue.addEventListener('click', () => {
    if (state.found.has('note')) return;
    if (state.trail === 'walked') say('在猫影身上左右拖动，找到背后的纸条再点开。');
    else if (state.trail === 'ready') followFootprints();
    else if (state.trail === 'locked') say('先看看种子和星光。');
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
    window.clearTimeout(state.sceneTimer);
    returnToIntro();
    try { scene.systems['mindar-image-system']?.stop(); } catch (error) {
      console.warn('Camera stop failed:', error);
      window.location.reload();
      return;
    }
    state.found.clear(); state.greeted = false; state.reply = null; state.ending = false;
    state.trail = 'locked';
    state.farewell = 'hidden';
    activeClue = null;
    litStars.clear();
    for (const star of stars) {
      star.setAttribute('material', 'color', '#9db6dc');
      star.setAttribute('material', 'emissiveIntensity', 0.08);
    }
    for (const id of ['seedSprout', 'starRoute', 'windowSketch', 'schoolSketch']) $(id).setAttribute('visible', false);
    $('dryLeaf').removeAttribute('animation__lift');
    $('dryLeaf').setAttribute('position', '0 0.011 0.029');
    hiddenClue.querySelector('small').textContent = '藏在猫影背后';
    for (const prop of [hiddenLetter, footprints, farewellNote]) prop.setAttribute('visible', false);
    farewellNote.setAttribute('rotation', '0 0 -8');
    farewellNote.removeAttribute('animation__open');
    farewellNote.removeAttribute('animation__flip');
    farewellNote.setAttribute('scale', '1 1 1');
    $('lanternGlow').removeAttribute('animation__answer');
    $('lanternGlow').setAttribute('material', 'emissiveIntensity', 0.65);
    document.querySelectorAll('.reason-button').forEach((button) => {
      button.classList.remove('done');
      button.setAttribute('aria-pressed', 'false');
    });
    Object.values(props).forEach((prop) => prop.setAttribute('visible', 'false'));
    $('seedSprout').removeAttribute('animation__grow');
    character.removeAttribute('animation');
    character.removeAttribute('animation__depart');
    character.removeAttribute('animation__greet');
    character.removeAttribute('animation__walk');
    character.removeAttribute('animation__hesitate');
    shadowTurn.object3D.rotation.y = 0;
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
