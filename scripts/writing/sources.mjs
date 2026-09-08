/**
 * Where a Task 1 chart's numbers come from.
 *
 * This registry is the answer to a question we had to go and check rather
 * than guess: **how does a real IELTS Task 1 stimulus get its data?**
 *
 * The evidence is in this repo. `src/data/cambridge/books/**` holds 125 real
 * Task 1 prompts (Cambridge 1-19, Gold, Kaplan, McGraw, ZIM, the Trainer),
 * and reading them in one sitting shows a consistent two-tier practice that
 * nothing on the internet states outright:
 *
 *   1. **A macro topic is a real published statistic.** "The percentage of
 *      households in owned and rented accommodation in England and Wales
 *      between 1918 and 2011" is the ONS census tenure series. "Average CO2
 *      emissions per person in the UK, Sweden, Italy and Portugal between
 *      1967 and 2007" is a national-accounts series. Water use by world
 *      region is FAO. Urbanisation in four Asian countries with projections
 *      to 2040 is UN World Urbanization Prospects. Cambridge does not invent
 *      these; it selects and rounds them.
 *
 *   2. **A micro topic is a plausible fiction.** Burnaby Public Library,
 *      Ashdown Museum, the town of Islip, Norblton, Garlsdon, "one social
 *      centre in Melbourne". Every map in the corpus is a place that does
 *      not exist, and every institutional chart is one institution nobody
 *      can look up. That is deliberate: a candidate must not be able to know
 *      the answer, and a real museum's real attendance is checkable.
 *
 *   3. **A process is real.** Salmon life cycle, geothermal electricity,
 *      instant noodles, sugar from cane, plastic bottle recycling, silk,
 *      cement, black tea, ethanol. Not one invented process in the corpus.
 *
 * So this file holds tier 1 and tier 3 — the things that must be true — and
 * the fiction stays hand-authored in `task-content.ts` where a human owns it.
 *
 * Every entry below resolves to numbers a machine can re-fetch. The fetcher
 * writes them to `src/data/drills/productive/task1-figures.json` with the
 * publisher, the indicator code, the URL and the date they were retrieved,
 * and `task1-figures.test.ts` fails if a number printed on a chart is not in
 * that file. A figure nobody can trace is the one thing this feature cannot
 * ship: a drill that teaches a candidate to describe a chart teaches them to
 * trust it too.
 */

