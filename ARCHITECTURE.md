# PPS ESPORTS · ภาพรวมเบื้องหลังการทำงาน (สำหรับส่งให้ AI / ChatGPT อ่าน)

> เอกสารนี้อธิบาย **สถาปัตยกรรมปัจจุบันของโปรเจกต์จริง** ทั้งโหมดออนไลน์ (ค่าเริ่มต้น) และโหมด Local เพื่อใช้เป็น Context ให้ ChatGPT เข้าใจระบบก่อนเขียน Prompt หรือแก้โค้ด/add feature ใหม่
> ใช้ภาษาไทย อ้างอิง path ไฟล์จริงใน repo `JaophumArsom/ppsesportforms`

---

## 1. เป้าหมายและข้อจำกัดหลัก

- ระบบสมัครร่วมกิจกรรม E-Sports ของ **PPS ESPORTS โรงเรียนพิจิตรพิทยาคม**
- **ค่าเริ่มต้น = ออนไลน์** ข้อมูลเดียวกันทุกอุปกรณ์แบบ Realtime ใช้ **GitHub + Firebase (Spark ฟรี)** ไม่ใช้ Vercel Env vars ไม่ใช้ Blaze ไม่ใช้ Cloud Functions
- ยังคง **Local-first** ไว้ได้: `?mode=local` ใช้ IndexedDB + LocalStorage + Service Worker + Cache Storage ทำงานออฟไลน์ได้โดยไม่มี backend
- UI สาธารณะ: โทน ขาว/น้ำเงิน/นาวี/ชมพู Layout แบบ Vercel-inspired **ไม่มีข้อมูลตัวอย่าง (demo data)** **ไม่มี HOW IT WORKS** **ไม่มีลิงก์ Admin บนหน้าสาธารณะ** (เข้า Admin ตรง `/#/admin`)
- Admin: Local ใช้ PIN `22114433`; Online ใช้ Firebase Auth `admin@ppsesportforms.local` / `Admin1234` (alias `admin`) + custom claim `admin: true`
- **ห้าม commit** service-account JSON หรือ secret ใด ๆ ลง repo

---

## 2. Stack และโครงสร้างไฟล์

- **ไม่มี build step สำหรับแอป** → `HTML/CSS/JS ES Modules` ล้วน ๆ โหลดตรงจากเบราว์เซอร์
- Firebase Web SDK `13.5.1` โหลดแบบ lazy จาก CDN (`src/firebase/client.js`) เฉพาะโหมดออนไลน์
- Hash Router (`src/utilities/router.js` + `src/config/routes.js`) → ทำงานบน static hosting ได้ทุกโดเมน ไม่ต้องมี server rewrite
- หน้าสาธารณะ: `/`, `/activities`, `/activities/:id`, `/activities/:id/register`, `/announcements`, `/announcements/:id`, `/track`
- หน้า Admin: `/admin/login`, `/admin`, `/admin/activities`, `/admin/activities/new`, `/admin/activities/:id/edit`, `/admin/games`, `/admin/applications`, `/admin/applications/:id`, `/admin/announcements`, `/admin/announcements/new`, `/admin/announcements/:id/edit`, `/admin/settings`, `/admin/backup`
- ชั้นข้อมูลแยกเป็น **Repository** (`src/repositories/*` = IndexedDB, `src/firebase/repositories.js` = Firestore) แล้วสลับที่ `src/repositories/index.js` ด้วย `configureRepositories()`
- ชั้นบริการ (`src/services/*`) เรียก `Repositories` + `AuthService` + `MediaService` + `getOnlineGateway()` (`src/services/backend-bridge.js`) โดย UI ไม่รู้ว่าข้อมูลอยู่ที่ไหน
- Local dev server: `node server.js` ที่ `http://localhost:5500` (`npm start`)
- ตรวจโปรเจกต์: `npm run check` (`scripts/check-project.mjs`), สร้างไฟล์ precache: `npm run precache` (`scripts/generate-precache.mjs` → `precache-manifest.js`)

---

## 3. การเลือกโหมด (Mode Switching)

