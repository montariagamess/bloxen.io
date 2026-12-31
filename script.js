import * as THREE from 'three';
/* =========================================================
   BLOXEN.IO v0.6 — by Montaria Games
   Online play, friends & account linking need server.js (v0.5):
   put its WebSocket URL here, e.g. 'wss://your-server.example.com'.
   ========================================================= */
const MULTIPLAYER_URL = 'wss://bloxen-server.onrender.com'; // e.g. 'wss://your-server.example.com'
const DISCORD_URL = 'https://discord.gg/c4DssxKtH';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const V3 = THREE.Vector3;
const show = s => $(s).classList.remove('hidden'), hide = s => $(s).classList.add('hidden');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const IS_TOUCH = matchMedia('(pointer: coarse)').matches;
if (IS_TOUCH) document.body.classList.add('touch');
const VIEW = IS_TOUCH ? 3 : 5; // render distance in chunks
const fmt = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------------- Save data ---------------- */
const SAVE_KEY = 'bloxen_save_v1';
let save = Object.assign({ joined: Date.now(), bio: '', coins: 500, owned: ['rookie', 'hoodie'], skin: 'hoodie', lang: 'en', mute: false, key: '', tokens: {}, name: 'Player' + Math.floor(Math.random() * 9000 + 1000) }, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'));
if (!save.owned.includes('hoodie')) save.owned.push('hoodie');
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} };

/* ---------------- Usernames & ranks ---------------- */
const RANKS = {
  owner: { n: 'Owner', c: '#ff3b3b', i: '👑' }, developer: { n: 'Developer', c: '#38e1ff', i: '🛠️' }, admin: { n: 'Admin', c: '#ff9a3b', i: '🛡️' },
  youtuber: { n: 'YouTuber', c: '#ff4d6d', i: '▶️' }, verified: { n: 'Verified', c: '#4aa6ff', i: '✔' }
};
const RANK_ORDER = ['owner', 'developer', 'admin', 'youtuber', 'verified'];
const normName = n => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase();
const cleanName = n => String(n || '').trim().replace(/\s+/g, ' ').slice(0, 16);
const validName = n => /^[A-Za-z0-9_ ]{3,16}$/.test(n);
const isOwnerName = n => normName(n).startsWith('montaria games');
// Offline / singleplayer ranks are cosmetic only. Online, the SERVER decides ranks (see server.js).
const ranksForName = n => isOwnerName(n) ? ['owner', 'verified'] : [];
let myRanks = ranksForName(save.name);
const topRank = r => RANK_ORDER.find(k => r && r.includes(k));
const rankColor = r => { const k = topRank(r); return k ? RANKS[k].c : '#ffffff'; };
const rankText = r => { const k = topRank(r); return k ? RANKS[k].n + (k !== 'verified' && r.includes('verified') ? ' (verified)' : '') : ''; };
/* pixel-art rank badges. Owner now wears the Developer badge; Verified has its own new seal. */
const BADGES = {
  dev: { p: { o: '#0b2a44', h: '#ffffff', s: '#9fc4e8', c: '#38e1ff', w: '#a8693a', d: '#6f4020' }, g: ['.oooooooo.', 'ohhhhhhcso', 'osssssscso', '.oooooooo.', '...owwo...', '...owdo...', '...owwo...', '...owdo...', '...owwo...', '...oooo...'] },
  ver: { p: { o: '#0a2a66', b: '#2f8cff', w: '#ffffff' }, g: ['..oooooo..', '.obbbbbbo.', 'obbbbbbwbo', 'obbbbbwwbo', 'obwbbwwbbo', 'obbwwwbbbo', 'obbbwbbbbo', '.obbbbbbo.', '..oooooo..'] },
  adm: { p: { o: '#4a2400', r: '#ff9a3b', h: '#ffe2b8' }, g: ['.oooooooo.', 'orrrrrrrro', 'orrhhhhrro', 'orrhhhhrro', 'orrrhhrrro', '.orrrrrro.', '..orrrro..', '...oooo...'] },
  yt: { p: { o: '#5a0014', r: '#ff3355', w: '#ffffff' }, g: ['oooooooooo', 'orrrrrrrro', 'orrwrrrrro', 'orrwwrrrro', 'orrwwwrrro', 'orrwwrrrro', 'orrwrrrrro', 'orrrrrrrro', 'oooooooooo'] }
};
const RANK_SPRITE = { owner: 'dev', developer: 'dev', admin: 'adm', youtuber: 'yt', verified: 'ver' };
function drawBadge(g, k, x, y, px) { const B = BADGES[RANK_SPRITE[k]]; if (!B) return 0; B.g.forEach((row, j) => [...row].forEach((ch, i) => { if (B.p[ch]) { g.fillStyle = B.p[ch]; g.fillRect(x + i * px, y + j * px, px, px); } })); return 10 * px; }
function badgeSvg(k, h = 14) { const B = BADGES[RANK_SPRITE[k]]; if (!B) return ''; let r = ''; B.g.forEach((row, j) => [...row].forEach((ch, i) => { if (B.p[ch]) r += `<rect x="${i}" y="${j}" width="1" height="1" fill="${B.p[ch]}"/>`; })); return `<svg class="bdg" viewBox="0 0 10 10" width="${h}" height="${h}" shape-rendering="crispEdges">${r}</svg>`; }
const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rankBadge = r => { const k = topRank(r); if (!k) return ''; return `<span class="rk" style="background:${RANKS[k].c}">${badgeSvg(k, 14)} ${RANKS[k].n}</span>` + (k !== 'verified' && r.includes('verified') ? `<span class="rk ver">${badgeSvg('verified', 14)}</span>` : ''); };
const nameHtml = (n, r) => `${rankBadge(r)}<b style="color:${rankColor(r)}">${esc(n)}</b>`;

/* ---------------- Languages (missing keys fall back to English) ---------------- */
const LANGS = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', pt: 'Português', ar: 'العربية', ja: "日本語", ko: "한국어", zh: "中文（简体）", ru: "Русский", it: "Italiano", tr: "Türkçe", id: "Bahasa Indonesia", hi: "हिन्दी", pl: "Polski", nl: "Nederlands", vi: "Tiếng Việt", th: "ไทย", uk: "Українська" };
const T = {
  en: { custom: "Custom Games", play: 'Play', friends: 'Friends', account: 'Account', news: 'News', languages: 'Languages', privacy: 'Privacy Policy', contacts: 'Contacts', socials: 'Socials', about: 'About Us', skins: 'Skins', resume: 'Resume', quit: 'Quit to Menu', back: 'Back to Menu', buy: 'Buy', equip: 'Equip', equipped: 'Equipped', choose: 'Choose a game mode', inv: 'Inventory', craft: 'Crafting', discord: 'Join our Discord', solo: 'Singleplayer', multi: 'Multiplayer', furnace: 'Furnace' },
  es: { custom: "Juegos personalizados", news: 'Noticias', languages: 'Idiomas', privacy: 'Política de privacidad', contacts: 'Contactos', socials: 'Redes sociales', about: 'Sobre nosotros', solo: 'Un jugador', multi: 'Multijugador', resume: 'Continuar', quit: 'Salir al menú', back: 'Volver al menú', buy: 'Comprar', equip: 'Equipar', equipped: 'Equipado', choose: 'Elige un modo de juego', inv: 'Inventario', craft: 'Fabricación', discord: 'Únete a nuestro Discord', play: "Jugar", friends: "Amigos", account: "Cuenta", skins: "Skins", furnace: "Horno" },
  fr: { custom: "Jeux personnalisés", news: 'Actualités', languages: 'Langues', privacy: 'Politique de confidentialité', contacts: 'Contacts', socials: 'Réseaux sociaux', about: 'À propos', solo: 'Solo', multi: 'Multijoueur', resume: 'Reprendre', quit: 'Quitter vers le menu', back: 'Retour au menu', buy: 'Acheter', equip: 'Équiper', equipped: 'Équipé', choose: 'Choisis un mode de jeu', inv: 'Inventaire', craft: 'Fabrication', discord: 'Rejoins notre Discord', play: "Jouer", friends: "Amis", account: "Compte", skins: "Skins", furnace: "Four" },
  de: { custom: "Eigene Spiele", news: 'Neuigkeiten', languages: 'Sprachen', privacy: 'Datenschutz', contacts: 'Kontakt', socials: 'Soziale Medien', about: 'Über uns', solo: 'Einzelspieler', multi: 'Mehrspieler', resume: 'Fortsetzen', quit: 'Zum Menü', back: 'Zurück zum Menü', buy: 'Kaufen', equip: 'Anlegen', equipped: 'Angelegt', choose: 'Wähle einen Spielmodus', inv: 'Inventar', craft: 'Herstellen', discord: 'Tritt unserem Discord bei', play: "Spielen", friends: "Freunde", account: "Konto", skins: "Skins", furnace: "Ofen" },
  pt: { custom: "Jogos personalizados", news: 'Notícias', languages: 'Idiomas', privacy: 'Política de Privacidade', contacts: 'Contactos', socials: 'Redes Sociais', about: 'Sobre Nós', solo: 'Um jogador', multi: 'Multijogador', resume: 'Continuar', quit: 'Sair para o menu', back: 'Voltar ao menu', buy: 'Comprar', equip: 'Equipar', equipped: 'Equipado', choose: 'Escolhe um modo de jogo', inv: 'Inventário', craft: 'Criação', discord: 'Entra no nosso Discord', play: "Jogar", friends: "Amigos", account: "Conta", skins: "Skins", furnace: "Fornalha" },
  ar: { custom: "ألعاب مخصصة", news: 'الأخبار', languages: 'اللغات', privacy: 'سياسة الخصوصية', contacts: 'اتصل بنا', socials: 'التواصل الاجتماعي', about: 'من نحن', solo: 'لاعب واحد', multi: 'متعدد اللاعبين', resume: 'متابعة', quit: 'الخروج إلى القائمة', back: 'العودة إلى القائمة', buy: 'شراء', equip: 'ارتداء', equipped: 'مرتدى', choose: 'اختر وضع اللعب', inv: 'الحقيبة', craft: 'الصناعة', discord: 'انضم إلى ديسكورد', play: 'العب', friends: 'الأصدقاء', account: 'الحساب', skins: 'الأزياء', furnace: 'الفرن' },
  ja: { custom: "カスタムゲーム", play: "プレイ", friends: "フレンド", account: "アカウント", news: "お知らせ", languages: "言語", privacy: "プライバシーポリシー", contacts: "お問い合わせ", socials: "SNS", about: "会社情報", skins: "スキン", resume: "再開", quit: "メニューに戻る", back: "メニューへ戻る", buy: "購入", equip: "装備", equipped: "装備中", choose: "ゲームモードを選択", inv: "インベントリ", craft: "クラフト", discord: "Discordに参加", furnace: "かまど" },
  ko: { custom: "커스텀 게임", play: "플레이", friends: "친구", account: "계정", news: "소식", languages: "언어", privacy: "개인정보 처리방침", contacts: "문의", socials: "소셜", about: "회사 소개", skins: "스킨", resume: "계속하기", quit: "메뉴로 나가기", back: "메뉴로 돌아가기", buy: "구매", equip: "장착", equipped: "장착됨", choose: "게임 모드를 선택하세요", inv: "인벤토리", craft: "제작", discord: "디스코드 참여", furnace: "화로" },
  zh: { custom: "自定义游戏", play: "开始游戏", friends: "好友", account: "账号", news: "新闻", languages: "语言", privacy: "隐私政策", contacts: "联系我们", socials: "社交媒体", about: "关于我们", skins: "皮肤", resume: "继续", quit: "返回菜单", back: "返回菜单", buy: "购买", equip: "装备", equipped: "已装备", choose: "选择游戏模式", inv: "背包", craft: "合成", discord: "加入我们的 Discord", furnace: "熔炉" },
  ru: { custom: "Свои игры", play: "Играть", friends: "Друзья", account: "Аккаунт", news: "Новости", languages: "Языки", privacy: "Политика конфиденциальности", contacts: "Контакты", socials: "Соцсети", about: "О нас", skins: "Скины", resume: "Продолжить", quit: "В меню", back: "Назад в меню", buy: "Купить", equip: "Надеть", equipped: "Надето", choose: "Выбери режим игры", inv: "Инвентарь", craft: "Создание", discord: "Наш Discord", furnace: "Печь" },
  it: { custom: "Giochi personalizzati", play: "Gioca", friends: "Amici", account: "Account", news: "Novità", languages: "Lingue", privacy: "Privacy", contacts: "Contatti", socials: "Social", about: "Chi siamo", skins: "Skin", resume: "Riprendi", quit: "Esci al menu", back: "Torna al menu", buy: "Compra", equip: "Equipaggia", equipped: "Equipaggiato", choose: "Scegli una modalità di gioco", inv: "Inventario", craft: "Creazione", discord: "Unisciti al Discord", furnace: "Fornace" },
  tr: { custom: "Özel Oyunlar", play: "Oyna", friends: "Arkadaşlar", account: "Hesap", news: "Haberler", languages: "Diller", privacy: "Gizlilik Politikası", contacts: "İletişim", socials: "Sosyal Medya", about: "Hakkımızda", skins: "Görünümler", resume: "Devam Et", quit: "Menüye Dön", back: "Menüye Dön", buy: "Satın Al", equip: "Kuşan", equipped: "Kuşanıldı", choose: "Bir oyun modu seç", inv: "Envanter", craft: "Üretim", discord: "Discord'a Katıl", furnace: "Fırın" },
  id: { custom: "Game Kustom", play: "Main", friends: "Teman", account: "Akun", news: "Berita", languages: "Bahasa", privacy: "Kebijakan Privasi", contacts: "Kontak", socials: "Media Sosial", about: "Tentang Kami", skins: "Skin", resume: "Lanjutkan", quit: "Keluar ke Menu", back: "Kembali ke Menu", buy: "Beli", equip: "Pakai", equipped: "Dipakai", choose: "Pilih mode permainan", inv: "Inventaris", craft: "Membuat", discord: "Gabung Discord", furnace: "Tungku" },
  hi: { custom: "कस्टम गेम", play: "खेलें", friends: "दोस्त", account: "खाता", news: "समाचार", languages: "भाषाएँ", privacy: "गोपनीयता नीति", contacts: "संपर्क", socials: "सोशल मीडिया", about: "हमारे बारे में", skins: "स्किन", resume: "जारी रखें", quit: "मेनू पर जाएँ", back: "मेनू पर वापस", buy: "खरीदें", equip: "पहनें", equipped: "पहना हुआ", choose: "गेम मोड चुनें", inv: "इन्वेंटरी", craft: "क्राफ्टिंग", discord: "हमारे डिस्कॉर्ड से जुड़ें", furnace: "भट्ठी" },
  pl: { custom: "Własne gry", play: "Graj", friends: "Znajomi", account: "Konto", news: "Aktualności", languages: "Języki", privacy: "Polityka prywatności", contacts: "Kontakt", socials: "Social media", about: "O nas", skins: "Skórki", resume: "Wznów", quit: "Wyjdź do menu", back: "Powrót do menu", buy: "Kup", equip: "Załóż", equipped: "Założone", choose: "Wybierz tryb gry", inv: "Ekwipunek", craft: "Wytwarzanie", discord: "Dołącz do Discorda", furnace: "Piec" },
  nl: { custom: "Eigen spellen", play: "Spelen", friends: "Vrienden", account: "Account", news: "Nieuws", languages: "Talen", privacy: "Privacybeleid", contacts: "Contact", socials: "Socials", about: "Over ons", skins: "Skins", resume: "Hervatten", quit: "Naar menu", back: "Terug naar menu", buy: "Kopen", equip: "Uitrusten", equipped: "Uitgerust", choose: "Kies een spelmodus", inv: "Inventaris", craft: "Maken", discord: "Word lid van onze Discord", furnace: "Oven" },
  vi: { custom: "Game tùy chỉnh", play: "Chơi", friends: "Bạn bè", account: "Tài khoản", news: "Tin tức", languages: "Ngôn ngữ", privacy: "Chính sách bảo mật", contacts: "Liên hệ", socials: "Mạng xã hội", about: "Giới thiệu", skins: "Trang phục", resume: "Tiếp tục", quit: "Thoát ra menu", back: "Về menu", buy: "Mua", equip: "Trang bị", equipped: "Đã trang bị", choose: "Chọn chế độ chơi", inv: "Túi đồ", craft: "Chế tạo", discord: "Tham gia Discord", furnace: "Lò nung" },
  th: { custom: "เกมกำหนดเอง", play: "เล่น", friends: "เพื่อน", account: "บัญชี", news: "ข่าวสาร", languages: "ภาษา", privacy: "นโยบายความเป็นส่วนตัว", contacts: "ติดต่อ", socials: "โซเชียล", about: "เกี่ยวกับเรา", skins: "สกิน", resume: "เล่นต่อ", quit: "ออกไปที่เมนู", back: "กลับเมนู", buy: "ซื้อ", equip: "สวมใส่", equipped: "สวมใส่แล้ว", choose: "เลือกโหมดเกม", inv: "คลังของ", craft: "คราฟต์", discord: "เข้าร่วม Discord", furnace: "เตาหลอม" },
  uk: { custom: "Власні ігри", play: "Грати", friends: "Друзі", account: "Акаунт", news: "Новини", languages: "Мови", privacy: "Політика конфіденційності", contacts: "Контакти", socials: "Соцмережі", about: "Про нас", skins: "Скіни", resume: "Продовжити", quit: "У меню", back: "Назад до меню", buy: "Купити", equip: "Вдягнути", equipped: "Вдягнено", choose: "Обери режим гри", inv: "Інвентар", craft: "Створення", discord: "Приєднатися до Discord", furnace: "Піч" }
};
const t = k => (T[save.lang] && T[save.lang][k]) || T.en[k] || k;
function applyLang() {
  $$('[data-i18n]').forEach(e => e.textContent = t(e.dataset.i18n));
  document.documentElement.dir = save.lang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.lang = save.lang;
  if (!$('#shop').classList.contains('hidden')) renderShop();
}

/* ---------------- Game modes + picture icons ---------------- */
const MODES = [
  { id: 'nights', name: '99 Nights', icon: '🔥', desc: 'Survive 99 nights in the forest. Feed the fire and save the kids.' },
  { id: 'survival', name: 'Survival', icon: '⛏️', desc: 'Explore, mine, cook, survive the night.' },
  { id: 'peaceful', name: 'Peaceful', icon: '🌼', desc: 'Build and explore, no monsters.' },
  { id: 'creative', name: 'Creative', icon: '🎨', desc: 'Unlimited blocks and flying.' },
  { id: 'infection', name: 'Infection', icon: '☣️', desc: 'Survive the horde on 3 maps.' },
  { id: 'skywars', name: 'Skywars', icon: '🏝️', desc: 'Real players on floating islands. 5 maps. Last one wins.' },
  { id: 'bedwars', name: 'Bedwars', icon: '🛏️', desc: 'Guard your bed, break theirs. Solo, Duos or Trios.' },
  { id: 'hideseek', name: 'Hide & Seek', icon: '👀', desc: 'Hide or hunt. Find them all.' },
  { id: 'parkour', name: 'Parkour', icon: '🏃', desc: '14 stages, each harder.' },
  { id: 'oneblock', name: 'One Block', icon: '🧊', desc: 'One block, endless possibilities.' },
  { id: 'war', name: 'Bloxen War', icon: '🔫', desc: 'Red vs Blue with guns. Most kills wins. Real players only.' }
];
const modeInfo = id => MODES.find(m => m.id === id) || { icon: '🏠', name: 'Lobby' };
const rc = (x, y, w, h, f, ex = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${ex}/>`;
const SKC = { skin: '#e0ac7e', hair: '#4a2f1a', shirt: '#2e9bd6', pants: '#3b3fa8' };
function person(x, y, sc, o = {}) {
  const c = { ...SKC, ...o }, arm = c.arm || c.shirt;
  return `<g transform="translate(${x} ${y}) scale(${sc})">` + rc(-4, 13, 3.8, 10, c.pants) + rc(.2, 13, 3.8, 10, c.pants) + rc(-9.6, 0, 3.6, 11, arm) + rc(-6, 0, 12, 13, c.shirt) +
    (o.point !== undefined ? rc(6, 1, 13, 3.8, arm, `transform="rotate(${o.point} 6 3)"`) : rc(6, 0, 3.6, 11, arm)) +
    rc(-5, -11, 10, 10, c.skin) + rc(-5, -12, 10, 3.5, c.hair) + rc(-3, -7, 2, 2, '#1a1a2a') + rc(1, -7, 2, 2, '#1a1a2a') + (o.extra || '') + '</g>';
}
const cube = (x, y, s, a, l, r) => `<polygon points="${x},${y - s * .5} ${x + s * .87},${y} ${x},${y + s * .5} ${x - s * .87},${y}" fill="${a}"/><polygon points="${x - s * .87},${y} ${x},${y + s * .5} ${x},${y + s * 1.5} ${x - s * .87},${y + s}" fill="${l}"/><polygon points="${x + s * .87},${y} ${x},${y + s * .5} ${x},${y + s * 1.5} ${x + s * .87},${y + s}" fill="${r}"/>`;
const PICK = rc(7, 6, 3, 16, '#8a5a2b', 'transform="rotate(25 8 8)"') + rc(1, 3, 14, 4, '#b8c0c8', 'transform="rotate(25 8 8)"');
const SWORD = rc(8, 6, 3, 20, '#d8e0e8', 'transform="rotate(-20 9 8)"') + rc(5, 8, 9, 3, '#8a5a2b', 'transform="rotate(-20 9 8)"');
const bedArt = (x, y, c) => rc(x, y, 30, 9, c) + rc(x, y - 4, 10, 6, '#fff') + rc(x, y + 9, 3, 4, '#5a3a1a') + rc(x + 27, y + 9, 3, 4, '#5a3a1a');
const MODE_ART = {
  lobby: `<rect width="160" height="100" fill="#7ec8ff"/>${rc(0, 70, 160, 30, '#5fae3b')}${rc(50, 56, 60, 18, '#8a8a90')}${rc(66, 40, 28, 18, '#3aa0e0')}${rc(74, 18, 12, 24, '#a4472f')}${person(30, 52, 1.2)}${person(128, 52, 1.2, { shirt: '#4cc46a', pants: '#2a5a3a' })}<text x="58" y="14" font-size="12" fill="#fff">START</text>`,
  survival: `<rect width="160" height="100" fill="#8fd0ff"/>${rc(0, 76, 160, 24, '#5fae3b')}${rc(0, 88, 160, 12, '#7a5233')}${rc(120, 48, 8, 30, '#6b4a2b')}${rc(104, 26, 40, 26, '#2f7d32')}${rc(112, 18, 24, 12, '#3f9a40')}${rc(20, 70, 10, 8, '#8a8a8f')}${person(58, 48, 1.4, { extra: PICK })}`,
  peaceful: `<rect width="160" height="100" fill="#a8e0ff"/><circle cx="134" cy="20" r="12" fill="#ffe14d"/>${rc(16, 14, 34, 9, '#fff')}${rc(24, 8, 18, 8, '#fff')}${rc(0, 76, 160, 24, '#6fc84a')}${rc(98, 58, 28, 15, '#f4f4f4')}${rc(122, 52, 12, 12, '#f4f4f4')}${rc(102, 60, 8, 6, '#222')}${rc(100, 73, 4, 8, '#ddd')}${rc(120, 73, 4, 8, '#ddd')}${rc(60, 80, 3, 6, '#3f8a2a')}${rc(58, 77, 7, 4, '#ff5a8a')}${rc(80, 82, 3, 6, '#3f8a2a')}${rc(78, 79, 7, 4, '#ffd23a')}${person(36, 50, 1.4, { extra: rc(8, 8, 2, 9, '#3f8a2a') + rc(6, 4, 6, 5, '#ff5a8a') })}`,
  creative: `<rect width="160" height="100" fill="#1b2f6b"/>${rc(0, 84, 160, 16, '#274a9a')}<g stroke="#4fc3ff" stroke-width="2.5" fill="rgba(79,195,255,.2)" stroke-dasharray="5 3"><polygon points="84,62 108,42 132,62"/><rect x="88" y="62" width="40" height="24"/><rect x="104" y="72" width="8" height="14" fill="none"/></g><path d="M108 4c-7 0-12 5-12 11 0 8 12 20 12 20s12-12 12-20c0-6-5-11-12-11z" fill="#2fa8ff" stroke="#fff" stroke-width="1.5"/><circle cx="108" cy="15" r="4" fill="#fff"/><line x1="58" y1="50" x2="82" y2="54" stroke="#9fe0ff" stroke-width="2" stroke-dasharray="4 3"/>${person(30, 52, 1.4, { point: -12 })}${person(146, 64, 1, { shirt: '#4cc46a', pants: '#2a5a3a', hair: '#222' })}`,
  infection: `<rect width="160" height="100" fill="#170f2a"/><circle cx="130" cy="22" r="13" fill="#e8e8ff"/>${rc(0, 78, 160, 22, '#243424')}<text x="86" y="72" font-size="42" fill="#7dff4a" opacity=".9">☣</text>${person(46, 46, 1.4, { skin: '#4f8a3a', hair: '#2a5a2a', shirt: '#2b6a8a', pants: '#2a2a6a', arm: '#4f8a3a', point: 0 })}`,
  skywars: `<rect width="160" height="100" fill="#7ec8ff"/>${rc(10, 14, 30, 8, '#fff')}${rc(110, 26, 36, 8, '#fff')}<polygon points="22,72 118,72 100,92 62,98 38,88" fill="#7a5233"/>${rc(22, 66, 96, 8, '#5fae3b')}${person(60, 40, 1.4, { extra: SWORD })}<polygon points="126,80 154,80 146,92 134,94" fill="#7a5233"/>${rc(126, 74, 28, 7, '#5fae3b')}`,
  bedwars: `<rect width="160" height="100" fill="#2b2252"/>${rc(10, 70, 60, 10, '#8a8a90')}${rc(10, 80, 60, 8, '#5a5a60')}${rc(96, 70, 54, 10, '#8a8a90')}${rc(96, 80, 54, 8, '#5a5a60')}${bedArt(16, 60, '#e0385a')}${bedArt(108, 60, '#3aa0e0')}${person(62, 38, 1.3, { extra: SWORD })}${rc(130, 12, 3, 3, '#fff')}${rc(30, 14, 3, 3, '#fff')}`,
  hideseek: `<rect width="160" height="100" fill="#9ad88a"/>${rc(0, 76, 160, 24, '#5fae3b')}${person(42, 42, 1.4, { shirt: '#ffb000' })}${rc(18, 56, 52, 26, '#2f7d32')}${rc(24, 50, 16, 10, '#3f9a40')}${rc(48, 52, 16, 10, '#3f9a40')}${person(114, 52, 1, { shirt: '#d03030' })}<circle cx="104" cy="50" r="14" fill="rgba(255,255,255,.22)" stroke="#fff" stroke-width="3"/><line x1="94" y1="60" x2="82" y2="74" stroke="#fff" stroke-width="4"/><text x="100" y="22" font-size="22">👀</text>`,
  parkour: `<rect width="160" height="100" fill="#a8dcff"/>${rc(8, 80, 26, 14, '#8a3ad6')}${rc(44, 70, 22, 12, '#ff8a2a')}${rc(76, 58, 20, 12, '#2ad6c4')}${rc(110, 44, 26, 12, '#38e07a')}${rc(132, 14, 3, 30, '#ddd')}<polygon points="135,14 153,20 135,26" fill="#e03030"/>${person(58, 34, 1.1, { point: -40 })}`,
  war: `<rect width="160" height="100" fill="#2a2f45"/>${rc(0, 74, 160, 26, '#4a5a3a')}${rc(0, 82, 160, 18, '#5a4a32')}${rc(66, 58, 28, 18, '#7a5a3a')}${rc(66, 58, 28, 3, '#9a7a5a')}${person(30, 50, 1.3, { shirt: '#d62a2a', pants: '#5a1a1a', extra: rc(8, 3, 14, 3.5, '#2a2a2e') + rc(20, 2, 3, 2, '#ffd23a') })}<g transform="translate(160 0) scale(-1 1)">${person(30, 50, 1.3, { shirt: '#2a62d6', pants: '#1c3d94', extra: rc(8, 3, 14, 3.5, '#2a2a2e') + rc(20, 2, 3, 2, '#ffd23a') })}</g><line x1="58" y1="44" x2="102" y2="44" stroke="#ffe27a" stroke-width="1.6" stroke-dasharray="4 3"/><line x1="102" y1="48" x2="60" y2="48" stroke="#ffe27a" stroke-width="1.6" stroke-dasharray="4 3"/><text x="64" y="26" font-size="16" font-weight="900" fill="#fff" stroke="#000" stroke-width=".6">VS</text><rect x="8" y="8" width="28" height="9" fill="#d62a2a"/><rect x="124" y="8" width="28" height="9" fill="#2a62d6"/>`,
  oneblock: `<rect width="160" height="100" fill="#0b1030"/>${rc(12, 12, 2, 2, '#fff')}${rc(70, 8, 2, 2, '#fff')}${rc(140, 18, 2, 2, '#fff')}${rc(120, 70, 2, 2, '#fff')}${rc(50, 30, 2, 2, '#fff')}${cube(98, 34, 30, '#6fd04a', '#7a5233', '#5f3d22')}${rc(14, 74, 40, 6, '#5fae3b')}${rc(14, 80, 40, 8, '#7a5233')}${person(34, 52, 1.1, { extra: PICK })}`
};

/* ---------------- Blocks ---------------- */
// 1 grass 2 dirt 3 stone 4 log 5 leaves 6 sand 7 planks 8 bricks 9 snow 10/11 wool 12 glow 13 bedrock 14 water 15 ice 16 cactus
// 17 snowy grass 18 sandstone 19 spruce leaves 20/21 beds 22 jungle leaves 23 jungle grass 24 coal 25 iron 26 gold 27 diamond
// 28 furnace 29 metal 30-35 plants 36 checkpoint 37 finish gold 38 purple 39 orange 40 pink 41 teal
const BLOCKS = { 1: '#5fae3b', 2: '#7a5233', 3: '#8a8a8f', 4: '#6b4a2b', 5: '#2f7d32', 6: '#e3d49a', 7: '#b88a4a', 8: '#a4472f', 9: '#f2f6ff', 10: '#d63a3a', 11: '#3a63d6', 12: '#ffe27a', 13: '#2a2a2e', 14: '#2f6fe0', 15: '#a8d8ff', 16: '#2f8a3a', 17: '#eef4fa', 18: '#d8c585', 19: '#2a5a3a', 20: '#e0385a', 21: '#3aa0e0', 22: '#1f8a2a', 23: '#3f9a2a', 24: '#2a2a30', 25: '#d8a878', 26: '#ffd83a', 27: '#3df0f0', 28: '#6e6e74', 29: '#5c6068', 36: '#38e07a', 37: '#ffd23a', 38: '#8a3ad6', 39: '#ff8a2a', 40: '#ff7bd5', 41: '#2ad6c4', 42: '#d63a3a', 43: '#3a63d6', 44: '#3f9a3a', 45: '#f2f2f2', 46: '#e0385a', 47: '#3aa0e0', 48: '#48c46a', 49: '#9a6a30', 50: '#b8bec8', 51: '#e8c030', 52: '#3de0e0', 53: '#9a6a30', 54: '#ffd83a', 55: '#3df0f0', 56: '#d8dce0', 57: '#7a7a7e', 58: '#ffcf5a', 59: '#1c1428', 60: '#d8b030', 61: '#b88a4a', 62: '#8a8a8f', 63: '#a4472f', 64: '#d8c585', 65: '#c0302a' };
const HGT = { 42: .0625, 43: .0625, 44: .0625, 45: .0625, 46: .5625, 47: .5625, 48: .5625, 49: .875, 50: .875, 51: .875, 52: .875, 61: .5, 62: .5, 63: .5, 64: .5 }; // block heights (carpets, beds, chests)
const CHEST_CAP = { 49: 9, 50: 18, 51: 27, 52: 36 }, isChest = b => b >= 49 && b <= 52;
const toRGB = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const COL = {}, COLS = {};
for (const k in BLOCKS) COL[k] = toRGB(BLOCKS[k]);
COL[4] = toRGB('#a98650'); COL[28] = toRGB('#8a8a90');

/* ---------------- Christmas update: 31 new blocks (ids 66-96) ---------------- */
const NB = {
  66: { n: 'Red Present', b: '#d6322f', p: 'present', a: '#ffd23a' }, 67: { n: 'Green Present', b: '#2f9a3a', p: 'present', a: '#ffffff' }, 68: { n: 'Blue Present', b: '#2e6bd0', p: 'present', a: '#ffd23a' },
  69: { n: 'Candy Cane Block', b: '#ffffff', p: 'stripes', a: '#e0283a' }, 70: { n: 'Gingerbread Block', b: '#a8622a', p: 'icing', a: '#fff4e0' }, 71: { n: 'Ice Bricks', b: '#a8dcff', p: 'bricks', a: '#e8f8ff' },
  72: { n: 'Snow Bricks', b: '#f2f6ff', p: 'bricks', a: '#c8d4e4' }, 73: { n: 'Peppermint Block', b: '#e0283a', p: 'swirl', a: '#ffffff' }, 74: { n: 'Christmas Lights', b: '#1d3a24', p: 'lights', a: '#ff4a4a', glow: 1 },
  75: { n: 'Holly Leaves', b: '#1f6a2a', p: 'holly', a: '#e02a2a' }, 76: { n: 'Christmas Tree', b: '#1f7a38', p: 'tree', a: '#ffd23a' }, 77: { n: 'Ornament Block', b: '#d6322f', p: 'orn', a: '#ffd23a', glow: 1 },
  78: { n: 'Star Block', b: '#ffd83a', p: 'star', a: '#fff6b0', glow: 1 }, 79: { n: 'Snowflake Wrap', b: '#3a63d6', p: 'snowflake', a: '#e8f4ff' }, 80: { n: 'Hot Chocolate', b: '#5a3220', p: 'cocoa', a: '#fff4e0' },
  81: { n: 'Sugar Block', b: '#f4f0ea', p: 'speckle', a: '#d8d0c4' }, 82: { n: 'Pink Candy', b: '#ff8ac0', p: 'candy', a: '#ffd0e8' }, 83: { n: 'Infernite', b: '#6a1a14', p: 'rough', a: '#a83222' },
  84: { n: 'Ember Block', b: '#ff6a1a', p: 'ember', a: '#ffd23a', glow: 1 }, 85: { n: 'Magma Bricks', b: '#3a1a16', p: 'magma', a: '#ff7a1a', glow: 1 }, 86: { n: 'Inferno Stone', b: '#1e1618', p: 'veins', a: '#ff5a14' },
  87: { n: 'Ash Block', b: '#7a7a80', p: 'rough', a: '#a8a8ae' }, 88: { n: 'Blackstone Bricks', b: '#2a262e', p: 'bricks', a: '#46404e' }, 89: { n: 'Lava', b: '#ff6a1a', p: 'lava', a: '#ffd23a', glow: 1 },
  90: { n: 'Blue Ice', b: '#5ab8ff', p: 'ice', a: '#d0f0ff' }, 91: { n: 'Pine Planks', b: '#8a6a3a', p: 'planks', a: '#5a4220' }, 92: { n: 'Spruce Log', b: '#4a3220', p: 'rings', a: '#8a6a3a' },
  93: { n: 'Snow Lantern', b: '#e8f4ff', p: 'lantern', a: '#ffe27a', glow: 1 }, 94: { n: 'Chimney Bricks', b: '#6a3a30', p: 'soot', a: '#2a2220' }, 95: { n: 'Fireplace', b: '#8a3a2a', p: 'fire', a: '#ff9a2a', glow: 1 },
  96: { n: 'Wreath Block', b: '#2a7a34', p: 'wreath', a: '#e02a2a' }
};
NB[97] = { n: 'Script Block', b: '#141c2a', p: 'script', a: '#6dff9a', glow: 1 };
for (const k in NB) { BLOCKS[k] = NB[k].b; COL[k] = toRGB(NB[k].b); }
const isGlowB = b => b === 12 || b === 37 || b === 36 || b === 58 || !!(NB[b] && NB[b].glow);
function nbTexel(id, face, tu, tv) {
  const B = NB[id], base = B.b, a = B.a, r = ihash(id, tu, tv * 3 + (face === 'top' ? 17 : 5)), top = face === 'top', edge = tu === 0 || tv === 0 || tu === 7 || tv === 7;
  const cx = Math.abs(tu - 3.5), cy = Math.abs(tv - 3.5), d = Math.hypot(tu - 3.5, tv - 3.5), n = (f = .1) => shadeHex(base, 1 - f + r * f * 2);
  switch (B.p) {
    case 'present': return (tu === 3 || tu === 4 || (!top && (tv === 3 || tv === 4)) || (top && (tv === 3 || tv === 4))) ? a : (edge ? shadeHex(base, .8) : n(.05));
    case 'stripes': return ((tu + tv) % 4 < 2) ? a : base;
    case 'icing': return ((tu % 3 === 1 && tv % 3 === 1) || (edge && r < .5)) ? a : n(.1);
    case 'bricks': return (tv % 2 === 1 || (tu + ((tv >> 1) % 2 ? 2 : 0)) % 4 === 3) ? a : n(.07);
    case 'swirl': return ((tu + tv + Math.floor(d)) % 4 < 2) ? base : a;
    case 'lights': { const L = ['#ff4a4a', '#ffd23a', '#4aa8ff', '#4aff7a']; return (tu % 3 === 1 && tv % 3 === 1) ? L[(tu + tv) % 4] : n(.08); }
    case 'holly': return (r < .09 && !edge) ? a : r < .35 ? shadeHex(base, .75) : r > .8 ? shadeHex(base, 1.25) : n(.05);
    case 'tree': if (top) return (cx < 1.5 && cy < 1.5) ? a : n(.08); return r < .1 ? ['#ff4a4a', '#ffd23a', '#4aa8ff'][(tu + tv) % 3] : (tv % 2 ? shadeHex(base, .8) : shadeHex(base, 1.05));
    case 'orn': return d < 3.2 ? ((tu < 3 && tv < 3 && tu + tv < 4) ? '#ffffff' : shadeHex(base, 1.1 - d * .08)) : (tv < 1 && cx < 1.5 ? a : '#1a3a22');
    case 'star': return (cx < 1.2 || cy < 1.2 || cx + cy < 3) ? a : base;
    case 'snowflake': return ((tu === tv || tu + tv === 7 || tu === 3 || tu === 4 || tv === 3 || tv === 4) && !edge) ? a : n(.05);
    case 'cocoa': return top ? ((cx < 2.5 && cy < 2.5) ? a : n(.08)) : (tv < 2 ? a : n(.08));
    case 'speckle': return r < .2 ? a : n(.03);
    case 'candy': return ((tu + tv) % 3 === 0) ? a : n(.05);
    case 'rough': return r < .3 ? shadeHex(base, .8) : r > .75 ? a : n(.08);
    case 'ember': return (r < .35 || d < 1.6) ? a : n(.1);
    case 'magma': return (tv % 2 === 1 || (tu + ((tv >> 1) % 2 ? 2 : 0)) % 4 === 3) ? a : n(.08);
    case 'veins': return (((tu * 3 + tv * 5) % 11) < 2 || r < .07) ? a : n(.05);
    case 'lava': return r > .86 ? a : shadeHex(base, .85 + .3 * Math.sin(tu * 1.3 + tv * .9 + r * 2));
    case 'ice': return ((tu + tv) % 5 === 0) ? a : n(.05);
    case 'planks': return (tv % 4 === 3 || (tu + ((tv >> 2) % 2) * 4) % 8 === 0) ? a : n(.08);
    case 'rings': return top ? (Math.floor(d) % 2 ? a : base) : (tu % 3 === 0 ? a : n(.08));
    case 'lantern': return (edge || cx < 1 || cy < 1) ? '#7a6a50' : a;
    case 'soot': return (tv % 2 === 1 || (tu + ((tv >> 1) % 2 ? 2 : 0)) % 4 === 3) ? shadeHex(base, .6) : (r < .35 ? a : n(.06));
    case 'fire': if (!top && tu > 1 && tu < 6 && tv > 2 && tv < 7) return tv > 5 ? a : tv > 4 ? '#ffd23a' : '#14100e'; return n(.08);
    case 'script': { const edge = tu === 0 || tu === 7 || tv === 0 || tv === 7; if (edge) return '#1f8a50'; const g = [[3, 2], [2, 3], [2, 4], [3, 5], [4, 2], [5, 3], [5, 4], [4, 5]]; return g.some(q => q[0] === tu && q[1] === tv) ? a : (tu + tv) % 2 ? '#101826' : '#141c2a'; }
    case 'wreath': return d > 3.9 ? '#14301a' : d > 1.6 ? (r < .12 ? a : shadeHex(base, .8 + r * .4)) : (tv === 6 && cx < 1.5 ? a : '#14301a');
  }
  return nbTexelNew(id, face, tu, tv, B, base, a, r, top, edge, cx, cy, d, n);
}

const SIDE = { 1: '#76603a', 17: '#bdb6aa', 23: '#6a5a34', 4: '#5a3d22', 28: '#44444a', 46: '#6b4a2b', 47: '#6b4a2b', 48: '#6b4a2b', 49: '#6e4a20', 50: '#8a9098', 51: '#b89020', 52: '#20b8b8', 53: '#7a4a22', 65: '#a82820' };
for (const k in SIDE) COLS[k] = toRGB(SIDE[k]);
const PL = { 30: toRGB('#e0302f'), 31: toRGB('#ffd23a'), 32: toRGB('#58b030'), 33: toRGB('#8a6a3a'), 34: toRGB('#3a7be0'), 35: toRGB('#ff7bd5') };
const STEM = toRGB('#3f8a2a'), WCOL = toRGB('#3a78e8');
const isPlant = b => b >= 30 && b <= 35;
const isSolid = b => b !== 0 && b !== 14 && b !== 89 && !(b >= 139 && b <= 142) && !(b >= 30 && b <= 35) && !(b >= 42 && b <= 45);
const BNAMES = { 1: 'Grass', 2: 'Dirt', 3: 'Stone', 4: 'Log', 5: 'Leaves', 6: 'Sand', 7: 'Planks', 8: 'Bricks', 9: 'Snow', 10: 'Red Wool', 11: 'Blue Wool', 12: 'Glow Block', 15: 'Ice', 16: 'Cactus', 18: 'Sandstone', 19: 'Spruce Leaves', 22: 'Jungle Leaves', 23: 'Jungle Grass', 24: 'Coal Ore', 25: 'Iron Ore', 26: 'Gold Ore', 27: 'Diamond Ore', 28: 'Furnace', 29: 'Metal', 38: 'Purple Block', 39: 'Orange Block', 40: 'Pink Block', 41: 'Teal Block', 42: 'Red Carpet', 43: 'Blue Carpet', 44: 'Green Carpet', 45: 'White Carpet', 46: 'Red Bed', 47: 'Blue Bed', 48: 'Green Bed', 49: 'Wooden Chest', 50: 'Iron Chest', 51: 'Gold Chest', 52: 'Diamond Chest', 53: 'Bookshelf', 54: 'Gold Block', 55: 'Diamond Block', 56: 'Iron Block', 57: 'Cobblestone', 58: 'Lantern', 59: 'Obsidian', 60: 'Hay Bale', 61: 'Oak Slab', 62: 'Stone Slab', 63: 'Brick Slab', 64: 'Sandstone Slab', 65: 'Dynamite' };
const PLACEABLE = [7, 3, 2, 1, 4, 5, 6, 18, 8, 9, 15, 10, 11, 12, 16, 28, 29, 38, 39, 40, 41, 22, 23, 24, 25, 26, 27, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65];
const HARD = { 1: .6, 2: .5, 3: 1.6, 4: 1.2, 5: .25, 6: .5, 7: 1, 8: 2, 9: .3, 10: .5, 11: .5, 12: .6, 15: .5, 16: .4, 17: .6, 18: 1, 19: .25, 20: .3, 21: .3, 22: .25, 23: .6, 24: 2.2, 25: 3, 26: 3.4, 27: 4.2, 28: 2, 29: 2.5, 36: 1.5, 37: 2, 38: .5, 39: .5, 40: .5, 41: .5, 42: .1, 43: .1, 44: .1, 45: .1, 46: .3, 47: .3, 48: .3, 49: 1.5, 50: 2, 51: 2, 52: 2.5, 53: 1, 54: 3, 55: 4, 56: 3, 57: 1.6, 58: .4, 59: 6, 60: .4, 61: 1, 62: 1.6, 63: 2, 64: 1, 65: .1 };
const NEED = { 3: 1, 8: 1, 24: 1, 25: 2, 26: 3, 27: 3, 28: 1, 29: 1, 54: 2, 55: 3, 56: 2, 57: 1, 59: 4, 62: 1, 63: 1 }; // pickaxe tier needed (survival, peaceful, one block)
const ORE = { 24: ['coal', 0], 25: ['rawiron', 1], 26: ['rawgold', 3], 27: ['diamond', 6] };

/* ---------------- Items: food, materials, tools ---------------- */

Object.assign(BNAMES, { 14: 'Water', 89: 'Lava' }); for (const k in NB) BNAMES[k] = NB[k].n;
for (let k = 66; k <= 97; k++) { PLACEABLE.push(k); HARD[k] = k >= 83 && k <= 88 ? 2.2 : k === 89 ? 1 : .8; }
PLACEABLE.push(14, 89); HARD[14] = HARD[89] = 1;
/* ---- New Year update: 41 more blocks (ids 98-138) + rails (139-142) ---- */
Object.assign(NB, {
  98: { n: 'Firework Block', b: '#2a2a4a', p: 'sparks', a: '#ff5a5a', glow: 1 }, 99: { n: 'Confetti Block', b: '#fdfdfd', p: 'confetti', a: '#ff4a4a' }, 100: { n: 'Champagne Block', b: '#f0d890', p: 'bubbles', a: '#fff8d8' },
  101: { n: 'Party Balloon', b: '#e03a8a', p: 'balloon', a: '#ffffff' }, 102: { n: 'Gold Glitter', b: '#e0b020', p: 'glitter', a: '#fff2a0', glow: 1 }, 103: { n: 'Silver Glitter', b: '#b8c0cc', p: 'glitter', a: '#ffffff' },
  104: { n: 'Disco Ball', b: '#9aa4b4', p: 'disco', a: '#ffffff', glow: 1 }, 105: { n: 'Countdown Clock', b: '#1a1a2a', p: 'clock', a: '#ffd23a', glow: 1 }, 106: { n: 'Midnight Sky', b: '#10143a', p: 'stars', a: '#ffffff' },
  107: { n: 'Streamer Wall', b: '#d83a6a', p: 'streamers', a: '#3ad8c0' }, 108: { n: 'Marble', b: '#eceaf0', p: 'marble', a: '#9a98a8' }, 109: { n: 'Marble Bricks', b: '#e6e4ea', p: 'bricks', a: '#a8a6b4' },
  110: { n: 'Granite', b: '#9a5a48', p: 'rough', a: '#c88a70' }, 111: { n: 'Polished Granite', b: '#a86a54', p: 'polish', a: '#d09a80' }, 112: { n: 'Slate Tiles', b: '#4a5460', p: 'tiles', a: '#2a323c' },
  113: { n: 'Terracotta', b: '#b86a48', p: 'plain', a: '#a05a3a' }, 114: { n: 'White Concrete', b: '#eef0f2', p: 'plain', a: '#fff' }, 115: { n: 'Black Concrete', b: '#16171b', p: 'plain', a: '#000' },
  116: { n: 'Gray Concrete', b: '#6a6e76', p: 'plain', a: '#000' }, 117: { n: 'Red Concrete', b: '#b82a2a', p: 'plain', a: '#000' }, 118: { n: 'Blue Concrete', b: '#2a4ab8', p: 'plain', a: '#000' },
  119: { n: 'Green Concrete', b: '#2a8a3a', p: 'plain', a: '#000' }, 120: { n: 'Yellow Concrete', b: '#e8c42a', p: 'plain', a: '#000' }, 121: { n: 'Purple Concrete', b: '#7a2ab8', p: 'plain', a: '#000' },
  122: { n: 'Glass Block', b: '#cfe8f4', p: 'glass', a: '#ffffff' }, 123: { n: 'Tinted Glass', b: '#3a3a50', p: 'glass', a: '#8a8aa8' }, 124: { n: 'Mossy Cobblestone', b: '#707a70', p: 'moss', a: '#4a8a3a' },
  125: { n: 'Cracked Bricks', b: '#9a4a3a', p: 'cracked', a: '#3a2a28' }, 126: { n: 'Prismarine', b: '#4aa89a', p: 'prism', a: '#8aeadc' }, 127: { n: 'Sea Lantern', b: '#cfeee8', p: 'lantern2', a: '#ffffff', glow: 1 },
  128: { n: 'Basalt', b: '#3a3a44', p: 'columns', a: '#58586a' }, 129: { n: 'Copper Block', b: '#d07a4a', p: 'plates', a: '#f0a070' }, 130: { n: 'Oxidized Copper', b: '#4aa890', p: 'plates', a: '#78d0b8' },
  131: { n: 'Emerald Block', b: '#2ec060', p: 'gem', a: '#a0ffc0' }, 132: { n: 'Lapis Block', b: '#2a4ab0', p: 'speckle', a: '#e8f0ff' }, 133: { n: 'Amethyst Block', b: '#9a5ad0', p: 'gem', a: '#e0b8ff' },
  134: { n: 'Redstone Lamp', b: '#c8782a', p: 'lamp', a: '#ffe08a', glow: 1 }, 135: { n: 'Bookshelf', b: '#8a6a3a', p: 'books', a: '#a02a2a' }, 136: { n: 'Crafting Bench', b: '#8a5a2a', p: 'bench', a: '#d8c8a0' },
  137: { n: 'Barrel', b: '#7a5a32', p: 'barrel', a: '#4a3220' }, 138: { n: 'Dark Oak Planks', b: '#4a3220', p: 'planks', a: '#2e1e12' },
  139: { n: 'Rail', b: '#6a5a4a', p: 'rail', a: '#c8ccd4', ax: 'z' }, 140: { n: 'Rail', b: '#6a5a4a', p: 'rail', a: '#c8ccd4', ax: 'x' },
  141: { n: 'Powered Rail', b: '#6a5a4a', p: 'rail', a: '#e8c030', ax: 'z', pow: 1 }, 142: { n: 'Powered Rail', b: '#6a5a4a', p: 'rail', a: '#e8c030', ax: 'x', pow: 1 }
});
for (let k = 98; k <= 142; k++) { BLOCKS[k] = NB[k].b; COL[k] = toRGB(NB[k].b); BNAMES[k] = NB[k].n; }
const isRail = b => b >= 139 && b <= 142, isPowRail = b => b === 141 || b === 142, railVar = (b, xAxis) => isPowRail(b) ? (xAxis ? 142 : 141) : (xAxis ? 140 : 139);
function nbTexelNew(id, face, tu, tv, B, base, a, r, top, edge, cx, cy, d, n) {
  switch (B.p) {
    case 'sparks': return ((tu + tv) % 4 === 0 && r < .55) ? a : (d < 1.4 ? '#ffd23a' : n(.05));
    case 'confetti': return r < .3 ? ['#ff4a4a', '#ffd23a', '#4aa8ff', '#4aff7a', '#ff7bd5'][(tu * 3 + tv * 5) % 5] : n(.03);
    case 'bubbles': return ((tu * 5 + tv * 3) % 7 === 0) ? a : n(.06);
    case 'balloon': return top ? n(.05) : (d < 3.3 ? ((tu < 3 && tv < 3 && tu + tv < 4) ? '#fff' : shadeHex(base, 1.15 - d * .07)) : shadeHex(base, .7));
    case 'glitter': return r < .22 ? a : n(.06);
    case 'disco': return r < .12 ? a : (((tu % 2) ^ (tv % 2)) ? shadeHex(base, 1.15 + r * .2) : shadeHex(base, .8));
    case 'clock': return edge ? '#3a3a4a' : d < 3.1 ? (((tu === 3 || tu === 4) && tv < 4) || ((tv === 3 || tv === 4) && tu > 3) ? a : '#0c0c14') : base;
    case 'stars': return r < .1 ? a : r < .16 ? '#9aa8ff' : n(.05);
    case 'streamers': return ((tu + tv * 2) % 5 < 1) ? a : (((tu * 2 + tv) % 7 === 0) ? '#ffd23a' : n(.06));
    case 'marble': return ((tu * 2 + tv * 3) % 9 === 0 || ((tu - tv + 8) % 7 === 0 && r < .6)) ? a : n(.03);
    case 'polish': return edge ? shadeHex(base, .85) : ((tu < 3 && tv < 3 && tu + tv < 4) ? a : n(.04));
    case 'tiles': return (tu % 4 === 3 || tv % 4 === 3) ? a : n(.06);
    case 'plain': return n(.025);
    case 'glass': return edge ? shadeHex(base, .8) : ((tu + tv < 3 && (tu + tv) % 2 === 0) ? a : n(.03));
    case 'moss': return r < .4 ? a : r < .55 ? shadeHex(base, .8) : n(.08);
    case 'cracked': return ((tu + tv === 6 || tu + tv === 7) && r < .8) ? a : ((tv % 2 === 1 || (tu + ((tv >> 1) % 2 ? 2 : 0)) % 4 === 3) ? shadeHex(base, .75) : n(.07));
    case 'prism': return ((tu + tv) % 3 === 0) ? a : n(.1);
    case 'lantern2': return edge ? '#9ac8c0' : ((tu % 4 === 0 || tv % 4 === 0) ? '#bfe8e0' : a);
    case 'columns': return r < .1 ? a : (tu % 2 === 1 ? shadeHex(base, .85) : n(.05));
    case 'plates': return edge ? shadeHex(base, .75) : (((tu === 1 || tu === 6) && (tv === 1 || tv === 6)) ? a : n(.05));
    case 'gem': return ((tu + tv) % 4 === 0) ? a : (d < 2 ? shadeHex(base, 1.2) : n(.06));
    case 'lamp': return edge ? '#6a4a1a' : (d < 2.8 ? a : shadeHex(base, .8));
    case 'books': return top ? n(.06) : (tv % 4 === 0 ? '#5a3a1c' : shadeHex(['#a02a2a', '#2a5aa0', '#2a8a3a', '#c8a02a', '#6a2a8a'][(tu + (tv >> 2)) % 5], .85 + r * .3));
    case 'bench': return top ? ((tu % 4 === 0 || tv % 4 === 0) ? '#5a3a1c' : a) : (tv < 2 ? '#5a3a1c' : n(.08));
    case 'barrel': return edge ? '#2a1a10' : ((tv === 2 || tv === 5) ? a : (tu % 2 ? shadeHex(base, .9) : base));
    case 'rail': {
      const u = B.ax === 'z' ? tu : tv, w = B.ax === 'z' ? tv : tu;
      if (u === 1 || u === 6) return B.pow ? '#e8c030' : '#c8ccd4';
      if (B.pow && (u === 3 || u === 4) && w % 2 === 1) return '#a02a2a';
      if (w % 2 === 0) return shadeHex('#7a5a32', .9 + r * .2);
      return shadeHex(base, .85 + r * .3);
    }
  }
  return n();
}
for (let k = 98; k <= 139; k++) { PLACEABLE.push(k); HARD[k] = k >= 128 && k <= 131 ? 2 : 1; } PLACEABLE.push(141); for (const k of [139, 140, 141, 142]) { HARD[k] = .4; HGT[k] = .0625; }
const ITEMS = {
  waterbucket: { n: 'Water Bucket', i: '🪣', bucket: 14 }, lavabucket: { n: 'Lava Bucket', i: '🪣', bucket: 89 },
  apple: { n: 'Apple', i: '🍎', f: 4 }, mango: { n: 'Mango', i: '🥭', f: 5 }, carrot: { n: 'Carrot', i: '🥕', f: 3 }, bread: { n: 'Bread', i: '🍞', f: 5 }, cake: { n: 'Cake', i: '🍰', f: 8 },
  chicken: { n: 'Cooked Chicken', i: '🍗', f: 7 }, steak: { n: 'Steak', i: '🥩', f: 9 }, pork: { n: 'Cooked Pork', i: '🥓', f: 8 }, mutton: { n: 'Cooked Mutton', i: '🍖', f: 7 }, salmon: { n: 'Cooked Salmon', i: '🍣', f: 7 }, fish: { n: 'Cooked Fish', i: '🍤', f: 5 },
  rawchicken: { n: 'Raw Chicken', i: '🐔', f: 2 }, rawbeef: { n: 'Raw Beef', i: '🥩', f: 2 }, rawpork: { n: 'Raw Pork', i: '🐖', f: 2 }, rawmutton: { n: 'Raw Mutton', i: '🐑', f: 2 }, rawsalmon: { n: 'Raw Salmon', i: '🐟', f: 2 }, rawfish: { n: 'Raw Fish', i: '🐠', f: 1 },
  wheat: { n: 'Wheat', i: '🌾' }, egg: { n: 'Egg', i: '🥚' }, coal: { n: 'Coal', i: '⚫' }, rawiron: { n: 'Raw Iron', i: '🪨' }, rawgold: { n: 'Raw Gold', i: '🟡' }, ironingot: { n: 'Iron Ingot', i: '⬜' }, goldingot: { n: 'Gold Ingot', i: '🟨' }, diamond: { n: 'Diamond', i: '💎' },
  woodsword: { n: 'Wooden Sword', i: '🗡️', sword: 6 }, ironsword: { n: 'Iron Sword', i: '🗡️', sword: 8 }, diamondsword: { n: 'Diamond Sword', i: '🗡️', sword: 11 },
  medkit: { n: 'Medkit', i: '🩹', heal: 14 }, goldapple: { n: 'Golden Apple', i: '🍏', f: 10 }, cookie: { n: 'Cookie', i: '🍪', f: 2 }, burger: { n: 'Burger', i: '🍔', f: 9 },
  pistol: { n: 'Pistol', i: '🔫', rate: .35, dmg: 18, range: 70, pel: 1, spread: .008, auto: false }, smg: { n: 'SMG', i: '🔫', rate: .09, dmg: 9, range: 50, pel: 1, spread: .03, auto: true },
  rifle: { n: 'Assault Rifle', i: '🔫', rate: .13, dmg: 14, range: 90, pel: 1, spread: .012, auto: true }, shotgun: { n: 'Shotgun', i: '🔫', rate: .85, dmg: 12, range: 26, pel: 8, spread: .075, auto: false },
  sniper: { n: 'Sniper Rifle', i: '🔫', rate: 1.4, dmg: 80, range: 180, pel: 1, spread: 0, auto: false, zoom: true },
  pick1: { n: 'Wooden Pickaxe', i: '⛏️', tier: 1, spd: 2 }, pick2: { n: 'Stone Pickaxe', i: '⛏️', tier: 2, spd: 3.5 }, pick3: { n: 'Iron Pickaxe', i: '⛏️', tier: 3, spd: 5.5 }, pick4: { n: 'Diamond Pickaxe', i: '⛏️', tier: 4, spd: 9 },
  boat: { n: 'Wooden Boat', i: '🛶', boat: 1.7 }, speedboat: { n: 'Speed Boat', i: '🚤', boat: 3 }, lighter: { n: 'Lighter', i: '🔥', lighter: 1 },
  energy: { n: 'Energy Drink', i: '🥤', energy: 20 }, compass: { n: 'Compass', i: '🧭', compass: 1 }, bandage: { n: 'Bandage', i: '🩹', heal: 6 },
  warporb: { n: 'Warping Orb', i: '🔮', orb: 1 }, stick: { n: 'Stick', i: '🥢' }, minecart: { n: 'Minecart', i: '🛒', cart: 1 }, gunpowder: { n: 'Gunpowder', i: '💥' }, feather: { n: 'Feather', i: '🪶' }, paper: { n: 'Paper', i: '📄' }
};
const PICKS = ['pick1', 'pick2', 'pick3', 'pick4'];
const RECIPES = [
  { out: 'minecart', n: 1, need: { ironingot: 5 } }, { out: 139, n: 16, need: { ironingot: 6, stick: 1 } }, { out: 141, n: 6, need: { goldingot: 6, stick: 1 } },
  { out: 7, n: 4, need: { 4: 1 } }, { out: 'bread', n: 1, need: { wheat: 3 } }, { out: 'cake', n: 1, need: { wheat: 3, egg: 2, apple: 1 } },
  { out: 28, n: 1, need: { 3: 8 } }, { out: 'pick1', n: 1, need: { 7: 5 } }, { out: 'pick2', n: 1, need: { 7: 2, 3: 3 } },
  { out: 'pick3', n: 1, need: { 7: 2, ironingot: 3 } }, { out: 'pick4', n: 1, need: { 7: 2, diamond: 3 } },
  { out: 'woodsword', n: 1, need: { 7: 3 } }, { out: 'ironsword', n: 1, need: { 7: 1, ironingot: 2 } }, { out: 'diamondsword', n: 1, need: { 7: 1, diamond: 2 } },
  { out: 42, n: 3, need: { 10: 1 } }, { out: 43, n: 3, need: { 11: 1 } }, { out: 44, n: 3, need: { 5: 2 } }, { out: 45, n: 3, need: { 9: 1 } },
  { out: 46, n: 1, need: { 7: 3, 10: 3 } }, { out: 47, n: 1, need: { 7: 3, 11: 3 } }, { out: 48, n: 1, need: { 7: 3, 5: 3 } },
  { out: 49, n: 1, need: { 7: 8 } }, { out: 50, n: 1, need: { 49: 1, ironingot: 8 } }, { out: 51, n: 1, need: { 49: 1, goldingot: 8 } }, { out: 52, n: 1, need: { 49: 1, diamond: 8 } },
  { out: 53, n: 1, need: { 7: 6, wheat: 3 } }, { out: 54, n: 1, need: { goldingot: 9 } }, { out: 55, n: 1, need: { diamond: 9 } }, { out: 56, n: 1, need: { ironingot: 9 } },
  { out: 57, n: 1, need: { 3: 1 } }, { out: 58, n: 1, need: { coal: 1, ironingot: 1 } }, { out: 59, n: 1, need: { diamond: 1, 3: 4 } }, { out: 60, n: 1, need: { wheat: 9 } },
  { out: 'pistol', n: 1, need: { ironingot: 4, coal: 1 } }, { out: 'smg', n: 1, need: { ironingot: 6, coal: 2 } }, { out: 'rifle', n: 1, need: { ironingot: 8, coal: 3, 7: 2 } },
  { out: 'shotgun', n: 1, need: { ironingot: 7, 7: 3 } }, { out: 'sniper', n: 1, need: { ironingot: 8, diamond: 2 } },
  { out: 'medkit', n: 1, need: { 10: 2, goldingot: 1 } }, { out: 'goldapple', n: 1, need: { goldingot: 8, apple: 1 } }, { out: 'cookie', n: 2, need: { wheat: 2, egg: 1 } }, { out: 'burger', n: 1, need: { bread: 1, steak: 1 } },
  { out: 61, n: 2, need: { 7: 3 } }, { out: 62, n: 2, need: { 3: 3 } }, { out: 63, n: 2, need: { 8: 3 } }, { out: 64, n: 2, need: { 18: 3 } },
  { out: 'gunpowder', n: 2, need: { coal: 1, 6: 1 } }, { out: 65, n: 1, need: { gunpowder: 4, 6: 2 } }, { out: 'lighter', n: 1, need: { ironingot: 1, coal: 1 } },
  { out: 'boat', n: 1, need: { 7: 5, stick: 2 } }, { out: 'speedboat', n: 1, need: { ironingot: 5, 7: 3, coal: 1 } },
  { out: 'energy', n: 1, need: { apple: 2, wheat: 1 } }, { out: 'compass', n: 1, need: { ironingot: 4, rawgold: 1 } }, { out: 'bandage', n: 2, need: { 45: 2 } },
  { out: 'waterbucket', n: 1, need: { ironingot: 3, 9: 1 } }, { out: 'lavabucket', n: 1, need: { ironingot: 3, 84: 1 } },
  { out: 'warporb', n: 1, need: { diamond: 1, goldingot: 1, ironingot: 1 } }, { out: 'stick', n: 4, need: { 7: 1 } }, { out: 'feather', n: 2, need: { egg: 1 } }, { out: 'paper', n: 3, need: { wheat: 3 } }
];
const COOK = [
  { in: 'rawbeef', out: 'steak', t: 4 }, { in: 'rawchicken', out: 'chicken', t: 4 }, { in: 'rawpork', out: 'pork', t: 4 }, { in: 'rawmutton', out: 'mutton', t: 4 },
  { in: 'rawsalmon', out: 'salmon', t: 3 }, { in: 'rawfish', out: 'fish', t: 3 }, { in: 'rawiron', out: 'ironingot', t: 6 }, { in: 'rawgold', out: 'goldingot', t: 6 }
];
const normKey = k => /^\d+$/.test(String(k)) ? +k : k;
const itemName = k => typeof k === 'number' ? (BNAMES[k] || 'Block') : ITEMS[k].n;
/* ---------------- Pixel-art icons (drawn with canvas, no emojis) ---------------- */
const hex2 = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const shadeHex = (h, f) => { const c = hex2(h).map(v => clamp(Math.round(v * f), 0, 255)); return `rgb(${c[0]},${c[1]},${c[2]})`; };
const mixHex = (a, b, t) => { const x = hex2(a), y = hex2(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };
const ihash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 1274126177) | 0; h = (h ^ (h >>> 13)) * 1103515245 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const ICON_CACHE = {};
/* ----- block textures: returns a CSS colour for texel (tu,tv) in 0..7 on a 'top' or 'side' face ----- */
function blockTexel(id, face, tu, tv) {
  if (id >= 66 && id <= 97) return nbTexel(id, face, tu, tv);
  if (id >= 61 && id <= 64) return blockTexel([7, 3, 8, 18][id - 61], face, tu, tv);
  if (id === 65) {
    if (face === 'top') return (tu >= 3 && tu <= 4 && tv >= 3 && tv <= 4) ? '#2a2a2e' : (tu === 5 && tv === 2) ? '#ffb020' : shadeHex('#a82820', .9 + ihash(65, tu, tv) * .2);
    if (tv === 0 || tv === 7) return '#7a1812';
    if (tv >= 2 && tv <= 5) return (tv >= 3 && tv <= 4 && (tu === 1 || tu === 3 || tu === 5 || tu === 6)) ? '#3a1a14' : '#e8e0d0';
    return shadeHex('#c0302a', .9 + ihash(65, tu, tv) * .2);
  }
  const base = BLOCKS[id] || '#888888', r = ihash(id, tu, tv * 3 + (face === 'top' ? 17 : 5));
  const nz = (a = .1) => shadeHex(base, 1 - a + r * a * 2);
  const side = face !== 'top';
  if (id === 1 || id === 17 || id === 23) { if (!side) return nz(.12); return tv < 2 + (r < .5 ? 1 : 0) ? shadeHex(base, .95 + r * .1) : shadeHex('#7a5233', .85 + r * .3); }
  if (id === 2) return shadeHex('#7a5233', .8 + r * .4);
  if (id === 3) return r < .18 ? shadeHex('#8a8a8f', .7) : r > .88 ? shadeHex('#8a8a8f', 1.2) : nz(.07);
  if (id === 57) { const k = ((tu + (tv >> 1) * 3) % 4); return k === 0 || tv % 3 === 0 && tu % 2 === 0 ? shadeHex('#5a5a5e', .8 + r * .3) : shadeHex('#8d8d92', .85 + r * .3); }
  if (id === 4) { if (!side) { const d = Math.hypot(tu - 3.5, tv - 3.5); return Math.floor(d) % 2 ? '#8a6a3a' : '#a98650'; } return tu % 3 === 0 ? '#4a3018' : shadeHex('#6b4a2b', .85 + r * .3); }
  if (id === 5 || id === 19 || id === 22) return r < .3 ? shadeHex(base, .7) : r > .8 ? shadeHex(base, 1.3) : shadeHex(base, .95);
  if (id === 6 || id === 18) return id === 18 && side && tv === 3 ? shadeHex(base, .8) : nz(.07);
  if (id === 7) { if (tv % 4 === 3) return shadeHex(base, .65); const off = ((tv >> 2) % 2) * 4; return (tu + off) % 8 === 0 ? shadeHex(base, .8) : shadeHex(base, .95 + r * .12); }
  if (id === 8) { const row = tv >> 1, off = row % 2 ? 2 : 0; return tv % 2 === 1 || (tu + off) % 4 === 3 ? '#cfc7b8' : shadeHex(base, .9 + r * .2); }
  if (id === 9) return nz(.04);
  if (id === 12) { const d = Math.max(Math.abs(tu - 3.5), Math.abs(tv - 3.5)); return d < 2 ? '#fff6c0' : shadeHex(base, .95 + r * .1); }
  if (id === 58) { const d = Math.max(Math.abs(tu - 3.5), Math.abs(tv - 3.5)); return d < 1.5 ? '#fffbe0' : d < 3 ? '#ffcf5a' : '#6a5030'; }
  if (id === 15) return (tu + tv) % 5 === 0 ? '#e8f6ff' : nz(.06);
  if (id === 16) return tu % 3 === 1 ? shadeHex(base, .7) : r < .1 ? '#d8e8a0' : shadeHex(base, .95);
  if (id >= 24 && id <= 27) return r < .28 ? shadeHex(base, .9 + r * .8) : shadeHex('#8a8a8f', .85 + r * .25);
  if (id === 28) { if (side && tu > 1 && tu < 6 && tv > 3 && tv < 7) return tv > 5 ? '#ff9a2a' : '#1a1a1e'; return nz(.08); }
  if (id === 29) return (tu % 7 === 0 && tv % 7 === 0) ? '#2a2c30' : (tu + tv) % 7 === 0 ? shadeHex(base, 1.3) : nz(.06);
  if (id === 53) { if (!side) return tv % 4 === 3 ? shadeHex('#b88a4a', .7) : shadeHex('#b88a4a', .95 + r * .1); if (tv % 4 === 3) return '#8a5a2b'; const cols = ['#c0392b', '#2e6bd0', '#2f9a3a', '#e0a020', '#8a3ad6', '#e8e0d0']; return shadeHex(cols[Math.floor(ihash(tu, tv >> 2, 9) * 6)], .85 + r * .3); }
  if (id === 54 || id === 55 || id === 56) { const hl = (tu + tv === 5 || tu + tv === 6) ? 1.35 : 1; const edge = tu === 0 || tv === 0 || tu === 7 || tv === 7; return shadeHex(base, (edge ? .8 : .95) * hl + r * .06); }
  if (id === 59) return r < .12 ? '#5a3a8a' : shadeHex('#1c1428', .7 + r * .8);
  if (id === 60) return side ? (tu % 2 === 0 ? shadeHex(base, .85 + r * .2) : shadeHex(base, 1.05 + r * .1)) : shadeHex(base, .9 + r * .15) + '';
  if (id >= 42 && id <= 45) { const e = tu === 0 || tv === 0 || tu === 7 || tv === 7; return e ? shadeHex(base, .78) : (tu + tv) % 2 ? shadeHex(base, .96) : shadeHex(base, 1.04); }
  if (id >= 46 && id <= 48) { if (side) return tv < 3 ? shadeHex(base, .9 + r * .1) : '#6b4a2b'; return tv < 2 && tu > 0 && tu < 7 ? '#f4f4f4' : (tu + tv) % 4 === 0 ? shadeHex(base, 1.1) : shadeHex(base, .95); }
  if (id >= 49 && id <= 52) {
    const trim = id === 49 ? '#4a3018' : id === 50 ? '#7a8088' : id === 51 ? '#a07810' : '#1ea0a0';
    if (!side) return (tu === 0 || tu === 7 || tv === 0 || tv === 7) ? trim : shadeHex(base, .9 + r * .15);
    if (tu === 0 || tu === 7 || tv === 3 || tv === 7 || tv === 0) return trim;
    if (tu >= 3 && tu <= 4 && tv >= 3 && tv <= 4) return id === 49 ? '#d8d8d8' : '#fff2a0';
    return shadeHex(base, .85 + r * .25);
  }
  return nz(.1);
}
/* isometric cube icon on a 32x32 grid, drawn at 2x */
function drawBlockIcon(ctx, id) {
  const hgt = HGT[id] || 1, drop = Math.round(14 * (1 - hgt)); const S = 2; ctx.clearRect(0, 0, 64, 64);
  const topY = 9 + drop, px = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x * S, y * S, S, S); };
  const outline = '#14101c', out = new Set(), cell = [];
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const cx = x + .5, cy = y + .5; let face = null, u = 0, v = 0;
    if (Math.abs(cx - 16) / 14 + Math.abs(cy - topY) / 7 <= 1) { face = 'top'; const a = (cx - 16) / 14, b = (cy - topY) / 7; u = (a + b) / 2 + .5; v = (b - a) / 2 + .5; }
    else if (cx >= 2 && cx < 16 && cy >= topY + (cx - 2) / 2 && cy <= 23 + (cx - 2) / 2) { face = 'L'; u = (cx - 2) / 14; v = (cy - (topY + (cx - 2) / 2)) / (23 - topY || 1); }
    else if (cx >= 16 && cx <= 30 && cy >= 16 + drop - (cx - 16) / 2 && cy <= 30 - (cx - 16) / 2) { face = 'R'; u = (cx - 16) / 14; v = (cy - (16 + drop - (cx - 16) / 2)) / (14 - drop || 1); }
    if (!face) continue; cell[y * 32 + x] = 1;
    const tu = clamp(Math.floor(u * 8), 0, 7), tv = clamp(Math.floor(v * 8), 0, 7);
    let col = blockTexel(id, face === 'top' ? 'top' : 'side', tu, tv);
    const m = face === 'top' ? 1 : face === 'L' ? .78 : .58;
    if (m !== 1) { const mm = /rgb\((\d+),(\d+),(\d+)\)/.exec(col); const c3 = mm ? [+mm[1], +mm[2], +mm[3]] : hex2(col); col = `rgb(${Math.round(c3[0] * m)},${Math.round(c3[1] * m)},${Math.round(c3[2] * m)})`; }
    px(x, y, col);
  }
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (!cell[y * 32 + x]) {
    const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => cell[(y + dy) * 32 + (x + dx)] && x + dx >= 0 && x + dx < 32);
    if (n) px(x, y, outline);
  }
}
/* 16x16 pixel sprites for items */
function mkSprite(fn) {
  const g = Array.from({ length: 16 }, () => Array(16).fill(null));
  const P = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < 16 && y >= 0 && y < 16) g[y][x] = c; };
  const R = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P(x + i, y + j, c); };
  const D = (cx, cy, r, c) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + r * .6) P(x, y, c); };
  const E = (cx, cy, rx, ry, c) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.05) P(x, y, c); };
  const L = (x1, y1, x2, y2, c) => { const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) || 1; for (let i = 0; i <= n; i++) P(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n, c); };
  fn({ P, R, D, E, L }); return g;
}
const HEART_CELLS = [[3,3,4,2],[9,3,4,2],[2,5,12,3],[3,8,10,1],[4,9,8,1],[5,10,6,1],[6,11,4,1],[7,12,2,1]];
const heartSpr = mode => ({ P }) => HEART_CELLS.forEach(([x, y, w, h]) => { for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) { const X = x + a, Y = y + b, on = mode === 'full' || (mode === 'half' && X < 8); P(X, Y, on ? (Y >= 10 ? '#b01c30' : (X <= 5 && Y <= 5 ? '#ff8a98' : '#e8243c')) : '#3b2c3a'); } });
const foodSpr = mode => ({ P }) => {
  const bone = [[7, 9], [6, 10], [5, 10], [5, 11], [4, 11], [4, 12], [3, 12], [2, 12], [2, 13], [3, 13], [1, 13], [2, 14], [3, 14], [6, 9]];
  bone.forEach(([x, y]) => P(x, y, mode === 'empty' ? '#4a4538' : (x + y) % 3 === 0 ? '#cfc5a8' : '#f4ecd8'));
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x - 9.5) ** 2 + (y - 5.5) ** 2 <= 17) { const on = mode === 'full' || (mode === 'half' && x <= 9); P(x, y, on ? (y <= 3 && x <= 10 ? '#f0a85a' : y >= 7 ? '#a85a1a' : '#d07a2a') : '#3b3326'); }
};
const SPR = {};
const fishSpr = (body, belly, fin) => ({ P, R, E, L }) => { E(7, 8, 5, 3, body); E(7, 10, 4, 1, belly); for (let i = 0; i < 4; i++) L(12 + i * .5, 8 - i, 12 + i * .5, 8 + i, fin); P(4, 7, '#111'); L(6, 5, 9, 4, fin); };
const meatSpr = (a, b, bone) => ({ P, R, D, L }) => { D(7, 7, 4, a); D(6, 6, 2, b); L(10, 10, 13, 13, bone); R(12, 12, 3, 3, bone); P(14, 11, bone); P(11, 14, bone); };
const pickSpr = mat => ({ P, R, L }) => { L(3, 14, 11, 6, '#8a5a2b'); L(4, 14, 12, 6, '#a47038'); L(3, 7, 7, 3, mat); L(7, 3, 13, 6, mat); L(3, 8, 7, 4, shadeHex(mat, .75)); L(7, 4, 13, 7, shadeHex(mat, .75)); L(4, 6, 8, 3, shadeHex(mat, 1.25)); };
const swordSpr = mat => ({ P, R, L }) => { L(5, 11, 13, 3, mat); L(6, 11, 13, 4, shadeHex(mat, .78)); L(4, 10, 12, 2, shadeHex(mat, 1.2)); L(4, 8, 8, 12, '#d0a020'); L(3, 9, 7, 13, '#a07810'); L(2, 14, 4, 12, '#6b4a2b'); L(1, 14, 3, 13, '#4a3018'); };
Object.assign(SPR, {
  apple: ({ P, R, D }) => { D(8, 9, 5, '#d62a2a'); D(6, 8, 2, '#f04a4a'); P(5, 7, '#ff9a9a'); R(8, 3, 1, 3, '#6b4a2b'); R(9, 3, 3, 2, '#3fa83a'); },
  goldapple: ({ P, R, D }) => { D(8, 9, 5, '#e8b020'); D(6, 8, 2, '#ffd83a'); P(5, 7, '#fff6b0'); R(8, 3, 1, 3, '#6b4a2b'); R(9, 3, 3, 2, '#3fa83a'); P(12, 5, '#fff'); P(3, 12, '#fff'); },
  mango: ({ P, R, E }) => { E(8, 9, 5, 4, '#f0a020'); E(10, 10, 3, 3, '#e8602a'); E(6, 8, 2, 2, '#ffd060'); R(7, 4, 2, 2, '#6b4a2b'); R(9, 3, 3, 2, '#3fa83a'); },
  carrot: ({ P, R, D, L }) => { for (let i = 0; i <= 10; i++) D(4 + i * .9, 6 + i * .85, 2.2 - i * .17, i % 3 ? '#f08a20' : '#e07010'); L(3, 5, 1, 2, '#3fa83a'); L(3, 5, 4, 1, '#3fa83a'); L(3, 5, 6, 2, '#58c040'); },
  bread: ({ P, R, E, L }) => { E(8, 9, 6, 4, '#c88a3a'); E(8, 8, 5, 3, '#dba04a'); L(5, 6, 6, 9, '#a8702a'); L(8, 5, 9, 9, '#a8702a'); L(11, 6, 12, 9, '#a8702a'); R(3, 12, 10, 1, '#a8702a'); },
  cake: ({ P, R, D }) => { R(2, 12, 12, 2, '#cfcfd8'); R(3, 7, 10, 5, '#f4e4c8'); R(3, 6, 10, 3, '#ff6a9a'); for (let i = 0; i < 5; i++) R(3 + i * 2, 9, 1, 2, '#ff6a9a'); R(3, 9, 10, 1, '#ff8aae'); D(8, 5, 1, '#d02020'); P(8, 3, '#3fa83a'); },
  chicken: meatSpr('#c47a2c', '#e0a050', '#f0e8d8'), rawchicken: meatSpr('#f0b8a8', '#ffd8cc', '#f0e8d8'),
  steak: ({ P, R, E, L }) => { E(8, 8, 6, 5, '#f0d8c0'); E(8, 8, 5, 4, '#a04a2a'); E(7, 7, 2, 2, '#c0623a'); L(5, 10, 10, 11, '#7a3418'); P(11, 6, '#7a3418'); },
  rawbeef: ({ P, R, E, L }) => { E(8, 8, 6, 5, '#f0d8c0'); E(8, 8, 5, 4, '#c0392b'); E(7, 7, 2, 2, '#e0605a'); L(5, 10, 10, 8, '#f4c8c0'); L(6, 6, 9, 6, '#f4c8c0'); },
  pork: ({ P, R, E, L }) => { E(8, 8, 6, 5, '#e0a070'); E(7, 7, 4, 3, '#d08a5a'); L(5, 5, 9, 4, '#f0c8a0'); L(5, 11, 11, 11, '#9a5a30'); },
  rawpork: ({ P, R, E, L }) => { E(8, 8, 6, 5, '#f4b0b0'); E(7, 7, 4, 3, '#f08a8a'); L(5, 5, 9, 4, '#ffe0e0'); },
  mutton: meatSpr('#a05a3a', '#c07a50', '#f0e8d8'), rawmutton: meatSpr('#d86a6a', '#f09090', '#f0e8d8'),
  salmon: fishSpr('#e0804a', '#f4b090', '#c06030'), rawsalmon: fishSpr('#f08070', '#ffc0b0', '#d86050'),
  fish: fishSpr('#c8a070', '#e8d0a8', '#a07840'), rawfish: fishSpr('#8aa0b8', '#d0dce8', '#5a7088'),
  wheat: ({ P, R, L }) => { L(8, 14, 8, 5, '#c8a030'); for (let i = 0; i < 4; i++) { P(7, 4 + i * 2, '#e8c040'); P(9, 5 + i * 2, '#e8c040'); P(6, 3 + i * 2, '#d8b030'); P(10, 4 + i * 2, '#d8b030'); } P(8, 2, '#e8c040'); P(8, 3, '#e8c040'); },
  egg: ({ P, R, E }) => { E(8, 9, 4, 5, '#f4ecd8'); E(7, 7, 1.5, 2, '#ffffff'); },
  coal: ({ P, R, D }) => { D(8, 8, 5, '#2a2a30'); D(6, 6, 2, '#4a4a52'); D(11, 10, 2, '#1a1a1e'); P(9, 5, '#5a5a64'); P(5, 10, '#44444c'); },
  rawiron: ({ P, R, D }) => { D(8, 8, 5, '#9a8a80'); D(6, 6, 2, '#baa89a'); P(10, 9, '#d8a878'); P(9, 11, '#d8a878'); P(6, 10, '#d8a878'); P(11, 6, '#7a6a60'); },
  rawgold: ({ P, R, D }) => { D(8, 8, 5, '#a09060'); D(6, 6, 2, '#c0b078'); P(10, 9, '#ffd83a'); P(9, 11, '#ffd83a'); P(6, 10, '#ffd83a'); P(7, 7, '#ffe27a'); },
  ironingot: ({ P, R, L }) => { for (let i = 0; i < 4; i++) L(3, 11 - i, 11, 7 - i, i === 0 ? '#9ea4ac' : i === 3 ? '#f4f6f8' : '#d8dce0'); R(3, 11, 9, 1, '#7a8088'); L(11, 7, 11, 11, '#8a9098'); L(12, 7, 12, 11, '#8a9098'); },
  goldingot: ({ P, R, L }) => { for (let i = 0; i < 4; i++) L(3, 11 - i, 11, 7 - i, i === 0 ? '#c8a010' : i === 3 ? '#fff2a0' : '#ffd83a'); R(3, 11, 9, 1, '#a07810'); L(11, 7, 11, 11, '#b08a10'); L(12, 7, 12, 11, '#b08a10'); },
  diamond: ({ P, R, L }) => { R(5, 4, 6, 2, '#7ff6f6'); R(3, 6, 10, 2, '#3df0f0'); R(4, 8, 8, 2, '#2ac8d0'); R(6, 10, 4, 2, '#1ea0b0'); R(7, 12, 2, 1, '#1a8090'); R(5, 4, 2, 1, '#ffffff'); P(4, 6, '#ffffff'); P(8, 6, '#b8ffff'); },
  pick1: pickSpr('#b88a4a'), pick2: pickSpr('#8a8a8f'), pick3: pickSpr('#d8dce0'), pick4: pickSpr('#3df0f0'),
  woodsword: swordSpr('#b88a4a'), ironsword: swordSpr('#d8dce0'), diamondsword: swordSpr('#3df0f0'),
  medkit: ({ P, R }) => { R(2, 5, 12, 9, '#f4f4f4'); R(2, 12, 12, 2, '#cfcfd8'); R(5, 3, 6, 2, '#888890'); R(7, 6, 2, 7, '#d62a2a'); R(5, 8, 6, 2, '#d62a2a'); },
  cookie: ({ P, R, D }) => { D(8, 8, 5, '#c8883a'); D(7, 7, 3, '#d89a4a'); P(6, 6, '#4a2a14'); P(10, 7, '#4a2a14'); P(8, 10, '#4a2a14'); P(5, 9, '#4a2a14'); P(11, 10, '#4a2a14'); },
  burger: ({ P, R, E }) => { E(8, 5, 6, 3, '#d89a4a'); E(8, 4, 5, 2, '#e8aa5a'); P(6, 3, '#fff0c0'); P(9, 4, '#fff0c0'); P(11, 3, '#fff0c0'); R(2, 8, 12, 1, '#4cc43a'); R(3, 9, 10, 2, '#6b3a22'); R(2, 11, 12, 1, '#ffd23a'); R(3, 12, 10, 2, '#d89a4a'); },
  pistol: ({ P, R, L }) => { R(2, 5, 11, 3, '#5a5e68'); R(2, 5, 11, 1, '#8a8e98'); R(12, 5, 2, 2, '#2a2a2e'); R(3, 8, 4, 5, '#4a3222'); R(4, 8, 2, 5, '#6a4a32'); R(7, 8, 1, 2, '#2a2a2e'); P(3, 4, '#2a2a2e'); P(12, 4, '#2a2a2e'); },
  smg: ({ P, R }) => { R(1, 6, 12, 3, '#46484f'); R(1, 6, 12, 1, '#7a7c86'); R(12, 7, 3, 1, '#2a2a2e'); R(6, 9, 2, 6, '#2a2a2e'); R(3, 9, 2, 3, '#3a2a22'); R(0, 6, 1, 3, '#2a2a2e'); P(4, 5, '#2a2a2e'); P(11, 5, '#2a2a2e'); },
  rifle: ({ P, R }) => { R(0, 7, 4, 3, '#7a4a22'); R(0, 7, 4, 1, '#9a6a3a'); R(4, 6, 8, 3, '#3a3e46'); R(4, 6, 8, 1, '#6a6e76'); R(12, 7, 4, 1, '#2a2a2e'); R(6, 9, 2, 5, '#2a2a2e'); R(8, 4, 3, 2, '#2a2a2e'); R(9, 4, 1, 1, '#4af'); R(4, 9, 1, 2, '#2a2a2e'); },
  shotgun: ({ P, R }) => { R(0, 8, 5, 3, '#8a5a2b'); R(0, 8, 5, 1, '#aa7a4b'); R(5, 7, 10, 2, '#5a5e68'); R(5, 7, 10, 1, '#8a8e98'); R(5, 9, 8, 1, '#3a3c42'); R(7, 10, 4, 2, '#7a4a22'); P(14, 6, '#2a2a2e'); },
  sniper: ({ P, R }) => { R(0, 8, 3, 3, '#3a4a3a'); R(3, 8, 7, 2, '#3a4a3a'); R(3, 8, 7, 1, '#5a6a5a'); R(10, 8, 6, 1, '#2a2a2e'); R(5, 5, 6, 2, '#222226'); R(5, 5, 6, 1, '#555'); R(4, 5, 1, 2, '#4af'); R(11, 5, 1, 2, '#4af'); R(6, 7, 1, 1, '#2a2a2e'); R(6, 10, 1, 3, '#2a2a2e'); R(11, 9, 1, 3, '#2a2a2e'); R(4, 10, 2, 3, '#2a2a2e'); },
  boat: ({ P, R, L }) => { R(1, 7, 2, 4, '#b88a4a'); R(13, 7, 2, 4, '#b88a4a'); R(2, 9, 12, 3, '#a47038'); R(3, 12, 10, 1, '#6b4a2b'); R(3, 8, 10, 1, '#6b4a2b'); R(4, 9, 8, 1, '#c89a58'); L(8, 2, 12, 9, '#6b4a2b'); R(11, 9, 3, 1, '#8a5a2b'); P(7, 2, '#8a5a2b'); },
  speedboat: ({ P, R }) => { R(0, 9, 16, 3, '#d62a2a'); R(0, 9, 16, 1, '#f4f4f4'); R(1, 12, 13, 1, '#8a1818'); R(6, 5, 4, 4, '#8ad0ff'); R(6, 5, 4, 1, '#d8f0ff'); R(5, 8, 7, 1, '#444'); R(0, 6, 2, 3, '#333'); R(13, 7, 2, 2, '#f4f4f4'); P(1, 5, '#777'); },
  lighter: ({ P, R }) => { R(5, 7, 6, 7, '#aab0ba'); R(5, 7, 1, 7, '#e8ecf2'); R(10, 7, 1, 7, '#7a808a'); R(5, 5, 6, 2, '#6a6e78'); R(6, 4, 2, 1, '#2a2a2e'); R(7, 2, 2, 2, '#ff8a1a'); P(8, 1, '#ffd23a'); P(7, 3, '#ffe27a'); R(6, 10, 4, 2, '#d62a2a'); },
  energy: ({ P, R }) => { R(5, 3, 6, 11, '#2a9a3a'); R(5, 3, 1, 11, '#58c868'); R(5, 3, 6, 2, '#c8ccd4'); R(5, 12, 6, 2, '#c8ccd4'); R(8, 2, 2, 1, '#8a8e98'); R(8, 6, 2, 2, '#ffe23a'); R(7, 8, 2, 2, '#ffe23a'); R(6, 10, 2, 1, '#ffe23a'); },
  compass: ({ P, R, D, L }) => { D(8, 8, 6, '#8a8e98'); D(8, 8, 5, '#f4f0e0'); L(8, 8, 11, 4, '#d62a2a'); L(8, 8, 5, 12, '#2a2a30'); P(8, 8, '#222'); P(8, 4, '#2a2a30'); P(8, 12, '#2a2a30'); P(4, 8, '#2a2a30'); P(12, 8, '#2a2a30'); R(7, 1, 2, 2, '#6a6e78'); },
  bandage: ({ P, R }) => { R(2, 6, 12, 5, '#f0d8b8'); R(2, 6, 12, 1, '#fff0d8'); R(2, 6, 1, 5, '#d8b890'); R(13, 6, 1, 5, '#d8b890'); R(6, 6, 4, 5, '#fffaf0'); R(7, 8, 2, 1, '#d62a2a'); P(7, 7, '#e8c8a0'); P(9, 9, '#e8c8a0'); R(4, 8, 1, 1, '#e8c8a0'); R(11, 8, 1, 1, '#e8c8a0'); },
  stick: ({ P, R, L }) => { L(3, 13, 12, 4, '#8a5a2b'); L(4, 13, 13, 4, '#a47038'); L(3, 12, 11, 4, '#6b4a2b'); P(12, 3, '#6b4a2b'); },
  gunpowder: ({ P, R, E }) => { E(8, 10, 6, 3, '#3a3a42'); E(8, 8, 4, 3, '#4a4a54'); E(8, 6, 2, 2, '#5a5a66'); P(6, 8, '#8a8a96'); P(10, 9, '#8a8a96'); P(8, 5, '#9a9aa6'); P(5, 11, '#6a6a76'); },
  feather: ({ P, R, L }) => { L(3, 13, 12, 3, '#d0d6e4'); L(4, 13, 13, 3, '#f4f6fc'); L(5, 11, 9, 6, '#ffffff'); L(6, 12, 11, 7, '#e8ecf6'); L(7, 10, 11, 5, '#ffffff'); L(8, 9, 12, 4, '#e8ecf6'); L(9, 8, 12, 3, '#ffffff'); L(10, 7, 13, 3, '#d0d6e4'); },
  paper: ({ P, R }) => { R(3, 2, 10, 12, '#f4f0e0'); R(3, 2, 10, 1, '#ffffff'); R(3, 2, 1, 12, '#fffaf0'); R(12, 2, 1, 12, '#d8d2c0'); R(5, 5, 6, 1, '#b8b0a0'); R(5, 8, 6, 1, '#b8b0a0'); R(5, 11, 4, 1, '#b8b0a0'); R(10, 12, 3, 2, '#d8d2c0'); },
  waterbucket: ({ P, R }) => { R(4, 5, 8, 9, '#9aa0a8'); R(4, 5, 8, 1, '#c8ced6'); R(5, 6, 6, 3, '#3a80e8'); R(4, 13, 8, 1, '#6a7078'); R(3, 4, 1, 3, '#6a7078'); R(12, 4, 1, 3, '#6a7078'); },
  lavabucket: ({ P, R }) => { R(4, 5, 8, 9, '#9aa0a8'); R(4, 5, 8, 1, '#c8ced6'); R(5, 6, 6, 3, '#ff6a1a'); R(6, 6, 2, 1, '#ffd23a'); R(4, 13, 8, 1, '#6a7078'); R(3, 4, 1, 3, '#6a7078'); R(12, 4, 1, 3, '#6a7078'); },
  minecart: ({ P, R, D, E }) => { R(2, 5, 12, 1, '#b4bac4'); R(2, 6, 12, 6, '#7a7f88'); R(3, 7, 10, 4, '#2e3238'); R(2, 12, 12, 1, '#5a5f68'); D(5, 13, 2, '#2a2a2e'); D(11, 13, 2, '#2a2a2e'); P(5, 13, '#9a9ea8'); P(11, 13, '#9a9ea8'); },
  warporb: ({ P, R, D, E }) => { D(8, 8, 6, '#6a2ab8'); D(8, 8, 5, '#9a4ae8'); D(7, 7, 3, '#c07aff'); P(6, 5, '#f0d8ff'); P(7, 5, '#f0d8ff'); P(5, 6, '#f0d8ff'); R(5, 10, 6, 1, '#7a34c8'); P(11, 4, '#fff'); P(12, 5, '#d8b0ff'); P(3, 11, '#d8b0ff'); },
  ui_heart: heartSpr('full'), ui_heart_h: heartSpr('half'), ui_heart_0: heartSpr('empty'),
  ui_food: foodSpr('full'), ui_food_h: foodSpr('half'), ui_food_0: foodSpr('empty'),
  ui_jump: ({ P, R }) => { for (let i = 0; i < 6; i++) R(7 - i, 2 + i, 2 + i * 2, 1, i < 3 ? '#9aff9a' : '#6bff6b'); R(5, 8, 6, 5, '#6bff6b'); R(5, 8, 2, 5, '#9aff9a'); R(9, 8, 2, 5, '#3ab83a'); R(4, 14, 8, 1, '#3ab83a'); },
  ui_crouch: ({ P, R }) => { R(5, 2, 6, 5, '#ffb04a'); R(5, 2, 2, 5, '#ffd08a'); for (let i = 0; i < 4; i++) R(4 + i, 7 + i, 8 - i * 2, 1, '#ffb04a'); R(7, 11, 2, 1, '#ffb04a'); R(2, 14, 12, 1, '#c8ccd4'); R(2, 13, 2, 1, '#8a8e98'); R(12, 13, 2, 1, '#8a8e98'); },
  ui_mine: ({ P, R, L }) => { L(2, 14, 9, 7, '#8a5a2b'); L(3, 14, 10, 7, '#a47038'); L(4, 3, 8, 2, '#d8dce8'); L(8, 2, 13, 6, '#d8dce8'); L(4, 4, 8, 3, '#8a8e98'); L(8, 3, 13, 7, '#8a8e98'); L(14, 14, 7, 7, '#e8ecf4'); L(13, 14, 7, 8, '#b8bcc8'); R(11, 13, 4, 1, '#c89a48'); L(13, 11, 15, 13, '#6b4a2b'); },
  ui_build: ({ P, R }) => { R(2, 6, 12, 8, '#b88a4a'); R(2, 6, 12, 2, '#d8aa66'); R(2, 11, 12, 1, '#8a6228'); R(7, 6, 1, 8, '#8a6228'); R(2, 2, 6, 1, '#6bff6b'); R(4, 0, 2, 5, '#6bff6b'); R(10, 2, 4, 1, '#6bff6b'); R(11, 1, 2, 3, '#6bff6b'); }
});
function drawItemIcon(ctx, k) {
  ctx.clearRect(0, 0, 64, 64); const fn = SPR[k]; if (!fn) { ctx.font = '40px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText((ITEMS[k] && ITEMS[k].i) || '?', 32, 36); return; }
  const g = mkSprite(fn), S = 4;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (!g[y][x]) {
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy] && g[y + dy][x + dx])) { ctx.fillStyle = '#14101c'; ctx.fillRect(x * S, y * S, S, S); }
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (g[y][x]) { ctx.fillStyle = g[y][x]; ctx.fillRect(x * S, y * S, S, S); }
}
function iconUrl(k) {
  k = String(k); if (ICON_CACHE[k]) return ICON_CACHE[k];
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  try { if (/^\d+$/.test(k)) drawBlockIcon(x, +k); else drawItemIcon(x, k); } catch (e) { console.warn('icon failed', k, e); }
  let u = ''; try { u = c.toDataURL(); } catch (e) {} return ICON_CACHE[k] = u;
}
const iconHtml = k => `<img class="pix" alt="" src="${iconUrl(k)}">`;
const isFood = k => typeof k === 'string' && !!ITEMS[k] && ITEMS[k].f > 0;

/* ---------------- Skins (premium, bought with BloxenCoin) ---------------- */
const SKINS = [
  { id: 'hoodie', name: 'Hoodie Kid', price: 0, desc: 'A chill red hoodie, big purple eyes and fresh sneakers.', head: '#e2b48c', hair: '#4a3226', torso: '#b8473f', arms: '#b8473f', legs: '#22384e', hand: '#e2b48c', boots: '#5a3a30', iris: '#7a5ad8', accent: '#7a2a2a', glow: '#fff', extras: ['hoodie', 'bigEyes'] },
  { id: 'rookie', name: 'Rookie', price: 0, desc: 'Everyone starts somewhere.', head: '#c68b59', hair: '#3b2a1a', torso: '#2e9bd6', arms: '#2e9bd6', legs: '#3b3fa8', hand: '#c68b59', accent: '#fff', glow: '#fff', extras: [] },
  { id: 'neko', name: 'Neon Neko', price: 400, desc: 'Pink cat ears, a swishy tail and glowing cyber stripes.', head: '#ffd6e0', hair: '#ff7bb5', torso: '#3a3a5a', arms: '#3a3a5a', legs: '#2a2a44', hand: '#ffd6e0', boots: '#ff7bb5', accent: '#ff7bb5', glow: '#ffe14d', extras: ['catears', 'tail', 'stripes'] },
  { id: 'ninja', name: 'Cyber Ninja', price: 300, desc: 'Stealth suit with neon circuitry, glowing visor and a flowing scarf.', head: '#15151c', torso: '#15151c', arms: '#15151c', legs: '#101015', hand: '#15151c', boots: '#222', accent: '#00e5ff', glow: '#00e5ff', extras: ['visor', 'stripes', 'scarf', 'antenna'] },
  { id: 'pumpkin', name: 'Pumpkin King', price: 450, desc: 'A haunting jack-o-lantern head, witch hat and glowing grin.', head: '#e8751a', torso: '#1a1a1a', arms: '#1a1a1a', legs: '#2b1b3a', hand: '#e8751a', accent: '#2e8b2e', glow: '#ffd23a', extras: ['jack', 'hat', 'scarf', 'stripes'] },
  { id: 'astro', name: 'Astronaut', price: 500, desc: 'White pressure suit, glass dome helmet, oxygen backpack and a glowing chest panel.', head: '#f0c9a0', torso: '#f4f4f8', arms: '#f4f4f8', legs: '#dcdce6', hand: '#ffb000', boots: '#8a8a99', accent: '#ff5a1f', glow: '#38e1ff', extras: ['dome', 'backpack', 'gearchest'] },
  { id: 'pirate', name: 'Pirate Captain', price: 550, desc: 'Tricorn hat with a skull, eyepatch, crimson coat and a ruffled collar.', head: '#c68b59', hair: '#2a1a10', torso: '#7a1f1f', arms: '#7a1f1f', legs: '#2a2a3a', hand: '#c68b59', boots: '#3a2412', collar: '#f0e8d0', accent: '#d4a017', glow: '#fff', extras: ['pirate', 'eyepatch', 'collar'] },
  { id: 'robot', name: 'Mecha Bot', price: 600, desc: 'Steel plating, green visor, antenna and a glowing reactor core.', head: '#9aa3b2', torso: '#6b7487', arms: '#7d8799', legs: '#555e70', hand: '#b8c0cc', boots: '#3a4254', accent: '#39ff88', glow: '#39ff88', extras: ['visor', 'antenna', 'gearchest', 'stripes'] },
  { id: 'galaxy', name: 'Galaxy Knight', price: 650, desc: 'Cosmic plate armor, star-pink visor, plumed helmet and royal cape.', head: '#8c8cff', helm: '#4b2fb0', torso: '#241a5a', arms: '#241a5a', legs: '#1b1445', hand: '#cfd2ff', boots: '#4b2fb0', accent: '#6a3df0', glow: '#ff6bf5', extras: ['visor', 'helmet', 'plume', 'armor', 'cape'] },
  { id: 'frost', name: 'Frost Queen', price: 700, desc: 'Icy crown, long frozen hair, fur collar and a glittering cape.', head: '#f2d8c9', hair: '#bfe9ff', torso: '#7fd0ff', arms: '#7fd0ff', legs: '#4aa6e0', hand: '#f2d8c9', collar: '#ffffff', accent: '#e6f8ff', glow: '#9fe8ff', extras: ['crown', 'collar', 'cape', 'hairlong', 'glowEyes', 'stripes'] },
  { id: 'samurai', name: 'Shadow Samurai', price: 750, desc: 'Crimson lacquered armor, a golden-crested kabuto and a blazing glare.', head: '#d9a679', helm: '#7a1111', torso: '#3a0d0d', arms: '#3a0d0d', legs: '#1c1c24', hand: '#d9a679', boots: '#1c1c24', accent: '#d4a017', glow: '#ff3030', extras: ['crest', 'armor', 'stripes', 'glowEyes'] },
  { id: 'lava', name: 'Lava Golem', price: 800, desc: 'Cracked obsidian body, molten veins, horns and burning eyes.', head: '#2a1e1a', torso: '#3a2a24', arms: '#3a2a24', legs: '#2a1e1a', hand: '#4a2f22', accent: '#ff3d00', glow: '#ff6a00', extras: ['cracks', 'spikes', 'visor', 'horns'] },
  { id: 'vampire', name: 'Vampire Lord', price: 850, desc: 'Pale royalty with fangs, blood-red cape and glowing crimson eyes.', head: '#e8dcd8', hair: '#111111', torso: '#2a0a14', arms: '#2a0a14', legs: '#15101a', hand: '#e8dcd8', boots: '#111', collar: '#a00d2a', accent: '#a00d2a', glow: '#ff2a4a', extras: ['fangs', 'cape', 'glowEyes', 'collar'] },
  { id: 'unicorn', name: 'Rainbow Unicorn', price: 900, desc: 'Magical horn, rainbow mane and a shimmering rainbow tunic.', head: '#fff0f8', torso: '#ffffff', arms: '#ffd6f0', legs: '#d6f0ff', hand: '#fff0f8', accent: '#ff7bd5', glow: '#ffe14d', extras: ['unihorn', 'rainbow', 'rainbowHair'] },
  { id: 'angel', name: 'Archangel', price: 950, desc: 'Golden halo, great white wings and softly glowing eyes.', head: '#ffe0c8', hair: '#ffe9a0', torso: '#ffffff', arms: '#ffffff', legs: '#f2f2ff', hand: '#ffe0c8', boots: '#ffe9a0', accent: '#ffffff', glow: '#ffe14d', extras: ['halo', 'wings', 'glowEyes'] },
  { id: 'dragon', name: 'Dragon Slayer', price: 1000, desc: 'Scaled red-gold armor, curved horns, glowing eyes and giant wings.', head: '#b02a1a', torso: '#8a1d12', arms: '#8a1d12', legs: '#5a120c', hand: '#e0a526', boots: '#e0a526', accent: '#e0a526', glow: '#ffcf3a', extras: ['horns', 'armor', 'wings', 'glowEyes'] },
  { id: 'wizard', name: 'Arch Wizard', price: 1100, desc: 'Tall starry hat, long white beard and a robe humming with magic.', head: '#e8c9a0', torso: '#3a2a8a', arms: '#3a2a8a', legs: '#2a1f6a', hand: '#e8c9a0', boots: '#1a1440', accent: '#7a4dff', glow: '#ffe14d', extras: ['wiz', 'beard', 'stripes'] },
  { id: 'pharaoh', name: 'Golden Pharaoh', price: 1200, desc: 'Striped royal headdress, jeweled gold collar and radiant eyes.', head: '#8a5a2b', torso: '#f0e0b0', arms: '#d4a017', legs: '#f0e0b0', hand: '#8a5a2b', boots: '#d4a017', collar: '#d4a017', accent: '#d4a017', stripe: '#1e5bd6', glow: '#38e1ff', extras: ['headdress', 'collar', 'glowEyes', 'stripes'] },
  { id: 'vip', vip: true, name: 'VIP', price: 1300, desc: 'Verified players only: a golden crown, royal cape and shining gold trim.', head: '#e8c9a0', hair: '#2a1a10', torso: '#1a1a24', arms: '#1a1a24', legs: '#12121a', hand: '#e8c9a0', boots: '#d4a017', collar: '#d4a017', accent: '#ffd23a', glow: '#ffe98a', extras: ['crown', 'cape', 'collar', 'stripes'] },
  { id: 'zombie', hidden: true, head: '#4f8a3a', torso: '#2b6a8a', arms: '#4f8a3a', legs: '#2a2a6a', hand: '#4f8a3a', accent: '#fff', glow: '#ff2a2a', extras: ['glowEyes'], zombie: true },
  { id: 'blue', hidden: true, head: '#e0b48c', torso: '#2a62d6', arms: '#2a62d6', legs: '#1c3d94', hand: '#e0b48c', helm: '#1c3d94', accent: '#7fb0ff', glow: '#7fb0ff', extras: ['helmet', 'armor'] },
  { id: 'red', hidden: true, head: '#e0b48c', torso: '#d62a2a', arms: '#d62a2a', legs: '#7a1414', hand: '#e0b48c', helm: '#7a1414', accent: '#ff7b7b', glow: '#ff7b7b', extras: ['helmet', 'armor'] },
  { id: 'seeker', hidden: true, head: '#d9a679', torso: '#a01818', arms: '#a01818', legs: '#2a2a2a', hand: '#d9a679', helm: '#5a0a0a', accent: '#ff3030', glow: '#ff3030', extras: ['glowEyes', 'horns'] }
];

/* ---------------- Character art for game-mode thumbnails & news pictures ---------------- */
function fig(id, x, y, sc, o = {}) {
  const k = SKINS.find(s => s.id === id) || SKINS[0], e = new Set(k.extras || []), A = k.accent || '#fff', Gl = k.glow || '#fff', hc = k.hair || k.head, boots = k.boots || k.legs;
  const flip = o.flip ? -1 : 1, wing = id === 'dragon' ? '#8a1d12' : '#ffffff';
  let back = '', body = '', head = '';
  if (e.has('wings')) back += `<polygon points="-5,2 -27,-14 -22,5 -29,12 -5,13" fill="${wing}" stroke="${A}" stroke-width=".9"/><polygon points="5,2 27,-14 22,5 29,12 5,13" fill="${wing}" stroke="${A}" stroke-width=".9"/>`;
  if (e.has('cape')) back += rc(-7, 0, 14, 24, o.capeC || k.collar || A);
  if (e.has('backpack')) back += rc(-9, 1, 4, 10, '#9a9aa8');
  if (e.has('tail')) back += rc(-13, 14, 9, 3, hc) + rc(-15, 11, 3, 6, hc);
  body += rc(-4, 13, 3.8, 10, k.legs) + rc(.2, 13, 3.8, 10, k.legs) + rc(-4, 20, 3.8, 3, boots) + rc(.2, 20, 3.8, 3, boots) + rc(-6, 0, 12, 13, k.torso);
  if (e.has('stripes')) body += rc(-6, 6, 12, 1.4, Gl) + rc(-1, 0, 1.4, 13, Gl);
  if (e.has('armor')) body += rc(-7, -1, 14, 4, k.helm || A) + rc(-6, 9, 12, 2.5, A);
  if (e.has('gearchest') || e.has('rainbow')) body += rc(-2.5, 3.5, 5, 5, Gl);
  if (e.has('collar') || k.collar) body += rc(-6, 0, 12, 2.5, k.collar || '#fff');
  if (e.has('cracks')) body += rc(-3, 2, 1.4, 8, Gl) + rc(2, 4, 1.4, 7, Gl) + rc(-4, 15, 1.4, 6, Gl);
  const la = o.la || 0, ra = o.ra === undefined ? 0 : o.ra;
  body += `<g transform="rotate(${la} -7.8 1.5)">${rc(-9.6, 0, 3.6, 11, k.arms)}${rc(-9.6, 9, 3.6, 3, k.hand)}</g>`;
  const W = { sword: rc(-1, 1, 2, 17, '#e8eef5') + rc(-3.5, 0, 7, 2, '#caa24a') + rc(-.8, -3, 1.6, 3, '#6b4a2b'), gun: rc(-1.6, -1, 3.2, 14, '#2a2a2e') + rc(-1, 2, 2, 4, '#555') + rc(-1.2, 13, 2.4, 3, '#ffd23a'), pick: rc(-.8, 0, 1.6, 14, '#8a5a2b') + rc(-6, 13, 12, 2.6, '#b8c0c8'), wand: rc(-.7, 0, 1.4, 12, '#6b4a2b') + `<circle cx="0" cy="13" r="2.6" fill="${Gl}"/>`, glass: rc(-.7, 0, 1.4, 6, '#6b4a2b') + `<circle cx="0" cy="9" r="4" fill="rgba(200,240,255,.4)" stroke="#d8c08a" stroke-width="1.4"/>`, none: '' }[o.w || 'none'];
  body += `<g transform="rotate(${ra} 7.8 1.5)">${rc(6, 0, 3.6, 11, k.arms)}${rc(6, 9, 3.6, 3, k.hand)}<g transform="translate(7.8 11)">${W}</g></g>`;
  const noHair = e.has('helmet') || e.has('jack') || e.has('dome') || e.has('headdress') || e.has('crown') && false;
  head += rc(-5, -11, 10, 10, k.head);
  if (!e.has('helmet') && !e.has('headdress') && !e.has('pirate')) head += rc(-5, -12, 10, 3.5, hc) + (e.has('hairlong') ? rc(-6, -12, 2, 15, hc) + rc(4, -12, 2, 15, hc) : '');
  if (e.has('visor')) head += rc(-5, -8, 10, 3.2, Gl); else head += rc(-3, -7, 2, 2, e.has('glowEyes') || e.has('jack') ? Gl : '#14141c') + rc(1, -7, 2, 2, e.has('glowEyes') || e.has('jack') ? Gl : '#14141c');
  if (e.has('helmet')) head += rc(-5.6, -12.5, 11.2, 6, k.helm) + rc(-5.6, -7, 2, 6, k.helm) + rc(3.6, -7, 2, 6, k.helm);
  if (e.has('plume')) head += rc(-1.2, -19, 2.4, 7, Gl) + rc(-3, -17, 6, 2, Gl);
  if (e.has('antenna')) head += rc(-.5, -17, 1, 5, A) + `<circle cx="0" cy="-17.5" r="1.8" fill="${Gl}"/>`;
  if (e.has('visor') && e.has('stripes') && id === 'ninja') head += rc(-6, -3, 12, 2.6, A);
  if (e.has('scarf')) body += rc(-6, -1, 12, 3, A) + rc(-9, 1, 3, 8, A);
  if (e.has('catears')) head += `<polygon points="-5,-12 -5,-17 -1,-12" fill="${hc}"/><polygon points="5,-12 5,-17 1,-12" fill="${hc}"/>`;
  if (e.has('horns')) head += `<polygon points="-5,-11 -9,-18 -3,-12" fill="#e8e0c8"/><polygon points="5,-11 9,-18 3,-12" fill="#e8e0c8"/>`;
  if (e.has('halo')) head += `<ellipse cx="0" cy="-16" rx="6" ry="1.8" fill="none" stroke="#ffe14d" stroke-width="1.6"/>`;
  if (e.has('crown')) head += rc(-5, -15, 10, 3, '#ffd23a') + `<polygon points="-5,-15 -4,-18 -2,-15 0,-19 2,-15 4,-18 5,-15" fill="#ffd23a"/>`;
  if (e.has('wiz')) head += `<polygon points="-8,-11 8,-11 0,-27" fill="${k.torso}" stroke="${A}" stroke-width=".8"/>` + rc(-8, -12, 16, 2, A) + `<circle cx="2" cy="-18" r="1.2" fill="${Gl}"/>`;
  if (e.has('pirate')) head += `<polygon points="-8,-9 8,-9 5,-16 -5,-16" fill="#1a1a22"/>` + rc(-1.4, -14, 2.8, 2.8, '#fff') + rc(-3.5, -7.5, 3, 2.4, '#111');
  if (e.has('headdress')) head += rc(-6.5, -12.5, 13, 3, '#d4a017') + rc(-6.5, -9.5, 2.4, 10, k.stripe || '#1e5bd6') + rc(4.1, -9.5, 2.4, 10, k.stripe || '#1e5bd6');
  if (e.has('crest')) head += rc(-5.6, -12.5, 11.2, 5, k.helm) + `<polygon points="-4,-12.5 0,-19 4,-12.5" fill="${A}"/>`;
  if (e.has('unihorn')) head += `<polygon points="-1.4,-12 1.4,-12 0,-21" fill="#ffd6f5" stroke="#ffe14d" stroke-width=".5"/>`;
  if (e.has('beard')) head += rc(-4, -2, 8, 7, '#fff');
  if (e.has('fangs')) head += rc(-2.4, -2, 1.3, 2.5, '#fff') + rc(1.1, -2, 1.3, 2.5, '#fff');
  if (e.has('dome')) head += `<circle cx="0" cy="-6" r="8.5" fill="rgba(190,235,255,.28)" stroke="#e8f6ff" stroke-width="1.2"/>`;
  if (e.has('spikes')) head += `<polygon points="-5,-12 -3,-17 -1,-12" fill="${A}"/><polygon points="1,-12 3,-17 5,-12" fill="${A}"/>`;
  return `<g transform="translate(${x} ${y}) scale(${flip * sc} ${sc})">${back}${body}${head}</g>`;
}
const SLASH = (x, y, r, a0, a1, c = '#fff') => { const p = a => [x + Math.cos(a) * r, y + Math.sin(a) * r]; const s = p(a0), t = p(a1); return `<path d="M${s[0]} ${s[1]} A${r} ${r} 0 0 1 ${t[0]} ${t[1]}" stroke="${c}" stroke-width="2.6" fill="none" opacity=".85" stroke-linecap="round"/>`; };
const BOOM = (x, y, c = '#ffd23a') => `<polygon points="${x},${y - 7} ${x + 2},${y - 2} ${x + 7},${y - 3} ${x + 3},${y + 1} ${x + 6},${y + 6} ${x},${y + 3} ${x - 6},${y + 6} ${x - 3},${y + 1} ${x - 7},${y - 3} ${x - 2},${y - 2}" fill="${c}" stroke="#fff" stroke-width=".8"/>`;
const CLOUD = (x, y, s = 1) => rc(x, y, 30 * s, 7 * s, '#fff') + rc(x + 6 * s, y - 5 * s, 16 * s, 7 * s, '#fff');
Object.assign(MODE_ART, {
  skywars: `<rect width="160" height="100" fill="#6ec0ff"/><rect y="55" width="160" height="45" fill="#9ad8ff" opacity=".6"/>${CLOUD(8, 16)}${CLOUD(112, 24, 1.1)}<polygon points="14,76 146,76 124,94 80,100 40,92" fill="#7a5233"/><polygon points="30,84 130,84 110,96 80,100 50,95" fill="#5f3d22" opacity=".7"/>${rc(14, 70, 132, 7, '#5fae3b')}${rc(150, 52, 9, 5, '#5fae3b')}${rc(0, 40, 8, 4, '#5fae3b')}${fig('ninja', 50, 41, 1.45, { ra: -118, w: 'sword', la: 25 })}${SLASH(78, 40, 17, -1.2, .4, '#00e5ff')}${fig('galaxy', 112, 41, 1.45, { flip: 1, ra: -20, la: -30 })}${BOOM(94, 44, '#ffe14d')}`,
  bedwars: `<rect width="160" height="100" fill="#2b2252"/>${rc(130, 12, 3, 3, '#fff')}${rc(30, 14, 3, 3, '#fff')}${rc(90, 8, 2, 2, '#fff')}${rc(6, 72, 148, 10, '#8a8a90')}${rc(6, 82, 148, 8, '#5a5a60')}${bedArt(10, 62, '#e0385a')}${bedArt(120, 62, '#3aa0e0')}${fig('pirate', 56, 49, 1.4, { ra: -105, w: 'sword', la: 20 })}${fig('robot', 106, 49, 1.4, { flip: 1, ra: -75, w: 'sword' })}${BOOM(82, 50, '#fff')}${SLASH(76, 48, 15, -1.1, .3, '#ffb347')}`,
  war: `<rect width="160" height="100" fill="#2a2f45"/><rect y="62" width="160" height="38" fill="#4a5a3a"/>${rc(0, 82, 160, 18, '#5a4a32')}${rc(68, 62, 24, 16, '#7a5a3a')}${rc(68, 62, 24, 3, '#9a7a5a')}${fig('samurai', 32, 47, 1.4, { ra: -90, w: 'gun' })}${rc(52, 47, 40, 1.4, '#ffd23a', 'opacity=".8"')}${BOOM(54, 47)}${fig('robot', 128, 47, 1.4, { flip: 1, ra: -90, w: 'gun' })}${BOOM(106, 47, '#ff6a3a')}${rc(94, 47, 14, 1.4, '#ff6a3a')}`,
  infection: `<rect width="160" height="100" fill="#170f2a"/><circle cx="132" cy="20" r="13" fill="#e8e8ff"/>${rc(0, 78, 160, 22, '#243424')}${fig('astro', 36, 54, 1.45, { ra: -90, w: 'gun' })}${BOOM(60, 54, '#fff')}${fig('zombie', 100, 54, 1.4, { flip: 1, ra: -90, la: -90 })}${fig('zombie', 138, 54, 1.4, { flip: 1, ra: -90, la: -90 })}<text x="76" y="28" font-size="26" fill="#7dff4a" opacity=".6">☣</text>`,
  hideseek: `<rect width="160" height="100" fill="#9ad88a"/>${rc(0, 76, 160, 24, '#5fae3b')}${fig('neko', 40, 50, 1.3, {})}${rc(14, 56, 58, 28, '#2f7d32')}${rc(20, 50, 18, 10, '#3f9a40')}${rc(48, 52, 18, 10, '#3f9a40')}${fig('wiz', 122, 52, 1.2, { flip: 1, ra: -80, w: 'glass' })}<circle cx="96" cy="52" r="13" fill="rgba(255,255,255,.2)" stroke="#fff" stroke-width="2.5"/>`,
  parkour: `<rect width="160" height="100" fill="#a8dcff"/>${rc(6, 82, 26, 14, '#8a3ad6')}${rc(44, 72, 22, 12, '#ff8a2a')}${rc(78, 60, 20, 12, '#2ad6c4')}${rc(112, 46, 26, 12, '#38e07a')}${rc(134, 14, 3, 32, '#ddd')}<polygon points="137,14 155,20 137,26" fill="#e03030"/>${fig('unicorn', 62, 30, 1.25, { ra: -150, la: 150 })}<path d="M40 58 Q52 30 70 40" stroke="#fff" stroke-width="2" stroke-dasharray="3 3" fill="none"/>`,
  oneblock: `<rect width="160" height="100" fill="#0b1030"/>${rc(12, 12, 2, 2, '#fff')}${rc(70, 8, 2, 2, '#fff')}${rc(140, 18, 2, 2, '#fff')}${rc(120, 70, 2, 2, '#fff')}${rc(50, 30, 2, 2, '#fff')}${cube(110, 44, 30, '#6fd04a', '#7a5233', '#5f3d22')}${rc(14, 80, 60, 6, '#5fae3b')}${rc(14, 86, 60, 8, '#7a5233')}${fig('pharaoh', 48, 56, 1.35, { ra: -100, w: 'pick' })}`,
  survival: `<rect width="160" height="100" fill="#8fd0ff"/>${rc(0, 76, 160, 24, '#5fae3b')}${rc(0, 88, 160, 12, '#7a5233')}${rc(126, 46, 8, 32, '#6b4a2b')}${rc(108, 22, 44, 28, '#2f7d32')}${rc(116, 14, 28, 12, '#3f9a40')}${rc(14, 70, 12, 8, '#8a8a8f')}${fig('dragon', 64, 52, 1.35, { ra: -100, w: 'pick' })}`,
  peaceful: `<rect width="160" height="100" fill="#a8e0ff"/><circle cx="136" cy="20" r="12" fill="#ffe14d"/>${CLOUD(12, 18)}${rc(0, 76, 160, 24, '#6fc84a')}${rc(104, 60, 28, 15, '#f4f4f4')}${rc(128, 54, 12, 12, '#f4f4f4')}${rc(108, 62, 8, 6, '#222')}${rc(106, 75, 4, 8, '#ddd')}${rc(126, 75, 4, 8, '#ddd')}${rc(40, 84, 3, 6, '#3f8a2a')}${rc(38, 81, 7, 4, '#ff5a8a')}${fig('angel', 62, 52, 1.35, { ra: -15 })}`,
  creative: `<rect width="160" height="100" fill="#1b2f6b"/>${rc(0, 84, 160, 16, '#274a9a')}${cube(116, 62, 20, '#ff8a2a', '#c8601a', '#a04a14')}${cube(138, 74, 16, '#38e07a', '#27a85a', '#1f8a48')}${cube(96, 74, 14, '#2ad6c4', '#1fa89a', '#188a7e')}${fig('wizard', 50, 56, 1.4, { ra: -100, w: 'wand' })}<polygon points="86,40 90,46 96,46 91,50 93,56 86,52 79,56 81,50 76,46 82,46" fill="#ffe14d"/>`,
  lobby: `<rect width="160" height="100" fill="#7ec8ff"/>${rc(0, 76, 160, 24, '#5fae3b')}${rc(44, 66, 72, 12, '#8a8a90')}${fig('neko', 34, 56, 1.05, {})}${fig('ninja', 66, 56, 1.05, { ra: -30 })}${fig('galaxy', 98, 56, 1.05, { flip: 1, ra: -30 })}${fig('pirate', 128, 56, 1.05, { flip: 1 })}<text x="52" y="16" font-size="13" fill="#fff" stroke="#246" stroke-width=".6">START</text>`
});
const NEWS_ART = {
  breed: `<rect width="160" height="100" fill="#a8e0ff"/>${rc(0, 76, 160, 24, '#6fc84a')}${rc(30, 58, 36, 18, '#f4f4f4')}${rc(60, 52, 14, 14, '#f4f4f4')}${rc(36, 60, 8, 6, '#222')}${rc(34, 76, 4, 8, '#ddd')}${rc(58, 76, 4, 8, '#ddd')}${rc(92, 64, 22, 12, '#f4f4f4')}${rc(110, 60, 10, 10, '#f4f4f4')}${rc(96, 76, 3, 6, '#ddd')}${rc(108, 76, 3, 6, '#ddd')}<text x="72" y="40" font-size="26" fill="#ff4f8b">♥</text><text x="48" y="30" font-size="14" fill="#ff7bb5">♥</text><text x="92" y="32" font-size="14" fill="#ff7bb5">♥</text>${fig('rookie', 134, 56, 1.1, { flip: 1, ra: -90 })}`,
  keys: `<rect width="160" height="100" fill="#1d1640"/>${rc(0, 82, 160, 18, '#2a2a5a')}${fig('ninja', 48, 58, 1.35, { ra: -100 })}<circle cx="84" cy="44" r="8" fill="#9b6bff" stroke="#e0d0ff" stroke-width="2"/><circle cx="84" cy="44" r="3" fill="#fff"/><path d="M92 44 Q112 24 134 56" stroke="#9b6bff" stroke-width="2" stroke-dasharray="4 3" fill="none"/>${rc(122, 56, 24, 8, '#4a4a6a')}${rc(124, 58, 5, 4, '#ddd')}${rc(131, 58, 5, 4, '#ddd')}${rc(138, 58, 5, 4, '#ddd')}`,
  hands: `<rect width="160" height="100" fill="#8fd0ff"/>${rc(0, 80, 160, 20, '#5fae3b')}${fig('pirate', 52, 54, 1.5, { ra: -120, w: 'sword' })}${rc(100, 50, 40, 30, '#7a5233')}${cube(122, 44, 22, '#6fd04a', '#7a5233', '#5f3d22')}`,
  friends: `<rect width="160" height="100" fill="#ffd9ec"/>${rc(0, 80, 160, 20, '#6fc84a')}${fig('neko', 56, 56, 1.4, { ra: -150 })}${fig('unicorn', 106, 56, 1.4, { flip: 1, ra: -150 })}<text x="72" y="28" font-size="26" fill="#ff4f8b">♥</text>`,
  chat: `<rect width="160" height="100" fill="#1f2a44"/>${rc(0, 82, 160, 18, '#2c3a5a')}${fig('vampire', 44, 58, 1.35, {})}${fig('frost', 116, 58, 1.35, { flip: 1 })}<rect x="66" y="12" width="52" height="22" rx="6" fill="#fff"/><polygon points="76,34 84,34 74,44" fill="#fff"/>${rc(72, 19, 36, 3, '#9ab')}${rc(72, 26, 24, 3, '#9ab')}`,
  furnace: `<rect width="160" height="100" fill="#5a5a66"/>${rc(0, 78, 160, 22, '#3a3a44')}${rc(98, 40, 40, 40, '#8a8a90')}${rc(108, 56, 20, 16, '#222')}${rc(112, 60, 12, 8, '#ff8a1a')}${rc(20, 30, 8, 8, '#3df0f0')}${rc(60, 20, 8, 8, '#ffd83a')}${rc(40, 40, 8, 8, '#d8a878')}${fig('lava', 56, 56, 1.35, { ra: -100, w: 'pick' })}`
};
MODE_ART.nights = `<rect width="160" height="100" fill="#0d1030"/>${rc(0, 74, 160, 26, '#1f4a2a')}${rc(8, 36, 8, 40, '#4a3220')}${rc(0, 22, 24, 22, '#1f6a2a')}${rc(136, 40, 8, 36, '#4a3220')}${rc(128, 26, 24, 20, '#1f6a2a')}${rc(72, 60, 16, 14, '#ff7a1a')}${rc(76, 52, 8, 12, '#ffc83a')}${rc(100, 34, 20, 20, '#1c1416')}${rc(102, 40, 4, 3, '#ff2a2a')}<text x="20" y="14" font-size="10" fill="#fff">★</text>`;
NEWS_ART.xmas = `<rect width="160" height="100" fill="#14224a"/>${rc(0, 76, 160, 24, '#f4f8ff')}${rc(70, 44, 8, 34, '#6b4a2b')}${rc(54, 56, 40, 12, '#2f7d32')}${rc(58, 42, 32, 14, '#3a9a40')}${rc(64, 30, 20, 12, '#48b050')}${rc(70, 22, 8, 8, '#48b050')}<text x="69" y="24" font-size="13" fill="#ffd23a">★</text>${rc(20, 66, 14, 12, '#e0302f')}${rc(26, 66, 2, 12, '#ffd23a')}${rc(112, 62, 16, 16, '#3a7be0')}${rc(119, 62, 2, 16, '#fff')}${fig('neko', 40, 76, .9, {})}${fig('frost', 130, 76, .9, { flip: 1 })}<text x="12" y="20" font-size="10" fill="#fff">❄</text><text x="132" y="18" font-size="10" fill="#fff">❄</text><text x="100" y="30" font-size="8" fill="#fff">❄</text><text x="40" y="38" font-size="8" fill="#fff">❄</text><rect x="0" y="94" width="160" height="6" fill="#ff6a1a" opacity=".55"/>`;
NEWS_ART.nights = `<rect width="160" height="100" fill="#0d1030"/>${rc(0, 76, 160, 24, '#1f4a2a')}${rc(10, 40, 8, 38, '#4a3220')}${rc(0, 24, 28, 22, '#1f6a2a')}${rc(140, 44, 8, 34, '#4a3220')}${rc(130, 30, 26, 20, '#1f6a2a')}${rc(70, 62, 20, 14, '#ff7a1a')}${rc(75, 52, 10, 14, '#ffc83a')}${rc(104, 30, 24, 24, '#1c1416')}${rc(108, 38, 4, 3, '#ff2a2a')}${rc(120, 38, 4, 3, '#ff2a2a')}${rc(100, 18, 3, 14, '#d8d0b0')}${rc(128, 18, 3, 14, '#d8d0b0')}${rc(40, 60, 8, 16, '#ffd23a')}<text x="20" y="14" font-size="9" fill="#fff">★ ★ ★</text>`;
NEWS_ART.newyear = `<rect width="160" height="100" fill="#0a0d28"/>${rc(0, 82, 160, 18, '#1f2a4a')}${rc(30, 20, 3, 3, '#ff5a5a')}${rc(36, 14, 3, 3, '#ffd23a')}${rc(24, 14, 3, 3, '#4aa8ff')}${rc(30, 8, 3, 3, '#4aff7a')}${rc(120, 30, 3, 3, '#ffd23a')}${rc(126, 24, 3, 3, '#ff7bd5')}${rc(114, 24, 3, 3, '#4aa8ff')}${rc(120, 18, 3, 3, '#ff5a5a')}${rc(58, 46, 44, 36, '#d8d0a0')}${rc(62, 50, 36, 28, '#1a1a2a')}${rc(78, 52, 4, 14, '#ffd23a')}${rc(80, 62, 10, 4, '#ffd23a')}${rc(10, 76, 40, 4, '#b4bac4')}${rc(12, 66, 24, 10, '#7a7f88')}${rc(14, 68, 20, 6, '#2e3238')}<text x="46" y="40" font-size="9" fill="#ffd23a">2027</text>`;
NEWS_ART.potions = `<rect width="160" height="100" fill="#1a1440"/>${rc(0, 80, 160, 20, '#2a2a5a')}${[[28, '#46d8ff'], [58, '#ff3a4a'], [88, '#7dff5a'], [118, '#ffd23a']].map(([x, c]) => rc(x, 38, 16, 8, '#d8e8f0') + rc(x + 4, 28, 8, 12, '#8a6a3a') + rc(x - 4, 46, 24, 30, '#d8e8f0') + rc(x - 1, 54, 18, 20, c) + rc(x + 1, 56, 3, 14, '#fff')).join('')}<text x="20" y="22" font-size="10" fill="#fff">✨</text><text x="130" y="20" font-size="10" fill="#fff">✨</text>`;
NEWS_ART.script = `<rect width="160" height="100" fill="#0d1420"/>${rc(0, 78, 160, 22, '#1d2a3e')}${rc(52, 28, 56, 50, '#141c2a')}${rc(52, 28, 56, 3, '#1f8a50')}${rc(52, 75, 56, 3, '#1f8a50')}${rc(52, 28, 3, 50, '#1f8a50')}${rc(105, 28, 3, 50, '#1f8a50')}<text x="58" y="62" font-size="34" font-family="monospace" font-weight="bold" fill="#6dff9a">&lt;/&gt;</text><text x="10" y="24" font-size="10" fill="#6dff9a" font-family="monospace">on click</text><text x="112" y="90" font-size="9" fill="#6dff9a" font-family="monospace">say Hi!</text>${fig('neko', 24, 80, .9, {})}${fig('wizard', 136, 80, .9, { flip: 1 })}`;
const nart = k => `<div class="news-img"><svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice">${NEWS_ART[k] || MODE_ART[k] || MODE_ART.lobby}</svg></div>`;
const getSkin = id => SKINS.find(s => s.id === id) || SKINS[0];
const SHOP_SKINS = SKINS.filter(s => !s.hidden).sort((a, b) => a.price - b.price);
const BOT_SKINS = SHOP_SKINS.filter(s => !s.vip && s.id !== 'rookie');
const canVip = () => myRanks.includes('verified');
/* ---------------- Sound effects (synthesised with WebAudio, no files needed) ---------------- */
const AC = window.AudioContext || window.webkitAudioContext;
let ac = null, master = null, nbuf = null;
function audio() {
  if (!ac && AC) {
    try {
      ac = new AC(); master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination);
      nbuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ac = null; }
  }
  if (ac && ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(f, d, type, vol, slide, delay) {
  const a = audio(); if (!a || save.mute) return;
  const t0 = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain();
  o.type = type || 'square'; o.frequency.setValueAtTime(f, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t0 + d);
  g.gain.setValueAtTime(vol || .15, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + d);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + d + .03);
}
function noise(d, vol, freq, delay) {
  const a = audio(); if (!a || save.mute) return;
  const t0 = a.currentTime + (delay || 0), s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = nbuf; f.type = 'bandpass'; f.frequency.value = freq || 1000;
  g.gain.setValueAtTime(vol || .2, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + d);
  s.connect(f); f.connect(g); g.connect(master); s.start(t0, Math.random() * .5); s.stop(t0 + d + .03);
}
const WOODY = [4, 7, 16, 28], SOFTY = [1, 2, 6, 17, 23, 9, 18, 5, 19, 22];
function sfx(n, a) {
  switch (n) {
    case 'click': tone(700, .06, 'square', .1); break;
    case 'mine': noise(.06, .18, WOODY.includes(a) ? 450 : SOFTY.includes(a) ? 650 : 1500); break;
    case 'break': noise(.18, .35, WOODY.includes(a) ? 500 : SOFTY.includes(a) ? 700 : 1800); tone(WOODY.includes(a) ? 150 : SOFTY.includes(a) ? 110 : 260, .12, 'triangle', .2, -50); break;
    case 'place': noise(.07, .25, 600); tone(220, .07, 'square', .12, -80); break;
    case 'step': noise(.05, .09, 280 + Math.random() * 200); break;
    case 'jump': tone(300, .12, 'square', .07, 200); break;
    case 'splash': noise(.3, .3, 500); break;
    case 'swing': noise(.08, .1, 2200); break;
    case 'hit': noise(.08, .3, 900); tone(180, .1, 'square', .15, -80); break;
    case 'hurt': tone(240, .25, 'sawtooth', .25, -150); break;
    case 'eat': for (let i = 0; i < 3; i++) noise(.06, .22, 900, i * .11); break;
    case 'pop': tone(500, .08, 'sine', .2, 400); break;
    case 'coin': tone(988, .08, 'square', .1); tone(1319, .18, 'square', .1, 0, .08); break;
    case 'cook': tone(520, .1, 'triangle', .15); tone(780, .2, 'triangle', .15, 0, .1); break;
    case 'death': noise(.4, .3, 300); tone(320, .35, 'sawtooth', .18, -220); break;
    case 'count': tone(880, .12, 'square', .14); break;
    case 'go': tone(1320, .35, 'square', .14); break;
    case 'check': [523, 659, 784].forEach((f, i) => tone(f, .12, 'square', .12, 0, i * .08)); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, .2, 'square', .14, 0, i * .12)); break;
    case 'lose': [400, 330, 260, 190].forEach((f, i) => tone(f, .25, 'sawtooth', .14, 0, i * .15)); break;
    case 'cow': tone(140, .6, 'sawtooth', .14, -40); break;
    case 'pig': tone(260, .1, 'sawtooth', .16, -90); tone(230, .12, 'sawtooth', .16, -90, .14); break;
    case 'sheep': tone(340, .5, 'sawtooth', .12, -60); break;
    case 'chicken': tone(700, .05, 'square', .09); tone(900, .05, 'square', .09, 0, .08); break;
    case 'zombie': tone(95, .7, 'sawtooth', .16, -35); break;
    case 'explode': noise(.9, .9, 280); tone(55, .8, 'sawtooth', .4, -35); break;
    case 'fuse': noise(.5, .22, 3200); break;
    case 'warp': tone(220, .4, 'sine', .22, 700); noise(.25, .14, 2600); break;
    case 'gun_pistol': noise(.08, .5, 2400); tone(180, .09, 'square', .25, -120); break;
    case 'gun_smg': noise(.05, .4, 2800); tone(220, .05, 'square', .18, -140); break;
    case 'gun_rifle': noise(.09, .55, 2000); tone(150, .1, 'sawtooth', .25, -110); break;
    case 'gun_shotgun': noise(.22, .8, 900); tone(90, .2, 'sawtooth', .35, -60); break;
    case 'gun_sniper': noise(.35, .85, 700); tone(70, .4, 'sawtooth', .4, -45); break;
  }
}
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('button,.btn,li,.mode,.skin-card,.inv-item')) sfx('click'); });

/* ---------------- Three.js setup ---------------- */
const canvas = $('#game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_TOUCH, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_TOUCH ? 1.5 : 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 40, 115);
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 300);
camera.rotation.order = 'YXZ';
scene.add(camera);
const ambient = new THREE.AmbientLight(0xffffff, 1); scene.add(ambient);
const sunLight = new THREE.DirectionalLight(0xffffff, 0.7); sunLight.position.set(0.5, 1, 0.3); scene.add(sunLight);
/* ---- block texture atlas: every placed block uses the same pixel art as its inventory icon ---- */
const ATL = 256, TILE_WHITE = 1000;
const atlasCanvas = document.createElement('canvas'); atlasCanvas.width = atlasCanvas.height = ATL;
(function () {
  const x = atlasCanvas.getContext('2d');
  for (let id = 1; id <= 97; id++) for (let f = 0; f < 3; f++) {
    const slot = id * 3 + f, ox = (slot % 32) * 8, oy = Math.floor(slot / 32) * 8;
    const tid = f === 2 && (id === 1 || id === 17 || id === 23) ? 2 : id, tface = f === 1 ? 'side' : 'top';
    for (let tv = 0; tv < 8; tv++) for (let tu = 0; tu < 8; tu++) { let c = '#ff00ff'; try { c = blockTexel(tid, tface, tu, tv); } catch (e) {} x.fillStyle = c; x.fillRect(ox + tu, oy + tv, 1, 1); }
  }
  x.fillStyle = '#ffffff'; x.fillRect((TILE_WHITE % 32) * 8, Math.floor(TILE_WHITE / 32) * 8, 8, 8);
})();
const atlasTex = new THREE.CanvasTexture(atlasCanvas); atlasTex.magFilter = atlasTex.minFilter = THREE.NearestFilter; atlasTex.generateMipmaps = false;
const WHITE_UV = [((TILE_WHITE % 32) * 8 + 4) / ATL, 1 - (Math.floor(TILE_WHITE / 32) * 8 + 4) / ATL];
function faceUV(d, q, hh, slot) {
  let uu, t;
  if (d[1] !== 0) { uu = q[0]; t = q[2]; } else { uu = d[0] === 1 ? 1 - q[2] : d[0] === -1 ? q[2] : d[2] === 1 ? q[0] : 1 - q[0]; t = (1 - q[1]) * hh; }
  return [((slot % 32) * 8 + .04 + uu * 7.92) / ATL, 1 - (Math.floor(slot / 32) * 8 + .04 + t * 7.92) / ATL];
}
const worldMat = new THREE.MeshBasicMaterial({ vertexColors: true, map: atlasTex });
const waterMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false });
const sun = new THREE.Mesh(new THREE.BoxGeometry(18, 18, 2), new THREE.MeshBasicMaterial({ color: 0xfff2a0, fog: false }));
const moon = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 2), new THREE.MeshBasicMaterial({ color: 0xdfe6f5, fog: false }));
scene.add(sun, moon);
const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false });
const clouds = [];
for (let i = 0; i < 14; i++) {
  const c = new THREE.Mesh(new THREE.BoxGeometry(14 + Math.random() * 18, 3, 8 + Math.random() * 14), cloudMat);
  c.userData.o = [Math.random() * 220, Math.random() * 220]; scene.add(c); clouds.push(c);
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const SKY_DAY = new THREE.Color(0x87ceeb), SKY_NIGHT = new THREE.Color(0x070b1f);
let WXDIM = 1;
function setDaylight(b) {
  G.dayB = b; const bb = fxOn('night') ? Math.max(b * WXDIM, .92) : b * WXDIM;
  const c = SKY_NIGHT.clone().lerp(SKY_DAY, (b - 0.25) / 0.75);
  scene.background = c; if (!G.under) scene.fog.color.copy(c);
  worldMat.color.setScalar(bb); waterMat.color.setScalar(bb); cloudMat.color.setScalar(0.35 + 0.65 * b);
  sunLight.intensity = 0.7 * bb; ambient.intensity = 0.3 + 0.7 * bb;
}
function applyFog() {
  if (G.under) { scene.fog.color.set(0x1d4f9a); scene.fog.near = 0.4; scene.fog.far = 24; }
  else if (G.fixed) { scene.fog.near = 70; scene.fog.far = 170; scene.fog.color.copy(scene.background); }
  else { scene.fog.near = VIEW * 16 * 0.5; scene.fog.far = VIEW * 16 * 0.93; scene.fog.color.copy(scene.background); }
}
function updateSky(now) {
  const dir = new V3(Math.cos(G.skyA), Math.sin(G.skyA), 0.35).normalize().multiplyScalar(130), cp = camera.position;
  sun.position.copy(cp).add(dir); sun.lookAt(cp); sun.visible = dir.y > -6;
  moon.position.copy(cp).sub(dir); moon.lookAt(cp); moon.visible = dir.y < 6;
  clouds.forEach(c => { const o = c.userData.o; c.position.set((((o[0] + now * 0.003 - cp.x) % 220) + 330) % 220 - 110 + cp.x, 74, (((o[1] - cp.z) % 220) + 330) % 220 - 110 + cp.z); });
}

/* =========================================================
   WORLD: infinite chunks (16 x 64 x 16) + fixed-size maps
   ========================================================= */
const CS = 16, H = 64, SEA = 20;
const chunks = new Map(), dirty = new Set(), pending = new Map();
let _k = -1, _c;
const ckey = (cx, cz) => (cx + 8192) * 16384 + (cz + 8192);
const cidx = (lx, y, lz) => ((y * 16 + lz) << 4) + lx;
function getChunk(cx, cz) { const k = ckey(cx, cz); if (k !== _k) { _k = k; _c = chunks.get(k); } return _c; }
const addChunk = c => { chunks.set(ckey(c.cx, c.cz), c); _k = -1; };
const newChunk = (cx, cz) => ({ cx, cz, d: new Uint8Array(16 * H * 16), maxY: 0, mesh: null, wmesh: null, edited: false });
function getB(x, y, z) { if (y < 0 || y >= H) return 0; const c = getChunk(x >> 4, z >> 4); return c ? c.d[cidx(x & 15, y, z & 15)] : 0; }
function solid(x, y, z) {
  if (y >= H) return false;
  const c = getChunk(x >> 4, z >> 4);
  if (!c) return G.fixed ? y >= -5 : true;
  if (y < 0) return false;
  return isSolid(c.d[cidx(x & 15, y, z & 15)]);
}
const waterAt = (x, y, z) => getB(Math.floor(x), Math.floor(y), Math.floor(z)) === 14;
function topBlock(x, z) { for (let y = H - 1; y >= 0; y--) { const b = getB(x, y, z); if (b && b !== 14 && !isPlant(b)) return y; } return -1; }

let SEED = 1;
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function hash2(x, z, s) { let h = (x * 374761393 + z * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function hash(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, s), b = hash2(xi + 1, zi, s), c = hash2(xi, zi + 1, s), d = hash2(xi + 1, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, s, o) { let a = 1, f = 1, sum = 0, n = 0; for (let i = 0; i < o; i++) { sum += vnoise(x * f, z * f, s + i * 17) * a; n += a; a *= 0.5; f *= 2; } return sum / n; }
function terrain(x, z) {
  const c = fbm(x * 0.006, z * 0.006, SEED, 4), hills = fbm(x * 0.035, z * 0.035, SEED + 5, 3);
  let h = SEA + (c - 0.42) * 58 + (hills - 0.5) * 16; if (c > 0.6) h += (c - 0.6) * 90;
  h = clamp(Math.floor(h), 2, H - 6);
  const tmp = fbm(x * 0.0045, z * 0.0045, SEED + 100, 3), m = fbm(x * 0.005, z * 0.005, SEED + 200, 3);
  return { h, m, biome: tmp < 0.43 ? 'snow' : (tmp > 0.5 && m > 0.54) ? 'jungle' : tmp > 0.57 ? 'desert' : 'plains' };
}
function surfaceType(T) { // [top block, sub block]
  const h = T.h;
  if (h <= SEA + 1) return [6, 6];
  if (h > SEA + 34) return [9, 3];
  if (h > SEA + 26) return [3, 3];
  if (T.biome === 'desert') return [6, 6];
  if (T.biome === 'jungle') return [23, 2];
  if (T.biome === 'snow') return [17, 2];
  return [1, 2];
}

function genChunk(cx, cz) {
  const ch = newChunk(cx, cz), d = ch.d, x0 = cx * 16, z0 = cz * 16;
  const setW = (x, y, z, b, airOnly) => {
    const lx = x - x0, lz = z - z0; if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 0 || y >= H) return;
    const i = cidx(lx, y, lz); if (airOnly) { const o = d[i]; if (o !== 0 && !isPlant(o)) return; }
    d[i] = b; if (y > ch.maxY) ch.maxY = y;
  };
  for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
    const wx = x0 + lx, wz = z0 + lz, Tn = terrain(wx, wz), h = Tn.h, st = surfaceType(Tn), top = st[0], sub = st[1];
    for (let y = 0; y <= h; y++) {
      let b;
      if (y === 0) b = 13; else if (y === h) b = top; else if (y >= h - 3) b = sub; else if (top === 6 && y >= h - 7) b = 18;
      else {
        b = 3; const r = hash(wx, y, wz);
        if (r < 0.012 && y < 46) b = 24; else if (r >= 0.012 && r < 0.019 && y < 34) b = 25; else if (r >= 0.019 && r < 0.0225 && y < 22) b = 26; else if (r >= 0.0225 && r < 0.0245 && y < 14) b = 27;
      }
      d[cidx(lx, y, lz)] = b;
    }
    if (h >= 13) infernoColumn(d, lx, lz, wx, wz);
    if (h > ch.maxY) ch.maxY = h;
    if (h < SEA) {
      for (let y = h + 1; y <= SEA; y++) d[cidx(lx, y, lz)] = (y === SEA && Tn.biome === 'snow') ? 15 : 14;
      if (SEA > ch.maxY) ch.maxY = SEA;
    } else if (h > SEA + 1 && h + 1 < H) {
      const r = hash2(wx, wz, SEED + 7); let p = 0;
      if (top === 1) { if (r < 0.07) p = 32; else if (r < 0.095) p = [30, 31, 34, 35][Math.floor(hash2(wx, wz, SEED + 8) * 4)]; }
      else if (top === 23) { if (r < 0.24) p = 32; else if (r < 0.27) p = [30, 31, 34, 35][Math.floor(hash2(wx, wz, SEED + 8) * 4)]; }
      else if (top === 6 && Tn.biome === 'desert' && r < 0.012) p = 33;
      if (p) { d[cidx(lx, h + 1, lz)] = p; if (h + 1 > ch.maxY) ch.maxY = h + 1; }
    }
  }
  for (let wz = z0 - 3; wz < z0 + 19; wz++) for (let wx = x0 - 3; wx < x0 + 19; wx++) {
    const r = hash2(wx, wz, SEED + 31); if (r > 0.035) continue;
    const Tn = terrain(wx, wz), base = Tn.h; if (base <= SEA + 1) continue;
    const st = surfaceType(Tn)[0], r2 = hash2(wx, wz, SEED + 32);
    if (st === 1) {
      if (r > (Tn.m > 0.54 ? 0.03 : 0.005)) continue;
      const th = 4 + Math.floor(r2 * 3);
      for (let dy = -2; dy <= 1; dy++) {
        const rad = dy <= -1 ? 2 : 1;
        for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
          if (Math.abs(dx) === rad && Math.abs(dz) === rad && (dy >= 0 || hash2(wx + dx, wz + dz, SEED + dy) < 0.5)) continue;
          setW(wx + dx, base + th + dy, wz + dz, 5, true);
        }
      }
      for (let i = 1; i <= th; i++) setW(wx, base + i, wz, 4, false);
    } else if (st === 23) { // jungle: huge trees + bushes
      if (r > 0.03) { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (Math.abs(dx) + Math.abs(dz) < 2) setW(wx + dx, base + 1, wz + dz, 22, true); setW(wx, base + 2, wz, 22, true); continue; }
      const th = 8 + Math.floor(r2 * 7);
      for (let dy = -1; dy <= 2; dy++) {
        const rad = dy <= 0 ? 3 : dy === 1 ? 2 : 1;
        for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
          if (Math.abs(dx) === rad && Math.abs(dz) === rad && hash2(wx + dx, wz + dz, SEED + dy + 9) < 0.6) continue;
          setW(wx + dx, base + th + dy, wz + dz, 22, true);
        }
      }
      for (let i = 1; i <= th; i++) setW(wx, base + i, wz, 4, false);
    } else if (st === 17) {
      if (r > 0.012) continue;
      const th = 5 + Math.floor(r2 * 3), topY = base + th + 1;
      for (let y = base + 3; y <= topY; y++) {
        const tt = topY - y, rad = tt === 0 ? 0 : (tt % 2 === 1 ? 1 : 2);
        for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) if (Math.abs(dx) + Math.abs(dz) <= rad + (rad > 1 ? 1 : 0)) setW(wx + dx, y, wz + dz, 19, true);
      }
      for (let i = 1; i <= th; i++) setW(wx, base + i, wz, 4, false);
    } else if (st === 6 && Tn.biome === 'desert') {
      if (r > 0.004) continue;
      const hh = 1 + Math.floor(r2 * 3); for (let i = 1; i <= hh; i++) setW(wx, base + i, wz, 16, false);
    }
  }
  const pend = pending.get(ckey(cx, cz));
  if (pend) { pend.forEach(p => { d[cidx(p[0], p[1], p[2])] = p[3]; if (p[1] > ch.maxY) ch.maxY = p[1]; }); pending.delete(ckey(cx, cz)); ch.edited = true; }
  return ch;
}

/* ---- meshing ---- */
const FACES = [
  { d: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], s: 1 },
  { d: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: .5 },
  { d: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], s: .8 },
  { d: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: .8 },
  { d: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: .65 },
  { d: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], s: .65 }
];
function pq(m, x1, z1, x2, z2, y1, y2, col, s) {
  m.p.push(x1, y1, z1, x2, y1, z2, x2, y2, z2, x1, y2, z1, x2, y1, z2, x1, y1, z1, x1, y2, z1, x2, y2, z2);
  for (let k = 0; k < 8; k++) { m.c.push(col[0] * s, col[1] * s, col[2] * s); m.u.push(WHITE_UV[0], WHITE_UV[1]); }
  const n = m.n; m.i.push(n, n + 1, n + 2, n, n + 2, n + 3, n + 4, n + 5, n + 6, n + 4, n + 6, n + 7); m.n += 8;
}
function addPlant(m, b, x, y, z) {
  const flower = b !== 32 && b !== 33, hgt = b === 32 ? .85 : b === 33 ? .65 : .75;
  for (const [ax, az, bx, bz] of [[.12, .12, .88, .88], [.12, .88, .88, .12]]) {
    if (flower) {
      pq(m, x + ax, z + az, x + bx, z + bz, y, y + .45, STEM, 1);
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, hx = (bx - ax) * .28, hz = (bz - az) * .28;
      pq(m, x + mx - hx, z + mz - hz, x + mx + hx, z + mz + hz, y + .4, y + .8, PL[b], 1);
    } else pq(m, x + ax, z + az, x + bx, z + bz, y, y + hgt, PL[b], 1);
  }
}
function oreFace(o, f, x, y, z, b, s) { // stone face with ore speckles (2x2 sub-quads)
  const c = f.c;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const col = hash(x * 7 + i * 3, y * 5 + j, z * 11 + f.d[0] * 2 + f.d[1] * 3) < 0.5 ? COL[b] : COL[3];
    for (const [u, v] of [[i / 2, j / 2], [(i + 1) / 2, j / 2], [(i + 1) / 2, (j + 1) / 2], [i / 2, (j + 1) / 2]]) {
      o.p.push(x + c[0][0] + u * (c[1][0] - c[0][0]) + v * (c[3][0] - c[0][0]), y + c[0][1] + u * (c[1][1] - c[0][1]) + v * (c[3][1] - c[0][1]), z + c[0][2] + u * (c[1][2] - c[0][2]) + v * (c[3][2] - c[0][2]));
      o.c.push(col[0] * s, col[1] * s, col[2] * s);
    }
    o.i.push(o.n, o.n + 1, o.n + 2, o.n, o.n + 2, o.n + 3); o.n += 4;
  }
}
function buildChunk(ch) {
  dirty.delete(ch);
  const o = { p: [], c: [], u: [], i: [], n: 0 }, w = { p: [], c: [], u: [], i: [], n: 0 };
  const x0 = ch.cx * 16, z0 = ch.cz * 16, d = ch.d;
  const nb = (lx, y, lz) => { if (y < 0 || y >= H) return 0; if (lx >= 0 && lx < 16 && lz >= 0 && lz < 16) return d[cidx(lx, y, lz)]; return getB(x0 + lx, y, z0 + lz); };
  for (let y = 0; y <= ch.maxY; y++) for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
    const b = d[cidx(lx, y, lz)]; if (!b) continue;
    const x = x0 + lx, z = z0 + lz;
    if (b >= 30 && b <= 35) { addPlant(o, b, x, y, z); continue; }
    if (b === 14) {
      const up = nb(lx, y + 1, lz) === 14 ? 1 : .88;
      for (const f of FACES) {
        const n2 = nb(lx + f.d[0], y + f.d[1], lz + f.d[2]); if (n2 !== 0 && !isPlant(n2)) continue;
        for (const q of f.c) { w.p.push(x + q[0], y + q[1] * up, z + q[2]); w.c.push(WCOL[0] * f.s, WCOL[1] * f.s, WCOL[2] * f.s); }
        w.i.push(w.n, w.n + 1, w.n + 2, w.n, w.n + 2, w.n + 3); w.n += 4;
      }
      continue;
    }
    const v = .9 + hash(x, y, z) * .1;
    for (const f of FACES) {
      const n2 = nb(lx + f.d[0], y + f.d[1], lz + f.d[2]);
      if (n2 !== 0 && n2 !== 14 && !isPlant(n2) && !HGT[n2]) continue;
      const s = isGlowB(b) ? 1 : f.s * v, hh = HGT[b] || 1;
      const slot = b * 3 + (f.d[1] === 1 ? 0 : f.d[1] === -1 ? 2 : 1);
      for (const q of f.c) { o.p.push(x + q[0], y + q[1] * hh, z + q[2]); o.c.push(s, s, s); const uv = faceUV(f.d, q, hh, slot); o.u.push(uv[0], uv[1]); }
      o.i.push(o.n, o.n + 1, o.n + 2, o.n, o.n + 2, o.n + 3); o.n += 4;
    }
  }
  if (!ch.mesh) {
    ch.mesh = new THREE.Mesh(new THREE.BufferGeometry(), worldMat);
    ch.wmesh = new THREE.Mesh(new THREE.BufferGeometry(), waterMat); ch.wmesh.renderOrder = 1;
    scene.add(ch.mesh, ch.wmesh);
  }
  setGeo(ch.mesh, o); setGeo(ch.wmesh, w);
}
function setGeo(mesh, m) {
  mesh.geometry.dispose(); const g = new THREE.BufferGeometry();
  if (m.n) { g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(m.c, 3)); if (m.u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(m.u, 2)); g.setIndex(m.i); }
  mesh.geometry = g; mesh.visible = m.n > 0; mesh.frustumCulled = false;
}
function dropMesh(ch) { if (ch.mesh) { scene.remove(ch.mesh, ch.wmesh); ch.mesh.geometry.dispose(); ch.wmesh.geometry.dispose(); ch.mesh = ch.wmesh = null; } }
function resetWorld() { chunks.forEach(dropMesh); chunks.clear(); dirty.clear(); pending.clear(); _k = -1; }
const hasN = ch => getChunk(ch.cx + 1, ch.cz) && getChunk(ch.cx - 1, ch.cz) && getChunk(ch.cx, ch.cz + 1) && getChunk(ch.cx, ch.cz - 1);
function processDirty(px, pz, budget) {
  const pcx = Math.floor(px / 16), pcz = Math.floor(pz / 16);
  while (budget-- > 0 && dirty.size) {
    let best = null, bd = 1e9;
    for (const ch of dirty) {
      const dd = Math.max(Math.abs(ch.cx - pcx), Math.abs(ch.cz - pcz));
      if (!G.fixed && (dd > VIEW || !hasN(ch))) continue;
      if (dd < bd) { bd = dd; best = ch; }
    }
    if (!best) break; buildChunk(best);
  }
}
function streamChunks(px, pz, genBudget) {
  const pcx = Math.floor(px / 16), pcz = Math.floor(pz / 16);
  for (let r = 0; r <= VIEW + 1; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    let ch = getChunk(pcx + dx, pcz + dz);
    if (!ch) { if (genBudget <= 0) continue; genBudget--; ch = genChunk(pcx + dx, pcz + dz); addChunk(ch); }
    if (r <= VIEW && !ch.mesh && !dirty.has(ch)) dirty.add(ch);
  }
}
function unloadFar(px, pz) {
  const pcx = Math.floor(px / 16), pcz = Math.floor(pz / 16);
  for (const [k, ch] of chunks) {
    const dd = Math.max(Math.abs(ch.cx - pcx), Math.abs(ch.cz - pcz));
    if (dd > VIEW + 2) dropMesh(ch);
    if (dd > VIEW + 5 && !ch.edited) { dropMesh(ch); chunks.delete(k); dirty.delete(ch); _k = -1; }
  }
}
function loadAround(px, pz, gr, mr) {
  const pcx = Math.floor(px / 16), pcz = Math.floor(pz / 16);
  for (let dx = -gr; dx <= gr; dx++) for (let dz = -gr; dz <= gr; dz++) if (!getChunk(pcx + dx, pcz + dz)) addChunk(genChunk(pcx + dx, pcz + dz));
  for (let dx = -mr; dx <= mr; dx++) for (let dz = -mr; dz <= mr; dz++) { const ch = getChunk(pcx + dx, pcz + dz); if (ch && !ch.mesh) buildChunk(ch); }
}
function setBlock(x, y, z, b, remote) {
  if (y < 0 || y >= H) return; const _old = G.cgBuild ? getB(x, y, z) : 0;
  const ch = getChunk(x >> 4, z >> 4);
  if (!ch) { if (remote && !G.fixed) { const k = ckey(x >> 4, z >> 4); if (!pending.has(k)) pending.set(k, []); pending.get(k).push([x & 15, y, z & 15, b]); } return; }
  ch.d[cidx(x & 15, y, z & 15)] = b; ch.edited = true; if (y > ch.maxY) ch.maxY = y; dirty.add(ch);
  const lx = x & 15, lz = z & 15, add = (a, c) => { const n = getChunk(a, c); if (n) dirty.add(n); };
  if (lx === 0) add(ch.cx - 1, ch.cz); if (lx === 15) add(ch.cx + 1, ch.cz);
  if (lz === 0) add(ch.cx, ch.cz - 1); if (lz === 15) add(ch.cx, ch.cz + 1);
  if (!remote && mpIn()) MP.ws.send(JSON.stringify({ t: 'b', x, y, z, id: b }));
  fluidNote(x, y, z); if (G.cgBuild && !remote) scRecord(x, y, z, b, _old);
}
function findSpawn() {
  let best = null;
  for (let r = 0; r <= 1200; r += 12) {
    const steps = Math.max(1, Math.floor(r / 6));
    for (let i = 0; i < steps; i++) {
      const a = i / steps * 6.2832, x = Math.floor(Math.cos(a) * r), z = Math.floor(Math.sin(a) * r), Tn = terrain(x, z);
      if (Tn.h >= SEA + 2 && Tn.h <= SEA + 9) { if (Tn.biome === 'plains') return { x, z }; if (!best) best = { x, z }; }
    }
    if (best && r > 200) break;
  }
  return best || { x: 0, z: 0 };
}
function pickSpawn(sx, sz) {
  for (let r = 0; r <= 10; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const x = sx + dx, z = sz + dz, y = topBlock(x, z), b = getB(x, y, z), a1 = getB(x, y + 1, z);
    if (y > SEA && (b === 1 || b === 17 || b === 6 || b === 23) && (a1 === 0 || isPlant(a1)) && getB(x, y + 2, z) === 0) return { x, y, z };
  }
  return { x: sx, y: Math.max(topBlock(sx, sz), SEA + 1), z: sz };
}

/* ---------------- Fixed maps (Skywars, Bedwars, Infection x3, Hide&Seek, Parkour, One Block, Lobby) ---------------- */
let FX = 64, FZ = 64;
function makeFixed(nx, nz) { FX = nx * 16; FZ = nz * 16; for (let cx = 0; cx < nx; cx++) for (let cz = 0; cz < nz; cz++) addChunk(newChunk(cx, cz)); }
function rawSet(x, y, z, b) { if (x < 0 || z < 0 || x >= FX || z >= FZ || y < 0 || y >= H) return; const ch = getChunk(x >> 4, z >> 4); if (!ch) return; ch.d[cidx(x & 15, y, z & 15)] = b; if (y > ch.maxY) ch.maxY = y; }
function fill(x1, y1, z1, x2, y2, z2, b) { for (let y = y1; y <= y2; y++) for (let z = z1; z <= z2; z++) for (let x = x1; x <= x2; x++) rawSet(x, y, z, b); }
function shell(x1, y1, z1, x2, y2, z2, b) { fill(x1, y1, z1, x2, y2, z2, b); fill(x1 + 1, y1 + 1, z1 + 1, x2 - 1, y2 - 1, z2 - 1, 0); }
function groundFill(top) { fill(0, 0, 0, FX - 1, 0, FZ - 1, 13); fill(0, 1, 0, FX - 1, 9, FZ - 1, 3); fill(0, 10, 0, FX - 1, 10, FZ - 1, top); }
const lamp = (x, y, z) => { fill(x, y, z, x, y + 3, z, 4); rawSet(x, y + 4, z, 12); };

/* ---------------- Skywars + Bedwars maps ---------------- */
const SW_NAMES = ['🏝️ Classic', '❄️ Frostbite', '🏜️ Dunes', '🗼 Pillars', '🌴 Jungle'], BW_NAMES = ['⚔️ Classic', '❄️ Frostbite', '🛤️ Triple Bridges', '🏰 Fortress', '🌅 Dunes'];
function swGen(i) {
  makeFixed(4, 4);
  const M = { name: SW_NAMES[i] || SW_NAMES[0], day: 1, slots: [], chests: [] };
  const isl = (cx, cy, cz, rad, t = 1, m = 2, b = 3) => { for (let d = 0; d < rad; d++) { const rr = (rad - d) * (rad - d); for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) if (dx * dx + dz * dz <= rr) rawSet(cx + dx, cy - d, cz + dz, d === 0 ? t : d < 3 ? m : b); } };
  const tree = (x, y, z, h, lf, lg) => { fill(x, y + 1, z, x, y + h - 1, z, lg); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { rawSet(x + dx, y + h, z + dz, lf); rawSet(x + dx, y + h + 1, z + dz, lf); } rawSet(x, y + h + 2, z, lf); };
  const slot = (x, y, z) => M.slots.push([x + .5, y + 1.01, z + .5]), chest = (x, y, z, id) => { rawSet(x, y, z, id); M.chests.push([x, y, z, id]); };
  const ring = (n, rad, off, f) => { for (let k = 0; k < n; k++) { const a = k * Math.PI * 2 / n + off, c = Math.cos(a), s = Math.sin(a); f(k, Math.round(32 + c * rad), Math.round(32 + s * rad), c, s); } };
  if (i === 1) { // Frostbite
    M.day = .8; isl(32, 21, 32, 6, 9, 15, 3); fill(32, 22, 32, 32, 29, 32, 15); rawSet(32, 30, 32, 12);
    chest(30, 22, 32, 52); chest(34, 22, 32, 52); chest(32, 22, 30, 51); chest(32, 22, 34, 51);
    ring(8, 23, Math.PI / 8, (k, px, pz, c, s) => { isl(px, 19, pz, 4, 9, 15, 3); slot(px, 19, pz); chest(px - Math.round(c * 2), 20, pz - Math.round(s * 2), k % 2 ? 50 : 49); fill(px + Math.round(-s * 2), 20, pz + Math.round(c * 2), px + Math.round(-s * 2), 21, pz + Math.round(c * 2), 15); });
  } else if (i === 2) { // Dunes
    isl(32, 19, 32, 10, 6, 18, 18); for (let k = 0; k < 6; k++) fill(26 + k, 20 + k, 26 + k, 38 - k, 20 + k, 38 - k, 18);
    chest(26, 21, 32, 51); chest(38, 21, 32, 51); chest(32, 21, 26, 51); chest(32, 21, 38, 51); chest(32, 26, 32, 52);
    ring(8, 22, 0, (k, px, pz, c, s) => { isl(px, 18, pz, 4, 6, 18, 18); slot(px, 18, pz); chest(px - Math.round(c * 2), 19, pz - Math.round(s * 2), k % 2 ? 50 : 49); fill(px + Math.round(-s * 2), 19, pz + Math.round(c * 2), px + Math.round(-s * 2), 20, pz + Math.round(c * 2), 16); });
  } else if (i === 3) { // Pillars
    M.day = .55; isl(32, 23, 32, 5, 57, 3, 3); fill(32, 24, 32, 32, 27, 32, 12);
    chest(30, 24, 32, 52); chest(34, 24, 32, 52); chest(32, 24, 30, 52); chest(32, 24, 34, 52);
    ring(8, 21, Math.PI / 8, (k, px, pz, c, s) => { const top = 26 + (k % 2) * 5; fill(px - 1, 12, pz - 1, px + 1, top - 2, pz + 1, 3); fill(px - 2, top - 1, pz - 2, px + 2, top - 1, pz + 2, 2); fill(px - 2, top, pz - 2, px + 2, top, pz + 2, 1); slot(px, top, pz); chest(px - Math.round(c * 2), top + 1, pz - Math.round(s * 2), k % 2 ? 50 : 49); });
  } else if (i === 4) { // Jungle
    M.day = .9; isl(32, 20, 32, 7, 23, 2, 3); fill(32, 21, 32, 32, 28, 32, 4);
    for (let dy = 27; dy <= 30; dy++) { const r = dy < 29 ? 4 : dy === 29 ? 3 : 1; for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) if (Math.abs(dx) + Math.abs(dz) <= r && !(dx === 0 && dz === 0 && dy < 29)) rawSet(32 + dx, dy, 32 + dz, 22); }
    chest(28, 21, 32, 51); chest(36, 21, 32, 51); chest(32, 21, 28, 52); chest(32, 21, 36, 52);
    [[10, 10, 17], [32, 6, 19], [54, 10, 17], [6, 32, 19], [58, 32, 19], [10, 54, 17], [32, 58, 19], [54, 54, 17]].forEach((p, k) => {
      isl(p[0], p[2], p[1], 4, 23, 2, 3); slot(p[0], p[2], p[1]);
      if (p[0] !== 32) chest(p[0] + (p[0] < 32 ? 2 : -2), p[2] + 1, p[1], k % 2 ? 50 : 49); else chest(32, p[2] + 1, p[1] + (p[1] < 32 ? 2 : -2), k % 2 ? 50 : 49);
      tree(p[0] + (k % 2 ? -2 : 2), p[2], p[1] + (p[1] < 32 ? -2 : 2), 4, 22, 4);
    });
  } else { // Classic
    isl(32, 20, 32, 7); fill(32, 21, 32, 32, 23, 32, 12); rawSet(31, 21, 32, 8); rawSet(33, 21, 32, 8);
    chest(28, 21, 32, 51); chest(36, 21, 32, 51); chest(32, 21, 36, 52); chest(32, 21, 28, 52);
    [[12, 12], [52, 12], [12, 52], [52, 52], [32, 8], [32, 56], [8, 32], [56, 32]].forEach((p, k) => { isl(p[0], 18, p[1], k < 4 ? 5 : 4); slot(p[0], 18, p[1]); chest(p[0] - 2, 19, p[1], k % 2 ? 50 : 49); tree(p[0] + 2, 18, p[1] + 2, 3, 5, 4); });
  }
  return M;
}
function bwGen(i, D) {
  makeFixed(4, 4);
  const floor = [7, 9, 7, 57, 18][i] || 7, bridge = [6, 15, 8, 6, 18][i] || 6, isle = [3, 15, 3, 3, 18][i] || 3;
  const base = (cz, wool, bed) => {
    for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++) { const edge = Math.abs(dx) === 5 || Math.abs(dz) === 5; rawSet(32 + dx, 10, cz + dz, edge ? wool : floor); rawSet(32 + dx, 9, cz + dz, isle); }
    const bz = cz + (cz < 32 ? -3 : 3);
    rawSet(32, 11, bz, bed); rawSet(31, 11, bz, wool); rawSet(33, 11, bz, wool); rawSet(32, 11, bz + (cz < 32 ? -1 : 1), wool);
    if (i === 3) { const gate = cz < 32 ? 5 : -5; for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++) if ((Math.abs(dx) === 5 || Math.abs(dz) === 5) && !(dz === gate && Math.abs(dx) <= 1)) fill(32 + dx, 11, cz + dz, 32 + dx, Math.abs(dx) === 5 && Math.abs(dz) === 5 ? 14 : 12, cz + dz, 8); }
    if (i === 1) [[-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(o => fill(32 + o[0], 11, cz + o[1], 32 + o[0], 13, cz + o[1], 15));
    if (i === 4) [[-4, -4], [4, 4]].forEach(o => fill(32 + o[0], 11, cz + o[1], 32 + o[0], 12, cz + o[1], 16));
  };
  base(12, 10, 20); base(52, 11, 21);
  for (let z = 18; z <= 46; z++) for (let dx = -1; dx <= 1; dx++) rawSet(32 + dx, 10, z, bridge);
  if (i === 2) for (let z = 18; z <= 46; z++) { rawSet(28, 10, z, 8); rawSet(36, 10, z, 8); }
  for (let dx = -4; dx <= 4; dx++) for (let dz = 28; dz <= 36; dz++) rawSet(32 + dx, 10, dz, isle);
  if (i === 4) { for (let k = 0; k < 4; k++) fill(29 + k, 11 + k, 29 + k, 35 - k, 11 + k, 35 - k, 18); rawSet(32, 15, 32, 12); }
  else if (i === 1) { fill(32, 11, 32, 32, 14, 32, 15); rawSet(32, 15, 32, 12); }
  else rawSet(32, 11, 32, 12);
  D.spawn = [32.5, 11.01, 13.5]; D.yaw = Math.PI; D.day = [1, .8, 1, 1, .6][i] ?? 1; D.mapName = BW_NAMES[i] || BW_NAMES[0];
}
function generateFixed(name, opt) {
  const D = { spawn: [32.5, 11.01, 32.5], yaw: 0 }, r = rng(777);
  if (name === 'skywars') {
    const M = swGen(opt | 0); D.sw = M; D.spawn = M.slots[0].slice(); D.day = M.day; D.mapName = M.name;
  } else if (name === 'bedwars') {
    bwGen(opt | 0, D);
  } else if (name === 'nights') {
    makeFixed(6, 6); groundFill(1); D.day = 1; D.mapName = 'The Forest'; D.spawn = [48.5, 11.01, 52.5]; D.yaw = 0;
    const cx = 48, cz = 48, R2 = rng(2026);
    fill(0, 11, 0, 95, 22, 1, 3); fill(0, 11, 94, 95, 22, 95, 3); fill(0, 11, 0, 1, 22, 95, 3); fill(94, 11, 0, 95, 22, 95, 3);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (dx || dz) rawSet(cx + dx, 11, cz + dz, 57);
    rawSet(cx, 10, cz, 57);
    const HUTS = [[74, 30, 3, 4, 7], [70, 72, 3, 4, 60], [24, 70, 3, 4, 9], [20, 26, 4, 4, 3], [48, 14, 2, 3, 19], [48, 82, 3, 0, 57]];
    D.kids = HUTS.map(h => [h[0], h[1]]);
    for (const [hx, hz, half, ht, mat] of HUTS) {
      if (ht) {
        shell(hx - half, 10, hz - half, hx + half, 10 + ht, hz + half, mat);
        if (Math.abs(cx - hx) > Math.abs(cz - hz)) fill(hx + Math.sign(cx - hx) * half, 11, hz, hx + Math.sign(cx - hx) * half, 12, hz, 0);
        else fill(hx, 11, hz + Math.sign(cz - hz) * half, hx, 12, hz + Math.sign(cz - hz) * half, 0);
        rawSet(hx, 11, hz - half + 1, 58);
      } else {
        for (const [ox, oz] of [[-half, -half], [half, -half], [-half, half], [half, half], [0, -half], [0, half], [-half, 0], [half, 0]]) fill(hx + ox, 11, hz + oz, hx + ox, 12 + ((ox + oz) & 1), hz + oz, mat);
      }
    }
    const near = (x, z, list, d) => list.some(p => Math.hypot(p[0] - x, p[1] - z) < d), trees = [];
    for (let i = 0; i < 700 && trees.length < 190; i++) {
      const x = 4 + Math.floor(R2() * 88), z = 4 + Math.floor(R2() * 88), h = 4 + Math.floor(R2() * 3), lf = R2() < .5 ? 19 : 5;
      if (Math.hypot(x - cx, z - cz) < 9 || near(x, z, D.kids, 6) || near(x, z, trees, 2.4)) continue;
      trees.push([x, z]); fill(x, 11, z, x, 10 + h, z, 4);
      for (const dy of [-2, -1, 0, 1]) { const rad = dy < 0 ? 2 : dy === 0 ? 1 : 0; for (let ax = -rad; ax <= rad; ax++) for (let az = -rad; az <= rad; az++) { if (rad === 2 && Math.abs(ax) === 2 && Math.abs(az) === 2) continue; if (!(ax === 0 && az === 0 && dy < 1)) rawSet(x + ax, 10 + h + dy, z + az, lf); } }
    }
    for (let i = 0; i < 40; i++) { // stone outcrops with coal to mine
      const x = 5 + Math.floor(R2() * 86), z = 5 + Math.floor(R2() * 86); if (Math.hypot(x - cx, z - cz) < 8 || near(x, z, D.kids, 6)) continue;
      fill(x, 11, z, x + 1, 12, z + 1, 3); rawSet(x + Math.floor(R2() * 2), 11 + Math.floor(R2() * 2), z + Math.floor(R2() * 2), 24); rawSet(x, 12, z, 24);
    }
  } else if (name === 'lobby') {
    makeFixed(4, 4);
    for (let x = -26; x <= 26; x++) for (let z = -26; z <= 26; z++) {
      const d = Math.hypot(x, z); if (d > 26) continue;
      for (let y = 7; y <= 9; y++) rawSet(32 + x, y, 32 + z, y === 9 ? 2 : 3);
      rawSet(32 + x, 10, 32 + z, d > 24 ? 8 : d < 6 ? 6 : 1);
    }
    for (let x = 29; x <= 35; x++) for (let z = 29; z <= 35; z++) { rawSet(x, 10, z, 8); if (x === 29 || x === 35 || z === 29 || z === 35) rawSet(x, 11, z, 8); else rawSet(x, 11, z, 14); }
    fill(32, 11, 32, 32, 14, 32, 8); rawSet(32, 15, 32, 14);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.283, x = Math.round(32 + Math.cos(a) * 17), z = Math.round(32 + Math.sin(a) * 17);
      fill(x, 11, z, x, 15, z, 4); for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Math.abs(dx) + Math.abs(dz) < 4) { rawSet(x + dx, 15, z + dz, 5); rawSet(x + dx, 16, z + dz, 5); }
      lamp(Math.round(32 + Math.cos(a + .39) * 22), 11, Math.round(32 + Math.sin(a + .39) * 22));
    }
    for (let x = 6; x < 58; x++) for (let z = 6; z < 58; z++) if (getB(x, 10, z) === 1 && getB(x, 11, z) === 0 && hash2(x, z, 5) < .07) rawSet(x, 11, z, [30, 31, 34, 35, 32][Math.floor(hash2(x, z, 9) * 5)]);
    for (let k = 0; k < 4; k++) { const ax = [1, 0, -1, 0][k], az = [0, 1, 0, -1][k]; for (let t = 7; t <= 23; t++) for (let w = -1; w <= 1; w++) { const x = 32 + ax * t + (az ? w : 0), z = 32 + az * t + (ax ? w : 0); rawSet(x, 10, z, w ? 8 : 7); rawSet(x, 11, z, 0); if (t % 6 === 0 && w === 1) lamp(x + (az ? 1 : 0), 11, z + (ax ? 1 : 0)); } }
    D.spawn = [32.5, 11.01, 42.5];
  } else if (name === 'oneblock') {
    makeFixed(4, 4);
    fill(29, 9, 29, 35, 9, 35, 2); fill(29, 10, 29, 35, 10, 35, 1); rawSet(32, 11, 32, 1);
    D.spawn = [32.5, 11.01, 29.5];
  } else if (name === 'hideseek') {
    makeFixed(4, 4); groundFill(1); D.spots = [];
    for (let gx = 0; gx < 4; gx++) for (let gz = 0; gz < 4; gz++) {
      const ox = gx * 16, oz = gz * 16, q = r(), kind = q < .5 ? 'house' : q < .75 ? 'hedge' : 'crate';
      if (kind === 'house') {
        const x = ox + 4, z = oz + 4, side = Math.floor(r() * 4);
        shell(x, 10, z, x + 7, 15, z + 7, r() < .5 ? 7 : 8); fill(x, 15, z, x + 7, 15, z + 7, 8);
        for (const wx of [x + 1, x + 6]) { fill(wx, 12, z, wx, 13, z, 0); fill(wx, 12, z + 7, wx, 13, z + 7, 0); }
        if (side === 0) { fill(x + 3, 11, z + 7, x + 4, 12, z + 7, 0); D.spots.push([x + 3.5, z + 5.5], [x + 5.5, z + 2.5]); }
        else if (side === 1) { fill(x + 3, 11, z, x + 4, 12, z, 0); D.spots.push([x + 3.5, z + 1.5], [x + 1.5, z + 5.5]); }
        else if (side === 2) { fill(x + 7, 11, z + 3, x + 7, 12, z + 4, 0); D.spots.push([x + 5.5, z + 3.5], [x + 1.5, z + 1.5]); }
        else { fill(x, 11, z + 3, x, 12, z + 4, 0); D.spots.push([x + 1.5, z + 3.5], [x + 5.5, z + 5.5]); }
        fill(x + 1, 11, z + 1, x + 2, 12, z + 1, 7);
      } else if (kind === 'hedge') {
        fill(ox + 3, 11, oz + 8, ox + 11, 12, oz + 8, 5); fill(ox + 3, 11, oz + 8, ox + 3, 12, oz + 12, 5);
        D.spots.push([ox + 5.5, oz + 10.5], [ox + 8.5, oz + 9.5], [ox + 6.5, oz + 6.5]);
      } else {
        fill(ox + 4, 11, oz + 4, ox + 6, 13, oz + 6, 7); fill(ox + 9, 11, oz + 6, ox + 10, 12, oz + 7, 7);
        D.spots.push([ox + 7.5, oz + 5.5], [ox + 8.5, oz + 8.5], [ox + 3.5, oz + 7.5]);
      }
    }
    D.spawn = [32.5, 11.01, 32.5];
  } else if (name === 'war') {
    makeFixed(4, 4); groundFill(1); D.spawns = { red: [], blue: [] };
    fill(0, 11, 0, 63, 16, 0, 3); fill(0, 11, 63, 63, 16, 63, 3); fill(0, 11, 0, 0, 16, 63, 3); fill(63, 11, 0, 63, 16, 63, 3);
    fill(4, 10, 2, 59, 10, 12, 10); fill(4, 10, 51, 59, 10, 61, 11);               // red & blue base floors
    for (let x = 4; x <= 59; x += 5) { fill(x, 11, 1, x, 14, 1, 8); fill(x, 11, 62, x, 14, 62, 8); rawSet(x, 15, 1, 12); rawSet(x, 15, 62, 12); }
    const mirror = (fn) => { fn(false); fn(true); };
    const crate = (x, z, w, d, h) => mirror(m => fill(x, 11, m ? 63 - z - d + 1 : z, x + w - 1, 10 + h, m ? 63 - z : z + d - 1, 7));
    const wall = (x, z, w, d, h, b) => mirror(m => fill(x, 11, m ? 63 - z - d + 1 : z, x + w - 1, 10 + h, m ? 63 - z : z + d - 1, b));
    crate(8, 16, 2, 2, 2); crate(18, 18, 3, 2, 2); crate(30, 15, 2, 2, 3); crate(42, 17, 3, 3, 2); crate(52, 15, 2, 2, 2);
    wall(12, 22, 6, 1, 2, 8); wall(24, 24, 5, 1, 2, 3); wall(36, 22, 6, 1, 2, 8); wall(48, 24, 5, 1, 2, 3);
    wall(5, 27, 1, 4, 2, 3); wall(58, 27, 1, 4, 2, 3); wall(14, 28, 3, 1, 1, 7); wall(46, 28, 3, 1, 1, 7);
    fill(27, 14, 27, 36, 14, 36, 7); fill(27, 11, 27, 27, 13, 27, 4); fill(36, 11, 27, 36, 13, 27, 4); fill(27, 11, 36, 27, 13, 36, 4); fill(36, 11, 36, 36, 13, 36, 4); // sniper tower
    fill(24, 11, 31, 24, 11, 32, 7); fill(25, 12, 31, 25, 12, 32, 7); fill(26, 13, 31, 26, 13, 32, 7); fill(37, 13, 31, 37, 13, 32, 7); fill(38, 12, 31, 38, 12, 32, 7); fill(39, 11, 31, 39, 11, 32, 7);
    fill(27, 15, 27, 36, 15, 27, 3); fill(27, 15, 36, 36, 15, 36, 3);
    for (let i = 0; i < 6; i++) { D.spawns.red.push([10 + i * 9 + .5, 11.01, 6.5, Math.PI]); D.spawns.blue.push([10 + i * 9 + .5, 11.01, 57.5, 0]); }
    D.spawn = [32.5, 11.01, 6.5]; D.yaw = Math.PI;
  } else if (name === 'parkour') {
    const pl = [], cps = []; let px = 30, py = 12, pz = 4, ps = 3;
    pl.push({ x: px, y: py, z: pz, s: 3, b: 36 }); cps.push({ x: px + 1.5, y: py, z: pz + 1.5 });
    const PAL = [7, 6, 9, 10, 11, 38, 39, 41, 40, 15, 18, 8, 3, 29];
    for (let s = 1; s <= 14; s++) {
      if (s > 1) { pz += ps + 2; px += Math.floor((ps - 3) / 2); ps = 3; pl.push({ x: px, y: py, z: pz, s: 3, b: 36 }); cps.push({ x: px + 1.5, y: py, z: pz + 1.5 }); }
      const n = 4 + Math.floor(s * .7), gap = s <= 3 ? 1 : s <= 9 ? 2 : 3, size = s <= 2 ? 3 : s <= 5 ? 2 : 1, off = gap >= 3 ? 0 : Math.min(2, Math.floor(s / 4));
      for (let j = 0; j < n; j++) {
        let dx = off ? Math.floor(r() * (off * 2 + 1)) - off : 0; if (px + dx < 10 || px + dx > 50) dx = 0;
        let dy = 0; if (s >= 4 && gap <= 2) { const q = r(); dy = q < .25 ? 1 : q < .4 ? -1 : 0; }
        pz += ps + gap; px += dx; py = Math.max(8, py + dy); ps = size; pl.push({ x: px, y: py, z: pz, s: size, b: PAL[s - 1] });
      }
    }
    pz += ps + 2; px += Math.floor((ps - 5) / 2); ps = 5; pl.push({ x: px, y: py, z: pz, s: 5, b: 37 }); D.fin = { x: px + 2.5, y: py, z: pz + 2.5 };
    makeFixed(4, Math.ceil((pz + 12) / 16));
    pl.forEach(p => { fill(p.x, p.y, p.z, p.x + p.s - 1, p.y, p.z + p.s - 1, p.b); if (p.b === 36) fill(p.x + 2, p.y + 1, p.z, p.x + 2, p.y + 3, p.z, 12); });
    D.cps = cps; D.minY = Math.min(...pl.map(p => p.y)); D.spawn = [cps[0].x, cps[0].y + 1.01, cps[0].z];
  } else if (name === 'train') {
    makeFixed(4, 4); groundFill(3);
    for (const tx of [23, 36]) { fill(tx, 10, 0, tx + 4, 10, 63, 0); fill(tx + 1, 9, 0, tx + 1, 9, 63, 29); fill(tx + 3, 9, 0, tx + 3, 9, 63, 29); }
    for (const [a, b] of [[28, 35], [18, 22], [41, 45]]) { fill(a, 11, 2, b, 11, 61, 3); fill(a, 11, 2, a, 11, 61, 37); fill(b, 11, 2, b, 11, 61, 37); }
    const car = (x0, z0, len, col) => {
      shell(x0, 10, z0, x0 + 4, 15, z0 + len - 1, col); fill(x0, 15, z0, x0 + 4, 15, z0 + len - 1, 29);
      const zm = Math.floor(z0 + len / 2) - 1;
      for (let z = z0 + 2; z < z0 + len - 2; z += 3) { if (Math.abs(z - zm) < 3) continue;[x0, x0 + 4].forEach(x => fill(x, 12, z, x, 13, z + 1, 0)); }
      [x0, x0 + 4].forEach(x => fill(x, 11, zm, x, 12, zm + 1, 0));
      for (let z = z0 + 2; z < z0 + len - 2; z += 2) { rawSet(x0 + 1, 11, z, 7); rawSet(x0 + 3, 11, z, 7); }
    };
    car(23, 6, 14, 10); car(23, 21, 14, 10); car(23, 36, 14, 10); car(23, 51, 9, 11); car(36, 4, 12, 38); car(36, 17, 12, 38); car(36, 30, 12, 39);
    fill(18, 18, 2, 45, 18, 61, 29);
    for (const px of [20, 29, 34, 43]) { for (let z = 6; z <= 58; z += 8) fill(px, 12, z, px, 17, z, 4); for (let z = 2; z <= 58; z += 8) rawSet(px, 17, z, 12); }
    for (let z = 10; z <= 58; z += 12) { rawSet(30, 12, z, 7); rawSet(30, 12, z + 1, 7); rawSet(33, 12, z, 7); }
    for (let i = 0; i < 14; i++) { const x = [19, 21, 31, 32, 42, 44][Math.floor(r() * 6)], z = 4 + Math.floor(r() * 56); fill(x, 12, z, x, 13, z, 7); }
    shell(4, 10, 20, 10, 14, 27, 8); fill(7, 11, 27, 8, 12, 27, 0); shell(53, 10, 34, 59, 14, 41, 8); fill(53, 11, 37, 53, 12, 38, 0);
    for (let i = 0; i < 22; i++) { const x = r() < .5 ? Math.floor(r() * 16) : 47 + Math.floor(r() * 16), z = Math.floor(r() * 64); if (getB(x, 11, z) === 0) fill(x, 11, z, x, 11 + Math.floor(r() * 2), z, r() < .5 ? 3 : 8); }
    [[14, 8], [14, 50], [49, 12], [49, 52]].forEach(p => lamp(p[0], 11, p[1]));
    D.spawn = [32.5, 12.01, 32.5];
  } else if (name === 'town') {
    makeFixed(4, 4); groundFill(1); fill(30, 10, 0, 34, 10, 63, 3); fill(0, 10, 30, 63, 10, 34, 3);
    const house = (x, z, w, d, door, wall) => {
      shell(x, 10, z, x + w - 1, 15, z + d - 1, wall); fill(x, 15, z, x + w - 1, 15, z + d - 1, 8);
      const mx = x + (w >> 1), mz = z + (d >> 1);
      if (door === 's') fill(mx, 11, z + d - 1, mx + 1, 12, z + d - 1, 0); else if (door === 'n') fill(mx, 11, z, mx + 1, 12, z, 0);
      for (const wx of [x + 1, x + w - 2]) { fill(wx, 12, z, wx, 13, z, 0); fill(wx, 12, z + d - 1, wx, 13, z + d - 1, 0); }
      fill(x + 1, 11, z + 1, x + 2, 11, z + 1, 7); fill(x + w - 3, 11, z + d - 2, x + w - 2, 12, z + d - 2, 7);
    };
    for (const x of [6, 18, 42, 53]) { house(x, 8, 7, 7, 's', 7); house(x, 46, 7, 7, 'n', 8); }
    house(8, 20, 7, 7, 's', 7); house(50, 38, 7, 7, 'n', 7);
    shell(22, 10, 38, 28, 17, 44, 3); fill(24, 11, 38, 25, 13, 38, 0); fill(25, 18, 41, 25, 21, 41, 4);
    for (let i = 0; i < 12; i++) { const x = 3 + Math.floor(r() * 58), z = 3 + Math.floor(r() * 58); if ((x > 28 && x < 36) || (z > 28 && z < 36) || getB(x, 11, z) || getB(x, 10, z) !== 1) continue; fill(x, 11, z, x, 11 + 3 + Math.floor(r() * 3), z, 4); rawSet(x + 1, 13, z, 4); }
    for (const v of [12, 22, 42, 52]) { lamp(29, 11, v); lamp(35, 11, v); lamp(v, 11, 29); lamp(v, 11, 35); }
    D.spawn = [32.5, 11.01, 32.5];
  } else if (name === 'yard') {
    makeFixed(4, 4); groundFill(3);
    const cont = (x, y, z, lx, lz, col) => {
      shell(x, y, z, x + lx - 1, y + 3, z + lz - 1, col);
      if (lz > lx) { fill(x + 1, y + 1, z, x + lx - 2, y + 2, z, 0); fill(x + 1, y + 1, z + lz - 1, x + lx - 2, y + 2, z + lz - 1, 0); }
      else { fill(x, y + 1, z + 1, x, y + 2, z + lz - 2, 0); fill(x + lx - 1, y + 1, z + 1, x + lx - 1, y + 2, z + lz - 2, 0); }
    };
    [[4, 10, 4, 4, 12, 10], [4, 10, 18, 12, 4, 39], [4, 10, 26, 12, 4, 38], [10, 10, 5, 4, 12, 11], [50, 10, 4, 12, 4, 11], [50, 10, 10, 12, 4, 10], [52, 10, 18, 4, 12, 41], [46, 10, 50, 12, 4, 38], [4, 10, 44, 12, 4, 10], [4, 14, 44, 12, 4, 11], [4, 14, 4, 4, 12, 39], [50, 14, 4, 12, 4, 10]].forEach(c => cont(...c));
    shell(20, 10, 22, 43, 18, 43, 29); fill(30, 11, 22, 33, 14, 22, 0); fill(30, 11, 43, 33, 14, 43, 0); fill(20, 11, 30, 20, 14, 33, 0); fill(43, 11, 30, 43, 14, 33, 0);
    for (const z of [26, 38]) { fill(20, 15, z, 20, 16, z + 2, 0); fill(43, 15, z, 43, 16, z + 2, 0); }
    fill(22, 14, 24, 41, 14, 25, 29); for (let i = 0; i < 4; i++) fill(22 + i, 11, 26, 22 + i, 11 + i, 26, 7);
    for (let i = 0; i < 14; i++) { const x = 22 + Math.floor(r() * 19), z = 28 + Math.floor(r() * 13); if (x >= 29 && x <= 34) continue; fill(x, 11, z, x + 1, 11 + Math.floor(r() * 2), z + 1, 7); }
    [[16, 20], [47, 28], [16, 40], [47, 46], [30, 8], [34, 56]].forEach(p => lamp(p[0], 11, p[1]));
    D.spawn = [32.5, 11.01, 15.5];
  }
  chunks.forEach(c => dirty.add(c));
  return D;
}

/* ---------------- Raycast (voxel DDA, skips water) ---------------- */
function raycast(o, d, max) {
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
  const sx = d.x > 0 ? 1 : -1, sy = d.y > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1;
  const dx = d.x ? Math.abs(1 / d.x) : Infinity, dy = d.y ? Math.abs(1 / d.y) : Infinity, dz = d.z ? Math.abs(1 / d.z) : Infinity;
  let tx = d.x ? (d.x > 0 ? (x + 1 - o.x) : (o.x - x)) * dx : Infinity;
  let ty = d.y ? (d.y > 0 ? (y + 1 - o.y) : (o.y - y)) * dy : Infinity;
  let tz = d.z ? (d.z > 0 ? (z + 1 - o.z) : (o.z - z)) * dz : Infinity;
  let t = 0, f = [0, 0, 0];
  while (t <= max) {
    const b = getB(x, y, z); if (b && b !== 14 && b !== 89) return { x, y, z, nx: f[0], ny: f[1], nz: f[2], t };
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += dx; f = [-sx, 0, 0]; }
    else if (ty < tz) { y += sy; t = ty; ty += dy; f = [0, -sy, 0]; }
    else { z += sz; t = tz; tz += dz; f = [0, 0, -sz]; }
  }
  return null;
}

/* ---------------- Physics (with swimming) ---------------- */
function collides(px, py, pz, w, h) {
  const e = 1e-4;
  for (let y = Math.floor(py); y <= Math.floor(py + h - e); y++)
    for (let z = Math.floor(pz - w / 2); z <= Math.floor(pz + w / 2 - e); z++)
      for (let x = Math.floor(px - w / 2); x <= Math.floor(px + w / 2 - e); x++)
        if (solid(x, y, z)) { const h = HGT[getB(x, y, z)]; if (h && y === Math.floor(py) && py >= y + h - 1e-4) continue; return true; }
  return false;
}
function landY(px, py, pz, w) {
  const y = Math.floor(py); let top = 0;
  for (let z = Math.floor(pz - w / 2); z <= Math.floor(pz + w / 2 - 1e-4); z++) for (let x = Math.floor(px - w / 2); x <= Math.floor(px + w / 2 - 1e-4); x++) if (solid(x, y, z)) top = Math.max(top, HGT[getB(x, y, z)] || 1);
  return y + (top || 1);
}
function moveBody(b, dt, grav = true) {
  const w = b.w || 0.6, h = b.h || 1.8;
  b.inWater = waterAt(b.pos.x, b.pos.y + 0.4, b.pos.z);
  if (grav) {
    if (b.inWater) { b.vel.y -= 8 * dt; b.vel.y *= Math.max(0, 1 - 3 * dt); if (b.vel.y < -4) b.vel.y = -4; if (b.float && b.vel.y < 1.6) b.vel.y = 1.6; }
    else { b.vel.y -= 26 * (b.gmul || 1) * dt; if (b.vel.y < -50) b.vel.y = -50; }
  }
  b.hitH = false;
  const nx = b.pos.x + b.vel.x * dt; if (collides(nx, b.pos.y, b.pos.z, w, h)) { b.vel.x = 0; b.hitH = true; } else b.pos.x = nx;
  const nz = b.pos.z + b.vel.z * dt; if (collides(b.pos.x, b.pos.y, nz, w, h)) { b.vel.z = 0; b.hitH = true; } else b.pos.z = nz;
  const ny = b.pos.y + b.vel.y * dt;
  if (collides(b.pos.x, ny, b.pos.z, w, h)) {
    if (b.vel.y < 0) { b.onGround = true; b.landV = b.vel.y; b.pos.y = landY(b.pos.x, ny, b.pos.z, w); }
    b.vel.y = 0;
  } else { b.pos.y = ny; b.onGround = false; }
}

/* ---------------- Character builder (skins) ---------------- */
const RAINBOW = ['#ff3b3b', '#ff9a3b', '#ffe53b', '#4cdc4c', '#3b9aff', '#a34cff'];
function buildCharacter(s) {
  const g = new THREE.Group(), L = {};
  const has = k => s.extras && s.extras.includes(k);
  const mat = (c, glow) => glow ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c });
  const box = (w, h, d, c, x, y, z, parent = g, glow = false) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, glow)); m.position.set(x, y, z); parent.add(m); return m; };
  const rnd = rng(7);
  const head = new THREE.Group(); head.position.set(0, 1.75, 0); g.add(head);
  box(.5, .5, .5, s.head, 0, 0, 0, head);
  if (has('jack')) {
    [-1, 1].forEach(sx => box(.1, .1, .02, s.glow, sx * .12, .06, -.255, head, true));
    box(.32, .07, .02, s.glow, 0, -.1, -.255, head, true); box(.06, .09, .02, s.head, 0, -.1, -.256, head);
  } else if (has('visor')) box(.52, .13, .1, s.glow, 0, .04, -.2, head, true);
  else [-1, 1].forEach(sx => {
    if (has('glowEyes')) box(.1, .08, .02, s.glow, sx * .12, .04, -.255, head, true);
    else { const big = has('bigEyes'); box(big ? .17 : .12, big ? .12 : .08, .02, '#fff', sx * .12, .04, -.255, head); box(big ? .09 : .06, big ? .12 : .08, .02, s.iris || '#2a3a8a', sx * .1, .04, -.262, head); if (big) box(.04, .1, .02, '#101018', sx * .1, .04, -.266, head); }
  });
  if (s.hair) { box(.54, .12, .54, s.hair, 0, .27, 0, head); box(.54, .45, .1, s.hair, 0, -.02, .22, head); box(.54, .1, .1, s.hair, 0, .2, -.22, head); }
  if (has('hairlong')) box(.54, .9, .1, s.hair, 0, -.3, .22, head);
  if (has('rainbowHair')) { RAINBOW.forEach((c, i) => box(.09, .8, .08, c, -.225 + i * .09, -.15, .24, head)); RAINBOW.forEach((c, i) => box(.09, .1, .56, c, -.225 + i * .09, .27, 0, head)); }
  if (s.helm) { box(.57, .2, .57, s.helm, 0, .2, 0, head); box(.1, .3, .59, s.helm, 0, .26, 0, head); }
  if (has('plume')) box(.08, .22, .5, s.accent, 0, .46, .05, head);
  if (has('crest')) { [-1, 1].forEach(sx => { const c = box(.06, .34, .06, s.accent, sx * .13, .5, -.12, head); c.rotation.z = -sx * .5; }); box(.58, .07, .06, s.accent, 0, .12, -.28, head); }
  if (has('horns')) [-1, 1].forEach(sx => {
    const h1 = box(.1, .28, .1, s.accent, sx * .2, .34, 0, head); h1.rotation.z = -sx * .35;
    const h2 = box(.08, .2, .08, s.accent, sx * .3, .52, 0, head); h2.rotation.z = -sx * .7;
  });
  if (has('crown')) for (let i = -2; i <= 2; i++) [-.2, .2].forEach(z => box(.07, i % 2 ? .12 : .22, .07, s.accent, i * .1, .31, z, head, true));
  if (has('unihorn')) { const c = new THREE.Mesh(new THREE.ConeGeometry(.07, .38, 6), mat(s.glow, true)); c.position.set(0, .42, -.18); c.rotation.x = -.4; head.add(c); }
  if (has('antenna')) { box(.04, .22, .04, s.glow, .18, .36, .1, head, true); box(.09, .09, .09, s.glow, .18, .5, .1, head, true); }
  if (has('headdress')) {
    box(.55, .1, .55, s.accent, 0, .22, 0, head, true);
    [-1, 1].forEach(sx => { box(.12, .58, .36, s.accent, sx * .31, -.08, .02, head); [.15, 0, -.15, -.3].forEach(y => box(.125, .06, .37, s.stripe, sx * .31, y, .02, head)); });
    box(.06, .16, .06, s.glow, 0, .32, -.25, head, true);
  }
  if (has('hat')) { box(.78, .05, .78, '#1b1b22', 0, .27, 0, head); const cone = new THREE.Mesh(new THREE.ConeGeometry(.26, .6, 8), mat('#1b1b22')); cone.position.y = .6; head.add(cone); box(.46, .09, .46, s.accent, 0, .34, 0, head); }
  if (has('dome')) { head.add(new THREE.Mesh(new THREE.SphereGeometry(.44, 12, 10), new THREE.MeshBasicMaterial({ color: '#9fdcff', transparent: true, opacity: .32, depthWrite: false }))); box(.6, .1, .6, s.accent, 0, -.29, 0, head); }
  if (has('eyepatch')) { box(.14, .12, .02, '#111', -.12, .04, -.262, head); box(.54, .03, .02, '#111', 0, .1, -.258, head); }
  if (has('pirate')) { box(.82, .06, .62, '#16161c', 0, .28, 0, head); box(.6, .22, .54, '#16161c', 0, .4, 0, head); box(.12, .12, .02, '#fff', 0, .42, -.28, head); }
  if (has('fangs')) [-1, 1].forEach(sx => box(.04, .08, .02, '#fff', sx * .08, -.13, -.262, head));
  if (has('halo')) { const hl = new THREE.Mesh(new THREE.TorusGeometry(.26, .035, 8, 24), mat(s.glow, true)); hl.rotation.x = Math.PI / 2; hl.position.set(0, .55, 0); head.add(hl); }
  if (has('catears')) [-1, 1].forEach(sx => { box(.14, .2, .1, s.hair, sx * .17, .35, 0, head); box(.07, .12, .05, '#ffb3d1', sx * .17, .34, -.03, head); });
  if (has('wiz')) { box(.8, .05, .8, '#2a1f6a', 0, .27, 0, head); const c = new THREE.Mesh(new THREE.ConeGeometry(.3, .9, 8), mat('#3a2a8a')); c.position.set(0, .74, 0); c.rotation.z = .1; head.add(c); box(.5, .07, .5, s.glow, 0, .34, 0, head, true); }
  if (has('beard')) box(.44, .32, .06, '#eeeeee', 0, -.2, -.26, head);
  box(.5, .75, .25, s.torso, 0, 1.125, 0);
  if (has('hoodie')) { box(.3, .14, .02, shadeHex(s.torso, .82), 0, .93, -.135); [-1, 1].forEach(sx => box(.04, .14, .02, '#8a2a2a', sx * .07, 1.34, -.135)); box(.42, .16, .12, shadeHex(s.torso, .9), 0, 1.47, .15); box(.52, .06, .27, shadeHex(s.torso, .8), 0, .77, 0); }
  if (has('stripes')) { [-1, 1].forEach(sx => box(.06, .7, .02, s.glow, sx * .13, 1.125, -.135, g, true)); box(.4, .05, .02, s.glow, 0, .86, -.135, g, true); }
  if (has('armor')) { box(.56, .42, .3, s.accent, 0, 1.25, 0); box(.54, .1, .28, '#222', 0, .84, 0); box(.14, .14, .02, s.glow, 0, 1.3, -.16, g, true); }
  if (has('gearchest')) { box(.22, .22, .02, s.glow, 0, 1.2, -.135, g, true); box(.34, .05, .02, s.accent, 0, .95, -.135); }
  if (has('backpack')) { box(.42, .55, .2, '#cfcfd8', 0, 1.15, .27); box(.1, .1, .02, s.glow, 0, 1.3, .375, g, true); }
  if (has('rainbow')) RAINBOW.forEach((c, i) => box(.52, .12, .02, c, 0, 1.45 - i * .12, -.135));
  if (has('cracks')) for (let i = 0; i < 9; i++) box(.04 + rnd() * .05, .1 + rnd() * .16, .02, s.glow, (rnd() - .5) * .4, .8 + rnd() * .6, -.135, g, true);
  if (has('collar')) box(.64, .14, .36, s.collar || s.accent, 0, 1.47, 0);
  if (has('scarf')) { box(.58, .13, .32, s.accent, 0, 1.45, 0); box(.12, .55, .04, s.accent, .15, 1.2, .18); }
  if (has('cape')) { const c = box(.52, .98, .04, s.accent, 0, 1.0, .17); c.rotation.x = .08; box(.54, .04, .05, s.glow, 0, .52, .2, g, true); }
  if (has('tail')) for (let i = 0; i < 4; i++) { const tl = box(.1, .1, .22, s.hair, 0, .85 + i * .07, .2 + i * .18); tl.rotation.x = -.2 * i; }
  if (has('wings')) [-1, 1].forEach(sx => {
    const wg = new THREE.Group(); wg.position.set(sx * .2, 1.35, .17); wg.rotation.z = sx * .45; wg.rotation.y = sx * .35; g.add(wg);
    box(.95, .06, .4, s.accent, sx * .5, .1, 0, wg); box(.75, .06, .35, s.torso, sx * .42, -.08, .05, wg); box(.5, .06, .3, s.accent, sx * .32, -.24, .08, wg);
  });
  [-1, 1].forEach(sx => {
    const arm = new THREE.Group(); arm.position.set(sx * .375, 1.5, 0); g.add(arm);
    box(.25, .75, .25, s.arms, 0, -.375, 0, arm); box(.26, .2, .26, s.hand, 0, -.66, 0, arm);
    if (has('armor') || has('spikes')) box(.34, .12, .34, s.accent, 0, -.02, 0, arm, has('spikes'));
    if (has('spikes')) box(.1, .22, .1, s.glow, 0, .12, 0, arm, true);
    if (has('stripes')) box(.26, .05, .26, s.glow, 0, -.3, 0, arm, true);
    if (has('cracks')) for (let i = 0; i < 3; i++) box(.05, .12, .02, s.glow, (rnd() - .5) * .15, -.1 - rnd() * .45, -.13, arm, true);
    L[sx < 0 ? 'armL' : 'armR'] = arm;
    const leg = new THREE.Group(); leg.position.set(sx * .125, .75, 0); g.add(leg);
    box(.25, .75, .25, s.legs, 0, -.375, 0, leg); box(.27, .2, .29, s.boots || s.legs, 0, -.65, -.01, leg);
    if (has('stripes')) box(.26, .05, .26, s.glow, 0, -.35, 0, leg, true);
    if (has('cracks')) for (let i = 0; i < 3; i++) box(.05, .12, .02, s.glow, (rnd() - .5) * .15, -.1 - rnd() * .45, -.13, leg, true);
    L[sx < 0 ? 'legL' : 'legR'] = leg;
  });
  g.scale.setScalar(0.9); g.userData.limbs = L;
  return g;
}
function setFlash(g, on) { g.traverse(o => { if (o.material && o.material.emissive) o.material.emissive.setHex(on ? 0xff0000 : 0x000000); }); }
function animateLimbs(L, walk, speed, zombie) {
  const sw = Math.sin(walk) * 0.9 * Math.min(1, speed / 3);
  L.legL.rotation.x = sw; L.legR.rotation.x = -sw;
  if (zombie) L.armL.rotation.x = L.armR.rotation.x = -1.4 + Math.sin(walk * .5) * .1; else { L.armL.rotation.x = -sw; L.armR.rotation.x = sw; }
}
function label(text, ranks, col) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d'); g.textAlign = 'center'; const tag = rankText(ranks);
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 6, 512, 84);
  if (tag) {
    const k = topRank(ranks), ver = k !== 'verified' && ranks.includes('verified'); g.font = 'bold 28px sans-serif'; g.textAlign = 'left';
    const tw = g.measureText(RANKS[k].n).width, total = 30 + tw + (ver ? 34 : 0), x0 = 256 - total / 2;
    drawBadge(g, k, x0, 14, 3); g.fillStyle = rankColor(ranks); g.fillText(RANKS[k].n, x0 + 36, 40); if (ver) drawBadge(g, 'verified', x0 + 36 + tw + 6, 14, 3); g.textAlign = 'center';
  }
  g.font = 'bold 38px sans-serif'; g.fillStyle = col || '#fff'; g.fillText(text, 256, tag ? 80 : 62);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  s.scale.set(2.4, .45, 1); s.position.y = 2.5; return s;
}

/* ---------------- Animal & fish models ---------------- */
const MOBS = {
  cow: { hp: 10, speed: 1.5, w: .9, h: 1.4, r: .9, cy: .7, drops: [['rawbeef', 1, 2]] },
  pig: { hp: 10, speed: 1.5, w: .8, h: .9, r: .7, cy: .45, drops: [['rawpork', 1, 2]] },
  sheep: { hp: 8, speed: 1.5, w: .8, h: 1.2, r: .75, cy: .6, drops: [['rawmutton', 1, 2]] },
  chicken: { hp: 4, speed: 1.4, w: .4, h: .8, r: .4, cy: .4, drops: [['rawchicken', 1, 1], ['egg', 0, 2]] },
  salmon: { fish: 1, hp: 3, speed: 1.8, w: .4, h: .4, r: .5, cy: .2, drops: [['rawsalmon', 1, 1]] },
  tropical: { fish: 1, hp: 3, speed: 1.6, w: .3, h: .3, r: .4, cy: .15, drops: [['rawfish', 1, 1]] },
  rabbit: { hp: 4, speed: 2.2, w: .4, h: .5, r: .4, cy: .3, drops: [['rawchicken', 1, 1]] },
  deer: { hp: 12, speed: 1.8, w: .7, h: 1.9, r: .8, cy: 1.0, drops: [['rawbeef', 1, 2]] },
  fox: { hp: 8, speed: 2.0, w: .5, h: .8, r: .5, cy: .45, drops: [['rawpork', 0, 1]] },
  horse: { hp: 16, speed: 2.0, w: .9, h: 1.7, r: .9, cy: .95, drops: [['rawbeef', 1, 3]] },
  penguin: { hp: 6, speed: 1.2, w: .45, h: .95, r: .45, cy: .5, drops: [['rawfish', 1, 1]] },
  polarbear: { hp: 20, speed: 1.4, w: 1.0, h: 1.5, r: 1.0, cy: .85, drops: [['rawbeef', 2, 3], ['rawfish', 0, 1]] },
  frog: { hp: 3, speed: 1.4, w: .4, h: .35, r: .4, cy: .2, drops: [] },
  panda: { hp: 14, speed: 1.3, w: .9, h: 1.4, r: .9, cy: .75, drops: [['stick', 0, 2]] },
  cart: { hp: 99, speed: 0, w: .9, h: .7, r: .9, cy: .4, drops: [] },
  mdeer: { hp: 40, speed: 3.2, w: 1.1, h: 2.6, r: 1.3, cy: 1.4, drops: [] }
};
function buildMob(type) {
  const g = new THREE.Group(), L = { legs: [] };
  const box = (w, h, d, c, x, y, z, p) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); (p || g).add(m); return m; };
  const leg = (x, y, z, w, h, c) => { const p = new THREE.Group(); p.position.set(x, y, z); g.add(p); box(w, h, w, c, 0, -h / 2, 0, p); L.legs.push(p); };
  if (type === 'cow') {
    box(.9, .75, 1.3, '#f2f2f2', 0, 1, .05); box(.03, .35, .4, '#2b2b2b', .46, 1.1, .25); box(.03, .3, .35, '#2b2b2b', -.46, 1.0, -.2); box(.5, .03, .45, '#2b2b2b', .1, 1.38, .1);
    box(.62, .55, .55, '#f2f2f2', 0, 1.25, -.88); box(.4, .25, .1, '#e7b3a3', 0, 1.12, -1.18);
    [-1, 1].forEach(s => { box(.08, .08, .04, '#111', s * .2, 1.35, -1.16); box(.08, .2, .08, '#e8e0c8', s * .3, 1.6, -.82); });
    box(.3, .12, .25, '#e7b3a3', 0, .62, .35);
    [[-.28, -.5], [.28, -.5], [-.28, .6], [.28, .6]].forEach(p => leg(p[0], .62, p[1], .24, .62, '#e6e6e6'));
  } else if (type === 'pig') {
    box(.8, .65, 1.1, '#f4a6b0', 0, .7, .05); box(.56, .5, .5, '#f4a6b0', 0, .78, -.78); box(.3, .2, .1, '#e98c98', 0, .7, -1.06);
    [-1, 1].forEach(s => { box(.08, .08, .04, '#111', s * .16, .86, -1.04); box(.14, .14, .06, '#e98c98', s * .22, 1.06, -.7); });
    [[-.22, -.38], [.22, -.38], [-.22, .48], [.22, .48]].forEach(p => leg(p[0], .4, p[1], .22, .4, '#e98c98'));
  } else if (type === 'sheep') {
    box(.95, .8, 1.1, '#f5f5f0', 0, .95, .05); box(.45, .45, .5, '#d9c9b0', 0, 1.1, -.78); box(.5, .15, .5, '#f5f5f0', 0, 1.38, -.72);
    [-1, 1].forEach(s => box(.07, .07, .04, '#111', s * .13, 1.15, -1.04));
    [[-.25, -.4], [.25, -.4], [-.25, .5], [.25, .5]].forEach(p => leg(p[0], .55, p[1], .2, .55, '#5a4a3a'));
  } else if (type === 'chicken') {
    box(.4, .4, .55, '#fafafa', 0, .55, 0); box(.22, .3, .22, '#fafafa', 0, .88, -.28); box(.12, .08, .12, '#ff9a1a', 0, .84, -.42);
    box(.06, .1, .12, '#e02a2a', 0, 1.06, -.28); box(.05, .08, .05, '#e02a2a', 0, .76, -.4);
    [-1, 1].forEach(s => { box(.04, .05, .03, '#111', s * .09, .92, -.39); box(.05, .28, .4, '#e8e8e8', s * .22, .58, 0); });
    box(.3, .25, .08, '#e0e0e0', 0, .72, .3); leg(-.1, .35, 0, .06, .35, '#ff9a1a'); leg(.1, .35, 0, .06, .35, '#ff9a1a');
  } else if (type === 'salmon') {
    box(.3, .34, .95, '#e8765a', 0, .17, 0); box(.28, .12, .9, '#f6b6a0', 0, .06, 0); box(.26, .3, .25, '#cf5a42', 0, .17, -.55);
    [-1, 1].forEach(s => box(.04, .06, .06, '#111', s * .14, .22, -.6)); box(.04, .14, .3, '#cf5a42', 0, .4, 0);
    const tail = new THREE.Group(); tail.position.set(0, .17, .5); g.add(tail); box(.05, .4, .3, '#cf5a42', 0, 0, .14, tail); L.tail = tail;
  } else if (type === 'tropical') {
    box(.22, .3, .55, '#ff8a1f', 0, .15, 0); box(.24, .3, .08, '#ffffff', 0, .15, -.08); box(.24, .3, .06, '#ffffff', 0, .15, .12);
    box(.06, .16, .2, '#ff8a1f', 0, .36, 0); [-1, 1].forEach(s => box(.03, .05, .05, '#111', s * .12, .2, -.26));
    const tail = new THREE.Group(); tail.position.set(0, .15, .28); g.add(tail); box(.04, .26, .18, '#ffb347', 0, 0, .09, tail); L.tail = tail;
  } else if (type === 'rabbit') {
    box(.34, .3, .5, '#c9b79c', 0, .3, 0); box(.26, .26, .26, '#c9b79c', 0, .5, -.32); [-1, 1].forEach(s => { box(.07, .3, .06, '#c9b79c', s * .07, .78, -.3); box(.04, .04, .03, '#111', s * .08, .56, -.46); });
    box(.12, .12, .12, '#fff', 0, .36, .3); box(.08, .06, .04, '#e9a0a0', 0, .47, -.46);
    [[-.12, -.14, .1, .2], [.12, -.14, .1, .2], [-.12, .14, .12, .24], [.12, .14, .12, .24]].forEach(p => leg(p[0], p[3], p[1], p[2], p[3], '#b5a285'));
  } else if (type === 'deer') {
    box(.6, .6, 1.2, '#a8703a', 0, 1.25, .05); box(.5, .1, 1.0, '#f1e3c8', 0, .97, .05); box(.12, .18, .1, '#fff', 0, 1.45, .68);
    box(.26, .62, .28, '#a8703a', 0, 1.7, -.62); box(.3, .3, .45, '#b98048', 0, 2.05, -.85); box(.2, .18, .15, '#3a2a20', 0, 1.98, -1.12);
    [-1, 1].forEach(s => { box(.05, .05, .03, '#111', s * .14, 2.12, -1.08); box(.12, .06, .2, '#a8703a', s * .2, 2.22, -.78); box(.05, .42, .05, '#e8e0c8', s * .12, 2.42, -.8); box(.22, .05, .05, '#e8e0c8', s * .2, 2.52, -.8); box(.05, .22, .05, '#e8e0c8', s * .3, 2.64, -.8); });
    [[-.2, -.42], [.2, -.42], [-.2, .55], [.2, .55]].forEach(p => leg(p[0], .95, p[1], .14, .95, '#8a5a2c'));
  } else if (type === 'mdeer') {
    box(.7, .7, 1.3, '#1c1416', 0, 1.3, .05); [-.3, 0, .3].forEach(z => box(.74, .05, .05, '#d8d0b0', 0, 1.4, z)); box(.12, .22, .1, '#2a1c1e', 0, 1.55, .72);
    box(.3, .7, .3, '#1c1416', 0, 1.8, -.68); box(.34, .34, .5, '#2a1c1e', 0, 2.2, -.92); box(.22, .2, .2, '#e8e0c8', 0, 2.1, -1.22);
    [-1, 1].forEach(s => {
      box(.09, .09, .05, '#ff2a2a', s * .15, 2.3, -1.16); box(.12, .06, .2, '#1c1416', s * .22, 2.4, -.84);
      box(.07, .8, .07, '#d8d0b0', s * .14, 2.78, -.86); box(.34, .07, .07, '#d8d0b0', s * .3, 2.95, -.86); box(.07, .4, .07, '#d8d0b0', s * .46, 3.12, -.86); box(.3, .07, .07, '#d8d0b0', s * .3, 2.62, -.86); box(.07, .32, .07, '#d8d0b0', s * .46, 2.78, -.86);
    });
    [[-.22, -.46], [.22, -.46], [-.22, .6], [.22, .6]].forEach(p => leg(p[0], 1.0, p[1], .15, 1.0, '#120c0e'));
  } else if (type === 'fox') {
    box(.4, .34, .8, '#e0701e', 0, .5, 0); box(.3, .26, .34, '#e0701e', 0, .62, -.52); box(.14, .12, .16, '#fff', 0, .56, -.74); box(.05, .05, .04, '#111', 0, .6, -.82);
    [-1, 1].forEach(s => { box(.1, .16, .06, '#e0701e', s * .11, .84, -.5); box(.04, .04, .03, '#111', s * .1, .68, -.68); });
    box(.2, .2, .5, '#e0701e', 0, .52, .62); box(.2, .2, .18, '#fff', 0, .52, .96); box(.34, .14, .6, '#f4e4cc', 0, .36, 0);
    [[-.14, -.28], [.14, -.28], [-.14, .3], [.14, .3]].forEach(p => leg(p[0], .34, p[1], .1, .34, '#3a2a20'));
  } else if (type === 'horse') {
    box(.7, .75, 1.5, '#8a5a32', 0, 1.25, 0); box(.72, .08, .5, '#6a2a1a', 0, 1.66, 0); box(.3, .8, .35, '#8a5a32', 0, 1.8, -.75); box(.34, .4, .6, '#7a4a28', 0, 2.25, -1.0);
    box(.2, .2, .1, '#3a2418', 0, 2.2, -1.32); box(.1, .7, .12, '#2a1a10', 0, 1.9, -.55); box(.12, .6, .12, '#2a1a10', 0, 1.12, .82);
    [-1, 1].forEach(s => { box(.05, .05, .04, '#111', s * .18, 2.38, -1.06); box(.1, .18, .06, '#7a4a28', s * .12, 2.6, -.9); });
    [[-.22, -.6], [.22, -.6], [-.22, .6], [.22, .6]].forEach(p => leg(p[0], .9, p[1], .18, .9, '#6a4220'));
  } else if (type === 'penguin') {
    box(.45, .7, .35, '#1c1c24', 0, .55, 0); box(.36, .55, .04, '#f4f4f8', 0, .52, -.18); box(.32, .3, .3, '#1c1c24', 0, 1.1, 0);
    box(.12, .06, .14, '#ff9a1a', 0, 1.06, -.2); [-1, 1].forEach(s => { box(.04, .04, .03, '#fff', s * .09, 1.16, -.16); box(.06, .4, .2, '#1c1c24', s * .27, .6, 0); });
    leg(-.1, .12, 0, .13, .12, '#ff9a1a'); leg(.1, .12, 0, .13, .12, '#ff9a1a');
  } else if (type === 'polarbear') {
    box(1.0, .9, 1.6, '#f4f6fa', 0, 1.1, 0); box(.7, .6, .6, '#f4f6fa', 0, 1.3, -1.0); box(.35, .25, .3, '#e6eaf0', 0, 1.18, -1.4); box(.12, .08, .06, '#222', 0, 1.28, -1.56);
    [-1, 1].forEach(s => { box(.18, .18, .1, '#f4f6fa', s * .28, 1.7, -.9); box(.07, .07, .04, '#111', s * .2, 1.42, -1.3); });
    [[-.32, -.55], [.32, -.55], [-.32, .6], [.32, .6]].forEach(p => leg(p[0], .7, p[1], .32, .7, '#e8ecf2'));
  } else if (type === 'frog') {
    box(.5, .28, .55, '#3f9a3a', 0, .3, 0); box(.4, .12, .2, '#cfe8a0', 0, .2, -.14);
    [-1, 1].forEach(s => { box(.14, .14, .14, '#e8e84a', s * .16, .52, -.2); box(.06, .06, .04, '#111', s * .16, .54, -.28); });
    [[-.22, -.2], [.22, -.2], [-.22, .22], [.22, .22]].forEach(p => leg(p[0], .18, p[1], .12, .18, '#2f7a2c'));
  } else if (type === 'panda') {
    box(.9, .8, 1.3, '#f4f4f4', 0, 1.0, 0); box(.94, .5, .4, '#1a1a1a', 0, 1.1, -.4); box(.65, .55, .55, '#f4f4f4', 0, 1.3, -.85); box(.2, .14, .1, '#111', 0, 1.2, -1.14);
    [-1, 1].forEach(s => { box(.2, .2, .1, '#111', s * .26, 1.66, -.85); box(.16, .14, .04, '#111', s * .17, 1.36, -1.12); box(.04, .04, .03, '#fff', s * .17, 1.36, -1.14); });
    [[-.3, -.42], [.3, -.42], [-.3, .45], [.3, .45]].forEach(p => leg(p[0], .6, p[1], .3, .6, '#1a1a1a'));
  } else if (type === 'cart') {
    box(.9, .1, 1.2, '#7a7f88', 0, .28, 0); box(.78, .06, 1.08, '#2e3238', 0, .34, 0); [-1, 1].forEach(sx => { box(.08, .36, 1.2, '#8a8f98', sx * .45, .46, 0); box(.1, .2, .2, '#2a2a2e', sx * .45, .16, -.4); box(.1, .2, .2, '#2a2a2e', sx * .45, .16, .4); }); [-1, 1].forEach(sz => box(.9, .36, .08, '#8a8f98', 0, .46, sz * .6));
  }
  g.userData.limbs = L; return g;
}

/* ---------------- Particles, break cracks, first-person hand ---------------- */
const parts = [], pGeo = new THREE.BoxGeometry(1, 1, 1), pMats = {};
const pmat = c => pMats[c] || (pMats[c] = new THREE.MeshBasicMaterial({ color: c }));
function burst(x, y, z, col, n, sp, sz) {
  sp = sp || 3; sz = sz || .12;
  for (let i = 0; i < n; i++) {
    if (parts.length > 180) break;
    const m = new THREE.Mesh(pGeo, pmat(col)); m.scale.setScalar(sz * (.6 + Math.random() * .8));
    m.position.set(x + (Math.random() - .5) * .6, y + (Math.random() - .5) * .6, z + (Math.random() - .5) * .6); scene.add(m);
    parts.push({ m, v: new V3((Math.random() - .5) * sp, Math.random() * sp * .9 + 1, (Math.random() - .5) * sp), t: 0, life: .45 + Math.random() * .4 });
  }
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.t += dt; p.v.y -= 14 * dt; p.m.position.addScaledVector(p.v, dt);
    if (p.t > p.life) { scene.remove(p.m); parts.splice(i, 1); } else if (p.t > p.life * .65) p.m.scale.multiplyScalar(Math.max(0, 1 - 5 * dt));
  }
}
const crackTex = [];
(function () {
  const r = rng(5), segs = []; for (let i = 0; i < 44; i++) { const a = r() * 6.283, l = 6 + r() * 20, x = 32 + (r() - .5) * 40, y = 32 + (r() - .5) * 40; segs.push([x, y, x + Math.cos(a) * l, y + Math.sin(a) * l]); }
  for (let s = 0; s < 10; s++) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 2; g.beginPath();
    for (let i = 0; i < (s + 1) * 4; i++) { const q = segs[i]; g.moveTo(q[0], q[1]); g.lineTo(q[2], q[3]); } g.stroke();
    const tx = new THREE.CanvasTexture(c); tx.magFilter = THREE.NearestFilter; crackTex.push(tx);
  }
})();
const crack = new THREE.Mesh(new THREE.BoxGeometry(1.012, 1.012, 1.012), new THREE.MeshBasicMaterial({ map: crackTex[0], transparent: true, depthWrite: false }));
crack.visible = false; scene.add(crack);
/* ---- first-person hands: an arm that really holds the block / item (pixel-art textured) ---- */
const handSkinMat = new THREE.MeshLambertMaterial({ color: 0xc68b59 }), handSleeveMat = new THREE.MeshLambertMaterial({ color: 0x2e9bd6 });
function makeArm() {
  const g = new THREE.Group(), arm = new THREE.Mesh(new THREE.BoxGeometry(.13, .13, .42), handSleeveMat), fist = new THREE.Mesh(new THREE.BoxGeometry(.14, .14, .14), handSkinMat);
  arm.position.set(0, 0, .12); fist.position.set(0, 0, -.12); g.add(arm, fist); return g;
}
const hand = makeArm(), hand2 = makeArm(), itemHold = new THREE.Group();
itemHold.position.set(0, .03, -.2); hand.add(itemHold); hand.position.set(.34, -.3, -.45); hand.rotation.x = .3;
hand2.position.set(-.34, -.7, -.45); hand2.visible = false; camera.add(hand, hand2);
function setHandSkin() { const sk = getSkin(save.skin); handSkinMat.color.set(sk.hand); handSleeveMat.color.set(sk.arms || sk.torso || sk.hand); }
const heldTex = {};
function pxTex(cv) { const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; }
function blockFaceTex(id, face) {
  const key = id + face; if (heldTex[key]) return heldTex[key];
  const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d');
  for (let tv = 0; tv < 8; tv++) for (let tu = 0; tu < 8; tu++) { x.fillStyle = blockTexel(id, face, tu, tv); x.fillRect(tu, tv, 1, 1); }
  return heldTex[key] = pxTex(c);
}
const itemTexOf = k => heldTex['i' + k] || (heldTex['i' + k] = pxTex(iconCv(k)));
const grey = m => { const v = Math.round(clamp(m, 0, 1) * 255); return (v << 16) | (v << 8) | v; };
let heldShown;
function setHeld(k) {
  if (k === heldShown) return; heldShown = k;
  while (itemHold.children.length) itemHold.remove(itemHold.children[0]);
  itemHold.rotation.set(0, 0, 0); itemHold.position.set(0, .03, -.2); itemHold.scale.set(1, 1, 1);
  if (k == null) return;
  if (typeof k === 'number' && !(k >= 30 && k <= 35)) {
    const hh = HGT[k] || 1, mat = (face, m) => new THREE.MeshBasicMaterial({ map: blockFaceTex(face === 'bottom' ? (k === 1 || k === 17 || k === 23 ? 2 : k) : k, face === 'side' ? 'side' : 'top'), color: grey(m) });
    const cube = new THREE.Mesh(new THREE.BoxGeometry(.3, .3 * hh, .3), [mat('side', .78), mat('side', .6), mat('top', 1), mat('bottom', .5), mat('side', .9), mat('side', .7)]);
    cube.position.set(0, .12 - (1 - hh) * .1, -.02); cube.rotation.set(.12, .75, 0); itemHold.add(cube); return;
  }
  const it = typeof k === 'string' ? ITEMS[k] : null, plane = new THREE.Mesh(new THREE.PlaneGeometry(.5, .5), new THREE.MeshBasicMaterial({ map: itemTexOf(k), transparent: true, alphaTest: .35, side: THREE.DoubleSide }));
  if (it && it.rate) { plane.rotation.y = Math.PI / 2; plane.position.set(0, .13, -.08); itemHold.scale.set(1.1, 1.1, 1.1); }
  else if (it && (it.sword || it.spd)) { plane.rotation.set(-.35, -.45, -.1); plane.position.set(.02, .2, -.04); itemHold.scale.set(1.15, 1.15, 1.15); }
  else if (it && (it.boat)) { plane.rotation.set(-.2, -.5, 0); plane.position.set(0, .16, -.05); }
  else { plane.rotation.set(-.15, -.4, 0); plane.position.set(0, .15, -.05); }
  itemHold.add(plane);
}
const handAnim = { eat: 0, eatMax: 1, l: 0, crumb: 0 };
function startUseAnim(dur) { handAnim.eat = handAnim.eatMax = dur || .9; handAnim.crumb = 0; }
function updateHand(dt, hs, sprint) {
  const k = G.hot[G.slot]; setHeld(k == null ? null : k);
  const it = typeof k === 'string' ? ITEMS[k] : null, gun = it && it.rate;
  let x = .34, y = -.3, z = -.45, rx = .3, ry = 0, rz = 0;
  const moving = P.onGround && hs > 1.2 && !P.inWater && !P.flying, run = moving && sprint && hs > 4.6, ph = P.walk, amp = moving ? Math.min(1, hs / 4.4) : 0;
  y += Math.sin(G.time * 1.7) * .004;
  if (moving) {
    x += Math.sin(ph * .5) * .018 * amp; y += (Math.abs(Math.cos(ph * .5)) - .5) * .045 * amp;
    if (run) { rx += Math.sin(ph) * .3; z += Math.cos(ph) * .07; y -= .02; rz += Math.sin(ph * .5) * .1; x -= .03; }
  }
  const sw = Math.max(0, P.swing);
  if (gun) { z += sw * .12; rx += sw * .3; y += sw * .02; } else { x -= sw * .12; y += Math.sin(sw * 3.14) * .08; z -= sw * .18; rx -= sw * 1.1; }
  let env = 0;
  if (handAnim.eat > 0) {
    handAnim.eat = Math.max(0, handAnim.eat - dt); const pr = 1 - handAnim.eat / handAnim.eatMax; env = Math.min(1, Math.sin(pr * Math.PI) * 2);
    x += (.1 - x) * env; y += (-.1 - y) * env; z += (-.34 - z) * env; rx += (1.15 - rx) * env; rz += (-.2 - rz) * env;
    y += env * Math.sin(pr * 40) * .02; rx += env * Math.sin(pr * 40) * .08;
    handAnim.crumb -= dt;
    if (handAnim.crumb <= 0 && env > .6) { handAnim.crumb = .13; const d = lookDir(); burst(camera.position.x + d.x * .55, camera.position.y + d.y * .55 - .2, camera.position.z + d.z * .55, '#d9a24f', 2, 1.4, .05); }
  }
  hand.position.set(x, y, z); hand.rotation.set(rx, ry, rz);
  const want = run || env > 0 ? 1 : 0; handAnim.l += (want - handAnim.l) * Math.min(1, dt * 9);
  hand2.visible = hand.visible && handAnim.l > .03;
  if (hand2.visible) {
    const l = handAnim.l;
    if (env > 0) hand2.position.set(-.1 * env - .34 * (1 - env), -.7 + (.42 + 0 * env) * l - .02 * env, -.45 + .1 * env), hand2.rotation.set(.3 + .85 * env, 0, .2 * env);
    else hand2.position.set(-.34 + .0, -.7 + .4 * l + Math.cos(ph) * .03, -.45 - Math.sin(ph + Math.PI) * .07), hand2.rotation.set(.3 + Math.sin(ph + Math.PI) * .3, 0, -Math.sin(ph * .5) * .1);
  }
}
const corpses = [];
function updateCorpses(dt) {
  for (let i = corpses.length - 1; i >= 0; i--) {
    const c = corpses[i]; c.t += dt; const k = Math.min(1, c.t / .5);
    c.g.rotation.z = k * 1.5; c.g.position.y = c.y - k * .25;
    if (c.t > .55) c.g.scale.setScalar(c.sx * Math.max(0, 1 - (c.t - .55) / .3));
    if (c.t > .85) { burst(c.g.position.x, c.g.position.y + .5, c.g.position.z, '#dcdcdc', 14, 3.5, .16); scene.remove(c.g); corpses.splice(i, 1); }
  }
}

/* ---------------- Game state ---------------- */
const G = {
  state: 'menu', mode: 'survival', selMode: 'survival', fixed: false, build: true, tools: false, paused: false, locked: false, invOpen: false, furnOpen: false, under: false, freeze: false,
  time: 0, slot: 0, third: false, earned: 0, finite: true, inv: {}, hot: Array(9).fill(null), atkCd: 0, placeCd: 0, mine: null, fuel: 0,
  blueBed: true, redBed: true, respawn: [], spawnCd: 0, spawnT: 0, timer: 0, infTick: 0, kills: 0, label: '', won: false, respawnT: 0, spawn: new V3(),
  infoT: 0, unT: 2, skyA: 1.2, dayFixed: 1, bedRed: null, next: 'survival', multi: false, lobby: null, hs: null, ob: null, pk: null, D: null, mapName: '', infMap: 'random'
};
const P = { pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, onGround: false, hp: 20, food: 20, flying: false, landV: 0, dead: false, hurtCd: 0, walk: 0, inWater: false, hitH: false, swing: 0, stepD: 0 };
const keys = {}, mouse = { left: false, right: false }, joy = { x: 0, y: 0, sprint: false };
const ents = [];
let playerModel = null, menuC = { x: 0, y: 30, z: 0 };
const DAY_LEN = 300;
const selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000 }));
selBox.visible = false; scene.add(selBox);
const noDmg = () => ['creative', 'peaceful', 'parkour', 'lobby', 'hideseek'].includes(G.mode);
const setBig = s => { $('#big').textContent = s; };

/* ---------------- Toast / HUD ---------------- */
let toastTimer = 0, itT = 0;
function toast(msg, ms = 2200) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms); }
function uiBar(v, base) { let h = ''; for (let i = 0; i < 10; i++) { const r = v - i * 2; h += `<img class="hi" alt="" src="${iconUrl(r >= 2 ? base : r === 1 ? base + '_h' : base + '_0')}">`; } return h; }
function flashItem() { const k = G.hot[G.slot], el = $('#itemName'); el.textContent = k == null ? '' : itemName(k); el.classList.add('show'); clearTimeout(itT); itT = setTimeout(() => el.classList.remove('show'), 1200); }
const hotbar = $('#hotbar');
hotbar.addEventListener('pointerdown', e => { const s = e.target.closest('.slot'); if (s && G.state === 'playing' && !G.paused) { e.preventDefault(); G.slot = +s.dataset.i; refreshHotbar(); flashItem(); } });
function refreshHotbar() {
  hotbar.innerHTML = G.hot.map((k, i) => {
    const cnt = k == null ? '' : (G.finite ? (G.inv[k] || 0) : '∞');
    const inner = k == null ? '' : iconHtml(k);
    return `<div class="slot ${i === G.slot ? 'sel' : ''}" data-i="${i}">${inner}<em>${i + 1}</em><span>${cnt}</span></div>`;
  }).join('');
}
const BIOME_NAMES = { plains: '🌿 Plains', desert: '🏜️ Desert', snow: '❄️ Snowy Tundra', jungle: '🌴 Jungle' };
function refreshHud() {
  const m = G.mode, mi = modeInfo(m), alive = ents.filter(e => !e.dead && (e.kind === 'zombie' || (e.kind === 'bot' && !e.ally)));
  let txt = G.cg ? '🎮 ' + G.cg.name : mi.icon + ' ' + mi.name;
  if (!G.fixed) { const Tn = terrain(Math.floor(P.pos.x), Math.floor(P.pos.z)); txt += ' • ' + (Tn.h < SEA - 1 ? '🌊 Ocean' : BIOME_NAMES[Tn.biome]); }
  if (m === 'survival') txt += ` • ${G.label} • Kills ${G.kills}`;
  if (m === 'infection') txt += ` • ${G.mapName} • Survive ${Math.max(0, Math.ceil(G.timer))}s • Infected ${alive.length}`;
  if (m === 'skywars') txt += G.sw ? ` • ${G.mapName || 'Online match'} • Kills ${G.kills}` : ' • Practice island';
  if (m === 'bedwars') txt += (G.bwSize > 1 ? (G.bwSize === 2 ? ' Duos' : ' Trios') : '') + ` • Your bed ${G.redBed ? '✅' : '❌'} • Enemy bed ${G.blueBed ? '✅' : '❌'}`;
  if (m === 'creative' && !IS_TOUCH) txt += ' • Double-tap Space to fly';
  if (m === 'lobby') txt += ` • 👥 ${G.lobby.players}/12 • ${modeInfo(G.next).icon} ${modeInfo(G.next).name} starts in ${Math.max(0, Math.ceil(G.lobby.t))}s`;
  if (m === 'parkour') txt += ` • Stage ${G.pk.stage}/14 • ⏱ ${fmt(G.pk.t)} • 💀 ${G.pk.deaths}`;
  if (m === 'nights' && NT.on) txt += ` • Night ${Math.min(NT.night, NT_GOAL)}/${NT_GOAL} • Kids ${NT.rescued}/4`;
  if (m === 'oneblock') txt += ` • ${obPhase(G.ob.n).n} • Blocks ${G.ob.n}/${OB_WIN}`;
  if (m === 'hideseek') { const S = G.hs; txt += ` • You: ${S.role === 'hider' ? '🙈 Hider' : '🔦 Seeker'} • ${S.phase === 'hide' ? 'Hiding' : 'Seeking'} ${Math.max(0, Math.ceil(S.t))}s • Found ${S.found}/${S.total}`; }
  if (m === 'war' && !G.practice) txt += ` • Kills ${G.kills}`;
  if (G.cg) txt += cgHud();
  if (mpIn() && m !== 'war') txt += ` • Online: ${MP.others.size + 1}`;
  $('#info').textContent = txt; warHud();
  const pl = $('#plist');
  if (m === 'war' && G.war) {
    const rows = G.war.players.slice().sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    pl.innerHTML = '<div class="ph">🔫 Scoreboard (kills / deaths)</div>' + rows.map(p => `<div style="color:${teamCol(p.team)}">${esc(p.name)} <small>${p.kills}/${p.deaths}</small></div>`).join('');
    pl.classList.remove('hidden');
  } else if (mpIn()) {
    pl.innerHTML = '<div class="ph">👥 Players</div>' + [nameHtml(save.name, myRanks) + ' <small>(you)</small>', ...[...MP.others.values()].slice(0, 11).map(o => nameHtml(o.name, o.ranks))].map(x => `<div>${x}</div>`).join('');
    pl.classList.remove('hidden');
  } else pl.classList.add('hidden');
  const hh = noDmg() ? '' : uiBar(Math.ceil(P.hp), 'ui_heart'), ff = m === 'survival' ? uiBar(Math.ceil(P.food), 'ui_food') : '';
  if (hh !== G._hh) { G._hh = hh; $('#hearts').innerHTML = hh; } if (ff !== G._ff) { G._ff = ff; $('#food').innerHTML = ff; }
  $('#hudCoins').textContent = save.coins + G.earned;
  $('#bFly').classList.toggle('hidden', m !== 'creative');
}

/* ---------------- Inventory, crafting, furnace ---------------- */
function giveItem(k, n = 1) {
  if (!G.finite || n <= 0) return;
  G.inv[k] = (G.inv[k] || 0) + n;
  if (!G.hot.includes(k)) { const i = G.hot.indexOf(null); if (i >= 0) G.hot[i] = k; }
  refreshHotbar();
}
function takeItem(k, n = 1) {
  if (!G.finite) return;
  G.inv[k] = Math.max(0, (G.inv[k] || 0) - n);
  if (!G.inv[k]) G.hot = G.hot.map(h => h === k ? null : h);
  refreshHotbar();
}
function pickup(k, n) { if (!G.finite || n <= 0) return; giveItem(k, n); sfx('pop'); toast(`+${n} ${typeof k === 'number' ? '' : ITEMS[k].i} ${itemName(k)}`, 900); }
function pickTier() { let t = 0; PICKS.forEach(k => { if ((G.inv[k] || 0) > 0) t = Math.max(t, ITEMS[k].tier); }); return t; }
function pickSpeed() { let s = 1; PICKS.forEach(k => { if ((G.inv[k] || 0) > 0) s = Math.max(s, ITEMS[k].spd); }); return s; }
function renderInv() {
  const creative = !G.finite, list = (creative ? [...PLACEABLE, ...Object.keys(ITEMS)] : [...PLACEABLE, ...Object.keys(ITEMS)].filter(k => (G.inv[k] || 0) > 0));
  $('#invGrid').innerHTML = list.length ? list.map(k => `<div class="inv-item" data-k="${k}"><div class="ico">${iconHtml(k)}</div><b>${itemName(k)}</b><small>${creative ? '∞' : G.inv[k]}</small></div>`).join('') : '<p class="hint">Your inventory is empty — break some blocks and hunt animals!</p>';
  $$('.inv-item').forEach(el => el.onclick = () => { G.hot[G.slot] = normKey(el.dataset.k); refreshHotbar(); flashItem(); });
  $('#craftTitle').classList.toggle('hidden', creative);
  $('#craftList').innerHTML = creative ? '' : RECIPES.map((r, i) => {
    const need = Object.entries(r.need).map(([k, v]) => `${v}× ${itemName(normKey(k))}`).join(', ');
    const ok = Object.entries(r.need).every(([k, v]) => (G.inv[k] || 0) >= v);
    return `<div class="craft"><div class="ico">${iconHtml(r.out)}</div><div class="info"><b>${r.n}× ${itemName(r.out)}</b><br><small>${need}</small></div><button class="btn" data-r="${i}" ${ok ? '' : 'disabled'}>Craft</button></div>`;
  }).join('');
  $$('.craft .btn').forEach(b => b.onclick = () => {
    const r = RECIPES[+b.dataset.r]; if (!Object.entries(r.need).every(([k, v]) => (G.inv[k] || 0) >= v)) return;
    Object.entries(r.need).forEach(([k, v]) => takeItem(normKey(k), v)); giveItem(r.out, r.n); sfx('pop'); renderInv();
  });
}
function closeAllPanels() { G.invOpen = false; G.furnOpen = false; G.chestOpen = false; G.chatOpen = false; hide('#inv'); hide('#furn'); hide('#chest'); hide('#chatbox'); cook = null; }
function toggleInv(on) {
  if (G.state !== 'playing') return;
  const open = on === undefined ? !G.invOpen : on; if (open === G.invOpen) return;
  if (G.furnOpen || G.chestOpen) closeAllPanels();
  G.invOpen = open;
  if (open) { G.paused = true; mouse.left = mouse.right = false; if (!IS_TOUCH) document.exitPointerLock(); renderInv(); show('#inv'); }
  else { hide('#inv'); G.paused = false; if (!IS_TOUCH) canvas.requestPointerLock(); }
}
$('#invClose').onclick = () => toggleInv(false);
let cook = null;
function openFurnace() {
  if (G.state !== 'playing' || G.furnOpen) return;
  G.furnOpen = true; G.paused = true; mouse.left = mouse.right = false; if (!IS_TOUCH) document.exitPointerLock(); cook = null; renderFurn(); show('#furn');
}
function closeFurnace() { if (!G.furnOpen) return; G.furnOpen = false; cook = null; hide('#furn'); G.paused = false; if (!IS_TOUCH) canvas.requestPointerLock(); }
$('#furnClose').onclick = closeFurnace;
function renderFurn() {
  const cr = !G.finite;
  $('#fuelInfo').textContent = cr ? 'Creative mode already gives you every item — cooking is for Survival, Peaceful and One Block.' : `Fuel left: ${G.fuel} cooks  •  Coal = 8, Log = 2, Planks = 1 (used automatically)`;
  $('#cookList').innerHTML = cr ? '' : COOK.map((r, i) => {
    const n = G.inv[r.in] || 0;
    return `<div class="craft"><div class="ico">${iconHtml(r.in)}</div><div class="info"><b>${ITEMS[r.in].n} → ${ITEMS[r.out].n}</b><br><small>You have ${n} • ${r.t}s each</small></div><button class="btn" data-c="${i}" ${n && !cook ? '' : 'disabled'}>Cook</button><button class="btn" data-a="${i}" ${n > 1 && !cook ? '' : 'disabled'}>All</button></div>`;
  }).join('');
  $$('#cookList [data-c]').forEach(b => b.onclick = () => startCook(+b.dataset.c, false));
  $$('#cookList [data-a]').forEach(b => b.onclick = () => startCook(+b.dataset.a, true));
  $('#cookBar i').style.width = cook ? (cook.t / COOK[cook.r].t * 100) + '%' : '0%';
}
function startCook(i, all) { if (cook) return; const r = COOK[i], n = G.inv[r.in] || 0; if (!n) return; cook = { r: i, left: all ? n : 1, t: 0 }; renderFurn(); }
function useFuel() {
  if (G.fuel > 0) return true;
  if ((G.inv.coal || 0) > 0) { takeItem('coal'); G.fuel += 8; } else if ((G.inv[4] || 0) > 0) { takeItem(4); G.fuel += 2; } else if ((G.inv[7] || 0) > 0) { takeItem(7); G.fuel += 1; } else return false;
  return true;
}
function updateCook(dt) {
  if (!cook) return;
  const r = COOK[cook.r];
  if (!(G.inv[r.in] > 0)) { cook = null; renderFurn(); return; }
  if (!useFuel()) { toast('🔥 Out of fuel! Add coal, logs or planks.', 1800); cook = null; renderFurn(); return; }
  cook.t += dt; $('#cookBar i').style.width = (cook.t / r.t * 100) + '%';
  if (cook.t >= r.t) {
    takeItem(r.in); giveItem(r.out, 1); G.fuel--; cook.left--; cook.t = 0; sfx('cook'); toast(`${ITEMS[r.out].i} ${ITEMS[r.out].n} ready!`, 900);
    if (cook.left <= 0 || !(G.inv[r.in] > 0)) cook = null; renderFurn();
  }
}

/* ---------------- Chests (storage) ---------------- */
let G_chestAll = false;
function openChest(h) {
  if (G.state !== 'playing' || G.chestOpen) return;
  if (!G.finite) { toast('📦 Chests store items in Survival, Peaceful and One Block (Creative already has everything).', 2800); return; }
  G.chestOpen = true; G.chestKey = h.x + ',' + h.y + ',' + h.z; G.chestB = getB(h.x, h.y, h.z); G.chests[G.chestKey] ||= (h.y < 12 && !G.fixed ? rollLoot(Math.random, [0, .3, .7]) : {});
  G.paused = true; mouse.left = mouse.right = false; if (!IS_TOUCH) document.exitPointerLock(); renderChest(); show('#chest'); sfx('place');
}
function closeChest() { if (!G.chestOpen) return; G.chestOpen = false; hide('#chest'); G.paused = false; if (!IS_TOUCH) canvas.requestPointerLock(); }
function renderChest() {
  const st = G.chests[G.chestKey] || (G.chests[G.chestKey] = {}), cap = CHEST_CAP[G.chestB] || 9;
  $('#chestTitle').textContent = `${BNAMES[G.chestB] || 'Chest'} (${Object.keys(st).length}/${cap})`;
  $('#chestAll').textContent = G_chestAll ? 'Move: whole stack' : 'Move: 1 item';
  const cell = (k, n, side) => `<div class="inv-item" data-s="${side}" data-k="${k}"><div class="ico">${iconHtml(normKey(k))}</div><b>${itemName(normKey(k))}</b><small>${n}</small></div>`;
  $('#chestGrid').innerHTML = Object.entries(st).filter(([k, n]) => n > 0).map(([k, n]) => cell(k, n, 'c')).join('') || '<p class="hint">Empty. Click items below to store them.</p>';
  $('#chestInv').innerHTML = Object.entries(G.inv).filter(([k, n]) => n > 0).map(([k, n]) => cell(k, n, 'i')).join('') || '<p class="hint">Your inventory is empty.</p>';
  $$('#chest .inv-item').forEach(el => el.onclick = () => {
    const k = normKey(el.dataset.k), s = G.chests[G.chestKey];
    if (el.dataset.s === 'i') {
      const have = G.inv[k] || 0; if (!have) return; if (!(k in s) && Object.keys(s).length >= cap) { toast('📦 Chest is full', 1200); return; }
      const n = G_chestAll ? have : 1; takeItem(k, n); s[k] = (s[k] || 0) + n;
    } else { const have = s[k] || 0; if (!have) return; const n = G_chestAll ? have : 1; s[k] = have - n; if (s[k] <= 0) delete s[k]; giveItem(k, n); }
    sfx('pop'); renderChest();
  });
}
$('#chestClose').onclick = closeChest;
$('#chestAll').onclick = () => { G_chestAll = !G_chestAll; renderChest(); };

/* ---------------- Guns & Bloxen War ---------------- */
const tracers = [];
const warSpot = () => { const a = G.D.spawns[G.team === 'blue' ? 'blue' : 'red']; return a[Math.floor(Math.random() * a.length)]; };
function rayBox(o, d, mn, mx) {
  let t0 = 0, t1 = 1e9;
  for (const a of ['x', 'y', 'z']) { const inv = 1 / (d[a] || 1e-9); let ta = (mn[a] - o[a]) * inv, tb = (mx[a] - o[a]) * inv; if (ta > tb) { const q = ta; ta = tb; tb = q; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return null; }
  return t0;
}
const hitm = $('#hitm');
function hitMarker(head) { hitm.className = 'on' + (head ? ' head' : ''); clearTimeout(hitMarker.t); hitMarker.t = setTimeout(() => hitm.className = '', 140); }
function addTracer(from, to) {
  const len = from.distanceTo(to); if (len < .5) return;
  const m = new THREE.Mesh(new THREE.BoxGeometry(.03, .03, 1), new THREE.MeshBasicMaterial({ color: 0xfff0b0 }));
  m.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2); m.lookAt(to); m.scale.z = len; scene.add(m); tracers.push({ m, t: .07 });
}
function updateTracers(dt) { for (let i = tracers.length - 1; i >= 0; i--) { tracers[i].t -= dt; if (tracers[i].t <= 0) { scene.remove(tracers[i].m); tracers.splice(i, 1); } } }
function fireGun(k, gun, eye, dir) {
  const war = G.mode === 'war' && !G.practice, W = G.war, swp = !!(G.sw && G.sw.stage === 'game' && !P.dead);
  if (G.sw && !swp) { G.gunCd = .25; return; }
  if (war && (!W || W.phase !== 'play' || P.dead)) { G.gunCd = .25; if (W && W.phase !== 'play' && !G.noShotMsg) { G.noShotMsg = true; toast('🔫 Guns unlock when the match starts', 1500); setTimeout(() => G.noShotMsg = false, 2500); } return; }
  G.gunCd = gun.rate; P.swing = 1; G.shotSeq = (G.shotSeq || 0) + 1; sfx('gun_' + k);
  const side = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)), start = new V3(eye.x + dir.x * .7 + side.x * .22, eye.y - .18 + dir.y * .7, eye.z + dir.z * .7 + side.z * .22);
  burst(start.x, start.y, start.z, '#ffd23a', 4, 2, .08);
  P.pitch = clamp(P.pitch + (gun.rate > .5 ? .04 : .012), -1.55, 1.55);
  const hits = new Map();
  for (let p = 0; p < gun.pel; p++) {
    const d = new V3(dir.x + (Math.random() - .5) * 2 * gun.spread, dir.y + (Math.random() - .5) * 2 * gun.spread, dir.z + (Math.random() - .5) * 2 * gun.spread).normalize();
    const wh = raycast(eye, d, gun.range); let tmax = wh ? wh.t : gun.range, kind = wh ? 'block' : null, who = null, head = false;
    if (war || swp) MP.others.forEach((o, id) => {
      if (!o.group.visible || o.dead || (o.team && o.team === G.team)) return;
      const pp = o.group.position, t = rayBox(eye, d, { x: pp.x - .32, y: pp.y, z: pp.z - .32 }, { x: pp.x + .32, y: pp.y + 1.95, z: pp.z + .32 });
      if (t !== null && t < tmax) { tmax = t; who = id; kind = 'player'; head = eye.y + d.y * t > pp.y + 1.5; }
    });
    else ents.forEach(e => {
      if (e.dead) return; const w = (e.w || .6) / 2 + .1, h = e.h || 1.9;
      const t = rayBox(eye, d, { x: e.pos.x - w, y: e.pos.y, z: e.pos.z - w }, { x: e.pos.x + w, y: e.pos.y + h, z: e.pos.z + w });
      if (t !== null && t < tmax) { tmax = t; who = e; kind = 'ent'; }
    });
    const end = new V3(eye.x + d.x * tmax, eye.y + d.y * tmax, eye.z + d.z * tmax); addTracer(start, end);
    if (kind === 'player') { const h = hits.get(who) || { n: 0, head: false, d: tmax }; h.n++; h.head = h.head || head; hits.set(who, h); burst(end.x, end.y, end.z, '#c0392b', 3, 2, .08); }
    else if (kind === 'ent') hurtEnt(who, Math.max(2, gun.dmg / 3));
    else if (kind === 'block') burst(end.x - d.x * .1, end.y - d.y * .1, end.z - d.z * .1, BLOCKS[wh.b ?? getB(wh.x, wh.y, wh.z)] || '#aaa', 3, 2, .07);
  }
  if (war || swp) hits.forEach((h, id) => { mpSend({ t: 'shoot', gun: k, s: G.shotSeq, target: id, n: h.n, head: h.head, d: Math.round(h.d) }); hitMarker(h.head); sfx('hit'); });
}
function warHud() {
  const el = $('#warhud');
  if (G.mode === 'nights' && G.state === 'playing' && NT.on) { el.classList.remove('hidden'); el.innerHTML = ntHud(); return; }
  if (G.mode === 'skywars' && G.state === 'playing') {
    el.classList.remove('hidden'); const S = G.sw; let t;
    if (!S) t = '🏝️ Practice island — real-player matches need the online server';
    else if (!mpIn()) t = MP.denied ? '⛔ ' + MP.denied : '🌐 Connecting to the game server… (a free server can take up to a minute to wake up)';
    else if (S.stage === 'lobby') t = S.phase === 'count' ? `Match starts in ${S.left}s • 👥 ${S.n} players` : S.phase === 'play' ? `A match is running (${S.alive} alive) — you join the next one` : S.phase === 'end' ? 'Match over — next round soon…' : `Waiting for real players… 👥 ${S.n} here, need 2`;
    else t = S.protT > 0 ? `Get ready… ${Math.ceil(S.protT)}` : `🏝️ ${G.mapName} • ${S.alive} of ${S.total} alive`;
    el.innerHTML = `<div class="wscore"><span>${t}</span></div>`; return;
  } if (G.mode === 'war' && G.practice && G.state === 'playing') { el.classList.remove('hidden'); el.innerHTML = '<div class="wscore"><span>🎯 Practice mode: shoot the bots. Real Red vs Blue matches need the online server.</span></div>'; return; }
  if (G.mode !== 'war' || !G.war || G.state !== 'playing') { el.classList.add('hidden'); return; }
  const W = G.war; el.classList.remove('hidden');
  const mid = W.phase === 'wait' ? `Waiting for real players… need someone on both teams (🔴 ${W.nr} • 🔵 ${W.nb})` : W.phase === 'count' ? `Match starts in ${W.left}s` : W.phase === 'play' ? '⏱ ' + fmt(W.left) : 'Match over';
  el.innerHTML = `<div class="wscore"><b class="r">🔴 ${W.red}</b><span>${mid}</span><b class="b">${W.blue} 🔵</b></div><div class="wteam ${G.team}">You are on the ${G.team === 'blue' ? 'BLUE' : 'RED'} team</div>`;
}
const teamCol = t => t === 'red' ? '#ff6a6a' : '#6aa8ff';
function mpSetTeam(o, team) { o.team = team; o.group.remove(o.lbl); o.lbl = label(o.name, o.ranks, teamCol(team)); o.group.add(o.lbl); }
function warMsg(m) {
  if (m.t === 'war') {
    if (G.mode !== 'war') return; G.war = m;
    m.players.forEach(p => { if (p.id === MP.id) G.team = p.team; else { const o = MP.others.get(p.id); if (o && o.team !== p.team) mpSetTeam(o, p.team); } });
    warHud();
  } else if (m.t === 'war_you') { G.team = m.team; save.team = m.team; persist(); if (G.mode === 'war') { P.hp = 20; respawnPlayer(); } }
  else if (m.t === 'war_start') { if (G.mode !== 'war') return; P.hp = 20; respawnPlayer(); setBig('FIGHT!'); setTimeout(() => setBig(''), 1200); sfx('go'); G.kills = 0; }
  else if (m.t === 'war_hp') { if (G.mode !== 'war') return; if (m.hp < P.hp * 5) { const h = $('#hurt'); h.classList.add('on'); setTimeout(() => { if (!P.dead) h.classList.remove('on'); }, 120); sfx('hurt'); } P.hp = m.hp / 5; }
  else if (m.t === 'war_dead') { if (G.mode !== 'war') return; P.hp = 0; P.dead = true; G.respawnT = 999; P.roll = 0; sfx('death'); toast(`☠️ Killed by ${m.by}. Respawning…`, 2600); $('#hurt').classList.add('on'); }
  else if (m.t === 'war_respawn') { if (G.mode !== 'war') return; P.hp = 20; respawnPlayer(); }
  else if (m.t === 'pdead') { const o = MP.others.get(m.id); if (o) { o.dead = m.dead; o.group.visible = !m.dead; } }
  else if (m.t === 'war_kill') {
    if (G.mode !== 'war') return;
    chatAdd(`<span style="color:${teamCol(m.kt)}">${esc(m.killer)}</span> 🔫 <span style="color:${teamCol(m.vt)}">${esc(m.victim)}</span>`);
    if (m.killer === save.name) { G.kills++; G.earned += 3; sfx('coin'); toast('🎯 Kill! +3 🪙', 1000); }
  }
  else if (m.t === 'war_end') {
    if (G.mode !== 'war' || G.state !== 'playing') return;
    const win = m.winner === G.team, draw = m.winner === 'draw';
    endGame(win, `${draw ? 'Draw!' : (m.winner === 'red' ? 'Red' : 'Blue') + ' team wins!'}  🔴 ${m.red} – ${m.blue} 🔵${m.forfeit ? ' (the other team left)' : ''}  •  You: ${G.kills} kills`);
  }
}

/* ---------------- Entities ---------------- */
function spawnEnt(kind, x, y, z, skin, o = {}) {
  const g = buildCharacter(skin); g.position.set(x, y, z); scene.add(g);
  const e = Object.assign({ kind, skin, group: g, L: g.userData.limbs, pos: new V3(x, y, z), vel: new V3(), kb: new V3(), hp: 6, speed: 2.6, sight: 26, dmg: 2, cd: 1, bcd: 0, fl: 0, flashing: false, wt: 0, wx: 0, wz: 0, walk: 0, onGround: false, dead: false, bedT: 0, hitH: false, r2: .36, cy: .9, float: true, wp: null, snd: 2 + Math.random() * 6 }, o);
  ents.push(e); return e;
}
function spawnMob(type, x, y, z) {
  const A = MOBS[type], g = buildMob(type); g.position.set(x, y, z); scene.add(g);
  const e = { uid: ++G.uidN || (G.uidN = 1), love: 0, brd: 0, baby: false, kind: A.fish ? 'fish' : 'animal', type, group: g, L: g.userData.limbs, pos: new V3(x, y, z), vel: new V3(), kb: new V3(), hp: A.hp, speed: A.speed, w: A.w, h: A.h, r2: A.r * A.r, cy: A.cy, wt: 0, wx: 0, wz: 0, walk: 0, onGround: false, dead: false, fl: 0, flashing: false, panic: 0, ang: Math.random() * 6.28, vy: 0, t: 0, outT: 0, hitH: false, float: true };
  ents.push(e); return e;
}
function spawnZombieAround(min, max, speed, hp) {
  for (let tries = 0; tries < 8; tries++) {
    const a = Math.random() * Math.PI * 2, d = min + Math.random() * (max - min);
    const x = Math.floor(P.pos.x + Math.cos(a) * d), z = Math.floor(P.pos.z + Math.sin(a) * d);
    if (!getChunk(x >> 4, z >> 4)) continue;
    const y = topBlock(x, z), b = getB(x, y, z);
    if (y <= SEA || ![1, 2, 3, 6, 9, 17, 23].includes(b) || (getB(x, y + 1, z) > 0 && !isPlant(getB(x, y + 1, z)))) continue;
    spawnEnt('zombie', x + .5, y + 1.05, z + .5, getSkin('zombie'), { speed, hp, sight: 50, dmg: 2 }); return;
  }
}
function spawnZombieFixed(minD) {
  for (let tries = 0; tries < 40; tries++) {
    const x = 2 + Math.floor(Math.random() * (FX - 4)), z = 2 + Math.floor(Math.random() * (FZ - 4));
    if (Math.hypot(x - P.pos.x, z - P.pos.z) < minD) continue;
    for (let y = 14; y >= 1; y--) if (solid(x, y, z) && !solid(x, y + 1, z) && !solid(x, y + 2, z)) { spawnEnt('zombie', x + .5, y + 1.05, z + .5, getSkin('zombie'), { speed: 2.6 + Math.random() * 1.2, hp: 8, sight: 60, dmg: 3 }); return; }
  }
}
function spawnAlly(i) { const e = spawnEnt('bot', 30.5 + (i || 0) * 2 + Math.random(), 11.05, 13.5, getSkin('red'), { hp: 14, speed: 3.1, sight: 0, dmg: 3, team: 'red', ally: true }); e.group.add(label('Ally', [], '#ff9a9a')); return e; }
function spawnBlue() { spawnEnt('bot', 32.5 + (Math.random() - .5) * 4, 11.05, 49.5 + Math.random() * 2, getSkin('blue'), { hp: 10, speed: 3, sight: 14, dmg: 3, team: 'blue' }); }
function spawnAnimalNear(initial) {
  const a = Math.random() * 6.283, dist = initial ? (8 + Math.random() * 34) : (24 + Math.random() * 24);
  const x = Math.floor(P.pos.x + Math.cos(a) * dist), z = Math.floor(P.pos.z + Math.sin(a) * dist);
  if (!getChunk(x >> 4, z >> 4)) return;
  if (Math.random() < 0.3) {
    if (getB(x, SEA, z) !== 14 || getB(x, SEA - 2, z) !== 14) return;
    let depth = 0; for (let y = SEA; y >= 1 && getB(x, y, z) === 14; y--) depth++;
    if (depth < 3) return;
    spawnMob(Math.random() < .6 ? 'salmon' : 'tropical', x + .5, SEA - 1 - Math.random() * (depth - 2), z + .5);
  } else {
    const Tn = terrain(x, z); if (Tn.h <= SEA + 1 || Tn.biome === 'desert') return;
    const y = topBlock(x, z), b = getB(x, y, z); if (b !== 1 && b !== 17 && b !== 23) return;
    const a1 = getB(x, y + 1, z); if (!(a1 === 0 || isPlant(a1)) || getB(x, y + 2, z) !== 0) return;
    const pool = Tn.biome === 'snow' ? ['sheep', 'cow', 'penguin', 'penguin', 'polarbear', 'rabbit', 'fox'] : Tn.biome === 'jungle' ? ['pig', 'chicken', 'cow', 'frog', 'frog', 'panda', 'panda'] : ['cow', 'cow', 'pig', 'pig', 'sheep', 'chicken', 'chicken', 'deer', 'deer', 'rabbit', 'rabbit', 'fox', 'horse'];
    spawnMob(pool[Math.floor(Math.random() * pool.length)], x + .5, y + 1.01, z + .5);
  }
}
const popCol = e => e.kind === 'zombie' ? '#5aa83a' : e.kind === 'fish' ? '#e8765a' : e.kind === 'animal' ? '#d8d8d8' : '#c0392b';
function killEnt(e, by) {
  if (e.dead) return; e.dead = true;
  if (by) { // kill animation: tumble over, shrink, puff of smoke
    corpses.push({ g: e.group, t: 0, y: e.group.position.y, sx: e.group.scale.x });
    burst(e.pos.x, e.pos.y + .8, e.pos.z, popCol(e), 12, 4, .14); burst(e.pos.x, e.pos.y + .8, e.pos.z, '#ff3b3b', 6, 3, .1);
    sfx('death');
    if (e.kind === 'animal' || e.kind === 'fish') { G.earned += 1; if (!e.baby) MOBS[e.type].drops.forEach(d => pickup(d[0], d[1] + Math.floor(Math.random() * (d[2] - d[1] + 1)))); }
    else if (e.kind === 'hider') { G.hs.found++; G.earned += 3; toast(`🔦 Found one! ${G.hs.found}/${G.hs.total}`, 1200); sfx('coin'); }
    else if (e.kind === 'mdeer') { ntCoin(6); NT.deerKills++; pickup('coal', 3); toast('🦌 The Monster Deer fled into the dark! +6 🪙', 2500); sfx('coin'); }
    else if (by !== 'ally') { G.kills++; G.earned += 2; toast('+2 🪙', 900); sfx('coin'); }
  } else scene.remove(e.group);
  if (G.mode === 'bedwars' && e.ally) { if (G.allyResp && G.redBed) G.allyResp.push(8); }
  else if (G.mode === 'bedwars' && e.kind === 'bot' && G.blueBed && by) G.respawn.push(6);
}
function hurtEnt(e, dmg, src) {
  if (e.ally && src !== 'bot') return;
  e.hp -= dmg;
  const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, l = Math.hypot(dx, dz) || 1;
  e.kb.set(dx / l * 9, 0, dz / l * 9); if (e.onGround) e.vel.y = 5;
  if (e.kind === 'animal' || e.kind === 'fish') { e.panic = 5; sfx(e.type === 'cow' || e.type === 'pig' || e.type === 'sheep' || e.type === 'chicken' ? e.type : 'hit'); }
  burst(e.pos.x, e.pos.y + .9, e.pos.z, '#ff3b3b', 5, 3, .09);
  setFlash(e.group, true); e.flashing = true; e.fl = .18;
  if (e.hp <= 0) killEnt(e, src === 'ally' ? 'ally' : src === 'bot' ? false : true);
}
const BREED_FOOD = { cow: 'wheat', sheep: 'wheat', chicken: 'wheat', pig: 'carrot', rabbit: 'carrot', deer: 'wheat', horse: 'apple', penguin: 'rawfish', polarbear: 'rawfish', fox: 'rawchicken', panda: 'wheat' }, BABY_NAME = { cow: 'calf', sheep: 'lamb', chicken: 'chick', pig: 'piglet', rabbit: 'kit', deer: 'fawn', horse: 'foal', penguin: 'chick', polarbear: 'cub', fox: 'cub', panda: 'cub' };
function feedAnimal(e, k) {
  if (e.baby) { toast('Too young to breed', 1200); return false; }
  if (e.love > 0) { toast('Already in love 💕', 1000); return false; }
  if (e.brd > 0) { toast('Needs a rest before breeding again', 1400); return false; }
  if (G.finite) takeItem(k); e.love = 25; P.swing = 1; sfx('eat'); burst(e.pos.x, e.pos.y + (e.h || 1) + .3, e.pos.z, '#ff4f8b', 8, 1.4, .1);
  toast(`💕 Feed another ${e.type} ${BREED_FOOD[e.type]} to breed`, 1800); return true;
}
function breedAnimals(a, b) {
  a.love = b.love = 0; a.brd = b.brd = 60;
  const x = (a.pos.x + b.pos.x) / 2, z = (a.pos.z + b.pos.z) / 2, c = spawnMob(a.type, x, Math.max(a.pos.y, b.pos.y) + .1, z);
  c.baby = true; c.age = 0; c.brd = 60; c.group.scale.setScalar(.5); c.h *= .5; c.w *= .5;
  burst(x, a.pos.y + 1.2, z, '#ff4f8b', 16, 2, .12); sfx('coin');
  if (!G.cg) G.earned += 3; toast(`🐣 A baby ${BABY_NAME[a.type] || a.type} was born!${G.cg ? '' : ' +3 🪙'}`, 2200);
}
function updateAnimal(e, dt) {
  e.panic -= dt; e.fl -= dt;
  if (e.brd > 0) e.brd -= dt;
  if (e.baby) { e.age += dt; const g = Math.min(1, e.age / 180); e.group.scale.setScalar(.5 + .5 * g); if (g >= 1) { e.baby = false; const A = MOBS[e.type]; e.h = A.h; e.w = A.w; } }
  if (e.love > 0) {
    e.love -= dt; e.heartT = (e.heartT || 0) - dt; if (e.heartT <= 0) { e.heartT = 1.2; burst(e.pos.x, e.pos.y + (e.h || 1) + .4, e.pos.z, '#ff4f8b', 3, .8, .09); }
    let mate = null, md = 14; ents.forEach(o => { if (o !== e && !o.dead && o.kind === 'animal' && o.type === e.type && o.love > 0 && !o.baby) { const d = Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z); if (d < md) { md = d; mate = o; } } });
    if (mate) { if (md < 1.7) { if (e.id === undefined || (e.uid || 0) <= (mate.uid || 0)) breedAnimals(e, mate); } else if (e.panic <= 0) { e.wx = (mate.pos.x - e.pos.x) / md; e.wz = (mate.pos.z - e.pos.z) / md; e.wt = 1; } }
  } if (e.flashing && e.fl <= 0) { setFlash(e.group, false); e.flashing = false; }
  let vx = 0, vz = 0;
  if (e.panic > 0) { const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, l = Math.hypot(dx, dz) || 1; vx = dx / l * e.speed * 2.3; vz = dz / l * e.speed * 2.3; }
  else { e.wt -= dt; if (e.wt <= 0) { e.wt = 1.5 + Math.random() * 4; if (Math.random() < .45) e.wx = e.wz = 0; else { const a = Math.random() * 6.283; e.wx = Math.cos(a); e.wz = Math.sin(a); } } vx = e.wx * e.speed; vz = e.wz * e.speed; }
  if ((vx || vz) && e.onGround) {
    const l = Math.hypot(vx, vz), ax = e.pos.x + vx / l * .9, az = e.pos.z + vz / l * .9;
    if (waterAt(ax, e.pos.y + .1, az) || waterAt(ax, e.pos.y - .5, az) || waterAt(ax, e.pos.y - 1.5, az)) { vx = vz = 0; e.wx = e.wz = 0; e.wt = .4; }
  }
  e.vel.x = vx + e.kb.x; e.vel.z = vz + e.kb.z; e.kb.multiplyScalar(Math.max(0, 1 - 6 * dt));
  moveBody(e, dt, true);
  if (e.hitH && e.onGround && (vx || vz)) e.vel.y = 8;
  if (e.type === 'chicken' && !e.onGround && e.vel.y < -2) e.vel.y = -2;
  if (vx || vz) e.group.rotation.y = Math.atan2(-vx, -vz);
  const sp = Math.hypot(vx, vz); e.walk += sp * dt * 3.2;
  const sw = Math.sin(e.walk) * .7 * Math.min(1, sp / 1.5);
  e.L.legs.forEach((l, i) => l.rotation.x = (i === 0 || i === 3 ? 1 : -1) * sw);
  e.group.position.copy(e.pos);
  if (e.pos.y < -15) killEnt(e, false);
}
function updateFish(e, dt) {
  e.panic -= dt; e.fl -= dt; e.t += dt; if (e.flashing && e.fl <= 0) { setFlash(e.group, false); e.flashing = false; }
  e.wt -= dt;
  if (e.wt <= 0) { e.wt = 1.5 + Math.random() * 3; e.ang += (Math.random() - .5) * 2.4; e.vy = (Math.random() - .5) * .8; }
  const sp = e.speed * (e.panic > 0 ? 2.4 : 1);
  let vx = -Math.sin(e.ang) * sp, vz = -Math.cos(e.ang) * sp;
  const nx = e.pos.x + vx * .4, nz = e.pos.z + vz * .4;
  if (!waterAt(nx, e.pos.y, nz) || solid(Math.floor(nx), Math.floor(e.pos.y), Math.floor(nz))) { e.ang += Math.PI * (.6 + Math.random() * .8); e.wt = 1; vx = vz = 0; }
  let vy = e.vy; if (!waterAt(e.pos.x, e.pos.y + Math.sign(vy || 1) * .3, e.pos.z)) vy = -vy;
  const inW = waterAt(e.pos.x, e.pos.y + .1, e.pos.z);
  e.vel.set(vx + e.kb.x, inW ? vy : e.vel.y, vz + e.kb.z); e.kb.multiplyScalar(Math.max(0, 1 - 6 * dt));
  moveBody(e, dt, !inW);
  e.outT = inW ? 0 : e.outT + dt; if (e.outT > 12) killEnt(e, false);
  e.group.rotation.y = e.ang; e.L.tail.rotation.y = Math.sin(e.t * (sp ? 10 : 4)) * .5;
  e.group.position.copy(e.pos);
}
function canSee(e, range) {
  const dx = P.pos.x - e.pos.x, dy = (P.pos.y + 1.2) - (e.pos.y + 1.4), dz = P.pos.z - e.pos.z, d = Math.hypot(dx, dy, dz);
  if (d > range) return false; if (d < 1) return true;
  const h = raycast(new V3(e.pos.x, e.pos.y + 1.4, e.pos.z), new V3(dx / d, dy / d, dz / d), d); return !h || h.t >= d - .6;
}
function updateAlly(e, dt) {
  e.cd -= dt; e.bcd -= dt; e.fl -= dt; if (e.flashing && e.fl <= 0) { setFlash(e.group, false); e.flashing = false; }
  let tgt = null, td = 22; ents.forEach(o => { if (!o.dead && o.kind === 'bot' && !o.ally) { const d = Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z); if (d < td) { td = d; tgt = o; } } });
  let chase = false, tx = 0, tz = 0;
  if (tgt) { chase = true; tx = tgt.pos.x; tz = tgt.pos.z; } else { const d = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z); if (d > 3.5) { chase = true; tx = P.pos.x; tz = P.pos.z; } if (d > 32) { e.pos.set(P.pos.x + 1, P.pos.y + .2, P.pos.z + 1); e.vel.set(0, 0, 0); } }
  let dx = 0, dz = 0, vx = 0, vz = 0;
  if (chase) { dx = tx - e.pos.x; dz = tz - e.pos.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; vx = dx * e.speed; vz = dz * e.speed; if (d < .9) vx = vz = 0; }
  if ((vx || vz) && e.onGround) { const ax = Math.floor(e.pos.x + dx * .8), az = Math.floor(e.pos.z + dz * .8), ay = Math.floor(e.pos.y - .5); if (!solid(ax, ay, az)) { if (e.bcd <= 0 && ay >= 0 && ay < H) { setBlock(ax, ay, az, 7); e.bcd = .5; } else vx = vz = 0; } }
  e.vel.x = vx + e.kb.x; e.vel.z = vz + e.kb.z; e.kb.multiplyScalar(Math.max(0, 1 - 6 * dt));
  moveBody(e, dt);
  if (e.hitH && e.onGround && (vx || vz)) e.vel.y = 8.4;
  if (vx || vz) e.group.rotation.y = Math.atan2(-vx, -vz);
  const sp = Math.hypot(vx, vz); e.walk += sp * dt * 2.2; animateLimbs(e.L, e.walk, sp, false);
  e.group.position.copy(e.pos);
  if (tgt && td < 1.6 && e.cd <= 0) { e.cd = 1; hurtEnt(tgt, e.dmg, 'ally'); }
  if (e.pos.y < -15) killEnt(e, false);
}
function updateEnt(e, dt) {
  if (e.ally) return updateAlly(e, dt);
  if (e.kind === 'cart') return updateCart(e, dt);
  if (e.kind === 'mdeer') return updateMDeer(e, dt);
  if (e.kind === 'animal') return updateAnimal(e, dt);
  if (e.kind === 'fish') return updateFish(e, dt);
  e.cd -= dt; e.bcd -= dt; e.fl -= dt;
  if (e.flashing && e.fl <= 0) { setFlash(e.group, false); e.flashing = false; }
  const pd = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
  let chase = false, tx = 0, tz = 0, patrol = false;
  if (e.kind === 'hider') { e.vel.x = e.kb.x; e.vel.z = e.kb.z; e.kb.multiplyScalar(Math.max(0, 1 - 6 * dt)); moveBody(e, dt); e.group.position.copy(e.pos); return; }
  if (e.kind === 'seeker') {
    if (G.hs && G.hs.phase === 'seek') {
      if (canSee(e, 16)) { chase = true; tx = P.pos.x; tz = P.pos.z; }
      else { patrol = true; if (!e.wp || Math.hypot(e.wp[0] - e.pos.x, e.wp[1] - e.pos.z) < 1.5 || (e.wt -= dt) <= 0) { const sp = G.D.spots[Math.floor(Math.random() * G.D.spots.length)]; e.wp = sp; e.wt = 8; } tx = e.wp[0]; tz = e.wp[1]; }
    }
  } else if (!P.dead && pd < e.sight) { chase = true; tx = P.pos.x; tz = P.pos.z; }
  else if (G.mode === 'bedwars' && e.team === 'blue' && (e.tg = ents.find(o => o.ally && !o.dead && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 9))) { chase = true; tx = e.tg.pos.x; tz = e.tg.pos.z; }
  else if (G.mode === 'bedwars' && e.kind === 'bot' && G.redBed) { chase = true; tx = G.bedRed.x + .5; tz = G.bedRed.z + .5; }
  let dx = 0, dz = 0, vx = 0, vz = 0;
  if (chase || patrol) { dx = tx - e.pos.x; dz = tz - e.pos.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; vx = dx * e.speed; vz = dz * e.speed; if (d < 0.9) vx = vz = 0; }
  else if (e.kind !== 'seeker') {
    e.wt -= dt; if (e.wt <= 0) { e.wt = 2 + Math.random() * 3; const a = Math.random() * 6.28; e.wx = Math.random() < .4 ? 0 : Math.cos(a); e.wz = e.wx ? Math.sin(a) : 0; }
    dx = e.wx; dz = e.wz; vx = e.wx * e.speed * .35; vz = e.wz * e.speed * .35;
  }
  if (e.kind === 'bot' && (vx || vz) && e.onGround) {
    const ax = Math.floor(e.pos.x + dx * .8), az = Math.floor(e.pos.z + dz * .8), ay = Math.floor(e.pos.y - .5);
    if (!solid(ax, ay, az)) { if (chase && e.bcd <= 0 && ay >= 0 && ay < H) { setBlock(ax, ay, az, 7); e.bcd = .5; } else vx = vz = 0; }
  }
  e.vel.x = vx + e.kb.x; e.vel.z = vz + e.kb.z; e.kb.multiplyScalar(Math.max(0, 1 - 6 * dt));
  moveBody(e, dt);
  if (e.hitH && e.onGround && (vx || vz)) e.vel.y = 8.4;
  if (vx || vz) e.group.rotation.y = Math.atan2(-vx, -vz);
  const sp = Math.hypot(vx, vz); e.walk += sp * dt * 2.2;
  animateLimbs(e.L, e.walk, sp, e.skin.zombie);
  e.group.position.copy(e.pos);
  if (e.kind === 'zombie' && (e.snd -= dt) <= 0) { e.snd = 5 + Math.random() * 8; if (pd < 20) sfx('zombie'); }
  if (e.kind === 'seeker') { if (chase && pd < 1.4 && Math.abs(P.pos.y - e.pos.y) < 1.5 && G.state === 'playing') endGame(false, '🔦 A seeker found you!'); }
  else if (e.tg && e.cd <= 0 && Math.hypot(e.tg.pos.x - e.pos.x, e.tg.pos.z - e.pos.z) < 1.4 && Math.abs(e.tg.pos.y - e.pos.y) < 1.5) { e.cd = 1.1; hurtEnt(e.tg, e.dmg, 'bot'); }
  else if (chase && !P.dead && pd < 1.25 && Math.abs(P.pos.y - e.pos.y) < 1.5 && e.cd <= 0) { e.cd = 1.1; hurtPlayer(e.dmg, e.pos); }
  if (G.mode === 'bedwars' && e.kind === 'bot' && G.redBed) {
    const near = Math.hypot(G.bedRed.x + .5 - e.pos.x, G.bedRed.z + .5 - e.pos.z) < 2.6 && Math.abs(e.pos.y - G.bedRed.y) < 2.5;
    e.bedT = near ? e.bedT + dt : 0;
    if (e.bedT > 4) { setBlock(G.bedRed.x, G.bedRed.y, G.bedRed.z, 0); G.redBed = false; toast('💔 Your bed was destroyed!', 3000); }
  }
  if (e.pos.y < -15) killEnt(e, false);
}

/* ---------------- Player damage / death ---------------- */
function hurtPlayer(n, from) {
  if (P.dead || P.hurtCd > 0 || noDmg()) return;
  P.hp -= n; P.hurtCd = .5; sfx('hurt');
  const h = $('#hurt'); h.classList.add('on'); setTimeout(() => { if (!P.dead) h.classList.remove('on'); }, 120);
  if (from) { const dx = P.pos.x - from.x, dz = P.pos.z - from.z, l = Math.hypot(dx, dz) || 1; P.vel.x += dx / l * 7; P.vel.z += dz / l * 7; P.vel.y = Math.max(P.vel.y, 4.5); }
  if (P.hp <= 0) playerDie();
}
function respawnPlayer() {
  if (!G.fixed) loadAround(G.spawn.x, G.spawn.z, 2, 1);
  const s = G.mode === 'parkour' ? G.D.cps[G.pk.cp] : null;
  if (G.mode === 'war') { const w = warSpot(); P.pos.set(w[0], w[1], w[2]); P.yaw = w[3]; P.pitch = 0; } else if (s) P.pos.set(s.x, s.y + 1.01, s.z); else P.pos.copy(G.spawn);
  P.vel.set(0, 0, 0); P.hp = 20; P.food = 20; P.dead = false; P.hurtCd = 1; P.roll = 0; $('#hurt').classList.remove('on');
}
function playerDie() {
  if (P.dead) return; const m = G.mode; sfx('death');
  if (m === 'infection') return endGame(false, 'You were infected by the horde!');
  if (m === 'nights') return endGame(false, `🦌 The forest claimed you on night ${Math.min(NT.night, NT_GOAL)}.`);
  if (m === 'skywars' && G.sw && G.sw.stage === 'game') { P.dead = true; G.respawnT = 999; P.roll = 0; $('#hurt').classList.add('on'); mpSend({ t: 'swdead' }); const S0 = G.sw; setTimeout(() => { if (G.sw === S0) endGame(false, 'You were eliminated!'); }, 1500); return; }
  if (m === 'bedwars' && !G.redBed) return endGame(false, 'Your bed was gone and you fell. Final defeat!');
  toast('💀 You died — respawning…', 1500); P.dead = true; G.respawnT = 1.8; P.roll = 0; $('#hurt').classList.add('on');
}
function voidOut() {
  if (G.mode === 'parkour') { G.pk.deaths++; respawnPlayer(); }
  else if (G.mode === 'skywars' || G.mode === 'bedwars') { P.hp = 0; playerDie(); } else respawnPlayer();
}

/* ---------------- End game ---------------- */
function bankCoins() { if (G.cg) G.earned = 0; save.coins += G.earned; G.earned = 0; persist(); }
function endGame(win, msg) {
  if (G.state !== 'playing') return; G.state = 'ended'; sfx(win ? 'win' : 'lose'); setBig('');
  if (!IS_TOUCH) document.exitPointerLock();
  const bonus = win && !G.cg ? 25 : 0, total = G.earned + bonus; G.earned = total; bankCoins();
  $('#endTitle').textContent = win ? '🏆 VICTORY!' : '☠️ GAME OVER';
  $('#endMsg').textContent = msg; $('#endCoins').textContent = `+${total} BloxenCoin`;
  closeAllPanels(); $('#blind').classList.remove('on');
  hide('#hud'); hide('#touch'); hide('#lookpad'); show('#end');
}

/* ---------------- Player update ---------------- */
let lastSpace = 0, lastW = 0, wasWater = false;
function toggleFly() { if (G.mode === 'creative') { P.flying = !P.flying; P.vel.y = 0; } }
function updatePlayer(dt) {
  if (G.cart && !P.dead) { P.pos.set(G.cart.pos.x, G.cart.pos.y + .35, G.cart.pos.z); P.vel.set(0, 0, 0); }
  P.hurtCd -= dt; P.crouchT = (P.crouchT || 0) + ((P.crouch ? 1 : 0) - (P.crouchT || 0)) * Math.min(1, dt * 12);
  let eye = new V3(P.pos.x, P.pos.y + 1.62 - .3 * P.crouchT, P.pos.z), roll = 0;
  if (P.dead) {
    G.respawnT -= dt; P.roll = Math.min(1.45, (P.roll || 0) + dt * 3); roll = P.roll; eye.y -= .9 * (P.roll / 1.45);
    if (G.respawnT <= 0) respawnPlayer();
  } else {
    const fz = G.freeze || G.cart ? 0 : 1;
    const fwd = clamp((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - joy.y, -1, 1) * fz, str = clamp((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joy.x, -1, 1) * fz;
    const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
    let wx = -sy * fwd + cy * str, wz = -cy * fwd - sy * str; const len = Math.hypot(wx, wz); if (len > 1) { wx /= len; wz /= len; }
    const crouch = !!(keys.ShiftLeft || keys.ShiftRight || joy.crouch) && !P.flying && !P.inWater; P.crouch = crouch;
    const sprint = !crouch && !!(keys.ControlLeft || keys.ControlRight || joy.sprint || G.wSprint); P.sprint = sprint;
    let sp = P.flying ? (sprint ? 16 : 10) : (sprint ? 6.4 : 4.4); if (P.inWater && !P.flying) sp *= .6; if (G.boat && P.inWater && !P.flying) sp = G.boat * 3 * (sprint ? 1.2 : 1); if (G.boost > 0 && !P.flying) sp *= 1.45; if (fxOn('speed') && !P.flying) sp *= 1.5; sp *= G.spMul || 1; if (crouch) sp *= .34;
    const f = Math.min(1, (P.onGround || P.flying || P.inWater ? 18 : 6) * dt);
    P.vel.x += (wx * sp - P.vel.x) * f; P.vel.z += (wz * sp - P.vel.z) * f;
    if (crouch && P.onGround) { // sneaking: you cannot walk off an edge
      const gy = Math.floor(P.pos.y - .1), ground = (x, z) => { const b = getB(Math.floor(x), gy, Math.floor(z)); return isSolid(b) || (b >= 42 && b <= 45); };
      if (!ground(P.pos.x + P.vel.x * dt, P.pos.z)) P.vel.x = 0; if (!ground(P.pos.x, P.pos.z + P.vel.z * dt)) P.vel.z = 0;
    }
    const sp1 = keys.Space && !G.freeze;
    if (P.flying) P.vel.y += (((sp1 ? 1 : 0) - (keys.ShiftLeft || keys.ShiftRight || joy.crouch ? 1 : 0)) * 9 - P.vel.y) * f;
    else if (P.inWater) { if (sp1) { P.vel.y += (4 - P.vel.y) * Math.min(1, 6 * dt); if (P.hitH) P.vel.y = Math.max(P.vel.y, 6.5); } else if (G.boat) P.vel.y += (1.1 - P.vel.y) * Math.min(1, 6 * dt); }
    else if (sp1 && P.onGround) { P.vel.y = 8.6 * Math.max(1, Math.sqrt(P.gmul || 1)) * (fxOn('jump') ? 1.5 : 1); sfx('jump'); }
    const was = P.onGround; P.landV = 0;
    moveBody(P, dt, !P.flying);
    if (!was && P.onGround && P.landV < -14 && !noDmg() && !P.flying) hurtPlayer(Math.floor((-P.landV - 13) * 1.2));
    if (P.inWater !== wasWater) { wasWater = P.inWater; sfx('splash'); }
    if (G.mode !== 'creative') P.flying = false;
    if (P.pos.y < -15) voidOut();
    const hs = Math.hypot(P.vel.x, P.vel.z);
    if (P.onGround && hs > 1.5 && !P.inWater) { P.stepD += hs * dt; if (P.stepD > 2.1) { P.stepD = 0; sfx('step'); } }
    if (G.mode === 'survival') {
      P.food -= dt * (sprint && hs > 1 ? .06 : .022);
      if (P.food <= 0) { P.food = 0; if (P.hp > 2) P.hp -= dt * .6; } else if (P.food >= 15 && P.hp < 20) P.hp = Math.min(20, P.hp + dt * .5);
    } else if (G.mode === 'peaceful' && P.hp < 20) P.hp = Math.min(20, P.hp + dt * .8);
    P.walk += hs * dt * 2.2;
    if (playerModel) animateLimbs(playerModel.userData.limbs, P.walk, hs, false);
  }
  camera.rotation.set(P.pitch, P.yaw, roll);
  if (G.third) { const back = new V3(0, 0, 1).applyEuler(camera.rotation); camera.position.copy(eye).addScaledVector(back, 4); } else camera.position.copy(eye);
  if (playerModel) { playerModel.visible = G.third; playerModel.position.copy(P.pos); playerModel.rotation.y = P.yaw; playerModel.rotation.z = P.dead ? Math.min(1.5, (P.roll || 0)) : 0; playerModel.scale.y = 1 - .12 * (P.crouchT || 0); }
  hand.visible = !G.third && !P.dead && !G.hideUI; updateHand(dt, Math.hypot(P.vel.x, P.vel.z), !!P.sprint);
  const under = waterAt(camera.position.x, camera.position.y, camera.position.z);
  if (under !== G.under) { G.under = under; $('#underwater').classList.toggle('on', under); applyFog(); }
}

/* ---------------- Interaction (mining animation, attack, place, eat) ---------------- */
function lookDir() { return new V3(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch)); }
function entInCrosshair(eye, dir, range) {
  let best = null, bt = range;
  for (const e of ents) {
    if (e.dead || e.ally) continue;
    const v = new V3(e.pos.x - eye.x, e.pos.y + e.cy - eye.y, e.pos.z - eye.z), tt = v.dot(dir);
    if (tt < 0 || tt > bt) continue;
    if (v.lengthSq() - tt * tt < e.r2) { best = e; bt = tt; }
  }
  return best;
}
function interact(dt) {
  G.atkCd -= dt; G.placeCd -= dt; G.gunCd -= dt; P.swing = Math.max(0, P.swing - dt * 4);
  const kk = G.hot[G.slot], held = typeof kk === 'string' ? ITEMS[kk] : null, gun = held && held.rate ? held : null;
  G.zoom = !!(gun && gun.zoom && mouse.right && !P.dead);
  if (P.dead || G.freeze) { selBox.visible = false; crack.visible = false; G.mine = null; return; }
  const eye = new V3(P.pos.x, P.pos.y + 1.62 - .3 * (P.crouchT || 0), P.pos.z), dir = lookDir();
  const hit = raycast(eye, dir, 5.5);
  selBox.visible = !!hit && G.build; if (hit) selBox.position.set(hit.x + .5, hit.y + .5, hit.z + .5);
  let mining = false;
  if (gun) {
    if (!mouse.left) G.trig = false;
    else if (G.gunCd <= 0 && (gun.auto || !G.trig)) { G.trig = true; fireGun(kk, gun, eye, dir); }
  } else if (mouse.left) {
    const e = entInCrosshair(eye, dir, 3.6), sp = G.sw && G.sw.stage === 'game' && !P.dead ? swCrosshair(eye, dir, 3.6, hit) : null;
    if (sp !== null) { if (G.atkCd <= 0) { mpSend({ t: 'swhit', target: sp, dmg: Math.max(2, Math.round(((held && held.sword) || 2) / 2)) }); hitMarker(false); sfx('hit'); P.swing = 1; G.atkCd = .4; } }
    else if (e && e.kind === 'cart') { if (G.atkCd <= 0) { G.atkCd = .4; P.swing = 1; cartRemove(e); pickup('minecart', 1); sfx('pop'); } }
    else if (e) { if (G.atkCd <= 0) { hurtEnt(e, G.mode === 'creative' ? 20 : Math.ceil(((held && held.sword) || 4) * (fxOn('str') ? 1.6 : 1))); G.atkCd = .4; P.swing = 1; sfx('hit'); } }
    else if (hit && G.build) { mining = true; mineBlock(hit, dt); }
    else if (G.atkCd <= 0) { P.swing = 1; G.atkCd = .4; sfx('swing'); }
  }
  if (!mining) { G.mine = null; crack.visible = false; if (G.cracking) { G.cracking = false; mpSend({ t: 'crack', stop: 1 }); } }
  if (mouse.right && G.placeCd <= 0 && NT.on && ntUse(eye, dir)) { G.placeCd = .3; mouse.right = false; }
  if (mouse.right && G.placeCd <= 0 && hit && getB(hit.x, hit.y, hit.z) === 97) { G.placeCd = .4; mouse.right = false; scUse(hit); }
  if (mouse.right && G.placeCd <= 0 && !gun) {
    const k = G.hot[G.slot];
    if (G.cart) { cartLeave(); G.placeCd = .4; mouse.right = false; return; }
    { const ce = entInCrosshair(eye, dir, 3.6); if (ce && ce.kind === 'cart' && !(held && held.cart)) { cartRide(ce); G.placeCd = .4; mouse.right = false; return; } }
    if (held && held.cart) { placeCart(hit, k); G.placeCd = .4; mouse.right = false; return; }
    if (typeof k === 'string' && !gun) { const fe = entInCrosshair(eye, dir, 3.6); if (fe && fe.kind === 'animal' && BREED_FOOD[fe.type] === k) { feedAnimal(fe, k); G.placeCd = .5; mouse.right = false; return; } }
    if (hit && getB(hit.x, hit.y, hit.z) === 28) { mouse.right = false; openFurnace(); return; }
    if (hit && isChest(getB(hit.x, hit.y, hit.z)) && !(keys.ShiftLeft || keys.ShiftRight)) { mouse.right = false; openChest(hit); return; }
    if (G.boat && held && held.boat) { toggleBoat(k); mouse.right = false; return; }
    if (held && held.lighter) { if (hit && getB(hit.x, hit.y, hit.z) === 65 && G.build) { igniteDynamite(hit.x, hit.y, hit.z, 3); G.placeCd = .5; } else { G.placeCd = .4; sfx('swing'); } }
    else if (held && held.boat) toggleBoat(k); else if (held && held.energy) drinkEnergy(k); else if (held && held.compass) useCompass(); else if (held && held.orb) throwOrb(k); else if (held && held.bucket) useBucket(k, hit); else if (held && held.pot) drinkPotion(k);
    else if (held && held.heal) useMedkit(k); else if (isFood(k)) eat(k); else if (typeof k === 'number' && hit && G.build) placeBlock(hit, k);
  }
}
function mineBlock(h, dt) {
  const b = getB(h.x, h.y, h.z);
  if (b === 13 || b === 36 || b === 37) return; if (b === 97 && !G.cgBuild) return;
  if (G.mode === 'bedwars' && b === 20) { if (G.atkCd <= 0) { toast("That's your own bed!"); G.atkCd = .6; } return; }
  let M = G.mine;
  if (!M || M.x !== h.x || M.y !== h.y || M.z !== h.z) M = G.mine = { x: h.x, y: h.y, z: h.z, p: 0, s: 0, b, noDrop: false };
  let time;
  if (G.mode === 'creative') time = .12;
  else if (G.tools) { time = (HARD[b] || 1) / (pickSpeed() * (fxOn('haste') ? 1.8 : 1)); if (NEED[b] && NEED[b] > pickTier()) { time *= 5; if (!M.warn) { M.warn = true; M.noDrop = true; toast('⛏️ You need a better pickaxe to get drops', 1800); } } }
  else time = Math.min(HARD[b] || 1, 1) / 3;
  M.p += dt / time; M.s -= dt;
  if (M.s <= 0) { M.s = .22; P.swing = 1; sfx('mine', b); burst(h.x + .5 + h.nx * .5, h.y + .5 + h.ny * .5, h.z + .5 + h.nz * .5, BLOCKS[b] || '#58b030', 3, 2.2, .09); }
  crack.visible = true; crack.position.set(h.x + .5, h.y + .5, h.z + .5); crack.material.map = crackTex[Math.min(9, Math.floor(M.p * 10))];
  if (mpIn() && ((G.crackCd = (G.crackCd || 0) - dt) <= 0)) { G.crackCd = .12; G.cracking = true; mpSend({ t: 'crack', x: h.x, y: h.y, z: h.z, p: Math.min(1, M.p) }); }
  if (M.p >= 1) { breakBlock(h, M.noDrop); G.mine = null; crack.visible = false; }
}
function breakBlock(h, noDrop) {
  const b = getB(h.x, h.y, h.z); sfx('break', b);
  burst(h.x + .5, h.y + .5, h.z + .5, BLOCKS[b] || '#58b030', 12, 3.5, .14);
  if (G.mode === 'bedwars' && b === 21) { G.blueBed = false; G.respawn.length = 0; G.earned += 10; toast('🛏️ Enemy bed destroyed! +10 🪙', 3000); sfx('win'); }
  if (isChest(b)) { const ck = h.x + ',' + h.y + ',' + h.z, st = G.chests[ck]; if (st) { for (const q in st) giveItem(normKey(q), st[q]); delete G.chests[ck]; toast('📦 Chest contents returned', 1400); } }
  setBlock(h.x, h.y, h.z, 0);
  if (G.mode === 'oneblock' && h.x === 32 && h.y === 11 && h.z === 32) obBroken();
  if (noDrop) return;
  let drop = null; const r = Math.random();
  if (ORE[b]) pickup(ORE[b][0], 1);
  else if (b === 1 || b === 17 || b === 23) drop = 2;
  else if (b === 5 || b === 19 || b === 22) { if (r < .2) drop = b; const q = Math.random(); if (q < .1) pickup('apple', 1); else if (q < .16) pickup('mango', 1); }
  else if (isPlant(b)) { if (b === 32) { if (r < .2) pickup('wheat', 1); else if (r < .27) pickup('carrot', 1); } }
  else if (b === 140 || b === 142) drop = b - 1;
  else if (PLACEABLE.includes(b)) drop = b;
  if (drop != null) giveItem(drop, 1);
}
/* ---- v0.7: dynamite, boats, energy drink, compass ---- */
function igniteDynamite(x, y, z, t) {
  if (getB(x, y, z) !== 65) return;
  setBlock(x, y, z, 0);
  const m = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.04, 1.04), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  m.position.set(x + .5, y + .5, z + .5); scene.add(m); G.fuses.push({ x, y, z, t, m }); sfx('fuse');
}
function updateFuses(dt) {
  if (G.state !== 'playing') return;
  for (let i = G.fuses.length - 1; i >= 0; i--) {
    const f = G.fuses[i]; f.t -= dt; f.m.material.color.setHex(Math.floor(f.t * 6) % 2 ? 0xff3030 : 0xffffff);
    if (f.t <= 0) { scene.remove(f.m); G.fuses.splice(i, 1); explode(f.x, f.y, f.z); }
  }
}
function explode(x, y, z) {
  const R = 3, cx = x + .5, cy = y + .5, cz = z + .5; sfx('explode');
  burst(cx, cy, cz, '#ff9a2a', 26, 7, .22); burst(cx, cy, cz, '#555555', 18, 4, .2); burst(cx, cy, cz, '#ffd23a', 14, 9, .12);
  for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) {
    if (dx * dx + dy * dy + dz * dz > R * R + 1) continue;
    const bx = x + dx, by = y + dy, bz = z + dz, b = getB(bx, by, bz);
    if (!b || b === 14 || b === 13 || b === 36 || b === 37 || b === 59 || b === 20 || b === 21) continue;
    if (b === 65) { igniteDynamite(bx, by, bz, .3 + Math.random() * .3); continue; }
    if (isChest(b)) delete G.chests[bx + ',' + by + ',' + bz];
    setBlock(bx, by, bz, 0);
  }
  const dp = Math.hypot(P.pos.x - cx, P.pos.y + .9 - cy, P.pos.z - cz), reach = R + 3;
  if (dp < reach && !P.dead) { P.hurtCd = 0; hurtPlayer(Math.max(1, Math.round(16 * (1 - dp / reach))), { x: cx, z: cz }); }
  ents.forEach(e => { if (e.dead) return; const d = Math.hypot(e.pos.x - cx, e.pos.y - cy, e.pos.z - cz); if (d < reach) hurtEnt(e, Math.max(2, Math.round(20 * (1 - d / reach)))); });
}
function useBucket(k, hit) {
  G.placeCd = .4; if (!hit) return; const fl = ITEMS[k].bucket, x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz, c = getB(x, y, z);
  if (c !== 0 && !isPlant(c) && !isFluid(c)) return; if (!getChunk(x >> 4, z >> 4)) return;
  setBlock(x, y, z, fl); sfx('place'); P.swing = .6; if (G.finite) takeItem(k);
}
function throwOrb(k) {
  G.placeCd = .6; if (G.orbCd > 0) return; const d = lookDir(), px = P.pos.x + d.x * .6, py = P.pos.y + 1.5 + d.y * .6, pz = P.pos.z + d.z * .6;
  const m = new THREE.Mesh(new THREE.SphereGeometry(.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xb050ff })); m.position.set(px, py, pz); scene.add(m);
  G.orbs.push({ x: px, y: py, z: pz, vx: d.x * 24, vy: d.y * 24 + 2, vz: d.z * 24, m, t: 0 }); takeItem(k); P.swing = 1; G.orbCd = 1; sfx('swing');
}
function warpTo(x, y, z) {
  let bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
  for (let i = 0; i < 4; i++) if (!isSolid(getB(bx, by + i, bz)) && !isSolid(getB(bx, by + i + 1, bz))) { by += i; break; }
  for (let i = 0; i < 6 && !isSolid(getB(bx, by - 1, bz)) && getB(bx, by - 1, bz) !== 14; i++) by--;
  burst(P.pos.x, P.pos.y + 1, P.pos.z, '#b050ff', 22, 4, .12); P.pos.set(bx + .5, by + .02, bz + .5); P.vel.set(0, 0, 0); P.landV = 0;
  burst(P.pos.x, P.pos.y + 1, P.pos.z, '#d890ff', 22, 4, .12); sfx('warp');
}
function updateOrbs(dt) {
  if (G.orbCd > 0) G.orbCd -= dt; if (G.state !== 'playing' || G.paused) return;
  for (let i = G.orbs.length - 1; i >= 0; i--) {
    const o = G.orbs[i]; o.t += dt; let hit = false; const n = Math.max(1, Math.ceil(Math.hypot(o.vx, o.vy, o.vz) * dt / .25)), st = dt / n;
    for (let j = 0; j < n && !hit; j++) {
      const lx = o.x, ly = o.y, lz = o.z; o.x += o.vx * st; o.y += o.vy * st; o.z += o.vz * st; o.vy -= 20 * st;
      const b = getB(Math.floor(o.x), Math.floor(o.y), Math.floor(o.z));
      if (b !== 0 && !(b >= 30 && b <= 35) && !(b >= 42 && b <= 45)) { o.x = lx; o.y = ly; o.z = lz; hit = true; }
    }
    o.m.position.set(o.x, o.y, o.z); burst(o.x, o.y, o.z, '#c070ff', 1, .6, .07);
    if (hit) { scene.remove(o.m); G.orbs.splice(i, 1); if (!P.dead) warpTo(o.x, o.y, o.z); }
    else if (o.y < -12 || o.t > 6) { scene.remove(o.m); G.orbs.splice(i, 1); burst(o.x, Math.max(o.y, 0), o.z, '#7a34c8', 10, 3, .1); toast('🔮 The orb fizzled out', 1200); }
  }
}
function toggleBoat(k) {
  G.placeCd = .6;
  if (G.boat) { G.boat = null; if (G.boatM) G.boatM.visible = false; toast('🛶 You got out of the boat', 1200); return; }
  if (!P.inWater) { toast('🛶 Stand in water, then use the boat', 1700); return; }
  G.boat = ITEMS[k].boat; G.boatOut = 0; sfx('splash'); toast('🛶 Sailing! Use the boat again to get out', 1900);
  if (!G.boatM) {
    const g = new THREE.Group(), mk = (w, h, d, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); g.add(m); };
    mk(1.3, .18, 1.9, 0, 0, 0, 0x8a5a2b); mk(.14, .4, 1.9, -.62, .2, 0, 0xa47038); mk(.14, .4, 1.9, .62, .2, 0, 0xa47038); mk(1.3, .4, .14, 0, .2, -.88, 0xa47038); mk(1.3, .4, .14, 0, .2, .88, 0xa47038);
    G.boatM = g; scene.add(g);
  }
  G.boatM.children.forEach((c, i) => c.material.color.setHex(G.boat > 2 ? (i < 1 ? 0xaa2020 : 0xe84040) : (i < 1 ? 0x8a5a2b : 0xa47038))); G.boatM.visible = true;
}
function updateBoat(dt) {
  if (G.boost > 0) G.boost = Math.max(0, G.boost - dt);
  if (!G.boatM) return;
  if (G.state !== 'playing' || P.dead) { G.boat = null; G.boatM.visible = false; return; }
  if (G.boat) {
    if (!P.inWater) { G.boatOut += dt; if (G.boatOut > 1.2) { G.boat = null; G.boatM.visible = false; toast('🛶 The boat stayed in the water', 1400); return; } } else G.boatOut = 0;
    G.boatM.position.set(P.pos.x, P.pos.y + .05, P.pos.z); G.boatM.rotation.y = P.yaw;
  }
}
function drinkEnergy(k) {
  G.placeCd = .8; if (G.boost > 5) { toast('⚡ Already energised', 900); return; }
  startUseAnim(.9); G.boost = ITEMS[k].energy; takeItem(k); sfx('eat'); toast('⚡ Speed boost for ' + ITEMS[k].energy + 's', 1400);
}
function useCompass() {
  G.placeCd = .6; const dx = G.spawn.x - P.pos.x, dz = G.spawn.z - P.pos.z, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  const ang = Math.atan2(dx * cy - dz * sy, -dx * sy - dz * cy) * 180 / Math.PI, arrows = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'], a = arrows[((Math.round(ang / 45) % 8) + 8) % 8];
  toast(`🧭 X ${Math.floor(P.pos.x)}  Y ${Math.floor(P.pos.y)}  Z ${Math.floor(P.pos.z)}  •  Spawn ${a} ${Math.round(Math.hypot(dx, dz))}m`, 2600); sfx('pop');
}
/* ---- v0.7: Skywars loot chests ---- */
const LOOT = {
  junk: [['stick', 2, 5], ['feather', 1, 4], ['paper', 1, 3], ['cookie', 1, 3], [6, 8, 16], [2, 8, 16], ['bandage', 1, 1], ['egg', 1, 4], [5, 8, 16]],
  decent: [[7, 16, 32], [3, 16, 32], [8, 12, 24], ['bread', 2, 4], ['ironsword', 1, 1], ['pistol', 1, 1], ['medkit', 1, 1], ['energy', 1, 2], [65, 1, 2], ['lighter', 1, 1], ['goldapple', 1, 1], ['warporb', 1, 1]],
  great: [['diamondsword', 1, 1], ['sniper', 1, 1], ['rifle', 1, 1], ['shotgun', 1, 1], ['smg', 1, 1], ['goldapple', 2, 3], [65, 3, 5], ['medkit', 2, 3], ['speedboat', 1, 1], ['warporb', 1, 2]]
};
function rollLoot(R, w) {
  const r = R(), tier = r < w[0] ? 'junk' : r < w[0] + w[1] ? 'decent' : 'great', out = {}, plan = tier === 'junk' ? [['junk', 3]] : tier === 'decent' ? [['decent', 2], ['junk', 1]] : [['great', 2], ['decent', 2], ['junk', 1]];
  plan.forEach(([pool, n]) => { for (let i = 0, tries = 0; i < n && tries < 12; tries++) { const e = LOOT[pool][Math.floor(R() * LOOT[pool].length)]; if (out[e[0]]) continue; out[e[0]] = e[1] + Math.floor(R() * (e[2] - e[1] + 1)); i++; } });
  return out;
}
function skywarsLoot(seed) {
  const guarantee = o => { if (!Object.keys(o).some(k => /^\d+$/.test(k))) o[3] = 12 + Math.floor(Math.random() * 9); return o; };
  const R = rng(seed != null ? seed : Math.floor(Math.random() * 1e9));
  ((G.D && G.D.sw && G.D.sw.chests) || []).forEach(c => { G.chests[c[0] + ',' + c[1] + ',' + c[2]] = guarantee(rollLoot(R, c[3] >= 51 ? [.2, .4, .4] : [.45, .4, .15])); });
}
function useMedkit(k) {
  const f = ITEMS[k]; G.placeCd = .9;
  if (!G.finite) { startUseAnim(.8); toast('🩹 ' + f.n, 900); sfx('eat'); return; }
  if (P.hp >= 20) { toast('You are at full health', 900); G.placeCd = .5; return; }
  startUseAnim(.8); P.hp = Math.min(20, P.hp + f.heal); takeItem(k); sfx('coin'); toast('🩹 +' + f.heal / 2 + ' hearts', 900);
}
function eat(k) {
  const f = ITEMS[k]; G.placeCd = .9;
  if (!G.finite) { startUseAnim(.9); toast(`😋 ${f.i} ${f.n}`, 900); sfx('eat'); return; }
  if (P.food >= 20 && P.hp >= 20) { toast('You are not hungry', 900); G.placeCd = .5; return; }
  startUseAnim(.9); P.food = Math.min(20, P.food + f.f); P.hp = Math.min(20, P.hp + f.f * .4); takeItem(k); sfx('eat'); toast(`😋 ${f.i} +${f.f}`, 900);
}
function placeBlock(h, sel) {
  if (sel === 97 && !G.cgBuild) { G.placeCd = 1; toast('📜 Script Blocks only work while building a custom game: Custom Games → My Games → 🛠️ Build.', 4500); return; }
  if (G.finite && !(G.inv[sel] > 0)) return;
  let x = h.x + h.nx, y = h.y + h.ny, z = h.z + h.nz;
  if (isPlant(getB(h.x, h.y, h.z))) { x = h.x; y = h.y; z = h.z; }
  if (y < 0 || y >= H || !getChunk(x >> 4, z >> 4)) return;
  const cur = getB(x, y, z); if (cur !== 0 && cur !== 14 && cur !== 89 && !isPlant(cur)) return;
  if (!isRail(sel) && P.pos.x - .3 < x + 1 && P.pos.x + .3 > x && P.pos.y < y + 1 && P.pos.y + 1.8 > y && P.pos.z - .3 < z + 1 && P.pos.z + .3 > z) return;
  let put = sel; if (isRail(sel)) { if (!isSolid(getB(x, y - 1, z))) { toast('Rails need a solid block underneath', 1600); return; } put = railVar(sel, Math.abs(Math.sin(P.yaw)) > Math.abs(Math.cos(P.yaw))); }
  setBlock(x, y, z, put); sfx('place'); if (G.finite) takeItem(sel);
  G.placeCd = .2; P.swing = .6;
}

/* ---------------- One Block ---------------- */
const OB = [
  { n: '🌿 Plains', b: [1, 1, 2, 4, 5, 6, 2], mob: ['cow', 'pig', 'chicken', 'sheep', 'rabbit'] },
  { n: '⛏️ Caves', b: [3, 3, 3, 24, 25, 2, 3], mob: ['cow', 'chicken', 'frog'] },
  { n: '🏜️ Wasteland', b: [6, 18, 9, 15, 16, 6, 18], mob: ['sheep', 'cow', 'fox'] },
  { n: '🌴 Jungle', b: [23, 4, 22, 24, 25, 5, 4], mob: ['pig', 'chicken', 'panda', 'frog'] },
  { n: '💎 Treasure', b: [26, 27, 25, 12, 8, 29, 3], mob: ['cow', 'pig'] },
  { n: '❄️ Tundra', b: [9, 72, 15, 19, 9, 3, 90], mob: ['penguin', 'rabbit', 'fox'] },
  { n: '🍬 Candy Land', b: [69, 73, 81, 82, 70, 66, 67, 68], mob: ['rabbit', 'sheep'] },
  { n: '🏰 Castle', b: [8, 57, 3, 53, 63, 58, 7, 29], mob: ['horse', 'deer', 'fox'] },
  { n: '🔥 Inferno', b: [86, 85, 83, 84, 88, 59, 87], mob: [] },
  { n: '🌌 Obsidian Void', b: [59, 38, 12, 55, 54, 27, 56], mob: [] }
], OB_PH = 35, OB_WIN = OB.length * OB_PH, obPhase = n => OB[Math.min(OB.length - 1, Math.floor(n / OB_PH))];
function obBroken() { G.ob.n++; G.ob.t = .12; if (G.ob.n >= OB_WIN) { endGame(true, `You broke ${OB_WIN} blocks from a single block!`); return; } if (G.ob.n % OB_PH === 0) { toast('🌍 New phase: ' + obPhase(G.ob.n).n, 3000); sfx('check'); } }
function obPlace() {
  const ph = obPhase(G.ob.n);
  setBlock(32, 11, 32, ph.b[Math.floor(Math.random() * ph.b.length)]);
  if (ph.mob.length && Math.random() < .14 && ents.filter(e => !e.dead).length < 6) spawnMob(ph.mob[Math.floor(Math.random() * ph.mob.length)], 32.5, 12.05, 32.5);
}

/* ---------------- Mode logic ---------------- */
function swLogic(dt) {
  const S = G.sw;
  if (S.stage === 'game' && S.protT > 0) {
    S.protT -= dt; const c = Math.ceil(S.protT);
    if (S.protT > 0) { setBig(String(c)); if (c !== S.lastC) { S.lastC = c; sfx('count'); } }
    else { G.freeze = false; setBig(''); sfx('go'); toast('⚔️ Fight!', 1500); }
  } else if (S.stage === 'lobby') {
    const c = S.phase === 'count' ? S.left : 0;
    if (c > 0 && c <= 5) { setBig(String(c)); if (c !== S.lastC) { S.lastC = c; sfx('count'); } } else setBig('');
  }
  S.hudT -= dt; if (S.hudT <= 0) { S.hudT = .25; warHud(); }
}
function swGo(m) {
  const S = G.sw; if (!S || G.state !== 'playing') return;
  mpClear(); resetWorld(); G.chests = {}; setBig('');
  const D = G.D = generateFixed('skywars', m.map); processDirty(0, 0, 9999);
  const sl = D.sw.slots[m.slot % D.sw.slots.length]; G.spawn.set(sl[0], sl[1], sl[2]); P.pos.copy(G.spawn); P.vel.set(0, 0, 0);
  P.yaw = Math.atan2(sl[0] - 32, sl[2] - 32); P.pitch = 0; P.hp = 20; P.food = 20; P.dead = false; P.hurtCd = 1; $('#hurt').classList.remove('on');
  G.build = true; G.finite = true; G.hot = Array(9).fill(null); G.inv = {}; G.fx = {}; G.cgBuild = false; G.cgDef = null; G.cgOwner = false; G.cgScripts = new Map(); G.cgRuns = []; G.scriptOpen = false; G.slot = 0; G.mapName = D.mapName; setDaylight(D.day); applyFog();
  skywarsLoot(m.seed); Object.assign(S, { stage: 'game', protT: m.prot || 5, lastC: 0, total: m.n, alive: m.n, lastBy: '' }); G.freeze = true;
  refreshHotbar(); refreshHud(); sfx('go'); toast(`🏝️ ${D.mapName} — ${m.n} players. Loot the chests, then fight!`, 3800);
}
function swCrosshair(eye, dir, reach, wh) {
  let best = null, tm = wh ? Math.min(reach, wh.t || reach) : reach;
  MP.others.forEach((o, id) => { const pp = o.group.position, t = rayBox(eye, dir, { x: pp.x - .35, y: pp.y, z: pp.z - .35 }, { x: pp.x + .35, y: pp.y + 1.95, z: pp.z + .35 }); if (t !== null && t < tm) { tm = t; best = id; } });
  return best;
}
function modeLogic(dt) {
  const m = G.mode, alive = ents.filter(e => !e.dead && (e.kind === 'zombie' || (e.kind === 'bot' && !e.ally)));
  if (m === 'nights') ntTick(dt);
  if (m === 'war' && G.practice) { G.wbT -= dt; if (G.wbT <= 0 && alive.length < 4) { G.wbT = 3; spawnEnt('bot', 10.5 + Math.random() * 44, 11.05, 52.5, BOT_SKINS[Math.floor(Math.random() * BOT_SKINS.length)], { hp: 10, speed: 2.6, sight: 60, dmg: 2 }); } }
  if (m === 'survival' || m === 'peaceful' || m === 'creative') {
    G.spawnT -= dt;
    if (G.spawnT <= 0) {
      G.spawnT = 1.2; let land = 0, fish = 0;
      ents.forEach(e => { if (!e.dead) { if (e.kind === 'animal') land++; else if (e.kind === 'fish') fish++; } });
      if (land < 14 || fish < 10) { spawnAnimalNear(false); spawnAnimalNear(false); }
      ents.forEach(e => { if (!e.dead && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) > 100) killEnt(e, false); });
    }
    G.amb = (G.amb || 0) - dt;
    if (G.amb <= 0) { G.amb = 5 + Math.random() * 6; const a = ents.filter(e => !e.dead && e.kind === 'animal' && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < 22); if (a.length) sfx(a[Math.floor(Math.random() * a.length)].type); }
  }
  if (m === 'survival') {
    const ph = (G.time / DAY_LEN + 0.1) % 1; G.skyA = G.lockA != null ? G.lockA : ph * Math.PI * 2;
    const b = clamp(0.62 + Math.sin(G.skyA) * 0.6, 0.25, 1);
    setDaylight(b); const night = b < 0.5; G.label = night ? '🌙 Night' : '☀️ Day';
    G.spawnCd -= dt;
    if (night && alive.length < 7 && G.spawnCd <= 0) { G.spawnCd = 3; spawnZombieAround(18, 30, 2.6, 6); }
    if (b > 0.75) alive.forEach(e => { if (Math.random() < dt * .2) killEnt(e, false); });
  } else if (m === 'infection') {
    G.timer -= dt; G.infTick -= dt;
    if (G.infTick <= 0) { G.infTick = 9; if (alive.length < 16) spawnZombieFixed(12); }
    if (G.timer <= 0) endGame(true, 'You survived the infection!');
  } else if (m === 'skywars') {
    if (G.sw) swLogic(dt);
  } else if (m === 'bedwars') {
    if (!G.blueBed) G.respawn.length = 0;
    G.respawn = G.respawn.map(x => x - dt);
    if (G.allyResp) { G.allyResp = G.allyResp.map(x => x - dt); while (G.allyResp.length && G.allyResp[0] <= 0) { G.allyResp.shift(); if (G.redBed) spawnAlly(0); } }
    while (G.respawn.length && G.respawn[0] <= 0) { G.respawn.shift(); spawnBlue(); }
    if (!G.blueBed && alive.length === 0 && G.respawn.length === 0) endGame(true, 'Enemy bed destroyed and team eliminated!');
  } else if (m === 'oneblock') {
    if (G.ob.t > 0) { G.ob.t -= dt; if (G.ob.t <= 0) obPlace(); }
  } else if (m === 'parkour') {
    const pk = G.pk, cps = G.D.cps; pk.t += dt;
    for (let k = pk.cp + 1; k < cps.length; k++) {
      if (P.pos.z >= cps[k].z - .5 && Math.abs(P.pos.y - cps[k].y) < 2.5 && P.onGround) { pk.cp = k; pk.stage = k + 1; G.earned += 5; sfx('check'); toast(`🏁 Stage ${k + 1} / 14`, 1600); } else break;
    }
    if (P.pos.y < G.D.minY - 5 && !P.dead) { pk.deaths++; sfx('hurt'); respawnPlayer(); }
    if (P.onGround && P.pos.z >= G.D.fin.z - 2.6 && Math.abs(P.pos.y - G.D.fin.y - 1) < 1.5) endGame(true, `All 14 stages done in ${fmt(pk.t)} with ${pk.deaths} falls!`);
  } else if (m === 'hideseek') {
    const S = G.hs; S.t -= dt;
    if (S.phase === 'hide') {
      const c = Math.ceil(S.t); if (c !== S.lastC && c <= 5 && c > 0) { sfx('count'); S.lastC = c; }
      setBig(c > 0 ? String(c) : '');
      if (S.t <= 0) { S.phase = 'seek'; S.t = 90; G.freeze = false; $('#blind').classList.remove('on'); setBig(''); sfx('go'); toast(S.role === 'hider' ? '🔦 The seekers are loose — stay hidden!' : '🔦 Go find them all!', 2500); }
    } else if (S.t <= 0) endGame(S.role === 'hider', S.role === 'hider' ? 'You stayed hidden — you win!' : 'Time ran out — some hiders got away!');
    else if (S.role === 'seeker' && S.found >= S.total) endGame(true, 'You found every hider!');
  } else if (m === 'lobby') {
    const L = G.lobby; L.t -= dt; L.players = 1 + MP.others.size;
    if (!MP.room && !L.note && !MULTIPLAYER_URL) { L.note = true; toast('No online server set (MULTIPLAYER_URL) — you are alone in this lobby for now.', 4500); }
    const c = Math.ceil(L.t); if (c <= 10 && c > 0) { setBig(String(c)); if (c !== L.lastC) { L.lastC = c; sfx('count'); } } else setBig('');
    if (L.t <= 0) { const n = G.next; setBig(''); sfx('go'); startGame(n, true); }
  }
}

/* ---------------- Online: one persistent connection (accounts, friends, rooms) ---------------- */
const MP = { ws: null, id: null, others: new Map(), sendCd: 0, room: null, joined: false, denied: '', pending: null, joinedName: '', joinedKey: '', providers: {}, links: {}, friends: [], reqIn: [], reqOut: [], max: 100, retry: 0, linkMsg: '', emailSent: false };
const mpIn = () => !!(MP.ws && MP.ws.readyState === 1 && MP.room);
const mpSend = o => { if (MP.ws && MP.ws.readyState === 1) MP.ws.send(JSON.stringify(o)); };
function mpAdd(m) {
  if (MP.others.has(m.id)) return;
  const g = buildCharacter(getSkin(m.skin)), lbl = label(m.name || 'Player', m.ranks); g.add(lbl); scene.add(g);
  const ck = new THREE.Mesh(new THREE.BoxGeometry(1.012, 1.012, 1.012), new THREE.MeshBasicMaterial({ map: crackTex[0], transparent: true, depthWrite: false })); ck.visible = false; scene.add(ck);
  MP.others.set(m.id, { group: g, lbl, target: new V3(), yaw: 0, walk: 0, name: m.name || 'Player', ranks: m.ranks || [], crack: ck, mine: null });
}
function mpSetRanks(o, ranks) { o.ranks = ranks || []; o.group.remove(o.lbl); o.lbl = label(o.name, o.ranks); o.group.add(o.lbl); }
function mpClear() { MP.others.forEach(o => { scene.remove(o.group); if (o.crack) scene.remove(o.crack); }); MP.others.clear(); }
const sendPlay = p => mpSend({ t: 'play', mode: p.mode, team: p.team, skin: save.skin });
function mpPlay(mode, team) { MP.pending = { mode, team }; if (MP.joined) { sendPlay(MP.pending); MP.pending = null; } }
function mpLeave() { MP.pending = null; mpClear(); if (MP.room) { MP.room = null; mpSend({ t: 'menu' }); } }
const nameKey = n => normName(n);
function netStatus() {
  if (!MULTIPLAYER_URL) return { ok: false, text: 'No game server is set up. Open script.js and put your server address in MULTIPLAYER_URL (for example wss://your-server.onrender.com), then run server.js there.' };
  if (MP.denied) return { ok: false, text: 'The server refused your username: ' + MP.denied };
  if (MP.joined) return { ok: true, text: `Connected as ${MP.joinedName}.` };
  if (MP.failed) return { ok: false, text: `Cannot reach the server at ${MULTIPLAYER_URL}. Check that server.js is running and the address is correct. Retrying automatically…` };
  return { ok: false, text: 'Connecting to the server…' };
}
function netNote() {
  const el = $('#netNote'); if (!el) return; el.classList.remove('ok');
  if (!MULTIPLAYER_URL) el.textContent = 'Offline mode: no server set, so you play solo and Bloxen War is practice-only. Set MULTIPLAYER_URL to play with others.';
  else if (MP.denied) el.textContent = '⛔ ' + MP.denied;
  else if (MP.joined) { el.classList.add('ok'); el.textContent = `🟢 Online as ${MP.joinedName}: tap Play to join a game with other players.`; }
  else el.textContent = MP.failed ? '🟠 Waking up the server… (free hosting can take about a minute, retrying)' : '🟡 Connecting…';
  refreshStatusUi();
  cgOnNet();
  const n = MP.reqIn.length, bd = $('#friendBadge'); if (bd) { bd.textContent = n; bd.classList.toggle('hidden', !n); }
}
function wakeServer() { if (!MULTIPLAYER_URL) return; try { fetch(MULTIPLAYER_URL.replace(/^ws/, 'http'), { mode: 'no-cors', cache: 'no-store' }).catch(() => {}); } catch (e) {} } // pokes a sleeping free host awake
function netConnect(force) {
  if (!MULTIPLAYER_URL) { netNote(); return; }
  if (MP.ws && !force && (MP.ws.readyState === 0 || MP.ws.readyState === 1)) return;
  if (MP.ws) { const o = MP.ws; MP.ws = null; try { o.close(); } catch (e) {} }
  MP.joined = false; MP.room = null; MP.denied = ''; MP.id = null; netNote();
  wakeServer(); let ws; try { ws = MP.ws = new WebSocket(MULTIPLAYER_URL); } catch (e) { console.warn('Online unavailable', e); return; }
  const cto = setTimeout(() => { if (ws.readyState === 0) { try { ws.close(); } catch (e) {} } }, 7000); // don't hang for minutes on a sleeping server
  const nm = save.name, key = save.key || '';
  ws.onerror = () => { MP.failed = true; netNote(); };
  ws.onopen = () => { clearTimeout(cto); MP.retry = 0; MP.failed = false; ws.send(JSON.stringify({ t: 'join', name: nm, skin: save.skin, key, token: save.tokens[nameKey(nm)] || '' })); };
  ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } netMsg(m, ws, nm, key); };
  ws.onclose = () => {
    clearTimeout(cto); mpClear(); if (MP.ws !== ws) return; if (!MP.joined && !MP.denied) MP.failed = true; MP.ws = null; MP.joined = false; MP.room = null; netNote();
    if (!MP.denied || MP.maint) setTimeout(() => { if (!MP.ws) netConnect(); }, MP.maint ? 8000 : Math.min(4000, 700 + 500 * ++MP.retry));
  };
}
function netMsg(m, ws, nm, key) {
  if (m.t === 'hello') MP.id = m.id;
  else if (m.t === 'you') {
    updBack(); MP.joined = true; MP.joinedName = m.name; MP.joinedKey = key; MP.denied = ''; myRanks = m.ranks || []; save.name = m.name;
    if (m.token) save.tokens[nameKey(m.name)] = m.token; persist(); nameIn.value = save.name; previewName();
    if (m.joined) { MP.joinedAt = m.joined; if (!save.joined || m.joined < save.joined) { save.joined = m.joined; } } if (m.bio) save.bio = m.bio; else if (save.bio) mpSend({ t: 'bio', text: save.bio });
    MP.providers = m.providers || {}; MP.links = m.links || {}; MP.party = null; MP.restoreSent = false; setFriends(m.friends); friendsBackup((m.friends || {}).friends); MP.max = m.max || 100; netNote();
    if (G.state === 'playing' && save.skin === 'vip' && !canVip()) save.skin = 'rookie';
    if (MP.pending) { sendPlay(MP.pending); MP.pending = null; }
    if (myRanks.length && G.state === 'playing') chatSys('You joined as ' + rankText(myRanks) + '.');
  }
  else if (m.t === 'denied') { MP.denied = m.reason; MP.joined = false; MP.pending = null; myRanks = ranksForName(save.name); chatSys('⛔ ' + m.reason); toast('⛔ ' + m.reason, 6000); netNote(); refreshAccount(); }
  else if (m.t === 'room') { MP.room = m.mode; if (G.state === 'playing') chatSys(`🌐 Online: ${m.count} player${m.count === 1 ? '' : 's'} in this game.`); }
  else if (m.t === 'join') { mpAdd(m); if (m.team) mpSetTeam(MP.others.get(m.id), m.team); chatSys(`${m.name} joined.`); }
  else if (m.t === 'p') { const o = MP.others.get(m.id); if (o) { if (!o.group.position.lengthSq()) o.group.position.set(m.x, m.y, m.z); o.target.set(m.x, m.y, m.z); o.yaw = m.yaw; } }
  else if (m.t === 'b') { const old = getB(m.x, m.y, m.z); setBlock(m.x, m.y, m.z, m.id, true); if (m.id === 0 && old > 0 && G.state === 'playing' && Math.hypot(m.x - P.pos.x, m.z - P.pos.z) < 30) { burst(m.x + .5, m.y + .5, m.z + .5, BLOCKS[old] || '#aaa', 12, 3.5, .14); sfx('break', old); const o = [...MP.others.values()].find(q => q.mine && q.mine.x === m.x && q.mine.y === m.y && q.mine.z === m.z); if (o) { o.mine = null; o.crack.visible = false; } } }
  else if (m.t === 'crack') { const o = MP.others.get(m.id); if (o) { if (m.stop) { o.mine = null; o.crack.visible = false; } else { o.mine = { x: m.x, y: m.y, z: m.z, t: 1.2 }; o.crack.visible = true; o.crack.position.set(m.x + .5, m.y + .5, m.z + .5); o.crack.material.map = crackTex[Math.min(9, Math.floor(m.p * 10))]; } } }
  else if (m.t === 'rank') { if (m.id === MP.id) { myRanks = m.ranks || []; if (save.skin === 'vip' && !canVip()) save.skin = 'rookie'; persist(); } else { const o = MP.others.get(m.id); if (o) mpSetRanks(o, m.ranks); } }
  else if (m.t === 'chat') chatAdd(`${nameHtml(m.name, m.ranks)}: ${esc(m.text)}`);
  else if (m.t === 'update_notice') updNotice(m.secs, m.text);
  else if (m.t === 'update_cancel') updCancel();
  else if (m.t === 'kicked') updKicked(m.text);
  else if (m.t === 'maintenance') { MP.maint = true; $('#kickMsg').textContent = m.text || 'Bloxen.io is updating.'; $('#kickSub').textContent = 'Trying to reconnect automatically…'; kickScr.classList.remove('hidden'); }
  else if (m.t === 'sys') chatSys(m.text);
  else if (m.t === 'leave') { const o = MP.others.get(m.id); if (o) { chatSys(`${o.name} left.`); scene.remove(o.group); if (o.crack) scene.remove(o.crack); MP.others.delete(m.id); } }
  else if (m.t === 'sw') { if (G.sw) { Object.assign(G.sw, { phase: m.phase, left: m.left, n: m.n, alive: m.alive, total: m.total }); warHud(); } }
  else if (m.t === 'swgo') swGo(m);
  else if (m.t === 'swclear') mpClear();
  else if (m.t === 'swhurt') { if (G.sw && G.sw.stage === 'game' && G.state === 'playing' && !P.dead) { G.sw.lastBy = m.name; hurtPlayer(m.dmg, { x: m.kx, z: m.kz }); } }
  else if (m.t === 'swkill') { if (G.sw && G.state === 'playing') { G.earned += 5; G.kills++; toast(`⚔️ You eliminated ${m.name}! +5 BloxenCoin`, 2200); sfx('coin'); } }
  else if (m.t === 'swout') { if (G.sw && G.state === 'playing') endGame(false, `You were eliminated${m.by ? ' by ' + m.by : ''} — you finished #${m.place}.`); }
  else if (m.t === 'swend') { if (G.sw && G.state === 'playing') { setBig(''); endGame(!!m.win, (m.win ? 'Last one standing — you won the match! ' : `${m.winner || 'Nobody'} won the match. `) + 'Kills: ' + (m.board || []).map(b => `${b.name} ${b.kills}`).join(', ')); } }
  else if (m.t.startsWith('war') || m.t === 'pdead') warMsg(m);
  else if (m.t.startsWith('cg_')) cgNet(m);
  /* friends */
  else if (m.t.startsWith('party')) partyNet(m);
  else if (m.t === 'friends') { setFriends(m); friendsBackup(m.friends); }
  else if (m.t === 'presence') { const f = MP.friends.find(x => nameKey(x.name) === nameKey(m.name)); if (f) { f.online = m.online; f.mode = m.mode; f.ranks = m.ranks || f.ranks; renderFriends(); } }
  else if (m.t === 'friend_req') toast(`👥 ${m.from} sent you a friend request!`, 4500);
  else if (m.t === 'friend_err') { frMsg(m.reason); toast('👥 ' + m.reason, 3500); }
  else if (m.t === 'friend_info') { frMsg(m.text); toast('👥 ' + m.text, 3000); }
  /* account linking */
  else if (m.t === 'link_url') { accMsg('Opening the sign-in page… finish there, then come back.'); try { window.open(m.url, '_blank', 'noopener'); } catch (e) {} }
  else if (m.t === 'linked') { MP.links[m.provider] = m.label; MP.emailSent = false; accMsg(`✅ ${PROV[m.provider].n} linked: ${m.label}`); refreshAccount(); }
  else if (m.t === 'unlinked') { delete MP.links[m.provider]; accMsg(`${PROV[m.provider].n} unlinked.`); refreshAccount(); }
  else if (m.t === 'link_err') { MP.emailSent = false; accMsg('⚠️ ' + m.reason); refreshAccount(); }
  else if (m.t === 'email_sent') { MP.emailSent = true; accMsg(`📧 We sent a 6-digit code to ${m.email}.`); refreshAccount(); }
  else if (m.t === 'login_ok') { save.name = m.name; save.tokens[nameKey(m.name)] = m.token; persist(); nameIn.value = m.name; previewName(); accMsg(`✅ Logged in as ${m.name}.`); netConnect(true); }
}
function mpTick(dt) {
  if (mpIn() && (MP.sendCd -= dt) <= 0) { MP.sendCd = .1; MP.ws.send(JSON.stringify({ t: 'p', x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw })); }
  MP.others.forEach(o => {
    const before = o.group.position.clone(); o.group.position.lerp(o.target, Math.min(1, dt * 10)); o.group.rotation.y = o.yaw;
    const sp = before.distanceTo(o.group.position) / Math.max(dt, .001); o.walk += sp * dt * 2.2; animateLimbs(o.group.userData.limbs, o.walk, sp, false);
    if (o.mine) { o.mine.t -= dt; if (o.mine.t <= 0) { o.mine = null; o.crack.visible = false; } else { const L = o.group.userData.limbs; if (L && L.armR) L.armR.rotation.x = -1.2 + Math.sin(performance.now() / 70) * .7; } }
  });
}

/* ---------------- Chat ---------------- */
const chatLog = $('#chatlog');
function chatAdd(html) {
  const d = document.createElement('div'); d.className = 'cm'; d.innerHTML = html; chatLog.appendChild(d);
  while (chatLog.children.length > 8) chatLog.firstChild.remove();
  setTimeout(() => d.classList.add('old'), 9000);
}
const chatSys = t => chatAdd(`<i class="sys">${esc(t)}</i>`);
function openChat() {
  if (G.state !== 'playing' || G.chatOpen || G.invOpen || G.furnOpen || G.chestOpen) return;
  G.chatOpen = true; G.paused = true; mouse.left = mouse.right = false; if (!IS_TOUCH) document.exitPointerLock();
  show('#chatbox'); chatLog.classList.add('open'); $('#chatInput').focus();
}
function closeChat(send) {
  if (!G.chatOpen) return;
  const v = $('#chatInput').value.trim(); $('#chatInput').value = ''; $('#chatInput').blur();
  hide('#chatbox'); chatLog.classList.remove('open'); G.chatOpen = false; G.paused = false; if (!IS_TOUCH) canvas.requestPointerLock();
  if (send && v) sendChat(v);
}
function sendChat(v) {
  if (mpIn()) { MP.ws.send(JSON.stringify({ t: 'chat', text: v })); if (v[0] !== '/') chatAdd(`${nameHtml(save.name, myRanks)}: ${esc(v)}`); }
  else if (v[0] === '/') chatSys('Commands only work when you are online (set MULTIPLAYER_URL).');
  else chatAdd(`${nameHtml(save.name, myRanks)}: ${esc(v)}`);
}
$('#chatSend').onclick = () => closeChat(true);
$('#bChat').addEventListener('pointerdown', e => { e.preventDefault(); if (G.chatOpen) closeChat(false); else openChat(); });

/* ---------------- Start / quit ---------------- */
const INF_MAPS = { train: '🚆 Train Station', town: '🏚️ Ghost Town', yard: '📦 Cargo Yard' };
function loadMenuWorld() {
  SEED = Math.floor(Math.random() * 1e6); G.fixed = false;
  const sp = findSpawn(); loadAround(sp.x, sp.z, 3, 2);
  menuC = { x: sp.x + .5, y: Math.max(topBlock(sp.x, sp.z), SEA), z: sp.z + .5 };
  setDaylight(1); applyFog();
}
function enterLobby(m, t) { G.next = m; G.lobbyT = t || 60; startGame('lobby', true); }
function startGameNow(m, multi, cg) {
  if (save.skin === 'vip' && !canVip()) { save.skin = 'rookie'; persist(); }
  clearEnts(); resetWorld(); closeAllPanels(); $('#chatlog').innerHTML = '';
  if (G.fuses) G.fuses.forEach(f => scene.remove(f.m)); if (G.orbs) G.orbs.forEach(o => scene.remove(o.m)); $('#hud').classList.remove('nohud'); if (G.boatM) G.boatM.visible = false;
  G.mode = m; G.multi = !!multi; G.fixed = !['survival', 'peaceful', 'creative'].includes(m);
  G.build = !['parkour', 'lobby', 'hideseek', 'war'].includes(m); G.tools = ['survival', 'peaceful', 'oneblock', 'nights'].includes(m);
  Object.assign(G, { state: 'playing', paused: false, invOpen: false, furnOpen: false, chestOpen: false, practice: false, kills: 0, chests: {}, fuses: [], orbs: [], orbCd: 0, hideUI: false, wSprint: false, boat: null, boatOut: 0, boost: 0, cg: null, cgT: 0, cgDone: false, spMul: 1, lockA: null, gunCd: 0, trig: false, zoom: false, time: 0, slot: 0, third: false, earned: 0, kills: 0, blueBed: true, redBed: true, respawn: [], spawnCd: 0, spawnT: 0, timer: 120, infTick: 6, won: false, label: '', under: false, unT: 2, skyA: 1.2, mine: null, fuel: 0, freeze: false, dayFixed: 1, hs: null, ob: null, pk: null, lobby: null, D: null, mapName: '', amb: 3 });
  $('#underwater').classList.remove('on'); $('#blind').classList.remove('on'); setBig('');
  P.vel.set(0, 0, 0); P.gmul = 1; P.crouch = false; P.crouchT = 0; P.sprint = false; P.yaw = 0; P.pitch = 0; P.hp = 20; P.food = 20; P.dead = false; P.flying = false; P.hurtCd = 0; P.roll = 0; P.swing = 0; $('#hurt').classList.remove('on');
  G.hot = Array(9).fill(null); G.inv = {}; G.fx = {}; G.cgBuild = false; G.cgDef = null; G.cgOwner = false; G.cgScripts = new Map(); G.cgRuns = []; G.scriptOpen = false;
  if (m === 'creative') { G.finite = false; G.hot = [7, 3, 2, 1, 4, 5, 28, 8, 12]; }
  else if (m === 'survival' || m === 'peaceful' || m === 'oneblock') { G.finite = true; G.inv = { 7: 24, bread: 2, pick1: 1 }; G.hot[0] = 'pick1'; G.hot[1] = 7; G.hot[2] = 'bread'; }
  else if (m === 'war') { G.finite = false; G.hot = ['pistol', 'smg', 'rifle', 'shotgun', 'sniper', null, null, null, null]; }
  else if (m === 'nights') { G.finite = true; G.inv = { ironsword: 1, pick2: 1, 4: 8, coal: 5, 7: 16, apple: 3 }; G.hot = ['ironsword', 'pick2', 4, 'coal', 7, 'apple', null, null, null]; }
  else if (m === 'skywars') { G.finite = true; }
  else if (m === 'bedwars' || m === 'infection') { G.finite = true;[7, 3, 2, 8, 6, 10, 11, 12, 4].forEach((b, i) => { G.inv[b] = 64; G.hot[i] = b; }); }
  else G.finite = true;
  const swOn = m === 'skywars' && G.multi && !cg; G.sw = swOn ? { stage: 'lobby', phase: 'wait', left: 0, n: 0, alive: 0, total: 0, protT: 0, lastC: 0, hudT: 0 } : null; if (swOn) G.build = false;
  if (G.fixed) {
    const name = swOn ? 'lobby' : m === 'infection' ? (G.infMap = ['train', 'town', 'yard'][G.multi ? Math.floor(Date.now() / 300000) % 3 : Math.floor(Math.random() * 3)]) : m;
    if (m === 'infection') G.mapName = INF_MAPS[name];
    const opt = m === 'skywars' ? Math.floor(Math.random() * SW_NAMES.length) : m === 'bedwars' ? (G.multi ? Math.floor(Date.now() / 300000) % BW_NAMES.length : Math.floor(Math.random() * BW_NAMES.length)) : 0;
    const D = G.D = generateFixed(name, opt); processDirty(0, 0, 9999); if (D.mapName) G.mapName = D.mapName; else if (m !== 'infection') G.mapName = '';
    G.spawn.set(D.spawn[0], D.spawn[1], D.spawn[2]); P.yaw = D.yaw || 0;
    if (m === 'war') {
      G.war = null; G.practice = !G.multi; if (G.practice) G.team = 'red'; const s = warSpot(); G.spawn.set(s[0], s[1], s[2]); P.yaw = s[3];
      if (G.practice) { G.wbT = 0; for (let i = 0; i < 4; i++) spawnEnt('bot', 10.5 + i * 14, 11.05, 52.5, BOT_SKINS[Math.floor(Math.random() * BOT_SKINS.length)], { hp: 10, speed: 2.6, sight: 60, dmg: 2 }); }
    }
    setDaylight(D.day != null ? D.day : m === 'infection' ? (name === 'yard' ? .3 : .5) : 1); G.skyA = m === 'infection' ? .25 : 1.2;
    if (m === 'skywars') { if (!swOn) skywarsLoot(); // real players only: no bots
    } else if (m === 'bedwars') { G.bedRed = { x: 32, y: 11, z: 9 }; G.bwSize = BW_SIZE; G.allyResp = []; for (let i = 0; i < BW_SIZE - 1; i++) spawnAlly(i); for (let i = 0; i < BW_SIZE + 2; i++) spawnBlue(); }
    else if (m === 'oneblock') G.ob = { n: 0, t: 0 };
    else if (m === 'parkour') { G.pk = { stage: 1, cp: 0, t: 0, deaths: 0 }; }
    else if (m === 'lobby') G.lobby = { t: G.lobbyT || 60, players: 1, note: false, lastC: 0 };
    else if (m === 'hideseek') {
      const role = Math.random() < .6 ? 'hider' : 'seeker'; G.hs = { role, phase: 'hide', t: role === 'hider' ? 20 : 15, found: 0, total: 4, lastC: 0 };
      const spots = D.spots.slice().sort(() => Math.random() - .5), pool = BOT_SKINS;
      if (role === 'seeker') { G.freeze = true; $('#blind').classList.add('on'); for (let i = 0; i < 4; i++) { const s = spots[i]; spawnEnt('hider', s[0], 11.05, s[1], pool[Math.floor(Math.random() * pool.length)], { hp: 1 }); } }
      else for (let i = 0; i < 2; i++) spawnEnt('seeker', 30 + i * 4 + .5, 11.05, 28.5, getSkin('seeker'), { speed: 3.3, hp: 20 });
    }
    if (m === 'nights') ntStart();
    if (m === 'infection') for (let i = 0; i < 3; i++) spawnZombieFixed(10);
  } else {
    SEED = cg && cg.world ? cg.world.seed : multi ? 20261201 : Math.floor(Math.random() * 1e6); scLoad(cg && cg.world);
    const sp = findSpawn(); loadAround(sp.x, sp.z, 3, 2);
    const ps = pickSpawn(sp.x, sp.z); G.spawn.set(ps.x + .5, ps.y + 1.01, ps.z + .5);
    setDaylight(1); for (let i = 0; i < 40; i++) spawnAnimalNear(true);
  }
  applyFog(); P.pos.copy(G.spawn);
  if (playerModel) scene.remove(playerModel);
  playerModel = buildCharacter(getSkin(save.skin)); playerModel.visible = false; scene.add(playerModel);
  setHandSkin();
  hide('#menu'); hide('#pause'); hide('#end'); show('#hud'); refreshHotbar(); refreshHud(); flashItem();
  if (IS_TOUCH) { show('#touch'); show('#lookpad'); G.locked = true; try { const de = document.documentElement; if (de.requestFullscreen) de.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {}); } catch (e) {} }
  else canvas.requestPointerLock();
  if (cg) applyCustom(cg);
  if (G.multi && m !== 'lobby') mpPlay(cg && cg.sid ? 'custom:' + cg.sid : m, m === 'war' ? G.team : undefined);
  const mi = modeInfo(m); if (cg) toast('🎮 ' + cg.name + (cg.goal ? ' — ' + cg.goal : ''), 4500); else toast(swOn ? '🏠 Starting area — the match begins when enough real players are here' : m === 'lobby' ? '🏠 Starting area — the match begins when the timer ends' : (m === 'infection' || ((m === 'skywars' || m === 'bedwars') && G.mapName && !swOn)) ? `${mi.icon} ${mi.name} — ${G.mapName}` : `${mi.icon} ${mi.name}`, 2600);
}

/* ---------------- Loading screen (one per game mode) ---------------- */
const LOAD_TIPS = {
  nights: ['Right-click the campfire with logs or coal to feed it.', 'A bigger fire keeps the Monster Deer away.', 'Follow the arrow to find the lost kids.', 'Each saved kid makes the fire burn 12% slower.', 'Cobweb of trees? Chop logs for fuel.'],
  survival: ['Feed two cows wheat (or pigs carrots) to breed a baby.', 'Craft a Furnace from 8 stone to cook raw meat.', 'Zombies come out at night — build a shelter!', 'Better pickaxes mine rarer ores.'],
  peaceful: ['No monsters here — relax and build.', 'Right-click animals… with your sword, not your hand!', 'Jungles hide lots of apples and mangoes.'],
  creative: ['Double-tap Space to fly.', 'Every block is unlimited here.', 'Build something amazing for your friends.'],
  infection: ['Keep moving — the horde never sleeps.', 'Each match picks a different map.', 'Block doorways with bricks to slow zombies.'],
  skywars: ['Matches need at least 2 real players — wait in the starting area.', 'Every match picks one of 5 maps.', 'Open the chests on your island first, then bridge to the middle.', 'Knock opponents off the edge!'],
  bedwars: ['5 different maps — each match is a surprise.', 'Protect your bed — you cannot respawn without it.', 'Break the blue bed to win.', 'Wool and bricks make strong defences.'],
  hideseek: ['Hiders get 20 seconds to find a spot.', 'Seekers: check inside the houses.', 'Hedges and crates make great cover.'],
  parkour: ['14 stages — each one is harder than the last.', 'Hold Shift to sprint-jump long gaps.', 'You respawn at your last checkpoint.'],
  oneblock: ['Break the block — it regenerates forever.', '10 phases — every 35 blocks the world changes.', 'Reach 350 blocks to win.'],
  war: ['Red vs Blue: the team with the most kills when the clock ends wins.', 'Bloxen War only starts when real players are on both teams.', 'Press 1-5 to switch guns. Hold right-click to zoom with the sniper.', 'Headshots do 50% more damage.'],
  lobby: ['Waiting for other players to join…', 'Press Enter or T to chat.', 'The match starts when the timer reaches zero.']
};
let loadingRaf = 0, loadingOn = false;
function startGame(m, multi, cg) {
  if (loadingOn) return; loadingOn = true;
  if (G.state === 'playing') G.paused = true;
  const mi = m === 'lobby' ? { icon: '🏠', name: 'Starting Area' } : modeInfo(m), tips = LOAD_TIPS[m] || LOAD_TIPS.survival;
  { const la = $('#loadArt'), c3 = t3Make(m); if (c3) { c3.style.cssText = 'width:100%;height:100%;display:block'; la.innerHTML = ''; la.appendChild(c3); } else la.innerHTML = `<svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice">${MODE_ART[m] || MODE_ART.lobby}</svg>`; }
  $('#loadTitle').textContent = `${mi.icon} ${mi.name}`; $('#loadTip').textContent = '💡 ' + tips[Math.floor(Math.random() * tips.length)];
  if (cg) { $('#loadTitle').textContent = '🎮 ' + cg.name; $('#loadTip').textContent = '💡 ' + (cg.goal || cg.desc || ('Custom game by ' + (cg.author || 'a player'))); const th = cgThumbSrc(cg); if (th) $('#loadArt').innerHTML = '<img class="cg-load" alt="" src="' + th.replace(/"/g, '') + '">'; }
  const bar = $('#loadBar i'); bar.style.width = '0%'; show('#loading');
  const t0 = performance.now(), MIN = 2200;
  const tick = () => { bar.style.width = Math.min(95, (performance.now() - t0) / MIN * 100) + '%'; if (loadingOn) loadingRaf = requestAnimationFrame(tick); };
  loadingRaf = requestAnimationFrame(tick);
  setTimeout(() => {
    try { startGameNow(m, multi, cg); }
    catch (err) { console.error(err); loadingOn = false; cancelAnimationFrame(loadingRaf); hide('#loading'); quitToMenu(); return; }
    G.paused = true;
    setTimeout(() => { bar.style.width = '100%'; setTimeout(() => { loadingOn = false; cancelAnimationFrame(loadingRaf); hide('#loading'); G.paused = false; }, 250); }, Math.max(0, MIN - (performance.now() - t0)));
  }, 90);
}
function clearEnts() {
  ntCleanup(); G.cart = null;
  ents.forEach(e => scene.remove(e.group)); ents.length = 0;
  corpses.forEach(c => scene.remove(c.g)); corpses.length = 0; parts.forEach(p => scene.remove(p.m)); parts.length = 0;
  mpLeave();
}
function quitToMenu() {
  if (G.cgBuild && G.cgEd && G.cgEd.size + G.cgScripts.size > 0 && confirm('Save your build before leaving?')) scSaveBuild();
  bankCoins(); G.fx = {}; fxHud.style.display = 'none'; G.cg = null; G.lockA = null; G.spMul = 1; P.gmul = 1; G.state = 'menu'; if (!IS_TOUCH) document.exitPointerLock();
  clearEnts(); resetWorld(); closeAllPanels(); if (playerModel) { scene.remove(playerModel); playerModel = null; }
  G.paused = false; G.under = false; G.skyA = 1.2; G.freeze = false; G.mode = 'survival'; $('#underwater').classList.remove('on'); $('#blind').classList.remove('on'); $('#hurt').classList.remove('on'); setBig('');
  selBox.visible = false; crack.visible = false; hand.visible = false; hand2.visible = false;
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
  loadMenuWorld();
  hide('#pause'); hide('#end'); hide('#hud'); hide('#touch'); hide('#lookpad'); show('#menu'); $('#coinCount').textContent = save.coins;
}
function toggleSettings() {
  if (!$('#modal').classList.contains('hidden') && MP.modal === 'controls') { hide('#modal'); return; }
  if (!G.paused) { try { document.exitPointerLock(); } catch (e) {} pauseGame(); }
  openModal('controls');
}
function pauseGame() { if (G.state !== 'playing' || G.paused) return; G.paused = true; mouse.left = mouse.right = false; show('#pause'); }

/* ---------------- Keyboard / mouse input ---------------- */
addEventListener('keydown', e => {
  if (G.scriptOpen) return;
  if (G.chatOpen) { if (e.code === 'Enter') { e.preventDefault(); closeChat(true); } else if (e.code === 'Escape') closeChat(false); return; }
  keys[e.code] = true;
  if (G.state !== 'playing') return;
  if (e.code === 'KeyO' && !e.repeat) { e.preventDefault(); toggleSettings(); return; }
  if ((e.code === 'KeyE' || e.code === 'KeyB') && !e.repeat) { if (G.furnOpen) closeFurnace(); else if (G.chestOpen) closeChest(); else toggleInv(); return; }
  if (e.code === 'Escape' && G.furnOpen) { closeFurnace(); return; }
  if (e.code === 'Escape' && G.chestOpen) { closeChest(); return; }
  if (e.code === 'Escape' && G.invOpen) { toggleInv(false); return; }
  if (G.paused) return;
  if (e.code === 'Enter' || e.code === 'KeyT') { e.preventDefault(); openChat(); return; }
  if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
  if (e.code === 'Space' && !e.repeat) { const n = performance.now(); if (n - lastSpace < 300) toggleFly(); lastSpace = n; }
  if ((e.code === 'KeyV' || e.code === 'KeyP') && !e.repeat) G.third = !G.third;
  if (e.code === 'KeyW' && !e.repeat) { const n = performance.now(); if (n - lastW < 280) G.wSprint = true; lastW = n; }
  if (e.code === 'KeyR' && !e.repeat) { G.slot = (G.slot + (e.shiftKey ? 8 : 1)) % 9; refreshHotbar(); flashItem(); }
  if (e.code === 'KeyH' && !e.repeat) { G.hideUI = !G.hideUI; $('#hud').classList.toggle('nohud', G.hideUI); }
  if (e.code === 'KeyF' && !e.repeat) toggleFly();
  if (e.code === 'KeyM' && !e.repeat) { save.mute = !save.mute; persist(); showMute(); toast(save.mute ? '🔇 Sound off' : '🔊 Sound on', 900); }
  if (e.code.startsWith('Digit')) { const n = +e.code.slice(5); if (n >= 1 && n <= 9) { G.slot = n - 1; refreshHotbar(); flashItem(); } }
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyW') G.wSprint = false; });
addEventListener('blur', () => { G.wSprint = false; for (const k in keys) keys[k] = false; mouse.left = mouse.right = false; });
addEventListener('mousemove', e => {
  if (G.state !== 'playing' || G.paused || !G.locked || IS_TOUCH) return;
  const zs = (G.zoom || keys.KeyC ? .35 : 1) * (save.sens || 1); P.yaw -= e.movementX * 0.0022 * zs; P.pitch = clamp(P.pitch - e.movementY * 0.0022 * zs, -1.55, 1.55);
});
canvas.addEventListener('mousedown', e => {
  if (IS_TOUCH || G.state !== 'playing' || G.paused) return;
  if (!G.locked) { canvas.requestPointerLock(); return; }
  if (e.button === 0) mouse.left = true; if (e.button === 2) mouse.right = true;
});
addEventListener('mouseup', e => { if (IS_TOUCH) return; if (e.button === 0) mouse.left = false; if (e.button === 2) mouse.right = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (G.state !== 'playing' || G.paused) return; G.slot = (G.slot + (e.deltaY > 0 ? 1 : 8)) % 9; refreshHotbar(); flashItem(); }, { passive: true });
document.addEventListener('pointerlockchange', () => {
  G.locked = document.pointerLockElement === canvas;
  if (!G.locked && G.state === 'playing' && !G.invOpen && !G.furnOpen && !G.chestOpen && !G.chatOpen && !G.scriptOpen && !loadingOn && !IS_TOUCH) { G.paused = true; mouse.left = mouse.right = false; show('#pause'); }
});
$('#resumeBtn').onclick = () => { hide('#pause'); G.paused = false; if (!IS_TOUCH) canvas.requestPointerLock(); };
$('#quitBtn').onclick = quitToMenu;
$('#endBtn').onclick = quitToMenu;

/* ---------------- Touch controls ---------------- */
function bindHold(id, on, off) {
  const el = $(id);
  el.addEventListener('pointerdown', e => { e.preventDefault(); audio(); try { el.setPointerCapture(e.pointerId); } catch (x) {} on(); });
  if (off) ['pointerup', 'pointercancel'].forEach(t => el.addEventListener(t, e => { e.preventDefault(); off(); }));
}
bindHold('#bBreak', () => mouse.left = true, () => mouse.left = false);
bindHold('#bPlace', () => mouse.right = true, () => mouse.right = false);
bindHold('#bJump', () => keys.Space = true, () => keys.Space = false);
bindHold('#bDown', () => joy.crouch = true, () => joy.crouch = false);
$('#bJump').innerHTML = iconHtml('ui_jump'); $('#bDown').innerHTML = iconHtml('ui_crouch'); $('#bBreak').innerHTML = iconHtml('ui_mine'); $('#bPlace').innerHTML = iconHtml('ui_build');
bindHold('#bFly', toggleFly);
bindHold('#bInv', () => toggleInv());
bindHold('#bView', () => G.third = !G.third);
bindHold('#bPause', pauseGame);
const joyEl = $('#joy'), knob = $('#knob'); let joyId = null, jc = { x: 0, y: 0 };
function moveJoy(e) {
  let dx = (e.clientX - jc.x) / 50, dy = (e.clientY - jc.y) / 50; const m = Math.hypot(dx, dy);
  joy.sprint = m > 1.25; if (m > 1) { dx /= m; dy /= m; }
  joy.x = dx; joy.y = dy; knob.style.transform = `translate(${dx * 38}px,${dy * 38}px)`;
}
joyEl.addEventListener('pointerdown', e => { e.preventDefault(); joyId = e.pointerId; try { joyEl.setPointerCapture(e.pointerId); } catch (x) {} const r = joyEl.getBoundingClientRect(); jc = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; moveJoy(e); });
joyEl.addEventListener('pointermove', e => { if (e.pointerId === joyId) moveJoy(e); });
const endJoy = e => { if (e.pointerId !== joyId) return; joyId = null; joy.x = joy.y = 0; joy.sprint = false; knob.style.transform = ''; };
joyEl.addEventListener('pointerup', endJoy); joyEl.addEventListener('pointercancel', endJoy);
const lp = $('#lookpad'); let lookId = null, lx = 0, ly = 0;
lp.addEventListener('pointerdown', e => { if (lookId !== null) return; e.preventDefault(); lookId = e.pointerId; try { lp.setPointerCapture(e.pointerId); } catch (x) {} lx = e.clientX; ly = e.clientY; });
lp.addEventListener('pointermove', e => {
  if (e.pointerId !== lookId || G.paused) return;
  P.yaw -= (e.clientX - lx) * 0.0052; P.pitch = clamp(P.pitch - (e.clientY - ly) * 0.0052, -1.55, 1.55); lx = e.clientX; ly = e.clientY;
});
const endLook = e => { if (e.pointerId === lookId) lookId = null; };
lp.addEventListener('pointerup', endLook); lp.addEventListener('pointercancel', endLook);


/* ---------------- 3D thumbnails: a tiny software 3D renderer on a 2D canvas ---------------- */
const T3W = 320, T3H = 200;
const t3 = { polys: [], tf: { x: 0, y: 0, z: 0, ry: 0 } };
const rotP = (p, ax, a, c) => {
  const s = Math.sin(a), co = Math.cos(a); let [x, y, z] = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  if (ax === 'x') [y, z] = [y * co - z * s, y * s + z * co]; else if (ax === 'y') [x, z] = [x * co + z * s, -x * s + z * co]; else [x, y] = [x * co - y * s, x * s + y * co];
  return [x + c[0], y + c[1], z + c[2]];
};
function bx(x, y, z, w, h, d, col, o = {}) { // x,z = centre, y = bottom, in the current group's local space
  const X = c => /^#[0-9a-f]{3}$/i.test(c) ? '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c; if (typeof col === 'string') col = X(col); else col = { t: X(col.t), s: X(col.s), b: X(col.b) };
  const C = typeof col === 'string' ? { t: col, s: col, b: col } : col, tf = t3.tf, rots = o.rots || [], ctr = [x, y + h / 2, z];
  const V = [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]].map(([a, b, c]) => {
    let p = [x + a * w / 2, y + b * h, z + c * d / 2];
    for (const [ax, ang, pv] of rots) p = rotP(p, ax, ang, pv || ctr);
    p = rotP(p, 'y', tf.ry, [0, 0, 0]); return [p[0] + tf.x, p[1] + tf.y, p[2] + tf.z];
  });
  const F = [[4, 5, 6, 7, 't'], [0, 3, 2, 1, 'b'], [3, 7, 6, 2, 's'], [1, 5, 4, 0, 's'], [2, 6, 5, 1, 's'], [0, 4, 7, 3, 's']];
  const bc = [0, 1, 2].map(i => V.reduce((q, p) => q + p[i], 0) / 8);
  for (const f of F) { t3.polys.push({ bc, v: f.slice(0, 4).map(i => V[i]), c: C[f[4]], a: o.a == null ? 1 : o.a, bg: o.bg, glow: o.glow }); }
}
function t3Render(cv, sc, yawAdd = 0) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, k = W / T3W; t3.polys = []; t3.tf = { x: 0, y: 0, z: 0, ry: 0 };
  sc.build();
  const cam = sc.cam, yaw = cam.yaw + yawAdd, cp = cam.pitch, T = cam.t, dist = cam.dist;
  const pos = [T[0] + dist * Math.sin(yaw) * Math.cos(cp), T[1] + dist * Math.sin(cp), T[2] + dist * Math.cos(yaw) * Math.cos(cp)];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const fw = nrm(sub(T, pos)), rt = nrm([-fw[2], 0, fw[0]]), up = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]];
  const f = (cam.f || 330) * k, L = nrm([-.45, .85, .5]);
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, sc.bg[0]); gr.addColorStop(1, sc.bg[1]); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const out = [];
  for (const p of t3.polys) {
    const v = p.v, ce = [(v[0][0] + v[2][0]) / 2, (v[0][1] + v[2][1]) / 2, (v[0][2] + v[2][2]) / 2], e1 = sub(v[1], v[0]), e2 = sub(v[3], v[0]);
    let n = nrm([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
    if (dot(n, sub(ce, p.bc)) < 0) n = [-n[0], -n[1], -n[2]]; // outward normal
    const tc = sub(ce, pos); if (dot(n, tc) >= 0) continue; const dl = Math.max(0, dot(n, L));
    const pts = v.map(q => { const r = sub(q, pos), z = dot(r, fw); return z < .2 ? null : [W / 2 + f * dot(r, rt) / z, H * .52 - f * dot(r, up) / z]; });
    if (pts.some(q => !q)) continue; out.push({ pts, d: Math.hypot(...tc) - (p.bg ? 1e3 : 0), sh: p.glow ? 1.15 : .55 + .62 * dl, c: p.c, a: p.a });
  }
  out.sort((a, b) => b.d - a.d);
  for (const o of out) {
    g.globalAlpha = o.a; g.fillStyle = shadeHex(o.c, o.sh); g.beginPath(); g.moveTo(o.pts[0][0], o.pts[0][1]); for (let i = 1; i < 4; i++) g.lineTo(o.pts[i][0], o.pts[i][1]); g.closePath(); g.fill();
    if (o.a > .9) { g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = Math.max(.6, k); g.stroke(); }
  }
  g.globalAlpha = 1;
}
const plat = (x, z, w, d, top, side, y = -.7, h = .7) => bx(x, y, z, w, h, d, { t: top, s: side, b: side });
const shadow = (x, z, r = .8) => bx(x, .005, z, r * 2, .01, r * 1.4, '#000', { a: .28, bg: 1 });
function ch3(id, x, z, ry, pose = {}, S = 1) {
  const k = getSkin(id), e = new Set(k.extras || []), hc = k.hair || k.head, A = k.accent || '#fff', Gl = k.glow || '#fff', boots = k.boots || k.legs, helm = k.helm || null;
  const saved = t3.tf; t3.tf = { x: saved.x + x, y: saved.y + (pose.y || 0), z: saved.z + z, ry: ry };
  const R = (ax, ang, pv) => ang ? [[ax, ang, pv]] : [];
  shadow(0, 0, .7);
  bx(-.2, 0, 0, .38, .72, .38, k.legs, { rots: R('x', pose.ll || 0, [-.2, .72, 0]) }); bx(.2, 0, 0, .38, .72, .38, k.legs, { rots: R('x', pose.rl || 0, [.2, .72, 0]) });
  bx(-.2, 0, 0, .4, .2, .42, boots, { rots: R('x', pose.ll || 0, [-.2, .72, 0]) }); bx(.2, 0, 0, .4, .2, .42, boots, { rots: R('x', pose.rl || 0, [.2, .72, 0]) });
  bx(0, .72, 0, .8, .74, .42, k.torso);
  if (e.has('stripes') || e.has('gearchest') || e.has('armor')) bx(0, 1.0, .215, .46, .22, .02, e.has('gearchest') ? Gl : A, { glow: 1 });
  if (e.has('armor')) { bx(-.5, 1.35, 0, .34, .14, .46, A); bx(.5, 1.35, 0, .34, .14, .46, A); }
  if (e.has('cape')) bx(0, .55, -.27, .76, .95, .06, k.id === 'frost' ? '#9fe8ff' : A, { rots: R('x', .12, [0, 1.45, -.2]) });
  if (e.has('backpack')) bx(0, .78, -.36, .5, .6, .28, '#cfd2dc');
  if (e.has('tail')) bx(0, .75, -.32, .1, .1, .6, hc, { rots: [['x', .5, [0, .8, -.2]]] });
  if (e.has('wings')) { const wc = k.id === 'dragon' ? '#8a1d12' : '#ffffff'; bx(-.95, .85, -.3, 1.1, .9, .05, wc, { rots: [['y', .5, [-.4, 1, -.3]]] }); bx(.95, .85, -.3, 1.1, .9, .05, wc, { rots: [['y', -.5, [.4, 1, -.3]]] }); }
  const armBox = (sx, rot, hold) => {
    const px = sx * .56, rr = R('x', rot, [px, 1.46, 0]);
    bx(px, .72, 0, .34, .74, .34, k.arms, { rots: rr }); bx(px, .62, 0, .35, .16, .35, k.hand, { rots: rr });
    if (hold) hold(px, rr);
  };
  const w = pose.w, ra = pose.ra == null ? 0 : pose.ra;
  armBox(-1, pose.la || 0, pose.lw === 'glass' ? (px, rr) => { bx(px, .5, .1, .08, .08, .42, '#7a5a2a', { rots: rr }); bx(px, .5, .42, .3, .3, .05, 'rgba(0,0,0,0)', { rots: rr, a: 0 }); } : null);
  armBox(1, ra, (px, rr) => {
    if (w === 'sword') { bx(px, .55, .05, .14, .14, .2, '#a07818', { rots: rr }); bx(px, .6, .05, .34, .06, .08, '#d0a020', { rots: [['x', 0, [0, 0, 0]], ...rr] }); bx(px, .6, .2, .08, .06, .95, '#e8f0ff', { rots: rr }); }
    else if (w === 'gun') { bx(px, .1, .03, .13, .22, .12, '#2a2a30', { rots: rr }); bx(px, .38, .03, .12, .16, .62, '#2a2a30', { rots: [['x', 1.57, [px, .55, 0]], ...rr] }); }
    else if (w === 'pick') { bx(px, .55, .15, .09, .09, .9, '#8a5a2b', { rots: rr }); bx(px, .55, .9, .08, .08, .78, '#bfc8d4', { rots: [['x', 0, [0, 0, 0]], ...rr] }); bx(px, .62, .62, .09, .5, .09, '#bfc8d4', { rots: rr }); }
    else if (w === 'wand') { bx(px, .55, .1, .07, .07, .75, '#7a4a2a', { rots: rr }); bx(px, .55, .85, .14, .14, .14, '#ffe14d', { rots: rr, glow: 1 }); }
    else if (w === 'glass') { bx(px, .55, .1, .07, .07, .4, '#7a5a2a', { rots: rr }); bx(px, .53, .5, .3, .3, .06, '#bff0ff', { rots: rr, a: .7 }); }
  });
  const hy = 1.46;
  bx(0, hy, 0, .58, .58, .58, k.head);
  if (e.has('zombie') || k.zombie) bx(0, hy + .28, .30, .58, .02, .02, '#2a5a1a');
  if (e.has('hairlong')) bx(0, hy - .2, -.28, .62, .6, .1, hc);
  if (!e.has('helmet') && !helm) { bx(0, hy + .46, 0, .62, .16, .62, hc); bx(0, hy + .12, -.3, .62, .5, .06, hc); } else { bx(0, hy + .1, 0, .64, .56, .64, helm || k.torso); bx(0, hy + .02, .31, .5, .14, .02, '#111'); }
  const eye = e.has('glowEyes') || e.has('visor') ? Gl : '#161616';
  if (e.has('visor')) bx(0, hy + .26, .295, .5, .13, .02, Gl, { glow: 1 }); else { bx(-.14, hy + .28, .295, .1, .1, .02, eye, { glow: e.has('glowEyes') }); bx(.14, hy + .28, .295, .1, .1, .02, eye, { glow: e.has('glowEyes') }); bx(0, hy + .12, .295, .16, .04, .02, '#7a3a2a'); }
  if (e.has('eyepatch')) bx(-.14, hy + .27, .3, .13, .13, .02, '#111');
  if (e.has('pirate')) { bx(0, hy + .55, 0, .9, .1, .9, '#1a1a22'); bx(0, hy + .62, 0, .5, .22, .5, '#1a1a22'); bx(0, hy + .68, .26, .14, .14, .02, '#fff'); }
  if (e.has('catears')) { bx(-.2, hy + .56, 0, .18, .2, .1, hc); bx(.2, hy + .56, 0, .18, .2, .1, hc); }
  if (e.has('horns')) { bx(-.28, hy + .5, 0, .1, .3, .1, '#f0e0b0', { rots: [['z', .35, [-.28, hy + .5, 0]]] }); bx(.28, hy + .5, 0, .1, .3, .1, '#f0e0b0', { rots: [['z', -.35, [.28, hy + .5, 0]]] }); }
  if (e.has('unihorn')) bx(0, hy + .55, .2, .1, .5, .1, '#ffe14d', { rots: [['x', .4, [0, hy + .55, .2]]], glow: 1 });
  if (e.has('crown')) { bx(0, hy + .58, 0, .6, .14, .6, '#ffd23a'); for (const q of [-.22, 0, .22]) bx(q, hy + .7, .25, .1, .12, .1, '#ffd23a'); }
  if (e.has('halo')) { bx(0, hy + .8, .22, .6, .04, .06, '#ffe14d', { glow: 1 }); bx(0, hy + .8, -.22, .6, .04, .06, '#ffe14d', { glow: 1 }); bx(.22, hy + .8, 0, .06, .04, .5, '#ffe14d', { glow: 1 }); bx(-.22, hy + .8, 0, .06, .04, .5, '#ffe14d', { glow: 1 }); }
  if (e.has('antenna')) { bx(.2, hy + .56, 0, .05, .3, .05, '#9aa3b2'); bx(.2, hy + .84, 0, .1, .1, .1, Gl, { glow: 1 }); }
  if (e.has('plume')) bx(0, hy + .7, -.05, .12, .3, .4, A, {});
  if (e.has('crest')) bx(0, hy + .56, 0, .1, .24, .5, A);
  if (e.has('dome')) bx(0, hy - .06, 0, .82, .82, .82, '#bfeaff', { a: .35 });
  if (e.has('headdress')) { for (let i = 0; i < 4; i++) bx(0, hy + .58 - i * .15, 0, .66, .08, .66, i % 2 ? k.stripe || '#1e5bd6' : '#d4a017'); bx(-.34, hy - .2, 0, .1, .7, .5, '#d4a017'); bx(.34, hy - .2, 0, .1, .7, .5, '#d4a017'); }
  if (e.has('scarf')) { bx(0, 1.38, 0, .62, .14, .5, A); bx(-.3, 1.0, -.3, .12, .5, .1, A, { glow: 1 }); }
  if (e.has('collar') || e.has('collar')) bx(0, 1.4, 0, .7, .1, .54, k.collar || A);
  if (e.has('hat')) bx(0, hy + .55, 0, .8, .1, .8, '#2a2a40');
  t3.tf = saved;
}
// small prop helpers
const tree3 = (x, z, s = 1) => { bx(x, 0, z, .4 * s, 1.3 * s, .4 * s, '#6b4a2b'); bx(x, 1.0 * s, z, 1.5 * s, .8 * s, 1.5 * s, '#2f7d32'); bx(x, 1.7 * s, z, 1.0 * s, .8 * s, 1.0 * s, '#3a9a40'); bx(x, 2.4 * s, z, .5 * s, .5 * s, .5 * s, '#48b050'); };
const xtree3 = (x, z, s = 1) => { tree3(x, z, s); bx(x, 2.85 * s, z, .3 * s, .3 * s, .3 * s, '#ffd23a', { glow: 1 }); };
const pet3 = (x, z, c, a, s = 1, ry = 0) => { const sv = t3.tf; t3.tf = { x: sv.x + x, y: sv.y, z: sv.z + z, ry }; bx(0, .2 * s, 0, .5 * s, .36 * s, .8 * s, c); bx(0, .4 * s, .42 * s, .4 * s, .36 * s, .36 * s, c); bx(-.12 * s, .72 * s, .42 * s, .1 * s, .14 * s, .1 * s, a); bx(.12 * s, .72 * s, .42 * s, .1 * s, .14 * s, .1 * s, a); for (const [dx, dz] of [[-.15, -.28], [.15, -.28], [-.15, .28], [.15, .28]]) bx(dx * s, 0, dz * s, .12 * s, .2 * s, .12 * s, a); t3.tf = sv; };
const present3 = (x, z, c, s = .6) => { bx(x, 0, z, s, s, s, c); bx(x, 0, z, s * 1.02, s, s * .18, '#ffd23a'); bx(x, 0, z, s * .18, s * 1.02, s * 1.02, '#ffd23a'); };
const cloud3 = (x, y, z, s = 1) => { bx(x, y, z, 1.6 * s, .45 * s, .9 * s, '#fff'); bx(x + .3 * s, y + .3 * s, z, .9 * s, .4 * s, .7 * s, '#fff'); };
const T3 = (build, bg, cam) => ({ build, bg, cam: Object.assign({ yaw: .42, pitch: .3, dist: 9.8, t: [0, .75, 0], f: 330 }, cam || {}) });
const SCENES3 = {
  skywars: T3(() => { plat(0, 0, 6, 4, '#5fae3b', '#7a5233'); plat(0, 0, 4.2, 2.8, '#6b6b72', '#5a5a62', -1.5, .8); plat(0, 0, 2.2, 1.6, '#6b6b72', '#4a4a52', -2.3, .8); cloud3(-3.6, -.2, -2, 1.1); cloud3(3.8, .8, -2.4, 1); cloud3(2, -1.2, 2.6, .9); tree3(-2.3, -1.2, .7);
    ch3('ninja', -1.3, .2, 1.25, { ra: -1.9, w: 'sword', la: .5, ll: .4, rl: -.3 }); ch3('galaxy', 1.3, .1, -1.25, { ra: -.5, la: -.4, w: 'sword', ll: -.2, rl: .3 }); bx(0, 1.15, .1, .08, .5, .08, '#ffe14d', { glow: 1, rots: [['z', .9, [0, 1.4, .1]]] }); }, ['#4aa8ff', '#cfeeff']),
  bedwars: T3(() => { plat(0, 0, 7, 4.5, '#8a8a90', '#5a5a62'); bx(-.1, 0, .1, 1.5, .4, .8, '#e03a3a'); bx(-.55, .4, .1, .6, .18, .6, '#fff'); bx(-.1, 0, .1, 1.5, .1, .8, '#6a4a2b', { }); bx(2.6, 0, -1, 1.2, 1.4, 1.2, '#8a5a33'); bx(-2.8, 0, -1.3, 1.2, 2.2, 1.2, '#6a6a72');
    ch3('pirate', -1.6, 1.0, .9, { ra: -1.6, w: 'sword', la: .3, rl: .3, ll: -.3 }); ch3('robot', 1.7, .7, -.9, { ra: -.6, la: -.9, ll: .3, rl: -.2 }); }, ['#2a2048', '#6a4a9a']),
  war: T3(() => { plat(0, 0, 7, 4.5, '#7a7a80', '#55555a'); bx(0, 0, -1.6, 1.6, .9, .5, '#8a6a3a'); bx(-2.6, 0, -.8, .8, 1.2, .8, '#5a6a4a'); bx(2.8, 0, -.9, .9, 1.0, .9, '#5a6a4a');
    ch3('samurai', -1.9, .5, 1.1, { ra: -1.55, la: -1.35, w: 'gun', rl: .3, ll: -.3 }); ch3('robot', 1.9, .4, -1.1, { ra: -1.55, la: -1.35, w: 'gun', rl: -.3, ll: .3 }); for (const x of [-.8, -.2, .5]) bx(x, 1.35, .4, .22, .08, .08, '#ffe14d', { glow: 1 }); }, ['#20283a', '#5a4a6a']),
  infection: T3(() => { plat(0, 0, 7, 4.5, '#4a5a3a', '#2f3a24'); bx(-2.8, 0, -1.2, .4, 1.8, .4, '#3a2a1a'); bx(2.8, 0, -1.4, 1.4, 1.2, 1.0, '#555'); const z = (x, zz, r) => ch3('zombie', x, zz, r, { ra: -1.5, la: -1.5, rl: .35, ll: -.35 });
    ch3('astro', -1.6, .7, .9, { ra: -1.55, w: 'gun', la: -.2, rl: .2, ll: -.2 }); z(1.4, .1, -1.0); z(2.7, 1.0, -1.3); z(.8, -1.2, -.7); }, ['#14301a', '#3a5a3a']),
  hideseek: T3(() => { plat(0, 0, 7, 4.5, '#5fae3b', '#7a5233'); const bush = (x, z) => { bx(x, 0, z, 1.5, 1.1, 1.2, '#2f7d32'); bx(x, 1.0, z, 1.1, .5, .9, '#3a9a40'); }; bush(-1.9, -.2); tree3(2.9, -1.4, .9);
    ch3('neko', -1.9, -.9, 0, { y: 0, ra: -.2, la: .2 }, 1); ch3('wizard', 1.4, .8, -.9, { ra: -1.3, w: 'glass', la: .3, rl: .3, ll: -.2 }); }, ['#7ec8ff', '#d8f4ff']),
  parkour: T3(() => { const P = (x, y, z, w, c) => bx(x, y, z, w, .5, w, { t: c, s: '#6a4a8a', b: '#6a4a8a' }); P(-3, -.4, .2, 1.6, '#5ae0ff'); P(-.8, .2, -.4, 1.5, '#7dff5a'); P(1.6, .8, .2, 1.5, '#ffd23a'); P(3.7, 1.4, -.5, 1.6, '#ff7ab8'); for (const [x, y] of [[-1.9, .9], [.4, 1.5]]) bx(x, y, 0, .22, .22, .22, '#ffe14d', { glow: 1 });
    ch3('unicorn', 1.55, .2, .6, { y: 1.3, ra: -2.6, la: -2.6, ll: .5, rl: -.5 }); }, ['#6a3aff', '#ff9ad8'], { t: [.5, 1.2, 0], dist: 11 }),
  oneblock: T3(() => { plat(0, 0, 6, 4, '#8fd0ff', '#6fb8e8', -.2, .2); bx(0, 0, 0, 1.5, 1.5, 1.5, { t: '#5fae3b', s: '#7a5233', b: '#7a5233' }); bx(-1.1, 1.25, .4, .35, .35, .35, '#ffd23a'); cloud3(-3.4, 0, -1.8); cloud3(3.2, 1, -1.5, 1.1);
    ch3('pharaoh', 2.0, 1.0, -.8, { ra: -2.2, w: 'pick', la: .4, rl: .3, ll: -.3 }, 1); }, ['#4aa8ff', '#e8f6ff'], { t: [0, .9, 0] }),
  survival: T3(() => { plat(0, 0, 7, 4.5, '#5fae3b', '#7a5233'); tree3(-3, -1, 1.1); tree3(3.1, -1.5, 1); bx(-1.2, 0, 1.2, .5, .5, .5, '#7a7a82'); bx(1.4, 0, -1, .5, .5, .5, '#2a2a2e'); bx(-.8, 0, -1.2, .5, .5, .5, '#ffb03a');
    ch3('dragon', .2, .6, .5, { ra: -1.9, w: 'pick', la: .4, rl: .3, ll: -.3 }); }, ['#7ec8ff', '#e0f4ff']),
  peaceful: T3(() => { plat(0, 0, 7, 4.5, '#6fd04a', '#7a5233'); tree3(3.1, -1.4, 1); const fl = (x, z, c) => { bx(x, 0, z, .07, .4, .07, '#3f8a2a'); bx(x, .4, z, .22, .22, .22, c); }; fl(-2.5, 1.2, '#ff5a8a'); fl(-1.9, 1.6, '#ffd23a'); fl(2.2, 1.5, '#ff7a3a');
    bx(-1.7, 0, -.2, 1.4, .8, .7, '#f4f4f4'); bx(-1.0, .4, -.2, .6, .6, .6, '#f4f4f4'); bx(-1.5, 0, 0, .3, .8, .02, '#222', { }); bx(-1.1, .5, .12, .2, .2, .02, '#222'); for (const [dx, dz] of [[-2.2, -.4], [-2.2, .1], [-1.2, -.4], [-1.2, .1]]) bx(dx, -.0, dz, .2, .35, .2, '#ddd');
    ch3('angel', .9, .5, -.5, { ra: -.5, la: -.4, rl: .2, ll: -.2 }); }, ['#9adfff', '#f0fbff']),
  creative: T3(() => { plat(0, 0, 7, 4.5, '#cfd2dc', '#a0a4b0'); const B = (x, y, z, c) => bx(x, y, z, 1, 1, 1, c); B(-2.4, 0, -.6, '#e03a3a'); B(-2.4, 1, -.6, '#e03a3a'); B(-1.4, 0, -.6, '#3a7be0'); B(-3.4, 0, -.6, '#ffd23a'); B(2.6, 0, -.6, '#58b030'); B(2.6, 1, -.6, '#58b030'); B(2.6, 2, -.6, '#ffd23a', {}); B(1.6, 0, -.6, '#b060ff');
    ch3('wizard', 0, .9, .1, { ra: -1.6, w: 'wand', la: .3, rl: .2, ll: -.2 }); bx(-.7, 1.9, .2, .18, .18, .18, '#ffe14d', { glow: 1 }); bx(.8, 2.1, .1, .14, .14, .14, '#ff7ab8', { glow: 1 }); }, ['#2a2f55', '#6a5a9a']),
  lobby: T3(() => { plat(0, 0, 8, 4.5, '#5fae3b', '#7a5233'); bx(-.8, 0, -1.4, 1.6, 1.4, .8, '#8a8a90'); bx(0, 0, -1.4, .8, 2.2, .8, '#3aa0e0'); tree3(3.6, -1.4, .9); tree3(-3.6, -1.4, .9);
    ch3('neko', -2.2, .7, .5, { ra: -2.4, la: .2 }, 1); ch3('ninja', -.8, .9, .15, { ra: -.3 }); ch3('galaxy', .7, .9, -.15, { la: -.3 }); ch3('pirate', 2.1, .7, -.5, { la: -2.4, ra: .2 }); }, ['#7ec8ff', '#e0f4ff'], { dist: 10.4 }),
  nights: T3(() => {
    plat(0, 0, 8, 4.8, '#2f6a3a', '#1f4a2a'); tree3(-3.6, -1.3, 1.3); tree3(3.8, -1.5, 1.1); tree3(-2.4, -2.1, .9); tree3(1.2, -2.3, 1);
    bx(-.2, 0, .2, .8, .14, .14, '#5a3a1c', { rots: [['y', .6]] }); bx(.2, 0, .2, .8, .14, .14, '#4a2f16', { rots: [['y', -.6]] });
    bx(0, .1, .2, .5, .9, .5, '#ff7a1a', { glow: 1 }); bx(0, .2, .2, .3, .9, .3, '#ffc83a', { glow: 1 }); bx(0, .35, .2, .14, .6, .14, '#fff2a0', { glow: 1 });
    bx(2.5, .9, -.8, 1.3, .7, .6, '#1c1416'); [[-.5, -.2], [-.5, .2], [.5, -.2], [.5, .2]].forEach(p => bx(2.5 + p[0], 0, -.8 + p[1], .16, .9, .16, '#120c0e'));
    bx(1.7, 1.4, -.8, .5, .7, .34, '#1c1416'); bx(1.45, 1.9, -.8, .44, .4, .34, '#2a1c1e'); bx(1.3, 1.95, -.9, .08, .08, .08, '#ff2a2a', { glow: 1 }); bx(1.3, 1.95, -.7, .08, .08, .08, '#ff2a2a', { glow: 1 });
    bx(1.5, 2.2, -.95, .07, .9, .07, '#d8d0b0'); bx(1.5, 2.2, -.65, .07, .9, .07, '#d8d0b0'); bx(1.5, 2.9, -.95, .07, .5, .07, '#d8d0b0');
    ch3('rookie', -1.3, .9, .5, { ra: -.5, la: -1.4, rl: .2, ll: -.2 }, .8); ch3('neko', .9, 1.2, -.3, { la: -.4, ra: -1.2 }, .8);
  }, ['#0a0d28', '#2a2f6a'], { yaw: .35 }),
};
const t3Cache = {};
function t3Make(id, yawAdd = 0, w = 320, h = 200) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const sc = SCENES3[id] || SCENES3.lobby; try { t3Render(cv, sc, yawAdd); } catch (e) { return null; } return cv; }
function t3Mount(cv, id) {
  const sc = SCENES3[id] || SCENES3.lobby; let raf = 0, t0 = 0;
  const draw = a => { try { t3Render(cv, sc, a); } catch (e) {} };
  draw(0); cv.dataset.t3 = '1';
  const btn = cv.closest('.mode');
  if (btn) {
    btn.addEventListener('mousemove', e => { const r = btn.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; btn.style.transform = `perspective(700px) rotateY(${(x * 12).toFixed(1)}deg) rotateX(${(-y * 10).toFixed(1)}deg) translateY(-3px)`; });
    btn.addEventListener('mouseleave', () => { btn.style.transform = ''; });
    const loop = now => { t0 = t0 || now; draw(Math.sin((now - t0) / 650) * .5); raf = requestAnimationFrame(loop); };
    btn.addEventListener('mouseenter', () => { t0 = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); });
    btn.addEventListener('mouseleave', () => { cancelAnimationFrame(raf); draw(0); });
  }
}

/* ---------------- Menu UI ---------------- */
$('#modes').innerHTML = MODES.map(m => `<button class="mode" data-m="${m.id}"><canvas class="t3" width="320" height="200" data-m="${m.id}"></canvas><b>${m.icon} ${m.name}</b><small>${m.desc}</small></button>`).join('');
$$('#modes canvas.t3').forEach(cv => t3Mount(cv, cv.dataset.m));
function selectMode(id) { G.selMode = id; $$('.mode').forEach(b => b.classList.toggle('sel', b.dataset.m === id)); }
$$('.mode').forEach(b => b.onclick = () => selectMode(b.dataset.m)); selectMode('survival');
const nameIn = $('#nameInput'), keyIn = $('#keyInput');
nameIn.value = save.name; keyIn.value = save.key || '';
function previewName() {
  const n = cleanName(nameIn.value), ok = validName(n);
  $('#rankPrev').innerHTML = ok ? rankBadge(ranksForName(n)) : '';
  $('#nameErr').textContent = !ok ? 'Username: 3–16 letters, numbers, spaces or _' : isOwnerName(n) ? 'Reserved name: online, the server needs the owner key (enter it in the key box).' : '';
}
nameIn.addEventListener('input', previewName); previewName();
function commitName() {
  const n = cleanName(nameIn.value);
  if (!validName(n)) { previewName(); nameIn.focus(); return false; }
  const k = keyIn.value.trim(), changed = n !== save.name || k !== (save.key || '') || n !== MP.joinedName;
  save.name = n; save.key = k; persist(); myRanks = ranksForName(n);
  if (MULTIPLAYER_URL && changed && (n !== MP.joinedName || k !== MP.joinedKey || MP.denied)) { MP.pending = null; netConnect(true); }
  return true;
}
let BW_SIZE = 1;
function bwPick() {
  let o = $('#bwPick'); if (!o) { o = document.createElement('div'); o.id = 'bwPick'; document.body.appendChild(o); }
  o.innerHTML = `<div class="bwbox"><h3>🛏️ Bedwars</h3><p>Choose your team size</p><div class="bwopts"><button class="btn" data-n="1">🧍 Solo<small>You vs 3 bots</small></button><button class="btn" data-n="2">👥 Duos<small>You + 1 ally vs 4 bots</small></button><button class="btn" data-n="3">👨‍👩‍👦 Trios<small>You + 2 allies vs 5 bots</small></button></div><button class="btn sm" id="bwCancel">Cancel</button></div>`; o.classList.remove('hidden');
  o.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { o.classList.add('hidden'); playMode('bedwars', +b.dataset.n); }); $('#bwCancel').onclick = () => o.classList.add('hidden');
}
function playMode(mode, size) {
  if (!commitName()) return false; audio();
  if (mode === 'bedwars') { if (size === undefined) { bwPick(); return false; } BW_SIZE = size; } else BW_SIZE = 1;
  if (mode === 'war') {
    show('#teams'); refreshStatusUi(); if (MULTIPLAYER_URL && !MP.joined && !MP.denied) netConnect(); return true;
  }
  if (mode === 'nights') { if (!IS_TOUCH) canvas.requestPointerLock(); startGame('nights', false); return true; }
  if (mode === 'skywars' && MULTIPLAYER_URL && !MP.joined && !MP.denied) netConnect();
  if (!IS_TOUCH) canvas.requestPointerLock();
  if (mode === 'bedwars') { enterLobby('bedwars', 10); return true; }
  const online = !!MULTIPLAYER_URL; // startGameNow joins the shared room for this mode (others who tap Play join the same game)
  startGame(mode, online); return true;
}
function startPractice() { hide('#teams'); G.team = 'red'; if (!IS_TOUCH) canvas.requestPointerLock(); startGame('war', false); }
$('#warPractice').onclick = startPractice;
function startWar(team) { if (!MP.joined) { refreshStatusUi(); return; } hide('#teams'); save.team = team; persist(); G.team = team; if (!IS_TOUCH) canvas.requestPointerLock(); startGame('war', true); }
$('#teamRed').onclick = () => startWar('red'); $('#teamBlue').onclick = () => startWar('blue'); $('#teamClose').onclick = () => hide('#teams');
$('#playBtn').onclick = () => playMode(G.selMode);
$('#friendsBtn').onclick = () => openModal('friends');
$('#petsBtn').onclick = () => openModal('pets'); $('#partyBtn').onclick = () => openModal('friends'); $('#pSaveBuild').onclick = () => scSaveBuild();
$('#wheelBtn2').onclick = () => openModal('wheel'); $('#nyBtn').onclick = () => openModal('newyear');
$('#pFriends').onclick = () => openModal('friends');

$('#settingsBtn').onclick = e => { e.stopPropagation(); $('#settingsMenu').classList.toggle('hidden'); };
addEventListener('click', () => $('#settingsMenu').classList.add('hidden'));
$$('#settingsMenu li[data-modal]').forEach(li => li.onclick = () => openModal(li.dataset.modal));
const muteLi = $('#muteLi'); const showMute = () => muteLi.innerHTML = save.mute ? '🔇 <span>Sound: Off</span>' : '🔊 <span>Sound: On</span>';
muteLi.onclick = e => { e.stopPropagation(); save.mute = !save.mute; persist(); showMute(); if (!save.mute) { audio(); sfx('coin'); } }; showMute();
$('#modalClose').onclick = () => hide('#modal');
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') hide('#modal'); });

const skinSvg = (id, vb) => `<svg viewBox="${vb}">${fig(id, 0, 0, 1)}</svg>`;
let lastProfSkin = null;
function refreshProfBtn() { const sk = save.skin + '|' + (myRanks || []).join(','); if (sk === lastProfSkin) return; lastProfSkin = sk; const el = $('#profAv'); if (el) el.innerHTML = skinSvg(save.skin, '-14 -21 28 46'); }
function buildProfile(body) {
  const ts = MP.joinedAt || save.joined || Date.now(), d = new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  body.innerHTML = `<div class="prof"><div class="prof-av">${skinSvg(save.skin, '-17 -22 34 47')}</div><div><div class="prof-name">${esc(save.name)} ${rankBadge(myRanks)}</div><small>📅 Joined ${esc(d)}</small><small>🪙 ${save.coins} BloxenCoin</small><small>${MP.joined ? '🟢 Online' : '⚪ Offline'}</small></div></div>
    <label for="bioIn"><b>📝 Bio</b> <small>(up to 140 characters)</small></label><textarea id="bioIn" maxlength="140" placeholder="Tell other players about yourself…">${esc(save.bio || '')}</textarea>
    <button class="prof-btn" id="bioSave">Save bio</button> <small id="bioMsg"></small>`;
  $('#bioSave').onclick = () => { save.bio = $('#bioIn').value.replace(/[<>]/g, '').slice(0, 140); persist(); if (MP.joined) mpSend({ t: 'bio', text: save.bio }); $('#bioMsg').textContent = MP.joined ? '✅ Saved to your account' : '✅ Saved on this device (it syncs when you connect)'; };
}
function openModal(key) {
  $('#modalTitle').textContent = key === 'controls' ? '⚙️ Settings & Controls' : key === 'profile' ? '👤 Your profile' : key === 'pets' ? '🐾 Your pets' : key === 'newyear' ? '🎆 New Year Rewards' : key === 'wheel' ? '🎡 Spin the Wheel' : t(key);
  const body = $('#modalBody'); MP.modal = key;
  if (key === 'friends') { buildFriends(body); }
  else if (key === 'account') { buildAccount(body); }
  else if (key === 'profile') { buildProfile(body); }
  else if (key === 'pets') { buildPets(body); }
  else if (key === 'wheel') { buildWheel(body); }
  else if (key === 'newyear') { buildNewYear(body); }
  else if (key === 'news') {
    body.innerHTML = `
      <div class="news-item">${nart('newyear')}<b>🎆 New Year Rewards, Minecarts, 41 blocks &amp; Bloxen AI</b><br><small>Dec 30, 2026</small><p>A new reward every day (Dec 26 – Jan 8): coins, AI points and pets. <b>Minecarts and rails</b>: ride them with W/S and use Powered Rails to speed up. 41 new blocks (party, marble, concrete, copper and more). <b>Bloxen AI</b> in Script Blocks writes, explains and fixes code (300 points each, can be turned off in Settings). Bedwars is back to one card with a Solo / Duos / Trios choice. New <b>Hoodie Kid</b> skin. During live updates you now get a one-minute warning before being kicked.</p></div>
      <div class="news-item">${nart('nights')}<b>🔥 99 Nights, Bedwars Duos &amp; Trios, new mobs and a Christmas menu</b><br><small>Dec 18, 2026</small><p>New mode <b>99 Nights</b> replaces Steal a Pet: wake up by a campfire in the forest, feed it logs and coal to keep it big, survive the Monster Deer each night and find the 4 missing kids. <b>Bedwars Duos</b> and <b>Trios</b> give you ally bots. 8 new animals: rabbit, deer, fox, horse, penguin, polar bear, frog and panda. One Block now has 10 phases (Tundra, Candy Land, Castle, Inferno and Obsidian Void are new). The title screen is Christmas themed with falling snow.</p></div>
      <div class="news-item">${nart('script')}<b>📜 Script Blocks, Parties &amp; account fix</b><br><small>Dec 18, 2026</small><p><b>Script Block</b> (new block): code your custom games! In My Games press <b>🛠️ Build</b>, place a Script Block, and Crouch + right-click it to write a script — say messages, give items, teleport, set blocks, add potion effects, count points, win the game… You can let other players see your code, or turn that off. <b>Parties:</b> invite a friend from the Friends menu (🎉 Invite), and when the leader starts a game everyone in the party gets a Join button. Chat privately with /p. <b>Account fix:</b> friends are now backed up on your device and rebuilt automatically if the server ever loses its data.</p></div>
      <div class="news-item">${nart('potions')}<b>🧪 Potions, Steal a Pet bases &amp; 3D thumbnails</b><br><small>Dec 16, 2026</small><p><b>8 potions</b> you can drink: Speed, Jump Boost, Regeneration, Healing, Fire Resistance (swim in lava!), Strength, Night Vision and Haste. Craft them, or find them in chests. <b>Steal a Pet</b> now has real bases with walls and coloured floors, plus a <b>red conveyor</b> that pets ride through an entrance gate and out of an exit gate. The game-mode pictures are now <b>3D</b> — hover over one to see it turn.</p></div>
      <div class="news-item">${nart('xmas')}<b>🎄 THE CHRISTMAS UPDATE — our biggest ever!</b><br><small>Dec 16, 2026</small><p><b>Steal a Pet</b> (new mode): buy pets from the belt, earn coins every second, and steal pets from the rival bases — but they will steal yours too! <b>Pets:</b> 23 collectable pets in 6 rarities (Kitty to Inferno Hound); equip one to follow you. <b>Spin the Wheel:</b> watch 2 ads for a spin — BloxenCoins and rare pets. <b>Snow &amp; rain</b> in Survival, Creative and Peaceful. <b>31 new blocks</b> (presents, candy canes, ice bricks, Christmas trees and more). <b>Flowing water &amp; lava</b>, water and lava buckets, and <b>THE INFERNO</b> — dig straight down to find a huge lava cavern full of treasure!</p></div>
      <div class="news-item">${nart('breed')}<b>🐄 Breeding, new badges, profiles &amp; faster connecting</b><br><small>Dec 13, 2026</small><p>Mob breeding: right-click two cows or sheep with wheat (pigs: carrot, chickens: wheat) and a baby is born that grows up. You can now see other players break blocks (cracks, arm swings and break particles). New pixel-art rank badges: the Owner now wears the Developer badge and Verified has a new seal. Tap your username button to open your profile with your skin, join date and a bio. The server connection is faster: it wakes the sleeping server right away and retries every second or two.</p></div>
      <div class="news-item">${nart('skywars')}<b>🎨 New game-mode pictures &amp; update pictures</b><br><small>Dec 12, 2026</small><p>Every game mode now has a thumbnail with Bloxen characters: Cyber Ninja fights Galaxy Knight in Skywars, Pirate Captain battles Mecha Bot in Bedwars, and more. Every update in this News tab now has a picture above the text too.</p></div>
      <div class="news-item">${nart('skywars')}<b>🏝️ Real Skywars, starting area &amp; new maps</b><br><small>Dec 11, 2026</small><p>Skywars now uses real players only — the bots are gone. You wait in the new starting area, then up to 8 players spawn on their own islands and fight with swords and guns; last one standing wins. 5 Skywars maps (Classic, Frostbite, Dunes, Pillars, Jungle) and 5 Bedwars maps (Classic, Frostbite, Triple Bridges, Fortress, Dunes). Bedwars has a short starting area before each match too.</p></div>
      <div class="news-item">${nart('keys')}<b>⌨️ Keybinds, crouch, Warping Orb &amp; new icons</b><br><small>Dec 10, 2026</small><p>PC keys: Shift crouch (you won't fall off edges), double-tap W or Ctrl sprint, B or E inventory, P view, T chat, O settings (with sensitivity and FOV), R next hotbar slot, C zoom, H hide the interface, F fly, M sound. New Warping Orb: throw it and you teleport where it lands. Skywars now starts with an empty hotbar, so loot the chests. Pixel-art hearts, hunger and touch-button icons.</p></div>
      <div class="news-item">${nart('hands')}<b>✋ Real hands, pixel-art blocks &amp; animations</b><br><small>Dec 10, 2026</small><p>Whatever you hold now shows in your hand: blocks as little cubes, guns, swords and food as their pixel art. Placed blocks use the same pixel art as their icons. New hand animations for eating, drinking, healing, walking and running (a second hand joins in), plus gun recoil.</p></div>
      <div class="news-item">${nart('creative')}<b>🎮 Custom Games, Skywars loot &amp; 15 new items</b><br><small>Dec 9, 2026</small><p>Make your own game with a thumbnail and publish it for everyone to play (Community, My Games and Create tabs on the main menu). Skywars now has loot chests, from junk to great. 15 new items: 4 slabs, Dynamite (light it with a Lighter), 2 boats, Energy Drink, Compass, Bandage and more.</p></div>
      <div class="news-item">${nart('war')}<b>🔫 Bloxen War, 31 new items &amp; more languages</b><br><small>Dec 5, 2026</small><p>New mode: Bloxen War, Red vs Blue with guns. The team with the most kills wins, and it needs real players. 31 new blocks and items: carpets, beds, chests, guns, swords and more. Inventory icons are now drawn like the real thing. 13 new languages including Japanese.</p></div>
      <div class="news-item">${nart('friends')}<b>👥 Friends, Play button, VIP &amp; account linking</b><br><small>Dec 4, 2026</small><p>Add friends by username (they accept or decline, max 100) and see who is Online or what they are playing. One Play button joins a game, and anyone else who taps Play on that mode plays with you. Verified players unlock the VIP skin. Link Google, Apple, Gmail, Email or Discord in Settings → Account.</p></div>
      <div class="news-item">${nart('chat')}<b>👤 Usernames, ranks &amp; chat</b><br><small>Dec 3, 2026</small><p>Pick a username, see other players in your game mode, and chat with Enter or T. Ranks: Owner, Developer, Admin, YouTuber and Verified.</p></div>
      <div class="news-item">${nart('hideseek')}<b>🎮 3 new game modes!</b><br><small>Dec 2, 2026</small><p>Hide &amp; Seek, Parkour (14 stages, each harder) and One Block are live. Infection now has 3 maps: Train Station, Ghost Town and Cargo Yard.</p></div>
      <div class="news-item">${nart('lobby')}<b>🏠 Multiplayer starting area</b><br><small>Dec 2, 2026</small><p>Pick Multiplayer and you wait in a lobby for 60 seconds while other players join.</p></div>
      <div class="news-item">${nart('furnace')}<b>🔥 Furnace, ores &amp; jungles</b><br><small>Dec 2, 2026</small><p>Mine coal, iron, gold and diamonds, smelt them and cook your meat in a furnace, craft pickaxes, and explore the new Jungle biome.</p></div>
      <div class="news-item">${nart('bedwars')}<b>🔊 Sound &amp; animations</b><br><small>Dec 2, 2026</small><p>Sound effects, block-breaking cracks and a kill animation. 9 new skins in the shop.</p></div>
      <div class="news-item">${nart('peaceful')}<b>🌍 Infinite worlds, animals &amp; food</b><br><small>Dec 1, 2026</small><p>Endless terrain, biomes, mobs, food and mobile support.</p></div>`;
  } else if (key === 'controls') {
    const rows = [['W A S D', 'Move'], ['Space', 'Jump / swim up (double-tap = fly in Creative)'], ['Shift', 'Crouch (sneak, you will not fall off edges; fly down)'], ['Double-tap W or Ctrl', 'Sprint'], ['Left click', 'Mine / attack'], ['Right click', 'Place / use / eat / throw'], ['1-9 or wheel', 'Choose hotbar slot'], ['R', 'Next hotbar slot (Shift+R = previous)'], ['E or B', 'Inventory & crafting'], ['T or Enter', 'Chat'], ['P or V', 'Change point of view'], ['C (hold)', 'Zoom'], ['H', 'Hide / show the interface'], ['F', 'Toggle flying (Creative)'], ['M', 'Sound on / off'], ['O', 'Settings (this window)'], ['Esc', 'Pause']];
    body.innerHTML = `<div class="set-row"><span>Sound</span><button class="btn sm" id="setSnd"></button></div>
      <div class="set-row"><span>Mouse sensitivity <b id="sensV"></b></span><input type="range" id="setSens" min="3" max="20" step="1"></div>
      <div class="set-row"><span>Field of view <b id="fovV"></b></span><input type="range" id="setFov" min="60" max="110" step="5"></div>
      <div class="set-row"><span>🤖 Bloxen AI helper in Script Blocks</span><button class="btn sm" id="setAI"></button></div>
      <h4>Keyboard controls</h4><table class="keys">${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`;
    const snd = $('#setSnd'), sens = $('#setSens'), fov = $('#setFov'), upd = () => { snd.textContent = save.mute ? '🔇 Off' : '🔊 On'; $('#sensV').textContent = (save.sens || 1).toFixed(1) + 'x'; $('#fovV').textContent = (save.fov || 75) + '°'; };
    sens.value = Math.round((save.sens || 1) * 10); fov.value = save.fov || 75; upd();
    snd.onclick = () => { save.mute = !save.mute; persist(); showMute(); upd(); if (!save.mute) { audio(); sfx('coin'); } };
    const aiB = $('#setAI'), aiUp = () => { aiB.textContent = save.aiOff ? '⛔ Off' : '✅ On'; }; aiUp(); aiB.onclick = () => { save.aiOff = !save.aiOff; persist(); aiUp(); };
    sens.oninput = () => { save.sens = +sens.value / 10; persist(); upd(); }; fov.oninput = () => { save.fov = +fov.value; persist(); upd(); };
  } else if (key === 'languages') {
    body.innerHTML = `<div class="lang-grid">${Object.entries(LANGS).map(([k, v]) => `<button class="btn" data-l="${k}">${k === save.lang ? '✅ ' : ''}${v}</button>`).join('')}</div>`;
    body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { save.lang = b.dataset.l; persist(); applyLang(); openModal('languages'); });
  } else if (key === 'privacy') {
    body.innerHTML = `<p><i>Template only — replace with a real policy reviewed for your region (GDPR, COPPA, etc.).</i></p>
      <h4>1. What we store</h4><p>Bloxen.io saves your coins, owned skins, language, sound setting, username, rank key and a private account token in your browser (localStorage). This stays on your device.</p>
      <h4>2. Online play</h4><p>If you join an online server, your username, rank key, chosen skin, position, block edits and chat messages are sent to that server so others can see you.</p>
      <h4>3. Accounts, friends &amp; linking</h4><p>If you use online features, the server stores your username, friend list and requests, rank, and a hash of your account token. If you link Google, Apple, Gmail, Discord or Email, the server stores only the provider's account ID and the email address or display name shown in your Account menu, so you can log in later. You can unlink at any time.</p>
      <h4>4. Third parties</h4><p>The game loads fonts and the 3D library from public CDNs. We do not sell personal data.</p>
      <h4>5. Contact</h4><p>Questions? See the Contacts page. — Montaria Games</p>`;
  } else if (key === 'contacts') {
    body.innerHTML = `<p>Get in touch with <b>Montaria Games</b>:</p>
      <h4>💬 Community</h4><p><a href="${DISCORD_URL}" target="_blank" rel="noopener">${DISCORD_URL}</a></p>
      <h4>📧 General</h4><p>contact@your-domain.com <i>(replace)</i></p><h4>🐞 Bug reports</h4><p>bugs@your-domain.com <i>(replace)</i></p><h4>🤝 Business</h4><p>business@your-domain.com <i>(replace)</i></p>`;
  } else if (key === 'socials') {
    body.innerHTML = `<p>Follow Bloxen.io <i>(Discord is live — replace the other # links with yours)</i>:</p><div class="social-grid">
      <a class="btn discord" href="${DISCORD_URL}" target="_blank" rel="noopener">💬 Discord</a><a class="btn" href="#" target="_blank" rel="noopener">▶️ YouTube</a>
      <a class="btn" href="#" target="_blank" rel="noopener">🐦 X / Twitter</a><a class="btn" href="#" target="_blank" rel="noopener">🎵 TikTok</a>
      <a class="btn" href="#" target="_blank" rel="noopener">📸 Instagram</a><a class="btn" href="#" target="_blank" rel="noopener">💻 GitHub</a></div>`;
  } else if (key === 'about') {
    body.innerHTML = `<h4>Bloxen.io</h4><p>A 3D block-building multiplayer game with ten game modes: Survival, Peaceful, Creative, Infection, Skywars, Bedwars, Hide &amp; Seek, Parkour, One Block and Bloxen War, set in endless worlds full of biomes, ores, animals and food.</p>
      <h4>Montaria Games</h4><p>Bloxen.io is developed and published by <b>Montaria Games</b>, an independent studio that makes fast, fun browser games.</p>
      <h4>Version</h4><p>v0.6 — © 2026 Montaria Games. All rights reserved.</p>`;
  }
  show('#modal');
}

/* ---------------- Friends ---------------- */
function setFriends(m) { if (!m) return; MP.friends = m.friends || []; MP.reqIn = m.reqIn || []; MP.reqOut = m.reqOut || []; netNote(); renderFriends(); }
function frMsg(t) { const e = $('#frMsg'); if (e) e.textContent = t; }
const modeName = id => { if (String(id).startsWith('custom:')) return '🎮 Custom Game'; try { const i = modeInfo(id); return `${i.icon} ${i.name}`; } catch (e) { return id; } };
function buildFriends(body) {
  if (!MULTIPLAYER_URL) { body.innerHTML = '<p>👥 Friends need the game server.</p><p class="fr-msg">' + esc(netStatus().text) + '</p>'; return; }
  body.innerHTML = `<p id="frStatus" class="fr-status"></p><div class="fr-add"><input id="frInput" maxlength="16" autocomplete="off" placeholder="Type a username to add"><button id="frAdd" class="btn sm ok">Add</button></div>
    <div id="partyBox" class="party-box"></div><p id="frMsg" class="fr-msg"></p><div id="frList" class="fr-list"></div><small id="frCount"></small>`;
  const go = () => { const v = $('#frInput').value.trim(); if (!v) return; if (!MP.joined) { frMsg('⚠️ ' + netStatus().text); netConnect(); return; } mpSend({ t: 'friend_add', name: v }); $('#frInput').value = ''; };
  $('#frAdd').onclick = go; $('#frInput').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  refreshStatusUi(); renderParty(); renderFriends();
}
function refreshStatusUi() {
  const st = netStatus(), f = $('#frStatus');
  if (f) { f.className = 'fr-status ' + (st.ok ? 'ok' : 'bad'); f.innerHTML = (st.ok ? '🟢 ' : '🔴 ') + esc(st.text) + (st.ok ? '' : ' <button id="frRetry" class="btn sm">Retry</button>'); const r = $('#frRetry'); if (r) r.onclick = () => { MP.denied = ''; MP.failed = false; netConnect(true); }; }
  const t = $('#teamStatus'); if (t) { t.className = 'fr-status ' + (st.ok ? 'ok' : 'bad'); t.textContent = (st.ok ? '🟢 ' : '🔴 ') + (st.ok ? 'Online. Pick your team:' : st.text); }
  [$('#teamRed'), $('#teamBlue')].forEach(b => { if (b) b.disabled = !st.ok; });
}
function renderFriends() {
  const el = $('#frList'); if (!el || MP.modal !== 'friends') return;
  const rows = [];
  if (MP.reqIn.length) { rows.push('<div class="fr-sec">Requests</div>'); MP.reqIn.forEach(n => rows.push(`<div class="fr-row"><span class="nm">${esc(n)}</span><button class="btn sm ok" data-a="acc" data-n="${esc(n)}">Accept</button><button class="btn sm no" data-a="dec" data-n="${esc(n)}">Decline</button></div>`)); }
  rows.push('<div class="fr-sec">Friends</div>');
  const fs = MP.friends.slice().sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name));
  if (!fs.length) rows.push('<div class="fr-row"><span class="nm" style="opacity:.6">No friends yet. Add someone by username!</span></div>');
  fs.forEach(f => rows.push(`<div class="fr-row"><i class="dot ${f.online ? 'on' : ''}"></i><span class="nm">${nameHtml(f.name, f.ranks)}</span><span class="st">${f.online ? (f.mode ? 'Online · ' + esc(modeName(f.mode)) : 'Online') : '(Offline)'}</span>${f.online && f.mode ? `<button class="btn sm ok" data-a="join" data-m="${esc(f.mode)}">Join</button>` : ''}${f.online && (!MP.party || amLeader()) && !(MP.party && MP.party.members.some(m => nameKey(m.name) === nameKey(f.name))) ? `<button class="btn sm" data-a="inv" data-n="${esc(f.name)}">🎉 Invite</button>` : ''}<button class="btn sm no" data-a="rm" data-n="${esc(f.name)}" title="Remove">✕</button></div>`));
  if (MP.reqOut.length) { rows.push('<div class="fr-sec">Sent requests</div>'); MP.reqOut.forEach(n => rows.push(`<div class="fr-row"><span class="nm">${esc(n)}</span><span class="st">Pending</span><button class="btn sm no" data-a="can" data-n="${esc(n)}">Cancel</button></div>`)); }
  el.innerHTML = rows.join(''); $('#frCount').textContent = `${MP.friends.length}/${MP.max} friends`;
  el.querySelectorAll('button[data-a]').forEach(b => b.onclick = () => {
    const a = b.dataset.a, n = b.dataset.n;
    if (a === 'acc') mpSend({ t: 'friend_accept', name: n }); else if (a === 'dec') mpSend({ t: 'friend_decline', name: n });
    else if (a === 'can') mpSend({ t: 'friend_cancel', name: n });
    else if (a === 'inv') mpSend({ t: 'party_invite', name: n });
    else if (a === 'rm') { if (confirm(`Remove ${n} from your friends?`)) { mpSend({ t: 'friend_remove', name: n }); save.fb = (save.fb || []).filter(x => nameKey(x) !== nameKey(n)); persist(); } }
    else if (a === 'join') { hide('#modal'); joinFriend(b.dataset.m); }
  });
}
function joinFriend(mode) {
  if (/^custom:[a-f0-9]{8}$/.test(mode)) { hide('#pause'); hide('#modal'); mpSend({ t: 'cg_get', id: mode.slice(7) }); return; }
  if (!MODES.some(m => m.id === mode)) return;
  G.selMode = mode; selectMode(mode); hide('#pause'); hide('#modal');
  if (mode === 'war') { if (G.state === 'playing') quitToMenu(); playMode('war'); return; }
  if (G.state === 'playing') { if (!IS_TOUCH) canvas.requestPointerLock(); mpLeave(); mpPlay(mode); startGame(mode, true); }
  else playMode(mode, 1);
}

/* ---------------- v0.7: Custom Games (player-made games with thumbnails) ---------------- */
const CG_OPT = {
  base: [['creative', '🧱 Free Build'], ['survival', '⚔️ Survival'], ['peaceful', '🕊️ Peaceful'], ['skywars', '🏝️ Sky Islands'], ['oneblock', '🟩 One Block']],
  kit: [['none', 'No kit'], ['builder', '🧱 Builder kit'], ['warrior', '🗡️ Warrior kit'], ['gunner', '🔫 Gunner kit'], ['explorer', '🧭 Explorer kit'], ['demo', '🧨 Demolition kit']],
  time: [['cycle', 'Day & night'], ['day', '☀️ Always day'], ['sunset', '🌇 Always sunset'], ['night', '🌙 Always night']],
  grav: [['moon', '🌙 Low gravity'], ['normal', 'Normal gravity'], ['heavy', '🪨 Heavy gravity']],
  speed: [['slow', '🐢 Slow'], ['normal', 'Normal speed'], ['fast', '⚡ Fast']],
  limit: [[0, 'No time limit'], [180, '⏱ 3 minutes'], [300, '⏱ 5 minutes'], [600, '⏱ 10 minutes']],
  target: [[0, 'No kill goal'], [5, '🎯 5 kills'], [10, '🎯 10 kills'], [25, '🎯 25 kills']]
};
const CG_TITLE = { base: 'Game type', kit: 'Starting kit', time: 'Time of day', grav: 'Gravity', speed: 'Player speed', limit: 'Time limit', target: 'Kill goal' };
const CG_DEF = { base: 'creative', kit: 'none', time: 'cycle', grav: 'normal', speed: 'normal', limit: 0, target: 0 };
const CG_KITS = {
  builder: [['pick2', 1], [7, 64], [3, 64], [2, 64], [8, 64], [6, 64], [10, 64], [11, 64], [12, 64]], warrior: [['ironsword', 1], ['medkit', 3], ['goldapple', 3], ['bread', 8], [7, 32]],
  gunner: [['pistol', 1], ['smg', 1], ['rifle', 1], ['shotgun', 1], ['sniper', 1], ['medkit', 2], [7, 24]], explorer: [['pick3', 1], ['compass', 1], ['boat', 1], ['energy', 3], ['warporb', 2], ['bread', 8], [7, 32]],
  demo: [[65, 10], ['lighter', 1], ['pistol', 1], [7, 32], ['medkit', 1]]
};
const CG_SPEED = { slow: .75, normal: 1, fast: 1.5 }, CG_GRAV = { moon: .4, normal: 1, heavy: 1.2 }, CG_TIME = { day: Math.PI / 2, sunset: .12, night: Math.PI * 1.5 };
const CG_HTTP = (MULTIPLAYER_URL || '').replace(/^ws/, 'http').replace(/\/+$/, '');
const CG = { tab: 'browse', list: [], sort: 'pop', q: '', loading: false, loaded: false, msg: '', bad: false, editing: null, isAuto: true, seed: 1, thumbUrl: '' };
const cgLabel = (k, v) => { const o = CG_OPT[k].find(x => x[0] === v); return o ? o[1] : String(v); };
function cgClean(d) {
  const o = { name: String(d.name || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 28), desc: String(d.desc || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 100), goal: String(d.goal || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) };
  for (const k in CG_OPT) { const vals = CG_OPT[k].map(x => x[0]); o[k] = vals.includes(d[k]) ? d[k] : CG_DEF[k]; }
  return o;
}
const cgMine = () => save.cgs || (save.cgs = []);
const cgThumbSrc = d => d.thumb && String(d.thumb).startsWith('data:image/') ? d.thumb : (d.sid && CG_HTTP ? `${CG_HTTP}/cg/${d.sid}.jpg?v=${d.ver || 0}` : '');
function iconCv(k) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; try { if (/^\d+$/.test(String(k))) drawBlockIcon(x, +k); else drawItemIcon(x, k); } catch (e) {} return c; }
const CG_THEMES = [['#6ec6ff', '#e6f6ff'], ['#ff8f5a', '#ffe08a'], ['#4a2a98', '#c78aff'], ['#1c6a56', '#8af0c0'], ['#e04a78', '#ffc0d4'], ['#26386a', '#7a9af0']];
const CG_POOL = { creative: [7, 3, 8, 12, 4, 58, 53], survival: [28, 24, 'ironsword', 25, 'steak', 'pick3'], peaceful: [1, 5, 'apple', 42, 46, 'bread'], skywars: [49, 'diamondsword', 15, 'sniper', 65], oneblock: [1, 2, 3, 27, 8] };
function cgDrawAuto(cv, d, seed) {
  const x = cv.getContext('2d'), R = rng(seed), th = CG_THEMES[Math.floor(R() * CG_THEMES.length)]; x.imageSmoothingEnabled = false;
  const g = x.createLinearGradient(0, 0, 0, 180); g.addColorStop(0, th[0]); g.addColorStop(1, th[1]); x.fillStyle = g; x.fillRect(0, 0, 320, 180);
  x.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 4; i++) x.fillRect(Math.floor(R() * 280), 10 + Math.floor(R() * 60), 30 + Math.floor(R() * 30), 8);
  if (d.base !== 'skywars') { x.fillStyle = '#5fae3b'; x.fillRect(0, 128, 320, 14); x.fillStyle = '#7a5233'; x.fillRect(0, 142, 320, 38); }
  else { x.fillStyle = '#5fae3b'; x.fillRect(30, 130, 260, 10); x.fillStyle = '#7a5233'; x.fillRect(50, 140, 220, 12); x.fillStyle = '#8a8a8f'; x.fillRect(80, 152, 160, 10); }
  const pool = (CG_KITS[d.kit] ? CG_KITS[d.kit].map(e => e[0]) : []).concat(CG_POOL[d.base] || CG_POOL.creative);
  for (let i = 0; i < 4; i++) {
    const k = pool[Math.floor(R() * pool.length)], s = i === 1 || i === 2 ? 110 : 84, cx = 20 + i * 76 + Math.floor(R() * 10);
    x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(cx + s / 2, 134, s * .4, 7, 0, 0, 6.3); x.fill(); x.drawImage(iconCv(k), cx, 138 - s * .95, s, s);
  }
  x.fillStyle = 'rgba(8,12,30,.74)'; x.fillRect(0, 140, 320, 40);
  const name = d.name || 'My Game'; let fs = 22; x.font = `bold ${fs}px sans-serif`; while (x.measureText(name).width > 300 && fs > 11) { fs--; x.font = `bold ${fs}px sans-serif`; }
  x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(name, 10, 160);
  const by = cgLabel('base', d.base); x.font = 'bold 12px sans-serif'; const bw = x.measureText(by).width + 14;
  x.fillStyle = 'rgba(8,12,30,.7)'; x.fillRect(8, 8, bw, 20); x.fillStyle = '#fff'; x.fillText(by, 15, 18);
}
function cgThumbData(cv) { let q = .8, u; do { u = cv.toDataURL('image/jpeg', q); q -= .1; } while (u.length > 56000 && q > .15); return u; }
function cgFormDef() {
  const d = { name: $('#cgName').value, desc: $('#cgDesc').value, goal: $('#cgGoal').value };
  $$('#cgSels select').forEach(s => { d[s.dataset.k] = (s.dataset.k === 'limit' || s.dataset.k === 'target') ? +s.value : s.value; }); return cgClean(d);
}
function cgRedraw() { if (CG.isAuto) cgDrawAuto($('#cgThumb'), cgFormDef(), CG.seed); }
function cgBuildForm() {
  $('#cgSels').innerHTML = Object.keys(CG_OPT).map(k => `<label>${CG_TITLE[k]}<select data-k="${k}">${CG_OPT[k].map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join('')}</select></label>`).join('');
  $$('#cgSels select').forEach(s => s.onchange = cgRedraw);
}
function cgOpenForm(g) {
  CG.editing = g ? g.id : null; CG.isAuto = !g; CG.seed = Math.floor(Math.random() * 1e6) + 1;
  $('#cgName').value = g ? g.name : ''; $('#cgDesc').value = g ? g.desc : ''; $('#cgGoal').value = g ? g.goal : '';
  $$('#cgSels select').forEach(s => { s.value = String(g ? g[s.dataset.k] : CG_DEF[s.dataset.k]); });
  const cv = $('#cgThumb'), x = cv.getContext('2d');
  if (g && g.thumb) { const im = new Image(); im.onload = () => { x.clearRect(0, 0, 320, 180); x.drawImage(im, 0, 0, 320, 180); }; im.src = g.thumb; } else cgRedraw();
  cgTab('make', true);
}
function cgTab(t, keepForm) {
  CG.tab = t; if (t === 'make' && !keepForm && CG.editing === null && !$('#cgName').value) cgOpenForm(null);
  ['browse', 'mine', 'make'].forEach(k => { $('#cg' + k[0].toUpperCase() + k.slice(1)).classList.toggle('hidden', k !== t); });
  $$('#cgTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  if (t === 'browse') cgFetch(); renderCg();
}
function cgMsg(text, bad) { CG.msg = text || ''; CG.bad = !!bad; const el = $('#cgMsg'); if (el) { el.textContent = CG.msg; el.className = 'fr-status ' + (bad ? 'bad' : 'ok') + (CG.msg ? '' : ' hidden'); } }
function cgFetch() {
  if (!MULTIPLAYER_URL) { CG.loading = false; cgMsg('The community list needs the game server (MULTIPLAYER_URL is empty). You can still create games and play them from My Games.', true); return; }
  if (!MP.joined) { CG.loading = false; cgMsg(netStatus().text, true); if (!MP.denied) netConnect(); return; }
  CG.loading = true; cgMsg(''); mpSend({ t: 'cg_list', sort: CG.sort, q: CG.q });
}
function cgOnNet() { const el = $('#cg'); if (!el || el.classList.contains('hidden') || CG.tab !== 'browse') return; if (MP.joined && !CG.loaded) cgFetch(); else if (!MP.joined) { cgMsg(netStatus().text, true); renderCg(); } }
function cgChips(g) {
  const out = [cgLabel('base', g.base)]; ['kit', 'time', 'grav', 'speed', 'limit', 'target'].forEach(k => { if (g[k] !== CG_DEF[k]) out.push(cgLabel(k, g[k])); });
  return out.map(c => `<i>${esc(c)}</i>`).join('');
}
function cgCard(g, kind) {
  const src = kind === 'pub' ? `${CG_HTTP}/cg/${g.id}.jpg?v=${g.ver || 0}` : g.thumb || '';
  const acts = kind === 'pub'
    ? `<button class="btn sm ok" data-a="play" data-id="${g.id}">▶ Play</button>${g.mine ? `<button class="btn sm no" data-a="del" data-id="${g.id}">Delete</button>` : `<button class="btn sm" data-a="report" data-id="${g.id}" title="Report">🚩</button>`}`
    : `<button class="btn sm ok" data-a="lplay" data-id="${g.id}">▶ Play</button><button class="btn sm" data-a="edit" data-id="${g.id}">✏️ Edit</button>${['creative', 'survival', 'peaceful'].includes(g.base) ? `<button class="btn sm" data-a="build" data-id="${g.id}">🛠️ Build${g.world ? ' (' + g.world.scripts.length + ' 📜)' : ''}</button>` : ''}${g.sid ? `<button class="btn sm" data-a="pub" data-id="${g.id}">⟳ Update</button><button class="btn sm" data-a="unpub" data-id="${g.id}">Unpublish</button>` : `<button class="btn sm blue" data-a="pub" data-id="${g.id}">🌍 Publish</button>`}<button class="btn sm no" data-a="ldel" data-id="${g.id}">🗑</button>`;
  return `<div class="cg-card"><div class="cg-img"><img class="cg-th" alt="" loading="lazy" src="${esc(src)}"></div><div class="cg-b"><b>${esc(g.name)}</b><small>${kind === 'pub' ? `by ${esc(g.author)} · ▶ ${g.plays || 0}` : (g.sid ? '🌍 Published' : '📁 Only on this device')}</small><p>${esc(g.desc || g.goal || '')}</p><div class="cg-chips">${cgChips(g)}</div><div class="cg-act">${acts}</div></div></div>`;
}
function renderCg() {
  if (CG.tab === 'browse') {
    const el = $('#cgList'); el.innerHTML = CG.loading ? '<p class="cg-empty">Loading games…</p>' : CG.list.length ? CG.list.map(g => cgCard(g, 'pub')).join('') : `<p class="cg-empty">${MP.joined ? 'No games found yet. Be the first to publish one!' : ''}</p>`;
    $('#cgSort').textContent = CG.sort === 'pop' ? 'Sort: Popular' : 'Sort: Newest';
  } else if (CG.tab === 'mine') {
    const l = cgMine(); $('#cgMineList').innerHTML = l.length ? l.map(g => cgCard(g, 'mine')).join('') : '<p class="cg-empty">You have not made a game yet. Tap “Create” to build one!</p>';
  }
}
function cgSave(publish) {
  const d = cgFormDef(); if (d.name.length < 3) { cgMsg('Give your game a name (at least 3 letters).', true); return; }
  const l = cgMine(); let g = CG.editing && l.find(x => x.id === CG.editing);
  if (!g) { if (l.length >= 12) { cgMsg('You can keep up to 12 games on this device. Delete one first.', true); return; } g = { id: 'L' + Math.random().toString(36).slice(2, 8) }; l.unshift(g); }
  Object.assign(g, d, { thumb: cgThumbData($('#cgThumb')), author: save.name }); CG.editing = g.id; persist();
  if (publish) { cgPublish(g); } else cgMsg('✅ Saved to My Games.', false);
  cgTab('mine'); if (publish) cgMsg(CG.msg, CG.bad); else cgMsg('✅ Saved to My Games.', false);
}
function cgPublish(g) {
  if (!MULTIPLAYER_URL || !MP.joined) { cgMsg('Publishing needs the game server: ' + netStatus().text, true); netConnect(); return; }
  const def = cgClean(g); mpSend({ t: 'cg_publish', id: g.sid || undefined, local: g.id, def, thumb: g.thumb, world: g.world }); cgMsg('Publishing…', false);
}
function cgAct(a, id) {
  const mine = cgMine().find(x => x.id === id), pub = CG.list.find(x => x.id === id);
  if (a === 'play' && pub) { if (pub.hasWorld) mpSend({ t: 'cg_get', id: pub.id }); else startCustomGame(Object.assign({}, pub, { sid: pub.id })); }
  else if (a === 'report' && pub) { if (confirm('Report this game as inappropriate?')) mpSend({ t: 'cg_report', id }); }
  else if (a === 'del' && pub) { if (confirm('Delete your published game?')) mpSend({ t: 'cg_delete', id }); }
  else if (a === 'lplay' && mine) startCustomGame(Object.assign({}, mine));
  else if (a === 'edit' && mine) cgOpenForm(mine);
  else if (a === 'build' && mine) startCustomGame(Object.assign({}, mine), { build: true });
  else if (a === 'pub' && mine) cgPublish(mine);
  else if (a === 'unpub' && mine) { if (mine.sid && confirm('Remove this game from the community list?')) mpSend({ t: 'cg_delete', id: mine.sid }); }
  else if (a === 'ldel' && mine) { if (confirm('Delete this game from your device?')) { if (mine.sid && MP.joined) mpSend({ t: 'cg_delete', id: mine.sid }); save.cgs = cgMine().filter(x => x.id !== id); persist(); renderCg(); } }
}
function startCustomGame(d, opt) {
  if (G.state !== 'playing' && !commitName()) { cgMsg('Pick a valid username on the main menu first.', true); return; }
  audio(); const cg = Object.assign(cgClean(d), { id: d.id, sid: d.sid, ver: d.ver, author: d.author || save.name, thumb: d.thumb, world: d.world, build: !!(opt && opt.build) });
  const multi = !!(MULTIPLAYER_URL && cg.sid && MP.joined) && !cg.build;
  hide('#cg'); hide('#pause'); hide('#modal'); if (!IS_TOUCH) canvas.requestPointerLock();
  if (G.state === 'playing') mpLeave();
  startGame(cg.build ? 'creative' : cg.base, multi, cg);
}
function cgNet(m) {
  if (m.t === 'cg_list') { CG.list = m.games || []; CG.loading = false; CG.loaded = true; renderCg(); }
  else if (m.t === 'cg_published') {
    const g = cgMine().find(x => x.id === m.local); if (g) { g.sid = m.game.id; g.ver = m.game.ver; persist(); }
    cgMsg('🌍 Published! Everyone can find it in the Community tab.', false); CG.loaded = false; renderCg();
  }
  else if (m.t === 'cg_game') startCustomGame(Object.assign({}, m.game, { sid: m.game.id, world: m.world }));
  else if (m.t === 'cg_deleted') {
    CG.list = CG.list.filter(x => x.id !== m.id); cgMine().forEach(g => { if (g.sid === m.id) { delete g.sid; delete g.ver; } }); persist(); cgMsg('Removed from the community list.', false); renderCg();
  }
  else if (m.t === 'cg_err') { cgMsg('⚠️ ' + m.reason, true); toast('🎮 ' + m.reason, 3500); }
  else if (m.t === 'cg_info') { cgMsg(m.text, false); toast('🎮 ' + m.text, 2500); }
}
function applyCustom(cg) {
  G.cgOwner = String(cg.id || '').startsWith('L') || cg.author === save.name;
  if (cg.build) { G.cgBuild = true; G.cgDef = cg; G.cg = null; G.cgShow = !!(cg.world && cg.world.show); refreshHotbar(); toast('🛠️ Build mode! Find the 📜 Script Block in your inventory. Crouch + right-click a script block to edit it. Pause menu → 💾 Save build.', 8000); return; }
  G.cg = cg; G.cgT = cg.limit || 0; G.cgDone = false; G.spMul = CG_SPEED[cg.speed] || 1; P.gmul = CG_GRAV[cg.grav] || 1;
  if (CG_TIME[cg.time] != null) { G.lockA = CG_TIME[cg.time]; G.skyA = G.lockA; setDaylight(clamp(0.62 + Math.sin(G.lockA) * 0.6, 0.25, 1)); }
  const kit = CG_KITS[cg.kit];
  if (kit) {
    if (!G.finite) { const ks = kit.map(e => e[0]), rest = G.hot.filter(k => k != null && !ks.includes(k)); G.hot = ks.concat(rest).slice(0, 9); while (G.hot.length < 9) G.hot.push(null); }
    else kit.forEach(e => giveItem(e[0], e[1]));
  }
  refreshHotbar(); refreshHud();
}
function cgTick(dt) {
  const c = G.cg; if (!c || G.cgDone) return;
  if (c.target && G.kills >= c.target) { G.cgDone = true; endGame(true, `🎯 Goal reached: ${G.kills} kills!`); return; }
  if (c.limit) { G.cgT -= dt; if (G.cgT <= 0) { G.cgDone = true; if (c.target) endGame(false, `⏱ Time's up! ${G.kills}/${c.target} kills.`); else endGame(true, `⏱ Time's up! You got ${G.kills} kills.`); } }
}
function cgHud() { const c = G.cg; let s = ''; if (c.limit) s += ` • ⏱ ${fmt(Math.max(0, G.cgT))}`; if (c.target) s += ` • 🎯 ${G.kills}/${c.target}`; return s; }
function openCg(tab) { show('#cg'); if (MULTIPLAYER_URL && !MP.joined && !MP.denied) netConnect(); cgMsg(''); cgTab(tab || 'browse'); }
cgBuildForm();
$('#cgBtn').onclick = () => openCg('browse'); $('#cgClose').onclick = () => hide('#cg');
$$('#cgTabs button').forEach(b => b.onclick = () => { cgMsg(''); if (b.dataset.tab === 'make') { CG.editing = null; $('#cgName').value = ''; cgOpenForm(null); } else cgTab(b.dataset.tab); });
['#cgList', '#cgMineList'].forEach(s => $(s).addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (b) cgAct(b.dataset.a, b.dataset.id); }));
$('#cgSort').onclick = () => { CG.sort = CG.sort === 'pop' ? 'new' : 'pop'; cgFetch(); renderCg(); };
$('#cgRefresh').onclick = () => { CG.loaded = false; cgFetch(); renderCg(); };
let cgSearchT = 0; $('#cgSearch').oninput = e => { CG.q = e.target.value.trim().slice(0, 30); clearTimeout(cgSearchT); cgSearchT = setTimeout(cgFetch, 350); };
$('#cgName').oninput = cgRedraw;
$('#cgAuto').onclick = () => { CG.isAuto = true; CG.seed = Math.floor(Math.random() * 1e6) + 1; cgRedraw(); };
$('#cgUp').onclick = () => $('#cgFile').click();
$('#cgFile').onchange = e => {
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !/^image\//.test(f.type)) return;
  const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => {
    const cv = $('#cgThumb'), x = cv.getContext('2d'), s = Math.max(320 / im.width, 180 / im.height); x.fillStyle = '#000'; x.fillRect(0, 0, 320, 180); x.imageSmoothingEnabled = true;
    x.drawImage(im, (320 - im.width * s) / 2, (180 - im.height * s) / 2, im.width * s, im.height * s); CG.isAuto = false;
  }; im.src = rd.result; }; rd.readAsDataURL(f);
};
$('#cgSave').onclick = () => cgSave(false); $('#cgPub').onclick = () => cgSave(true);
$('#cgTest').onclick = () => { const d = cgFormDef(); if (d.name.length < 3) d.name = 'Test game'; startCustomGame(Object.assign(d, { id: 'test', thumb: cgThumbData($('#cgThumb')) })); };
document.addEventListener('keydown', e => { if (e.code === 'Escape' && !$('#cg').classList.contains('hidden') && document.activeElement && document.activeElement.tagName !== 'INPUT') hide('#cg'); });

/* ---------------- Account linking ---------------- */
const PROV = { google: { n: 'Google', i: '🔵' }, apple: { n: 'Apple', i: '🍎' }, gmail: { n: 'Gmail', i: '✉️' }, email: { n: 'Email', i: '📧' }, discord: { n: 'Discord', i: '💬' } };
function accMsg(t) { MP.linkMsg = t; const e = $('#accMsg'); if (e) e.textContent = t; }
function refreshAccount() { if (MP.modal === 'account' && !$('#modal').classList.contains('hidden')) buildAccount($('#modalBody')); }
function buildAccount(body) {
  if (!MULTIPLAYER_URL) { body.innerHTML = '<p>Account linking needs the online server. Set <b>MULTIPLAYER_URL</b> in script.js and run server.js.</p>'; return; }
  const loggedIn = MP.joined, mode = loggedIn ? 'link' : 'login';
  let h = loggedIn ? `<p>Signed in as <b>${nameHtml(MP.joinedName, myRanks)}</b>. Link a login so you can recover this account on any device.</p>`
    : `<p>${MP.denied ? '⛔ ' + esc(MP.denied) + '<br>' : ''}<b>Log in</b> with a login you linked earlier to use your username on this device.</p>`;
  h += ['google', 'apple', 'gmail', 'email', 'discord'].map(p => {
    const lk = MP.links[p], on = MP.providers[p];
    const btn = lk ? `<button class="btn sm no" data-un="${p}">Unlink</button>` : on ? `<button class="btn sm ok" data-p="${p}">${loggedIn ? 'Link' : 'Log in'}</button>` : `<span class="st" style="opacity:.6">Not set up</span>`;
    return `<div class="acc-row"><span style="font-size:22px">${PROV[p].i}</span><span class="nm"><b>${PROV[p].n}</b><small>${lk ? '✅ ' + esc(lk) : 'Not linked'}</small></span>${btn}</div>`;
  }).join('');
  h += `<div id="emailBox"></div><p id="accMsg" class="acc-msg">${esc(MP.linkMsg || '')}</p>`;
  body.innerHTML = h;
  body.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
    const p = b.dataset.p; if (!MP.ws || MP.ws.readyState !== 1) return accMsg('Not connected to the server.');
    if (p === 'email') showEmailBox(mode); else { accMsg('Contacting the server…'); mpSend({ t: 'link_start', provider: p, mode }); }
  });
  body.querySelectorAll('[data-un]').forEach(b => b.onclick = () => { if (confirm(`Unlink ${PROV[b.dataset.un].n}?`)) mpSend({ t: 'unlink', provider: b.dataset.un }); });
  if (MP.emailSent) showEmailBox(mode, true);
}
function showEmailBox(mode, sent) {
  const box = $('#emailBox'); if (!box) return;
  box.innerHTML = sent ? `<div class="acc-row"><input id="emCode" maxlength="6" inputmode="numeric" placeholder="6-digit code"><button id="emVerify" class="btn sm ok">Verify</button></div>`
    : `<div class="acc-row"><input id="emAddr" type="email" maxlength="80" placeholder="you@example.com"><button id="emSend" class="btn sm ok">Send code</button></div>`;
  if (sent) $('#emVerify').onclick = () => mpSend({ t: 'email_code', code: $('#emCode').value.trim() });
  else $('#emSend').onclick = () => { const v = $('#emAddr').value.trim(); if (v) mpSend({ t: 'email_start', email: v, mode }); };
}

/* ---------------- Skin shop ---------------- */
let previewId = save.skin, pRenderer = null, pModel = null;
const pScene = new THREE.Scene();
pScene.add(new THREE.AmbientLight(0xffffff, .9));
const pLight = new THREE.DirectionalLight(0xffffff, .8); pLight.position.set(2, 3, 4); pScene.add(pLight);
const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(.8, .9, .1, 24), new THREE.MeshLambertMaterial({ color: 0x334477 })); pedestal.position.y = -.05; pScene.add(pedestal);
const pCam = new THREE.PerspectiveCamera(35, 320 / 400, .1, 50); pCam.position.set(0, 1.25, 5.4); pCam.lookAt(0, .95, 0);
function showPreview() {
  if (!pRenderer) { pRenderer = new THREE.WebGLRenderer({ canvas: $('#skinPreview'), antialias: true, alpha: true }); pRenderer.setSize(320, 400, false); }
  if (pModel) pScene.remove(pModel); pModel = buildCharacter(getSkin(previewId)); pScene.add(pModel);
}
function renderShop() {
  $('#shopCoins').textContent = save.coins;
  $('#skinGrid').innerHTML = SHOP_SKINS.map(s => `
    <div class="skin-card ${s.id === previewId ? 'sel' : ''} ${s.id === save.skin ? 'eq' : ''}" data-id="${s.id}">
      <div class="swatch"><i style="background:${s.head}"></i><i style="background:${s.torso}"></i><i style="background:${s.legs}"></i><i style="background:${s.glow}"></i></div>
      <b>${s.name}</b><small>${s.vip ? (canVip() ? (s.id === save.skin ? '✔ ' + t('equipped') : '⭐ VIP unlocked') : '<span class="vipTag">⭐ Verified only</span>') : save.owned.includes(s.id) ? (s.id === save.skin ? '✔ ' + t('equipped') : '✔ Owned') : '🪙 ' + s.price}</small></div>`).join('');
  $$('.skin-card').forEach(c => c.onclick = () => { previewId = c.dataset.id; showPreview(); renderShop(); });
  const s = getSkin(previewId), owned = s.vip ? canVip() : save.owned.includes(s.id), btn = $('#skinAction');
  $('#skinName').textContent = s.name; $('#skinDesc').textContent = s.desc;
  if (owned) { btn.textContent = s.id === save.skin ? '✔ ' + t('equipped') : t('equip'); btn.disabled = s.id === save.skin; }
  else if (s.vip) { btn.textContent = '🔒 Verified players only'; btn.disabled = true; }
  else { btn.textContent = `${t('buy')} — 🪙 ${s.price}`; btn.disabled = save.coins < s.price; }
}
$('#skinAction').onclick = () => {
  const s = getSkin(previewId);
  if (s.vip) { if (!canVip()) return; save.skin = s.id; persist(); renderShop(); return; }
  if (!save.owned.includes(s.id)) { if (save.coins < s.price) return; save.coins -= s.price; save.owned.push(s.id); sfx('coin'); }
  save.skin = s.id; persist(); renderShop(); $('#coinCount').textContent = save.coins;
};
$('#skinsBtn').onclick = () => { previewId = save.skin; show('#shop'); showPreview(); renderShop(); };
$('#shopClose').onclick = () => hide('#shop');

/* ---------------- Main loop ---------------- */
let last = performance.now();
/* ============ CHRISTMAS UPDATE ============ */

/* ---------------- Flowing water & lava ---------------- */
const FLQ = new Set(), FL = new Map(), D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const isFluid = b => b === 14 || b === 89, lavaAt = (x, y, z) => getB(Math.floor(x), Math.floor(y), Math.floor(z)) === 89;
const fk = (x, y, z) => x + ',' + y + ',' + z;
function fluidNote(x, y, z) {
  if (G.fixed || G.state !== 'playing') return;
  for (const [dx, dy, dz] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { if (isFluid(getB(x + dx, y + dy, z + dz))) FLQ.add(fk(x + dx, y + dy, z + dz)); }
}
function fluidPut(x, y, z, b, l) {
  const t = getB(x, y, z); if (t !== 0 && !isPlant(t)) return; if (!getChunk(x >> 4, z >> 4)) return;
  const other = b === 14 ? 89 : 14;
  for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
    if (getB(x + dx, y + dy, z + dz) === other) {
      if (b === 14) { const lv = FL.get(fk(x + dx, y + dy, z + dz)) || 0; setBlock(x + dx, y + dy, z + dz, lv === 0 ? 59 : 57, true); FL.delete(fk(x + dx, y + dy, z + dz)); sfx('splash'); }
      else { setBlock(x, y, z, l === 0 ? 59 : 57, true); sfx('splash'); return; }
    }
  }
  if (l > 0) FL.set(fk(x, y, z), l); else FL.delete(fk(x, y, z));
  setBlock(x, y, z, b, true); FLQ.add(fk(x, y, z));
}
function fluidStep(x, y, z) {
  const b = getB(x, y, z); if (!isFluid(b)) return; const key = fk(x, y, z), lvl = FL.get(key) || 0, max = b === 14 ? 7 : 3;
  if (b === 14) for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) if (getB(x + dx, y + dy, z + dz) === 89) { const k2 = fk(x + dx, y + dy, z + dz), l2 = FL.get(k2) || 0; setBlock(x + dx, y + dy, z + dz, l2 === 0 ? 59 : 57, true); FL.delete(k2); sfx('splash'); }
  if (lvl > 0) {
    let fed = getB(x, y + 1, z) === b;
    if (!fed) for (const [dx, dz] of D4) if (getB(x + dx, y, z + dz) === b && (FL.get(fk(x + dx, y, z + dz)) || 0) < lvl) { fed = true; break; }
    if (!fed) { setBlock(x, y, z, 0, true); FL.delete(key); return; }
  }
  const dn = getB(x, y - 1, z);
  if (dn === 0 || isPlant(dn)) { fluidPut(x, y - 1, z, b, 1); return; }
  if (dn === b || lvl >= max) return;
  for (const [dx, dz] of D4) fluidPut(x + dx, y, z + dz, b, lvl + 1);
}
function fluidTick(dt) {
  if (!FLQ.size) return; if ((G.flT = (G.flT || 0) - dt) > 0) return; G.flT = .2; G.flN = (G.flN || 0) + 1;
  const list = [...FLQ].slice(0, 48);
  for (const k of list) { FLQ.delete(k); const [x, y, z] = k.split(',').map(Number); if (getB(x, y, z) === 89 && G.flN % 4) { FLQ.add(k); continue; } fluidStep(x, y, z); }
}
function lavaTick(dt) {
  if (P.dead || G.mode === 'creative' && P.flying) return;
  const inL = lavaAt(P.pos.x, P.pos.y + .1, P.pos.z) || lavaAt(P.pos.x, P.pos.y + 1.1, P.pos.z);
  P.inLava = inL; if (!inL) return;
  P.vel.x *= .9; P.vel.z *= .9; if (P.vel.y < -1.6) P.vel.y = -1.6; if (keys.Space) P.vel.y = Math.max(P.vel.y, 3.2);
  if ((G.lavaT = (G.lavaT || 0) - dt) <= 0) { G.lavaT = .45; if (!fxOn('fire') && G.mode !== 'creative') { hurtPlayer(4); toast('🔥 You are burning in lava!', 900); } }
}


/* ---------------- The Inferno: a lava cavern under the whole world ---------------- */
function infernoColumn(d, lx, lz, wx, wz) {
  const n = fbm(wx * .05, wz * .05, SEED + 901, 3), m = fbm(wx * .11 + 40, wz * .11, SEED + 933, 2), r = hash2(wx, wz, SEED + 977);
  const fh = Math.round(clamp((n - .3) * 16, 0, 7));
  for (let y = 1; y <= 9; y++) {
    let b = 0;
    if (y <= fh) b = r < .05 ? 84 : r < .1 ? 86 : 83;
    else if (y <= 3) b = 89;
    else if (m > .74) b = y === 9 ? 85 : (r < .06 ? 84 : 83);
    else if (y === 9 && r < .012) b = 84;
    d[cidx(lx, y, lz)] = b;
  }
  d[cidx(lx, 10, lz)] = r < .04 ? 85 : 83;
  if (fh >= 4 && m <= .74 && r > .9985) d[cidx(lx, fh + 1, lz)] = r > .9993 ? 52 : 51; // treasure chests on the islands
}
/* ---------------- Weather: snow & rain (survival, creative, peaceful) ---------------- */
const WX = { kind: 'clear', t: 40, amt: 0, n: 650, cover: false, cT: 0, pts: null, lines: null, p: null };
function wxInit() {
  if (WX.pts) return;
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WX.n * 3), 3));
  WX.pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffffff, size: .17, transparent: true, opacity: .92, depthWrite: false })); WX.pts.frustumCulled = false; WX.pts.visible = false; scene.add(WX.pts);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WX.n * 6), 3));
  WX.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x9ec6ff, transparent: true, opacity: .6 })); WX.lines.frustumCulled = false; WX.lines.visible = false; scene.add(WX.lines);
  WX.p = Array.from({ length: WX.n }, () => ({ x: Math.random() * 28 - 14, y: Math.random() * 18 - 4, z: Math.random() * 28 - 14, s: .7 + Math.random() * .6 }));
}
const WX_MODES = ['survival', 'creative', 'peaceful'];
function setWeather(k, quiet) {
  if (WX.kind === k) return; WX.kind = k; WX.t = k === 'clear' ? 90 + Math.random() * 120 : 60 + Math.random() * 90;
  if (!quiet) toast(k === 'snow' ? '❄️ It started snowing' : k === 'rain' ? '🌧️ It started raining' : '☀️ The weather cleared', 2200);
}
function weatherTick(dt) {
  const on = WX_MODES.includes(G.mode) && !G.fixed && G.state === 'playing';
  if (!on) { if (WX.pts) { WX.pts.visible = WX.lines.visible = false; } WX.kind = 'clear'; WX.amt = 0; if (WXDIM !== 1) { WXDIM = 1; setDaylight(G.dayB != null ? G.dayB : 1); } return; }
  wxInit();
  if ((WX.t -= dt) <= 0) {
    if (WX.kind !== 'clear') setWeather('clear');
    else { const bm = terrain(P.pos.x, P.pos.z).biome; setWeather(bm === 'snow' ? 'snow' : bm === 'desert' ? 'clear' : (Math.random() < .5 ? 'snow' : 'rain')); }
  }
  if ((WX.cT -= dt) <= 0) { WX.cT = .35; let c = false; const x = Math.floor(camera.position.x), z = Math.floor(camera.position.z); for (let y = Math.floor(camera.position.y) + 1; y < H; y++) if (solid(x, y, z)) { c = true; break; } WX.cover = c; }
  const target = WX.kind === 'clear' ? 0 : WX.cover ? .12 : 1; WX.amt += (target - WX.amt) * Math.min(1, dt * 1.2);
  const dim = 1 - (WX.kind === 'rain' ? .3 : WX.kind === 'snow' ? .12 : 0) * WX.amt; if (Math.abs(dim - WXDIM) > .004) { WXDIM = dim; setDaylight(G.dayB != null ? G.dayB : 1); }
  if (WX.kind !== 'clear') WX.last = WX.kind;
  const show = WX.amt > .02, isSnow = WX.last === 'snow'; WX.pts.visible = show && isSnow; WX.lines.visible = show && !isSnow;
  if (!show) return;
  const cnt = Math.floor(WX.n * WX.amt), cp = camera.position, fall = isSnow ? 2.4 : 17, A = (isSnow ? WX.pts : WX.lines).geometry.attributes.position.array, time = G.time;
  for (let i = 0; i < WX.n; i++) {
    const q = WX.p[i]; q.y -= fall * q.s * dt; if (isSnow) { q.x += Math.sin(time * 1.3 + i) * .35 * dt; q.z += Math.cos(time * 1.1 + i * 1.7) * .3 * dt; }
    if (q.y < -6) { q.y = 11 + Math.random() * 3; q.x = Math.random() * 28 - 14; q.z = Math.random() * 28 - 14; }
    if (isSnow) { A[i * 3] = cp.x + q.x; A[i * 3 + 1] = cp.y + q.y; A[i * 3 + 2] = cp.z + q.z; }
    else { const o = i * 6; A[o] = cp.x + q.x; A[o + 1] = cp.y + q.y; A[o + 2] = cp.z + q.z; A[o + 3] = cp.x + q.x - .05; A[o + 4] = cp.y + q.y + .7; A[o + 5] = cp.z + q.z; }
  }
  const g = (isSnow ? WX.pts : WX.lines).geometry; g.attributes.position.needsUpdate = true; if (g.setDrawRange) g.setDrawRange(0, isSnow ? cnt : cnt * 2);
}
const infFx = document.createElement('div'); infFx.id = 'infernoTint'; document.body.appendChild(infFx);
function infernoTick(dt) {
  const inInf = !G.fixed && G.state === 'playing' && P.pos.y < 10.4;
  if (inInf !== G.inInf) {
    G.inInf = inInf; infFx.classList.toggle('on', inInf);
    if (inInf) { scene.fog.color.set(0x3a0c04); scene.fog.near = 6; scene.fog.far = 60; toast('🔥 You found THE INFERNO!', 3600); sfx('win'); if (!save.inferno) { save.inferno = 1; save.coins += 100; persist(); $('#coinCount').textContent = save.coins; setTimeout(() => toast('🏅 First time in the Inferno: +100 BloxenCoin!', 3000), 2200); } }
    else applyFog();
  }
}


/* ---------------- Pets ---------------- */
const PET_RAR = { common: { n: 'Common', c: '#b8c0c8', w: 50, inc: 1 }, uncommon: { n: 'Uncommon', c: '#58d058', w: 28, inc: 3 }, rare: { n: 'Rare', c: '#4aa8ff', w: 14, inc: 8 }, epic: { n: 'Epic', c: '#b060ff', w: 6, inc: 20 }, legendary: { n: 'Legendary', c: '#ffb020', w: 1.8, inc: 60 }, mythic: { n: 'Mythic', c: '#ff4a8a', w: .25, inc: 200 } };
const PETS = [
  { id: 'kitty', n: 'Kitty', r: 'common', t: 'quad', c: '#e8a85a', a: '#fff0d8', ears: 'point' }, { id: 'puppy', n: 'Puppy', r: 'common', t: 'quad', c: '#c88a4a', a: '#fff0d8', ears: 'floppy' },
  { id: 'bunny', n: 'Bunny', r: 'common', t: 'quad', c: '#f4f0f0', a: '#ffc0d0', ears: 'long' }, { id: 'piglet', n: 'Piglet', r: 'common', t: 'quad', c: '#ffb0c0', a: '#ff8aa0', ears: 'point' },
  { id: 'chick', n: 'Chick', r: 'common', t: 'bird', c: '#ffe14d', a: '#ff9a2a' }, { id: 'frog', n: 'Frog', r: 'uncommon', t: 'quad', c: '#58b030', a: '#c8f090', ears: 'none' },
  { id: 'penguin', n: 'Penguin', r: 'uncommon', t: 'bird', c: '#2a2f45', a: '#ffffff', beak: '#ff9a2a' }, { id: 'fox', n: 'Fox', r: 'uncommon', t: 'quad', c: '#e8702a', a: '#ffffff', ears: 'point' },
  { id: 'panda', n: 'Panda', r: 'uncommon', t: 'quad', c: '#f4f4f4', a: '#222', ears: 'round' }, { id: 'snowman', n: 'Snowman', r: 'uncommon', t: 'blob', c: '#f4f8ff', a: '#ff8a2a', hat: '#222', xmas: 1 },
  { id: 'polarbear', n: 'Polar Bear', r: 'rare', t: 'quad', c: '#f0f6ff', a: '#cfdcec', ears: 'round', xmas: 1 }, { id: 'gingerman', n: 'Gingerbread Man', r: 'rare', t: 'biped', c: '#b8702a', a: '#fff4e0', xmas: 1 },
  { id: 'candypup', n: 'Candy Cane Pup', r: 'rare', t: 'quad', c: '#ffffff', a: '#e0283a', ears: 'floppy', xmas: 1 }, { id: 'lavaslime', n: 'Lava Slime', r: 'rare', t: 'blob', c: '#ff6a1a', a: '#ffd23a', glow: 1 },
  { id: 'reindeer', n: 'Reindeer', r: 'epic', t: 'quad', c: '#a8703a', a: '#e02a2a', ears: 'antlers', xmas: 1 }, { id: 'snowowl', n: 'Snow Owl', r: 'epic', t: 'bird', c: '#f4f8ff', a: '#ffb020', wings: 1, xmas: 1 },
  { id: 'dragon', n: 'Baby Dragon', r: 'epic', t: 'quad', c: '#3aa05a', a: '#ffd23a', ears: 'horns', wings: 1 }, { id: 'unicorn', n: 'Unicorn Foal', r: 'epic', t: 'quad', c: '#ffffff', a: '#ff9ad8', ears: 'unihorn' },
  { id: 'phoenix', n: 'Phoenix', r: 'legendary', t: 'bird', c: '#ff5a1a', a: '#ffd23a', wings: 1, glow: 1 }, { id: 'imp', n: 'Inferno Imp', r: 'legendary', t: 'biped', c: '#b02a1a', a: '#ffd23a', glow: 1 },
  { id: 'santabear', n: 'Santa Bear', r: 'legendary', t: 'quad', c: '#c0302a', a: '#ffffff', ears: 'round', hat: '#c0302a', xmas: 1 }, { id: 'goldgoose', n: 'Golden Goose', r: 'mythic', t: 'bird', c: '#ffd83a', a: '#ff9a2a', wings: 1, glow: 1 },
  { id: 'infernohound', n: 'Inferno Hound', r: 'mythic', t: 'quad', c: '#2a1a1a', a: '#ff5a14', ears: 'horns', glow: 1 }
];
const petById = id => PETS.find(p => p.id === id);
save.pets = save.pets || { kitty: 1 }; save.pet = save.pet || 'kitty'; save.wheel = save.wheel || { day: '', spins: 0 };
function petModel(p) {
  const g = new THREE.Group(), mat = (c, glow) => glow ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c });
  const box = (w, h, d, c, x, y, z, glow) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, glow)); m.position.set(x, y, z); g.add(m); return m; };
  const eye = (x, y, z) => box(.06, .06, .03, '#111', x, y, z);
  if (p.t === 'quad') {
    box(.5, .36, .7, p.c, 0, .42, 0, p.glow); box(.38, .34, .34, p.c, 0, .62, -.44, p.glow); box(.24, .14, .12, p.a, 0, .55, -.6); box(.3, .14, .5, p.a, 0, .3, .04);
    [[-.16, -.22], [.16, -.22], [-.16, .24], [.16, .24]].forEach(([x, z]) => box(.12, .24, .12, p.a === '#ffffff' || p.glow ? p.c : p.a, x, .12, z)); box(.1, .1, .3, p.c, 0, .52, .45);
    eye(-.09, .68, -.62); eye(.09, .68, -.62);
    const e = p.ears; if (e === 'point') { box(.1, .14, .08, p.c, -.12, .86, -.44); box(.1, .14, .08, p.c, .12, .86, -.44); } else if (e === 'floppy') { box(.08, .2, .12, p.a === '#fff0d8' ? '#8a5a2a' : p.a, -.22, .66, -.44); box(.08, .2, .12, p.a === '#fff0d8' ? '#8a5a2a' : p.a, .22, .66, -.44); }
    else if (e === 'long') { box(.08, .34, .06, p.c, -.1, 1, -.42); box(.08, .34, .06, p.c, .1, 1, -.42); } else if (e === 'round') { box(.12, .12, .08, p.a === '#ffffff' ? p.c : p.a === '#222' ? '#222' : p.c, -.15, .84, -.44); box(.12, .12, .08, p.a === '#222' ? '#222' : p.c, .15, .84, -.44); }
    else if (e === 'antlers') { [-1, 1].forEach(s => { box(.05, .3, .05, '#7a5a2a', s * .12, 1, -.44); box(.18, .05, .05, '#7a5a2a', s * .2, 1.08, -.44); }); box(.1, .1, .04, '#e02a2a', 0, .6, -.63, true); }
    else if (e === 'horns') { box(.06, .16, .06, '#e8e0c8', -.13, .88, -.44); box(.06, .16, .06, '#e8e0c8', .13, .88, -.44); } else if (e === 'unihorn') { box(.06, .22, .06, '#ffd23a', 0, .92, -.46, true); box(.08, .14, .08, p.c, -.14, .84, -.44); }
    if (p.wings) { box(.5, .05, .3, p.c === '#3aa05a' ? '#2a7a40' : p.c, -.42, .66, .05); box(.5, .05, .3, p.c === '#3aa05a' ? '#2a7a40' : p.c, .42, .66, .05); }
    if (p.hat) { box(.4, .1, .4, p.hat, 0, .84, -.44); box(.22, .14, .22, p.hat, 0, .94, -.44); box(.08, .08, .08, '#fff', 0, 1.04, -.44); }
  } else if (p.t === 'bird') {
    box(.44, .48, .4, p.c, 0, .4, 0, p.glow); box(.3, .3, .3, p.c, 0, .8, -.04, p.glow); box(.12, .08, .16, p.beak || p.a, 0, .78, -.24); box(.3, .24, .06, p.a === '#ffffff' ? '#fff' : p.a, 0, .36, -.21);
    eye(-.09, .86, -.2); eye(.09, .86, -.2); box(.08, .14, .08, p.beak || p.a, -.1, .07, 0); box(.08, .14, .08, p.beak || p.a, .1, .07, 0);
    const w = p.wings ? .34 : .12; box(.08, .3, w, p.c === '#2a2f45' ? '#2a2f45' : p.c, -.27, .42, .04); box(.08, .3, w, p.c, .27, .42, .04); if (p.wings) { box(.4, .06, .3, p.a, -.5, .6, .04, p.glow); box(.4, .06, .3, p.a, .5, .6, .04, p.glow); }
    box(.2, .12, .1, p.c, 0, .3, .26);
  } else if (p.t === 'blob') {
    box(.62, .46, .62, p.c, 0, .24, 0, p.glow); box(.46, .4, .46, p.c, 0, .66, 0, p.glow); box(.34, .3, .34, p.c, 0, 1, 0, p.glow); box(.08, .08, .14, p.a, 0, 1, -.22);
    eye(-.07, 1.06, -.18); eye(.07, 1.06, -.18); [.5, .66, .82].forEach(y => box(.06, .06, .03, '#222', 0, y - .04, -.24)); if (p.hat) { box(.44, .06, .44, p.hat, 0, 1.18, 0); box(.26, .2, .26, p.hat, 0, 1.3, 0); }
    if (p.id === 'snowman') { box(.4, .05, .05, '#7a5a2a', -.5, .72, 0); box(.4, .05, .05, '#7a5a2a', .5, .72, 0); box(.46, .08, .46, '#e02a2a', 0, .88, 0); } else box(.5, .3, .5, p.a, 0, .5, 0, true);
  } else { // biped
    box(.34, .42, .2, p.c, 0, .52, 0, p.glow); box(.34, .34, .3, p.c, 0, .96, 0, p.glow); box(.12, .34, .12, p.c, -.24, .52, 0); box(.12, .34, .12, p.c, .24, .52, 0); box(.12, .3, .12, p.c, -.09, .17, 0); box(.12, .3, .12, p.c, .09, .17, 0);
    eye(-.08, 1, -.16); eye(.08, 1, -.16); box(.16, .04, .02, p.a, 0, .9, -.16); [.62, .46].forEach(y => box(.06, .06, .02, p.a, 0, y, -.11)); box(.34, .06, .02, p.a, 0, .8, -.11); box(.1, .1, .02, p.a, -.18, .78, -.16);
    if (p.id === 'imp') { box(.06, .16, .06, '#e8e0c8', -.12, 1.2, 0); box(.06, .16, .06, '#e8e0c8', .12, 1.2, 0); box(.5, .05, .3, '#802010', 0, .7, .2); }
  }
  g.userData.top = p.t === 'blob' ? 1.5 : p.t === 'bird' ? 1.1 : p.t === 'biped' ? 1.3 : 1.2; return g;
}
function petSvg(p, h = 52) {
  const c = p.c, a = p.a, R = (x, y, w, hh, f) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="${f}"/>`; let s = '';
  if (p.wings) s += R(0, 12, 6, 5, p.a) + R(18, 12, 6, 5, p.a);
  if (p.t === 'blob') s += R(5, 15, 14, 8, c) + R(7, 8, 10, 8, c) + R(8, 2, 8, 7, c) + R(11, 5, 3, 2, a) + R(9, 4, 2, 2, '#111') + R(13, 4, 2, 2, '#111') + (p.hat ? R(6, 1, 12, 2, p.hat) + R(8, -3, 8, 4, p.hat) : '');
  else if (p.t === 'bird') s += R(6, 9, 12, 13, c) + R(8, 3, 8, 7, c) + R(11, 6, 4, 2, p.beak || a) + R(9, 5, 2, 2, '#111') + R(14, 5, 2, 2, '#111') + R(9, 14, 6, 6, a === '#ffffff' ? '#fff' : a) + R(8, 22, 3, 2, p.beak || a) + R(13, 22, 3, 2, p.beak || a);
  else if (p.t === 'biped') s += R(6, 8, 12, 9, c) + R(5, 15, 14, 7, c) + R(3, 15, 3, 6, c) + R(18, 15, 3, 6, c) + R(8, 21, 3, 3, c) + R(13, 21, 3, 3, c) + R(9, 11, 2, 2, '#111') + R(14, 11, 2, 2, '#111') + R(10, 15, 4, 1, a) + (p.id === 'imp' ? R(7, 5, 2, 4, '#e8e0c8') + R(15, 5, 2, 4, '#e8e0c8') : '');
  else {
    s += R(4, 13, 16, 9, c) + R(6, 4, 12, 10, c) + R(9, 10, 6, 4, a) + R(8, 7, 2, 2, '#111') + R(14, 7, 2, 2, '#111') + R(5, 21, 3, 3, a === '#ffffff' ? c : a) + R(16, 21, 3, 3, a === '#ffffff' ? c : a);
    const e = p.ears; s += e === 'point' ? R(6, 1, 3, 4, c) + R(15, 1, 3, 4, c) : e === 'floppy' ? R(3, 5, 3, 7, a === '#fff0d8' ? '#8a5a2a' : a) + R(18, 5, 3, 7, a === '#fff0d8' ? '#8a5a2a' : a) : e === 'long' ? R(7, -4, 3, 9, c) + R(14, -4, 3, 9, c) : e === 'round' ? R(5, 1, 4, 4, a === '#222' ? '#222' : c) + R(15, 1, 4, 4, a === '#222' ? '#222' : c) : e === 'antlers' ? R(6, -3, 2, 7, '#7a5a2a') + R(16, -3, 2, 7, '#7a5a2a') + R(3, -2, 4, 2, '#7a5a2a') + R(17, -2, 4, 2, '#7a5a2a') : e === 'horns' ? R(6, 0, 2, 5, '#e8e0c8') + R(16, 0, 2, 5, '#e8e0c8') : e === 'unihorn' ? R(11, -4, 2, 8, '#ffd23a') : '';
    if (p.hat) s += R(5, 2, 14, 2, p.hat) + R(8, -3, 8, 5, p.hat) + R(11, -5, 2, 2, '#fff');
  }
  return `<svg viewBox="-2 -8 28 34" width="${h * .82}" height="${h}" shape-rendering="crispEdges">${s}</svg>`;
}
function rollPet(minR) {
  const order = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'], pool = PETS.filter(p => order.indexOf(p.r) >= order.indexOf(minR || 'common'));
  const tot = pool.reduce((s, p) => s + PET_RAR[p.r].w / PETS.filter(q => q.r === p.r).length, 0); let x = Math.random() * tot;
  for (const p of pool) { x -= PET_RAR[p.r].w / PETS.filter(q => q.r === p.r).length; if (x <= 0) return p; } return pool[0];
}
function grantPet(id) { const fresh = !save.pets[id]; save.pets[id] = (save.pets[id] || 0) + 1; persist(); return fresh; }
/* companion that follows you around */
let petG = null, petId = null; const PET_NO = ['war', 'skywars', 'bedwars', 'hideseek', 'infection', 'parkour'];
function petFollow(dt) {
  const want = G.state === 'playing' && !PET_NO.includes(G.mode) && save.pet && save.pets[save.pet] ? save.pet : null;
  if (want !== petId) { if (petG) { scene.remove(petG); petG = null; } petId = want; if (want) { petG = petModel(petById(want)); petG.scale.setScalar(.7); petG.position.set(P.pos.x + 1, P.pos.y, P.pos.z + 1); scene.add(petG); } }
  if (!petG) return;
  const a = P.yaw + 2.4, tx = P.pos.x + Math.sin(a) * 1.3, tz = P.pos.z + Math.cos(a) * 1.3, dx = tx - petG.position.x, dz = tz - petG.position.z, dist = Math.hypot(dx, dz);
  if (dist > 14) { petG.position.set(tx, P.pos.y, tz); } else if (dist > .3) { const sp = Math.min(dist * 3.2, 6.5) * dt / dist; petG.position.x += dx * sp; petG.position.z += dz * sp; petG.rotation.y = Math.atan2(-dx, -dz); }
  const yy = P.pos.y; petG.position.y += (yy - petG.position.y) * Math.min(1, dt * 8) + (dist > .5 ? Math.abs(Math.sin(G.time * 9)) * .02 : 0);
}
/* pets screen */
function buildPets(body) {
  const owned = PETS.filter(p => save.pets[p.id]).length;
  body.innerHTML = `<p class="petinfo">🐾 ${owned} / ${PETS.length} pets collected. Your equipped pet follows you in most modes. Get more by spinning the 🎡 Wheel and playing 🎄 Steal a Pet!</p><div class="petgrid">${PETS.map(p => { const has = save.pets[p.id], R = PET_RAR[p.r]; return `<div class="petcard ${has ? '' : 'locked'} ${save.pet === p.id ? 'eq' : ''}" data-id="${p.id}" style="--rc:${R.c}"><div class="pav">${petSvg(p, 56)}</div><b>${p.n}${p.xmas ? ' 🎄' : ''}</b><small style="color:${R.c}">${R.n}${has ? ' • ×' + has : ''}</small><small>+${R.inc}/s in Steal a Pet</small></div>`; }).join('')}</div>`;
  body.querySelectorAll('.petcard').forEach(c => c.onclick = () => { if (!save.pets[c.dataset.id]) { toast('🔒 Not collected yet', 1200); return; } save.pet = save.pet === c.dataset.id ? '' : c.dataset.id; persist(); buildPets(body); });
}
/* ---------------- Spin the Wheel (watch 2 ads per spin) ---------------- */
const WHEEL = [
  { l: '50', coins: 50, w: 28, c: '#e0283a' }, { l: '100', coins: 100, w: 22, c: '#2f9a3a' }, { l: 'Pet', pet: 'common', w: 14, c: '#3a63d6' }, { l: '200', coins: 200, w: 14, c: '#d6a21a' },
  { l: '500', coins: 500, w: 7, c: '#b060ff' }, { l: 'Rare Pet', pet: 'rare', w: 8, c: '#4aa8ff' }, { l: '1000', coins: 1000, w: 4, c: '#ff8a2a' }, { l: 'EPIC PET', pet: 'epic', w: 3, c: '#ff4a8a' }
];
let adBusy = false;
function showAd(n, total) {
  return new Promise(res => {
    if (typeof window.BLOXEN_SHOW_AD === 'function') { Promise.resolve().then(() => window.BLOXEN_SHOW_AD(n, total)).then(ok => res(ok !== false), () => res(false)); return; }
    const ov = document.createElement('div'); ov.id = 'adOv'; let left = 5;
    ov.innerHTML = `<div class="adbox"><small>ADVERTISEMENT ${n} / ${total}</small><div class="adscr"><b>🎄 Your ad plays here</b><span>Placeholder ad slot. Connect your ad network with <code>window.BLOXEN_SHOW_AD</code>.</span></div><button disabled id="adBtn">Reward in ${left}s…</button></div>`;
    document.body.appendChild(ov); const btn = ov.querySelector('#adBtn');
    const iv = setInterval(() => { left--; if (left > 0) btn.textContent = `Reward in ${left}s…`; else { clearInterval(iv); btn.disabled = false; btn.textContent = '✅ Done — continue'; } }, 1000);
    btn.onclick = () => { ov.remove(); res(true); };
  });
}
function wheelToday() { const d = new Date().toDateString(); if (save.wheel.day !== d) save.wheel = { day: d, spins: 0 }; return save.wheel; }
const WHEEL_MAX = 10;
function buildWheel(body) {
  const W = wheelToday();
  body.innerHTML = `<div class="wheelwrap"><div class="wptr">▼</div><canvas id="wheelCv" width="300" height="300"></canvas></div><p id="wheelMsg" class="petinfo">Watch <b>2 ads</b> to unlock one spin. Prizes: BloxenCoins and pets! (${WHEEL_MAX - W.spins} spins left today)</p><button class="prof-btn" id="wheelBtn">📺 Watch 2 ads to spin</button>`;
  const cv = $('#wheelCv'), g = cv.getContext('2d'); let ang = 0;
  const draw = () => { g.clearRect(0, 0, 300, 300); g.save(); g.translate(150, 150); g.rotate(ang); WHEEL.forEach((s, i) => { const a0 = i * Math.PI * 2 / 8, a1 = (i + 1) * Math.PI * 2 / 8; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 140, a0, a1); g.closePath(); g.fillStyle = s.c; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.save(); g.rotate((a0 + a1) / 2); g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.textAlign = 'right'; g.fillText(s.coins ? '🪙 ' + s.l : '🐾 ' + s.l, 128, 7); g.restore(); }); g.beginPath(); g.arc(0, 0, 18, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore(); };
  draw(); const btn = $('#wheelBtn'), msg = $('#wheelMsg');
  btn.onclick = async () => {
    if (adBusy) return; if (wheelToday().spins >= WHEEL_MAX) { msg.textContent = '⏳ No spins left today. Come back tomorrow!'; return; }
    adBusy = true; btn.disabled = true;
    for (let i = 1; i <= 2; i++) { msg.textContent = `📺 Ad ${i} of 2…`; const ok = await showAd(i, 2); if (!ok) { msg.textContent = '❌ The ad did not finish — no spin. Try again.'; adBusy = false; btn.disabled = false; return; } }
    msg.textContent = '🎡 Spinning…'; const tot = WHEEL.reduce((s, x) => s + x.w, 0); let r = Math.random() * tot, idx = 0; for (; idx < WHEEL.length; idx++) { r -= WHEEL[idx].w; if (r <= 0) break; } idx = Math.min(idx, 7);
    const mid = (idx + .5) * Math.PI * 2 / 8, target = ang + Math.PI * 2 * 5 + ((-Math.PI / 2 - mid - ang) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2), a0 = ang, t0 = performance.now(), DUR = 4200;
    const step = now => { const k = Math.min(1, (now - t0) / DUR), e = 1 - Math.pow(1 - k, 4); ang = a0 + (target - a0) * e; draw(); if (k < 1) requestAnimationFrame(step); else finish(WHEEL[idx]); };
    requestAnimationFrame(step);
  };
  function finish(s) {
    const W2 = wheelToday(); W2.spins++; let txt;
    if (s.coins) { save.coins += s.coins; txt = `🎉 You won 🪙 ${s.coins} BloxenCoin!`; } else { const p = rollPet(s.pet), fresh = grantPet(p.id); txt = `🎉 You won a pet: ${p.n} (${PET_RAR[p.r].n})!${fresh ? ' NEW!' : ''}`; }
    persist(); $('#coinCount').textContent = save.coins; sfx('win'); msg.innerHTML = txt + `<br><small>${WHEEL_MAX - W2.spins} spins left today</small>`; adBusy = false; btn.disabled = false;
  }
}


/* ---------------- Minecarts and rails ---------------- */
function placeCart(hit, k) {
  if (!hit || !isRail(getB(hit.x, hit.y, hit.z))) { toast('🛒 Place the minecart on a rail', 1800); return; }
  if (ents.some(e => e.kind === 'cart' && !e.dead && Math.floor(e.pos.x) === hit.x && Math.floor(e.pos.z) === hit.z)) { toast('There is already a minecart there', 1500); return; }
  const e = spawnMob('cart', hit.x + .5, hit.y + .12, hit.z + .5); e.kind = 'cart'; e.rail = hit.y; e.dx = e.dz = 0; e.speed = 0; e.tgt = null;
  if (G.finite) takeItem(k); sfx('place');
}
function cartKick(e, sp) { // push along the rail axis closest to where the player looks
  const d = lookDir(), cx = Math.floor(e.pos.x), cz = Math.floor(e.pos.z); let best = null, bs = -9;
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const has = [0, 1, -1].some(dy => isRail(getB(cx + ax, e.rail + dy, cz + az))); if (!has) continue; const sc = ax * d.x + az * d.z; if (sc > bs) { bs = sc; best = [ax, az]; } }
  if (!best) return false; e.dx = best[0]; e.dz = best[1]; e.speed = Math.max(e.speed, sp); return true;
}
function cartChoose(e) {
  const cx = Math.floor(e.pos.x), cz = Math.floor(e.pos.z);
  for (const [ax, az] of [[e.dx, e.dz], [-e.dz, e.dx], [e.dz, -e.dx]]) {
    if (!ax && !az) continue;
    for (const dy of [0, 1, -1]) {
      if (!isRail(getB(cx + ax, e.rail + dy, cz + az))) continue;
      if (dy === -1 && isRail(getB(cx + ax, e.rail, cz + az))) continue;
      if (ents.some(o => o !== e && o.kind === 'cart' && !o.dead && Math.floor(o.pos.x) === cx + ax && Math.floor(o.pos.z) === cz + az)) { e.speed = 0; return false; }
      e.dx = ax; e.dz = az; e.tgt = { x: cx + ax + .5, z: cz + az + .5, y: e.rail + dy + .12, rail: e.rail + dy, dy }; return true;
    }
  }
  return false;
}
function cartRide(e) { if (G.cart || P.dead) return; G.cart = e; e.rider = true; P.crouch = false; toast('🛒 W: push, S: brake, Shift or right-click: get off', 3500); }
function cartLeave() { const e = G.cart; if (!e) return; G.cart = null; e.rider = false; P.pos.set(e.pos.x, e.pos.y + .7, e.pos.z); P.vel.set(0, 2, 0); }
function cartRemove(e) { if (G.cart === e) G.cart = null; e.dead = true; scene.remove(e.group); const i = ents.indexOf(e); if (i >= 0) ents.splice(i, 1); }
function updateCart(e, dt) {
  const rider = G.cart === e;
  if (!isRail(getB(Math.floor(e.pos.x), e.rail, Math.floor(e.pos.z))) && !e.tgt) { // the rail was broken or we left the track
    const found = [e.rail - 1, e.rail + 1].find(y => isRail(getB(Math.floor(e.pos.x), y, Math.floor(e.pos.z))));
    if (found !== undefined) e.rail = found; else { e.speed = 0; if (!solid(Math.floor(e.pos.x), Math.floor(e.pos.y - .15), Math.floor(e.pos.z)) && e.pos.y > -10) e.pos.y -= 8 * dt; e.group.position.copy(e.pos); if (e.pos.y < -10) cartRemove(e); return; }
  }
  if (rider) {
    const w = keys.KeyW || joy.y < -.3, s = keys.KeyS || joy.y > .3;
    if (w) { if (e.speed < .1 && !e.tgt) cartKick(e, 3.2); else e.speed = Math.min(6, e.speed + 4 * dt); }
    if (s) e.speed = Math.max(0, e.speed - 7 * dt);
    if (keys.ShiftLeft || keys.ShiftRight) { cartLeave(); }
  }
  let step = e.speed * dt, guard = 8;
  while (step > 1e-4 && guard-- > 0) {
    if (!e.tgt && !cartChoose(e)) { e.speed = 0; break; }
    const dx = e.tgt.x - e.pos.x, dz = e.tgt.z - e.pos.z, dist = Math.hypot(dx, dz);
    if (dist <= step) {
      e.pos.x = e.tgt.x; e.pos.z = e.tgt.z; e.rail = e.tgt.rail; step -= dist; const dy = e.tgt.dy; e.tgt = null;
      const b = getB(Math.floor(e.pos.x), e.rail, Math.floor(e.pos.z));
      if (isPowRail(b)) e.speed = Math.min(9, e.speed + 5); else e.speed = Math.max(0, e.speed - .35);
      if (dy > 0) e.speed = Math.max(0, e.speed - 1.2); else if (dy < 0) e.speed = Math.min(9, e.speed + .8);
      if (e.speed < .15) { e.speed = 0; break; }
    } else { e.pos.x += dx / dist * step; e.pos.z += dz / dist * step; step = 0; }
  }
  const ty = e.tgt ? e.tgt.y : e.rail + .12; e.pos.y += (ty - e.pos.y) * Math.min(1, dt * 10);
  e.group.position.copy(e.pos); if (e.dx || e.dz) e.group.rotation.y = Math.atan2(-e.dx, -e.dz);
  if (e.speed > 3 && Math.random() < dt * 8) burst(e.pos.x, e.pos.y, e.pos.z, '#e8e8f0', 1, 1.5, .05);
  if (rider) { P.pos.set(e.pos.x, e.pos.y + .35, e.pos.z); P.vel.set(0, 0, 0); P.onGround = true; }
}

/* ---------------- New Year rewards ---------------- */
save.ny = save.ny || { claimed: {} };
const NY_START = new Date(2026, 11, 26), NY_DAYS = 14;
const nyPet = r => (PETS.filter(p => p.r === r)[0] || PETS.filter(p => p.r === 'epic')[0] || PETS[0]).id;
const NY_REW = [
  { c: 100 }, { c: 150 }, { ai: 50 }, { c: 200 }, { pet: 'rare' }, { c: 500, eve: 1 }, { c: 1000, pet: 'epic', day1: 1 },
  { c: 200 }, { ai: 100 }, { c: 250 }, { pet: 'rare' }, { c: 300 }, { ai: 150 }, { c: 500, pet: 'legendary' }
];
const nyDate = i => new Date(NY_START.getFullYear(), NY_START.getMonth(), NY_START.getDate() + i);
const nyKey = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const nyState = i => { const d = nyDate(i), t = new Date(); t.setHours(0, 0, 0, 0); if (save.ny.claimed[nyKey(d)]) return 'done'; return d <= t ? 'open' : 'locked'; };
const nyOpenCount = () => NY_REW.filter((_, i) => nyState(i) === 'open').length;
const nyLabel = r => [r.c ? `🪙 ${r.c}` : '', r.ai ? `⭐ ${r.ai} AI points` : '', r.pet ? `🐾 ${r.pet[0].toUpperCase() + r.pet.slice(1)} pet` : ''].filter(Boolean).join(' + ');
function nyClaim(i) {
  if (nyState(i) !== 'open') return; const r = NY_REW[i]; save.ny.claimed[nyKey(nyDate(i))] = 1;
  if (r.c) save.coins += r.c; if (r.ai) aiGive(r.ai);
  let msg = '🎆 ' + nyLabel(r); if (r.pet) { const id = nyPet(r.pet), fresh = grantPet(id); msg += fresh ? ` — new pet: ${PETS.find(p => p.id === id).n}!` : ' (you already had it, so it counts as a duplicate)'; }
  persist(); $('#coinCount').textContent = save.coins; toast(msg, 4000); sfx('win'); nyBadge();
}
function nyBadge() { const n = nyOpenCount(), b = $('#nyBadge'); if (b) { b.textContent = n; b.classList.toggle('hidden', !n); } }
function buildNewYear(body) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  body.innerHTML = `<p class="petinfo">🎆 <b>Happy New Year!</b> A new reward unlocks every day from Dec 26 to Jan 8. Missed a day? You can still claim it later.</p><div class="nygrid">${NY_REW.map((r, i) => {
    const d = nyDate(i), st = nyState(i); return `<button class="nyday ${st}${r.eve || r.day1 ? ' big' : ''}" data-i="${i}" ${st === 'open' ? '' : 'disabled'}><b>${d.toLocaleDateString('en', { month: 'short', day: 'numeric' })}</b><span>${nyLabel(r)}</span><em>${st === 'done' ? '✅ Claimed' : st === 'open' ? '🎁 Claim!' : '🔒'}</em></button>`;
  }).join('')}</div>`;
  body.querySelectorAll('.nyday.open').forEach(b => b.onclick = () => { nyClaim(+b.dataset.i); buildNewYear(body); });
}

setTimeout(nyBadge, 0);

/* ---------------- Bloxen AI: built-in Script Block helper ---------------- */
const AI_COST = { write: 20, explain: 10, fix: 15 }, AI_START = 300;
save.ai = save.ai || { pts: AI_START }; if (typeof save.ai.pts !== 'number') save.ai.pts = AI_START;
const aiOn = () => !save.aiOff;
const aiPts = () => save.ai.pts;
function aiSpend(n) { if (save.ai.pts < n) return false; save.ai.pts -= n; persist(); aiRefresh(); return true; }
function aiGive(n) { save.ai.pts += n; persist(); aiRefresh(); }
const AI_NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, thirty: 30, fifty: 50, hundred: 100 };
function aiFindItem(text) { // returns [item, qty] for the first known item/block name in the text
  const w = text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const skip = new Set(['the', 'a', 'an', 'player', 'them', 'me', 'you', 'to', 'some', 'of', 'more']);
  for (let i = 0; i < w.length; i++) for (const len of [3, 2, 1]) {
    const parts = w.slice(i, i + len); if (parts.length < len || parts.some(p => skip.has(p))) continue;
    for (const cand of [parts.join(''), parts.join('').replace(/s$/, '')]) {
      if (/^\d+$/.test(cand) || ['air'].includes(cand)) continue;
      const it = scItem(cand); if (it !== null && it !== 0) {
        let q = 1; for (let j = i - 1; j >= Math.max(0, i - 2); j--) { const v = /^\d+$/.test(w[j]) ? +w[j] : AI_NUMW[w[j]]; if (v) { q = v; break; } }
        return [it, Math.max(1, Math.min(64, q))];
      }
    }
  }
  return null;
}
function aiWrite(prompt) {
  const p = ' ' + String(prompt || '').trim().replace(/\s+/g, ' ') + ' ', low = p.toLowerCase(), out = [];
  let trig = 'click', tn = 0, m;
  if ((m = low.match(/every (\d+(?:\.\d+)?|a|one|two|three|five|ten|\d+) ?(?:s|sec|secs|second|seconds)?\b/)) && /every/.test(low)) { tn = /^\d/.test(m[1]) ? +m[1] : (AI_NUMW[m[1]] || 1); trig = 'timer'; }
  else if (/\b(touch|touched|step|steps|stepped|walk|walks|stand|stands|enter|enters|near|run into)\b/.test(low)) trig = 'touch';
  else if (/\b(start|starts|begin|begins|beginning|game starts|join|joins|spawn)\b/.test(low) && !/\bclick/.test(low)) trig = 'start';
  const head = trig === 'timer' ? 'on timer ' + Math.max(1, Math.min(3600, tn)) : 'on ' + trig, body = [];
  if (/\b(only once|once|one time|just once)\b/.test(low) && trig !== 'timer') body.push('once');
  if ((m = low.match(/cooldown (?:of )?(\d+(?:\.\d+)?)/))) body.push('cooldown ' + Math.min(60, +m[1]));
  // clauses in order of appearance
  const clauses = p.split(/\s*(?:,|;|\.|\bthen\b|\band then\b|\bafter that\b|\band\b)\s*(?![^"]*")/i).map(s => s.trim()).filter(Boolean);
  let sawWin = false, scoreGoal = null;
  for (let c of clauses) {
    const lc = c.toLowerCase(); let did = false;
    if ((m = lc.match(/(?:after|wait|in) (\d+(?:\.\d+)?) ?(?:s|sec|secs|seconds?)\b/)) && !/every/.test(lc)) { body.push('wait ' + Math.min(30, +m[1])); }
    if ((m = c.match(/\b(?:say|tell(?: them| the player| everyone)?|send (?:a )?(?:chat )?message|message|chat)\b[: ]*["“']?(.+?)["”']?$/i)) && !/\b(win|lose)\b/i.test(m[1].slice(0, 4))) { body.push('say ' + m[1].replace(/^(?:that|saying)\s+/i, '').slice(0, 80)); did = true; }
    else if ((m = c.match(/\b(?:title|big text|show (?:the )?(?:title|text))\b[: ]*["“']?(.+?)["”']?$/i))) { body.push('title ' + m[1].slice(0, 40)); did = true; }
    if (!did && /\b(give|gives|get|gets|receive|reward|drop)\b/.test(lc)) { const f = aiFindItem(c.replace(/\b(give|gives|get|gets|receive|reward|drop)\b/i, '')); if (f) { body.push(`give ${typeof f[0] === 'number' ? f[0] : f[0]} ${f[1]}`); did = true; } }
    if (!did && (m = lc.match(/\b(?:heal|restore|regenerate|recover)\b\D{0,12}(\d+)/))) { body.push('heal ' + Math.min(20, +m[1])); did = true; }
    else if (!did && /\bheal|full health|restore health\b/.test(lc)) { body.push('heal 20'); did = true; }
    if (!did && (m = lc.match(/\b(?:damage|hurt|harm|hit)\b\D{0,12}(\d+)/))) { body.push('damage ' + Math.min(20, +m[1])); did = true; }
    if (!did && (m = lc.match(/\b(?:teleport|tp|send|move|warp)\b[^0-9-]{0,24}(-?\d+)[ ,]+(-?\d+)[ ,]+(-?\d+)/))) { body.push(`tp ${m[1]} ${m[2]} ${m[3]}`); did = true; }
    if (!did && (m = lc.match(/\b(?:place|set|put|build|spawn|change)\b\s*(?:a |an |the )?([a-z ]+?)\s*(?:block )?(?:at|on|to)\s*(-?\d+)[ ,]+(-?\d+)[ ,]+(-?\d+)/))) { const it = aiFindItem(m[1]) || aiFindItem(m[1] + ' block') || (/\bair|remove|nothing\b/.test(m[1]) ? [0, 1] : null); if (it) { body.push(`setblock ${m[2]} ${m[3]} ${m[4]} ${it[0] === 0 ? 'air' : it[0]}`); did = true; } }
    if (!did && (m = lc.match(/\b(speed|jump|regen(?:eration)?|fire(?: resistance)?|strength|night(?: vision)?|haste)\b(?:[^0-9]{0,18}(\d+))?/)) && /(effect|potion|boost|give|gain|get|with|speed|jump|haste|strength|regen)/.test(lc) && !/\bnight time|set time|make it night/.test(lc)) {
      const key = m[1].startsWith('regen') ? 'regen' : m[1].startsWith('fire') ? 'fire' : m[1].startsWith('night') ? 'night' : m[1]; body.push(`effect ${key} ${Math.min(300, +(m[2] || 30))}`); did = true;
    }
    if (!did && (m = lc.match(/\b(?:set|make)?\s*(?:the )?(?:time|it)?\s*(?:to )?(day|daytime|sunset|night|nighttime)\b/)) && /\b(time|make it|set)\b/.test(lc)) { body.push('time ' + (m[1].startsWith('day') ? 'day' : m[1].startsWith('night') ? 'night' : 'sunset')); did = true; }
    if (!did && /\b(play (?:a )?sound|sound|beep|ding)\b/.test(lc)) { body.push('sound ' + (SC_SOUNDS.find(s => lc.includes(s)) || 'coin')); did = true; }
    if (!did && (m = lc.match(/\b(?:add|plus|increase|count|score)\b\D{0,14}(\d+)?\s*(?:point|points|coin|coins|score)?/)) && /\b(score|point|points|coin|coins|count)\b/.test(lc)) { body.push(`add score ${m[1] || 1}`); did = true; }
    if ((m = lc.match(/\b(?:score|points|coins)\b[^0-9]{0,18}(\d+)/)) && /\b(reach|reaches|at least|is|gets to|hits|>=)\b/.test(lc) && /\b(win|wins|finish)\b/.test(lc)) scoreGoal = +m[1];
    if (/\b(win|wins|victory|finish the game|complete the game)\b/.test(lc) && !did) { sawWin = true; const t = (c.match(/win(?:s)?\b[: ]*(?:the game )?(?:with |saying |text )?["“']?(.+?)["”']?$/i) || [])[1]; body.push('win' + (t && t.length > 1 && !/^(the )?game$/i.test(t) ? ' ' + t.slice(0, 50) : ' You win!')); }
    else if (/\b(lose|game over|die|dies|you lose|defeat)\b/.test(lc) && !did) body.push('lose You lost!');
  }
  if (!body.filter(l => !/^(once|cooldown|wait)/.test(l)).length) return { code: null, tip: 'I could not find an action in that. Try: "when clicked, give 5 diamonds and say Nice!" or "every 10 seconds heal 4" or "when touched teleport to 10 20 10".' };
  if (scoreGoal !== null && sawWin) { const wi = body.findIndex(l => l.startsWith('win')), w = body.splice(wi, 1)[0]; body.push(`if score >= ${scoreGoal}`, '  ' + w, 'end'); }
  const code = [head, ...body].join('\n'); try { scParse(code); } catch (e) { return { code: null, tip: 'I made some code but it did not pass the check (' + e.message + '). Try describing it a bit differently.' }; }
  return { code, tip: 'Here is a script for: "' + String(prompt).trim().slice(0, 80) + '". Press Save to use it.' };
}
const AI_EXPLAIN = [
  [/^on click$/, () => 'Runs when a player right-clicks the block.'], [/^on touch$/, () => 'Runs when a player steps on or against the block.'], [/^on start$/, () => 'Runs once when the game begins.'], [/^on timer (\S+)$/, m => `Runs every ${m[1]} seconds.`],
  [/^once$/, () => 'Only works the first time.'], [/^cooldown (\S+)$/, m => `Waits ${m[1]} seconds before it can run again.`], [/^say (.+)$/, m => `Sends the chat message "${m[1]}".`], [/^title (.+)$/, m => `Shows the big text "${m[1]}".`],
  [/^give (\S+)(?: (\d+))?$/, m => `Gives the player ${m[2] || 1} × ${(scItem(m[1]) !== null && (typeof scItem(m[1]) === 'number' ? BNAMES[scItem(m[1])] : (ITEMS[scItem(m[1])] || {}).n)) || m[1]}.`], [/^heal (\S+)$/, m => `Heals ${m[1]} health.`], [/^damage (\S+)$/, m => `Hurts the player for ${m[1]}.`],
  [/^tp (\S+) (\S+) (\S+)$/, m => `Teleports the player to ${m[1]}, ${m[2]}, ${m[3]}.`], [/^setblock (\S+) (\S+) (\S+) (\S+)$/, m => `Places ${m[4]} at ${m[1]}, ${m[2]}, ${m[3]} ("air" removes a block).`], [/^effect (\S+)(?: (\S+))?$/, m => `Gives the ${m[1]} effect for ${m[2] || 30} seconds.`],
  [/^sound (\S+)$/, m => `Plays the ${m[1]} sound.`], [/^wait (\S+)$/, m => `Waits ${m[1]} seconds.`], [/^time (\S+)$/, m => `Changes the time of day to ${m[1]}.`], [/^set (\S+) (\S+)$/, m => `Sets ${m[1]} to ${m[2]}.`], [/^add (\S+) (\S+)$/, m => `Adds ${m[2]} to ${m[1]}.`],
  [/^if (.+)$/, m => `Only continues if ${m[1]}.`], [/^else$/, () => 'Otherwise does this instead.'], [/^end$/, () => 'Ends the if/repeat.'], [/^repeat (\S+)$/, m => `Repeats the next commands ${m[1]} times.`], [/^win(?: (.+))?$/, m => `The players win the game${m[1] ? ': "' + m[1] + '"' : ''}.`], [/^lose(?: (.+))?$/, m => `The players lose the game${m[1] ? ': "' + m[1] + '"' : ''}.`]
];
function aiExplain(code) {
  const lines = String(code || '').split('\n').map(t => t.replace(/#.*$/, '').trim()).filter(Boolean); if (!lines.length) return 'The script is empty. Describe what you want and press Write.';
  return lines.map(l => { const key = l.replace(/^\S+/, w => w.toLowerCase()); let say = 'I am not sure what this does.'; for (const r of AI_EXPLAIN) { const mm = r[0].exec(key); if (mm) { say = r[1](mm); break; } } return '• ' + l + '  →  ' + say; }).join('\n');
}
function aiFix(code) {
  const CMDS = ['on', 'say', 'title', 'give', 'heal', 'damage', 'tp', 'effect', 'setblock', 'sound', 'wait', 'time', 'set', 'add', 'if', 'else', 'end', 'repeat', 'win', 'lose', 'cooldown', 'once'];
  const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
  let lines = String(code || '').split('\n'), notes = [];
  for (let round = 0; round < 8; round++) {
    let err = null; try { scParse(lines.join('\n')); } catch (e) { err = e.message; } if (!err) return { code: lines.join('\n'), notes, ok: true };
    const ln = +(/Line (\d+)/.exec(err) || [])[1]; let fixed = false;
    if (ln && lines[ln - 1] !== undefined) {
      const raw = lines[ln - 1], ind = raw.match(/^\s*/)[0], t = raw.trim(), w = t.split(/\s+/)[0].toLowerCase(), rest = t.slice(w.length).trim();
      const best = CMDS.map(c => [c, lev(w, c)]).sort((a, b) => a[1] - b[1])[0];
      if (/unknown|not a command|does not know|what is/i.test(err) && best && best[1] > 0 && best[1] <= 2) { lines[ln - 1] = ind + best[0] + (rest ? ' ' + rest : ''); notes.push(`Line ${ln}: "${w}" → "${best[0]}"`); fixed = true; }
      else if (/needs some text/i.test(err)) { lines[ln - 1] = ind + w + ' Hello!'; notes.push(`Line ${ln}: added some text to "${w}"`); fixed = true; }
      else if (/needs a number|number/i.test(err) && ['heal', 'damage', 'wait', 'repeat', 'cooldown'].includes(w)) { lines[ln - 1] = ind + w + ' ' + (w === 'wait' || w === 'cooldown' ? 1 : w === 'repeat' ? 3 : 4); notes.push(`Line ${ln}: gave "${w}" a number`); fixed = true; }
    }
    if (!fixed && /Trigger must be/i.test(err) && ln && lines[ln - 1] !== undefined) { const t = lines[ln - 1].trim().split(/\s+/), best = ['click', 'touch', 'start', 'timer'].map(c => [c, lev((t[1] || '').toLowerCase(), c)]).sort((a, b) => a[1] - b[1])[0]; if (best[1] <= 2) { lines[ln - 1] = 'on ' + best[0] + (best[0] === 'timer' && t[2] ? ' ' + t[2] : best[0] === 'timer' ? ' 10' : ''); notes.push(`Line ${ln}: trigger "${t[1] || ''}" → "${best[0]}"`); fixed = true; } }
    if (!fixed && /missing "end"|never closed|expected "end"|unclosed/i.test(err)) { lines.push('end'); notes.push('Added a missing "end" at the bottom'); fixed = true; }
    if (!fixed && /before any trigger|needs a trigger|outside/i.test(err)) { lines.unshift('on click'); notes.push('Added "on click" at the top'); fixed = true; }
    if (!fixed) return { code: lines.join('\n'), notes, ok: false, err };
  }
  return { code: lines.join('\n'), notes, ok: false, err: 'Too many problems' };
}
function aiRefresh() { const el = $('#aiPts'); if (el) el.textContent = save.ai.pts; }
function aiMount() {
  const old = $('#aiBox'); if (old) old.remove();
  const ro = !G.cgBuild; if (!aiOn() || ro) return;
  const box = document.createElement('div'); box.id = 'aiBox';
  box.innerHTML = `<div class="ai-h">🤖 <b>Bloxen AI</b> <span class="ai-pts">⭐ <b id="aiPts">${save.ai.pts}</b> points</span></div>
  <input id="aiIn" maxlength="200" placeholder='Describe it: "when clicked, give 5 diamonds and say Nice!"' autocomplete="off">
  <div class="ai-b"><button class="btn sm" id="aiWrite">✍️ Write code (${AI_COST.write}⭐)</button><button class="btn sm" id="aiExp">💬 Explain (${AI_COST.explain}⭐)</button><button class="btn sm" id="aiFix">🛠 Fix (${AI_COST.fix}⭐)</button></div>
  <pre id="aiOut" class="ai-out">Hi! I can write, explain and fix Script Block code. (Built-in helper, no internet needed.)</pre>`;
  $('#seCode').before(box);
  const out = t => { $('#aiOut').textContent = t; };
  const need = n => { if (save.ai.pts < n) { out(`Not enough points: that costs ${n}⭐ and you have ${save.ai.pts}⭐.`); return false; } return true; };
  $('#aiWrite').onclick = () => {
    const q = $('#aiIn').value.trim(); if (!q) { out('Tell me what the block should do first.'); return; } if (!need(AI_COST.write)) return;
    const r = aiWrite(q); if (!r.code) { out(r.tip + '\n(No points used.)'); return; }
    aiSpend(AI_COST.write); const cur = $('#seCode').value.trim(); $('#seCode').value = cur && !/^on click\nsay Hello from my Script Block!$/.test(cur) ? cur + '\n' + r.code : r.code; out(r.tip + `\n−${AI_COST.write}⭐`);
  };
  $('#aiExp').onclick = () => { if (!need(AI_COST.explain)) return; aiSpend(AI_COST.explain); out(aiExplain($('#seCode').value) + `\n−${AI_COST.explain}⭐`); };
  $('#aiFix').onclick = () => {
    if (!need(AI_COST.fix)) return; const r = aiFix($('#seCode').value);
    if (r.ok && !r.notes.length) { out('I checked the code and found no problems. (No points used.)'); return; }
    if (!r.notes.length) { out('I could not fix it automatically: ' + r.err + '\n(No points used.)'); return; }
    aiSpend(AI_COST.fix); $('#seCode').value = r.code; out((r.ok ? 'Fixed!' : 'Partly fixed (still: ' + r.err + ')') + '\n' + r.notes.join('\n') + `\n−${AI_COST.fix}⭐`);
  };
}

/* ---------------- Live update notice / kick ---------------- */
const updBanner = document.createElement('div'); updBanner.id = 'updBanner'; updBanner.className = 'hidden'; document.body.appendChild(updBanner);
const kickScr = document.createElement('div'); kickScr.id = 'kickScr'; kickScr.className = 'hidden';
kickScr.innerHTML = `<div class="kick-box"><div class="kick-ic">🛠️</div><h2>Bloxen.io is updating</h2><p id="kickMsg"></p><p class="kick-sub" id="kickSub">Trying to reconnect automatically…</p><button class="btn" id="kickOk">OK</button></div>`; document.body.appendChild(kickScr);
$('#kickOk').onclick = () => kickScr.classList.add('hidden');
let updEnd = 0, updTimer = null;
function updTick() { const s = Math.max(0, Math.ceil((updEnd - Date.now()) / 1000)); updBanner.textContent = `⚠️ ${updBanner.dataset.t} (${s}s)`; if (s <= 0) { clearInterval(updTimer); updTimer = null; } }
function updNotice(secs, text) { updEnd = Date.now() + secs * 1000; updBanner.dataset.t = text || 'Bloxen.io is updating in a minute you will be kicked!'; updBanner.classList.remove('hidden'); clearInterval(updTimer); updTimer = setInterval(updTick, 500); updTick(); chatSys('⚠️ ' + updBanner.dataset.t); sfx('hit'); }
function updCancel() { clearInterval(updTimer); updTimer = null; updBanner.classList.add('hidden'); toast('✅ The update was cancelled. You can keep playing.', 3500); }
function updKicked(text) {
  MP.maint = true; clearInterval(updTimer); updTimer = null; updBanner.classList.add('hidden');
  if (G.state === 'playing' && MP.room) { quitToMenu(); }
  $('#kickMsg').textContent = text || 'You were kicked because Bloxen.io is updating. You can join back when it is done.'; $('#kickSub').textContent = 'Trying to reconnect automatically…'; kickScr.classList.remove('hidden');
}
function updBack() { MP.maint = false; if (!kickScr.classList.contains('hidden')) { kickScr.classList.add('hidden'); toast('✅ Bloxen.io is back! You are connected again.', 4000); } }

/* ---------------- 99 Nights in the Forest ---------------- */
const NT = { on: false, kids: [], fuel: 0 }, NT_CAMP = { x: 48, z: 48 }, NT_CYCLE = 75, NT_GOAL = 99, NT_KIDS = ['Timmy', 'Lily', 'Sam', 'Mia'], NT_SKINS = ['rookie', 'neko', 'frost', 'wizard'];
const NT_FUEL = { 4: 18, 7: 7, 5: 2, 19: 2, 22: 2, stick: 3, coal: 30 };
let ntFire = null;
const ntRadius = () => NT.fuel > 0 ? 3.5 + NT.fuel * .09 : 0;
const ntCoin = n => { const k = Math.min(n, 300 - G.earned); if (k > 0) G.earned += k; };
function ntBuildFire() {
  const g = new THREE.Group(); g.position.set(NT_CAMP.x + .5, 11, NT_CAMP.z + .5);
  const mk = (w, h, d, c, x, y, z, ry, tr) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial(tr ? { color: c, transparent: true, opacity: .55 } : { color: c })); m.position.set(x, y, z); if (ry) m.rotation.y = ry; g.add(m); return m; };
  mk(1.1, .18, .18, '#5a3a1c', 0, .09, 0, .6); mk(1.1, .18, .18, '#4a2f16', 0, .09, 0, -.6); mk(1.1, .18, .18, '#5a3a1c', 0, .27, 0, 0);
  g.userData.fl = [mk(.5, .8, .5, '#ff7a1a', 0, .55, 0), mk(.32, .7, .32, '#ffc83a', 0, .65, 0), mk(.16, .5, .16, '#fff2a0', 0, .7, 0)];
  g.userData.ring = [mk(1, .04, .16, '#ffb347', 0, -.95, 0, 0, 1), mk(1, .04, .16, '#ffb347', 0, -.95, 0, 0, 1), mk(1, .04, .16, '#ffb347', 0, -.95, 0, Math.PI / 2, 1), mk(1, .04, .16, '#ffb347', 0, -.95, 0, Math.PI / 2, 1)];
  return g;
}
function ntSetLabel(k, text, col) { if (k.lbl) k.g.remove(k.lbl); k.lbl = label(text, [], col || '#ffd23a'); k.g.add(k.lbl); }
function ntStart() {
  ntCleanup();
  Object.assign(NT, { on: true, fuel: 60, night: 1, done: 0, t: 0, phase: 'day', rescued: 0, burn: 1, outT: 0, warnT: 0, hudT: 0, lastB: -1, kids: [], deerKills: 0, tick: 0 });
  ntFire = ntBuildFire(); scene.add(ntFire);
  const spots = (G.D.kids || []).slice(); for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  spots.slice(0, 4).forEach((s, i) => {
    const g = buildCharacter(getSkin(NT_SKINS[i])); g.scale.setScalar(.72); g.position.set(s[0] + .5, 11.01, s[1] + .5); scene.add(g);
    const k = { g, name: NT_KIDS[i], state: 'lost', bob: Math.random() * 6, L: g.userData.limbs, i }; ntSetLabel(k, 'Lost: ' + k.name); NT.kids.push(k);
  });
  G.freeze = false; setDaylight(1);
  toast('🔥 99 Nights: feed the fire with logs and coal. Find the 4 missing kids!', 5000);
}
function ntCleanup() {
  if (ntFire) { scene.remove(ntFire); ntFire = null; }
  NT.kids.forEach(k => scene.remove(k.g)); NT.kids = []; NT.on = false;
}
function ntUse(eye, dir) {
  const k = G.hot[G.slot], f = NT_FUEL[k]; if (!f || (G.finite && !(G.inv[k] > 0))) return false;
  const fx = NT_CAMP.x + .5 - eye.x, fy = 11.4 - eye.y, fz = NT_CAMP.z + .5 - eye.z, d = Math.hypot(fx, fy, fz) || 1;
  if (d > 6 || (fx * dir.x + fy * dir.y + fz * dir.z) / d < .8) return false;
  if (NT.fuel >= 99) { toast('🔥 The fire is already roaring!', 1000); return true; }
  if (G.finite) takeItem(k);
  NT.fuel = Math.min(100, NT.fuel + f); NT.outT = 0; P.swing = 1; sfx('pop');
  burst(NT_CAMP.x + .5, 11.6, NT_CAMP.z + .5, '#ffa31a', 8, 2.2, .12); burst(NT_CAMP.x + .5, 11.8, NT_CAMP.z + .5, '#ffe27a', 4, 1.6, .09);
  return true;
}
function ntSpawnDeer() {
  const n = NT.night, count = n >= 30 ? 3 : n >= 10 ? 2 : 1;
  for (let i = 0; i < count; i++) {
    for (let tries = 0; tries < 12; tries++) {
      const ang = Math.random() * 6.283, x = Math.max(6, Math.min(89, NT_CAMP.x + Math.cos(ang) * 38)), z = Math.max(6, Math.min(89, NT_CAMP.z + Math.sin(ang) * 38));
      if (solid(Math.floor(x), 11, Math.floor(z)) || solid(Math.floor(x), 12, Math.floor(z))) continue;
      const e = spawnMob('mdeer', x, 11.01, z); e.kind = 'mdeer'; e.hp = Math.min(220, 30 + n * 3); e.speed = Math.min(4.6, 3.2 + n * .02); e.dmg = Math.min(8, 3 + Math.floor(n / 8)); e.cd = 2; e.group.scale.setScalar(1.35); break;
    }
  }
}
function updateMDeer(e, dt) {
  e.fl -= dt; e.cd -= dt; if (e.flashing && e.fl <= 0) { setFlash(e.group, false); e.flashing = false; }
  const R = ntRadius(), cx = NT_CAMP.x + .5, cz = NT_CAMP.z + .5, cd = Math.hypot(e.pos.x - cx, e.pos.z - cz), pd = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z), pc = Math.hypot(P.pos.x - cx, P.pos.z - cz);
  let tx, tz, spd = e.speed, chase = false;
  if (NT.phase === 'day' || NT.phase === 'dawn') { tx = e.pos.x + (e.pos.x - cx); tz = e.pos.z + (e.pos.z - cz); spd *= 1.2; }
  else if (!P.dead && (R < .5 || (pc > R && pd < 36))) { tx = P.pos.x; tz = P.pos.z; chase = true; }
  else if (cd < R + 1.2) { tx = e.pos.x + (e.pos.x - cx); tz = e.pos.z + (e.pos.z - cz); spd *= 1.4; }
  else { if (e.orb === undefined) e.orb = Math.atan2(e.pos.z - cz, e.pos.x - cx); e.orb += dt * .35; const rr = R + 2.6; tx = cx + Math.cos(e.orb) * rr; tz = cz + Math.sin(e.orb) * rr; }
  let dx = tx - e.pos.x, dz = tz - e.pos.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  if (e.sx === undefined) { e.sx = e.pos.x; e.sz = e.pos.z; e.stT = 0; e.det = 0; e.dir = 1; }
  if ((e.stT += dt) > .6) { if (Math.hypot(e.pos.x - e.sx, e.pos.z - e.sz) < .4 && !(chase && d < 1.5)) { e.det = 1.4; e.dir = Math.random() < .5 ? 1 : -1; } e.sx = e.pos.x; e.sz = e.pos.z; e.stT = 0; }
  if (e.det > 0) { e.det -= dt; const a = e.dir * 1.25, c = Math.cos(a), sn = Math.sin(a), rx = dx * c - dz * sn; dz = dx * sn + dz * c; dx = rx; }
  let vx = dx * spd, vz = dz * spd; if (chase && d < 1.3) vx = vz = 0;
  e.vel.x = vx + e.kb.x; e.vel.z = vz + e.kb.z; e.kb.multiplyScalar(Math.max(0, 1 - 6 * dt));
  moveBody(e, dt, true); if (e.hitH && e.onGround && (vx || vz)) e.vel.y = 8.4;
  if (vx || vz) e.group.rotation.y = Math.atan2(-vx, -vz);
  const sp = Math.hypot(vx, vz); e.walk += sp * dt * 2.4; const sw = Math.sin(e.walk) * .6 * Math.min(1, sp / 2);
  e.L.legs.forEach((l, i) => l.rotation.x = (i === 0 || i === 3 ? 1 : -1) * sw);
  e.group.position.copy(e.pos);
  if (pd < 2.2 && Math.abs(P.pos.y - e.pos.y) < 2 && e.cd <= 0 && !P.dead && NT.phase !== 'day') { e.cd = 1.2; hurtPlayer(e.dmg, e.pos); sfx('zombie'); }
  if (e.pos.y < -15) killEnt(e, false);
}
function ntTick(dt) {
  if (!NT.on || G.state !== 'playing') return;
  NT.t += dt; const c = NT.t % NT_CYCLE, cyc = Math.floor(NT.t / NT_CYCLE);
  let b, ph;
  if (c < 45) { ph = 'day'; b = 1; } else if (c < 50) { ph = 'dusk'; b = 1 - .72 * (c - 45) / 5; } else if (c < 70) { ph = 'night'; b = .28; } else { ph = 'dawn'; b = .28 + .72 * (c - 70) / 5; }
  if (ph !== NT.phase) {
    const old = NT.phase; NT.phase = ph;
    if (ph === 'dusk') { NT.night = cyc + 1; ntSpawnDeer(); toast(`🌙 Night ${NT.night} — the Monster Deer is coming! Keep the fire big.`, 4000); sfx('zombie'); }
    if (ph === 'dawn') ents.forEach(e => { if (e.kind === 'mdeer' && !e.dead) killEnt(e, false); });
    if (ph === 'day' && old === 'dawn') {
      NT.done = cyc; ntCoin(4); toast(`☀️ Night ${NT.done} survived! +4 🪙`, 3000); sfx('check');
      if (NT.done >= NT_GOAL) { endGame(true, `You survived all ${NT_GOAL} nights!`); return; }
    }
  }
  if (Math.abs(b - NT.lastB) > .015) { NT.lastB = b; setDaylight(b); }
  const esc = 1 + Math.min(1, NT.night / NT_GOAL) * .8, rate = (ph === 'night' || ph === 'dusk' ? 1.0 : .55) * NT.burn * esc;
  NT.fuel = Math.max(0, NT.fuel - rate * dt);
  if (NT.fuel <= 0) { NT.outT += dt; if (NT.outT > 15) { endGame(false, `🔥 The fire went out on night ${NT.night}…`); return; } } else NT.outT = 0;
  if (NT.fuel < 20 && (NT.warnT -= dt) <= 0) { NT.warnT = 12; toast(NT.fuel <= 0 ? '🔥 THE FIRE IS OUT! Feed it now!' : '🔥 The fire is getting low! Feed it logs or coal.', 2500); }
  const cx = NT_CAMP.x + .5, cz = NT_CAMP.z + .5, R = ntRadius();
  if (!P.dead && P.hp < 20 && Math.hypot(P.pos.x - cx, P.pos.z - cz) < R * .7) P.hp = Math.min(20, P.hp + dt * .6);
  // flames and safe-radius outline
  NT.tick += dt; const s = NT.fuel > 0 ? .5 + NT.fuel / 100 * 1.3 : .12;
  ntFire.userData.fl.forEach((m, i) => { m.visible = NT.fuel > 0 || i === 0; m.scale.set(s * (1 + .12 * Math.sin(NT.tick * 9 + i)), s * (1 + .18 * Math.sin(NT.tick * 13 + i * 2)), s * (1 + .12 * Math.cos(NT.tick * 8 + i))); m.position.y = .2 + .4 * m.scale.y * (.8 + i * .12); });
  const rg = ntFire.userData.ring, o = [[0, -R], [0, R], [-R, 0], [R, 0]]; rg.forEach((m, i) => { m.visible = R > 0; m.scale.x = Math.max(.01, 2 * R); m.position.x = o[i][0]; m.position.z = o[i][1]; });
  // kids
  NT.kids.forEach(k => {
    k.bob += dt * 6; const gp = k.g.position;
    if (k.state === 'lost') {
      const d = Math.hypot(P.pos.x - gp.x, P.pos.z - gp.z);
      if (d < 2.4 && Math.abs(P.pos.y - gp.y) < 3 && !P.dead) { k.state = 'follow'; ntSetLabel(k, k.name + ' — follow me!', '#7dff9a'); toast(`👧 You found ${k.name}! Lead them back to the campfire.`, 3200); sfx('coin'); }
    } else if (k.state === 'follow') {
      const tx = P.pos.x + Math.sin(P.yaw) * 1.6 + Math.cos(P.yaw) * (k.i % 2 ? .9 : -.9), tz = P.pos.z + Math.cos(P.yaw) * 1.6 - Math.sin(P.yaw) * (k.i % 2 ? .9 : -.9), dx = tx - gp.x, dz = tz - gp.z, d = Math.hypot(dx, dz);
      if (d > 14) gp.set(P.pos.x, P.pos.y, P.pos.z); else if (d > .3) { const st = Math.min(d, Math.min(6.5, d * 3) * dt) / d; gp.x += dx * st; gp.z += dz * st; k.g.rotation.y = Math.atan2(-dx, -dz); animateLimbs(k.L, k.bob * 1.6, 3, false); }
      gp.y += (P.pos.y - gp.y) * Math.min(1, dt * 8);
      if (Math.hypot(gp.x - cx, gp.z - cz) < 5.5) {
        k.state = 'safe'; NT.rescued++; NT.burn = 1 - .12 * NT.rescued; ntSetLabel(k, k.name + ' ✔ safe', '#7dff9a'); ntCoin(20); sfx('win');
        toast(`🏕️ ${k.name} is safe at the camp! ${NT.rescued}/4 • The fire burns slower. +20 🪙`, 3500);
        if (NT.rescued === 4) { ntCoin(40); setBig('👧 All 4 kids saved!'); setTimeout(() => setBig(''), 2500); toast('🎉 All kids saved! +40 🪙', 3500); }
      }
    } else {
      const a = k.i * 1.57 + .8, tx = cx + Math.cos(a) * 3.2, tz = cz + Math.sin(a) * 3.2, dx = tx - gp.x, dz = tz - gp.z, d = Math.hypot(dx, dz);
      if (d > .15) { const st = Math.min(d, 3 * dt) / d; gp.x += dx * st; gp.z += dz * st; animateLimbs(k.L, k.bob * 1.6, 3, false); }
      else { k.g.rotation.y = Math.atan2(-(cx - gp.x), -(cz - gp.z)); gp.y = 11.01 + Math.abs(Math.sin(k.bob * .5)) * .12; }
    }
  });
  if ((NT.hudT -= dt) <= 0) { NT.hudT = .25; warHud(); }
}
function ntHud() {
  const ph = { day: '☀️ Day', dusk: '🌅 Dusk', night: '🌙 Night', dawn: '🌄 Dawn' }[NT.phase] || '';
  let hint = '';
  const lost = NT.kids.filter(k => k.state === 'lost');
  if (lost.length) {
    let best = null, bd = 1e9; lost.forEach(k => { const d = Math.hypot(k.g.position.x - P.pos.x, k.g.position.z - P.pos.z); if (d < bd) { bd = d; best = k; } });
    const dx = best.g.position.x - P.pos.x, dz = best.g.position.z - P.pos.z, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), ang = Math.atan2(dx * cy - dz * sy, -dx * sy - dz * cy);
    hint = `👧 Nearest lost kid: ${['⬆️', '↗️', '➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️'][((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8]} ${Math.round(bd)}m`;
  } else if (NT.kids.some(k => k.state === 'follow')) hint = '🏕️ Bring the kids to the campfire!';
  else hint = NT.rescued >= 4 ? '🎉 All kids are safe — keep the fire alive!' : '';
  const f = Math.round(NT.fuel);
  return `<div class="wscore"><span>${ph} • Night ${Math.min(NT.night, NT_GOAL)}/${NT_GOAL}</span><span>👧 ${NT.rescued}/4</span></div><div class="ntbar"><i style="width:${f}%;background:${f < 20 ? '#ff3b3b' : '#ffa31a'}"></i><em>🔥 Fire ${f}%</em></div><div class="wteam">${hint}</div>`;
}

/* ---------------- Potions ---------------- */
const POTS = {
  speedpot: { n: 'Speed', k: 'speed', t: 60, c: '#46d8ff', ic: '⚡', d: 'Run 50% faster' },
  jumppot: { n: 'Jump Boost', k: 'jump', t: 60, c: '#7dff5a', ic: '🦘', d: 'Jump much higher' },
  regenpot: { n: 'Regeneration', k: 'regen', t: 25, c: '#ff7ab8', ic: '💖', d: 'Heal over time' },
  healpot: { n: 'Healing', k: 'heal', t: 0, c: '#ff3a4a', ic: '❤️', d: 'Instantly heal 10 HP' },
  firepot: { n: 'Fire Resistance', k: 'fire', t: 120, c: '#ff9a2a', ic: '🔥', d: 'Swim in lava safely' },
  strpot: { n: 'Strength', k: 'str', t: 60, c: '#c8282a', ic: '💪', d: '60% more melee damage' },
  nightpot: { n: 'Night Vision', k: 'night', t: 180, c: '#6a5aff', ic: '👁️', d: 'See bright in the dark' },
  hastepot: { n: 'Haste', k: 'haste', t: 90, c: '#ffd23a', ic: '⛏️', d: 'Mine blocks faster' }
};
const potSpr = c => ({ P, R }) => { R(6, 2, 4, 2, '#8a6a3a'); R(6, 4, 4, 2, '#d8e8f0'); R(4, 7, 8, 7, '#d8e8f0'); R(5, 6, 6, 1, '#d8e8f0'); R(5, 9, 6, 4, c); R(5, 8, 6, 1, shadeHex(c, 1.25)); R(6, 9, 1, 3, '#ffffff'); R(5, 14, 6, 1, '#9ab0bc'); P(4, 8, '#9ab0bc'); P(11, 8, '#9ab0bc'); };
for (const id in POTS) { const p = POTS[id]; ITEMS[id] = { n: p.n + ' Potion', i: '🧪', pot: id }; SPR[id] = potSpr(p.c); }
RECIPES.push(
  { out: 'speedpot', n: 1, need: { feather: 2, 81: 1 } }, { out: 'jumppot', n: 1, need: { feather: 1, carrot: 2 } }, { out: 'regenpot', n: 1, need: { apple: 2, 81: 1 } },
  { out: 'healpot', n: 1, need: { apple: 1, goldingot: 1 } }, { out: 'firepot', n: 1, need: { 84: 1, goldingot: 1 } }, { out: 'strpot', n: 1, need: { gunpowder: 1, apple: 1, ironingot: 1 } },
  { out: 'nightpot', n: 1, need: { carrot: 2, goldingot: 1 } }, { out: 'hastepot', n: 1, need: { diamond: 1, 81: 1 } });
LOOT.decent.push(['speedpot', 1, 1], ['jumppot', 1, 1], ['healpot', 1, 1], ['strpot', 1, 1]); LOOT.great.push(['firepot', 1, 1], ['nightpot', 1, 1], ['regenpot', 1, 2], ['hastepot', 1, 1]); LOOT.junk.push(['healpot', 1, 1]);
function fxOn(k) { return !!(G.fx && G.fx[k] > 0); }
function drinkPotion(k) {
  G.placeCd = .8; const p = POTS[ITEMS[k].pot]; if (!G.fx) G.fx = {};
  if (p.k === 'heal') { if (P.hp >= 20) { toast('❤️ Already at full health', 900); return; } startUseAnim(.9); P.hp = Math.min(20, P.hp + 10); takeItem(k); sfx('eat'); toast('❤️ Healed!', 1200); refreshHud(); return; }
  if (G.fx[p.k] > p.t * .6) { toast(p.ic + ' ' + p.n + ' is already active', 900); return; }
  startUseAnim(.9); G.fx[p.k] = p.t; takeItem(k); sfx('eat'); toast(`${p.ic} ${p.n}! (${p.t}s) — ${p.d}`, 1800); if (p.k === 'night') setDaylight(G.dayB == null ? 1 : G.dayB);
}
const fxHud = document.createElement('div'); fxHud.id = 'fxhud'; document.body.appendChild(fxHud);
function fxTick(dt) {
  if (!G.fx) { G.fx = {}; } let any = false, html = '';
  for (const id in POTS) { const p = POTS[id], k = p.k; if (!(G.fx[k] > 0)) continue; G.fx[k] -= dt; any = true; if (G.fx[k] <= 0) { G.fx[k] = 0; toast(p.ic + ' ' + p.n + ' wore off', 1200); if (k === 'night') setDaylight(G.dayB == null ? 1 : G.dayB); continue; } html += `<div style="--pc:${p.c}"><span>${p.ic}</span> ${p.n} <b>${Math.ceil(G.fx[k])}s</b></div>`; }
  if (fxOn('regen') && !P.dead && P.hp < 20 && (G.regT = (G.regT || 0) - dt) <= 0) { G.regT = 1.1; P.hp = Math.min(20, P.hp + 1); refreshHud(); }
  if ((G.fxHT = (G.fxHT || 0) - dt) <= 0 || !any) { G.fxHT = .25; fxHud.innerHTML = html; fxHud.style.display = html && !G.hideUI ? '' : 'none'; }
}


/* ---------------- Script Blocks (a tiny, safe scripting language for custom games) ---------------- */
const SCRIPT_HELP = `A script is a list of triggers (on ...) with commands under each one.

TRIGGERS
 on click          when a player right-clicks the block
 on touch          when a player steps on or against the block
 on start          once, when the game begins
 on timer 10       every 10 seconds

COMMANDS
 say <text>        chat message           title <text>   big text
 give <item> [n]   e.g. give diamond 3    heal <n>  /  damage <n>
 tp <x> <y> <z>    teleport the player    effect <speed|jump|regen|fire|strength|night|haste> [seconds]
 setblock <x> <y> <z> <block>  (within 64 blocks of this one, "air" removes)
 sound <coin|hit|win|jump>     wait <seconds>      time <day|sunset|night>
 set <var> <n>   add <var> <n>   (variables are shared by all script blocks)
 if <var> <op> <n> ... else ... end    (op: == != < <= > >=; hp and kills work too)
 repeat <n> ... end                    win [text]   lose [text]
 cooldown <seconds>   once

EXAMPLE
 on touch
 once
 add coins 1
 say You found a coin!
 if coins >= 3
   title You win!
   win Collected 3 coins!
 end`;
const SC_EFFECTS = { speed: 'speed', jump: 'jump', regen: 'regen', fire: 'fire', strength: 'str', str: 'str', night: 'night', haste: 'haste' };
const SC_SOUNDS = ['coin', 'hit', 'win', 'jump', 'place', 'eat', 'swing'];
const scKey = (x, y, z) => x + ',' + y + ',' + z;
function scItem(w) {
  w = String(w || '').toLowerCase().replace(/[^a-z0-9]/g, ''); if (!w) return null; if (w === 'air') return 0;
  if (/^\d+$/.test(w)) { const n = +w; return n >= 1 && n <= 138 && n !== 97 && (BNAMES[n] || BLOCKS[n]) ? n : null; }
  for (const k in ITEMS) if (k.toLowerCase() === w || String(ITEMS[k].n).toLowerCase().replace(/[^a-z0-9]/g, '') === w) return k;
  for (const id in BNAMES) if (+id !== 97 && String(BNAMES[id]).toLowerCase().replace(/[^a-z0-9]/g, '') === w) return +id;
  return null;
}
function scParse(code) {
  const lines = String(code || '').split('\n').map((t, i) => [i + 1, t.replace(/#.*$/, '').trim()]).filter(l => l[1]), prog = { click: null, touch: null, start: null, timers: [], cd: .6, once: false };
  let i = 0; const bad = (n, m) => { throw new Error(`Line ${n}: ${m}`); }, num = (n, w, lo, hi) => { const v = w === undefined || w === '' ? NaN : Number(w); if (!isFinite(v) || v < lo || v > hi) bad(n, w === undefined ? `this command needs a number from ${lo} to ${hi}.` : `"${w}" must be a number from ${lo} to ${hi}.`); return v; };
  function block(top) {
    const ops = [];
    while (i < lines.length) {
      const [n, t] = lines[i], p = t.split(/\s+/), c = p[0].toLowerCase(), rest = t.slice(p[0].length).trim();
      if (top && c === 'on') return ops; if (c === 'end' || c === 'else') { if (top) bad(n, `"${c}" without a matching "if" or "repeat".`); return ops; } i++;
      switch (c) {
        case 'say': case 'title': if (!rest) bad(n, `${c} needs some text.`); ops.push({ c, s: rest.slice(0, 100) }); break;
        case 'give': { const k = scItem(p[1]); if (k === null || k === 0) bad(n, `Unknown item "${p[1] || ''}".`); ops.push({ c, k, n: p[2] ? num(n, p[2], 1, 64) : 1 }); break; }
        case 'heal': case 'damage': ops.push({ c, n: num(n, p[1], 1, 20) }); break;
        case 'tp': ops.push({ c, x: num(n, p[1], -5000, 5000), y: num(n, p[2], 1, 62), z: num(n, p[3], -5000, 5000) }); break;
        case 'setblock': { const k = scItem(p.slice(4).join('')); if (k === null || typeof k !== 'number') bad(n, `Unknown block "${p.slice(4).join(' ')}".`); ops.push({ c, x: num(n, p[1], -5000, 5000), y: num(n, p[2], 0, 63), z: num(n, p[3], -5000, 5000), b: k }); break; }
        case 'effect': { const e = SC_EFFECTS[String(p[1] || '').toLowerCase()]; if (!e) bad(n, 'effect must be speed, jump, regen, fire, strength, night or haste.'); ops.push({ c, e, s: p[2] ? num(n, p[2], 1, 300) : 30 }); break; }
        case 'sound': if (!SC_SOUNDS.includes(String(p[1]).toLowerCase())) bad(n, 'sound must be ' + SC_SOUNDS.join(', ') + '.'); ops.push({ c, s: p[1].toLowerCase() }); break;
        case 'wait': ops.push({ c, n: num(n, p[1], .05, 10) }); break;
        case 'time': if (!['day', 'sunset', 'night'].includes(String(p[1]).toLowerCase())) bad(n, 'time must be day, sunset or night.'); ops.push({ c, s: p[1].toLowerCase() }); break;
        case 'set': case 'add': if (!/^[a-z_][a-z0-9_]{0,15}$/i.test(p[1] || '')) bad(n, 'Give the variable a name, like coins.'); ops.push({ c, v: p[1].toLowerCase(), n: num(n, p[2], -100000, 100000) }); break;
        case 'win': case 'lose': ops.push({ c, s: rest.slice(0, 80) }); break;
        case 'cooldown': prog.cd = num(n, p[1], 0, 600); break;
        case 'once': prog.once = true; break;
        case 'repeat': { const cnt = num(n, p[1], 1, 20), body = block(false); if (i >= lines.length || !/^end$/i.test(lines[i][1])) bad(n, '"repeat" needs a matching "end".'); i++; ops.push({ c, n: cnt, a: body }); break; }
        case 'if': {
          if (!/^[a-z_][a-z0-9_]{0,15}$/i.test(p[1] || '') || !['==', '!=', '<', '<=', '>', '>='].includes(p[2])) bad(n, 'Use: if <variable> <==|!=|<|<=|>|>=> <number>'); const o = { c, v: p[1].toLowerCase(), op: p[2], n: num(n, p[3], -100000, 100000), a: block(false), b: null };
          if (i < lines.length && /^else$/i.test(lines[i][1])) { i++; o.b = block(false); } if (i >= lines.length || !/^end$/i.test(lines[i][1])) bad(n, '"if" needs a matching "end".'); i++; ops.push(o); break;
        }
        default: bad(n, `Unknown command "${p[0]}". Open the command list for help.`);
      }
    }
    return ops;
  }
  while (i < lines.length) {
    const [n, t] = lines[i], p = t.split(/\s+/); if (p[0].toLowerCase() !== 'on') bad(n, 'Start with a trigger: on click, on touch, on start or on timer 10.'); const k = (p[1] || '').toLowerCase(); i++;
    if (!['click', 'touch', 'start', 'timer'].includes(k)) bad(n, 'Trigger must be click, touch, start or timer.'); const ops = block(true);
    if (k === 'timer') prog.timers.push({ n: num(n, p[2], 1, 3600), ops, t: 0 }); else prog[k] = (prog[k] || []).concat(ops);
  }
  return prog;
}
G.cgScripts = new Map(); G.cgEd = new Map(); G.cgRuns = []; G.cgVars = {};
function scVal(v) { return v === 'hp' ? P.hp : v === 'kills' ? (G.kills || 0) : (G.cgVars[v] || 0); }
function* scExec(ops, sc, st) {
  for (const o of ops) {
    if (++st.steps > 500) { toast('📜 Script stopped: too many steps.', 2500); return; }
    switch (o.c) {
      case 'say': chatSys('📜 ' + o.s); toast('📜 ' + o.s, 3000); break;
      case 'title': setBig(o.s); setTimeout(() => setBig(''), 2500); break;
      case 'give': if (G.finite) giveItem(o.k, o.n); else if (!G.hot.includes(o.k)) { const i = G.hot.indexOf(null); G.hot[i < 0 ? G.slot : i] = o.k; refreshHotbar(); } toast(`🎁 +${G.finite ? o.n + ' ' : ''}${typeof o.k === 'number' ? BNAMES[o.k] : ITEMS[o.k].n}`, 1500); sfx('coin'); break;
      case 'heal': P.hp = Math.min(20, P.hp + o.n); refreshHud(); break;
      case 'damage': hurtPlayer(o.n); break;
      case 'tp': try { loadAround(o.x, o.z, 2, 2); } catch (e) {} P.pos.set(o.x + .5, o.y, o.z + .5); P.vel.set(0, 0, 0); break;
      case 'setblock': if (Math.abs(o.x - sc.x) <= 64 && Math.abs(o.z - sc.z) <= 64 && Math.abs(o.y - sc.y) <= 64) { if ((G.scSet = (G.scSet || 0) + 1) < 400) setBlock(o.x, o.y, o.z, o.b); } break;
      case 'effect': if (!G.fx) G.fx = {}; G.fx[o.e] = o.s; if (o.e === 'night') setDaylight(G.dayB == null ? 1 : G.dayB); toast('✨ Effect: ' + o.e + ' ' + o.s + 's', 1500); break;
      case 'sound': sfx(o.s); break;
      case 'time': G.lockA = CG_TIME[o.s]; G.skyA = G.lockA; setDaylight(clamp(0.62 + Math.sin(G.lockA) * 0.6, 0.25, 1)); break;
      case 'wait': yield o.n; break;
      case 'set': G.cgVars[o.v] = o.n; break;
      case 'add': G.cgVars[o.v] = (G.cgVars[o.v] || 0) + o.n; break;
      case 'win': if (!G.cgDone) { G.cgDone = true; endGame(true, o.s || '🏆 You won!'); } return;
      case 'lose': if (!G.cgDone) { G.cgDone = true; endGame(false, o.s || 'You lost.'); } return;
      case 'repeat': for (let r = 0; r < o.n; r++) yield* scExec(o.a, sc, st); break;
      case 'if': { const a = scVal(o.v), ok = { '==': a === o.n, '!=': a !== o.n, '<': a < o.n, '<=': a <= o.n, '>': a > o.n, '>=': a >= o.n }[o.op]; if (ok) yield* scExec(o.a, sc, st); else if (o.b) yield* scExec(o.b, sc, st); break; }
    }
  }
}
function scFire(sc, kind) {
  if (!sc.prog || !sc.prog[kind] || G.cgBuild || G.state !== 'playing') return; const now = performance.now() / 1000;
  if (sc.prog.once && sc.fired) return; if (now < (sc.cdUntil || 0)) return; sc.cdUntil = now + sc.prog.cd; sc.fired = true;
  if (G.cgRuns.length < 24) G.cgRuns.push({ gen: scExec(sc.prog[kind], sc, { steps: 0 }), w: 0 });
}
function scTick(dt) {
  G.scSet = Math.max(0, (G.scSet || 0) - dt * 300);
  for (const r of G.cgRuns.slice()) { r.w -= dt; if (r.w <= 0) { let s; try { s = r.gen.next(); } catch (e) { s = { done: true }; } if (s.done) G.cgRuns.splice(G.cgRuns.indexOf(r), 1); else r.w = s.value; } }
  if (!G.cgScripts.size || G.cgBuild || G.state !== 'playing') return;
  for (const sc of G.cgScripts.values()) {
    if (!sc.prog) continue;
    if (sc.prog.start && !sc.started) { sc.started = G.scT > 1.2 ? 1 : 0; if (sc.started) scFire(sc, 'start'); }
    sc.prog.timers.forEach(tm => { tm.t += dt; if (tm.t >= tm.n) { tm.t = 0; if (G.cgRuns.length < 24) G.cgRuns.push({ gen: scExec(tm.ops, sc, { steps: 0 }), w: 0 }); } });
    if (sc.prog.touch) { const near = Math.abs(P.pos.x - (sc.x + .5)) < .92 && Math.abs(P.pos.z - (sc.z + .5)) < .92 && P.pos.y > sc.y - 1.7 && P.pos.y < sc.y + 1.15; if (near && !sc.inside) scFire(sc, 'touch'); sc.inside = near; }
  }
  G.scT = (G.scT || 0) + dt;
}
function scLoad(world) { // called when a custom game starts
  G.cgScripts = new Map(); G.cgEd = new Map(); G.cgRuns = []; G.cgVars = {}; G.scT = 0; G.cgShow = !!(world && world.show);
  if (!world) return; if (world.edits) for (let i = 0; i + 3 < world.edits.length; i += 4) { const [x, y, z, id] = world.edits.slice(i, i + 4), k = ckey(x >> 4, z >> 4); G.cgEd.set(scKey(x, y, z), id); if (!pending.has(k)) pending.set(k, []); pending.get(k).push([x & 15, y, z & 15, id]); }
  (world.scripts || []).forEach(s => { let prog = null; try { prog = scParse(s.code); } catch (e) {} G.cgScripts.set(scKey(s.x, s.y, s.z), { x: s.x, y: s.y, z: s.z, code: s.code || '', prog }); });
}
/* ---- recording world changes while building ---- */
function scRecord(x, y, z, b, old) {
  if (!G.cgBuild) return; const k = scKey(x, y, z); G.cgEd.set(k, b);
  if (old === 97 && b !== 97) G.cgScripts.delete(k);
  if (b === 97 && old !== 97) scOpen(x, y, z, true);
}
/* ---- editor ---- */
const scEd = document.createElement('div'); scEd.id = 'scriptEd'; scEd.className = 'hidden';
scEd.innerHTML = `<div class="se-box"><h3>📜 <span id="seTitle">Script Block</span></h3><textarea id="seCode" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea><pre id="seErr"></pre>
<label id="seShowRow"><input type="checkbox" id="seShow"> Let other players see this code</label><details><summary>📖 Commands &amp; example</summary><pre id="seHelp"></pre></details>
<div class="se-btns"><button id="seSave" class="btn ok">💾 Save</button><button id="seDel" class="btn no">🗑 Remove script</button><button id="seCancel" class="btn">Close</button></div></div>`;
document.body.appendChild(scEd); $('#seHelp').textContent = SCRIPT_HELP;
let scCur = null;
function scOpen(x, y, z, isNew) {
  const k = scKey(x, y, z); let sc = G.cgScripts.get(k); if (!sc && !G.cgBuild) return;
  if (!sc) { sc = { x, y, z, code: 'on click\nsay Hello from my Script Block!', prog: null }; G.cgScripts.set(k, sc); }
  scCur = sc; const ro = !G.cgBuild; $('#seCode').value = sc.code; $('#seCode').readOnly = ro; $('#seTitle').textContent = `Script Block (${x}, ${y}, ${z})${ro ? ' — read only' : ''}`; $('#seErr').textContent = '';
  $('#seSave').style.display = $('#seDel').style.display = $('#seShowRow').style.display = ro ? 'none' : ''; $('#seShow').checked = !!G.cgShow;
  scEd.classList.remove('hidden'); G.scriptOpen = true; G.paused = true; mouse.left = mouse.right = false; if (!IS_TOUCH) document.exitPointerLock(); aiMount(); setTimeout(() => $('#seCode').focus(), 50);
}
function scClose() { scEd.classList.add('hidden'); G.scriptOpen = false; G.paused = false; scCur = null; if (!IS_TOUCH && G.state === 'playing') { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} } }
$('#seCancel').onclick = () => { if (scCur && G.cgBuild && !scCur.prog && !scCur.saved) { const k = scKey(scCur.x, scCur.y, scCur.z); /* keep the default script */ } scClose(); };
$('#seSave').onclick = () => {
  if (!scCur) return; const code = $('#seCode').value.slice(0, 2400);
  try { scCur.prog = scParse(code); } catch (e) { $('#seErr').textContent = '⚠️ ' + e.message; return; }
  scCur.code = code; scCur.saved = true; G.cgShow = $('#seShow').checked; toast('📜 Script saved. Remember to 💾 Save build in the pause menu.', 3500); scClose();
};
$('#seDel').onclick = () => { if (scCur) { setBlock(scCur.x, scCur.y, scCur.z, 0); G.cgScripts.delete(scKey(scCur.x, scCur.y, scCur.z)); } scClose(); };
scEd.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') scClose(); });
scEd.addEventListener('keyup', e => e.stopPropagation());
function scUse(h) { // right-click on a script block
  const sc = G.cgScripts.get(scKey(h.x, h.y, h.z));
  if (G.cgBuild) { if (P.crouch || !sc) scOpen(h.x, h.y, h.z); else toast('📜 Crouch + right-click to edit this script', 1800); return; }
  if (P.crouch) { if (sc && (G.cgShow || G.cgOwner) && sc.code) scOpen(h.x, h.y, h.z); else toast('🔒 The creator turned off code viewing for this game.', 2500); return; }
  if (sc) scFire(sc, 'click'); else toast('📜 This Script Block is empty.', 1500);
}
function scSaveBuild() {
  const d = G.cgDef, g = d && cgMine().find(x => x.id === d.id); if (!g) { toast('Could not find this game in My Games.', 2500); return; }
  if (G.cgEd.size > 5000) { toast('⚠️ Too many changed blocks (limit 5000). Remove some builds first.', 4000); return; }
  const edits = []; G.cgEd.forEach((id, k) => { const [x, y, z] = k.split(',').map(Number); edits.push(x, y, z, id); });
  const scripts = []; G.cgScripts.forEach(s => { if (getB(s.x, s.y, s.z) === 97) scripts.push({ x: s.x, y: s.y, z: s.z, code: s.code }); });
  g.world = { seed: SEED, show: !!G.cgShow, edits, scripts }; persist(); toast(`💾 Build saved: ${G.cgEd.size} changed blocks, ${scripts.length} script${scripts.length === 1 ? '' : 's'}.`, 3500);
}


/* ---------------- Parties + friends backup ---------------- */
MP.party = null;
const partyBanner = document.createElement('div'); partyBanner.id = 'partyBanner'; document.body.appendChild(partyBanner);
const amLeader = () => !!(MP.party && nameKey(MP.party.leader) === nameKey(MP.joinedName || save.name));
function pbAdd(html, buttons, ms) {
  const d = document.createElement('div'); d.className = 'pb'; d.innerHTML = `<span>${html}</span>`;
  buttons.forEach(([label, cls, fn]) => { const b = document.createElement('button'); b.className = 'btn sm ' + cls; b.textContent = label; b.onclick = () => { d.remove(); fn(); }; d.appendChild(b); });
  partyBanner.appendChild(d); if (ms) setTimeout(() => d.remove(), ms); while (partyBanner.children.length > 3) partyBanner.firstChild.remove();
}
function renderParty() {
  const el = $('#partyBox'); if (!el || MP.modal !== 'friends') return; const p = MP.party;
  if (!p) { el.innerHTML = '<b>🎉 Party</b><div class="fr-row"><span class="nm" style="opacity:.7">Not in a party. Press “Invite” next to an online friend to start one — then play together!</span></div>'; return; }
  el.innerHTML = `<b>🎉 Party (${p.members.length}/${p.max || 4})</b>` + p.members.map(m => `<div class="fr-row"><i class="dot ${m.online ? 'on' : ''}"></i><span class="nm">${nameHtml(m.name, m.ranks)}${nameKey(m.name) === nameKey(p.leader) ? ' 👑' : ''}</span><span class="st">${m.mode ? esc(modeName(m.mode)) : 'Menu'}</span>${amLeader() && nameKey(m.name) !== nameKey(save.name) ? `<button class="btn sm no" data-pk="${esc(m.name)}">Kick</button>` : ''}</div>`).join('')
    + `<div class="fr-row"><span class="nm" style="opacity:.75">${amLeader() ? 'You are the leader: when you press Play, your party gets a Join button.' : 'Wait for the leader to pick a game — you will get a Join button.'} Chat with your party: /p hello</span><button class="btn sm no" id="partyLeave">Leave</button></div>`;
  $('#partyLeave').onclick = () => mpSend({ t: 'party_leave' }); el.querySelectorAll('[data-pk]').forEach(b => b.onclick = () => mpSend({ t: 'party_kick', name: b.dataset.pk }));
}
function partyNet(m) {
  if (m.t === 'party') { const had = !!MP.party; MP.party = m.none ? null : m; if (m.none && had && m.why && m.why !== 'disconnected') toast('🎉 ' + m.why, 3000); renderParty(); renderFriends(); }
  else if (m.t === 'party_inv') { sfx('coin'); pbAdd(`🎉 <b>${esc(m.from)}</b> invited you to a party`, [['Accept', 'ok', () => mpSend({ t: 'party_accept', name: m.from })], ['No', 'no', () => mpSend({ t: 'party_decline', name: m.from })]], 120000); }
  else if (m.t === 'party_go') { sfx('coin'); pbAdd(`🎮 <b>${esc(m.from)}</b> is starting <b>${esc(modeName(m.mode))}</b>`, [['Join', 'ok', () => joinFriend(m.mode)], ['Later', 'no', () => {}]], 45000); }
  else if (m.t === 'party_err') { toast('🎉 ' + m.reason, 3000); frMsg(m.reason); }
  else if (m.t === 'party_info') { toast('🎉 ' + m.text, 2500); if (G.state === 'playing') chatSys('🎉 ' + m.text); }
}
// friends backup kept on this device, used to rebuild the friend list if the server ever loses its data
function friendsBackup(list) {
  const fb = new Set(save.fb || []); (list || []).forEach(f => fb.add(f.name)); save.fb = [...fb].slice(-150); persist();
  const have = new Set((list || []).map(f => nameKey(f.name)));
  if (save.fb.some(n => !have.has(nameKey(n)) && nameKey(n) !== nameKey(save.name)) && !MP.restoreSent) { MP.restoreSent = true; mpSend({ t: 'friends_restore', list: save.fb }); }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (G.state === 'playing' && !G.paused) {
    G.time += dt;
    updatePlayer(dt); interact(dt);
    for (const e of ents) if (!e.dead) updateEnt(e, dt);
    for (let i = ents.length - 1; i >= 0; i--) if (ents[i].dead) ents.splice(i, 1);
    if (G.state === 'playing') { modeLogic(dt); cgTick(dt); mpTick(dt); fluidTick(dt); lavaTick(dt); infernoTick(dt); petFollow(dt); fxTick(dt); scTick(dt); }
    weatherTick(dt);
    updateCook(dt);
    if (!G.fixed) { streamChunks(P.pos.x, P.pos.z, IS_TOUCH ? 1 : 2); if ((G.unT -= dt) <= 0) { G.unT = 2; unloadFar(P.pos.x, P.pos.z); } }
    processDirty(P.pos.x, P.pos.z, IS_TOUCH ? 1 : 2);
    if ((G.infoT -= dt) <= 0) { G.infoT = .25; if (G.state === 'playing') refreshHud(); }
  } else if (G.state === 'menu') {
    const a = now * 0.00006;
    camera.position.set(menuC.x + Math.cos(a) * 34, menuC.y + 24, menuC.z + Math.sin(a) * 34); camera.lookAt(menuC.x, menuC.y + 2, menuC.z);
    streamChunks(menuC.x, menuC.z, 2); processDirty(menuC.x, menuC.z, 2);
  }
  updateParts(dt); updateCorpses(dt); updateTracers(dt); updateFuses(dt); updateBoat(dt); updateOrbs(dt);
  { const tf = G.zoom ? 26 : (keys.KeyC && !G.paused ? 30 : (save.fov || 75)); if (Math.abs(camera.fov - tf) > .2) { camera.fov += (tf - camera.fov) * Math.min(1, dt * 14); camera.updateProjectionMatrix(); } $('#scope').classList.toggle('on', !!G.zoom && camera.fov < 40); }
  updateSky(now);
  renderer.render(scene, camera);
  if (!$('#shop').classList.contains('hidden') && pRenderer && pModel) {
    pModel.rotation.y += dt * 0.8; const s = Math.sin(now * .003) * .15;
    const L = pModel.userData.limbs; L.armL.rotation.x = s; L.armR.rotation.x = -s; pRenderer.render(pScene, pCam);
  }
}

/* ---------------- Christmas title screen: falling snow ---------------- */
(function () {
  const cv = $('#snowCv'), menu = $('#menu'); if (!cv) return; const cx = cv.getContext('2d'); let W = 0, Hh = 0; const fl = [];
  const size = () => { W = cv.width = innerWidth; Hh = cv.height = innerHeight; };
  size(); addEventListener('resize', size);
  for (let i = 0; i < 90; i++) fl.push({ x: Math.random() * 1000, y: Math.random() * 1000, r: 1 + Math.random() * 3, v: 20 + Math.random() * 45, ph: Math.random() * 6 });
  let last = 0;
  const step = t => {
    requestAnimationFrame(step); const dt = Math.min(.05, (t - last) / 1000); last = t;
    if (menu.classList.contains('hidden')) return;
    cx.clearRect(0, 0, W, Hh); cx.fillStyle = 'rgba(255,255,255,.85)';
    fl.forEach(f => { f.y += f.v * dt; f.ph += dt; f.x += Math.sin(f.ph) * 12 * dt; if (f.y > Hh + 5) { f.y = -5; f.x = Math.random() * W; } if (f.x > W) f.x = 0; cx.beginPath(); cx.arc(f.x % W, f.y, f.r, 0, 6.283); cx.fill(); });
  };
  requestAnimationFrame(step);
})();

/* ---------------- Boot ---------------- */
hand.visible = false;
loadMenuWorld();
applyLang(); $('#coinCount').textContent = save.coins; netNote(); netConnect();
setInterval(() => { if (MP.ws && MP.ws.readyState === 1) MP.ws.send('{"t":"ping"}'); }, 20000);
$('#profBtn').onclick = () => openModal('profile'); refreshProfBtn(); setInterval(refreshProfBtn, 700);
document.addEventListener('visibilitychange', () => { if (!document.hidden && MULTIPLAYER_URL && !MP.joined && !MP.denied) { MP.retry = 0; netConnect(); } });
window.addEventListener('online', () => { if (MULTIPLAYER_URL && !MP.joined && !MP.denied) { MP.retry = 0; netConnect(); } });
addEventListener('pointerdown', () => audio(), { once: true });
requestAnimationFrame(frame);
