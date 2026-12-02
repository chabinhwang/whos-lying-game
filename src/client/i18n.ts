import { useCallback, useEffect, useState } from 'react';
import type { ApiErrorCode, Difficulty, Lang, LText, Pattern, SourceKind, Verdict } from '../shared/api';
import { isLang } from '../shared/api';

export const LANG_LABELS: Record<Lang, string> = { en: 'EN', ko: '한', ja: '日', zh: '中' };
export const LANG_NAMES: Record<Lang, string> = { en: 'English', ko: '한국어', ja: '日本語', zh: '中文' };

const STORAGE_KEY = 'whos-lying:lang';

const detect = (): Lang => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch {
    // storage unavailable
  }
  const nav = (typeof navigator !== 'undefined' ? navigator.language : 'en').toLowerCase();
  if (nav.startsWith('ko')) return 'ko';
  if (nav.startsWith('ja')) return 'ja';
  if (nav.startsWith('zh')) return 'zh';
  return 'en';
};

/** Current language, kept in sync across the splash and game views of the same browser. */
export const useLang = (): [Lang, (lang: Lang) => void] => {
  const [lang, setLangState] = useState<Lang>(detect);
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang;
  }, [lang]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && isLang(e.newValue)) setLangState(e.newValue);
    };
    const onFocus = () => setLangState(detect());
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
    };
  }, []);
  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);
  return [lang, setLang];
};

export const tx = (text: LText, lang: Lang): string => text[lang] || text.en;

