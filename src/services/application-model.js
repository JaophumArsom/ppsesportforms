import { validatePerson, validateCustomField } from '../utilities/validators.js';

/**
 * Pure application domain helpers. No IndexedDB or DOM access here, so the
 * same validation is shared by the registration form and the service layer.
 */

function str(value, max = 200) {
  return String(value ?? '').trim().slice(0, max);
}

export function normalizePerson(input = {}) {
  return {
    firstName: str(input.firstName, 80),
    lastName: str(input.lastName, 80),
    grade: str(input.grade, 20),
    room: str(input.room, 20),
    studentId: str(input.studentId, 20),
    phone: str(input.phone, 20),
    inGameName: str(input.inGameName, 80),
    inGameId: str(input.inGameId, 80),
    rank: str(input.rank, 60),
  };
}

export function normalizeTeam(input = {}) {
  return {
    name: str(input.name, 100),
    tag: str(input.tag, 20),
    captain: normalizePerson(input.captain),
    members: Array.isArray(input.members) ? input.members.map(normalizePerson) : [],
    substitutes: Array.isArray(input.substitutes) ? input.substitutes.map(normalizePerson) : [],
  };
}

export function normalizeAnswers(fields = [], answers = {}) {
  const out = {};
  for (const field of fields) {
    const value = answers?.[field.name];
    if (field.type === 'image') {
      const items = Array.isArray(value) ? value : (value ? [value] : []);
      out[field.name] = items
        .filter((item) => item && typeof item === 'object' && !Array.isArray(item))
        .map((item) => ({
          kind: item.kind === 'data' ? 'data' : 'storage',
          ...(item.kind === 'data' ? { url: String(item.url ?? '') } : { path: String(item.path ?? '') }),
          name: String(item.name ?? 'image').slice(0, 120),
          type: String(item.type ?? '').slice(0, 40),
          size: Number(item.size) || 0,
        }));
    } else if (field.type === 'checkbox') out[field.name] = Boolean(value);
    else if (field.type === 'multiselect') {
      out[field.name] = Array.isArray(value)
        ? value.map((item) => String(item).trim()).filter(Boolean)
        : [];
    } else if (value === undefined || value === null) out[field.name] = '';
    else out[field.name] = String(value).trim();
  }
  return out;
}

export function normalizeSubmission(type, payload = {}) {
  return {
    applicant: type === 'individual' ? normalizePerson(payload.applicant) : null,
    team: type === 'team' ? normalizeTeam(payload.team) : null,
    answers: payload.answers ?? {},
  };
}

export function peopleOfSubmission(type, payload = {}) {
  if (type === 'team') {
    const team = payload.team ?? {};
    return [team.captain, ...(team.members ?? []), ...(team.substitutes ?? [])]
      .filter(Boolean)
      .map(normalizePerson);
  }
  return payload.applicant ? [normalizePerson(payload.applicant)] : [];
}

/**
 * Validate a submission against an activity's schema.
 * Error keys match form input names, e.g. `team.members.0.phone` or
 * `custom.portfolio_url`, so the UI can attach them to the right field.
 */
export function validateSubmission(activity, type, payload = {}) {
  const errors = {};
  const allowedGrades = activity.eligibleGrades ?? [];

  const checkGrade = (person, prefix) => {
    if (!allowedGrades.length || !person?.grade) return;
    if (!allowedGrades.includes(person.grade)) {
      errors[`${prefix}.grade`] = `กิจกรรมนี้รับเฉพาะ ${allowedGrades.join(', ')}`;
    }
  };

  if (!['individual', 'team'].includes(type)) {
    errors.type = 'ประเภทการสมัครไม่ถูกต้อง';
    return errors;
  }

  if (type === 'individual') {
    Object.assign(errors, validatePerson(payload.applicant ?? {}, { prefix: 'applicant' }));
    checkGrade(payload.applicant, 'applicant');
  } else {
    const team = payload.team ?? {};
    if (!String(team.name ?? '').trim()) errors['team.name'] = 'กรุณากรอกชื่อทีม';
    Object.assign(errors, validatePerson(team.captain ?? {}, { prefix: 'team.captain' }));
    checkGrade(team.captain, 'team.captain');

    const members = Array.isArray(team.members) ? team.members : [];
    const substitutes = Array.isArray(team.substitutes) ? team.substitutes : [];
    const total = 1 + members.length;
    const min = Math.max(1, Number(activity.teamMin) || 1);
    const max = Math.max(min, Number(activity.teamMax) || 1);
    const maxSubs = Math.max(0, Number(activity.substitutesMax) || 0);

    if (total < min) errors.teamSize = `ทีมต้องมีสมาชิกอย่างน้อย ${min} คน (รวมหัวหน้าทีม)`;
    if (total > max) errors.teamSize = `ทีมรับได้สูงสุด ${max} คน (รวมหัวหน้าทีม)`;
    if (substitutes.length > maxSubs) errors.teamSize = `ทีมสำรองรับได้สูงสุด ${maxSubs} คน`;

    members.forEach((member, index) => {
      Object.assign(errors, validatePerson(member, { prefix: `team.members.${index}` }));
      checkGrade(member, `team.members.${index}`);
    });
    substitutes.forEach((member, index) => {
      Object.assign(errors, validatePerson(member, { prefix: `team.substitutes.${index}` }));
      checkGrade(member, `team.substitutes.${index}`);
    });

    const ids = [team.captain, ...members, ...substitutes]
      .map((person) => String(person?.studentId ?? '').trim())
      .filter(Boolean);
    const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    if (duplicates.length) errors.studentIds = `เลขประจำตัวนักเรียนซ้ำภายในทีม: ${duplicates.join(', ')}`;
  }

  for (const field of activity.customFields ?? []) {
    const message = validateCustomField(field, payload.answers?.[field.name]);
    if (message) errors[`custom.${field.name}`] = message;
  }

  return errors;
}

export function isSubmissionValid(errors) {
  return Object.keys(errors ?? {}).length === 0;
}

export function buildDedupeKey(activityId, type, people, teamName = '') {
  const primaryId = String(people?.[0]?.studentId ?? '').trim();
  if (type === 'team') {
    return `${activityId}::team::${String(teamName).trim().toLowerCase()}::${primaryId}`;
  }
  return `${activityId}::individual::${primaryId}`;
}

export function uniqueStudentIds(people) {
  return [...new Set(people.map((person) => String(person?.studentId ?? '').trim()).filter(Boolean))];
}