ไฟล์: `src/config/firebase-config.js`

```js
export const BACKEND_MODE = 'firebase';   // ค่าเริ่มต้น = ออนไลน์
export const API_PROVIDER = 'firestore';  // สมัคร/ติดตาม/สถิติผ่าน Firestore transaction โดยตรง
export const FUNCTIONS_REGION = 'asia-southeast1'; // ใช้เฉพาะกรณีเลือก firebase-functions
export const ADMIN_LOGIN_ALIASES = { admin: 'admin@ppsesportforms.local' };
export const FIREBASE_SDK_VERSION = '13.5.1';
export function resolveBackendMode() {
  // อ่าน ?mode=local หรือ ?mode=firebase จาก location.search หรือ hash query ก่อน
  // ถ้าไม่มี ให้ใช้ BACKEND_MODE (ตอนนี้คืน 'firebase' ทุกโดเมน)
}
export function isFirebaseMode() { return resolveBackendMode() === 'firebase'; }
```

| เงื่อนไข | ฐานข้อมูล | วิธี Login Admin |
|---|---|---|
| ค่าเริ่มต้น (`firebase`) ทุกโดเมน | Cloud Firestore | Firebase Auth + claim `admin: true` |
| `?mode=local` หรือ `?mode=firebase` ต่อท้าย URL | บังคับตามที่ระบุ | ตามโหมดนั้น |
| `BACKEND_MODE = 'auto'` (ไม่ได้เปิดใช้ตอนนี้) | localhost → IndexedDB, โดเมนจริง → Firestore | ตามโหมดนั้น |

Firebase Web Config ในไฟล์เดียวกันเป็น **public config ไม่ใช่ความลับ** (ความปลอดภัยอยู่ที่ Firestore Rules + Auth + App Check)

---

## 4. ลำดับการบูต (Boot Flow) · `src/main.js`

1. `SettingsService.applyCachedTheme()` (อ่าน theme จาก LocalStorage ก่อน เพื่อไม่ให้กระพริบ)
2. ถ้า `isFirebaseMode()`:
   - `await withTimeout(installFirebase(), 15000, ...)` → ติดตั้ง Repository/Auth/Gateway/Realtime แล้ว `initializeFirebaseAuth()`
   - `SettingsService.preload()` มี timeout 8s ถ้า Firestore ชั่วคราวไม่ตอบ **ไม่ให้พังทั้งระบบ** (รอ `onSnapshot` ซิงก์ทีหลัง)
3. ถ้าโหมด local: `SettingsService.preload()` → `bootstrapData()` (seed เฉพาะครั้งแรก) → `preload()` อีกครั้ง
4. `SettingsService.applyTheme()`, `bindNetworkStatus()`, `bindImageFallbacks()`, `bindGlobalActions()`
5. `new Router({ routes, outlet: #app })`, `window.__ppsRouter = router`, `await withTimeout(router.start(), 15000, ...)`
6. `registerServiceWorker()` → `document.body.classList.add('app-ready')`
7. ถ้า error ร้ายแรง → `renderFatal(error)` แสดง `.fatal-card`

`installFirebase()` (`src/firebase/install.js`):
```js
configureRepositories(firebaseRepositories);
setAuthServiceImplementation(firebaseAuthService);
setOnlineGateway(API_PROVIDER === 'vercel' ? vercelGateway
  : API_PROVIDER === 'firebase-functions' ? firebaseGateway
  : directGateway);   // ← ค่าเริ่มต้น
await initializeFirebaseAuth();
startLiveSync().catch(...);
```

---

## 5. โมเดลข้อมูล Firestore (Collections)