const S = {
  caseN: { en: 'Case #{n}', ko: '사건 #{n}', ja: '事件 #{n}', zh: '案件 #{n}' },
  start: { en: 'Start investigating', ko: '조사 시작', ja: '調査を始める', zh: '开始调查' },
  seeResult: { en: 'See your result', ko: '내 결과 보기', ja: '結果を見る', zh: '查看结果' },
  streakDays: { en: '{n}-day streak', ko: '{n}일 연속', ja: '{n}日連続', zh: '连续 {n} 天' },
  perfectCount: { en: '{n} perfect', ko: '완벽 {n}회', ja: 'パーフェクト {n}回', zh: '完美 {n} 次' },
  splashFooter: { en: 'New case every day · about a minute', ko: '매일 새 사건 · 1분 정도', ja: '毎日新しい事件・約1分', zh: '每天一个新案件 · 约一分钟' },
  friendLine: { en: 'A friend got “{verdict}” with {looks} look(s). Can you do better?', ko: '친구는 {looks}회 열람으로 “{verdict}”. 더 잘할 수 있나요?', ja: '友だちは{looks}回の閲覧で「{verdict}」。もっとうまくやれる？', zh: '朋友用 {looks} 次查看得到“{verdict}”。你能做得更好吗？' },
  language: { en: 'Language', ko: '언어', ja: '言語', zh: '语言' },
  loading: { en: 'Loading the case…', ko: '사건을 불러오는 중…', ja: '事件を読み込み中…', zh: '正在加载案件…' },
  retry: { en: 'Try again', ko: '다시 시도', ja: 'もう一度', zh: '重试' },
  question: { en: "Today's question", ko: '오늘의 질문', ja: '今日の問い', zh: '今日问题' },
  stepGut: { en: '1. Gut vote', ko: '1. 직감 추천', ja: '1. 直感で投票', zh: '1. 凭直觉投票' },
  stepInvestigate: { en: '2. Investigate', ko: '2. 조사', ja: '2. 調査', zh: '2. 调查' },
  stepSubmit: { en: '3. Accuse', ko: '3. 지목', ja: '3. 告発', zh: '3. 指认' },
  gutHelp: {
    en: 'Before digging in: upvote the comment you trust most. Signed-in votes add to the counts others see.',
    ko: '조사 전에 가장 믿음이 가는 댓글 하나를 추천하세요. 로그인한 사람의 추천은 다른 사람이 보는 추천 수에 더해져요.',
    ja: '調べる前に、いちばん信用できるコメントに高評価を。ログインした人の票は、ほかの人が見る評価数に加わります。',
    zh: '调查之前，先给你最信任的评论点赞。已登录用户的票会计入其他人看到的票数。',
  },
  investigateHelp: {
    en: 'Tap a name to see their profile, 📎 to open a source, ✏️ to see edits. Open as much as you like; how many you opened shows on your result.',
    ko: '닉네임을 누르면 프로필, 📎는 출처, ✏️는 수정 기록이 열려요. 마음껏 열어 보세요. 몇 개를 열었는지는 결과에 남아요.',
    ja: '名前でプロフィール、📎で出典、✏️で編集履歴が開きます。いくつでも開けます。開いた数は結果に残ります。',
    zh: '点名字看主页，点 📎 打开出处，点 ✏️ 看编辑记录。想看多少都行，打开的数量会显示在结果里。',
  },
  easyQuestion: {
    en: 'One of these comments is lying on purpose. Who is it?',
    ko: '이 댓글들 중 하나는 일부러 거짓말을 하고 있어요. 누구일까요?',
    ja: 'このコメントの中に、わざと嘘をついている人がいます。誰でしょう？',
    zh: '这些评论里有一条在故意说谎。是谁？',
  },
  modeEasy: { en: 'Easy', ko: '쉬움', ja: 'かんたん', zh: '简单' },
  modeDetective: { en: 'Detective', ko: '탐정', ja: '探偵', zh: '侦探' },
  modeEasyHint: { en: 'Find the liar', ko: '거짓말쟁이만 찾기', ja: '嘘つきを見つける', zh: '找出说谎者' },
  modeDetectiveHint: { en: 'Liar + proof', ko: '거짓말쟁이 + 근거', ja: '嘘つき＋証拠', zh: '说谎者＋证据' },
  modeLabel: { en: 'Mode', ko: '모드', ja: 'モード', zh: '模式' },
  easySolvedHint: { en: 'You found the liar.', ko: '거짓말한 사람을 찾았어요.', ja: '嘘をついた人を見つけました。', zh: '你找到了说谎者。' },
  opening: { en: 'Opening…', ko: '여는 중…', ja: '開いています…', zh: '正在打开…' },
  trust: { en: 'Trust', ko: '추천', ja: '信用する', zh: '信任' },
  yourGut: { en: 'Your gut vote', ko: '내 직감 추천', ja: 'あなたの直感票', zh: '你的直觉票' },
  votes: { en: '{n} votes', ko: '추천 {n}', ja: '{n} 票', zh: '{n} 票' },
  edited: { en: 'edited {time}', ko: '{time} 수정됨', ja: '{time} 編集', zh: '{time} 已编辑' },
  profile: { en: 'Profile', ko: '프로필', ja: 'プロフィール', zh: '主页' },
  looksUsed: { en: '{n} looks', ko: '열람 {n}회', ja: '閲覧 {n}回', zh: '查看 {n} 次' },
  looksUsedOne: { en: '1 look', ko: '열람 1회', ja: '閲覧 1回', zh: '查看 1 次' },
  trustLabel: { en: "Trust {author}'s comment", ko: '{author}의 댓글 추천', ja: '{author} のコメントを信用', zh: '信任 {author} 的评论' },
  suspectLabel: { en: "Suspect {author}'s comment", ko: '{author}의 댓글을 용의자로 지목', ja: '{author} のコメントを容疑者に', zh: '将 {author} 的评论设为嫌疑' },
  showArchive: { en: 'Show past cases', ko: '지난 사건 보기', ja: '過去の事件を見る', zh: '查看往期案件' },
  voteFirst: { en: 'Cast your gut vote first, then investigate.', ko: '먼저 직감 추천을 한 뒤 조사할 수 있어요.', ja: 'まず直感で投票してから調査できます。', zh: '先凭直觉投票，再开始调查。' },
  close: { en: 'Close', ko: '닫기', ja: '閉じる', zh: '关闭' },
  recentActivity: { en: 'Recent activity', ko: '최근 활동', ja: '最近の活動', zh: '最近动态' },
  fromCase: { en: 'from case #{n}', ko: '사건 #{n}에서', ja: '事件 #{n} より', zh: '来自案件 #{n}' },
  original: { en: 'Before edit · posted {time}', ko: '수정 전 · {time} 작성', ja: '編集前・{time} 投稿', zh: '编辑前 · {time} 发布' },
  current: { en: 'Now · edited {time}', ko: '현재 · {time} 수정', ja: '現在・{time} 編集', zh: '现在 · {time} 编辑' },
  editHistory: { en: 'Edit history', ko: '수정 기록', ja: '編集履歴', zh: '编辑记录' },
  evidenceBoard: { en: 'Evidence board', ko: '증거 보드', ja: '証拠ボード', zh: '证据板' },
  evidenceEmpty: { en: 'Open profiles, sources or edits. What you find lands here in time order.', ko: '프로필·출처·수정 기록을 열면 찾은 내용이 시간순으로 여기 모여요.', ja: 'プロフィール・出典・編集履歴を開くと、見つけた内容が時間順にここへ集まります。', zh: '打开主页、出处或编辑记录，找到的内容会按时间排在这里。' },
  suspect: { en: 'Suspect', ko: '용의자로 지목', ja: '容疑者にする', zh: '设为嫌疑人' },
  suspected: { en: 'Suspected', ko: '지목함', ja: '容疑者', zh: '已指认' },
  pickEvidence: { en: 'Use as proof', ko: '근거로 선택', ja: '証拠にする', zh: '作为证据' },
  pickedEvidence: { en: 'Proof', ko: '근거', ja: '証拠', zh: '证据' },
  pickPattern: { en: 'Hard case: what kind of lie was it?', ko: '어려움 사건: 어떤 종류의 거짓말인가요?', ja: '難しい事件：どんな種類の嘘？', zh: '困难案件：这是哪种谎言？' },
  accuse: { en: 'Accuse', ko: '지목하기', ja: '告発する', zh: '指认' },
  checking: { en: 'Checking…', ko: '확인 중…', ja: '確認中…', zh: '核对中…' },
  needSuspect: { en: 'Pick a suspect comment', ko: '용의자 댓글을 고르세요', ja: '容疑者のコメントを選んで', zh: '选择嫌疑评论' },
  needEvidence: { en: 'Pick proof from the board', ko: '증거 보드에서 근거를 고르세요', ja: '証拠ボードから証拠を選んで', zh: '从证据板选择证据' },
  needPattern: { en: 'Pick the kind of lie', ko: '거짓말 종류를 고르세요', ja: '嘘の種類を選んで', zh: '选择谎言类型' },
  resultTitle: { en: 'Case #{n} result', ko: '사건 #{n} 결과', ja: '事件 #{n} の結果', zh: '案件 #{n} 结果' },
  share: { en: 'Share result', ko: '결과 공유', ja: '結果をシェア', zh: '分享结果' },
  shareNote: { en: 'The card shows only what you opened and how it went, never who lied.', ko: '카드에는 연 항목과 판정만 나오고, 누가 거짓말했는지는 나오지 않아요.', ja: 'カードには開いた項目と結果だけが出て、誰が嘘をついたかは出ません。', zh: '卡片只显示你打开了什么和结果，不会透露谁在说谎。' },
  practice: { en: 'Play again (practice)', ko: '다시 풀기 (연습)', ja: 'もう一度解く（練習）', zh: '再玩一次（练习）' },
  practiceNote: { en: "Practice runs don't change your result, stats or streak.", ko: '연습은 내 결과, 통계, 연속 기록에 들어가지 않아요.', ja: '練習は結果・統計・連続記録に反映されません。', zh: '练习不会改变你的结果、统计和连续记录。' },
  practiceBadge: { en: 'Practice', ko: '연습', ja: '練習', zh: '练习' },
  practiceBanner: { en: 'Practice run: your first result stays as it is.', ko: '연습 중이에요. 처음 결과는 그대로 남아요.', ja: '練習中です。最初の結果はそのまま残ります。', zh: '练习中，你的第一次结果保持不变。' },
  practiceGutHelp: { en: 'Upvote the comment you trust most. Practice votes are not added to the counts.', ko: '가장 믿음이 가는 댓글 하나를 추천하세요. 연습 중 추천은 추천 수에 더해지지 않아요.', ja: 'いちばん信用できるコメントに投票してね。練習中の投票は票数に加わりません。', zh: '给你最信任的评论点赞。练习中的点赞不计入票数。' },
  practiceAgain: { en: 'Practice again', ko: '다시 연습', ja: 'もう一度練習', zh: '再练一次' },
  backToResult: { en: 'Back to my result', ko: '내 결과로 돌아가기', ja: '自分の結果に戻る', zh: '返回我的结果' },
  copied: { en: 'Result copied. Paste it in the comments!', ko: '결과를 복사했어요. 댓글에 붙여 넣어 보세요!', ja: '結果をコピーしました。コメントに貼り付けてね！', zh: '已复制结果，去评论区粘贴吧！' },
  shareFail: { en: 'Sharing is not available here.', ko: '여기서는 공유할 수 없어요.', ja: 'ここではシェアできません。', zh: '此处无法分享。' },
  saved: { en: 'Your result is saved.', ko: '결과를 저장했어요.', ja: '結果を保存しました。', zh: '结果已保存。' },
  notSaved: { en: "This result isn't saved yet. Log in to keep it, count it in the stats and start a streak.", ko: '아직 저장되지 않은 결과예요. 로그인하면 기록이 남고 통계와 연속 기록에 들어가요.', ja: 'この結果はまだ保存されていません。ログインすると記録が残り、統計と連続記録に入ります。', zh: '结果尚未保存。登录后会保存记录，并计入统计和连续记录。' },
  login: { en: 'Log in to save', ko: '로그인하고 저장', ja: 'ログインして保存', zh: '登录并保存' },
  yourPick: { en: 'Your accusation', ko: '내 지목', ja: 'あなたの告発', zh: '你的指认' },
  theAnswer: { en: 'The answer', ko: '정답', ja: '正解', zh: '答案' },
  liar: { en: 'Liar', ko: '거짓말한 사람', ja: '嘘をついた人', zh: '说谎者' },
  proof: { en: 'Proof', ko: '결정적 근거', ja: '決定的な証拠', zh: '关键证据' },
  kindOfLie: { en: 'Kind of lie', ko: '거짓말 종류', ja: '嘘の種類', zh: '谎言类型' },
  why: { en: 'Why', ko: '해설', ja: '解説', zh: '解析' },
  traps: { en: 'Traps', ko: '함정', ja: 'わな', zh: '陷阱' },
  timeline: { en: 'What really happened', ko: '사건 시간표', ja: '事件の時系列', zh: '事件时间线' },
  crowd: { en: 'How everyone did', ko: '다른 사람들은', ja: 'みんなの結果', zh: '大家的表现' },
  gutCrowd: { en: '{m} of {n} signed-in players trusted the liar before investigating.', ko: '로그인한 {n}명 중 {m}명이 조사 전에 거짓말한 댓글을 추천했어요.', ja: 'ログインした{n}人中{m}人が、調査前に嘘のコメントを信用しました。', zh: '{n} 位已登录玩家中有 {m} 位在调查前信任了说谎者。' },
  gutNone: { en: 'No signed-in gut votes yet.', ko: '아직 로그인한 사람의 직감 추천이 없어요.', ja: 'ログインした人の直感票はまだありません。', zh: '还没有已登录玩家的直觉票。' },
  firstDetective: { en: "You're the first signed-in detective on this case. Check back later.", ko: '이 사건의 첫 번째 탐정이에요. 나중에 다시 확인해 보세요.', ja: 'この事件で最初の探偵です。あとでまた見に来てね。', zh: '你是这个案件的第一位侦探，稍后再来看看。' },
  noPlayers: { en: 'No signed-in results yet. Yours could be the first.', ko: '아직 로그인한 사람의 결과가 없어요. 첫 기록이 되어 보세요.', ja: 'ログインした人の結果はまだありません。最初の記録になろう。', zh: '还没有已登录玩家的结果，你可以成为第一个。' },
  avgLooks: { en: 'Average looks: {n}', ko: '평균 열람: {n}회', ja: '平均閲覧: {n}回', zh: '平均查看：{n} 次' },
  players: { en: '{n} signed-in players', ko: '로그인한 {n}명', ja: 'ログインした{n}人', zh: '{n} 位已登录玩家' },
  spoiler: { en: 'Talking it over in the comments? Hide answers like >!this!< so others can still play.', ko: '댓글로 이야기할 땐 >!이렇게!< 스포일러로 가려 주세요. 다른 사람도 풀 수 있게요.', ja: 'コメントで話すときは >!こんなふうに!< ネタバレを隠してね。ほかの人も遊べるように。', zh: '在评论里讨论时，请用 >!这样!< 隐藏答案，让别人也能玩。' },
  comingUp: { en: 'Coming up', ko: '다음 사건', ja: '次の事件', zh: '下一案' },
  demoLabel: { en: 'Demo', ko: '시연', ja: 'デモ', zh: '演示' },
  nextDemoCase: { en: 'Play next case', ko: '다음 사건', ja: '次の事件をプレイ', zh: '进入下一案' },
  archive: { en: 'Past cases', ko: '지난 사건', ja: '過去の事件', zh: '往期案件' },
  archiveEmpty: { en: 'No past daily cases yet.', ko: '아직 지난 데일리 사건이 없어요.', ja: '過去のデイリー事件はまだありません。', zh: '还没有往期每日案件。' },
  open: { en: 'Open', ko: '열기', ja: '開く', zh: '打开' },
  you: { en: 'you', ko: '나', ja: 'あなた', zh: '你' },
  gutAvoided: { en: 'Your gut vote avoided the liar', ko: '직감 추천이 거짓말한 댓글을 피했어요', ja: '直感票は嘘のコメントを避けました', zh: '你的直觉票避开了说谎者' },
  gutFell: { en: 'Your gut vote went to the liar', ko: '직감 추천이 거짓말한 댓글로 갔어요', ja: '直感票は嘘のコメントに入りました', zh: '你的直觉票投给了说谎者' },
  time: { en: 'Time {t}', ko: '걸린 시간 {t}', ja: '時間 {t}', zh: '用时 {t}' },
  post: { en: 'Post', ko: '게시글', ja: '投稿', zh: '帖子' },
  comments: { en: '{n} comments · by votes', ko: '댓글 {n}개 · 추천순', ja: 'コメント {n}件・評価順', zh: '{n} 条评论 · 按票数' },
  noCase: { en: 'This post is not linked to a case.', ko: '이 게시글에는 사건이 연결되어 있지 않아요.', ja: 'この投稿には事件がつながっていません。', zh: '此帖子没有关联案件。' },
  genericError: { en: 'Something went wrong. Please try again.', ko: '문제가 생겼어요. 다시 시도해 주세요.', ja: '問題が発生しました。もう一度お試しください。', zh: '出了点问题，请重试。' },
} satisfies Record<string, LText>;

