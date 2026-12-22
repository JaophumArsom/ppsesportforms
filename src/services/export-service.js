import { ACTIVITY_TYPES, APPLICATION_STATUS } from '../config/constants.js';
import { downloadCsv } from '../utilities/csv.js';
import { downloadXlsx } from '../utilities/xlsx.js';
import { dateKey, personName, thaiDateTime } from '../utilities/format.js';
import { applicationPeople, teamPlayerCount } from '../utilities/people.js';

function typeLabel(type) {
  return ACTIVITY_TYPES.find((item) => item.value === type)?.label ?? type;
}

function statusLabel(status) {
  return APPLICATION_STATUS[status]?.label ?? status;
}

export const APPLICATION_EXPORT_COLUMNS = Object.freeze([
  { key: 'code', label: 'รหัสใบสมัคร' },
  { key: 'activityTitle', label: 'กิจกรรม' },
  { key: 'gameName', label: 'เกม' },
  { key: 'typeLabel', label: 'ประเภทการสมัคร' },
  { key: 'statusLabel', label: 'สถานะ' },
  { key: 'displayName', label: 'ชื่อผู้สมัคร / ทีม' },
  { key: 'memberCount', label: 'จำนวนผู้เล่น' },
  { key: 'substituteCount', label: 'ตัวสำรอง' },
  { key: 'captainName', label: 'หัวหน้าทีม' },
  { key: 'allNames', label: 'รายชื่อทั้งหมด' },
  { key: 'grades', label: 'ระดับชั้น' },
  { key: 'rooms', label: 'ห้อง' },
  { key: 'studentIds', label: 'เลขประจำตัว' },
  { key: 'phones', label: 'เบอร์โทรศัพท์' },
  { key: 'inGame', label: 'ชื่อในเกม / ไอดี' },
  { key: 'answersText', label: 'คำตอบเพิ่มเติม' },
  { key: 'submittedAt', label: 'วันที่สมัคร' },
  { key: 'adminNote', label: 'หมายเหตุผู้ดูแล' },
  { key: 'isDemo', label: 'ข้อมูล DEMO' },
]);

export function toApplicationExportRow(application) {
  const people = applicationPeople(application);
  const unique = (values) => [...new Set(values.filter(Boolean))].join(' | ');
  const answersText = Object.entries(application.answers ?? {})
    .map(([key, value]) => {
      const label = application.answerLabels?.[key] ?? key;
      const display = Array.isArray(value)
        ? value.join(', ')
        : value === true ? 'ใช่' : value === false ? 'ไม่ใช่' : value;
      if (display === '' || display === null || display === undefined) return null;
      return `${label}: ${display}`;
    })
    .filter(Boolean)
    .join(' | ');
  return {
    code: application.code,
    verifyCode: application.verifyCode ?? '',
    activityTitle: application.activityTitle,
    gameName: application.gameName,
    typeLabel: typeLabel(application.type),
    statusLabel: statusLabel(application.status),
    displayName: application.type === 'team' ? application.team?.name ?? '' : personName(application.applicant),
    memberCount: application.type === 'team' ? teamPlayerCount(application) : 1,
    substituteCount: application.team?.substitutes?.length ?? 0,
    captainName: application.type === 'team' ? personName(application.team?.captain) : personName(application.applicant),
    allNames: people.map(personName).filter(Boolean).join(' | '),
    grades: unique(people.map((person) => person.grade)),
    rooms: unique(people.map((person) => person.room)),
    studentIds: unique(people.map((person) => person.studentId)),
    phones: unique(people.map((person) => person.phone)),
    inGame: unique(people.map((person) => [person.inGameName, person.inGameId].filter(Boolean).join(' / '))),
    answersText,
    submittedAt: thaiDateTime(application.submittedAt || application.createdAt),
    adminNote: application.adminNote || '',
    isDemo: application.isDemo ? 'DEMO' : '',
  };
}

export const ExportService = {
  buildRows(applications) {
    return applications.map(toApplicationExportRow);
  },

  /**
   * @param {'csv'|'xlsx'} format
   */
  exportApplications(format, applications, { filenamePrefix = 'pps-applications' } = {}) {
    const rows = this.buildRows(applications);
    const stamp = dateKey(new Date());
    if (format === 'xlsx') {
      downloadXlsx(`${filenamePrefix}-${stamp}.xlsx`, {
        sheetName: 'Applications',
        rows,
        columns: APPLICATION_EXPORT_COLUMNS,
      });
    } else {
      downloadCsv(`${filenamePrefix}-${stamp}.csv`, rows, APPLICATION_EXPORT_COLUMNS);
    }
    return rows.length;
  },
};
