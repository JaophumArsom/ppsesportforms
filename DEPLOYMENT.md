# PPS ESPORTS · เปลี่ยนเป็นระบบออนไลน์ Realtime (GitHub + Firebase)

> **ค่าเริ่มต้นตอนนี้คือออนไลน์ (`BACKEND_MODE = 'firebase'`)** ใช้ Cloud Firestore ร่วมกันทุกเครื่องแบบเรียลไทม์ ฟรี Spark ไม่ต้องใช้ Cloud Functions / Blaze / Vercel Environment Variables
> ต้องการกลับไปใช้ IndexedDB แบบเดิมชั่วคราวได้ด้วย `?mode=local` (เช่น `http://localhost:5500/#/?mode=local`)

---

## สาเหตุที่เว็บ Vercel พัง (ตรวจพบแล้ว)

1. อัปโหลดไฟล์ขึ้น GitHub ผ่านหน้าเว็บ (**Add files via upload**) ทำให้ **ไฟล์ที่ขึ้นต้นด้วยจุด (`/.github`, `/.firebaserc`, `/.gitignore`) ไม่ถูกอัปโหลด** และ Vercel ยังคงตั้งค่า SPA rewrite/framework เดิม → ทุก path รวมถึง `/src/main.js`, `/src/styles/main.css` ถูกส่งกลับเป็น `index.html` (`text/html`) เบราว์เซอร์จึงปฏิเสธโหลด JS/CSS และค้างที่หน้า Boot
2. ไฟล์โค้ดบน GitHub ยังเป็นเวอร์ชันก่อนหน้า (`BACKEND_MODE = 'auto'` ยังไม่ได้ deploy `firestore.rules`)
3. Firebase Auth มีบัญชี `admin@ppsesportforms.local` / `Admin1234` แล้ว (UID `BZnf2pCohQYHtvz6DYSMYR9oh3t1`) **แต่ยังไม่มี custom claim `admin: true`** และ **ยังไม่ได้ deploy `firestore.rules`** → เข้า Admin หรืออ่าน Firestore จะถูกปฏิเสธ

**วิธีแก้:** ใช้ Git push โค้ดทั้งหมดจากเครื่อง (ไม่ใช่อัปโหลดผ่านหน้าเว็บ GitHub) → Vercel build ด้วย Build Output API v3 (`scripts/vercel-build.mjs`) ที่ส่งไฟล์ JS/CSS ตรง ๆ พร้อม MIME ถูกต้อง → GitHub Actions deploy `firestore.rules` + ให้สิทธิ์ Admin อัตโนมัติ

---

## 3 ขั้นตอนให้ระบบออนไลน์ทำงาน

### 1. Firebase Console (ครั้งเดียว · **ยังเหลือขั้นตอนนี้**)

1. <https://console.firebase.google.com/project/ppsesportforms> → โปรเจกต์ `ppsesportforms`
2. **Authentication → Sign-in method** → เปิด **Email/Password** ✅ ทำแล้ว
3. **Build → Firestore Database → Create database** → เลือก **Cloud Firestore** → region `asia-southeast1` → **Production mode** → **Enable**
   - ⚠️ **ขั้นตอนนี้สำคัญที่สุด** ปัจจุบัน API `firestore.googleapis.com` ยังไม่เปิด ทำให้ Actions error `403 Permission denied to get service [firestore.googleapis.com]` และหน้าเว็บขึ้น `ไม่สามารถโหลดข้อมูลจาก Firestore ได้`
4. **Build → Storage → Get started** → **Enable** (ใช้เฉพาะตอนอัปโหลดรูปใน Admin ถ้าไม่เปิด Actions จะข้ามขั้นตอน Storage ไปโดยไม่ทำให้ deploy ล้มเหลว)
5. **Project settings → Service accounts → Generate new private key** ✅ ทำแล้ว (ใส่ใน GitHub Secret แล้ว)

### 2. GitHub Secrets + Push โค้ด ✅ ทำแล้ว

`FIREBASE_SERVICE_ACCOUNT` และ `ADMIN_UID` (`BZnf2pCohQYHtvz6DYSMYR9oh3t1`) ตั้งค่าเรียบร้อยแล้ว และ **Admin claim `admin: true` ถูกให้แล้ว** (Actions รันขั้น `Grant admin claim` สำเร็จ)

โค้ดล่าสุด push ขึ้น `main` แล้ว รวมไฟล์ dot/`.github/workflows/deploy.yml`:

- **GitHub Actions (`deploy.yml`)** → deploy `firestore.rules`, `firestore.indexes.json`, Firebase Hosting, (Storage แบบ optional) และอัปเดต claim `admin: true`
- **Vercel** → รัน `node scripts/vercel-build.mjs` สร้าง `.vercel/output/static` เฉพาะไฟล์เว็บ (ไม่มี SPA rewrite ทับ JS/CSS อีก) ✅ Vercel เสิร์ฟ JS/CSS ถูกต้องแล้ว

**สิ่งที่ต้องทำต่อคือข้อ 1.3 (สร้าง Firestore Database)** เสร็จแล้วกด **Actions → Deploy Firebase → Re-run all jobs** อีกครั้งครับ

### 3. เปิดใช้งาน