| Collection | เนื้อหา | อ่าน | เขียน |
|---|---|---|---|
| `activities/{id}` | กิจกรรม, สถานะ `published/draft/...`, `registrationMode`, `registrationOpenAt/CloseAt`, `registrationLimit`, `registrationCount`, `pendingCount`, `approvedCount`, `autoApprove`, `customFields` | ทุกคนถ้า `status == 'published'` หรือ Admin | Admin; สาธารณะอัปเดตได้เฉพาะเพิ่ม `registrationCount` + 1 status counter ตาม rules |
| `games/{id}` | รายการเกม | ทุกคน | Admin |
| `announcements/{id}` | ประกาศ | ทุกคนถ้า `published` หรือ Admin | Admin |
| `settings/{key}` (`site`, `theme`, `registration`, `system`, `auth`) | ตั้งค่าเว็บ/ธีม | ทุกคน | Admin |
| `applications/{autoId}` | **ข้อมูลส่วนตัวผู้สมัคร** (PII) | **Admin เท่านั้น** | Admin หรือสาธารณะผ่าน transaction ที่ rules ตรวจความถูกต้อง |
| `tracking/{sha256}` | projection ไม่มี PII คีย์ด้วย SHA-256 ของ `CODE:SECRET` | ทุกคน (ต้องรู้ hash) | Admin หรือสาธารณะผ่าน transaction |
| `applicationDedupe/{activityId}__{studentId}` | ล็อกกันซ้ำเลขประจำตัวนักเรียนต่อกิจกรรม | `get` ทุกคน, `list` Admin | Admin หรือสาธารณะผ่าน transaction |
| `applicationCodes/{CODE}` | กันรหัสใบสมัครซ้ำ | `get` ทุกคน, `list` Admin | Admin หรือสาธารณะผ่าน transaction |
| `stats/public` | ตัวนับรวมหน้าแรก (`total`, `approved`, `pending`, `reviewing`, `waitlisted`, `rejected`, `individuals`, `teams`, `applicants`) | ทุกคน | Admin หรือสาธารณะแบบ increment ตาม `publicStatsIncrement()` |
| `auditLogs/{id}` | บันทึกการกระทำ Admin | Admin | Admin (ห้าม update/delete) |
| `admins/{uid}` | ข้อมูล Admin | Admin | ห้ามเขียนจาก client |

ไฟล์กฎ: `firestore.rules` (rules_version = '2') · index: `firestore.indexes.json` · storage: `storage.rules`

**กฎสำคัญใน `firestore.rules`:**
- `isAdmin()` = `request.auth != null && request.auth.token.admin == true`
- `isRegistrationCounterUpdate(before, after)` บังคับว่า counter ของกิจกรรมเพิ่มได้แค่ `registrationCount + 1` และ `pendingCount` หรือ `approvedCount` + 1 และไม่เกิน `registrationLimit`
- `publicStatsIncrement()` บังคับ `total + 1`, ผลรวม `individuals + teams + 1`, `applicants` เพิ่ม 1–30, ห้ามแก้ฟิลด์อื่น
- `applications` ตรวจรูปแบบรหัส `^PPS-[0-9]{4}-[A-Z2-9]{4}$`, `secretHash` ยาว 64, `personKeys` 1–30, `source == 'online'`, `isDemo == false`, กิจกรรมต้อง `published`
- `tracking` จำกัด field ให้ไม่มี PII (`hasOnly([...])`)

---

## 6. Flow การสมัคร (Public Submit) · `src/firebase/direct-gateway.js`

ใช้ **Firestore transaction เดียวจาก client** (ไม่มี Cloud Functions / ไม่มี Vercel API):