export type StringKey = keyof typeof S;

export const t = (lang: Lang, key: StringKey, vars: Record<string, string | number> = {}): string => {
  const singular = key === 'looksUsed' && vars.n === 1 ? 'looksUsedOne' : key;
  const template = S[singular][lang] || S[singular].en;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
};

export const WEEKDAYS: Record<Lang, string[]> = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  ko: ['일', '월', '화', '수', '목', '금', '토'],
  ja: ['日', '月', '火', '水', '木', '金', '土'],
  zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
};

export const DIFFICULTY_NAMES: Record<Difficulty, LText> = {
  easy: { en: 'Easy', ko: '쉬움', ja: 'やさしい', zh: '简单' },
  medium: { en: 'Medium', ko: '보통', ja: 'ふつう', zh: '中等' },
  hard: { en: 'Hard', ko: '어려움', ja: 'むずかしい', zh: '困难' },
};

export const VERDICT_NAMES: Record<Verdict, LText> = {
  perfect: { en: 'Perfect', ko: '완벽', ja: 'パーフェクト', zh: '完美' },
  solved: { en: 'Solved', ko: '해결', ja: '解決', zh: '破案' },
  partial: { en: 'Partly solved', ko: '부분 해결', ja: '一部解決', zh: '部分破案' },
  failed: { en: 'Fooled', ko: '실패', ja: '失敗', zh: '被骗了' },
};

