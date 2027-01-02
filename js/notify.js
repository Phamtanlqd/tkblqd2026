/* notify.js – Nhắc tiết: lịch .ics (báo cả khi đóng app) + thông báo khi app đang chạy + cài lên điện thoại */
import { KIND_SHORT, PERIODS, lsGet, lsSet, toast, escapeHtml, naturalCompare, subjectName } from './utils.js';
import { buildDataset } from './data-loader.js';
import { fetchIndex, fetchWeek } from './publish.js';

const KEY = 'stt2.remind', SENT = 'stt2.remind.sent';
const VN = 7 * 36e5; // giờ Việt Nam (UTC+7)
const cfg = () => ({ role: 'teacher', name: '', lead: 10, on: false, ...lsGet(KEY, {}) });
let cache = null, loadedAt = 0, settings = {};

/* Đọc các tuần đã công bố còn hiệu lực */
async function weeks() {
  if (cache && Date.now() - loadedAt < 30 * 6e4) return cache;
  const idx = await fetchIndex();
  const live = (idx?.weeks || []).filter((w) => w.start && new Date(w.end || w.start).getTime() + 2 * 864e5 > Date.now());
  cache = await Promise.all(live.map(async (w) => ({ w, ds: buildDataset((await fetchWeek(w)).sources, settings) })));
  loadedAt = Date.now();
  return cache;
}

/* Danh sách tiết của người dùng, kèm thời điểm thật */
async function lessons({ role, name }) {
  const out = new Map();
  for (const { w, ds } of await weeks()) {
    const monday = new Date(new Date(w.start).getTime() + VN);
    for (const r of ds.records) {
      if ((role === 'teacher' ? r.teacher : r.class) !== name) continue;
      const p = PERIODS.find((x) => x.period === +r.period);
      if (!p) continue;
      const at = (hhmm) => {
        const [h, m] = hhmm.split(':').map(Number);
        return Date.UTC(monday.getUTCFullYear(), monday.getUTCMonth(), monday.getUTCDate() + (+r.day - 2), h, m) - VN;
      };
      const subject = r.event ? r.eventText : [subjectName(r.subjectCode), KIND_SHORT[r.kind]].filter(Boolean).join(' · ');
      const id = `${w.key}|${r.day}|${r.period}|${role}|${name}`.replace(/[^\p{L}\p{N}]+/gu, '-');
      out.set(id, {
        id, start: at(p.start), end: at(p.end), room: r.room || '',
        title: `Tiết ${r.period}: ${subject}${role === 'teacher' ? ` – lớp ${r.class}` : ''}`,
      });
    }
  }
  return [...out.values()].sort((a, b) => a.start - b.start);
}

/* ---------- Lịch .ics ---------- */
const stamp = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');
const ics = (s) => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');