/** World Bank indicator codes used below, with the human name each one prints. */
export const WB = {
  water_agriculture: "ER.H2O.FWAG.ZS",
  water_industry: "ER.H2O.FWIN.ZS",
  water_municipal: "ER.H2O.FWDM.ZS",
  co2_per_capita: "EN.GHG.CO2.PC.CE.AR5",
  forest_pct: "AG.LND.FRST.ZS",
  internet_pct: "IT.NET.USER.ZS",
  urban_pct: "SP.URB.TOTL.IN.ZS",
  life_expectancy: "SP.DYN.LE00.IN",
  rnd_pct_gdp: "GB.XPD.RSDV.GD.ZS",
  tertiary_enrolment: "SE.TER.ENRR",
  tourist_arrivals: "ST.INT.ARVL",
  renewable_elec: "EG.ELC.RNEW.ZS",
  pop_65_plus: "SP.POP.65UP.TO.ZS",
  mobile_subs: "IT.CEL.SETS.P2",
  agri_land: "AG.LND.AGRI.ZS",
  electricity_access: "EG.ELC.ACCS.ZS",
  employ_agriculture: "SL.AGR.EMPL.ZS",
  employ_industry: "SL.IND.EMPL.ZS",
  employ_services: "SL.SRV.EMPL.ZS",
  pop_0_14: "SP.POP.0014.TO.ZS",
  pop_15_64: "SP.POP.1564.TO.ZS",
  elec_coal: "EG.ELC.COAL.ZS",
  elec_gas: "EG.ELC.NGAS.ZS",
  elec_nuclear: "EG.ELC.NUCL.ZS",
  elec_hydro: "EG.ELC.HYRO.ZS",
  elec_other_renew: "EG.ELC.RNWX.ZS",
  elec_oil: "EG.ELC.PETR.ZS",
  exports_manufactures: "TX.VAL.MANF.ZS.UN",
  exports_food: "TX.VAL.FOOD.ZS.UN",
  exports_fuels: "TX.VAL.FUEL.ZS.UN",
  exports_ores: "TX.VAL.MMTL.ZS.UN",
  exports_agri_raw: "TX.VAL.AGRI.ZS.UN",
  health_pct_gdp: "SH.XPD.CHEX.GD.ZS",
  education_pct_gdp: "SE.XPD.TOTL.GD.ZS",
  high_tech_exports: "TX.VAL.TECH.MF.ZS",
  unemployment: "SL.UEM.TOTL.ZS",
  fertility: "SP.DYN.TFRT.IN",
  rural_pct: "SP.RUR.TOTL.ZS",
  gdp_per_capita: "NY.GDP.PCAP.CD",
  gni_per_capita: "NY.GNP.PCAP.CD",
  infant_mortality: "SP.DYN.IMRT.IN",
  broadband: "IT.NET.BBND.P2",
  air_passengers: "IS.AIR.PSGR",
  secondary_enrolment: "SE.SEC.ENRR",
  trade_pct_gdp: "NE.TRD.GNFS.ZS",
  female_labour: "SL.TLF.CACT.FE.ZS",
  cereal_yield: "AG.YLD.CREL.KG",
  co2_total: "EN.GHG.CO2.MT.CE.AR5",
  drinking_water: "SH.H2O.BASW.ZS",
  sanitation: "SH.STA.BASS.ZS",
  renewable_energy: "EG.FEC.RNEW.ZS",
  urban_growth: "SP.URB.GROW",
  researchers: "SP.POP.SCIE.RD.P6",
  electricity_access_rural: "EG.ELC.ACCS.RU.ZS",
  imports_manufactures: "TM.VAL.MANF.ZS.UN",
  imports_food: "TM.VAL.FOOD.ZS.UN",
  imports_fuels: "TM.VAL.FUEL.ZS.UN",
  imports_ores: "TM.VAL.MMTL.ZS.UN",
  imports_agri_raw: "TM.VAL.AGRI.ZS.UN",
  child_mortality: "SH.DYN.MORT",
};

/**
 * One fetch job. `id` is what a chart cites; the fetcher stores the result
 * under that key.
 *
 * `countries` are ISO3 (or `WLD` for the world aggregate), `years` the exact
 * points a chart will print. A Task 1 chart shows between two and six points
 * per line and between two and five series — measured off the corpus — so
 * these lists are short on purpose. Asking the API for a range and picking
 * later would let a chart quietly drift to whichever years happened to be
 * populated on the day it was built.
 */
