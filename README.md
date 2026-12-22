# PPS ESPORTS LOCAL

ระบบเว็บไซต์ E-Sports ของทีม **PPS ESPORTS โรงเรียนพิจิตรพิทยาคม** แบบ **Local-First** ทำงานได้ทั้งหมดภายในเครื่องของผู้ใช้ โดยใช้ IndexedDB เป็นฐานข้อมูลหลัก ไม่มี Backend และไม่เชื่อมต่อบริการออนไลน์ใด ๆ

> เวอร์ชัน `1.0.0` · Schema `1` · HTML5 + CSS3 + JavaScript ES Modules

---

## สารบัญ

- [ภาพรวม](#ภาพรวม)
- [เริ่มต้นใช้งาน](#เริ่มต้นใช้งาน)
- [บัญชีผู้ดูแลเริ่มต้น](#บัญชีผู้ดูแลเริ่มต้น)
- [ข้อมูลเริ่มต้น](#ข้อมูลเริ่มต้น)
- [ฟีเจอร์](#ฟีเจอร์)
- [โครงสร้างโปรเจกต์](#โครงสร้างโปรเจกต์)
- [สถาปัตยกรรมข้อมูล](#สถาปัตยกรรมข้อมูล)
- [การสำรองและกู้คืนข้อมูล](#การสำรองและกู้คืนข้อมูล)
- [การทำงานออฟไลน์](#การทำงานออฟไลน์)
- [การส่งออก CSV / Excel](#การส่งออก-csv--excel)
- [Online & Deployment](#online--deployment)
- [ความปลอดภัยและข้อจำกัด](#ความปลอดภัยและข้อจำกัด)
- [การพัฒนาต่อยอด](#การพัฒนาต่อยอด)
- [การทดสอบที่ผ่าน](#การทดสอบที่ผ่าน)

---

## ภาพรวม

PPS ESPORTS LOCAL เป็นแอปพลิเคชันเว็บแบบ Static ที่เป็น **ระบบสมัครร่วมกิจกรรม** ของทีม PPS ESPORTS โรงเรียนพิจิตรพิทยาคม ให้:

- นักเรียนดูกิจกรรม ประกาศ และรายละเอียดกิจกรรม
- สมัครกิจกรรมได้ทั้งแบบรายบุคคลและแบบทีม พร้อมฟอร์มคำถามที่สร้างจาก Schema ของกิจกรรม
- ติดตามสถานะใบสมัครด้วยรหัสใบสมัคร + รหัสติดตาม
- ผู้ดูแลจัดการกิจกรรม เกม ใบสมัคร ประกาศ การตั้งค่า และสำรองข้อมูลผ่าน Admin Console

ข้อมูลทั้งหมดเก็บใน **IndexedDB** ของเบราว์เซอร์เครื่องนั้น ไม่มีข้อมูลถูกส่งออกไปยังเซิร์ฟเวอร์ใด ๆ

## เริ่มต้นใช้งาน

### สิ่งที่ต้องมี

- เบราว์เซอร์ยุคใหม่ที่รองรับ ES Modules และ IndexedDB (Chrome, Edge, Firefox, Safari)
- Node.js 20+ หรือ Python 3 สำหรับเปิด Local Web Server

### เปิดใช้งาน

ต้องเปิดผ่าน **Local Web Server** (ไม่ใช่การดับเบิลคลิก `index.html`):

```bash
# วิธีที่แนะนำ (มี Node.js)
npm start
# → http://localhost:5500

# หรือใช้ Python
python -m http.server 5500
# → http://localhost:5500
```

ตรวจสอบโปรเจกต์ก่อน commit/deploy:

```bash
npm run check
```

จากนั้นเปิด `http://localhost:5500` ในเบราว์เซอร์

> **ทำไมต้องใช้ Local Server?**
> Service Worker (สำหรับโหมดออฟไลน์) ทำงานได้เฉพาะบน `http://localhost` หรือ HTTPS เท่านั้น และบางเบราว์เซอร์จำกัด IndexedDB/WebCrypto เมื่อเปิดไฟล์ผ่าน `file://`

> **หมายเหตุเรื่องฐานข้อมูล:** ข้อมูลผูกกับ origin ของเว็บ เช่น `localhost:5500` และเบราว์เซอร์ที่ใช้ ถ้าเปลี่ยนพอร์ต เปลี่ยนเบราว์เซอร์ หรือล้างข้อมูลเบราว์เซอร์ ฐานข้อมูลจะแยกจากกัน/หายไป ควรสำรองข้อมูลเป็นระยะ

## บัญชีผู้ดูแลเริ่มต้น

หน้า Admin ใช้ช่อง **PIN** ช่องเดียว (PIN หรือรหัสผ่านของผู้ดูแล)

| ชื่อผู้ใช้ (ภายในระบบ) | PIN / รหัสผ่านเริ่มต้น |
|---|---|
| `admin` | `22114433` |

**ควรเปลี่ยน PIN ทันที** ที่ `Admin → ตั้งค่า → บัญชีผู้ดูแล` (รองรับ PIN ตัวเลข 6 หลักขึ้นไป)

> หน้า Admin ไม่ได้แสดงลิงก์บนหน้าเว็บสาธารณะแล้ว ผู้ดูแลเปิดที่ `/#/admin` โดยตรง (ควรบุ๊กมาร์กไว้)
> ข้อมูล PIN แยกตามเบราว์เซอร์ หากเคยใช้งานในเบราว์เซอร์อื่นจะต้องเปลี่ยน PIN ในเบราว์เซอร์นั้นแยกกัน

ระบบล็อกอินเป็น **Local Authentication** ทำงานฝั่งเบราว์เซอร์เท่านั้น (ไม่ใช่ระบบยืนยันตัวตนจากเซิร์ฟเวอร์) โปรดอ่าน [ความปลอดภัยและข้อจำกัด](#ความปลอดภัยและข้อจำกัด)

## ข้อมูลเริ่มต้น

ระบบเริ่มต้นด้วยฐานข้อมูลว่าง (ไม่มีข้อมูลตัวอย่าง) และมีบัญชีผู้ดูแลเริ่มต้นหนึ่งบัญชี

- สร้างเกมได้ที่ `Admin → เกม`
- สร้างกิจกรรม กำหนดช่วงรับสมัคร และฟอร์มคำถามได้ที่ `Admin → กิจกรรม`
- ภาพปกกิจกรรมและโลโก้เกมจะถูกเก็บเป็น Data URL ใน IndexedDB ของเครื่อง

> เวอร์ชันนี้ไม่มีชุดข้อมูล DEMO แล้ว หากต้องการข้อมูลสำหรับทดลอง ให้สร้างกิจกรรมทดสอบผ่าน Admin Console

## ฟีเจอร์

### เว็บไซต์สาธารณะ

- **Home** – Hero กระชับ, Statistic Cards จากข้อมูลจริง (กิจกรรม / รายการสมัคร / ผู้สมัคร), กิจกรรมที่เปิดรับสมัครพร้อมปุ่มดูรายละเอียดและสมัคร, Tracking CTA และ Footer (โทนสว่าง ขาว/ฟ้า/น้ำเงิน/ชมพู)
- **Activities** – ค้นหา, กรองตามเกม/ประเภท/สถานะ, เรียงลำดับ, แยกเปิดรับสมัคร/ปิดรับสมัคร
- **Activity Details** – ภาพปก, รายละเอียด, คุณสมบัติ, กติกา, ช่วงรับสมัคร, จำนวนรับ, ความจุ, ปุ่มสมัคร
- **Announcements** – ประกาศข่าวสาร/การแข่งขัน/ผลคัดเลือก/ผลการแข่งขัน พร้อมหน้ารายละเอียด (เข้าถึงผ่าน route `#/announcements` โดยตรง; ไม่แสดงในเมนูหลักเพื่อให้หน้าเว็บกระชับ)
- **Application Tracking** – ตรวจสอบด้วยรหัสใบสมัครและรหัสติดตาม แสดงสถานะและหมายเหตุจากผู้ดูแลโดยไม่เปิดเผยข้อมูลส่วนตัว

### ระบบสมัคร

- รายบุคคล และ ทีม (หัวหน้าทีม, สมาชิก, ตัวสำรองตามที่กิจกรรมกำหนด)
- ฟอร์มคำถามแบบ Dynamic จาก Schema: `text`, `number`, `phone`, `email`, `date`, `time`, `url`, `select`, `radio`, `checkbox`, `multiselect`, `textarea`
- กำหนด label, placeholder, description, required, options, default value, validation (min/max, ความยาว, จำนวนตัวเลือกขั้นต่ำ/สูงสุด, regex + ข้อความแจ้ง) และลำดับฟิลด์ได้
- ตรวจสอบข้อมูล, เบอร์โทร, เลขประจำตัว, จำนวนสมาชิก, การสมัครซ้ำ (ตามเลขประจำตัวทุกคน), ช่วงเวลา, จำนวนรับ และป้องกันการส่งซ้ำ
- สร้างรหัสใบสมัคร + รหัสติดตาม (แสดงครั้งเดียว) และบันทึกลง IndexedDB

### Admin Console

- Login / Logout / Session 8 ชั่วโมง / Protected routes / เปลี่ยนรหัสผ่าน / โปรไฟล์
- Dashboard + Analytics จากข้อมูลจริง: KPI, กราฟผู้สมัครตามกิจกรรม/เกม, สัดส่วนสถานะ, ประเภท, แนวโน้ม 14 วัน
- Activity Management: สร้าง/แก้ไข/ลบ/ทำสำเนา, ฉบับร่าง, เผยแพร่, เปิด/ปิดรับสมัคร, ตั้งเวลา, จำนวนรับ, ประเภท, ภาพปก, กติกา, คุณสมบัติ, ระดับชั้นที่รับ, แท็ก, กำหนดการแข่งขัน, รางวัล, ค่าสมัคร, ข้อมูลติดต่อ, ข้อความยินยอม, อนุมัติอัตโนมัติ, Custom Fields
- Game Management: เพิ่ม/แก้ไข/ลบ/เปิด-ปิดเกม, โลโก้, หมวดหมู่ (ไม่มีรายชื่อเกม hardcode)
- Application Management: ดูรายละเอียด, ค้นหา, กรองหลายมิติ, เปลี่ยนสถานะ, หมายเหตุ, แก้ไขข้อมูล, ลบ, Export CSV/XLSX
- Announcement Management: สร้าง/แก้ไข/ลบ/ฉบับร่าง/เผยแพร่/ยกเลิก/ประเภท/ภาพ/วันเผยแพร่
- Settings: ชื่อเว็บ, โลโก้, โรงเรียน, ช่องทางติดต่อ, โซเชียล, Footer, ธีม, ค่าการสมัคร, บัญชีผู้ดูแล, ระบบ/พื้นที่จัดเก็บ
- Backup & Restore: Export/Import JSON, ตรวจสอบโครงสร้าง, Preview, ยืนยันก่อนเขียนทับ

## โครงสร้างโปรเจกต์

```text
ppsesportforms/
├─ index.html                  # App shell
├─ manifest.webmanifest        # PWA manifest
├─ sw.js                       # Service Worker (offline cache)
├─ precache-manifest.js        # สร้างอัตโนมัติโดย npm run precache
├─ server.js                   # Local static server (ไม่มี dependency)
├─ package.json
├─ vercel.json                 # Vercel headers / static config
├─ firebase.json               # Hosting / Firestore / Storage / Functions / Emulators
├─ firestore.rules             # Rules สำหรับสมัครออนไลน์แบบฟรี (Spark)
├─ firestore.indexes.json
├─ storage.rules
├─ DEPLOYMENT.md               # คู่มือ GitHub → Firebase (3 ขั้นตอน)
├─ api/                        # ทางเลือก: Vercel Serverless API
│  ├─ _admin.js
│  ├─ _core.js
│  ├─ _http.js
│  ├─ submit-application.js
│  ├─ track-application.js
│  └─ public-stats.js
├─ .github/
│  └─ workflows/
│     ├─ ci.yml
│     └─ deploy.yml             # Auto-deploy ทุกครั้งที่ push main
├─ functions/                  # Online backend (Cloud Functions)
│  ├─ index.js
│  ├─ package.json
│  └─ scripts/grant-admin.mjs
├─ assets/
│  ├─ logo.svg
│  ├─ team-logo-64.png
│  ├─ team-logo-192.png
│  └─ team-logo-512.png
├─ scripts/
│  └─ generate-precache.mjs
└─ src/
   ├─ main.js                  # Bootstrap, global interactions, SW registration
   ├─ config/
   │  ├─ constants.js          # Enums/ค่าคงที่ (ไม่มีรายชื่อเกม)
   │  ├─ firebase-config.js    # Firebase web config + BACKEND_MODE
   │  └─ routes.js             # Hash routes
   ├─ database/
   │  ├─ schema.js             # Object stores + indexes
   │  ├─ db.js                 # IndexedDB connection/transaction wrapper
   │  └─ seed.js               # Bootstrap: default settings + admin
   ├─ repositories/            # Data access layer
   │  ├─ base-repository.js
   │  ├─ activity-repository.js
   │  ├─ application-repository.js
   │  ├─ game-repository.js
   │  ├─ announcement-repository.js
   │  ├─ settings-repository.js
   │  ├─ admin-repository.js
   │  ├─ audit-log-repository.js
   │  ├─ backup-repository.js
   │  └─ index.js              # Composition point (swap to Firebase here)
   ├─ services/                # Business logic
   │  ├─ activity-service.js
   │  ├─ application-service.js
   │  ├─ application-model.js  # Pure validation/normalization
   │  ├─ announcement-service.js
   │  ├─ game-service.js
   │  ├─ auth-service.js
   │  ├─ session.js
   │  ├─ settings-service.js
   │  ├─ backup-service.js
   │  ├─ export-service.js
   │  ├─ analytics-service.js
   │  └─ audit-service.js
   ├─ components/              # UI components (escaping template system)
   ├─ firebase/                # Optional online adapters (Firestore/Auth/Functions/Storage)
   ├─ layouts/                 # Public / Admin layouts
   ├─ pages/                   # Public pages
   ├─ admin/                   # Admin pages
   ├─ utilities/               # dom, router, format, crypto, validators, csv, zip, xlsx
   └─ styles/                  # tokens, components, public, admin
```

## สถาปัตยกรรมข้อมูล

```text
UI (pages/components)
        ↓
Services (business rules, validation, audit)
        ↓
Repositories (CRUD, search, filter, indexes)
        ↓
IndexedDB (database/db.js + schema.js)
```

- UI ไม่เรียก IndexedDB โดยตรง
- Business logic ไม่ผูกกับ IndexedDB และเข้าถึงข้อมูลผ่าน Repository เท่านั้น
- Repository ทุกตัวสืบทอดจาก `BaseRepository` (CRUD, transaction, error handling)
- รองรับ Database Versioning ผ่าน `DB_VERSION` + `onupgradeneeded`

### Object Stores

| Store | Key | Indexes หลัก |
|---|---|---|
| `activities` | `id` | `by_status`, `by_game`, `by_updated` |
| `games` | `id` | `by_name` |
| `applications` | `id` | `by_activity`, `by_status`, `by_game`, `by_type`, `by_created`, `by_dedupe`, `by_code` (unique), `by_person` (multiEntry) |
| `announcements` | `id` | `by_status`, `by_type`, `by_publish` |
| `settings` | `key` | – |
| `admin` | `id` | `by_username` (unique) |
| `auditLogs` | `id` | `by_created`, `by_entity` |

ทุก record มี metadata `createdAt`, `updatedAt`

## การสำรองและกู้คืนข้อมูล

ที่ `Admin → สำรองข้อมูล`:

- **Export JSON** – เลือกได้ว่าจะรวมบัญชีผู้ดูแลหรือไม่
- **Import JSON** – ระบบจะ:
  1. จำกัดขนาดไฟล์ 25 MB
  2. ตรวจสอบว่าเป็นไฟล์สำรองของระบบนี้ (`app: pps-esports-backup`)
  3. ตรวจสอบเวอร์ชัน schema, รูปแบบ object store, key ซ้ำ และจำนวนรายการ
  4. แสดง Preview จำนวนข้อมูล / คำเตือน / ข้อผิดพลาด
  5. ให้ยืนยันก่อนเขียนทับ
- โหมด `replace` แทนที่เฉพาะหมวดที่มีในไฟล์ โหมด `merge` รวมกับข้อมูลเดิม

> ไฟล์สำรองมีข้อมูลส่วนบุคคล ควรเก็บในที่ปลอดภัย

## การทำงานออฟไลน์

- ใช้ Service Worker + Cache Storage
- เปิดหน้าเว็บและหน้าแอปที่แคชไว้ได้หลังโหลดทรัพยากรครบ
- ระบบสมัคร/แอดมิน/IndexedDB ทำงานได้โดยไม่ต้องต่ออินเทอร์เน็ต
- แสดงสถานะออนไลน์/ออฟไลน์บน header
- หน้าเว็บใช้กลยุทธ์ network-first สำหรับ navigation และ stale-while-revalidate สำหรับ static assets

หลังแก้ไขไฟล์ใน `src/` ควรสร้าง precache manifest ใหม่เพื่อให้แคชเวอร์ชันเปลี่ยน:

```bash
npm run precache
```

หากต้องการทดสอบออฟไลน์เร็ว ๆ: เปิดเว็บหนึ่งครั้งให้ Service Worker ติดตั้งเสร็จ แล้วตัดการเชื่อมต่อ/หยุดเซิร์ฟเวอร์ local แล้วรีโหลด

## การส่งออก CSV / Excel

- **CSV** – UTF-8 พร้อม BOM เพื่อให้ Excel อ่านภาษาไทยถูกต้อง
- **Excel (.xlsx)** – สร้างไฟล์จริงฝั่งเบราว์เซอร์ (ZIP + OpenXML XML) โดยไม่ใช้ไลบรารีภายนอก
- รองรับใบสมัครทั้งรายบุคคลและทีม (รายชื่อสมาชิก, ชั้น, ห้อง, เลขประจำตัว, เบอร์โทร, IGN/ID, สถานะ, หมายเหตุ, คำตอบเพิ่มเติม)

## Online & Deployment

ระบบออนไลน์แบบ **ข้อมูลเดียวกันทุกเครื่อง / Realtime** ใช้เพียง **GitHub + Firebase (Spark ฟรี)**:

- **ค่าเริ่มต้นคือออนไลน์** (`BACKEND_MODE = 'firebase'`) ใช้ Cloud Firestore ร่วมกันทุกเครื่อง ไม่ต้องใช้ Blaze/Cloud Functions/Vercel Env vars; ใช้ `?mode=local` เพื่อกลับไปใช้ IndexedDB ชั่วคราว
- **GitHub Actions** – `.github/workflows/deploy.yml` deploy Hosting + Firestore rules/indexes + Storage rules + admin claim ให้อัตโนมัติทุกครั้งที่ push `main` (ตั้ง 2 secrets: `FIREBASE_SERVICE_ACCOUNT`, `ADMIN_UID`)
- **Realtime** – `src/firebase/live.js` ใช้ `onSnapshot` อัปเดตหน้าจอทันทีเมื่อมีข้อมูลเปลี่ยนจากเครื่องอื่น
- **Vercel** – `scripts/vercel-build.mjs` สร้าง Build Output API v3 (`cleanUrls: false`) ให้ไฟล์ JS/CSS/รูปถูกเสิร์ฟตรง ๆ ไม่ถูก SPA rewrite ทับ
- **คู่มือ 3 ขั้นตอน + แก้ปัญหาเว็บพัง** อยู่ที่ [`DEPLOYMENT.md`](DEPLOYMENT.md)

## ความปลอดภัยและข้อจำกัด

นี่คือ Local-First Application ที่ทำงานฝั่ง Client ทั้งหมด จึงมีข้อจำกัดที่ต้องเข้าใจ:

1. **Local Authentication ไม่ใช่ระบบรักษาความปลอดภัยที่เพียงพอสำหรับเว็บสาธารณะ** – การตรวจสอบสิทธิ์ทำในเบราว์เซอร์ ผู้ใช้ที่ควบคุมเบราว์เซอร์/เครื่องสามารถเปิด DevTools เพื่ออ่านหรือแก้ข้อมูล IndexedDB ได้โดยตรง
2. **ไม่มี Server-side Enforcement** – Validation และการจำกัดสิทธิ์ทั้งหมดเป็น Client-side ไม่ควรนำขึ้นอินเทอร์เน็ตโดยไม่มี Backend/Auth จริง
3. **ข้อมูลไม่ได้เข้ารหัสตอนเก็บ (No encryption at rest)** – ใครที่เข้าถึงโปรไฟล์เบราว์เซอร์หรือไฟล์ดิสก์ของเครื่องอาจอ่านข้อมูลได้
4. **รหัสผ่านผู้ดูแล** ถูกแฮชด้วย PBKDF2-SHA256 (210,000 รอบ + salt) ไม่เก็บข้อความธรรมดา
5. **รหัสติดตามใบสมัคร (Tracking Secret)** ถูกเก็บเป็น SHA-256 hash ไม่สามารถแสดงซ้ำได้ รหัสใบสมัคร + รหัสติดตามใช้ตรวจสอบสถานะโดยไม่เปิดเผยข้อมูลส่วนตัว
6. **Session** เก็บใน `sessionStorage` อายุ 8 ชั่วโมง และล้างเมื่อปิดแท็บ
7. **HTML Escaping** – เทมเพลต UI escape ข้อมูลที่แทรกโดยค่าเริ่มต้น ไม่ render HTML จากผู้ใช้ ยกเว้น SVG ที่ระบบสร้างเอง
8. **Audit Log** – บันทึกการกระทำของผู้ดูแล (สร้าง/แก้ไข/ลบ/เปลี่ยนสถานะ/นำเข้า/สำรอง) แต่ไม่บันทึกรหัสผ่านหรือ secret
9. **ไฟล์สำรองข้อมูล** มีข้อมูลส่วนบุคคล ควรปกป้องไฟล์เช่นเดียวกับฐานข้อมูล

> สำหรับการใช้งานจริงบนอินเทอร์เน็ต ควรย้ายไปใช้ Backend ที่มีการยืนยันตัวตนและตรวจสอบสิทธิ์ฝั่งเซิร์ฟเวอร์

## การพัฒนาต่อยอด

### เพิ่มเกม/กิจกรรม
ไม่ต้องแก้โค้ด – ใช้ `Admin → เกม` และ `Admin → กิจกรรม`

### ปรับดีไซน์
แก้ไข Design Tokens ที่ `src/styles/tokens.css` (สี, ระยะ, ฟอนต์) และธีมสีหลักได้จากหน้า Settings

### เพิ่มฟอนต์ไทยแบบออฟไลน์
วางไฟล์ฟอนต์ (เช่น Anuphan หรือ IBM Plex Sans Thai `.woff2`) ไว้ใน `assets/fonts/` แล้วเพิ่ม `@font-face` ใน `src/styles/tokens.css` ระบบใช้ font stack ที่รองรับชื่อฟอนต์เหล่านี้อยู่แล้ว

### ย้ายไป Firebase (อนาคต)
โครงสร้างออกแบบไว้ให้เปลี่ยนได้:
1. สร้าง Repository ใหม่ที่ implement interface เดียวกัน (`get`, `getAll`, `query`, `create`, `update`, `delete` ฯลฯ)
2. สลับ instance ใน `src/repositories/index.js`
3. เปลี่ยน `AuthService` ไปใช้ Firebase Authentication โดยคง session shape เดิม
4. Services/UI ไม่ต้องแก้

### เพิ่มฟิลด์หรือสถานะใหม่
- Custom form fields: เพิ่มชนิดใน `FIELD_TYPES` + `customFieldInput` ใน `registration-form.js`
- Application statuses: เพิ่มใน `APPLICATION_STATUS` และ UI ที่เกี่ยวข้อง

## การทดสอบที่ผ่าน

ทดสอบด้วยเบราว์เซอร์ Chromium ผ่าน Local Server:

- Public routes ทั้งหมด (Home, Activities, Activity Detail, Register, Announcements, Announcement Detail, Track, 404)
- สมัครรายบุคคล และ สมัครทีม (หัวหน้า + สมาชิก + ตัวสำรอง + custom fields)
- การตรวจสอบฟอร์ม, ทีมขั้นต่ำ, เลขประจำตัวซ้ำภายในทีม, การสมัครซ้ำข้ามใบสมัคร
- ติดตามใบสมัครด้วยรหัส + secret (สำเร็จ/ผิดพลาด)
- Admin login, protected route, dashboard analytics
- Admin ทุกหน้า: กิจกรรม, เกม, ใบสมัคร, รายละเอียดใบสมัคร, ประกาศ, ตั้งค่า (ทุกแท็บ), สำรองข้อมูล
- CRUD เกม, สร้างกิจกรรม + custom field + เผยแพร่, สร้างประกาศ + เผยแพร่ + ลบ
- เปลี่ยนสถานะใบสมัคร, แก้ไขข้อมูลใบสมัคร
- Export CSV และ XLSX (ตรวจสอบไฟล์และ XML)
- Backup Export JSON, Validate, Import ผ่าน UI พร้อม Preview/Confirm
- เปลี่ยนธีม และบันทึกการตั้งค่า
- Service Worker: เปิดเว็บได้ขณะเซิร์ฟเวอร์ Local ถูกหยุด (offline)

## Known Limitations

- ไม่มีระบบซิงก์คลาวด์/หลายเครื่องใน Phase นี้ (ตามข้อกำหนด Local-First)
- รายการข้อมูลขนาดใหญ่มาก (หลักพัน+) อาจเริ่มช้าลงเพราะโหลดและกรองในเบราว์เซอร์
- Excel export เป็น single sheet และไม่มี styling
- PWA icon เป็น SVG – บางเบราว์เซอร์อาจไม่แสดงตัวเลือกติดตั้ง
- ไม่ได้รวมไฟล์ฟอนต์ Thai ไว้ในโปรเจกต์ (ใช้ระบบ font stack)

---

**PPS ESPORTS** · โรงเรียนพิจิตรพิทยาคม · LOCAL-FIRST E-SPORTS PLATFORM