- Vercel: `https://ppsesportforms.vercel.app` (ที่ใช้เดิม)
- หรือ Firebase Hosting: `https://ppsesportforms.web.app` ( deploy จาก Actions ข้อ 2 )
- หน้า Admin: `/#/admin` → ใส่ PIN `Admin1234`
- ถ้าเพิ่งให้ claim `admin` ครั้งแรก ให้ **Logout แล้ว Login ใหม่** เพื่อให้ token มี claim `admin`

---

## ตรวจสอบว่าเป็น Realtime แล้ว

| ทดสอบ | ผลที่ควรเห็น |
|---|---|
| เปิด 2 อุปกรณ์/2 เบราว์เซอร์ที่ `ppsesportforms.vercel.app` | ข้อมูลจาก Firestore เหมือนกันทุกเครื่อง |
| แก้ไขเกม/กิจกรรม/ประกาศใน Admin เครื่อง A | เครื่อง B เห็นทันทีโดยไม่รีเฟรช (`onSnapshot`) |
| สมัครจากเครื่อง A → เปลี่ยนสถานะใน Admin เครื่อง B | หน้า Tracking ของเครื่อง A อัปเดตทันที |
| เปิด `http://localhost:5500` | ยังเป็น IndexedDB เดิม PIN `22114433` (หรือใส่ `?mode=firebase` เพื่อทดสอบ Firestore) |

---

## โหมดการทำงาน

| เงื่อนไข | ฐานข้อมูล |
|---|---|
| ค่าเริ่มต้น (`BACKEND_MODE = 'firebase'`) | Cloud Firestore ทุกโดเมน |
| `?mode=local` | IndexedDB (Local เดิม, PIN `22114433`) |
| `?mode=firebase` | บังคับ Firestore แม้บน `localhost` |

สมัคร/ติดตาม/สถิติผ่าน Firestore transaction + `firestore.rules` โดยตรง (Spark ฟรี ไม่ต้องมี `api/` หรือ Cloud Functions)

> **สำคัญ:** ไม่มี Cloud Functions ในโปรเจกต์ (เหลือเพียง `functions/scripts/grant-admin.mjs` สำหรับให้สิทธิ์ Admin) เพื่อไม่ให้ตัวนับจำนวนรับ/สถิติถูกปรับซ้ำ

> ข้อมูล Local (IndexedDB) เดิมไม่ซิงก์ขึ้น Firestore อัตโนมัติ ต้องสร้างเกม/กิจกรรมใหม่บนระบบออนไลน์

---

## Troubleshooting

| อาการ | วิธีแก้ |
|---|---|
| หน้าเว็บค้างที่ Boot / JS เป็น `text/html` | Vercel ยังใช้ build เก่า → push `vercel.json` + `scripts/vercel-build.mjs` ขึ้น `main` แล้วรอ Vercel deploy เสร็จ หรือ redeploy ใน Vercel Dashboard |
| `permission-denied` ตอน Login Admin | ยังไม่มี claim `admin` → ตั้ง `ADMIN_UID` แล้วรอ Actions รันเสร็จ ออกจากระบบแล้วเข้าใหม่ |
| Actions error `403 Permission denied to get service [...]` | ยังไม่ได้เปิด API นั้นใน Google Cloud → เปิดใน <https://console.cloud.google.com/apis/library?project=ppsesportforms> (Script `serviceusage-shim.mjs` ช่วยข้ามขั้นตรวจ API ที่ Service Account ไม่มีสิทธิ์แล้ว) |
| Actions error `403 The caller does not have permission` ตอน `checking firestore.rules for compilation errors` | ต้องเปิด **Firebase Rules API** <https://console.cloud.google.com/apis/library/firebaserules.googleapis.com?project=ppsesportforms> และให้ Service Account มีสิทธิ์ **Firebase Admin** (`roles/firebase.admin`) ใน <https://console.cloud.google.com/iam-admin/iam?project=ppsesportforms> |
| `permission-denied` / ไม่โหลดข้อมูล | `firestore.rules` ยังไม่ได้ deploy → รัน Actions `Deploy Firebase` อีกครั้ง (หรือเช็ก Firestore Database เปิดแล้ว) |
| `auth/unauthorized-domain` | เปิดโดเมนนั้นใน Firebase Auth → Authorized domains (`*.web.app` อนุญาตอัตโนมัติ) |
| ต้องการตรวจสอบกฎ Firestore | รัน `firebase deploy --only firestore:rules,firestore:indexes --project ppsesportforms` หรือดู merged rules ใน Console |
| หน้าเว็บขึ้นแคชเก่า | Hard refresh (`Ctrl+Shift+R`) หรือล้าง Service Worker/Cache Storage |

---

## ความปลอดภัย

- `applications` อ่านได้เฉพาะ Admin ที่มี claim `admin: true`
- `firestore.rules` บังคับสถานะกิจกรรม/จำนวนรับ/การกันซ้ำ/ห้าม PII ใน `tracking`
- `tracking/{code}` เป็น projection ที่ไม่มี PII คีย์ด้วยรหัสใบสมัคร (รหัสตรวจสอบ 4 หลักจะแปลงเป็นรหัสใบสมัครผ่าน `applicationVerifyCodes/{verifyCode}` ก่อนอ่าน)
- **ห้าม commit** ไฟล์ service account JSON หรือ secret ลง GitHub
- แนะนำเปิด **Firebase App Check (reCAPTCHA)** ก่อนเปิดรับสมัครจริง
