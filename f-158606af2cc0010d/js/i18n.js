/* IRON FIST — i18n (Korean primary, EN toggle) */
(function () {
  'use strict';
  const DICT = {
    ko: {
      subtitle: '아이언 피스트 · 2D 대전 격투',
      mode: '모드', diff: '난이도', stage: '스테이지',
      mode1p: '1P VS AI', mode2p: '2P 대전',
      easy: '쉬움', normal: '보통', hard: '어려움',
      alley: '네온 골목', rooftop: '옥상 노을',
      startSub: '시작', start: 'FIGHT START',
      pickP1: 'P1 선택', pickP2Hint: 'P1 선택 (P2는 다른 캐릭터)',
      jinName: '진', kaiName: '카이',
      jinTag: '태권도 · 스트라이커', kaiTag: '무에타이 · 파워',
      jinEn: 'JIN', kaiEn: 'KAI',
      spd: '스피드', pwr: '파워',
      keysHint: '1P: WASD + F 약 · G 강 · H 가드 · J 필살   |   2P: 방향키 + U I O P (또는 1 2 3 0)   |   뒤로 누르면 자동 가드',
      touchHintGuard: '뒤로 누르거나 가드 버튼으로 막아요',
      touchHint2p: '2P 대전은 키보드로 플레이해요 (터치 조작은 P1 전용)',
      fight: 'FIGHT!', round: 'ROUND', finalRound: 'FINAL ROUND',
      ko: 'K.O.', timeOver: 'TIME OVER',
      youWin: 'YOU WIN', youLose: 'YOU LOSE',
      p1Win: 'PLAYER 1 WIN', p2Win: 'PLAYER 2 WIN', draw: 'DRAW',
      perfect: 'PERFECT!',
      rematch: '재대결', changeChar: '캐릭터 선택',
      light: '약', heavy: '강', guard: '가드', special: '필살',
      max: 'MAX', rotateHint: '가로로 돌리면 더 쾌적해요', close: '닫기',
      rotateToLand: '가로 보기', rotateToPort: '세로', rotateForced: '가로 보기 모드',
      rotAriaLand: '강제 가로 보기로 회전', rotAriaPort: '세로 화면으로 되돌리기',
      loading: '불러오는 중', hit: 'HIT',
      rounds: 'R', super: '필살 게이지'
    },
    en: {
      subtitle: 'IRON FIST · 2D ARCADE FIGHTER',
      mode: 'MODE', diff: 'DIFFICULTY', stage: 'STAGE',
      mode1p: '1P VS AI', mode2p: 'LOCAL 2P',
      easy: 'EASY', normal: 'NORMAL', hard: 'HARD',
      alley: 'NEON ALLEY', rooftop: 'ROOFTOP SUNSET',
      startSub: 'START', start: 'FIGHT START',
      pickP1: 'PICK P1', pickP2Hint: 'Pick P1 (P2 gets the rival)',
      jinName: 'JIN', kaiName: 'KAI',
      jinTag: 'Taekwondo · Striker', kaiTag: 'Muay Thai · Power',
      jinEn: 'JIN', kaiEn: 'KAI',
      spd: 'SPD', pwr: 'PWR',
      keysHint: '1P: WASD + F Light · G Heavy · H Guard · J Special   |   2P: Arrows + U I O P (or 1 2 3 0)   |   Hold Back to Guard',
      touchHintGuard: 'Hold Back or press Guard to block',
      touchHint2p: 'Local 2P is keyboard play (touch controls are P1 only)',
      fight: 'FIGHT!', round: 'ROUND', finalRound: 'FINAL ROUND',
      ko: 'K.O.', timeOver: 'TIME OVER',
      youWin: 'YOU WIN', youLose: 'YOU LOSE',
      p1Win: 'PLAYER 1 WIN', p2Win: 'PLAYER 2 WIN', draw: 'DRAW',
      perfect: 'PERFECT!',
      rematch: 'REMATCH', changeChar: 'CHARACTER SELECT',
      light: 'L', heavy: 'H', guard: 'G', special: 'SP',
      max: 'MAX', rotateHint: 'Rotate to landscape for a better view', close: 'CLOSE',
      rotateToLand: 'Landscape', rotateToPort: 'Portrait', rotateForced: 'LANDSCAPE VIEW',
      rotAriaLand: 'Force landscape view', rotAriaPort: 'Back to portrait view',
      loading: 'LOADING', hit: 'HIT',
      rounds: 'R', super: 'SUPER'
    }
  };
  let lang = 'ko';
  try { lang = localStorage.getItem('ironfist_lang') === 'en' ? 'en' : 'ko'; } catch (e) {}
  const I18N = {
    get lang() { return lang; },
    t(key) { return (DICT[lang] && DICT[lang][key]) || DICT.ko[key] || key; },
    set(l) { lang = (l === 'en') ? 'en' : 'ko'; try { localStorage.setItem('ironfist_lang', lang); } catch (e) {} I18N.apply(); },
    toggle() { I18N.set(lang === 'ko' ? 'en' : 'ko'); },
    apply() {
      document.body.classList.toggle('lang-en', lang === 'en');
      document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = I18N.t(el.getAttribute('data-i18n')); });
      document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.setAttribute('placeholder', I18N.t(el.getAttribute('data-i18n-ph'))); });
      window.dispatchEvent(new CustomEvent('ironfist:lang'));
    }
  };
  window.IF = window.IF || {};
  window.IF.I18N = I18N;
})();
