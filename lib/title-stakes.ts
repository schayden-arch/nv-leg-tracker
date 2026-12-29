/**
 * Sorts a request that has only a title and no side yet. Watch is kept for subjects that hit
 * business, so the list stays short enough to read. Titles that could hold anything wait for text.
 */
export type Stakes = "core" | "charged" | "outside" | "broad" | "blank";

/** Placeholder titles. A bare subject this wide says nothing about the bill. */
const BLANK = /^(revises|makes)( certain| various)?( provisions| revisions| changes)?( and appropriations)?( relating to| related to| governing| regarding| to)? (various provisions relating to )?(education|health care|health|public health|health and human services|human services|medicaid|commerce and labor|government affairs|govern(ment|mental) administration|public administration|state financial administration|local government|(the )?judiciary|(the )?administration of justice|(the )?justice system|criminal (justice|law|procedure)|crimes?|public safety|transportation|motor vehicles|natural resources|growth and infrastructure|infrastructure|legislative affairs|the legislature|elections|school districts|higher education|conservation|grants|certain reports|certain property|certain public spaces)\.?$/i;

/** Business subjects named so broadly that the title gives no hint of what the bill would do. */
const BROAD = /^(revises|makes)( various)? (provisions|changes|revisions)( relating to| related to| governing| regarding| to) (housing|affordable housing|residential property|real property|property|insurance|health insurance|energy|solar energy|utilities|economic development|the economy|consumer protection|small businesses|business(es)?|business entities|commerce|employment|workforce development|professions|civil liability|civil actions|certain civil actions|trade practices|nonprofits|public office|child ?care|water|agriculture|transit|public transportation|providers of health care|certain providers of health care)\.?$/i;

/** Hot subjects outside Nevada Policy's record. The app does not guess, and the owner should see them. */
const CHARGED = /firearm|\bgun\b|immigra|gender|single-sex|reproductive|religious|sex work|equal protection|constitutional rights/i;

/** Subjects that reach the cost of doing business, property, jobs or the rules of politics. */
const CORE = [
  /\btax(es|ation)?\b|revenue|fiscal accountability/i,
  /business|\bcommerce\b|trade practices|consumer|antitrust|advertis|electronic signature|service contract|testing of certain products/i,
  /economic development|\beconomy\b|tourism|aerospace|transferable|nonprofit/i,
  /gaming|cannab|hemp|kratom|tobacco/i,
  /housing|real property|residential|landlord|rental agreement|occupancy|mobile home|zoning|transit-oriented|homeowner|\bliens?\b|windsor park|improvement district/i,
  /infrastructure bank|telecommunications infrastructure/i,
  /\benergy\b|solar|electricity|electric utilit|utilit|petroleum|data center|climate/i,
  /artificial intelligence|automation|license plate (read|information)/i,
  /insur|affordability of health care|prescription drugs/i,
  /employ|\blabor\b|unemployment|workers|occupational safety|workplace|apprentic|workforce|child ?care|e-verify/i,
  /licensure|occupational licens|professions|mechanical work|contractor|plumber/i,
  /\bwater\b|humboldt river|federal lands?|public lands/i,
  /civil liability|civil actions?|litigation|debt|banking|financial services/i,
  /administrative (procedure|regulations)|boards?, commissions?|public records/i,
  /charter schools|private educational|building of schools/i,
  /ballot|\bvoting\b|campaign (finance|funds)|initiative petition|public office|elected offices|certain candidates|language access in elections/i,
  /cosmetology|therapists|pharmacists|physicians|providers of health care|health care providers|agricultur|retail theft|\brail\b|transit\b|transportation rental|signage|liability of|confidential information|environmental conditions|pharmaceutical waste|\bproperty\b/i,
  /constitution to revise provisions relating to the legislature|daylight saving|peer-to-peer|short-term lessors/i,
];

/** Subjects where business and Nevada Policy seldom weigh in. */
const OUTSIDE = /juvenile|child (welfare|safety)|children|\byouth\b|younger persons|minors?\b|foster|adoption|parentage|guardian|kinship|caregiver|engaged persons|family law|veteran|military|animal|\bpets\b|equine|wildlife|\bbears\b|fish\b|veterinary|facility dogs|dog racing|domestic violence|sex(ual)? offens|sexual|human trafficking|prone restraint|driving under|reckless|traffic offenses|derelict|\bbail\b|parole|probation|offenders|corrections|detention|pretrial|habeas|arrest|indigent|peace officer|law enforcement|police|security guards|criminal history|transcripts|court report|disabilit|deaf|visual impairment|senior citizens|dementia|autism|hospice|breast cancer|kidney|opioid|vitamins|medications|cell products|prosthetic|maternal|perinatal|postpartum|pediatric|doula|women and infants|mental health|behavioral health|dental|dentistry|optometry|medical care|wellness|coordination of health care|health districts|unhoused|food s(ecurity|afety)|supported living|personal care|home care|athletic|interscholastic|pupils|school safety|emergency (response|management)|reporting of emergencies|disaster|\bfires?\b|recreational|off-highway|bicycle|lane-filtering|motorcycle|towing|pedestrian|highways|state parks|sagebrush|nuisance|identification card|driver.s licenses|vehicle registration|robotic|magnet|english language|teachers?\b|educational personnel|career and technical|chancellor|bureau of mines|graduate medical|electronic communication devices|scheduling appointments|academic reintegration|power-based violence|indians|innovation and excellence|commissions and subcommittees|marlette|election board officers|removing a child|issuance of bonds/i;

export function stakesOf(title: string | null | undefined): Stakes {
  const text = (title || "").replace(/^\(originally requested[^)]*\)\s*/i, "").trim();
  if (!text || BLANK.test(text)) return "blank";
  if (BROAD.test(text)) return "broad";
  if (CHARGED.test(text)) return "charged";
  if (OUTSIDE.test(text) && !/insur|\btax/i.test(text)) return "outside";
  if (CORE.some((pattern) => pattern.test(text))) return "core";
  return "blank";
}
