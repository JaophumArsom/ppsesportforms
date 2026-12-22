import { ANSWER_IMAGE, PASSWORD_POLICY } from '../config/constants.js';

export const patterns = Object.freeze({
  phone: /^0\d{8,9}$/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  studentId: /^\d{4,10}$/,
  username: /^[a-zA-Z0-9._-]{3,32}$/,
});

export function isEmpty(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

export function isPhone(value) {
  return patterns.phone.test(String(value ?? '').replace(/[\s-]/g, ''));
}

export function isEmail(value) {
  return patterns.email.test(String(value ?? '').trim());
}

export function isStudentId(value) {
  return patterns.studentId.test(String(value ?? '').trim());
}

export function normalizePhone(value) {
  return String(value ?? '').replace(/[\s-]/g, '');
}

export function isAnswerImageDescriptor(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const source = value.kind === 'data' ? value.url : value.path;
  return (value.kind === 'data' || value.kind === 'storage')
    && typeof source === 'string' && source.length > 0
    && typeof value.name === 'string'
    && typeof value.type === 'string' && ANSWER_IMAGE.types.includes(value.type)
    && Number(value.size) > 0 && Number(value.size) <= ANSWER_IMAGE.maxBytes;
}

function imageList(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return [value];
  return [];
}

/**
 * Validate a custom field value against its schema.
 * Returns an error message or null.
 */
export function validateCustomField(field, value) {
  const required = Boolean(field.required);
  const type = field.type || 'text';
  const rules = field.validation || {};
  const label = field.label || 'ข้อมูลนี้';

  if (type === 'image') {
    const files = imageList(value);
    if (required && !files.length) return `กรุณาอัปโหลด${label}`;
    if (files.length > ANSWER_IMAGE.maxFiles) return `อัปโหลดได้ไม่เกิน ${ANSWER_IMAGE.maxFiles} รูป`;
    if (files.some((file) => !isAnswerImageDescriptor(file))) return 'ไฟล์รูปภาพไม่ถูกต้อง หรืออัปโหลดยังไม่เสร็จ';
    return null;
  }

  if (type === 'checkbox') {
    return required && !value ? `กรุณายืนยัน${label}` : null;
  }

  if (type === 'multiselect') {
    const selected = Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : [];
    if (required && !selected.length) return `กรุณาเลือก${label}อย่างน้อย 1 ข้อ`;
    if (!selected.length) return null;
    if (field.options?.length && selected.some((item) => !field.options.includes(item))) return 'มีตัวเลือกที่ไม่ถูกต้อง';
    const hasMin = rules.minSelections !== '' && rules.minSelections !== undefined && rules.minSelections !== null;
    const hasMax = rules.maxSelections !== '' && rules.maxSelections !== undefined && rules.maxSelections !== null;
    if (hasMin && selected.length < Number(rules.minSelections)) return `เลือกอย่างน้อย ${rules.minSelections} ข้อ`;
    if (hasMax && selected.length > Number(rules.maxSelections)) return `เลือกได้ไม่เกิน ${rules.maxSelections} ข้อ`;
    return null;
  }

  const empty = isEmpty(value);
  if (required && empty) return `กรุณากรอก${label}`;
  if (empty) return null;

  if (type === 'number') {
    const num = Number(value);
    if (!Number.isFinite(num)) return 'กรุณากรอกเป็นตัวเลข';
    if (rules.min !== undefined && rules.min !== '' && num < Number(rules.min)) return `ค่าต้องไม่น้อยกว่า ${rules.min}`;
    if (rules.max !== undefined && rules.max !== '' && num > Number(rules.max)) return `ค่าต้องไม่เกิน ${rules.max}`;
  }

  if (type === 'phone' && !isPhone(value)) return 'เบอร์โทรศัพท์ไม่ถูกต้อง (เช่น 0812345678)';
  if (type === 'email' && !isEmail(value)) return 'อีเมลไม่ถูกต้อง';

  if (type === 'url') {
    try {
      const url = new URL(String(value));
      if (!['http:', 'https:'].includes(url.protocol)) return 'ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://';
    } catch {
      return 'ลิงก์ไม่ถูกต้อง';
    }
  }

  if (type === 'date') {
    const date = String(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) return 'วันที่ไม่ถูกต้อง';
    if (rules.min && date < String(rules.min)) return `วันที่ต้องไม่ก่อน ${rules.min}`;
    if (rules.max && date > String(rules.max)) return `วันที่ต้องไม่หลัง ${rules.max}`;
  }

  if (type === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value))) return 'เวลาไม่ถูกต้อง';

  if (['select', 'radio'].includes(type) && field.options?.length && !field.options.includes(String(value))) {
    return 'กรุณาเลือกจากตัวเลือกที่กำหนด';
  }

  const textTypes = ['text', 'textarea', 'phone', 'email', 'url'];
  if (textTypes.includes(type) && rules.minLength) {
    if (String(value).length < Number(rules.minLength)) return `ต้องมีอย่างน้อย ${rules.minLength} ตัวอักษร`;
  }
  if (textTypes.includes(type) && rules.maxLength) {
    if (String(value).length > Number(rules.maxLength)) return `ต้องไม่เกิน ${rules.maxLength} ตัวอักษร`;
  }
  if (rules.pattern) {
    try {
      const re = new RegExp(rules.pattern);
      if (!re.test(String(value))) return rules.patternMessage || 'รูปแบบข้อมูลไม่ถูกต้อง';
    } catch {
      // Invalid admin-defined regex is ignored rather than breaking the form.
    }
  }
  return null;
}