export const JOBS = [
  {
    id: "world-water-use",
    indicator: WB.water_agriculture,
    also: { industry: WB.water_industry, municipal: WB.water_municipal },
    countries: ["WLD"],
    years: [2022],
    note: "Global freshwater withdrawal by sector. The three shares are published separately and sum to 100.",
  },
  {
    id: "co2-per-capita",
    indicator: WB.co2_per_capita,
    countries: ["GBR", "SWE", "ITA", "PRT"],
    years: [2000, 2005, 2010, 2015, 2020],
    note: "The Cambridge 11 Test 3 topic, re-cut on the current series.",
  },
  {
    id: "forest-cover",
    indicator: WB.forest_pct,
    countries: ["BRA", "IDN", "VNM", "CHN"],
    years: [2000, 2022],
    note: "Two of these four lost forest over the period and two gained it — the pattern a bar chart overview has to notice.",
  },
  {
    id: "internet-users",
    indicator: WB.internet_pct,
    countries: ["KOR", "BRA", "IND", "NGA", "DEU"],
    years: [2005, 2012, 2022],
    note: "A five-row, three-column table: the shape Cambridge 7 Test 1 and Cambridge 5 Test 4 both use.",
  },
  {
    id: "urban-population",
    indicator: WB.urban_pct,
    countries: ["CHN", "IDN", "IND", "PHL"],
    years: [1980, 1990, 2000, 2010, 2020],
    note: "Cambridge 18 Test 1 is this indicator for four Asian countries. Japan was the obvious fourth and is deliberately not here: its series jumps 79 to 91 between 2000 and 2010 because Japan redefined its municipalities, and a cliff a candidate cannot explain from the chart is a bad question, not a hard one.",
  },
  {
    id: "life-expectancy",
    indicator: WB.life_expectancy,
    countries: ["JPN", "BRA", "ZAF"],
    years: [1980, 1990, 2000, 2010, 2020],
    note: "South Africa's HIV-era dip is the turning point a line-graph drill needs.",
  },
  {
    id: "rnd-spending",
    indicator: WB.rnd_pct_gdp,
    countries: ["KOR", "DEU", "GBR", "TUR"],
    years: [2005, 2021],
    note: "R&D as a share of GDP. Korea roughly doubles; the spread widens.",
  },
  {
    id: "tertiary-enrolment",
    indicator: WB.tertiary_enrolment,
    countries: ["KOR", "DEU", "BRA", "IND"],
    years: [2013, 2017, 2022],
    note: "Gross enrolment ratio, tertiary. Korea passes 100 in 2022 — a ratio, not a percentage of people, and the trap this table is built on.",
  },
  {
    id: "renewable-electricity",
    indicator: WB.renewable_elec,
    countries: ["BRA", "DEU", "GBR", "IND"],
    years: [2000, 2015],
    note: "Renewable share of electricity output.",
  },
  {
    id: "country-water-use",
    indicator: WB.water_agriculture,
    also: { industry: WB.water_industry, municipal: WB.water_municipal },
    countries: ["IND", "GBR"],
    years: [2022],
    note: "The same three shares as the world pie, for two countries that split them very differently — India is farming, the UK is not.",
  },
  {
    id: "employment-by-sector",
    indicator: WB.employ_agriculture,
    also: { industry: WB.employ_industry, services: WB.employ_services },
    countries: ["IND", "DEU"],
    years: [2022],
    note: "Three slices that sum to 100 by construction. Cambridge sets this shape as a pie about one country.",
  },
  {
    id: "age-structure",
    indicator: WB.pop_0_14,
    also: { working: WB.pop_15_64, older: WB.pop_65_plus },
    countries: ["JPN", "NGA"],
    years: [2022],
    note: "Cambridge 9 Test 3 is this: the age structure of two countries, one old and one young.",
  },
  {
    id: "electricity-by-source",
    indicator: WB.elec_coal,
    also: {
      gas: WB.elec_gas,
      nuclear: WB.elec_nuclear,
      hydro: WB.elec_hydro,
      otherRenewables: WB.elec_other_renew,
      oil: WB.elec_oil,
    },
    countries: ["FRA", "BRA"],
    years: [2015],
    residual: "other",
    combine: { oilAndOther: ["oil", "other"] },
    note: "Cambridge 7 Test 4 is electricity by fuel source as pies for two countries. France is nuclear, Brazil is water — the same chart, opposite answers.",
  },
  {
    id: "export-mix",
    indicator: WB.exports_manufactures,
    also: {
      food: WB.exports_food,
      fuels: WB.exports_fuels,
      ores: WB.exports_ores,
      agriculturalRaw: WB.exports_agri_raw,
    },
    countries: ["BRA"],
    years: [2015, 2022],
    residual: "unclassified",
    note: "Merchandise exports by category. Cambridge 14 Test 2 pairs an export-value chart with a table of percentage change.",
  },
  {
    id: "mobile-subscriptions",
    indicator: WB.mobile_subs,
    countries: ["IND", "NGA", "BRA", "DEU"],
    years: [2005, 2012, 2022],
    note: "Runs beside internet-users as the second half of a mixed pair: access rose two ways at once.",
  },
  {
    id: "agricultural-land",
    indicator: WB.agri_land,
    countries: ["BRA", "IDN", "VNM", "CHN"],
    years: [2000, 2022],
    note: "The same four countries as forest-cover, so a mixed chart can put the two side by side and ask what one explains about the other.",
  },
  {
    id: "electricity-access",
    indicator: WB.electricity_access,
    countries: ["NGA", "IND", "BGD", "KEN"],
    years: [2000, 2010, 2022],
    note: "A table with a row that reaches ~100 and a row that does not.",
  },
  {
    id: "population-65-plus",
    indicator: WB.pop_65_plus,
    countries: ["JPN", "ITA", "USA", "IND"],
    years: [1990, 2005, 2020],
    note: "Cambridge 5 Test 1 is this shape: three or four countries, ageing, over decades.",
  },
  // ── The second wave ──────────────────────────────────────────────────────
  // Task 1 shipped six topics per type, which is the floor. These take it to
  // fourteen, and each one was chosen for something a reader has to *notice* —
  // a crossover, an exception, a ranking that reorders — because a chart with
  // no feature in it drills reading speed rather than English.
  {
    id: "health-spending",
    indicator: WB.health_pct_gdp,
    countries: ["USA", "DEU", "GBR", "IND"],
    years: [2010, 2021],
    note: "Bar chart. The United States is an outlier large enough that the other three bars have to be grouped to say anything.",
  },
  {
    id: "education-spending",
    indicator: WB.education_pct_gdp,
    countries: ["BRA", "DEU", "KOR", "GBR"],
    years: [2015, 2020],
    note: "Bar chart. Brazil spends a larger share than Germany, which is the fact that stops this being a rich/poor ranking. Indonesia was the obvious fourth and is deliberately not here: its series drops from 3.58 to 1.21 between 2015 and 2016 on a change of method, and a chart of that would teach a candidate to describe a two-thirds cut in school funding that never happened.",
  },
  {
    id: "high-tech-exports",
    indicator: WB.high_tech_exports,
    countries: ["KOR", "DEU", "PHL", "BRA"],
    years: [2017, 2021],
    note: "Bar chart. The Philippines sits with Korea rather than with Brazil — the surprise that has to survive into the overview.",
  },
  {
    id: "tourist-arrivals",
    indicator: WB.tourist_arrivals,
    countries: ["FRA", "ESP", "TUR", "JPN"],
    years: [2010, 2019],
    note: "Bar chart. Japan's arrivals multiply while France's barely move: the biggest absolute figure and the biggest growth are different countries. The chart must print the indicator's own name — this series counts arrivals *at frontiers*, so France is 218 million against the 90 million usually quoted for overnight tourists, and a title that says only 'tourists' would look like a fabricated figure to anyone who knows the other number.",
  },
  {
    id: "unemployment",
    indicator: WB.unemployment,
    countries: ["ZAF", "ESP", "BRA", "DEU"],
    years: [2010, 2022],
    note: "Bar chart. Germany falls while South Africa rises — opposite directions in one picture.",
  },
  {
    id: "fertility-rate",
    indicator: WB.fertility,
    countries: ["NGA", "IND", "BRA", "KOR"],
    years: [2000, 2022],
    note: "Bar chart. Korea drops below one, which is a number a candidate has to be careful not to round to 'about one child'.",
  },
  {
    id: "rural-population",
    indicator: WB.rural_pct,
    countries: ["IND", "CHN", "NGA", "BRA"],
    years: [2000, 2022],
    note: "Bar chart. China crosses from majority-rural to minority-rural inside the period; the others do not.",
  },
  {
    id: "gdp-per-capita",
    indicator: WB.gdp_per_capita,
    countries: ["KOR", "POL", "BRA", "NGA"],
    years: [2000, 2022],
    note: "Bar chart. Poland overtakes Brazil — a reordering, which is the one thing a two-period bar chart can show that a single-period one cannot.",
  },
  {
    id: "infant-mortality",
    indicator: WB.infant_mortality,
    countries: ["IND", "BRA", "NGA", "CHN"],
    years: [1990, 2000, 2010, 2022],
    note: "Line graph. Four falling lines, and the gap between them widening — a decline is not automatically convergence.",
  },
  {
    id: "broadband",
    indicator: WB.broadband,
    countries: ["KOR", "DEU", "BRA", "IND"],
    years: [2005, 2010, 2015, 2022],
    note: "Line graph. Korea flattens near saturation while Germany keeps climbing and passes it.",
  },
  {
    id: "air-passengers",
    indicator: WB.air_passengers,
    countries: ["CHN", "USA", "GBR"],
    years: [2000, 2005, 2010, 2015, 2019],
    note: "Line graph. China crosses the United States: the classic crossover, on figures in the hundreds of millions.",
  },
  {
    id: "secondary-enrolment",
    indicator: WB.secondary_enrolment,
    countries: ["MEX", "ZAF", "IND"],
    years: [2000, 2010, 2020],
    note: "Line graph. Another gross ratio that can exceed 100 — Mexico and South Africa both pass it by 2020 and India does not — so it drills the trap the tertiary table sets a second time. Brazil was the obvious third and has no 2000 or 2010 observation; the fetcher refused it rather than drawing a hole.",
  },
  {
    id: "trade-share",
    indicator: WB.trade_pct_gdp,
    countries: ["DEU", "CHN", "USA"],
    years: [2000, 2005, 2010, 2015, 2020],
    note: "Line graph. China peaks in the middle of the period and falls back — non-monotonic, so a start-to-end reading gets it wrong.",
  },
  {
    id: "female-labour",
    indicator: WB.female_labour,
    countries: ["JPN", "DEU", "BRA", "IND"],
    years: [2000, 2010, 2022],
    note: "Line graph. India falls while the other three rise: one line going the other way is the feature.",
  },
  {
    id: "cereal-yield",
    indicator: WB.cereal_yield,
    countries: ["CHN", "USA", "IND", "NGA"],
    years: [1990, 2000, 2010, 2020],
    note: "Line graph. Yields in kilograms per hectare — an axis that is not a percentage, which most of the corpus is.",
  },
  {
    id: "co2-total",
    indicator: WB.co2_total,
    countries: ["CHN", "USA", "IND", "DEU"],
    years: [2000, 2010, 2020],
    note: "Line graph. Total emissions rather than per person, so it disagrees with the per-capita chart — the pair a mixed question is built on.",
  },
  {
    id: "import-mix-germany",
    indicator: WB.imports_manufactures,
    also: {
      food: WB.imports_food,
      fuels: WB.imports_fuels,
      ores: WB.imports_ores,
      agriculturalRaw: WB.imports_agri_raw,
    },
    countries: ["DEU"],
    years: [2022],
    residual: "unclassified",
    combine: { rawMaterials: ["ores", "agriculturalRaw"] },
    note: "Pie. Merchandise imports by category. Ores and agricultural raw materials are each too thin to label, so they are merged by the script rather than in the drill.",
  },
  {
    id: "import-mix-india",
    indicator: WB.imports_manufactures,
    also: {
      food: WB.imports_food,
      fuels: WB.imports_fuels,
      ores: WB.imports_ores,
      agriculturalRaw: WB.imports_agri_raw,
    },
    countries: ["IND"],
    years: [2022],
    residual: "unclassified",
    combine: { rawMaterials: ["ores", "agriculturalRaw"] },
    note: "Pie. The same five categories as Germany's, with fuels many times larger — the pair that makes a comparison possible.",
  },
  {
    id: "land-use",
    indicator: WB.agri_land,
    also: { forest: WB.forest_pct },
    countries: ["BRA", "GBR"],
    years: [2022],
    residual: "otherLand",
    note: "Pie. Farmland, forest and everything else. The residual is real land — desert, ice, water, built-up — not a rounding gap.",
  },
  {
    id: "electricity-germany-india",
    indicator: WB.elec_coal,
    also: {
      gas: WB.elec_gas,
      nuclear: WB.elec_nuclear,
      hydro: WB.elec_hydro,
      otherRenewables: WB.elec_other_renew,
      oil: WB.elec_oil,
    },
    countries: ["DEU", "IND"],
    years: [2015],
    residual: "other",
    combine: { oilAndOther: ["oil", "other"] },
    note: "Pie. Coal dominates both, and everything under it is arranged differently — the comparison France and Brazil cannot make.",
  },
  {
    id: "employment-brazil-nigeria",
    indicator: WB.employ_agriculture,
    also: { industry: WB.employ_industry, services: WB.employ_services },
    countries: ["BRA", "NGA"],
    years: [2022],
    note: "Pie. Two middle-income countries whose service shares are close and whose farming shares are not.",
  },
  {
    id: "age-structure-india-germany",
    indicator: WB.pop_0_14,
    also: { working: WB.pop_15_64, older: WB.pop_65_plus },
    countries: ["IND", "DEU"],
    years: [2022],
    note: "Pie. The working-age slice is nearly identical in both and the other two are not, which is the finding a careless reading misses.",
  },
  {
    id: "country-water-use-2",
    indicator: WB.water_agriculture,
    also: { industry: WB.water_industry, municipal: WB.water_municipal },
    countries: ["USA", "EGY"],
    years: [2022],
    note: "Pie. Egypt is almost entirely agricultural; the United States splits between farming and industry.",
  },
  {
    id: "drinking-water",
    indicator: WB.drinking_water,
    countries: ["NGA", "IND", "BGD", "KEN", "BRA"],
    years: [2000, 2010, 2022],
    note: "Table. Five rows that all rise, one of which starts and finishes last.",
  },
  {
    id: "sanitation",
    indicator: WB.sanitation,
    countries: ["NGA", "IND", "BGD", "KEN", "BRA"],
    years: [2000, 2010, 2022],
    note: "Table. The same five countries as drinking water, and India moves very differently on the two — the mixed pair.",
  },
  {
    id: "renewable-energy-share",
    indicator: WB.renewable_energy,
    countries: ["BRA", "DEU", "IND", "GBR", "NGA"],
    years: [2000, 2010, 2020],
    note: "Table. Renewables in *final energy consumption*, not electricity, so Nigeria leads on firewood — a top row that means the opposite of what it looks like.",
  },
  {
    id: "urban-growth",
    indicator: WB.urban_growth,
    countries: ["NGA", "IND", "BRA", "CHN"],
    years: [2000, 2010, 2022],
    note: "Table. A rate of change rather than a level: the numbers fall while the cities grow, which is the trap.",
  },
  {
    id: "gni-per-capita",
    indicator: WB.gni_per_capita,
    countries: ["KOR", "POL", "BRA", "NGA", "IND"],
    years: [2010, 2016, 2022],
    note: "Table. Figures in dollars over three decades, where the proportional rise and the absolute rise rank the rows differently.",
  },
  {
    id: "researchers",
    indicator: WB.researchers,
    countries: ["KOR", "DEU", "POL", "TUR"],
    years: [2010, 2020],
    note: "Table. Researchers per million people, beside the R&D spending bar chart — the mixed pair asking whether money and people move together.",
  },
  {
    id: "electricity-access-rural",
    indicator: WB.electricity_access_rural,
    countries: ["NGA", "IND", "BGD", "KEN"],
    years: [2000, 2010, 2022],
    note: "Table. Rural access beside total access: the same four countries, and the gap between the two tables is the story.",
  },
  {
    id: "child-mortality",
    indicator: WB.child_mortality,
    countries: ["NGA", "KEN", "IND", "BGD", "BRA"],
    years: [2000, 2010, 2022],
    note: "Table. Fifteen numbers that all fall, with India crossing below Bangladesh on the way down — the reordering a row-by-row reading walks straight past.",
  },
];
