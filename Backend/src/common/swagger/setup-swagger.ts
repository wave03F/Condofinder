import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

/** Bearer security scheme name referenced by @ApiBearerAuth('access-token'). */
export const BEARER_AUTH = 'access-token';

const EN_DESCRIPTION = [
  'REST API for a condominium marketplace: authentication, listings and',
  'moderation, deterministic text/spatial search, favorites, comparison lists',
  'with a versioned Value Score, and real-time chat.',
  '',
  '**Base URL** — every path below already includes the `/api` prefix (there is no',
  'version segment in the path). The API version is `v1`, exposed via',
  '`GET /api/system/info` and the `X-API-Version` response header.',
  '',
  '**Authentication** — obtain an access token via `POST /auth/login` (or',
  '`POST /auth/google`) and send it as `Authorization: Bearer <accessToken>`.',
  'Click **Authorize** (top right), paste the accessToken, and every "Try it out"',
  'call will include it. Access tokens live 15 minutes; use `POST /auth/refresh`',
  'to get a new pair.',
  '',
  '**Errors** — every error uses the same shape:',
  '`{ code, message, fieldErrors, requestId, timestamp }`.',
  '',
  '**Rate limits** — auth 10/min/IP, search 60/min, mutations 30/min, chat',
  '30/min; exceeding a bucket returns `429` with a `Retry-After` header.',
  '',
  '**Real-time chat** — the WebSocket namespace `ws(s)://<host>/ws/chat` is not',
  'part of this document; see the README for its events.',
  '',
  '_ภาษาไทย: กดปุ่ม “ไทย” มุมขวาบนเพื่อสลับเป็นเอกสารภาษาไทย._',
].join('\n');

const TH_DESCRIPTION = [
  'REST API สำหรับตลาดซื้อขาย/เช่าคอนโด: การยืนยันตัวตน, การจัดการและกลั่นกรองประกาศ,',
  'การค้นหาข้อความ/เชิงพื้นที่แบบกำหนดตายตัว, รายการโปรด, รายการเปรียบเทียบพร้อมคะแนน',
  'ความคุ้มค่า (Value Score) แบบมีเวอร์ชัน และแชตแบบเรียลไทม์',
  '',
  '**Base URL** — ทุกเส้นทางด้านล่างรวม prefix `/api` ไว้แล้ว (ไม่มีส่วนเวอร์ชันในเส้นทาง)',
  'เวอร์ชัน API คือ `v1` เปิดเผยผ่าน `GET /api/system/info` และ response header',
  '`X-API-Version`',
  '',
  '**การยืนยันตัวตน** — ขอ access token ผ่าน `POST /auth/login` (หรือ `POST /auth/google`)',
  'แล้วส่งเป็น `Authorization: Bearer <accessToken>` กดปุ่ม **Authorize** (มุมขวาบน) วาง',
  'accessToken แล้วทุกการกด "Try it out" จะแนบ token ให้อัตโนมัติ; access token อายุ 15 นาที',
  'ใช้ `POST /auth/refresh` เพื่อขอชุดใหม่',
  '',
  '**รูปแบบข้อผิดพลาด** — ทุก error ใช้โครงสร้างเดียวกัน:',
  '`{ code, message, fieldErrors, requestId, timestamp }`',
  '',
  '**การจำกัดอัตรา (Rate limit)** — auth 10/นาที/IP, search 60/นาที, การแก้ไขข้อมูล 30/นาที,',
  'แชต 30/นาที; หากเกินจะได้รับ `429` พร้อม header `Retry-After`',
  '',
  '**แชตเรียลไทม์** — WebSocket namespace `ws(s)://<host>/ws/chat` ไม่รวมในเอกสารนี้',
  'ดูรายละเอียด event ได้ที่ README',
  '',
  '_English: click the “EN” button at the top-right to switch to the English docs._',
].join('\n');