1. ตรวจ `consent === true` และ `type` เป็น `individual` หรือ `team`
2. `getFirebase()` → `{ db, firestoreMod: f }` (**ต้อง destructure `firestoreMod: f` ไม่ใช่ `{ db, f }`**)
3. `f.runTransaction(db, async tx => { ... })`:
   - อ่าน `activities/{activityId}` → ตรวจ `status === 'published'` และ `registrationState()` เป็น `open` (เช็ก force-closed, limit, force-open, openAt/closeAt)
   - อ่าน `games/{gameId}` เพื่อเก็บ `gameName`
   - `normalizeSubmission` + `normalizeAnswers` + `validateSubmission` (`src/services/application-model.js`)
   - สร้าง `people`, `personKeys` (เลขประจำตัวนักเรียน) → อ่าน `applicationDedupe/{activityId}__{key}` ทุกคน ถ้ามีแล้ว throw `DUPLICATE`
   - สุ่ม `applicationCode()` (`PPS-XXXX-XXXX`) ตรวจ `applicationCodes/{code}` ไม่ซ้ำ (retry 5 ครั้ง) → สุ่ม `secret` → `secretHash = hashTrackingSecret(code, secret)` (SHA-256)
   - **เขียนทั้งหมดใน transaction เดียว**: `applications`, `applicationCodes/{code}`, `applicationDedupe/*`, `tracking/{secretHash}`, `activities/{id}` (`registrationCount + 1`, `<status>Count + 1`), `stats/public` (`increment` ทุกตัวนับ)
   - `status = activity.autoApprove ? 'approved' : 'pending'`
   - คืน `{ application: { id, code, activityTitle, status, isDemo: false }, secret }` → UI แสดงรหัสใบสมัคร + รหัสติดตามให้ผู้ใช้เก็บไว้
4. Error ถูกแปลงผ่าน `toGatewayError()` → `ApplicationError` (เช่น `PERMISSION_DENIED`, `NETWORK`, `REGISTRATION_CLOSED`, `DUPLICATE`, `VALIDATION`)

**Flow ติดตาม (`directGateway.track(code, secret)`):** คำนวณ `hashTrackingSecret(cleanCode, cleanSecret)` → `f.getDoc(f.doc(db, 'tracking', hash))` → คืนสถานะ/หมายเหตุ Admin/วันที่ ไม่ต้องLogin

**`directGateway.publicStats()`:** อ่าน `stats/public` (ถ้าไม่มีคืน 0 ทั้งหมด)

---

## 7. Flow Admin (Auth + CRUD)

`src/firebase/auth.js` implements `AuthService` เดิม:
- Login รับ username หรืออีเมล → `emailForIdentifier()` แปลง `admin` → `admin@ppsesportforms.local` → `signInWithEmailAndPassword`
- `assertAdmin(user)` เรียก `user.getIdTokenResult(true)` แล้วตรวจ `claims.admin === true` ถ้าไม่มี throw `AuthError('บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ (admin claim)')`
- เก็บ session ลง LocalStorage ผ่าน `src/services/session.js` (TTL 7 วัน) + `cachedSession`
- Logout → `signOut` + `clearSession()`
- `syncLiveAuth()` (`src/firebase/live.js`) เริ่ม/หยุด admin listeners ตามสถานะ Login

`src/firebase/repositories.js` implements ทุก repository เดิมบน Firestore และ **ดูแลความสอดคล้องของตัวนับ/Tracking ตอน Admin แก้สถานะหรือลบใบสมัคร** (ปรับ `activities` counters, `stats/public`, `tracking/{hash}`) → **ห้าม deploy Cloud Functions ที่มี Firestore trigger พร้อมโหมดนี้ เพราะตัวนับจะถูกปรับซ้ำ**

---

## 8. Realtime Sync · `src/firebase/live.js`

- `startLiveSync()` เปิด `onSnapshot` 5 ตัวสำหรับสาธารณะ:
  - `activities` where `status == 'published'`, `games`, `announcements` where `status == 'published'`, `settings`, `stats/public`
- เมื่อ Login Admin เพิ่ม `onSnapshot` บน `applications` และ `auditLogs`
- `watch()` ข้าม snapshot ครั้งแรก (router โหลดเอง) แล้วเรียก `scheduleRefresh()` debounce 350ms
- `canRefresh()` กันไม่ให้รีเฟรชตอนยังไม่ `app-ready`, มี `dialog[open]`, หรือผู้ใช้กำลังพิมพ์ใน `INPUT/TEXTAREA/SELECT`
- `refreshNow()` เรียก `SettingsService.preload()` (timeout 6s) → dispatch `app:data-changed` → `window.__ppsRouter.handle()` (timeout 10s)
- ผลลัพธ์: แก้จาก Admin เครื่อง A → เครื่อง B เห็นทันทีโดยไม่รีเฟรช

---

## 9. โหมด Local (IndexedDB) · ใช้ได้เสมอด้วย `?mode=local`