export function validatePerson(person = {}, { prefix = '', requireGame = true } = {}) {
  const errors = {};
  const name = prefix ? `${prefix}.` : '';
  if (isEmpty(person.firstName)) errors[`${name}firstName`] = 'กรุณากรอกชื่อ';
  if (isEmpty(person.lastName)) errors[`${name}lastName`] = 'กรุณากรอกนามสกุล';
  if (isEmpty(person.grade)) errors[`${name}grade`] = 'กรุณาเลือกระดับชั้น';
  if (isEmpty(person.room)) errors[`${name}room`] = 'กรุณากรอกห้อง';
  if (!isStudentId(person.studentId)) errors[`${name}studentId`] = 'เลขประจำตัวนักเรียนไม่ถูกต้อง (ตัวเลข 4–10 หลัก)';
  if (!isPhone(person.phone)) errors[`${name}phone`] = 'เบอร์โทรศัพท์ไม่ถูกต้อง';
  if (requireGame) {
    if (isEmpty(person.inGameName)) errors[`${name}inGameName`] = 'กรุณากรอกชื่อในเกม';
    if (isEmpty(person.inGameId)) errors[`${name}inGameId`] = 'กรุณากรอกไอดีในเกม';
  }
  return errors;
}

export function validatePassword(password) {
  const value = String(password ?? '');
  // A numeric PIN is accepted for the simplified admin login.
  if (/^\d{6,}$/.test(value)) return null;
  if (value.length < PASSWORD_POLICY.minLength) return PASSWORD_POLICY.message;
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'รหัสผ่านต้องมีตัวอักษรและตัวเลข หรือใช้ PIN ตัวเลข 6 หลักขึ้นไป';
  return null;
}

export function passwordStrength(password) {
  const value = String(password ?? '');
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  return Math.min(5, score);
}

export function validateTracking({ code }) {
  const errors = {};
  const clean = String(code ?? '').trim();
  if (!clean) errors.code = 'กรุณากรอกรหัสตรวจสอบ 4 หลัก หรือรหัสใบสมัคร';
  else if (!/^\d{4}$/.test(clean) && !/^PPS-\d{4}-[A-Z2-9]{4}$/i.test(clean)) {
    errors.code = 'รหัสตรวจสอบต้องเป็นตัวเลข 4 หลัก หรือรหัสใบสมัคร PPS-XXXX-XXXX';
  }
  return errors;
}
