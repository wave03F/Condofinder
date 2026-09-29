/**
 * Demo seed: creates an agent + admin account and several APPROVED listings so
 * the deployed app has browsable data (search / map / comparison / value score).
 *
 * Idempotent: uses emailLower upsert for accounts and deletes prior demo
 * listings (by the demo agent) before reinserting.
 *
 * Run with:  npx ts-node prisma/seed-demo.ts   (DATABASE_URL must be set)
 *
 * Reference data (amenities, transit stations) must already be seeded via
 * `npx prisma db seed`.
 */
import { PrismaClient, Role, AccountStatus, ListingStatus } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

// argon2id options matching PasswordService (memoryCost/timeCost/parallelism).
const ARGON_OPTS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

const AGENT_EMAIL = 'agent@demo.condofinder.app';
const ADMIN_EMAIL = 'admin@demo.condofinder.app';
const DEMO_PASSWORD = 'DemoPassword123!'; // >= 12 chars, meets policy

interface DemoListing {
  projectName: string;
  title: string;
  description: string;
  propertyType: string;
  price: number;
  areaSqm: number;
  bedrooms: number;
  bathrooms: number;
  floor: number;
  address: string;
  district: string;
  subdistrict: string;
  latitude: number;
  longitude: number;
  amenityCodes: string[];
}

// Condos near the seeded BTS/MRT stations (Bangkok, WGS84).
const LISTINGS: DemoListing[] = [
  {
    projectName: 'Siam Skyline Residences',
    title: 'Modern 1BR steps from BTS Siam',
    description:
      'Bright 1-bedroom unit in the heart of Siam. Walking distance to BTS Siam, shopping malls, and cafes. High floor with city views.',
    propertyType: 'condo',
    price: 6900000,
    areaSqm: 35.5,
    bedrooms: 1,
    bathrooms: 1,
    floor: 22,
    address: '999 Rama I Rd',
    district: 'Pathum Wan',
    subdistrict: 'Pathum Wan',
    latitude: 13.7460,
    longitude: 100.5340,
    amenityCodes: ['pool', 'fitness', 'security_24h', 'cctv', 'elevator'],
  },
  {
    projectName: 'Asok Terrace',
    title: 'Spacious 2BR near BTS Asok / MRT Sukhumvit',
    description:
      'Two-bedroom corner unit close to the Asok interchange. Great for professionals; near offices and nightlife. Fully fitted kitchen.',
    propertyType: 'condo',
    price: 11500000,
    areaSqm: 62.0,
    bedrooms: 2,
    bathrooms: 2,
    floor: 15,
    address: '120 Sukhumvit 21',
    district: 'Watthana',
    subdistrict: 'Khlong Toei Nuea',
    latitude: 13.7375,
    longitude: 100.5605,
    amenityCodes: ['pool', 'fitness', 'parking', 'security_24h', 'co_working', 'ev_charger'],
  },
  {
    projectName: 'On Nut Garden Living',
    title: 'Affordable studio near BTS On Nut',
    description:
      'Cozy studio ideal for first-time buyers or investors. Close to BTS On Nut, supermarkets, and street food. Pet friendly building.',
    propertyType: 'condo',
    price: 2650000,
    areaSqm: 26.0,
    bedrooms: 0,
    bathrooms: 1,
    floor: 8,
    address: '55 Sukhumvit 77',
    district: 'Suan Luang',
    subdistrict: 'Suan Luang',
    latitude: 13.7060,
    longitude: 100.6018,
    amenityCodes: ['fitness', 'security_24h', 'cctv', 'elevator', 'pet_friendly', 'garden'],
  },
  {
    projectName: 'Sala Daeng Signature',
    title: 'Luxury 2BR at Silom / Sala Daeng',
    description:
      'Premium two-bedroom on a high floor in the Silom business district. Walk to BTS Sala Daeng and MRT Silom. Sauna and co-working on site.',
    propertyType: 'condo',
    price: 15900000,
    areaSqm: 75.5,
    bedrooms: 2,
    bathrooms: 2,
    floor: 30,
    address: '18 Sala Daeng Rd',
    district: 'Bang Rak',
    subdistrict: 'Silom',
    latitude: 13.7288,
    longitude: 100.5345,
    amenityCodes: ['pool', 'fitness', 'parking', 'security_24h', 'cctv', 'sauna', 'co_working', 'shuttle'],
  },
  {
    projectName: 'Mo Chit Park View',
    title: '1BR overlooking Chatuchak Park',
    description:
      'One-bedroom with green views near BTS Mo Chit and MRT Chatuchak Park. Weekend market and park at your doorstep.',
    propertyType: 'condo',
    price: 4300000,
    areaSqm: 33.0,
    bedrooms: 1,
    bathrooms: 1,
    floor: 12,
    address: '5 Phahonyothin Rd',
    district: 'Chatuchak',
    subdistrict: 'Chatuchak',
    latitude: 13.8028,
    longitude: 100.5540,
    amenityCodes: ['pool', 'fitness', 'parking', 'security_24h', 'garden', 'ev_charger'],
  },
  {
    projectName: 'Phetchaburi Loft',
    title: 'Loft-style 1BR near MRT Phetchaburi',
    description:
      'Industrial loft-style unit with high ceilings near MRT Phetchaburi and the airport link. Close to the expressway.',
    propertyType: 'condo',
    price: 5200000,
    areaSqm: 40.0,
    bedrooms: 1,
    bathrooms: 1,
    floor: 18,
    address: '77 Phetchaburi Rd',
    district: 'Ratchathewi',
    subdistrict: 'Makkasan',
    latitude: 13.7488,
    longitude: 100.5660,
    amenityCodes: ['fitness', 'security_24h', 'cctv', 'elevator', 'co_working'],
  },
];

