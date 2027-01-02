/* =====================================================================
 * data-loader.js – Đọc file Excel (.xls/.xlsx), nhận dạng loại TKB,
 * chuẩn hóa thành bản ghi { teacher, subject, class, room, day, period }
 * và dựng chỉ mục tra cứu nhanh.
 * ===================================================================== */
import {
  cleanText, normalize, isClassName, normClass, gradeOf, parseSubject, subjectName,
  naturalCompare, DEFAULT_SCHOOL, AFTERNOON_FIRST, KIND_SHORT,
} from './utils.js';
import { TEACHER_IDENTITY_HISTORY } from '../assets/data/teacher-identity-history.js';

/* ---------------------------------------------------------------------
 * 1. Đọc sheet → lưới 2 chiều (đã "trải" các ô gộp)
 * --------------------------------------------------------------------- */
function cleanCell(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return v;
  const t = cleanText(v);
  return t === '' ? null : t;
}

/** Chuyển worksheet thành mảng 2 chiều, copy giá trị ô gộp ra toàn vùng gộp */
export function sheetToGrid(XLSX, ws) {
  if (!ws || !ws['!ref']) return [];
  const range = XLSX.utils.decode_range(ws['!ref']);
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, blankrows: true, raw: true });
  const width = range.e.c - range.s.c + 1;
  const height = range.e.r - range.s.r + 1;
  const grid = [];
  for (let r = 0; r < height; r++) {
    const src = rows[r] || [];
    const row = new Array(width).fill(null);
    for (let c = 0; c < width; c++) row[c] = cleanCell(src[c]);
    grid.push(row);
  }
  // Trải ô gộp (merged cells)
  for (const m of ws['!merges'] || []) {
    const r0 = m.s.r - range.s.r, c0 = m.s.c - range.s.c;
    const v = grid[r0]?.[c0];
    if (v === null || v === undefined) continue;
    for (let r = r0; r <= m.e.r - range.s.r; r++) {
      for (let c = c0; c <= m.e.c - range.s.c; c++) {
        if (grid[r] && grid[r][c] === null) grid[r][c] = v;
      }
    }
  }
  return grid;
}

/* ---------------------------------------------------------------------
 * 2. Các hàm hỗ trợ nhận dạng
 * --------------------------------------------------------------------- */
const str = (v) => (v === null || v === undefined ? '' : String(v));

/** "Thứ 2", "Thứ hai", "T2"… → 2..7 (CN → 8) */
export function parseDay(v) {
  const s = normalize(str(v)).trim();
  if (!s) return 0;
  let m = s.match(/^thu\s*([2-7])$/);
  if (m) return +m[1];
  m = s.match(/^thu\s*(hai|ba|tu|nam|sau|bay)$/);
  if (m) return { hai: 2, ba: 3, tu: 4, nam: 5, sau: 6, bay: 7 }[m[1]];
  if (/^t\s*([2-7])$/.test(s)) return +s.replace(/\D/g, '');
  if (/^(chu nhat|cn)$/.test(s)) return 8;
  return 0;
}
const asInt = (v) => {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v);
  const m = str(v).match(/^\s*(?:tiet\s*)?(\d{1,2})\s*$/i);
  return m ? +m[1] : 0;
};
const countDays = (row) => row.filter((c) => parseDay(c) >= 2 && parseDay(c) <= 7).length;

/** Tìm thông tin chung (trường, tuần, ngày áp dụng) ở vài dòng đầu */
function extractMeta(grid) {
  const meta = { school: '', week: 0, start: null, end: null, term: '' };
  for (let r = 0; r < Math.min(grid.length, 12); r++) {
    const row = grid[r];
    for (let c = 0; c < row.length; c++) {
      const t = str(row[c]);
      if (!t) continue;
      if (!meta.school && /^tr[uư][oờ]ng\b/i.test(t) && t.length > 8) meta.school = t;
      if (!meta.school && /^tr[uư][oờ]ng$/i.test(t) && row[c + 1]) meta.school = 'Trường ' + str(row[c + 1]);
      const w = t.match(/tu[aầ]n\s*(\d{1,2})/i);
      if (w && !meta.week) {
        meta.week = +w[1];
        const ds = [...t.matchAll(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/g)];
        if (ds[0]) meta.start = new Date(+ds[0][3], +ds[0][2] - 1, +ds[0][1]).toISOString();
        if (ds[1]) meta.end = new Date(+ds[1][3], +ds[1][2] - 1, +ds[1][1]).toISOString();
      }
      const y = t.match(/n[aă]m h[oọ]c\s*([\d]{4}\s*[-–]\s*[\d]{4})/i);
      if (y && !meta.term) meta.term = y[1].replace(/\s+/g, '');
    }
  }
  if (meta.start && !meta.end) meta.end = new Date(new Date(meta.start).getTime() + 5 * 864e5).toISOString();
  return meta;
}