async function exportCalendar() {
  const c = cfg();
  const list = (await lessons(c)).filter((l) => l.end > Date.now());
  if (!list.length) return toast('Chưa có tiết nào sắp tới trong các tuần đã công bố.', 'warning', 5000);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SmartTKB//VI', 'CALSCALE:GREGORIAN'];
  for (const l of list) {
    lines.push('BEGIN:VEVENT', `UID:${l.id}@smarttkb`, `DTSTAMP:${stamp(Date.now())}`,
      `DTSTART:${stamp(l.start)}`, `DTEND:${stamp(l.end)}`, `SUMMARY:${ics(l.title)}`,
      ...(l.room ? [`LOCATION:${ics(l.room)}`] : []),
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${ics(l.title)}`, `TRIGGER:-PT${c.lead}M`, 'END:VALARM',
      'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  a.download = 'lich-day-hoc.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast(`Đã tạo lịch ${list.length} tiết. Mở file để thêm vào Lịch.`, 'success', 5000);
}

/* ---------- Thông báo khi app đang chạy ---------- */
async function notify(title, body, tag) {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification(title, { body, tag, icon: 'assets/icons/icon-192.png', vibrate: [200, 100, 200], data: './index.html#/remind' });
}

async function tick() {
  const c = cfg();
  if (!c.on || !c.name || !('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const now = Date.now(), sent = lsGet(SENT, []);
    for (const l of await lessons(c)) {
      if (sent.includes(l.id) || now < l.start - c.lead * 6e4 || now >= l.start) continue;
      await notify(l.title, `Vào học sau ${Math.ceil((l.start - now) / 6e4)} phút${l.room ? ` · ${l.room}` : ''}`, l.id);
      sent.push(l.id);
      lsSet(SENT, sent.slice(-50));
    }
  } catch (e) { console.warn('Nhắc tiết:', e); }
}

export function startReminders(ctx) {
  settings = ctx.settings;
  tick();
  setInterval(tick, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
}

/* ---------- Trang cấu hình ---------- */
export async function renderRemind(host, _ds, ctx) {
  const c = cfg();
  host.innerHTML = '<div class="empty-state glass">Đang tải lịch…</div>';
  let names = [], next = [];
  try {
    const all = (await weeks()).flatMap((x) => x.ds.records);
    names = [...new Set(all.map((r) => (c.role === 'teacher' ? r.teacher : r.class)).filter(Boolean))].sort(naturalCompare);
    if (c.name) next = (await lessons(c)).filter((l) => l.end > Date.now()).slice(0, 6);
  } catch { host.innerHTML = '<div class="empty-state glass">Không tải được lịch. Kết nối mạng rồi mở lại trang này.</div>'; return; }
  if (!location.hash.startsWith('#/remind')) return;

  const opt = (v, t, cur) => `<option value="${escapeHtml(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${escapeHtml(t)}</option>`;
  const fmt = (t) => new Date(t).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  host.innerHTML = `<div class="glass p-3 mb-3">
      <h5>Nhắc tiết của tôi</h5>
      <label class="form-label">Tôi là</label>
      <select id="rmRole" class="form-select mb-2">${opt('teacher', 'Giáo viên', c.role)}${opt('class', 'Học sinh', c.role)}</select>
      <select id="rmName" class="form-select mb-2" aria-label="Tên giáo viên hoặc lớp">${opt('', c.role === 'teacher' ? 'Chọn tên giáo viên' : 'Chọn lớp', c.name)}${names.map((n) => opt(n, n, c.name)).join('')}</select>
      <label class="form-label">Báo trước</label>
      <select id="rmLead" class="form-select mb-3">${[5, 10, 15, 30].map((m) => opt(m, `${m} phút`, c.lead)).join('')}</select>
      <button class="btn btn-primary w-100 mb-1" id="rmCal" ${c.name ? '' : 'disabled'}>Thêm vào Lịch điện thoại</button>
      <div class="small text-muted mb-3">Chuông báo cả khi đã đóng app. Khi TKB thay đổi, hãy xóa lịch cũ rồi thêm lại. Nên lưu vào một lịch riêng. Google Lịch có thể bỏ qua giờ báo trong file, cần đặt thông báo mặc định cho lịch đó.</div>
      <button class="btn btn-outline-primary w-100 mb-1" id="rmOn" ${c.name ? '' : 'disabled'}>${c.on ? 'Tắt thông báo trong app' : 'Bật thông báo trong app'}</button>
      <div class="small text-muted">Chỉ báo khi app đang mở hoặc còn chạy nền.</div>
    </div>
    <div class="glass p-3 mb-3"><h6>Tiết sắp tới</h6>
      ${next.map((l) => `<div class="mb-2"><b>${escapeHtml(l.title)}</b><br><small>${fmt(l.start)}</small></div>`).join('') || `<small>${c.name ? 'Không có tiết nào trong các tuần đã công bố.' : 'Chọn tên hoặc lớp để xem.'}</small>`}
    </div>
    ${installed ? '' : `<div class="glass p-3"><h6>Cài lên điện thoại</h6>
      <p class="small mb-2">${ios ? 'Mở bằng Safari, bấm nút Chia sẻ, chọn “Thêm vào MH chính”.' : 'Mở bằng Chrome, bấm menu ⋮, chọn “Cài đặt ứng dụng” hoặc “Thêm vào màn hình chính”.'}</p>
      ${ctx.canInstall() ? '<button class="btn btn-primary btn-sm" id="rmInstall">Cài đặt ngay</button>' : ''}</div>`}`;

  const save = (patch) => { lsSet(KEY, { ...cfg(), ...patch }); renderRemind(host, _ds, ctx); };
  const $ = (s) => host.querySelector(s);
  $('#rmRole').onchange = (e) => save({ role: e.target.value, name: '' });
  $('#rmName').onchange = (e) => save({ name: e.target.value });
  $('#rmLead').onchange = (e) => save({ lead: +e.target.value });
  $('#rmCal').onclick = () => exportCalendar().catch((e) => toast('Không tạo được lịch: ' + e.message, 'danger'));
  $('#rmInstall')?.addEventListener('click', ctx.install);
  $('#rmOn').onclick = async () => {
    if (cfg().on) return save({ on: false });
    if (!('Notification' in window)) return toast(ios ? 'Hãy thêm app vào màn hình chính rồi mở từ biểu tượng.' : 'Trình duyệt này không hỗ trợ thông báo.', 'warning', 5000);
    if (await Notification.requestPermission() !== 'granted') return toast('Bạn chưa cho phép thông báo. Hãy bật lại trong cài đặt trình duyệt.', 'warning', 5000);
    save({ on: true });
    notify('Đã bật nhắc tiết', `App sẽ báo trước ${cfg().lead} phút.`, 'test').catch((e) => console.warn(e));
    tick();
  };
}
