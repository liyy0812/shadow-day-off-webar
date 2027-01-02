(() => {
  const $ = (id) => document.getElementById(id);
  const state = { found: new Set(), hasStar: false, ending: false, toastTimer: 0 };
  const startButton = $('startButton');
  const scene = $('arScene');
  const targetRoot = $('targetRoot');
  const props = { seed: $('propSeed'), note: $('propNote'), moon: $('propMoon') };

  function say(text, duration = 2200) {
    const toast = $('toast');
    toast.textContent = text;
    toast.classList.remove('hidden');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => toast.classList.add('hidden'), duration);
  }
  function revealStory() {
    $('scanHint').classList.add('hidden');
    $('storyPanel').classList.remove('hidden');
    $('taskPanel').classList.remove('hidden');
    say('找到了！影子把三件小东西藏在请假条里。');
  }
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
    if (state.ending) return;
    state.ending = true;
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
    $('shadowCharacter').setAttribute('animation', 'property: position; to: 0 0.35 0.15; dur: 900; easing: easeInOutQuad');
    window.setTimeout(() => {
      if (kind === 'independent') $('shadowCharacter').setAttribute('visible', 'false');
      else $('shadowCharacter').setAttribute('animation', 'property: position; to: 0 0.05 0.15; dur: 900; easing: easeInOutQuad');
    }, 1200);
  }

  document.querySelectorAll('.reason-button').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.reason;
      if (state.found.has(key)) return;
      state.found.add(key);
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
      dragArea.classList.add('received');
      $('shadowStar').setAttribute('visible', 'true');
      $('shadowOutline').setAttribute('visible', 'true');
      $('lightPulse').setAttribute('visible', 'true');
      $('lightPulse').setAttribute('animation__expand', 'property: scale; from: 0.45 0.45 1; to: 2.6 2.6 1; dur: 950; loop: 2; easing: easeOutCubic');
      $('lightPulse').setAttribute('animation__fade', 'property: material.opacity; from: 0.95; to: 0; dur: 950; loop: 2; easing: easeOutQuad');
      $('shadowStar').setAttribute('animation__spark', 'property: scale; from: 0.75 0.75 1; to: 1.45 1.45 1; dur: 520; dir: alternate; loop: 3; easing: easeOutQuad');
      $('shadowOutline').setAttribute('animation__breathe', 'property: scale; from: 1 1 1; to: 1.09 1.09 1; dur: 800; dir: alternate; loop: 2; easing: easeInOutSine');
      $('shadowSprite').setAttribute('animation__shine', 'property: scale; to: 1.12 1.12 1; dur: 420; dir: alternate; loop: 2; easing: easeOutQuad');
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
  $('closeButton').addEventListener('click', async () => {
    try { await scene.systems['mindar-image-system']?.stop(); } catch (_) {}
    state.found.clear(); state.hasStar = false; state.ending = false;
    document.querySelectorAll('.reason-button').forEach((button) => button.classList.remove('done'));
    Object.values(props).forEach((prop) => prop.setAttribute('visible', 'false'));
    $('shadowCharacter').setAttribute('visible', 'true');
    $('shadowCharacter').removeAttribute('animation');
    $('shadowStar').setAttribute('visible', 'false');
    $('shadowStar').removeAttribute('animation__spark');
    $('shadowOutline').setAttribute('visible', 'false'); $('shadowOutline').removeAttribute('animation__breathe');
    $('lightPulse').setAttribute('visible', 'false'); $('lightPulse').removeAttribute('animation__expand'); $('lightPulse').removeAttribute('animation__fade'); $('lightPulse').setAttribute('material', 'shader: flat; transparent: true; side: double; opacity: 0.95');
    $('dragStar').textContent = '✦'; $('dragStar').style.pointerEvents = '';
    $('dragArea').classList.remove('received'); $('dragStar').style.transform = '';
    $('progressText').textContent = '0 / 3';
    $('chapterLabel').textContent = '第一幕 · 请假条';
    $('storyText').textContent = '“我不想再只做别人的影子了。你能帮我找到三个独立生活的理由吗？”';
    $('endingPanel').classList.add('hidden'); $('taskPanel').classList.add('hidden'); $('storyPanel').classList.add('hidden');
    $('scanHint').classList.remove('hidden');
    $('arScreen').classList.add('hidden'); $('intro').classList.remove('hidden');
  });

  startButton.addEventListener('click', async () => {
    $('intro').classList.add('hidden');
    $('arScreen').classList.remove('hidden');
    try {
      const tracker = scene.systems['mindar-image-system'];
      targetRoot.addEventListener('targetFound', revealStory, { once: true });
      // Refresh the renderer after the AR screen becomes visible.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      scene.resize?.();
      window.dispatchEvent(new Event('resize'));
      await tracker.start();
    } catch (error) {
      $('arScreen').classList.add('hidden'); $('intro').classList.remove('hidden');
      alert('相机启动失败。请使用 HTTPS 链接，并在浏览器里允许相机权限后重试。');
      console.error(error);
    }
  });
})();