/** Nhận dạng loại sheet: 'teacher' | 'class' | 'entity' | null */
export function detectSheet(grid) {
  const lim = Math.min(grid.length, 20);
  for (let r = 0; r < lim; r++) {
    const row = grid[r];
    // TKB giáo viên: ô "Giáo viên" ở đầu dòng tiêu đề
    for (let c = 0; c < Math.min(3, row.length); c++) {
      if (/^(giao vien|ho ten giao vien|ho va ten|gv)$/.test(normalize(str(row[c])))) {
        if (countDays(row) >= 3 || countDays(grid[r + 1] || []) >= 3) return { kind: 'teacher', headerRow: r, nameCol: c };
      }
    }
    // TKB lớp: một dòng có ≥3 ô là tên lớp (10A1, 11B2…)
    const classCols = row.map((v, i) => (typeof v === 'string' && isClassName(v) ? i : -1)).filter((i) => i >= 0);
    if (classCols.length >= 3) {
      // TKB lớp buổi sáng có cột "tiết" (số 1..n) bên trái; TKB buổi chiều chỉ có nhãn thứ, mỗi thứ là một khối dòng
      let periodCells = 0;
      for (let k = r + 1; k < Math.min(grid.length, r + 40); k++) {
        for (let c = 0; c < classCols[0]; c++) if (asInt(grid[k][c]) > 0) periodCells++;
      }
      return { kind: periodCells >= 3 ? 'class' : 'afternoon', headerRow: r, firstClassCol: classCols[0] };
    }
  }
  // Sheet đơn (mỗi sheet 1 lớp / 1 giáo viên): dòng có ≥4 nhãn thứ
  for (let r = 0; r < lim; r++) if (countDays(grid[r]) >= 4) return { kind: 'entity', headerRow: r };
  return null;
}

/* ---------------------------------------------------------------------
 * 3. Parser từng loại
 * --------------------------------------------------------------------- */

/** Tách 1 ô TKB giáo viên → danh sách {class, subjectRaw, room} (hỗ trợ nhiều lớp / ô) */
function parseTeacherCell(text) {
  const out = [];
  for (const part of str(text).split(/[\n\r;]+/).map(cleanText).filter(Boolean)) {
    let body = part, room = '';
    const rm = body.match(/\(([^)]+)\)\s*$/);
    if (rm) { room = cleanText(rm[1]); body = cleanText(body.replace(rm[0], '')); }
    const m = body.match(/^(.+?)\s*[-–—]\s*(.+)$/);
    if (m && isClassName(m[1])) out.push({ cls: normClass(m[1]), subjectRaw: m[2], room });
    else if (isClassName(body)) out.push({ cls: normClass(body), subjectRaw: '', room });
    else out.push({ bad: part });
  }
  return out;
}

function parseTeacherSheet(grid, { headerRow, nameCol }) {
  // Dòng tiết nằm ngay dưới dòng thứ (hoặc cùng dòng nếu gộp)
  let periodRow = headerRow;
  for (let r = headerRow; r < Math.min(grid.length, headerRow + 4); r++) {
    if (grid[r].filter((v, i) => i > nameCol && asInt(v) > 0).length >= 5) { periodRow = r; break; }
  }
  const colMap = {};
  let lastDay = 0;
  for (let c = nameCol + 1; c < grid[headerRow].length; c++) {
    const d = parseDay(grid[headerRow][c]);
    if (d) lastDay = d;
    const p = asInt(grid[periodRow][c]);
    if (lastDay && p) colMap[c] = { day: lastDay, period: p };
  }
  const records = [], teachers = [], issues = [];
  for (let r = periodRow + 1; r < grid.length; r++) {
    const name = cleanText(grid[r][nameCol]);
    if (!name || name.length > 60 || asInt(name)) continue;
    if (!teachers.includes(name)) teachers.push(name);
    for (const [c, { day, period }] of Object.entries(colMap)) {
      const v = grid[r][c];
      if (v === null) continue;
      for (const e of parseTeacherCell(v)) {
        if (e.bad) { issues.push({ type: 'parse', msg: `Ô không nhận dạng được: "${e.bad}" (GV ${name}, thứ ${day}, tiết ${period})` }); continue; }
        const s = parseSubject(e.subjectRaw);
        records.push({ teacher: name, subjectCode: s.code, class: e.cls, room: e.room, day, period, event: s.event, eventText: s.event ? s.name : '' });
      }
    }
  }
  return { records, teachers, issues };
}

function parseClassSheet(grid, { headerRow, firstClassCol }) {
  const classCols = {};
  grid[headerRow].forEach((v, i) => { if (i >= firstClassCol && typeof v === 'string' && isClassName(v)) classCols[i] = normClass(v); });
  const records = [], notes = [], issues = [];
  let day = 0;
  for (let r = headerRow + 1; r < grid.length; r++) {
    const row = grid[r];
    let period = 0;
    for (let c = 0; c < firstClassCol; c++) {
      const d = parseDay(row[c]); if (d) day = d;
      const p = asInt(row[c]); if (p) period = p;
    }
    if (!period) {
      const note = cleanText(row.find((v) => typeof v === 'string' && v.length > 25) || '');
      if (note && !notes.includes(note)) notes.push(note);
      continue;
    }
    if (!day) continue;
    for (const [c, cls] of Object.entries(classCols)) {
      const v = row[c];
      if (v === null) continue;
      const lines = str(v).split(/[\n\r]+/).map(cleanText).filter(Boolean);
      let room = '';
      const rm = lines[0].match(/\(([^)]+)\)\s*$/);
      let subjectRaw = lines[0];
      if (rm) { room = rm[1]; subjectRaw = cleanText(subjectRaw.replace(rm[0], '')); }
      const s = parseSubject(subjectRaw);
      records.push({ teacher: lines[1] || '', subjectCode: s.code, class: cls, room, day, period, event: s.event, eventText: s.event ? s.name : '' });
    }
  }
  return { records, classes: Object.values(classCols), notes, issues };
}


