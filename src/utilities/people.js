import { personName } from './format.js';

/** All people contained in an application (applicant, captain, members, subs). */
export function applicationPeople(application) {
  if (!application) return [];
  if (application.type === 'team') {
    return [
      application.team?.captain,
      ...(application.team?.members ?? []),
      ...(application.team?.substitutes ?? []),
    ].filter(Boolean);
  }
  return application.applicant ? [application.applicant] : [];
}

export function applicationDisplayName(application) {
  if (!application) return 'ผู้สมัคร';
  if (application.type === 'team') return application.team?.name || 'ทีมไม่ระบุชื่อ';
  return personName(application.applicant) || 'ผู้สมัคร';
}

export function applicationStudentIds(application) {
  return applicationPeople(application)
    .map((person) => String(person?.studentId ?? '').trim())
    .filter(Boolean);
}

export function applicationPrimaryGrade(application) {
  const people = applicationPeople(application);
  const grades = [...new Set(people.map((person) => person?.grade).filter(Boolean))];
  return grades.join(', ');
}

export function applicationPrimaryRoom(application) {
  const people = applicationPeople(application);
  const rooms = [...new Set(people.map((person) => person?.room).filter(Boolean))];
  return rooms.join(', ');
}

export function teamPlayerCount(application) {
  if (application?.type !== 'team') return 0;
  return 1 + (application.team?.members?.length ?? 0);
}
