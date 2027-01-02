import type { Lesson } from "./lesson";

/**
 * Two lessons to start from. Every fact carries the page it came from. What the city had decided
 * is given with its date, because it was still moving when this was written.
 */
const APA = "https://planning.org/awards/2020/excellence/memphis-3-0/";
const CNU = "https://cnu.org/node/7936";
const UPDATE = "https://memphistn.gov/memphis-3-0-comprehensive-plan-five-year-update-to-focus-on-zoning-and-new-community-investments/";
const MAY = "https://memphistn.gov/wp-content/uploads/2026/05/P-Z-Memphis-3.0-Update-52626.pdf";

export const STARTERS: Lesson[] = [
  {
    v: 1,
    id: "build-up-your-block",
    title: "Build up your block",
    blurb: "What the Memphis 3.0 plan means by anchors, and what happens when you plan one street yourself.",
    by: "Starter lesson",
    minutes: 12,
    objectives: ["Say what an anchor is", "Tell Nurture, Accelerate and Sustain apart", "Weigh one neighbor's gain against another's worry"],
    steps: [
      { type: "say", who: "flatcap_grandpa", text: "People keep saying the city has a plan for my corner. I have been on this corner forty years. Before anybody plans it, I would like to know what the words mean." },
      { type: "learn", title: "A plan for the third century", text: "Memphis turned 200 in 2019. That year it adopted Memphis 3.0, a plan for how the city should grow.\n\nIts short version is “build up, not out”: put new investment into places the city already has, and spend less on stretching the edges.", source: "Congress for the New Urbanism", link: CNU },
      { type: "learn", title: "Anchors", text: "The plan puts its effort into anchors. An anchor is a place where life already gathers.\n\nSome serve the whole city, like Downtown. Some serve a neighborhood, like one busy corner people can walk to.", source: "Congress for the New Urbanism", link: CNU },
      { type: "ask", text: "Which of these is the best example of a neighborhood anchor?", options: [
        { text: "A corner with a few shops, a church and a bus stop, in the middle of where people live", right: true, why: "Yes. People already gather there, and many can reach it on foot." },
        { text: "An empty field at the edge of the county", right: false, why: "That would be building out. Nobody gathers there yet." },
        { text: "A highway ramp", right: false, why: "Plenty of people pass it, but nobody spends time there." },
      ] },
      { type: "learn", title: "Three ways to help a place", text: "Each anchor gets one of three approaches.\n\nNurture: the place has lost ground and needs steadying, mostly with public money.\n\nAccelerate: good change has already started and needs a push, often public money first and private money after.\n\nSustain: the place works, so support what is already there.", source: "American Planning Association", link: APA },
      { type: "sort", text: "Which approach fits each corner?", groups: ["Nurture", "Accelerate", "Sustain"], items: [
        { text: "Half the storefronts have been empty for years, and no builder has called.", group: 0, why: "It has declined, and private money is not coming by itself. That is Nurture." },
        { text: "Two cafés opened last year and a builder is asking about the old warehouse.", group: 1, why: "Change is already under way and could use support. That is Accelerate." },
        { text: "Full shops, steady neighbors, and everybody says: keep it like this.", group: 2, why: "The aim is to support what is there. That is Sustain." },
      ] },
      { type: "build", title: "Your turn: a tired corner", text: "Two houses, two empty lots and a parking lot. Make it a place people can live near and walk to, and keep at least a little green. Then listen to the neighbors below.", start: { lots: ["house", "vacant", "parking", "vacant", "house"], street: { trees: false, crossing: false, bus: false } }, allowed: ["vacant", "house", "cottages", "townhomes", "flats", "mixed", "shops", "grocery", "clinic", "park", "parking"], goals: [
        { meter: "homes", is: "least", value: 14 },
        { meter: "needs", is: "least", value: 3 },
        { meter: "walk", is: "least", value: 75 },
        { meter: "green", is: "least", value: 40 },
      ] },
      { type: "poll", text: "Somebody on that block was probably still worried. Whose worry should count the most?", options: ["People who own homes there now", "People who rent or want to move in", "The businesses", "People who cannot drive", "All of them the same"] },
      { type: "write", text: "Think of a real corner near you. What is one thing it should keep, and one thing it needs?" },
      { type: "visit", place: "crosstown", text: "Crosstown Concourse is a huge old building in the middle of the city that was brought back to life. Take a walk around it and look at how many different things share one address." },
    ],
  },
  {
    v: 1,
    id: "what-zoning-does",
    title: "What zoning does",
    blurb: "Plan the same street under two sets of rules, and see what a rule can and cannot do.",
    by: "Starter lesson",
    minutes: 10,
    objectives: ["Tell a plan apart from a zoning rule", "Show how a rule changes what can be built", "Know where to check what has been decided"],
    steps: [
      { type: "learn", title: "The plan and the rules", text: "A plan says where a city wants to go. Zoning is the rulebook that says what may be built on each piece of land: what kind of building, how tall, for what use.\n\nIf the two disagree, the plan is only a wish.", source: "General planning practice. Have the office check this wording.", link: "" },
      { type: "build", title: "Rules A: houses only", text: "Under these rules a lot may hold a house, a park or nothing. Get as many homes as you can.", start: { lots: ["house", "vacant", "vacant", "vacant", "house"], street: { trees: true, crossing: false, bus: false } }, allowed: ["vacant", "house", "park"], goals: [{ meter: "homes", is: "least", value: 5 }] },
      { type: "build", title: "Rules B: a mix, up to three floors", text: "The same street with different rules. Cottages, townhomes and corner shops are allowed now, but nothing above three floors. Try for more homes and somewhere to shop, and keep some green.", start: { lots: ["house", "vacant", "vacant", "vacant", "house"], street: { trees: true, crossing: false, bus: false } }, allowed: ["vacant", "house", "cottages", "townhomes", "shops", "park"], goals: [
        { meter: "homes", is: "least", value: 10 },
        { meter: "needs", is: "least", value: 2 },
        { meter: "green", is: "least", value: 45 },
      ] },
      { type: "ask", text: "You changed the rules from A to B. What did that do by itself?", options: [
        { text: "It built new homes", right: false, why: "A rule builds nothing. An owner still has to want to, and have the money." },
        { text: "It allowed more kinds of buildings", right: true, why: "Right. Zoning opens or closes a door. Somebody still has to walk through it." },
        { text: "It made the owners sell", right: false, why: "Changing what may be built does not by itself make anyone sell." },
      ] },
      { type: "say", who: "church_hat_lady", text: "If they let apartments go up beside me, I lose the street I paid for. I do not want to be the last house standing." },
      { type: "say", who: "scrubs_nurse", text: "And if nothing but houses can be built, people like me keep moving farther out. I would like to live near my job." },
      { type: "poll", text: "If you had to pick rules for that street, which would you choose?", options: ["Rules A: houses only", "Rules B: a mix, up to three floors", "Something in between", "I would want to hear more first"] },
      { type: "learn", title: "What is going on in Memphis", text: "The five-year update of Memphis 3.0 works on three things together: the plan, the zoning map and the zoning code.\n\nIn May 2026 the City Council was told that public hearings were aimed for August, with January 1, 2027 recommended as the start date for the new code. Some residents support the changes and some are organized against them.\n\nThis may have changed since. Check with the Division of Planning and Development for what was decided.", source: "City of Memphis, council update of May 26, 2026", link: MAY },
      { type: "ask", text: "You hear that your street has been rezoned. What is the best first step?", options: [
        { text: "Believe the post that told you", right: false, why: "It might be right, but rules change and posts get old." },
        { text: "Look up your address with the planning office", right: true, why: "Yes. The office keeps the official map and can say which rules apply today." },
        { text: "Wait and see", right: false, why: "Hearings have dates. Waiting can mean missing the chance to speak." },
      ] },
      { type: "write", text: "What question would you ask at a public hearing about your street?" },
      { type: "learn", title: "Read more", text: "The city explains what the five-year update covers and how residents can take part.", source: "City of Memphis", link: UPDATE },
    ],
  },
];