/* ---------------------------------------------------------------------
 * TKB buổi chiều: mỗi thứ là một khối dòng (ô gộp cột A), không có cột tiết.
 * Dòng thứ k của khối = tiết (AFTERNOON_FIRST + k - 1).
 * Ô có dạng: "GDĐP Hường", "Hóa CK Hồng", "HSGCT Lý 10 - Thoa", "HSG QG ANH - Hương",
 *            "AI - Hằng", "TC Hóa - Tú", "Thỉnh giảng", "Sinh hoạt CLB …"
 * ------------------------------------------------------------------- */
const HINT_SUBJECT = { NN: ['NN', 'NN2'], 'Đ': ['DIA'], H: ['HOA'], S: ['SU', 'SINH'] };

/** Tách tên giáo viên viết tắt và hậu tố gợi ý bộ môn ("Tuyết NN", "HuyênĐ", "AnhS") */
function splitTeacherHint(raw) {
  let t = cleanText(raw), hint = '';
  let m = t.match(/^(.*\S)\s+(NN)$/);
  if (m) return { name: m[1], hint: m[2] };
  m = t.match(/^(.*[a-zà-ỹ])(NN)$/);
  if (m) return { name: m[1], hint: 'NN' };
  const words = t.split(' ');
  const last = words[words.length - 1];
  m = last.match(/^(.+?[a-zà-ỹ])([A-ZĐ])$/);
  if (m && !last.includes('.')) { words[words.length - 1] = m[1]; t = words.join(' '); hint = m[2]; }
  return { name: t, hint };
}

/** Phân tích một ô TKB buổi chiều */
export function parseAfternoonCell(text) {
  let raw = cleanText(text);
  // "HV, DH <môn> <khối> - <GV>": tách tiền tố để nhận đúng môn và giáo viên
  const hv = /^hv\s*,\s*dh\s+/i;
  if (hv.test(raw)) {
    const cell = parseAfternoonCell(raw.replace(hv, ''));
    return cell && !cell.event ? { ...cell, kind: cell.kind || 'HVDH' } : cell;
  }
  // "T.trung P.Anh", "T.Trung Ck Hằng" → tiếng Trung
  raw = raw.replace(/^t\.\s*trung(?=\s|$)/i, 'Trung');
  if (!raw) return null;
  if (/^th[ỉi]nh gi[ảa]ng$/i.test(raw)) return { visiting: true };
  // Hoạt động/lịch chung phải được nhận diện trước khi tách hậu tố giáo viên.
  if (/^(?:h[oọ]c b[uù] ch[ií]nh kh[oó]a|ngh[iỉ] l[eễ].*|l[oớ]p .+ h[oọ]c ck)$/i.test(raw)
      || /^h[oọ]c t[aạ]i ph[oò]ng\b/i.test(raw) || /^sinh ho[ạa]t\b/i.test(raw) || raw.length > 45) {
    return { event: true, text: raw };
  }

  // TKB chiều chính khóa thường chỉ ghi tên môn. Không tách từ cuối
  // của "Hoa hoc", "Vat ly", "Tin hoc"... thành tên giáo viên.
  const exactSubject = parseSubject(raw);
  if (exactSubject.code && !exactSubject.event && !exactSubject.code.startsWith('X_')) {
    return { kind: '', grade: 0, subjectCode: exactSubject.code, subjectRaw: raw, teacherShort: '', hint: '' };
  }

  let left = raw, right = '';
  const hy = raw.match(/^(.*?)\s*[-–—]\s*(.+)$/);
  if (hy) { left = hy[1].trim(); right = hy[2].trim(); }
  const words = left.split(/\s+/).filter(Boolean);
  let kind = '';
  const head = normalize(words[0] || '');
  if (head === 'hsgct' || head === 'hsgqg') { kind = head === 'hsgct' ? 'HSGCT' : 'HSGQG'; words.shift(); }
  else if (head === 'hsg') {
    const nx = normalize(words[1] || '');
    if (nx === 'ct' || nx === 'qg') { kind = nx === 'ct' ? 'HSGCT' : 'HSGQG'; words.splice(0, 2); } else words.shift();
  } else if (head === 'tc' && hy) { kind = 'TC'; words.shift(); }

  let teacherRaw = right;
  if (!hy) {
    // Dạng cũ "GDĐP Hường": chỉ tách GV nếu phần đầu là tên môn đã biết.
    let matched = false;
    for (let cut = words.length - 1; cut >= 1; cut--) {
      const candidate = words.slice(0, cut).join(' ');
      const s = parseSubject(candidate);
      if (s.code && !s.event && !s.code.startsWith('X_')) {
        teacherRaw = words.slice(cut).join(' ');
        words.splice(0, words.length, ...words.slice(0, cut));
        matched = true;
        break;
      }
    }
    if (!matched) teacherRaw = '';
    if (normalize(teacherRaw.split(/\s+/)[0] || '') === 'ck') {
      kind = kind || 'CK';
      teacherRaw = teacherRaw.split(/\s+/).slice(1).join(' ');
    }
  }
  if (words.length && normalize(words[words.length - 1]) === 'ck') { kind = kind || 'CK'; words.pop(); }

  const gradeM = words.join(' ').match(/\d{2}/);
  const subjectRaw = words.map((w) => w.replace(/\d+/g, '')).filter(Boolean).join(' ');
  const { name, hint } = splitTeacherHint(teacherRaw);
  const subj = subjectRaw ? parseSubject(subjectRaw) : { code: '' };
  if (subj.event && !teacherRaw) return { event: true, text: subj.name };
  return { kind, grade: gradeM ? +gradeM[0] : 0, subjectCode: subj.code, subjectRaw, teacherShort: name, hint };
}