- `src/database/db.js` + `src/database/schema.js` + `src/database/seed.js`: IndexedDB พร้อม seed เฉพาะครั้งแรก (ไม่มี demo data ในระบบออนไลน์)
- `src/repositories/*` อ่าน/เขียน IndexedDB ผ่าน interface เดียวกับ Firestore
- `src/services/auth-service.js` ตรวจ PIN `22114433` (มี migration จาก PIN เก่า)
- `sw.js` + `precache-manifest.js` (สร้างด้วย `npm run precache`) + Cache Storage ทำให้เปิดออฟไลน์ได้
- `src/services/media-service.js`: Local เก็บรูปเป็น Data URL (`fileToDataUrl`), Online อัปโหลด Firebase Storage (`src/firebase/media.js`)
- **ข้อมูล Local ไม่ซิงก์ขึ้น Firestore อัตโนมัติ** ต้องสร้าง games/activities ใหม่บนระบบออนไลน์

---

## 10. Deployment Pipeline (GitHub + Firebase + Vercel)

### GitHub Actions `.github/workflows/deploy.yml` (trigger ทุก push `main`)
Secrets ที่ตั้งแล้ว:
- `FIREBASE_SERVICE_ACCOUNT` = เนื้อหา Service Account JSON ทั้งก้อน
- `ADMIN_UID` = `BZnf2pCohQYHtvz6DYSMYR9oh3t1`

ขั้นตอน:
1. Checkout → Setup Node 22 → `npm install` → `npm run check`
2. `Prepare service account` เขียน JSON ลง `$RUNNER_TEMP/service-account.json` แล้วใช้ `GOOGLE_APPLICATION_CREDENTIALS`
3. `Start Service Usage check shim` รัน `scripts/serviceusage-shim.mjs` บน `127.0.0.1:8899` และตั้ง `FIREBASE_SERVICE_USAGE_URL=http://127.0.0.1:8899`
   - เหตุผล: Service Account ไม่มี `roles/serviceusage.serviceUsageConsumer` → firebase-tools ได้ 403 ตอนตรวจ API แม้ API จะเปิดแล้ว; shim ตอบ `{"state":"ENABLED"}` เฉพาะ project `ppsesportforms`
4. `npx --yes --package=firebase-tools firebase deploy --only hosting,firestore:rules,firestore:indexes --project ppsesportforms`
   - **ต้องใช้ `--package=firebase-tools firebase`** (bin คือ `firebase` ไม่ใช่ `firebase-tools`)
5. `Deploy Storage rules (optional)` (`continue-on-error: true`) เผื่อยังไม่เปิด Firebase Storage
6. `Grant admin claim (optional)` (`if: always()`) → `node functions/scripts/grant-admin.mjs "$ADMIN_UID"` ให้ custom claim `admin: true` ผ่าน firebase-admin (App Check ไม่ต้อง)

### Firebase Hosting (`firebase.json`)
- `public: "."` พร้อม `ignore` (`**/.*`, `**/node_modules/**`, `scripts/**`, `functions/**`, `api/**`, `*.md`, `package*.json`, `server.js`, `vercel.json`, `.github/**`, rules files)
- headers สำหรับ `sw.js` (`no-cache, no-store, must-revalidate`) และ `X-Content-Type-Options: nosniff` ฯลฯ
- region ที่ใช้: `asia-southeast1`

### Vercel (`vercel.json` + `scripts/vercel-build.mjs`)
- **ปัญหาที่เคยพัง**: Vercel เคย rewrite ทุก path ไป `index.html` (`text/html`) → `Failed to load module script` ค้างหน้า Boot
- **วิธีแก้ที่ใช้อยู่**: `framework: null`, `cleanUrls: false`, `buildCommand: node scripts/vercel-build.mjs`, `outputDirectory: .vercel/output`
- `scripts/vercel-build.mjs` สร้าง **Build Output API v3** โดย copy เฉพาะ `index.html`, `manifest.webmanifest`, `sw.js`, `precache-manifest.js`, `assets/`, `src/` ไป `.vercel/output/static` + `config.json` ที่มี `{ handle: "filesystem" }` (ไม่มี SPA catch-all rewrite)
- ผล: `/src/main.js` → `application/javascript`, `/src/styles/main.css` → `text/css`, `/manifest.webmanifest` → `application/manifest+json`, `/assets/*.png` → `image/png`

