/**
 * Article bodies.
 *
 * PLACEHOLDER PROSE — written for this shell, not reproduced from the
 * publication named on the card. Sourcing (own rewrite / licensed text /
 * excerpt + link-out) is still undecided; the reader is built for full text
 * either way, so only this file changes when that call is made.
 */

export interface ArticleBody {
  /** Paragraphs of running text. The reader tokenises these into words. */
  paragraphs: string[];
  /** Optional subheads, keyed by the paragraph index they sit above. */
  subheads?: Record<number, string>;
}

export const ARTICLE_BODIES: Record<string, ArticleBody> = {
  "rivers-running-dry": {
    subheads: {
      4: "The arithmetic of a closed basin",
      8: "Efficiency is not the same as saving",
    },
    paragraphs: [
      "Stand on the bridge at San Luis Río Colorado on almost any day of the year and you will see one of the strangest sights in North American geography: a great river with no water in it. The Colorado drains a basin the size of France, gathers the snowmelt of seven states, and then, some ninety miles short of the Gulf of California, simply stops. What reaches the delta is sand.",
      "This is no longer unusual. The Indus reaches the Arabian Sea in volume only during the monsoon. The Yellow river failed to reach the Bohai Sea on 226 days in 1997. Australia's Murray ran dry at its mouth for most of a decade. Hydrologists have a bloodless term for a river whose water is entirely spoken for before it finishes its journey — a closed basin — and the number of them is growing.",
      "The scale is easy to underestimate because rivers are famous and aquifers are not. Roughly a third of humanity now lives in a basin where withdrawals exceed what the river reliably delivers in a dry year. In those places the shortfall is not met by rain. It is met by pumping, by drawing down reservoirs, or by quietly failing to deliver water that someone downstream was promised on paper.",
      "It is tempting to file all of this under climate change, and warming has certainly made it worse. But the primary cause is simpler and older. Irrigated agriculture consumes about seven of every ten litres humans take from rivers, and it consumes them in the most final way available: the water leaves as vapour through the leaves of a crop and does not come back to the channel. A city, by contrast, returns most of what it borrows.",
      "A basin's water budget is unforgiving in a way that a national budget is not. There is no deficit financing, only borrowing from storage — and storage means either a reservoir, which is visible and politically contested, or an aquifer, which is neither. Between 2002 and 2022 the GRACE satellites, which detect groundwater by weighing the ground from orbit, watched the aquifers under the Indus plain, the North China plain and California's Central Valley lose mass year after year. The pumping had been invisible from the ground precisely because it was working.",
      "China's response to the Yellow river cut-offs is the most instructive case, partly because it worked. After 1999 Beijing imposed a basin-wide allocation on the eight provinces along the river, enforced from a single control centre with the authority to order upstream reservoirs to release water. The river has reached the sea every year since. The cost was a degree of central control over provincial water use that few federal systems could contemplate.",
      "The Colorado has spent a century trying to reach a comparable arrangement and has not managed it. The compact that divides the river was signed in 1922, during the wettest run of years in the basin's recorded history, and it allocated more water than the river has since produced in an average year. Every renegotiation has run into the same wall: the compact's arithmetic assumes a river that no longer exists, and each state's share is written into law.",
      "Warming multiplies these errors rather than creating them. Snowpack that once released its water slowly through the spring now melts earlier and faster, which pushes the flow past the reservoirs at the wrong moment. Soils that begin the season drier absorb more of what does arrive. And the reservoirs themselves lose an increasing amount to evaporation — Lake Mead and Lake Powell together give up roughly a million acre-feet a year to the air, more than the state of Nevada is entitled to draw.",
      "The obvious remedy is to irrigate more efficiently, and for thirty years that is what governments have subsidised. Drip lines replaced flood ditches; canals were lined; sprinklers were fitted with low-pressure heads. The engineering worked. The hydrology did not follow. In basin after basin, total consumption rose after efficiency improved, because the water a farmer no longer wasted was water the farmer could now use to plant more land, or a thirstier and more valuable crop.",
      "This is not a paradox so much as a category error. Flood irrigation is wasteful at the level of the field, but much of what it wastes seeps back to the aquifer or returns to the river, where someone else uses it. Efficiency does not create water; it moves the losses from a place where they were recoverable to a place where they are not. Measured at the basin scale — the only scale that matters to a delta — a well-run drip system can consume more than the ditch it replaced.",
      "What actually reduces consumption is duller and less popular: a hard cap on the volume consumed, monitored at the farm, with the freedom to trade the entitlement. Australia rebuilt the Murray-Darling on roughly this model after the millennium drought, buying back entitlements from willing sellers and capping the rest. It is expensive, it is litigated continuously, and it remains the only large basin in the world where the environment holds legal water rights of its own and can spend them.",
      "Those rights bought one of the more remarkable experiments in river management. In 2014 the United States and Mexico agreed to release a pulse of water from Morelos Dam and let it run at the delta — not enough to restore the Colorado, but enough to mimic a spring flood for eight weeks. Cottonwood and willow seedlings germinated across the floodplain. Birds returned in numbers no one had recorded in fifty years. For a few days in May the river reached the sea.",
      "It has not done so since. But the pulse settled an argument that had run for decades, because it demonstrated that the delta was dormant rather than dead, and that the water required to wake it was a rounding error against what the basin allocates every year to alfalfa. The obstacle was never hydrological. It was that no one had written the delta into the ledger.",
    ],
  },
};