function parseAfternoonSheet(grid, { headerRow, firstClassCol }) {
  const classCols = {};
  grid[headerRow].forEach((v, i) => { if (i >= firstClassCol && typeof v === 'string' && isClassName(v)) classCols[i] = normClass(v); });
  const records = [], notes = [], issues = [];
  let day = 0, idx = 0, lastDayRow = -2;
  for (let r = headerRow + 1; r < grid.length; r++) {
    const row = grid[r];
    let d = 0;
    for (let c = 0; c < firstClassCol; c++) d = d || parseDay(row[c]);
    // Dòng không ghi thứ, cùng một nội dung cho mọi lớp, nằm ngay dưới khối ngày (vd "Sinh hoạt Đảng") = tiết chung của ngày đó
    if (!d && day && r === lastDayRow + 1) {
      const vals = Object.keys(classCols).map((c) => row[c]);
      if (vals[0] && vals.every((v) => v === vals[0])) d = day;
    }
    if (!d) {
      const note = cleanText(row.find((v) => typeof v === 'string' && v.length > 25) || '');
      if (note && !notes.includes(note)) notes.push(note);
      continue;
    }
    if (d === day) idx++; else { day = d; idx = 0; }
    const period = AFTERNOON_FIRST + idx;
    lastDayRow = r;
    for (const [c, cls] of Object.entries(classCols)) {
      const v = row[c];
      if (v === null) continue;
      const cell = parseAfternoonCell(v);
      if (!cell) continue;
      const base = { teacher: '', teacherShort: '', class: cls, room: '', day, period, kind: '', grade: 0, hint: '' };
      if (cell.visiting) records.push({ ...base, subjectCode: 'EVENT', event: true, eventText: 'Thỉnh giảng', kind: 'visiting' });
      else if (cell.event) {
        const full = cell.text;
        const short = full.split(/\.\s+(?=Tại)/)[0].replace(/\s+/g, ' ');
        if (short !== full && !notes.includes(full)) notes.push(full);
        records.push({ ...base, subjectCode: 'EVENT', event: true, eventText: short === short.toUpperCase() ? short.charAt(0) + short.slice(1).toLowerCase() : short });
      } else records.push({ ...base, ...cell, event: false, eventText: '' });
    }
  }
  return { records, classes: Object.values(classCols), notes, issues };
}


/* ---------------------------------------------------------------------
 * Khớp tên giáo viên viết tắt của TKB buổi chiều ("Hồng", "Ng.Hạnh", "L.Thủy")
 * với họ tên đầy đủ trong TKB giáo viên buổi sáng.
 * ------------------------------------------------------------------- */
function shortParts(short) {
  const abbr = [], core = [];
  // Chấp nhận cả dạng có dấu chấm (T.) và không có dấu chấm (T):
  // "Thuỷ T", "T. Thuỷ", "Ng. Hạnh".
  cleanText(short).split(/\s+/).filter(Boolean).forEach((token) => {
    const t = normalize(token.replace(/\.$/, ''));
    if (!t) return;
    if (token.endsWith('.') || t.length === 1) abbr.push(t);
    else core.push(t);
  });
  return { abbr, core };
}
const teacherMatchWords = (name) => {
  const words = normalize(name).split(' ').filter(Boolean);
  // Hậu tố NN phân biệt một hồ sơ giáo viên riêng; chỉ bỏ trong phép so khớp
  // tên gọi ngắn, tuyệt đối không thay đổi tên gốc trong dữ liệu/hiển thị.
  if (words.length) {
    const last = words[words.length - 1];
    if (last === 'nn') words.pop();
    else if (last.endsWith('nn') && last.length > 2) words[words.length - 1] = last.slice(0, -2);
  }
  return words;
};
const teacherHasNNIdentity = (name) => {
  const n = normalize(name).trim();
  return n.endsWith(' nn') || /[a-z]nn$/.test(n);
};
// Chuẩn hóa khóa danh tính để 'Nguyệt NN' và 'NguyệtNN' là cùng hồ sơ.
const teacherIdentityKey = (name) => normalize(name).replace(/\s*nn$/, 'nn').replace(/\s+/g, ' ').trim();
const findTeacherNameByIdentity = (name, idx) => idx.list.find((t) => teacherIdentityKey(t.name) === teacherIdentityKey(name))?.name || ''; 

const nameMatches = (words, { abbr, core }) => {
  if (!core.length || words.length < core.length) return false;
  const tail = words.slice(-core.length);
  if (!core.every((w, i) => w === tail[i])) return false;
  const front = words.slice(0, words.length - core.length);
  return abbr.every((a) => front.some((w) => w.startsWith(a)));
};

