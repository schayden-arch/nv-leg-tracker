import type { Lean } from "@/lib/recommend";

export type Read = { position: Lean; confidence: "High" | "Medium" | "Low"; why: string; for?: string; against?: string };
type Rule = [RegExp, Lean, "Medium" | "Low", string, string?, string?];

const YOURS = "The title does not point to a direct effect on business, and people split on this one, so the call is yours.";

/**
 * A first read for a request that has only a title. The first rule that fits wins, so the plain
 * ones come first, then the subjects. A title that only names a subject never gets more than Watch.
 */
const RULES: Rule[] = [
  // Titles that say what the bill would do.
  [/frivolous lawsuits/i, "Support", "Medium", "The title promises limits on frivolous lawsuits. Fewer weak claims means lower insurance and legal costs for every employer.", "Lower legal and insurance costs", "Trial lawyers will fight it, so the details may shrink"],
  [/youth-operated businesses|entrepreneurship by youths/i, "Support", "Medium", "It would make it easier for young people to start a business.", "Removes a barrier for young founders", "Needs clear lines on age and size"],
  [/exempts certain businesses from .*state business license/i, "Support", "Medium", "It would free some businesses from the state license and its fee.", "Direct relief for the businesses it covers", "Check who is covered and who is left out"],
  [/exempts certain activities from .*licensure/i, "Support", "Medium", "It would remove a license requirement for some work.", "Opens work to more people", "Engineers may raise safety concerns"],
  [/coins or other mediums of exchange/i, "Support", "Medium", "It would keep sales tax off coins and other money, which ends a tax on savings.", "Ends a tax on holding savings", "Small loss of sales tax revenue"],
  [/hire persons formerly convicted/i, "Support", "Low", "It would reward employers who give people a second chance instead of ordering them to.", "An incentive, not a mandate", "Check the cost and who qualifies"],
  [/breakthrough therap/i, "Support", "Low", "It appears to widen access to new treatments. Patient choice is a good starting point, but the terms are not out yet.", "More options for patients", "Liability and coverage terms are unknown"],
  [/tax on the retail sale of certain digital products/i, "Oppose", "Medium", "It is a new tax on digital goods, paid by customers and collected by businesses.", "Treats digital and store goods alike", "New tax and new collection work for sellers"],
  [/maximum rate of interest/i, "Oppose", "Medium", "It would cap the interest rate on some loans. Caps tend to cut off credit for the people and small firms with the fewest options.", "Limits the most expensive loans", "Less credit for higher risk borrowers"],
  [/universal child care/i, "Oppose", "Medium", "It would create a statewide child care program. Working parents need options, but a universal program is a very large ongoing cost.", "Helps parents work", "Large permanent cost and pressure on private providers"],
  [/supplemental income program/i, "Oppose", "Medium", "It would create a new cash program with no cost shown yet.", "Direct help for low income households", "New ongoing spending"],
  [/universal free breakfast/i, "Oppose", "Medium", "It would pay for meals for every student, including families who can afford them.", "Simple to run and carries no stigma", "Spends on families who do not need it"],
  [/retention of certain workers/i, "Oppose", "Medium", "Worker retention rules force a new owner or contractor to keep the old staff. That takes a basic decision away from employers.", "Steadier jobs when ownership changes", "Limits who an employer may hire"],
  [/surveillance-based price and wage/i, "Oppose", "Medium", "It would limit how businesses use data to set prices and pay. Broad wording could reach ordinary discounts and loyalty programs.", "Targets hidden personal pricing", "Could catch normal discounts and pay decisions"],
  [/cryptocurrency kiosks/i, "Oppose", "Medium", "It would ban some crypto kiosks and exchanges outright. Fraud rules could solve the problem without closing legal businesses.", "Stops a common scam route", "Bans a line of business"],
  [/rights for agricultural workers/i, "Oppose", "Low", "It appears to add new labor mandates on farms and ranches, which already run on thin margins.", "Protects workers in hard conditions", "Higher labor costs for farms"],
  [/maximum pupil-teacher ratio/i, "Oppose", "Low", "A hard cap on class size would force hiring that districts may not be able to pay for or staff.", "Smaller classes", "Costly mandate in a teacher shortage"],
  [/repairs conducted pursuant to a service contract/i, "Oppose", "Low", "It would put new rules on repairs under service contracts, which could raise prices for warranties.", "Clearer rights for customers", "Added cost for contract providers"],
  [/^requires contractors and subcontractors .*e-verify/i, "Watch", "Medium", "It would require E Verify on public works. Many contractors use it now, but it is a new duty for those that do not.", "Same rules for every bidder", "New step and new risk for small contractors"],
  [/primary residence of certain persons who are 65/i, "Watch", "Medium", "It would end property tax on the homes of some seniors. It is a real tax cut, but the cost could move to other owners, businesses included.", "Helps seniors stay in their homes", "Could shift the tax load to others"],
  [/antitrust pre-merger/i, "Watch", "Medium", "It would have companies give the state a copy of federal merger filings. The duty is modest, but it gives the Attorney General an earlier look at deals.", "Uses a filing companies already make", "Another office reviewing mergers"],
  [/civil cause of action for violations of constitutional/i, "Watch", "Medium", "It would open a new kind of lawsuit in state court. Read who can be sued, because governments pass those costs to taxpayers.", "A remedy when rights are violated", "New lawsuit exposure"],
  [/shield law|single-sex|sex work|immigration|detention facilit|firearm|gun violence|reproductive|gender/i, "Watch", "Low", YOURS],
  [/transferable tax credits for affordable housing/i, "Watch", "Low", "It would change tax credits for affordable housing. Builders should check whether credits grow, shrink or gain new conditions."],

  // Days, names, plates and other small matters.
  [/victims of communism|heritage month|license plates|coordinate system|law librar|youth legislature|cemetery|charter of mesquite|day of observance|state symbol/i, "Neutral", "Medium", "It looks like a symbolic, local or housekeeping measure with little effect on business."],
  [/^\(?makes? (an )?appropriations?|^makes an appropriation|^provides for the issuance of bonds/i, "Watch", "Low", "It would spend state money on a single purpose. Check the amount, whether it is in the Governor's budget and whether it comes back every session."],
  [/^(_?(ajr|sjr|acr|scr|ar|sr|cr|jr)):.*(taxation of real property)/i, "Watch", "Medium", "It would change how the Constitution handles property tax. That affects every property owner and business, and it is very hard to undo."],
  [/^_?(ajr|sjr|acr|scr|ar|sr|cr|jr):.*(constitution)/i, "Watch", "Low", "It would change the Nevada Constitution, which is very hard to undo. Read the exact words when they come out."],
  [/^_?(ajr|sjr|acr|scr|ar|sr|cr|jr):/i, "Watch", "Low", "It is a resolution, so it states a view and does not change the law. The wording will decide whether to weigh in."],

  // Subjects. The title names the topic and nothing more. Ones that would be caught by a wider word come first.
  [/daylight saving/i, "Watch", "Low", "It would change how Nevada keeps time. Weigh ending the clock changes against being out of step with California."],
  [/public employee|legislat|confidential information/i, "Watch", "Low", "It touches how government runs. Support openness and savings, and watch for growth in cost or in rule making power."],
  [/driver's licen|identification card|driver authorization/i, "Watch", "Low", "It touches transportation. Watch for new fees and rules on trucking, delivery and commuting, and for how projects are paid for."],
  [/styrofoam/i, "Watch", "Low", "It touches food packaging. A ban or a mandate would raise costs for restaurants and grocers."],
  [/commerce tax/i, "Watch", "Low", "It would change the commerce tax. A cut or repeal deserves support and an increase deserves opposition, but the title does not say which."],
  [/taxes on the sale of certain services/i, "Watch", "Low", "Nevada does not generally tax services. If this extends sales tax to them, it would hit many small businesses, so read it the day it posts."],
  [/tax|revenue/i, "Watch", "Low", "It would change a tax, and the title does not say which way. A cut deserves support and an increase deserves opposition."],
  [/collective bargaining|prevailing wage|labor standards/i, "Watch", "Low", "It touches union bargaining or required wages. Watch for new groups, new projects or new mandates that raise labor costs."],
  [/family and medical leave|leaves? of absence|paid leave/i, "Watch", "Low", "It touches employee leave. A new paid leave mandate would be a direct cost to employers, so read who pays and which businesses are covered."],
  [/unemployment compensation|industrial insurance|workers'? compensation|occupational safety|workplace safety/i, "Watch", "Low", "It touches a system employers pay for. Watch for wider benefits, higher rates or new safety rules."],
  [/data center/i, "Watch", "Low", "It touches data centers, a major source of investment here. Watch for limits on power, water, land or tax incentives."],
  [/artificial intelligence|automation|surveillance|license plate read|record license plate/i, "Watch", "Low", "It touches technology many businesses use. Watch for registration, bans or new lawsuits aimed at ordinary users."],
  [/energy|solar|electric(al|ity)? (utilit|compan)|electricity|utilit|power plant|petroleum|transit-oriented/i, "Watch", "Low", "It touches energy or development. Ask whether it raises power or fuel costs and who pays for it."],
  [/water|humboldt/i, "Watch", "Low", "It touches water, which decides what can be built and grown in Nevada. Watch for changes to existing rights."],
  [/landlord|tenant|evict|rental agreement|habitab|occupancy/i, "Watch", "Low", "It touches rental housing. Watch for rent limits, slower evictions or new fees and penalties, which cut the supply of rentals."],
  [/purchases of residential real property/i, "Watch", "Low", "It may limit who can buy homes. Limits on investors can slow new supply, so read which buyers are covered."],
  [/housing|windsor park|homeowner|real property|zoning|property|mobile home|infrastructure bank|liens?\b/i, "Watch", "Low", "It touches housing or property. Support anything that speeds building and be wary of new limits on owners."],
  [/medicaid|public option/i, "Watch", "Low", "It touches Medicaid, one of the largest parts of the state budget. Watch the cost and what is asked of providers."],
  [/insur/i, "Watch", "Low", "It touches insurance. Watch for coverage mandates and new costs that end up in the premiums employers and families pay."],
  [/health|home care|medical|\bdent(al|ist)|pharmac|physician|nurs|doula|optom|hospice|prescription|medicat|cancer|kidney|autism|opioid|vitamin|prosthetic|therap|disease|cell products|perinatal|maternal|postpartum/i, "Watch", "Low", "It touches health care. Look for steps that bring in more providers and lower cost, and be wary of new mandates."],
  [/child ?care/i, "Watch", "Low", "It touches child care, which decides whether many parents can work. Support fewer barriers for providers and watch for new costs."],
  [/education|robotic|school|pupil|teacher|tuition|chancellor|interscholastic|athletics|literacy/i, "Watch", "Low", "The title says only that it deals with education. Look for school choice, accountability and career training, and check any new spending."],
  [/workforce|apprentic|career/i, "Watch", "Low", "It touches job training. Support programs tied to what employers need and watch for hiring mandates."],
  [/election|ballot|voting|vote|campaign|candidate|initiative petition|public office|elected office/i, "Watch", "Low", "It touches elections or campaigns. Little direct effect on business is clear from the title, but the rules matter to anyone in politics."],
  [/gaming|racing/i, "Watch", "Low", "It touches gaming, one of the state's largest industries. Get the operators' view before taking a side."],
  [/cannab|hemp|kratom|tobacco/i, "Watch", "Low", "It touches a regulated product. Fair rules help honest sellers, while bans and heavy taxes push buyers elsewhere."],
  [/licens|mechanical work|athletic trainer|cosmetology|contractor|plumber|professions|engineer|court report|registered agent/i, "Watch", "Low", "It touches occupational licensing or a licensed trade. Support easier entry and be wary of new hoops."],
  [/liability|civil action|limitation for commencing|litigation|tort|compromised claims/i, "Watch", "Low", "It touches lawsuits. Watch for wider liability or longer time limits, which raise insurance and legal costs."],
  [/economic development|economy|tourism|aerospace|entertainment|innovation|medical tourism/i, "Watch", "Low", "It touches economic growth. Support broad relief that any business can use, and look hard at deals for a few."],
  [/business|commerce|trade practices|consumer|electronic signature|advertis|telecommunications|bank|financial services|debt|loan|nonprofit|service contract|pre-merger/i, "Watch", "Low", "It touches how businesses operate. Watch for new filings, penalties or private lawsuits, and support anything that cuts fees or paperwork."],
  [/employ|labor|wage|worker/i, "Watch", "Low", "It touches employment. Watch for new mandates, record keeping or penalties for employers."],
  [/retail theft/i, "Watch", "Low", "It touches retail theft, a real cost for stores. Tougher rules would help, and weaker ones would hurt."],
  [/crim|offend|parole|probation|bail|pretrial|justice|judiciary|court|law enforcement|peace officer|police|public safety|traffic|driving|arrest|habeas|traffick|forfeit|domestic violence|sex offense|sexual|searches|security guard|restraint|corrections|detention|indigent|transcripts|emergenc|disaster|fires?\b/i, "Watch", "Low", "It touches crime, courts or public safety. Safe streets are good for business, so watch whether it helps or weakens enforcement."],
  [/transport|infrastructure|vehicle|highway|rail|transit|motorcycle|bicycle|towing|pedestrian|driver|identification card|petrol/i, "Watch", "Low", "It touches transportation. Watch for new fees and rules on trucking, delivery and commuting, and for how projects are paid for."],
  [/agricultur|wildlife|\bbears?\b|natural resources|conservation|land|sagebrush|park|equine|animal|\bpets?\b|facility dog|veterinary|cruelty|soil|fish|environment|climate|recycl|styrofoam|waste|nuisance/i, "Watch", "Low", "It touches land, animals or the environment. Watch the effect on ranching, mining, building and outdoor recreation."],
  [/financial administration|fiscal|government|administrative|regulation|public employ|retirement|benefits program|public meetings|public records|boards|commission|memoranda|grants|reports|task force|council/i, "Watch", "Low", "It touches how government runs. Support openness and savings, and watch for growth in cost or in rule making power."],
  [/veteran|military/i, "Watch", "Low", "It touches veterans or military families. The cause is easy to support. Check the cost and whether it asks anything of employers."],
  [/child|minors|youth|foster|adoption|guardian|kinship|parent|senior|disabilit|caregiver|deaf|visual|unhoused|homeless|human services|food|personal care|living arrangement/i, "Watch", "Low", "It touches services for families or people in need. Check the cost, who delivers it and what it asks of private providers."],
];

const DEFAULT: Rule = [/./, "Watch", "Low", "The title does not say enough to take a side. Hold here until the text is out."];

export function readTitle(title: string | null | undefined): Read {
  const text = (title || "").replace(/^\(originally requested[^)]*\)\s*/i, "").trim();
  const [, position, confidence, why, forIt, against] = (text && RULES.find(([pattern]) => pattern.test(text))) || DEFAULT;
  return { position, confidence, why, ...(forIt ? { for: forIt } : {}), ...(against ? { against } : {}) };
}