async function upsertAccount(email: string, role: Role, passwordHash: string): Promise<string> {
  const emailLower = email.toLowerCase();
  const account = await prisma.account.upsert({
    where: { emailLower },
    update: { role, status: AccountStatus.ACTIVE, passwordHash },
    create: { email, emailLower, role, status: AccountStatus.ACTIVE, passwordHash },
  });
  return account.id;
}

async function main(): Promise<void> {
  const passwordHash = await argon2.hash(DEMO_PASSWORD, ARGON_OPTS);

  const agentId = await upsertAccount(AGENT_EMAIL, Role.AGENT, passwordHash);
  const adminId = await upsertAccount(ADMIN_EMAIL, Role.ADMIN, passwordHash);
  console.log(`Agent account: ${AGENT_EMAIL} (id=${agentId})`);
  console.log(`Admin account: ${ADMIN_EMAIL} (id=${adminId})`);

  // Map amenity codes -> ids.
  const amenities = await prisma.amenity.findMany();
  const amenityIdByCode = new Map(amenities.map((a) => [a.code, a.id]));
  if (amenityIdByCode.size === 0) {
    throw new Error('No amenities found. Run `npx prisma db seed` first.');
  }

  // Clean prior demo listings (by the demo agent) for idempotency.
  const deleted = await prisma.listing.deleteMany({ where: { agentId } });
  if (deleted.count > 0) {
    console.log(`Removed ${deleted.count} previous demo listing(s)`);
  }

  const now = new Date();
  let created = 0;
  for (const l of LISTINGS) {
    const pricePerSqm = Math.round((l.price / l.areaSqm) * 100) / 100;
    const amenityIds = l.amenityCodes
      .map((c) => amenityIdByCode.get(c))
      .filter((id): id is string => Boolean(id));

    await prisma.listing.create({
      data: {
        agentId,
        projectName: l.projectName,
        title: l.title,
        description: l.description,
        propertyType: l.propertyType,
        price: l.price,
        areaSqm: l.areaSqm,
        pricePerSqm,
        bedrooms: l.bedrooms,
        bathrooms: l.bathrooms,
        floor: l.floor,
        address: l.address,
        district: l.district,
        subdistrict: l.subdistrict,
        latitude: l.latitude,
        longitude: l.longitude,
        status: ListingStatus.APPROVED,
        approvedById: adminId,
        approvedAt: now,
        amenities: {
          create: amenityIds.map((amenityId) => ({ amenityId })),
        },
      },
    });
    created += 1;
  }
  console.log(`Seeded ${created} APPROVED demo listings`);
  console.log(`\nDemo login — email: ${AGENT_EMAIL} / ${ADMIN_EMAIL}\npassword: ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
