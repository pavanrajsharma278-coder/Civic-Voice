import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import {
  PrismaClient,
  type ComplaintCategorySlug,
  type ComplaintStatus,
  type MediaStage,
  type UserRole,
} from "@prisma/client";
import { BENGALURU_AREAS, BENGALURU_CENTER, COMPLAINT_CATEGORIES } from "../src/lib/constants";
import { calculateCommunityVoiceIndex } from "../src/server/services/cvi";

const prisma = new PrismaClient();

function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

// Generates a valid minimal 1x1 colored PNG buffer for demo evidence files
function createColoredPng(r: number, g: number, b: number): Buffer {
  // Minimal valid PNG with 32x20 solid color via uncompressed zlib IDAT
  const width = 64;
  const height = 40;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  function crc32(buf: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function chunk(type: string, data: Buffer): Buffer {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, "ascii");
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rawRows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    row[0] = 0;
    for (let x = 0; x < width; x++) {
      const shade = ((x + y) % 16 < 8 ? 0 : 12);
      row[1 + x * 3] = Math.min(255, r + shade);
      row[2 + x * 3] = Math.min(255, g + shade);
      row[3 + x * 3] = Math.min(255, b + shade);
    }
    rawRows.push(row);
  }

  const zlib = require("node:zlib") as typeof import("node:zlib");
  const compressed = zlib.deflateSync(Buffer.concat(rawRows));

  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function ensureDemoAssets() {
  const demoDir = path.resolve(process.cwd(), "storage", "demo");
  await fs.mkdir(demoDir, { recursive: true });
  const assets = [
    { name: "demo-evidence-amber.png", rgb: [217, 119, 6] },
    { name: "demo-evidence-crimson.png", rgb: [220, 38, 38] },
    { name: "demo-before-site.png", rgb: [100, 116, 139] },
    { name: "demo-after-resolved.png", rgb: [16, 185, 129] },
  ];
  for (const a of assets) {
    await fs.writeFile(
      path.join(demoDir, a.name),
      createColoredPng(a.rgb[0], a.rgb[1], a.rgb[2])
    );
  }
}

async function main() {
  console.log("[Seed] Starting Civic Voice Bengaluru seed...");
  await ensureDemoAssets();

  const existing = await prisma.complaint.count({ where: { isDemo: true } });
  if (existing >= 20) {
    console.log("[Seed] Demo dataset already present, skipping duplicate seed.");
    return;
  }
  if (existing > 0) {
    await prisma.complaint.deleteMany({ where: { isDemo: true } });
  }

  const city = await prisma.city.upsert({
    where: { slug: "bengaluru" },
    update: {},
    create: {
      slug: "bengaluru",
      name: "Bengaluru",
      state: "Karnataka",
      country: "India",
      centerLat: BENGALURU_CENTER.lat,
      centerLng: BENGALURU_CENTER.lng,
      defaultZoom: BENGALURU_CENTER.zoom,
    },
  });

  // 1. Seed all 17 categories & SLA policies
  const categoryMap = new Map<string, { id: string; severityWeight: number; defaultDepartmentCode: string }>();
  for (const cat of COMPLAINT_CATEGORIES) {
    const saved = await prisma.category.upsert({
      where: { slug: cat.slug as ComplaintCategorySlug },
      update: {
        name: cat.name,
        description: cat.description,
        subcategories: [...cat.subcategories],
        iconName: cat.iconName,
        severityWeight: cat.severityWeight,
        defaultDepartmentCode: cat.defaultDepartmentCode,
      },
      create: {
        slug: cat.slug as ComplaintCategorySlug,
        name: cat.name,
        description: cat.description,
        subcategories: [...cat.subcategories],
        iconName: cat.iconName,
        severityWeight: cat.severityWeight,
        defaultDepartmentCode: cat.defaultDepartmentCode,
      },
    });
    categoryMap.set(cat.slug, saved);

    await prisma.sLAPolicy.upsert({
      where: { cityId_categoryId: { cityId: city.id, categoryId: saved.id } },
      update: {},
      create: {
        cityId: city.id,
        categoryId: saved.id,
        acknowledgementHours: cat.sla.ack,
        inspectionHours: cat.sla.inspect,
        resolutionHours: cat.sla.resolve,
        isIndicative: true,
      },
    });
  }

  // 2. Seed 10 Bengaluru wards/areas
  const wardMap = new Map<string, { id: string; wardNumber: number; name: string; lat: number; lng: number }>();
  for (const area of BENGALURU_AREAS) {
    const w = await prisma.ward.upsert({
      where: { cityId_wardNumber: { cityId: city.id, wardNumber: area.wardNumber } },
      update: {},
      create: {
        cityId: city.id,
        wardNumber: area.wardNumber,
        name: area.name,
        zone: area.zone,
        centerLat: area.lat,
        centerLng: area.lng,
        mlaName: area.mlaName,
        mlaParty: area.mlaParty,
        mlaContact: area.mlaContact,
        verificationStatus: "DEMO_SAMPLE",
        isDemo: true,
      },
    });
    wardMap.set(area.name, { id: w.id, wardNumber: w.wardNumber, name: w.name, lat: w.centerLat, lng: w.centerLng });
  }

  // 3. Seed Municipal Departments
  const deptDefs = [
    { code: "SWM", name: "Solid Waste Management", desc: "Collection, blackspot clearance, street sweeping & waste processing." },
    { code: "ROADS", name: "Road Infrastructure", desc: "Pothole repairs, road resurfacing, medians & arterial corridors." },
    { code: "ELECTRICAL", name: "Electrical & Traffic Lighting", desc: "Streetlights, LED poles, and traffic signal maintenance." },
    { code: "WATER", name: "Water Supply & Quality", desc: "Potable water pipelines, pressure management & contamination testing." },
    { code: "DRAINAGE", name: "Sewerage & Storm Water Drainage", desc: "Stormwater drains, flood mitigation & underground sewage lines." },
    { code: "HEALTH", name: "Public Health & Sanitation", desc: "Public hospitals, clinics, sanitation & public conveniences." },
    { code: "INFRA", name: "Urban Infrastructure & Civic Assets", desc: "Footpaths, parks, lake fences, walls, and public infrastructure." },
  ];

  const deptMap = new Map<string, string>();
  for (const d of deptDefs) {
    const saved = await prisma.department.upsert({
      where: { cityId_code: { cityId: city.id, code: d.code } },
      update: {},
      create: {
        cityId: city.id,
        code: d.code,
        name: d.name,
        description: d.desc,
        officialEmail: `${d.code.toLowerCase()}.demo@civicvoice.local`,
        officialPhone: "Unverified / Demo Placeholder",
        verificationStatus: "DEMO_SAMPLE",
        isDemo: true,
      },
    });
    deptMap.set(d.code, saved.id);
  }

  // 4. Routing Rules (city + category -> department)
  for (const cat of COMPLAINT_CATEGORIES) {
    const catRec = categoryMap.get(cat.slug)!;
    const deptId = deptMap.get(cat.defaultDepartmentCode)!;
    const existingRule = await prisma.routingRule.findFirst({
      where: { cityId: city.id, categoryId: catRec.id, wardId: null },
    });
    if (!existingRule) {
      await prisma.routingRule.create({
        data: {
          cityId: city.id,
          categoryId: catRec.id,
          departmentId: deptId,
          priority: 100,
          autoDispatchChannel: "DEV_SANDBOX",
        },
      });
    }
  }

  // 5. Seed Demo Users across all 5 roles
  const demoPwHash = hashPasswordSync("CivicVoice@2026!");

  async function upsertUser(data: {
    email: string;
    phone: string;
    fullName: string;
    displayName: string;
    role: UserRole;
  }) {
    const user = await prisma.user.upsert({
      where: { email: data.email },
      update: {},
      create: {
        email: data.email,
        phone: data.phone,
        fullName: data.fullName,
        displayName: data.displayName,
        passwordHash: demoPwHash,
        role: data.role,
        cityId: city.id,
        isDemo: true,
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
      },
    });
    await prisma.notificationPreference.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id },
    });
    return user;
  }

  const adminUser = await upsertUser({
    email: "admin@civicvoice.local",
    phone: "+919000000001",
    fullName: "Platform Administrator (Demo)",
    displayName: "Platform Admin",
    role: "PLATFORM_ADMIN",
  });

  const deptAdminUser = await upsertUser({
    email: "dept.roads@civicvoice.local",
    phone: "+919000000002",
    fullName: "Department Coordinator Roads (Demo)",
    displayName: "Dept Admin (Roads)",
    role: "DEPARTMENT_ADMIN",
  });

  const officerSouthUser = await upsertUser({
    email: "officer.south@civicvoice.local",
    phone: "+919000000003",
    fullName: "Sample Ward Engineer — South (Demo)",
    displayName: "Officer South (Demo)",
    role: "OFFICER",
  });

  const officerEastUser = await upsertUser({
    email: "officer.east@civicvoice.local",
    phone: "+919000000004",
    fullName: "Sample Ward Engineer — East (Demo)",
    displayName: "Officer East (Demo)",
    role: "OFFICER",
  });

  const officerSwmUser = await upsertUser({
    email: "officer.swm@civicvoice.local",
    phone: "+919000000005",
    fullName: "Sample Sanitation Inspector (Demo)",
    displayName: "Officer SWM (Demo)",
    role: "OFFICER",
  });

  const contractor1User = await upsertUser({
    email: "contractor.infra@civicvoice.local",
    phone: "+919000000006",
    fullName: "Sample Infra Works Partner (Demo)",
    displayName: "Deccan Civic Works (Demo)",
    role: "CONTRACTOR",
  });

  const contractor2User = await upsertUser({
    email: "contractor.elec@civicvoice.local",
    phone: "+919000000007",
    fullName: "Sample Lighting Maintenance Partner (Demo)",
    displayName: "Namma Grid Care (Demo)",
    role: "CONTRACTOR",
  });

  const citizenUsers = await Promise.all([
    upsertUser({
      email: "citizen@civicvoice.local",
      phone: "+919880000001",
      fullName: "Ananya Rao (Demo Citizen)",
      displayName: "Ananya R.",
      role: "CITIZEN",
    }),
    upsertUser({
      email: "karthik.demo@civicvoice.local",
      phone: "+919880000002",
      fullName: "Karthik Gowda (Demo Citizen)",
      displayName: "Karthik G.",
      role: "CITIZEN",
    }),
    upsertUser({
      email: "meera.demo@civicvoice.local",
      phone: "+919880000003",
      fullName: "Meera Nair (Demo Citizen)",
      displayName: "Meera N.",
      role: "CITIZEN",
    }),
    upsertUser({
      email: "arjun.demo@civicvoice.local",
      phone: "+919880000004",
      fullName: "Arjun Shetty (Demo Citizen)",
      displayName: "Arjun S.",
      role: "CITIZEN",
    }),
  ]);

  // Officer & Contractor Profiles
  await prisma.officerProfile.upsert({
    where: { userId: deptAdminUser.id },
    update: {},
    create: {
      userId: deptAdminUser.id,
      departmentId: deptMap.get("ROADS")!,
      designation: "Chief Zone Coordinator (Demo Sample)",
      employeeCode: "DEMO-ROADS-00",
      officialEmail: "dept.roads@civicvoice.local",
      verificationStatus: "DEMO_SAMPLE",
      isDemo: true,
    },
  });

  const offSouth = await prisma.officerProfile.upsert({
    where: { userId: officerSouthUser.id },
    update: {},
    create: {
      userId: officerSouthUser.id,
      departmentId: deptMap.get("ROADS")!,
      wardId: wardMap.get("Jayanagar")!.id,
      designation: "Assistant Executive Engineer (Demo Sample)",
      employeeCode: "DEMO-ENG-170",
      officialEmail: "officer.south@civicvoice.local",
      verificationStatus: "DEMO_SAMPLE",
      isDemo: true,
    },
  });

  const offEast = await prisma.officerProfile.upsert({
    where: { userId: officerEastUser.id },
    update: {},
    create: {
      userId: officerEastUser.id,
      departmentId: deptMap.get("ELECTRICAL")!,
      wardId: wardMap.get("Indiranagar")!.id,
      designation: "Ward Electrical Officer (Demo Sample)",
      employeeCode: "DEMO-ELEC-080",
      officialEmail: "officer.east@civicvoice.local",
      verificationStatus: "DEMO_SAMPLE",
      isDemo: true,
    },
  });

  const offSwm = await prisma.officerProfile.upsert({
    where: { userId: officerSwmUser.id },
    update: {},
    create: {
      userId: officerSwmUser.id,
      departmentId: deptMap.get("SWM")!,
      wardId: wardMap.get("Jayanagar")!.id,
      designation: "Junior Health & SWM Inspector (Demo Sample)",
      employeeCode: "DEMO-SWM-170",
      officialEmail: "officer.swm@civicvoice.local",
      verificationStatus: "DEMO_SAMPLE",
      isDemo: true,
    },
  });

  const contractorInfra = await prisma.contractorProfile.upsert({
    where: { userId: contractor1User.id },
    update: {},
    create: {
      userId: contractor1User.id,
      companyName: "Sample Urban Road Works Pvt Ltd (Demo)",
      registrationNo: "DEMO-REG-2026-01",
      contactPerson: "Site Supervisor (Demo)",
      officialEmail: "contractor.infra@civicvoice.local",
      specialties: ["POTHOLE", "ROAD_DAMAGE", "FOOTPATH", "DRAINAGE"],
      verificationStatus: "DEMO_SAMPLE",
      isDemo: true,
    },
  });

  const contractorElec = await prisma.contractorProfile.upsert({
    where: { userId: contractor2User.id },
    update: {},
    create: {
      userId: contractor2User.id,
      companyName: "Sample City Lighting Maintenance Co (Demo)",
      registrationNo: "DEMO-REG-2026-02",
      contactPerson: "Electrical Lead (Demo)",
      officialEmail: "contractor.elec@civicvoice.local",
      specialties: ["BROKEN_STREETLIGHT", "TRAFFIC_SIGNAL"],
      verificationStatus: "DEMO_SAMPLE",
      isDemo: true,
    },
  });

  const projectRoads =
    (await prisma.infrastructureProject.findFirst({
      where: { cityId: city.id, isDemo: true },
    })) ??
    (await prisma.infrastructureProject.create({
      data: {
        cityId: city.id,
        wardId: wardMap.get("Jayanagar")!.id,
        departmentId: deptMap.get("ROADS")!,
        contractorId: contractorInfra.id,
        title: "South Bengaluru Pothole & Footpath Resilience Package (Demo Project)",
        description: "Illustrative demonstration maintenance work package for road patching and pedestrian slabs.",
        budgetLabel: "Demo Illustrative Budget",
        status: "ACTIVE",
        verificationStatus: "DEMO_SAMPLE",
        isDemo: true,
      },
    }));

  // 6. Seed 24 realistic Bengaluru complaints across all 10 areas & 11 lifecycle statuses
  const complaintSpecs: Array<{
    area: string;
    latOffset: number;
    lngOffset: number;
    category: ComplaintCategorySlug;
    sub: string;
    title: string;
    desc: string;
    landmark: string;
    status: ComplaintStatus;
    hoursAgo: number;
    supporters: number;
    overdue: boolean;
    officerId?: string;
    contractorId?: string;
    clusterIndex?: number;
  }> = [
    {
      area: "Jayanagar",
      latOffset: 0.0018,
      lngOffset: -0.0014,
      category: "GARBAGE_DISPOSAL",
      sub: "Blackspot Dumping",
      title: "Recurring uncollected garbage blackspot near Jayanagar 4th Block Market",
      desc: "Mixed household and commercial waste has been piling up along the corner beside the bus bay for 4 days, creating strong odor and blocking pedestrian movement.",
      landmark: "Near Jayanagar 4th Block Shopping Complex",
      status: "INVESTIGATION_STARTED",
      hoursAgo: 58,
      supporters: 28,
      overdue: true,
      officerId: offSwm.id,
    },
    {
      area: "Jayanagar",
      latOffset: 0.0024,
      lngOffset: -0.0009,
      category: "GARBAGE_DISPOSAL",
      sub: "Overflowing Bin",
      title: "Overflowing community waste containers at 11th Main Jayanagar",
      desc: "Secondary collection bins have not been cleared since Tuesday morning, causing stray dogs to scatter waste onto the carriageway.",
      landmark: "11th Main Road, 4th Block Jayanagar",
      status: "DEPARTMENT_ACKNOWLEDGED",
      hoursAgo: 26,
      supporters: 14,
      overdue: false,
      officerId: offSwm.id,
      clusterIndex: 0,
    },
    {
      area: "Koramangala",
      latOffset: 0.0011,
      lngOffset: 0.0022,
      category: "POTHOLE",
      sub: "Deep Pothole",
      title: "Hazardous cluster of deep potholes at Koramangala 80 Feet Road junction",
      desc: "Three deep water-filled potholes near the signal are forcing two-wheelers to swerve abruptly during evening peak hours.",
      landmark: "Near Sony World Junction, Koramangala",
      status: "ACTION_INITIATED",
      hoursAgo: 84,
      supporters: 42,
      overdue: true,
      officerId: offSouth.id,
      contractorId: contractorInfra.id,
    },
    {
      area: "Indiranagar",
      latOffset: -0.0012,
      lngOffset: 0.0019,
      category: "BROKEN_STREETLIGHT",
      sub: "Dark Stretch",
      title: "Seven consecutive streetlights non-functional on Indiranagar 12th Main",
      desc: "The entire stretch from 100 Feet Road intersection toward HAL 2nd Stage park is completely dark after 6:30 PM, affecting evening commuters.",
      landmark: "12th Main Road, Indiranagar",
      status: "OFFICER_ASSIGNED",
      hoursAgo: 44,
      supporters: 19,
      overdue: false,
      officerId: offEast.id,
      contractorId: contractorElec.id,
    },
    {
      area: "Whitefield",
      latOffset: 0.0021,
      lngOffset: -0.0025,
      category: "DRAINAGE",
      sub: "Blocked Stormwater Drain",
      title: "Clogged stormwater drain causing waterlogging near ITPL Main Road",
      desc: "Silt and plastic debris have choked the storm drain inlet, causing ankle-deep water stagnation across two lanes after brief rain.",
      landmark: "Opposite Hope Farm Signal, Whitefield",
      status: "DEPARTMENT_DELIVERY_CONFIRMED",
      hoursAgo: 32,
      supporters: 24,
      overdue: false,
    },
    {
      area: "Rajajinagar",
      latOffset: -0.0015,
      lngOffset: 0.0016,
      category: "FOOTPATH",
      sub: "Broken Paving Slabs",
      title: "Collapsed pedestrian footpath slabs above utility trench in Rajajinagar",
      desc: "Several concrete footpath slabs have caved in leaving an exposed 2-foot drop right beside a busy school bus stop.",
      landmark: "Dr Rajkumar Road, 2nd Block Rajajinagar",
      status: "CITIZEN_VERIFICATION",
      hoursAgo: 112,
      supporters: 16,
      overdue: false,
      officerId: offSouth.id,
      contractorId: contractorInfra.id,
    },
    {
      area: "Malleshwaram",
      latOffset: 0.0014,
      lngOffset: 0.0012,
      category: "WATER_SUPPLY",
      sub: "Pipeline Leakage",
      title: "Continuous clean water main leak wasting thousands of liters on 8th Cross",
      desc: "A pressurized distribution valve joint has been leaking continuously onto the road surface for over 36 hours.",
      landmark: "8th Cross Market Lane, Malleshwaram",
      status: "CLOSED",
      hoursAgo: 160,
      supporters: 21,
      overdue: false,
      officerId: offSouth.id,
      contractorId: contractorInfra.id,
    },
    {
      area: "Banashankari",
      latOffset: -0.0019,
      lngOffset: -0.0011,
      category: "SEWAGE",
      sub: "Overflowing Manhole",
      title: "Raw sewage overflowing from cracked manhole in Banashankari 3rd Stage",
      desc: "Manhole cover is dislodged and sewage is flowing onto the residential cross road, posing a severe public health risk.",
      landmark: "Near Katriguppe Water Tank Road",
      status: "ROUTING_INITIATED",
      hoursAgo: 28,
      supporters: 31,
      overdue: true,
    },
    {
      area: "Vijayanagar",
      latOffset: 0.0009,
      lngOffset: -0.0021,
      category: "TRAFFIC_SIGNAL",
      sub: "Timing Malfunction",
      title: "Pedestrian crossing signal stuck on red at Vijayanagar Metro junction",
      desc: "Pedestrian signal indicator does not cycle to green even after pressing the request button, forcing seniors to cross mid-traffic.",
      landmark: "Chord Road, Vijayanagar Metro Station",
      status: "DEPARTMENT_ACKNOWLEDGED",
      hoursAgo: 19,
      supporters: 12,
      overdue: false,
      officerId: offEast.id,
    },
    {
      area: "Electronic City",
      latOffset: 0.0022,
      lngOffset: 0.0015,
      category: "ROAD_DAMAGE",
      sub: "Unfinished Road Cut",
      title: "Unrestored utility trench cutting across Electronic City Phase 1 link road",
      desc: "Excavation completed two weeks ago has not been backfilled with asphalt, leaving loose gravel and a sharp step across the road.",
      landmark: "Neeladri Road Junction, Electronic City",
      status: "SUBMITTED",
      hoursAgo: 74,
      supporters: 27,
      overdue: true,
    },
    {
      area: "Hebbal",
      latOffset: -0.0014,
      lngOffset: 0.002,
      category: "WATER_CONTAMINATION",
      sub: "Turbid / Muddy Water",
      title: "Foul-smelling muddy water reported from municipal taps in Hebbal Kempapura",
      desc: "Residents across two cross streets received brownish water with a sewage odor during morning supply hours.",
      landmark: "Kempapura Main Road, Hebbal",
      status: "INVESTIGATION_STARTED",
      hoursAgo: 20,
      supporters: 35,
      overdue: false,
      officerId: offSouth.id,
    },
    {
      area: "Koramangala",
      latOffset: 0.0015,
      lngOffset: 0.0026,
      category: "POTHOLE",
      sub: "Waterlogged Pothole",
      title: "Expanding pothole near Koramangala 4th Block BDA Complex",
      desc: "Heavy bus traffic has widened a pothole right at the turn into 4th Block, causing frequent bumper scrapes.",
      landmark: "4th Block BDA Complex Entrance",
      status: "RECEIVED_BY_CIVIC_VOICE",
      hoursAgo: 10,
      supporters: 9,
      overdue: false,
      clusterIndex: 2,
    },
    {
      area: "Indiranagar",
      latOffset: -0.002,
      lngOffset: -0.0013,
      category: "PUBLIC_TOILET",
      sub: "No Water / Lighting",
      title: "Public convenience near CMH Road lacks water supply and interior lighting",
      desc: "The public toilet facility near CMH Road bus stop remains locked after dusk due to non-functional plumbing and lighting.",
      landmark: "CMH Road Bus Shelter, Indiranagar",
      status: "RESOLUTION_SUBMITTED",
      hoursAgo: 92,
      supporters: 11,
      overdue: false,
      officerId: offSwm.id,
      contractorId: contractorInfra.id,
    },
    {
      area: "Whitefield",
      latOffset: -0.0018,
      lngOffset: 0.0024,
      category: "BROKEN_FENCE",
      sub: "Lake Perimeter Fence",
      title: "Damaged perimeter safety fence along Kundalahalli Lake walkway",
      desc: "A 15-meter section of steel fencing near the southern walkway has rusted and collapsed toward the water edge.",
      landmark: "Kundalahalli Lake Jogging Track",
      status: "CLOSED",
      hoursAgo: 210,
      supporters: 18,
      overdue: false,
      officerId: offSouth.id,
      contractorId: contractorInfra.id,
    },
    {
      area: "Malleshwaram",
      latOffset: -0.0011,
      lngOffset: -0.0018,
      category: "DAMAGED_WALL",
      sub: "Park Boundary Collapse",
      title: "Cracked masonry boundary wall leaning toward footpath near Sankey Tank",
      desc: "Tree roots and rain seepage have caused a 10-foot section of the boundary wall to tilt outward dangerously.",
      landmark: "Sankey Tank Road, Malleshwaram",
      status: "OFFICER_ASSIGNED",
      hoursAgo: 64,
      supporters: 15,
      overdue: false,
      officerId: offSouth.id,
    },
    {
      area: "Banashankari",
      latOffset: 0.0016,
      lngOffset: 0.0014,
      category: "ROAD_CLEANLINESS",
      sub: "Silt Accumulation",
      title: "Heavy construction silt and dust accumulation along Outer Ring Road edge",
      desc: "Dry silt along the kerb turns slippery when wet and creates heavy dust clouds for cyclists and pedestrians.",
      landmark: "Banashankari BDA Complex Bus Stand",
      status: "CLOSED",
      hoursAgo: 140,
      supporters: 8,
      overdue: false,
      officerId: offSwm.id,
    },
    {
      area: "Hebbal",
      latOffset: 0.002,
      lngOffset: -0.0016,
      category: "PUBLIC_HOSPITAL",
      sub: "Drinking Water & Toilets",
      title: "Outpatient waiting shelter and drinking water dispenser need urgent repair",
      desc: "RO drinking water unit at the primary health centre courtyard has been out of order for a week.",
      landmark: "Hebbal Primary Health Centre",
      status: "DEPARTMENT_ACKNOWLEDGED",
      hoursAgo: 30,
      supporters: 22,
      overdue: false,
      officerId: offSwm.id,
    },
    {
      area: "Electronic City",
      latOffset: -0.0015,
      lngOffset: -0.002,
      category: "PUBLIC_INFRASTRUCTURE",
      sub: "Bus Shelter Damage",
      title: "Broken roof sheet and missing seating bench at Phase 2 bus shelter",
      desc: "Commuters have no shelter from rain or midday sun after the corrugated roof panel came loose.",
      landmark: "Electronic City Phase 2 Bus Stop",
      status: "ACTION_INITIATED",
      hoursAgo: 88,
      supporters: 17,
      overdue: false,
      officerId: offSouth.id,
      contractorId: contractorInfra.id,
    },
    {
      area: "Vijayanagar",
      latOffset: -0.0012,
      lngOffset: 0.0015,
      category: "OTHER",
      sub: "Fallen Tree Branch",
      title: "Large overhanging dry tree branch blocking visibility of street signage",
      desc: "A split eucalyptus branch is resting on overhead utility cables near the residential park corner.",
      landmark: "RPC Layout Park Corner, Vijayanagar",
      status: "RESOLUTION_SUBMITTED",
      hoursAgo: 46,
      supporters: 9,
      overdue: false,
      officerId: offEast.id,
    },
    {
      area: "Rajajinagar",
      latOffset: 0.0017,
      lngOffset: -0.0012,
      category: "GARBAGE_DISPOSAL",
      sub: "Construction Debris",
      title: "Illegal dumping of construction rubble beside Rajajinagar 4th Block park",
      desc: "Two tractor loads of broken concrete rubble were dumped overnight blocking the storm drain grate.",
      landmark: "10th Main, 4th Block Rajajinagar",
      status: "ROUTING_INITIATED",
      hoursAgo: 52,
      supporters: 13,
      overdue: true,
    },
  ];

  const createdIds: string[] = [];

  for (let i = 0; i < complaintSpecs.length; i++) {
    const spec = complaintSpecs[i];
    const ward = wardMap.get(spec.area)!;
    const cat = categoryMap.get(spec.category)!;
    const deptId = deptMap.get(cat.defaultDepartmentCode)!;
    const reporter = citizenUsers[i % citizenUsers.length];
    const createdAt = new Date(Date.now() - spec.hoursAgo * 3600 * 1000);
    const code = `CV-BLR-2026-${String(i + 1).padStart(6, "0")}`;

    const ackDue = new Date(createdAt.getTime() + 24 * 3600 * 1000);
    const inspDue = new Date(createdAt.getTime() + 48 * 3600 * 1000);
    const resDue = new Date(createdAt.getTime() + 96 * 3600 * 1000);
    const isAck = [
      "DEPARTMENT_ACKNOWLEDGED",
      "OFFICER_ASSIGNED",
      "INVESTIGATION_STARTED",
      "ACTION_INITIATED",
      "RESOLUTION_SUBMITTED",
      "CITIZEN_VERIFICATION",
      "CLOSED",
    ].includes(spec.status);
    const isClosed = spec.status === "CLOSED";

    const cvi = calculateCommunityVoiceIndex({
      supportCount: spec.supporters,
      similarCount: spec.clusterIndex !== undefined ? 1 : 0,
      distinctWardsOrCells: 1,
      ageHours: spec.hoursAgo,
      overdueHours: spec.overdue ? 24 : 0,
      severityWeight: cat.severityWeight,
      isAcknowledged: isAck,
      isClosed,
    });

    const clusterTarget =
      spec.clusterIndex !== undefined ? createdIds[spec.clusterIndex] : undefined;

    const complaint = await prisma.complaint.create({
      data: {
        complaintCode: code,
        cityId: city.id,
        reporterId: reporter.id,
        categoryId: cat.id,
        subcategory: spec.sub,
        title: spec.title,
        description: spec.desc,
        latitude: Number((ward.lat + spec.latOffset).toFixed(6)),
        longitude: Number((ward.lng + spec.lngOffset).toFixed(6)),
        addressText: `${spec.landmark}, ${spec.area}, Bengaluru`,
        areaName: spec.area,
        landmark: spec.landmark,
        wardId: ward.id,
        status: spec.status,
        departmentId: deptId,
        assignedOfficerId: spec.officerId ?? null,
        assignedContractorId: spec.contractorId ?? null,
        projectId:
          spec.contractorId === contractorInfra.id ? projectRoads.id : null,
        linkedClusterId: clusterTarget ?? null,
        supportCount: spec.supporters,
        commentCount: 2,
        similarCount: spec.clusterIndex !== undefined ? 1 : 0,
        voiceIndexScore: cvi.score,
        escalationLevel: cvi.escalationLevel,
        acknowledgementDueAt: ackDue,
        inspectionDueAt: inspDue,
        resolutionDueAt: resDue,
        acknowledgedAt: isAck ? new Date(createdAt.getTime() + 6 * 3600 * 1000) : null,
        resolvedAt:
          ["RESOLUTION_SUBMITTED", "CITIZEN_VERIFICATION", "CLOSED"].includes(spec.status)
            ? new Date(createdAt.getTime() + 60 * 3600 * 1000)
            : null,
        closedAt: isClosed ? new Date(createdAt.getTime() + 72 * 3600 * 1000) : null,
        isOverdue: spec.overdue,
        isDemo: true,
        createdAt,
      },
    });

    createdIds.push(complaint.id);

    if (clusterTarget) {
      await prisma.complaint.update({
        where: { id: clusterTarget },
        data: { similarCount: { increment: 1 } },
      });
    }

    // Add Media (unique storageKey per media record)
    const demoDir = path.resolve(process.cwd(), "storage", "demo");
    const siteKey = `${code}-site.png`;
    await fs.copyFile(
      path.join(demoDir, spec.overdue ? "demo-evidence-crimson.png" : "demo-evidence-amber.png"),
      path.join(demoDir, siteKey)
    );

    const mediaStage: MediaStage = isClosed ? "RESOLUTION" : "EVIDENCE";
    await prisma.complaintMedia.create({
      data: {
        complaintId: complaint.id,
        uploadedById: reporter.id,
        stage: "EVIDENCE",
        mimeType: "image/png",
        fileSizeBytes: 1024,
        storageKey: siteKey,
        originalFilename: `${code}-site.png`,
      },
    });

    if (["RESOLUTION_SUBMITTED", "CITIZEN_VERIFICATION", "CLOSED"].includes(spec.status)) {
      const beforeKey = `${code}-before.png`;
      const afterKey = `${code}-after.png`;
      await fs.copyFile(path.join(demoDir, "demo-before-site.png"), path.join(demoDir, beforeKey));
      await fs.copyFile(path.join(demoDir, "demo-after-resolved.png"), path.join(demoDir, afterKey));

      await prisma.complaintMedia.createMany({
        data: [
          {
            complaintId: complaint.id,
            uploadedById: contractor1User.id,
            stage: "ACTION_BEFORE",
            mimeType: "image/png",
            fileSizeBytes: 1024,
            storageKey: beforeKey,
            originalFilename: `${code}-before.png`,
          },
          {
            complaintId: complaint.id,
            uploadedById: contractor1User.id,
            stage: mediaStage === "RESOLUTION" ? "RESOLUTION" : "ACTION_AFTER",
            mimeType: "image/png",
            fileSizeBytes: 1024,
            storageKey: afterKey,
            originalFilename: `${code}-after.png`,
          },
        ],
      });
    }

    // Status History trail
    const trail: ComplaintStatus[] = [
      "SUBMITTED",
      "RECEIVED_BY_CIVIC_VOICE",
      "ROUTING_INITIATED",
    ];
    if (spec.status !== "SUBMITTED" && spec.status !== "RECEIVED_BY_CIVIC_VOICE" && spec.status !== "ROUTING_INITIATED") {
      trail.push("DEPARTMENT_DELIVERY_CONFIRMED");
    }
    const ordered: ComplaintStatus[] = [
      "DEPARTMENT_ACKNOWLEDGED",
      "OFFICER_ASSIGNED",
      "INVESTIGATION_STARTED",
      "ACTION_INITIATED",
      "RESOLUTION_SUBMITTED",
      "CITIZEN_VERIFICATION",
      "CLOSED",
    ];
    for (const s of ordered) {
      if (trail[trail.length - 1] === spec.status) break;
      if (ordered.indexOf(spec.status) >= ordered.indexOf(s)) {
        trail.push(s);
      }
    }

    const finalTrail =
      spec.status === "SUBMITTED"
        ? (["SUBMITTED"] as ComplaintStatus[])
        : spec.status === "RECEIVED_BY_CIVIC_VOICE"
        ? (["SUBMITTED", "RECEIVED_BY_CIVIC_VOICE"] as ComplaintStatus[])
        : spec.status === "ROUTING_INITIATED"
        ? (["SUBMITTED", "RECEIVED_BY_CIVIC_VOICE", "ROUTING_INITIATED"] as ComplaintStatus[])
        : trail;

    for (let t = 0; t < finalTrail.length; t++) {
      await prisma.complaintStatusHistory.create({
        data: {
          complaintId: complaint.id,
          fromStatus: t === 0 ? null : finalTrail[t - 1],
          toStatus: finalTrail[t],
          changedById: t < 3 ? reporter.id : officerSouthUser.id,
          actorRole: t < 3 ? "CITIZEN" : "OFFICER",
          note:
            t === 0
              ? "Submitted via Civic Voice Bengaluru portal (Demo Record)."
              : t === 2
              ? `Routed internally to ${cat.defaultDepartmentCode} queue.`
              : `Stage verified in demonstration lifecycle (${finalTrail[t].replaceAll("_", " ")}).`,
          isSystemGenerated: t === 1 || t === 2,
          createdAt: new Date(createdAt.getTime() + t * 3 * 3600 * 1000),
        },
      });
    }

    // Dispatch Record
    await prisma.dispatchRecord.create({
      data: {
        complaintId: complaint.id,
        departmentId: deptId,
        channel: "DEV_SANDBOX",
        status: isAck ? "ACKNOWLEDGED" : "DELIVERY_CONFIRMED",
        attemptCount: 1,
        payloadSnapshot: { complaintCode: code, area: spec.area, category: spec.category },
        providerResponse: "Demonstration sandbox dispatch logged.",
        deliveredAt: new Date(createdAt.getTime() + 60 * 1000),
        acknowledgedAt: isAck ? new Date(createdAt.getTime() + 6 * 3600 * 1000) : null,
      },
    });

    // Work Assignment for contractor complaints
    if (spec.contractorId) {
      await prisma.workAssignment.create({
        data: {
          complaintId: complaint.id,
          contractorId: spec.contractorId,
          assignedByOfficerId: spec.officerId ?? offSouth.id,
          projectId: spec.contractorId === contractorInfra.id ? projectRoads.id : null,
          instructions: "Inspect site, upload before photo, execute remediation, and attach after evidence.",
          progressNotes: isClosed
            ? "Work completed and verified with site photographs."
            : "Crew mobilized to location.",
          deadlineAt: resDue,
          status: isClosed
            ? "VERIFIED"
            : spec.status === "RESOLUTION_SUBMITTED" || spec.status === "CITIZEN_VERIFICATION"
            ? "COMPLETED_PENDING_VERIFICATION"
            : "IN_PROGRESS",
          startedAt: new Date(createdAt.getTime() + 18 * 3600 * 1000),
          completedAt:
            ["RESOLUTION_SUBMITTED", "CITIZEN_VERIFICATION", "CLOSED"].includes(spec.status)
              ? new Date(createdAt.getTime() + 58 * 3600 * 1000)
              : null,
          verifiedAt: isClosed ? new Date(createdAt.getTime() + 72 * 3600 * 1000) : null,
          verifiedByOfficerId: isClosed ? spec.officerId ?? offSouth.id : null,
        },
      });
    }

    // Supports & Comments
    await prisma.complaintSupport.create({
      data: { complaintId: complaint.id, userId: reporter.id },
    });
    const otherCitizen = citizenUsers[(i + 1) % citizenUsers.length];
    await prisma.complaintSupport.create({
      data: { complaintId: complaint.id, userId: otherCitizen.id },
    });

    const parentComment = await prisma.comment.create({
      data: {
        complaintId: complaint.id,
        authorId: otherCitizen.id,
        body: `Confirmed this issue in ${spec.area} today as well. Added my support so the responsible ward team prioritizes inspection.`,
      },
    });
    await prisma.comment.create({
      data: {
        complaintId: complaint.id,
        authorId: reporter.id,
        parentId: parentComment.id,
        body: "Thank you for verifying nearby—uploaded location details and landmark so field staff can reach the exact spot.",
      },
    });
  }

  // Notifications for demo citizen & officer
  await prisma.notification.createMany({
    data: [
      {
        userId: citizenUsers[0].id,
        complaintId: createdIds[0],
        type: "CVI_ESCALATION",
        title: "High Community Attention in Jayanagar",
        body: "CV-BLR-2026-000001 reached Escalated community visibility with 28 supporters.",
      },
      {
        userId: citizenUsers[1].id,
        complaintId: createdIds[5],
        type: "STATUS_UPDATE",
        title: "Ready for Citizen Verification",
        body: "Work on Rajajinagar footpath slabs has been submitted for your final verification.",
      },
      {
        userId: officerSouthUser.id,
        complaintId: createdIds[2],
        type: "OVERDUE",
        title: "Overdue SLA Alert: Koramangala Potholes",
        body: "CV-BLR-2026-000003 has exceeded its indicative target window.",
      },
    ],
  });

  await prisma.auditLog.create({
    data: {
      actorId: adminUser.id,
      actorRole: "PLATFORM_ADMIN",
      action: "SEED_BENGALURU_DEMO_ENVIRONMENT",
      entityType: "City",
      entityId: city.id,
      metadata: {
        areas: BENGALURU_AREAS.length,
        categories: COMPLAINT_CATEGORIES.length,
        complaints: complaintSpecs.length,
      },
    },
  });

  console.log("[Seed] Completed Bengaluru demonstration dataset successfully.");
}

main()
  .catch((err) => {
    console.error("[Seed] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