/** Tag list with English and Thai descriptions (name is shared). */
const TAGS: { name: string; en: string; th: string }[] = [
  {
    name: 'Auth',
    en: 'Registration, login, token lifecycle, and Google OAuth',
    th: 'สมัคร เข้าสู่ระบบ วงจรโทเคน และ Google OAuth',
  },
  {
    name: 'Users',
    en: 'Authenticated self-service (profile, password, unlink)',
    th: 'บริการตนเองของผู้ใช้ (โปรไฟล์ รหัสผ่าน ยกเลิกลิงก์)',
  },
  {
    name: 'Listings',
    en: 'Listing lifecycle and admin moderation',
    th: 'วงจรประกาศและการกลั่นกรองโดยผู้ดูแล',
  },
  {
    name: 'Images',
    en: 'Presigned Cloudflare R2 image upload/confirm',
    th: 'อัปโหลด/ยืนยันรูปภาพผ่าน Presigned URL ของ Cloudflare R2',
  },
  {
    name: 'Search',
    en: 'Text + structured listing search',
    th: 'ค้นหาประกาศด้วยข้อความและตัวกรอง',
  },
  {
    name: 'Spatial',
    en: 'Radius and nearest-transit search (PostGIS)',
    th: 'ค้นหาตามรัศมีและสถานีขนส่งที่ใกล้ที่สุด (PostGIS)',
  },
  {
    name: 'Map',
    en: 'Bounds-scoped map data with clustering',
    th: 'ข้อมูลแผนที่ตามขอบเขตพร้อมการจัดกลุ่มหมุด',
  },
  { name: 'Favorites', en: 'User-scoped favorite listings', th: 'รายการประกาศโปรดของผู้ใช้' },
  {
    name: 'Comparison',
    en: 'Comparison lists with a deterministic Value Score',
    th: 'รายการเปรียบเทียบพร้อมคะแนนความคุ้มค่าแบบกำหนดตายตัว',
  },
  {
    name: 'Chat',
    en: 'Conversation history and messaging (REST)',
    th: 'ประวัติการสนทนาและการส่งข้อความ (REST)',
  },
  {
    name: 'Admin',
    en: 'Account/listing administration and statistics',
    th: 'การจัดการบัญชี/ประกาศ และสถิติ',
  },
  {
    name: 'System',
    en: 'API version, retention policy, and scope',
    th: 'เวอร์ชัน API นโยบายเก็บข้อมูล และขอบเขต',
  },
  {
    name: 'Health',
    en: 'Readiness and database connectivity',
    th: 'ความพร้อมใช้งานและการเชื่อมต่อฐานข้อมูล',
  },
];

const bearerConfig = {
  type: 'http' as const,
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description: 'Paste the accessToken returned by /auth/login or /auth/google.',
};

/** Injected script that adds an EN | ไทย language switch button to the topbar. */
function languageSwitchJs(current: 'en' | 'th'): string {
  return `
    window.addEventListener('load', function () {
      var bar = document.createElement('div');
      bar.style.cssText = 'position:fixed;top:12px;right:16px;z-index:9999;font-family:sans-serif';
      bar.innerHTML =
        '<a href="/api/docs" style="padding:4px 10px;border:1px solid #ccc;border-radius:6px 0 0 6px;text-decoration:none;background:' +
        (${current === 'en'} ? '#4990e2;color:#fff' : '#fff;color:#333') + '">EN</a>' +
        '<a href="/api/docs/th" style="padding:4px 10px;border:1px solid #ccc;border-left:none;border-radius:0 6px 6px 0;text-decoration:none;background:' +
        (${current === 'th'} ? '#4990e2;color:#fff' : '#fff;color:#333') + '">ไทย</a>';
      document.body.appendChild(bar);
    });
  `;
}

/**
 * Builds the base (English) OpenAPI document from the code annotations.
 */
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const builder = new DocumentBuilder()
    .setTitle('Condo Finder Backend API')
    .setDescription(EN_DESCRIPTION)
    .setVersion('1.0')
    .addServer('/', 'Same-origin (paths already include the /api prefix)')
    .addBearerAuth(bearerConfig, BEARER_AUTH);

  for (const tag of TAGS) {
    builder.addTag(tag.name, tag.en);
  }

  return SwaggerModule.createDocument(app, builder.build());
}

/** Produces a Thai-localized copy of the document (info + tag descriptions). */
function localizeToThai(document: OpenAPIObject): OpenAPIObject {
  const thTags = new Map(TAGS.map((t) => [t.name, t.th]));
  return {
    ...document,
    info: {
      ...document.info,
      title: 'Condo Finder Backend API (ไทย)',
      description: TH_DESCRIPTION,
    },
    tags: (document.tags ?? []).map((t) => ({
      ...t,
      description: thTags.get(t.name) ?? t.description,
    })),
  };
}

/**
 * Mounts two Swagger UIs with a language switch:
 *   - `/api/docs`     English
 *   - `/api/docs/th`  Thai (info + tag descriptions localized)
 * Both share the same operation schemas/examples generated from the code.
 */
export function setupSwagger(app: INestApplication): { en: OpenAPIObject; th: OpenAPIObject } {
  const en = buildOpenApiDocument(app);
  const th = localizeToThai(en);

  SwaggerModule.setup('api/docs', app, en, {
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'none',
      tagsSorter: 'alpha',
      operationsSorter: 'alpha',
    },
    customSiteTitle: 'Condo Finder API Docs (EN)',
    customJsStr: languageSwitchJs('en'),
  });

  SwaggerModule.setup('api/docs/th', app, th, {
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'none',
      tagsSorter: 'alpha',
      operationsSorter: 'alpha',
    },
    customSiteTitle: 'Condo Finder API Docs (ไทย)',
    customJsStr: languageSwitchJs('th'),
  });

  return { en, th };
}
