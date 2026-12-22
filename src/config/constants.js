/**
 * Global application constants.
 * NOTE: Games are intentionally NOT defined here. Games live in IndexedDB
 * and are fully managed by the admin. Only generic enums belong in this file.
 */

export const APP = Object.freeze({
  name: 'PPS ESPORTS',
  shortName: 'PPS',
  school: 'โรงเรียนพิจิตรพิทยาคม',
  version: '1.0.0',
  schemaVersion: 1,
  locale: 'th-TH',
  timeZone: 'Asia/Bangkok',
  sessionKey: 'pps.esports.session',
  themeKey: 'pps.esports.theme',
  maxCoverBytes: 2 * 1024 * 1024,
});

export const ROUTES = Object.freeze({
  home: '/',
  activities: '/activities',
  announcements: '/announcements',
  track: '/track',
  adminLogin: '/admin/login',
  admin: '/admin',
});

export const ACTIVITY_TYPES = Object.freeze([
  { value: 'individual', label: 'รายบุคคล', short: 'SOLO' },
  { value: 'team', label: 'ทีม', short: 'TEAM' },
  { value: 'both', label: 'ทั้งรายบุคคลและทีม', short: 'SOLO / TEAM' },
]);

export const ACTIVITY_CATEGORIES = Object.freeze([
  { value: 'tournament', label: 'การแข่งขัน' },
  { value: 'tryout', label: 'คัดเลือกตัวแทน' },
  { value: 'event', label: 'กิจกรรม / อีเวนต์' },
  { value: 'workshop', label: 'อบรม / เวิร์กช็อป' },
  { value: 'other', label: 'อื่น ๆ' },
]);

export const ACTIVITY_STATUS = Object.freeze({
  draft: { label: 'ฉบับร่าง', tone: 'neutral' },
  published: { label: 'เผยแพร่แล้ว', tone: 'success' },
  archived: { label: 'เก็บถาวร', tone: 'muted' },
});

export const REGISTRATION_MODES = Object.freeze([
  { value: 'auto', label: 'อัตโนมัติตามช่วงเวลา' },
  { value: 'force-open', label: 'เปิดรับสมัคร (บังคับ)' },
  { value: 'force-closed', label: 'ปิดรับสมัคร (บังคับ)' },
]);

export const REGISTRATION_STATE = Object.freeze({
  upcoming: { label: 'ยังไม่เปิดรับ', tone: 'info' },
  open: { label: 'เปิดรับสมัคร', tone: 'success' },
  closed: { label: 'ปิดรับสมัคร', tone: 'muted' },
  full: { label: 'เต็มแล้ว', tone: 'warning' },
});

export const APPLICATION_STATUS = Object.freeze({
  pending: { label: 'รอตรวจสอบ', tone: 'warning', description: 'ใบสมัครได้รับแล้ว อยู่ระหว่างรอการตรวจสอบ' },
  reviewing: { label: 'กำลังตรวจสอบ', tone: 'info', description: 'ผู้ดูแลกำลังตรวจสอบข้อมูลใบสมัคร' },
  approved: { label: 'ผ่านการคัดเลือก', tone: 'success', description: 'ใบสมัครได้รับการอนุมัติแล้ว' },
  rejected: { label: 'ไม่ผ่าน', tone: 'danger', description: 'ใบสมัครไม่ผ่านการพิจารณา' },
  waitlisted: { label: 'รายชื่อสำรอง', tone: 'violet', description: 'อยู่ในรายการสำรอง รอการเรียกตัว' },
});

export const APPLICATION_STATUS_ORDER = Object.freeze([
  'pending', 'reviewing', 'approved', 'waitlisted', 'rejected',
]);

export const ANNOUNCEMENT_TYPES = Object.freeze([
  { value: 'news', label: 'ข่าวสาร', tone: 'info' },
  { value: 'tournament', label: 'การแข่งขัน', tone: 'accent' },
  { value: 'selection', label: 'ผลคัดเลือก', tone: 'violet' },
  { value: 'result', label: 'ผลการแข่งขัน', tone: 'success' },
  { value: 'activity', label: 'กิจกรรม', tone: 'warning' },
]);

export const ANNOUNCEMENT_STATUS = Object.freeze({
  draft: { label: 'ฉบับร่าง', tone: 'neutral' },
  published: { label: 'เผยแพร่', tone: 'success' },
});

export const FIELD_TYPES = Object.freeze([
  { value: 'text', label: 'คำตอบสั้น (Short Answer)' },
  { value: 'textarea', label: 'คำตอบยาว (Paragraph)' },
  { value: 'radio', label: 'เลือกหนึ่งคำตอบ (Multiple Choice)' },
  { value: 'multiselect', label: 'เลือกได้หลายคำตอบ (Checkboxes)' },
  { value: 'select', label: 'รายการตัวเลือก (Dropdown)' },
  { value: 'image', label: 'อัปโหลดรูปภาพ (Image Upload)' },
  { value: 'checkbox', label: 'ช่องยืนยัน (Single Checkbox)' },
  { value: 'number', label: 'ตัวเลข (Number)' },
  { value: 'phone', label: 'เบอร์โทรศัพท์ (Phone)' },
  { value: 'email', label: 'อีเมล (Email)' },
  { value: 'date', label: 'วันที่ (Date)' },
  { value: 'time', label: 'เวลา (Time)' },
  { value: 'url', label: 'ลิงก์ (URL)' },
]);

/** Shared media constraints for answer image uploads (both online & local). */
export const ANSWER_IMAGE = Object.freeze({
  maxBytes: 2 * 1024 * 1024,
  maxFiles: 3,
  types: Object.freeze(['image/png', 'image/jpeg', 'image/webp']),
  accept: 'image/png,image/jpeg,image/webp',
});

/** 4-digit human-friendly verification code shown to applicants. */
export const VERIFY_CODE = Object.freeze({ length: 4, pattern: /^\d{4}$/ });

export const GRADES = Object.freeze(['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6']);

export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

export const PASSWORD_POLICY = Object.freeze({
  minLength: 8,
  minPinLength: 6,
  message: 'PIN ต้องเป็นตัวเลขอย่างน้อย 6 หลัก หรือรหัสผ่านอย่างน้อย 8 ตัวอักษร',
});

export const DEMO_MARKER = 'DEMO';