export const VERDICT_HINTS: Record<Verdict, LText> = {
  perfect: { en: 'Right liar, right proof, right kind of lie.', ko: '거짓말한 사람, 근거, 거짓말 종류까지 모두 맞혔어요.', ja: '嘘をついた人、証拠、嘘の種類まで全部正解。', zh: '说谎者、证据、谎言类型全部正确。' },
  solved: { en: 'Right liar and the proof that they knew.', ko: '거짓말한 사람과 알고 있었다는 근거를 모두 맞혔어요.', ja: '嘘をついた人と、知っていた証拠の両方が正解。', zh: '说谎者和他知情的证据都对了。' },
  partial: { en: 'Right liar, but that proof does not show they knew.', ko: '거짓말한 사람은 맞혔지만, 그 근거로는 알고 있었다는 게 증명되지 않아요.', ja: '嘘をついた人は正解。でもその証拠では知っていたことにはなりません。', zh: '说谎者对了，但那条证据不能证明他知情。' },
  failed: { en: 'That comment was not the knowing liar.', ko: '그 댓글은 알고도 거짓말한 사람이 아니었어요.', ja: 'そのコメントは、知っていて嘘をついた人ではありませんでした。', zh: '那条评论不是明知故犯的说谎者。' },
};

export const PATTERN_NAMES: Record<Pattern, LText> = {
  'stale-repost': { en: 'Reposted old info after the correction', ko: '정정 후에 옛 정보 재게시', ja: '訂正後に古い情報を再投稿', zh: '更正后转发旧信息' },
  'cropped-screenshot': { en: 'Cropped screenshot', ko: '잘린 캡처', ja: '切り取られたスクショ', zh: '裁剪截图' },
  'recycled-post': { en: 'Recycled an old post', ko: '지난 글 재활용', ja: '昔の投稿の使い回し', zh: '翻用旧帖' },
  'edited-after-votes': { en: 'Edited after getting votes', ko: '추천 받은 뒤 수정', ja: '評価を集めたあとに編集', zh: '获赞后修改' },
  'borrowed-claim': { en: "Passed off someone else's check", ko: '남의 확인을 자기 것처럼', ja: '他人の確認を自分のことのように', zh: '把别人的核实说成自己的' },
  'context-stripped': { en: 'Quote with context removed', ko: '맥락을 지운 인용', ja: '文脈を消した引用', zh: '断章取义的引用' },
};

