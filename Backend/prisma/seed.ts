/**
 * Seed script for reference data (Req 6.2 amenities, Req 8 transit stations).
 * The DB trigger syncs `location` from latitude/longitude on insert (Req 18.7),
 * so plain Prisma creates are sufficient here.
 *
 * Run with: npx prisma db seed
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Standard amenity value list (Req 6.2 "selected from a standard value list").
const AMENITIES: { code: string; name: string }[] = [
  { code: 'pool', name: 'Swimming Pool' },
  { code: 'fitness', name: 'Fitness / Gym' },
  { code: 'parking', name: 'Parking' },
  { code: 'security_24h', name: '24h Security' },
  { code: 'cctv', name: 'CCTV' },
  { code: 'elevator', name: 'Elevator' },
  { code: 'garden', name: 'Garden' },
  { code: 'co_working', name: 'Co-working Space' },
  { code: 'sauna', name: 'Sauna' },
  { code: 'pet_friendly', name: 'Pet Friendly' },
  { code: 'ev_charger', name: 'EV Charger' },
  { code: 'shuttle', name: 'Shuttle Service' },
];

// A small representative set of BTS/MRT stations (Bangkok, WGS84).
const TRANSIT_STATIONS: {
  name: string;
  line: string;
  stationType: string;
  latitude: number;
  longitude: number;
}[] = [
  { name: 'Siam', line: 'Sukhumvit/Silom', stationType: 'BTS', latitude: 13.7456, longitude: 100.5343 },
  { name: 'Asok', line: 'Sukhumvit', stationType: 'BTS', latitude: 13.7373, longitude: 100.5601 },
  { name: 'Mo Chit', line: 'Sukhumvit', stationType: 'BTS', latitude: 13.8026, longitude: 100.5537 },
  { name: 'On Nut', line: 'Sukhumvit', stationType: 'BTS', latitude: 13.7057, longitude: 100.6015 },
  { name: 'Sala Daeng', line: 'Silom', stationType: 'BTS', latitude: 13.7286, longitude: 100.5342 },
  { name: 'Sukhumvit', line: 'Blue', stationType: 'MRT', latitude: 13.7379, longitude: 100.5602 },
  { name: 'Silom', line: 'Blue', stationType: 'MRT', latitude: 13.7290, longitude: 100.5340 },
  { name: 'Chatuchak Park', line: 'Blue', stationType: 'MRT', latitude: 13.8025, longitude: 100.5540 },
  { name: 'Phetchaburi', line: 'Blue', stationType: 'MRT', latitude: 13.7486, longitude: 100.5657 },
  { name: 'Hua Lamphong', line: 'Blue', stationType: 'MRT', latitude: 13.7378, longitude: 100.5170 },
];

async function main(): Promise<void> {
  for (const amenity of AMENITIES) {
    await prisma.amenity.upsert({
      where: { code: amenity.code },
      update: { name: amenity.name },
      create: amenity,
    });
  }
  console.log(`Seeded ${AMENITIES.length} amenities`);

  // Transit stations have no natural unique key in the schema; avoid duplicates
  // by clearing and reinserting the reference set.
  await prisma.transitStation.deleteMany({});
  await prisma.transitStation.createMany({ data: TRANSIT_STATIONS });
  console.log(`Seeded ${TRANSIT_STATIONS.length} transit stations`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
