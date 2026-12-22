import { homePage } from '../pages/home-page.js';
import { activitiesPage } from '../pages/activities-page.js';
import { activityDetailPage } from '../pages/activity-detail-page.js';
import { registerPage } from '../pages/register-page.js';
import { announcementsPage } from '../pages/announcements-page.js';
import { announcementDetailPage } from '../pages/announcement-detail-page.js';
import { trackPage } from '../pages/track-page.js';
import { notFoundPage } from '../pages/not-found-page.js';
import { adminLoginPage } from '../admin/admin-login-page.js';
import { adminDashboardPage } from '../admin/admin-dashboard-page.js';
import { adminActivitiesPage } from '../admin/admin-activities-page.js';
import { adminActivityEditorPage } from '../admin/admin-activity-editor-page.js';
import { adminGamesPage } from '../admin/admin-games-page.js';
import { adminApplicationsPage } from '../admin/admin-applications-page.js';
import { adminApplicationDetailPage } from '../admin/admin-application-detail-page.js';
import { adminAnnouncementsPage } from '../admin/admin-announcements-page.js';
import { adminAnnouncementEditorPage } from '../admin/admin-announcement-editor-page.js';
import { adminSettingsPage } from '../admin/admin-settings-page.js';
import { adminBackupPage } from '../admin/admin-backup-page.js';

/**
 * Hash routes. More specific patterns are matched by exact segment count, so
 * order only matters for overlapping patterns of the same length.
 */
export const routes = [
  { path: '/', view: homePage, section: 'public' },
  { path: '/activities', view: activitiesPage, section: 'public' },
  { path: '/activities/:id', view: activityDetailPage, section: 'public' },
  { path: '/activities/:id/register', view: registerPage, section: 'public' },
  { path: '/announcements', view: announcementsPage, section: 'public' },
  { path: '/announcements/:id', view: announcementDetailPage, section: 'public' },
  { path: '/track', view: trackPage, section: 'public' },

  { path: '/admin/login', view: adminLoginPage, section: 'admin', guestOnly: true },
  { path: '/admin', view: adminDashboardPage, section: 'admin', auth: true },
  { path: '/admin/activities', view: adminActivitiesPage, section: 'admin', auth: true },
  { path: '/admin/activities/new', view: adminActivityEditorPage, section: 'admin', auth: true },
  { path: '/admin/activities/:id/edit', view: adminActivityEditorPage, section: 'admin', auth: true },
  { path: '/admin/games', view: adminGamesPage, section: 'admin', auth: true },
  { path: '/admin/applications', view: adminApplicationsPage, section: 'admin', auth: true },
  { path: '/admin/applications/:id', view: adminApplicationDetailPage, section: 'admin', auth: true },
  { path: '/admin/announcements', view: adminAnnouncementsPage, section: 'admin', auth: true },
  { path: '/admin/announcements/new', view: adminAnnouncementEditorPage, section: 'admin', auth: true },
  { path: '/admin/announcements/:id/edit', view: adminAnnouncementEditorPage, section: 'admin', auth: true },
  { path: '/admin/settings', view: adminSettingsPage, section: 'admin', auth: true },
  { path: '/admin/backup', view: adminBackupPage, section: 'admin', auth: true },

  { path: '*', view: notFoundPage, section: 'public' },
];