export const SOURCE_KIND_NAMES: Record<SourceKind, LText> = {
  notice: { en: 'Notice', ko: '공지', ja: 'お知らせ', zh: '通知' },
  screenshot: { en: 'Screenshot', ko: '캡처', ja: 'スクショ', zh: '截图' },
  flyer: { en: 'Flyer', ko: '전단', ja: 'チラシ', zh: '传单' },
  photo: { en: 'Photo', ko: '사진', ja: '写真', zh: '照片' },
};

export const DECOY_NAMES: Record<string, LText> = {
  'honest-mistake': { en: 'Honest mistake', ko: '정직한 실수', ja: '正直なミス', zh: '无心之失' },
  guess: { en: 'Just a guess', ko: '그냥 짐작', ja: 'ただの推測', zh: '只是猜测' },
  'true-minority': { en: 'Told the truth', ko: '사실을 말함', ja: '本当のことを言った', zh: '说的是真话' },
};

export const ERROR_TEXT: Partial<Record<ApiErrorCode | 'NETWORK', LText>> = {
  NOT_REACHABLE: { en: 'That cannot be opened yet.', ko: '아직 열 수 없는 항목이에요.', ja: 'まだ開けない項目です。', zh: '该项目暂时无法打开。' },
  NETWORK: { en: 'Could not reach the game server.', ko: '게임 서버에 연결할 수 없어요.', ja: 'ゲームサーバーに接続できません。', zh: '无法连接游戏服务器。' },
};