/** Chỉ mục giáo viên dựng từ các bản ghi buổi sáng: tên, môn đã dạy, lớp đã dạy */
function buildTeacherIndex(records, extraNames, history = TEACHER_IDENTITY_HISTORY) {
  const byName = new Map();
  const byClassSubject = new Map();
  const byGradeSubject = new Map();
  const bySubject = new Map();
  const touch = (name) => {
    if (byName.has(name)) return byName.get(name);
    const sameIdentity = [...byName.values()].find((t) => teacherIdentityKey(t.name) === teacherIdentityKey(name));
    if (sameIdentity) return sameIdentity;
    const item = { name, words: teacherMatchWords(name), subjects: new Set(), classes: new Set(), grades: new Set(), cnt: {} };
    byName.set(name, item);
    return item;
  };
  // Khử trùng lặp tên theo khóa danh tính; ưu tiên cách ghi từ TKB tuần hiện tại.
  for (const name of extraNames) touch(name);
  // Bổ sung môn/lớp lịch sử vào đúng hồ sơ, kể cả khác cách viết hậu tố NN.
  for (const [name, profile] of Object.entries(history?.teacherProfiles || {})) {
    const t = [...byName.values()].find((x) => teacherIdentityKey(x.name) === teacherIdentityKey(name)) || touch(name);
    (profile.subjects || []).forEach((code) => t.subjects.add(code));
    (profile.classes || []).forEach((cls) => { t.classes.add(cls); t.grades.add(gradeOf(cls)); });
  }
  for (const r of records) {
    if (!r.teacher || r.event) continue;
    const t = touch(r.teacher);
    if (r.subjectCode) {
      t.subjects.add(r.subjectCode);
      t.cnt[r.subjectCode] = (t.cnt[r.subjectCode] || 0) + 1;
      const k = `${r.class}|${r.subjectCode}`;
      const set = byClassSubject.get(k) || new Set();
      set.add(r.teacher);
      byClassSubject.set(k, set);
      const gradeKey = `${gradeOf(r.class)}|${r.subjectCode}`;
      const gradeSet = byGradeSubject.get(gradeKey) || new Set();
      gradeSet.add(r.teacher);
      byGradeSubject.set(gradeKey, gradeSet);
      const subjectSet = bySubject.get(r.subjectCode) || new Set();
      subjectSet.add(r.teacher);
      bySubject.set(r.subjectCode, subjectSet);
    }
    t.classes.add(r.class);
    t.grades.add(gradeOf(r.class));
  }
  byName.forEach((t) => { t.mainSubject = Object.keys(t.cnt).sort((a, b) => t.cnt[b] - t.cnt[a])[0] || ''; });
  return {
    byName, byClassSubject, byGradeSubject, bySubject, list: [...byName.values()],
    historyClassSubject: history?.classSubject || {},
    historyGradeSubject: history?.gradeSubject || {},
  };
}

/**
 * Đối chiếu theo thứ tự an toàn:
 * 1) đúng lớp + môn; 2) cùng khối + môn nếu toàn khối chỉ có một GV;
 * 3) toàn trường + môn nếu môn đó chỉ có một GV.
 * Nếu còn nhiều ứng viên thì không tự đoán.
 */
function resolveTeacherByClassSubject(a, idx, aliases = {}) {
  const manual = aliases[`class:${a.class}|${a.subjectCode}`] || aliases[`grade:${gradeOf(a.class)}|${a.subjectCode}`];
  if (manual && idx.byName.has(manual)) return { name: manual, inferred: true, resolutionMethod: 'manual-rule' };
  const exact = [...(idx.byClassSubject.get(`${a.class}|${a.subjectCode}`) || [])];
  if (exact.length === 1) return { name: exact[0], inferred: true, resolutionMethod: 'class-subject' };
  if (exact.length > 1) return { name: '', candidates: exact, ambiguous: true };
  // Chỉ dùng lịch sử khi TKB giáo viên của tuần hiện tại không có cặp lớp+môn.
  // Danh mục lịch sử chỉ chứa ánh xạ ổn định qua ít nhất hai tuần và không có xung đột.
  const historicalExact = idx.historyClassSubject?.[`${a.class}|${a.subjectCode}`];
  const historicalExactName = historicalExact ? findTeacherNameByIdentity(historicalExact, idx) : '';
  if (historicalExactName) return { name: historicalExactName, inferred: true, resolutionMethod: 'history-class-subject' };
  const gradeKey = `${gradeOf(a.class)}|${a.subjectCode}`;
  const byGrade = [...(idx.byGradeSubject.get(gradeKey) || [])];
  if (byGrade.length === 1) return { name: byGrade[0], inferred: true, resolutionMethod: 'grade-subject' };
  if (byGrade.length > 1) return { name: '', candidates: byGrade, ambiguous: true };
  if (!byGrade.length) {
    const historicalGrade = idx.historyGradeSubject?.[gradeKey];
    const historicalGradeName = historicalGrade ? findTeacherNameByIdentity(historicalGrade, idx) : '';
    if (historicalGradeName) return { name: historicalGradeName, inferred: true, resolutionMethod: 'history-grade-subject' };
  }
  const bySubject = [...(idx.bySubject.get(a.subjectCode) || [])];
  if (bySubject.length === 1) return { name: bySubject[0], inferred: true, resolutionMethod: 'subject-unique' };
  return { name: '', candidates: bySubject.length ? bySubject : exact, ambiguous: bySubject.length > 1 };
}

