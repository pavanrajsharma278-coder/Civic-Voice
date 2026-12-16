export type OfficialChannelInfo = {
  agencyName: string;
  portalName: string;
  portalUrl: string;
  helpline: string;
  escalationPortal: string;
  escalationHelpline: string;
  authorizationRequirement: string;
};

const CHANNEL_BY_DEPT_CODE: Record<string, OfficialChannelInfo> = {
  SWM: {
    agencyName: "Bruhat Bengaluru Mahanagara Palike (BBMP) — Solid Waste Management",
    portalName: "Namma Bengaluru (Sahaaya 2.0)",
    portalUrl: "https://bbmp.gov.in/",
    helpline: "1533 / 080-22660000",
    escalationPortal: "Karnataka Janaspandana (iPGRS) — https://ipgrs.karnataka.gov.in/",
    escalationHelpline: "1902",
    authorizationRequirement:
      "Automated API submission requires authorized credentials from BBMP-IT / Karnataka Centre for e-Governance (CeG).",
  },
  ROADS: {
    agencyName: "Bruhat Bengaluru Mahanagara Palike (BBMP) — Road Infrastructure",
    portalName: "Namma Bengaluru (Sahaaya 2.0)",
    portalUrl: "https://bbmp.gov.in/",
    helpline: "1533 / 080-22660000",
    escalationPortal: "Karnataka Janaspandana (iPGRS) — https://ipgrs.karnataka.gov.in/",
    escalationHelpline: "1902",
    authorizationRequirement:
      "Automated API submission requires authorized credentials from BBMP-IT / Karnataka Centre for e-Governance (CeG).",
  },
  WATER: {
    agencyName: "Bangalore Water Supply and Sewerage Board (BWSSB)",
    portalName: "BWSSB Complaints Management System (CMS)",
    portalUrl: "https://cms.bwssb.gov.in/",
    helpline: "1916",
    escalationPortal: "Karnataka Janaspandana (iPGRS) — https://ipgrs.karnataka.gov.in/",
    escalationHelpline: "1902",
    authorizationRequirement:
      "Automated API submission requires institutional API onboarding with BWSSB IT Division.",
  },
  ELECTRICAL: {
    agencyName: "BESCOM / BBMP Street Lighting Division",
    portalName: "BESCOM Mithra & BBMP Sahaaya 2.0",
    portalUrl: "https://bescom.karnataka.gov.in/",
    helpline: "1912 (BESCOM) / 1533 (BBMP)",
    escalationPortal: "Karnataka Janaspandana (iPGRS) — https://ipgrs.karnataka.gov.in/",
    escalationHelpline: "1902",
    authorizationRequirement:
      "Automated API submission requires authorized credentials from BESCOM IT / BBMP Electrical Cell.",
  },
  HEALTH: {
    agencyName: "BBMP Public Health & Sanitation / Karnataka Health Dept",
    portalName: "Namma Bengaluru (Sahaaya 2.0) & iPGRS",
    portalUrl: "https://ipgrs.karnataka.gov.in/",
    helpline: "1533 / 104 / 1902",
    escalationPortal: "Karnataka Janaspandana (iPGRS) — https://ipgrs.karnataka.gov.in/",
    escalationHelpline: "1902",
    authorizationRequirement:
      "Automated API submission requires Karnataka Centre for e-Governance (CeG) / BBMP-IT API authorization.",
  },
  INFRA: {
    agencyName: "BBMP Urban Infrastructure & Civic Assets",
    portalName: "Namma Bengaluru (Sahaaya 2.0)",
    portalUrl: "https://bbmp.gov.in/",
    helpline: "1533 / 080-22660000",
    escalationPortal: "Karnataka Janaspandana (iPGRS) — https://ipgrs.karnataka.gov.in/",
    escalationHelpline: "1902",
    authorizationRequirement:
      "Automated API submission requires authorized credentials from BBMP-IT / Karnataka CeG.",
  },
};

export function getOfficialChannelForDepartment(deptCode?: string | null): OfficialChannelInfo {
  if (deptCode && CHANNEL_BY_DEPT_CODE[deptCode]) {
    return CHANNEL_BY_DEPT_CODE[deptCode];
  }
  return {
    agencyName: "Bengaluru Municipal / State Grievance Authority",
    portalName: "Karnataka Janaspandana (iPGRS) / Namma Bengaluru (Sahaaya 2.0)",
    portalUrl: "https://ipgrs.karnataka.gov.in/",
    helpline: "1902 (Janaspandana) / 1533 (BBMP)",
    escalationPortal: "https://ipgrs.karnataka.gov.in/",
    escalationHelpline: "1902",
    authorizationRequirement:
      "Automated API submission requires formal developer authorization from Karnataka Centre for e-Governance (CeG) or department IT cell.",
  };
}