### สิ่งที่ **ห้ามทำ**
- อย่า deploy `functions/` ที่มี Firestore trigger (ตัวนับซ้ำ)
- อย่าเปลี่ยน `API_PROVIDER` ไป `vercel` หรือ `firebase-functions` พร้อมกับ `firestore` (คนละเส้นทางกัน)
- อย่าอัปโหลดโค้ดผ่านหน้าเว็บ GitHub ("Add files via upload") เพราะไฟล์ที่ขึ้นต้นด้วยจุด (`.github`, `.firebaserc`, `.gitignore`) จะหาย → ต้อง push ด้วย Git

---

## 11. สถานะปัจจุบัน (ณ ตอนเขียนเอกสารนี้)

✅ เสร็จแล้ว:
- โค้ดทั้งหมด push ขึ้น `main` รวม dotfiles, CI ผ่าน, Vercel เสิร์ฟไฟล์ถูกต้อง
- Firebase Auth มี `admin@ppsesportforms.local` / `Admin1234` UID `BZnf2pCohQYHtvz6DYSMYR9oh3t1` และได้ claim `admin: true` แล้ว
- GitHub Secrets ครบ 2 ตัว
- Firestore Database เปิดแล้ว (REST ตอบ rules-level `Missing or insufficient permissions` แทน service-disabled)
- แก้ bug `direct-gateway.js` (`firestoreMod: f`) และเพิ่ม timeout กัน Boot ค้างแล้ว

⏳ ยังติด IAM/API ของ Google Cloud (ต้อง owner กดใน Console):
- เปิด **Firebase Rules API** (`firebaserules.googleapis.com`), **Firebase Hosting API** (`firebasehosting.googleapis.com`) และ **Firebase Storage API** (`firebasestorage.googleapis.com`) ที่ <https://console.cloud.google.com/apis/library?project=ppsesportforms>
- ให้ Service Account (`firebase-adminsdk-...`) มี role **Firebase Admin** (`roles/firebase.admin`) ที่ <https://console.cloud.google.com/iam-admin/iam?project=ppsesportforms>
- แล้วยังต้อง deploy `firestore.rules` ให้สำเร็จ → หลังจากนั้น `ppsesportforms.vercel.app` และ `ppsesportforms.web.app` จะใช้งานออนไลน์ได้เต็มที่

---

## 12. แนวทางสำหรับ ChatGPT เวลาเขียน Prompt / แก้โค้ดต่อ

- ถ้าจะเพิ่มฟีเจอร์ **ต้องรักษา 2 โหมด** (Local IndexedDB + Online Firestore) โดยแก้ที่ Repository/Gateway ให้ตรงกัน และรัน `npm run check` + `npm run precache` ทุกครั้ง
- อย่าเพิ่ม backend/server-side counter ซ้ำซ้อนกับ `direct-gateway.js` + `firestore.rules`
- ข้อมูลส่วนตัว (`applications`) ต้องอ่านได้แค่ Admin ที่มี `admin: true`; `tracking` ห้ามใส่ PII
- หน้าสาธารณะต้องไม่มี demo data / ไม่มี HOW IT WORKS / ไม่มีลิงก์ไป Admin
- ถ้าจะแก้ `firestore.rules` ต้องให้ผ่าน `firebase deploy --only firestore:rules` และทดสอบทั้ง public submit + admin CRUD
- ไฟล์ที่เกี่ยวข้องหลัก: `src/config/firebase-config.js`, `src/main.js`, `src/firebase/{client,install,auth,repositories,direct-gateway,live,media}.js`, `firestore.rules`, `firebase.json`, `vercel.json`, `scripts/vercel-build.mjs`, `.github/workflows/deploy.yml`, `DEPLOYMENT.md`