/** Trả về { name, weak, candidates }: name rỗng nếu chưa khớp được duy nhất */
function resolveTeacher(a, idx, aliases = {}) {
  const nk = normalize(a.teacherShort);
  for (const k of [`${nk}|${a.subjectCode || ''}`, `${nk}|*`]) {
    if (aliases[k] && idx.byName.has(aliases[k])) return { name: aliases[k], weak: false };
  }
  const parts = shortParts(a.teacherShort);
  let c = idx.list.filter((t) => nameMatches(t.words, parts));
  if (!c.length) return { name: '', candidates: [] };
  const narrow = (pred) => { const f = c.filter(pred); if (f.length) c = f; };
  // Hậu tố NN trên tên viết tắt xác định đúng hồ sơ có hậu tố NN.
  // Ví dụ: Nguyễn Thị NhungNN (Tiếng Anh) khác Nguyễn Thị Nhung (Lịch sử).
  if (c.length > 1 && a.hint === 'NN') {
    const hinted = c.filter((t) => teacherHasNNIdentity(t.name));
    if (hinted.length) c = hinted;
  }
  if (c.length > 1 && a.subjectCode) narrow((t) => t.subjects.has(a.subjectCode));
  if (c.length > 1) narrow((t) => t.classes.has(a.class));
  if (c.length > 1 && a.hint && HINT_SUBJECT[a.hint]) narrow((t) => HINT_SUBJECT[a.hint].some((x) => t.subjects.has(x)));
  if (c.length === 1) return { name: c[0].name, weak: !!a.subjectCode && a.subjectCode !== 'AI' && !c[0].subjects.has(a.subjectCode) && c[0].subjects.size > 0 };
  return { name: '', candidates: c.map((t) => t.name) };
}

/** Sheet đơn: tên sheet (hoặc tiêu đề) là lớp / giáo viên; dòng = tiết, cột = thứ */
function parseEntitySheet(grid, { headerRow }, sheetName) {
  let entity = cleanText(sheetName);
  for (let r = 0; r < headerRow; r++) {
    for (const v of grid[r]) {
      const m = str(v).match(/(?:gi[aáà]o vi[eê]n|gv|l[oớ]p)\s*[:：]\s*(.+)$/i);
      if (m) entity = cleanText(m[1]);
    }
  }
  const asClass = isClassName(entity);
  const colDay = {};
  grid[headerRow].forEach((v, c) => { const d = parseDay(v); if (d) colDay[c] = d; });
  const dayCols = Object.keys(colDay).map(Number);
  const records = [], issues = [];
  for (let r = headerRow + 1; r < grid.length; r++) {
    let period = 0;
    for (let c = 0; c < Math.min(...dayCols); c++) period = period || asInt(grid[r][c]);
    if (!period) continue;
    for (const c of dayCols) {
      const v = grid[r][c];
      if (v === null) continue;
      if (asClass) {
        const [subj, tea] = str(v).split(/\s*[\n\r]+\s*|\s+[-–—]\s+/);
        const s = parseSubject(subj);
        records.push({ teacher: cleanText(tea), subjectCode: s.code, class: normClass(entity), room: '', day: colDay[c], period, event: s.event, eventText: s.event ? s.name : '' });
      } else {
        for (const e of parseTeacherCell(v)) {
          if (e.bad) continue;
          const s = parseSubject(e.subjectRaw);
          records.push({ teacher: entity, subjectCode: s.code, class: e.cls, room: e.room, day: colDay[c], period, event: s.event, eventText: '' });
        }
      }
    }
  }
  return { kind: asClass ? 'class' : 'teacher', entity, records, issues };
}

/* ---------------------------------------------------------------------
 * 4. Đọc cả workbook (nhiều sheet) → { teacher, class }
 * --------------------------------------------------------------------- */
export function parseWorkbook(XLSX, buffer, fileName = '') {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const T = { records: [], teachers: [], notes: [], issues: [], meta: null, fileName };
  const C = { records: [], classes: [], notes: [], issues: [], meta: null, fileName };
  const A = { records: [], classes: [], notes: [], issues: [], meta: null, fileName };
  let hasT = false, hasC = false, hasA = false;

  for (const name of wb.SheetNames) {
    const grid = sheetToGrid(XLSX, wb.Sheets[name]);
    if (!grid.length) continue;
    const det = detectSheet(grid);
    if (!det) continue;
    const meta = extractMeta(grid);
    if (det.kind === 'teacher') {
      const r = parseTeacherSheet(grid, det);
      T.records.push(...r.records); T.teachers.push(...r.teachers); T.issues.push(...r.issues);
      T.meta = T.meta || meta; hasT = true;
    } else if (det.kind === 'afternoon') {
      const r = parseAfternoonSheet(grid, det);
      A.records.push(...r.records); A.classes.push(...r.classes); A.notes.push(...r.notes);
      A.meta = A.meta || meta; hasA = true;
    } else if (det.kind === 'class') {
      const r = parseClassSheet(grid, det);
      C.records.push(...r.records); C.classes.push(...r.classes); C.notes.push(...r.notes);
      C.meta = C.meta || meta; hasC = true;
    } else {
      const r = parseEntitySheet(grid, det, name);
      if (r.kind === 'teacher') { T.records.push(...r.records); if (!T.teachers.includes(r.entity)) T.teachers.push(r.entity); T.meta = T.meta || meta; hasT = true; }
      else { C.records.push(...r.records); if (!C.classes.includes(normClass(r.entity))) C.classes.push(normClass(r.entity)); C.meta = C.meta || meta; hasC = true; }
    }
  }
  return { teacher: hasT ? T : null, class: hasC ? C : null, afternoon: hasA ? A : null };
}

/** Đọc File do người dùng chọn, trả về {teacher, class} (có thể rỗng) */
export async function parseFile(XLSX, file) {
  const buf = await file.arrayBuffer();
  return parseWorkbook(XLSX, buf, file.name);
}

