/** How every bill is judged. The daily job gets these with each batch, and the 228 first reads used them too. */
export const REVIEW_RULES = [
  "Read the digest in full. If digest is null, open the PDF and read its digest. If there is no PDF yet, skip the bill.",
  "Pick the one subject from subjects that fits best and send its id, or send none. Compare the bill with that subject's past bills. If a past bill did the same thing, take the side Nevada Policy took, with High confidence, and send its key in past.",
  "With no close match, ask in order. Does it widen or narrow what people and businesses may do? Did government cause the problem it wants to fix? Is it lower cost for everyone, or a deal for a few? Does it open or close public records, meetings and money? Is the money one time or permanent?",
  "Pro market is not the same as pro business. Film credits, targeted tax breaks, stadium money and grants to named groups are Oppose even when a business gains.",
  "New taxes, fees, licenses, mandates on employers, price or rent limits, coverage mandates and wider public bargaining are Oppose. Lower fees, fewer licenses, license compacts, school choice, open government, limits on agency rules and freer building are Support.",
  "Housekeeping, court staffing, and subjects with no direct effect on business or on Nevada Policy's subjects are Neutral.",
  "Watch is the last resort. Use it only when the bill clearly pulls both ways on something that matters to business, and name the part to split out in why.",
  "When reason is changed, read what is new in this version and say in why whether it moved the position.",
  "Look for earlier versions in the 2025 and 2023 bill lists on NELIS when none are given. If there is one, name it in why with its year, floor votes and how it ended.",
  "Write why in two or three plain sentences with no dashes. Give one short point for and one against. Never say Nevada Policy took a position on this bill unless it has published one.",
];