/** Nạp dữ liệu mẫu đi kèm (assets/data) – dùng khi chưa có dữ liệu nào */
export async function loadSampleSources(XLSX) {
  const out = { teacher: null, class: null, afternoon: null };
  const files = [['assets/data/tkb-giao-vien.xlsx', 'tkb-giao-vien.xlsx', true], ['assets/data/tkb-lop.xls', 'tkb-lop.xls', true], ['assets/data/tkb-lop-chieu.xlsx', 'tkb-lop-chieu.xlsx', false]];
  for (const [url, name, required] of files) {
    const res = await fetch(url);
    if (!res.ok) { if (required) throw new Error('Không tải được ' + url); continue; }   // file buổi chiều là tùy chọn
    const r = parseWorkbook(XLSX, await res.arrayBuffer(), name);
    if (r.teacher) out.teacher = r.teacher;
    if (r.class) out.class = r.class;
    if (r.afternoon) out.afternoon = r.afternoon;
  }
  return out;
}

/* ---------------------------------------------------------------------
 * 5. Gộp 2 nguồn → dataset + chỉ mục
 * --------------------------------------------------------------------- */
const push = (map, key, val) => { const a = map.get(key); a ? a.push(val) : map.set(key, [val]); };

export function buildDataset(sources, settings = {}) {
  // Dữ liệu tuần đã lưu trước đây có thể mang mã môn "X_KTCN"/"X_HSTUON": quy về hoạt động chung (không cần giáo viên)
  const fixed = (r) => {
    if (!/^X_(KT|HSTU)/.test(r.subjectCode || '')) return r;
    const sj = parseSubject(r.subjectCode.slice(2));
    return sj.event ? { ...r, subjectCode: 'EVENT', event: true, eventText: sj.name } : r;
  };
  const T = (sources?.teacher?.records || []).map(fixed);
  const C = (sources?.class?.records || []).map(fixed);
  const subjectRooms = settings.subjectRooms || {};
  const useClassRoom = settings.useClassRoom !== false;

  /* --- gộp theo khóa lớp|thứ|tiết --- */
  const key = (r) => `${r.class}|${r.day}|${r.period}`;
  const cMap = new Map();
  for (const c of C) push(cMap, key(c), c);
  const used = new Set();
  const records = [];

  for (const t of T) {
    const cs = cMap.get(key(t));
    if (cs) used.add(key(t));
    records.push({
      teacher: t.teacher, class: t.class, day: t.day, period: t.period,
      subjectCode: t.subjectCode || cs?.[0]?.subjectCode || '',
      classSubjectCode: cs ? cs[0].subjectCode : null,
      room: t.room || cs?.[0]?.room || '', event: !!t.event, eventText: t.eventText || '',
      inClassFile: !!cs, fromTeacherFile: true,
    });
  }
  for (const c of C) {
    if (!c.event && used.has(key(c))) continue;
    records.push({
      teacher: c.teacher || '', class: c.class, day: c.day, period: c.period, subjectCode: c.subjectCode,
      classSubjectCode: c.subjectCode, room: c.room || '', event: !!c.event, eventText: c.eventText || '',
      inClassFile: true, fromTeacherFile: false,
    });
  }

  /* --- TKB buổi chiều: khớp tên giáo viên viết tắt rồi nối vào danh sách --- */
  const A = sources?.afternoon?.records || [];
  const unresolvedMap = new Map();
  const weakList = [];
  const teacherAliases = { ...(sources?.afternoon?.teacherAliases || {}), ...(settings.teacherAlias || {}) };
  if (A.length) {
    const idx = buildTeacherIndex(records, [...(sources?.teacher?.teachers || []), ...(TEACHER_IDENTITY_HISTORY.teacherNames || [])]);
    for (const a of A) {
      const base = { class: a.class, day: a.day, period: a.period, room: '', kind: a.kind || '', afternoon: true, inClassFile: true, fromTeacherFile: false };
      if (a.event) { records.push({ ...base, teacher: '', teacherShort: '', subjectCode: 'EVENT', classSubjectCode: null, event: true, eventText: a.eventText }); continue; }
      let code = a.subjectCode;
      let res = a.teacherShort ? resolveTeacher(a, idx, teacherAliases) : { name: '' };
      if ((!res.name || res.weak) && code) {
        const bySchedule = resolveTeacherByClassSubject({ ...a, subjectCode: code }, idx, teacherAliases);
        // Không ghi đè tên đã khớp chắc chắn; dùng chỉ mục dự phòng khi tên viết tắt không khớp.
        if (bySchedule.name && (!res.name || res.weak)) res = { ...bySchedule, weak: false };
      }
      if (!code && res.name) code = idx.byName.get(res.name)?.mainSubject || '';
      records.push({ ...base, teacher: res.name || '', teacherIdentityId: res.name && code ? `${normalize(res.name)}|${code}` : '', teacherShort: res.name ? '' : a.teacherShort, subjectCode: code, classSubjectCode: code, event: false, eventText: '', teacherWeak: !!res.weak, teacherInferred: !!res.inferred, teacherResolution: res.resolutionMethod || (res.name ? 'short-name' : (res.ambiguous ? 'ambiguous' : 'unmatched')) });
      if (!res.name && code) {
        // Cả ô có tên viết tắt chưa khớp lẫn ô chỉ ghi tên môn đều được đưa vào khu vực gán thủ công.
        const k = a.teacherShort
          ? `${normalize(a.teacherShort)}|${code}`
          : `class:${a.class}|${code}`;
        const g = unresolvedMap.get(k) || {
          key: k, short: a.teacherShort || `Chưa có tên GV · ${a.class}`,
          subjectCode: code, kind: a.kind, classes: new Set(), slots: 0,
          candidates: res.candidates || [], resolutionNeeded: a.teacherShort ? 'short-name' : 'class-subject',
        };
        g.classes.add(a.class); g.slots++; unresolvedMap.set(k, g);
      }
      if (res.weak) weakList.push({ short: a.teacherShort, teacher: res.name, subjectCode: code, cls: a.class, day: a.day, period: a.period });
    }
  }

  /* --- gán phòng, tên môn, khối --- */
  for (const r of records) {
    r.session = r.period >= AFTERNOON_FIRST ? 'pm' : 'am';
    r.subject = r.event ? r.eventText : [subjectName(r.subjectCode), KIND_SHORT[r.kind]].filter(Boolean).join(' · ');
    r.grade = gradeOf(r.class);
    r.roomAuto = false;
    if (!r.room && !r.event) {
      if (subjectRooms[r.subjectCode]) r.room = subjectRooms[r.subjectCode];
      else if (useClassRoom) { r.room = `Phòng ${r.class}`; r.roomAuto = true; }
    }
  }

  /* --- chỉ mục --- */
  const byTeacher = new Map(), byClass = new Map(), byRoom = new Map(), bySlot = new Map(), bySubject = new Map();
  for (const r of records) {
    if (r.teacher) push(byTeacher, r.teacher, r);
    push(byClass, r.class, r);
    if (r.room) push(byRoom, r.room, r);
    push(bySlot, `${r.day}|${r.period}`, r);
    if (r.subjectCode && !r.event) push(bySubject, r.subjectCode, r);
  }

  /* --- danh sách giáo viên --- */
  const names = [...(sources?.teacher?.teachers || [])];
  for (const n of byTeacher.keys()) if (!names.includes(n)) names.push(n);
  const teachers = names.map((name) => {
    const recs = (byTeacher.get(name) || []).filter((x) => !x.event);
    const cnt = {};
    recs.forEach((x) => { if (x.subjectCode) cnt[x.subjectCode] = (cnt[x.subjectCode] || 0) + 1; });
    const subjectCode = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || '';
    return {
      name, subjectCode, subject: subjectName(subjectCode), total: recs.length,
      classes: [...new Set(recs.map((x) => x.class))].sort(naturalCompare),
    };
  });

  /* --- danh sách lớp --- */
  const classNames = new Set([...(sources?.class?.classes || []), ...(sources?.afternoon?.classes || []), ...byClass.keys()]);
  const classes = [...classNames].sort(naturalCompare).map((name) => ({
    name, grade: gradeOf(name), total: (byClass.get(name) || []).filter((x) => !x.event).length,
  }));

  /* --- môn học --- */
  const subjects = [...bySubject.entries()].map(([code, rs]) => ({
    code, name: subjectName(code), count: rs.length,
    teachers: [...new Set(rs.map((x) => x.teacher).filter(Boolean))],
  })).sort((a, b) => b.count - a.count);

  const rooms = [...byRoom.keys()].sort(naturalCompare);
  const maxPeriod = Math.max(5, ...records.map((r) => r.period));
  const metas = [sources?.class?.meta, sources?.teacher?.meta, sources?.afternoon?.meta].filter(Boolean);
  const meta = { ...Object.assign({}, ...metas.slice().reverse()) };
  meta.school = metas.map((m) => m.school).find((x) => /thpt/i.test(x || '')) || metas.find((m) => m.school)?.school || '';
  meta.week = metas.find((m) => m.week)?.week || 0;
  meta.start = metas.find((m) => m.start)?.start || null;
  meta.end = metas.find((m) => m.end)?.end || null;
  const teaching = records.filter((r) => !r.event);
  const notes = [...new Set([...(sources?.class?.notes || []), ...(sources?.afternoon?.notes || [])])];

  return {
    records, teachers, classes, subjects, rooms, byTeacher, byClass, byRoom, bySlot, bySubject,
    maxPeriod, meta, notes, school: cleanSchool(meta.school),
    totals: { teachers: teachers.length, classes: classes.length, subjects: subjects.length, periods: teaching.length, rooms: rooms.length },
    hasTeacherFile: !!sources?.teacher, hasClassFile: !!sources?.class, hasAfternoon: !!sources?.afternoon,
    unresolved: [...unresolvedMap.values()].map((g) => ({ ...g, classes: [...g.classes].sort(naturalCompare) })), weakMatches: weakList, aliases: teacherAliases,
    parseIssues: [...(sources?.teacher?.issues || []), ...(sources?.class?.issues || [])],
  };
}

/** "TRƯỜNG THPT CHUYÊN LÊ QUÝ ĐÔN" → "THPT Chuyên Lê Quý Đôn" */
function cleanSchool(s) {
  const t = cleanText(s).replace(/^tr[uư][oờ]ng\s*/i, '');
  if (!t) return DEFAULT_SCHOOL;
  if (/^[A-ZÀ-Ỹ\s]+$/.test(t)) {
    return t.toLowerCase().split(' ').map((w) => (w === 'thpt' ? 'THPT' : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
  }
  return /^(thpt|thcs|chuyên|chuyen)/i.test(t) ? t : 'THPT ' + t;
}
