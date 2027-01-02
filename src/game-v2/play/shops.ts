import type { RESIDENTS } from "../assets/cast";
import { BUTTERMILK, DOZEN, GLAZED, HOLES, MAPLE, ORLEANS, type Donut } from "./donuts";
import { LANDMARKS, SITES, sitePoint, siteFrame, type SiteId } from "../world/map";

export type ShopId =
  | "ikes" | "superd" | "seessels" | "bigstar" | "gibsons" | "fourway" | "arcade" | "cherokee" | "imperial"
  | "crosstown" | "clayborn" | "mason" | "museum" | "sun" | "stax" | "royal" | "peabody" | "shoe" | "mendenhall"
  | "graceland" | "woodruff" | "slavehaven";

/** How a place is laid out inside. */
export type ShopStyle = "store" | "grocery" | "diner" | "lanes" | "hall" | "church" | "museum" | "studio" | "hotel" | "home";

/** What it looks like on the shelf. */
export type Form = "box" | "can" | "flat" | "bag" | "record";
export type Ware = { id: string; name: string; price: number; back: string; ink: string; form: Form; line: string; /** Seconds it keeps him going, if he can eat it. */ eat?: number; /** Donuts: how each one in it looks. They go in his hand, to be eaten a bite at a time. */ donuts?: Donut[] };
export type Shelf = { name: string; wares: Ware[] };
export type Fact = { title: string; text: string };
export type ShopDef = {
  id: ShopId;
  name: string;
  style: ShopStyle;
  /** What the street door says. */
  door: string;
  look: { floor: [string, string]; wall: number; trim: number; neon: string };
  keeper: { name: string; art: keyof typeof RESIDENTS; hello: string[] };
  shelves: Shelf[];
  facts: Fact[];
  /** A grocery's own colours, for its baskets, carts and checkouts. */
  paint?: number;
  /** Who is on the other lanes, in this order: butcher, baker, lanes two and three, and whoever minds the self-checkouts. */
  crew?: (keyof typeof RESIDENTS)[];
};

const w = (name: string, price: number, back: string, ink: string, form: Form, line: string, eat?: number): Ware => ({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, price, back, ink, form, line, ...(eat ? { eat } : {}) });
const dn = (ware: Ware, donuts: Donut[]): Ware => ({ ...ware, donuts });
const shelf = (name: string, ...wares: Ware[]): Shelf => ({ name, wares });

const CANDY = shelf("Candy", w("Penny Candy", 1, "#ff7ab0", "#ffffff", "bag", "A little white bag, twisted shut. The clerk lets you point.", 30), w("Peanut Brittle", 2, "#c8892e", "#fff3d0", "box", "Made to break. Mind your teeth.", 60), w("Moon Cookie", 1, "#4a2c18", "#ffd98a", "flat", "Marshmallow between two cookies, dipped in chocolate.", 45));
const SODA = shelf("Cold drinks", w("Grape Soda", 1, "#6a2ea0", "#ffffff", "can", "So cold it hurts, so purple it stains.", 45), w("Peach Soda", 1, "#ff9a4a", "#5a1a00", "can", "Tastes like July.", 45), w("Red Cream Soda", 1, "#c8202c", "#ffe9c0", "can", "Goes with a cookout like it was invented for one.", 45));
const BREAKFAST = shelf("Breakfast & snacks", w("Corn Flakes", 3, "#ffb52e", "#a01a1a", "box", "Sugar bowl not included.", 60), w("Hominy Grits", 2, "#f4ecd8", "#1f4a9a", "bag", "Butter and salt. We can talk about sugar another day.", 90), w("Pork Rinds", 1, "#d8402a", "#fff0c0", "bag", "Barbecue. Lick your fingers after.", 45));
const HOUSEHOLD = shelf("Household", w("Dish Soap", 2, "#3ab0e0", "#ffffff", "can", "Whoever cooked doesn't wash. That's the law."), w("Paper Towels", 2, "#f4f6f8", "#2a6ab0", "can", "You'll need these for the ribs."), w("Laundry Powder", 5, "#ff7a2a", "#1a2a6a", "box", "Big enough to stand on."));
const RECORDS = (a: Ware, b: Ware, c: Ware) => shelf("Records", a, b, c);

export const SHOPS: ShopDef[] = [
  {
    id: "ikes",
    name: "Ike's",
    style: "store",
    door: "Go in to Ike's",
    look: { floor: ["#e8e2d2", "#2f62b8"], wall: 0xf0e6c8, trim: 0x1f5fd0, neon: "#ffd23a" },
    keeper: { name: "Miss Earline", art: "churchHat", hello: ["Welcome to Ike's, baby. If we don't have it, you don't need it.", "Baskets are by the door. Everything's marked down, and it was cheap to start with.", "Aisle two for school, aisle three for your head, and candy's by the register where it can tempt you."] },
    shelves: [
      shelf("Hair & beauty", w("Pressing Oil", 3, "#1f7a4a", "#ffe08a", "can", "A little on the comb, a lot of patience."), w("Pink Hair Rollers", 2, "#ff86b8", "#ffffff", "bag", "Two dozen. Sleep pretty."), w("Bay Rum Aftershave", 4, "#8a5a24", "#fff0cc", "can", "Granddaddy's Sunday smell.")),
      shelf("School supplies", w("Composition Book", 1, "#22242a", "#ffffff", "box", "A hundred sheets, wide ruled. Write something down."), w("Crayons, 24", 2, "#ffc82e", "#1f5a2a", "box", "The big box, with the good green."), w("Lunch Box", 6, "#2a6ad0", "#ffe14a", "box", "Tin, with a thermos that always leaks.")),
      shelf("Toys", w("Yo-Yo", 2, "#e0262a", "#ffffff", "flat", "Walk the dog. Round the world. Mind the lamp."), w("Jacks & Ball", 1, "#35b0a8", "#ffffff", "bag", "Onesies, twosies, threesies."), w("Model Riverboat", 9, "#a02a2a", "#fff3d8", "box", "Glue not included, and they mean it.")),
      shelf("Medicine", w("Cough Drops", 1, "#2a8a4a", "#ffffff", "box", "Menthol. Good for a voice before choir."), w("Chest Rub", 3, "#1c4a9a", "#bfe8ff", "can", "Grandmama's cure for everything."), w("Bandages", 2, "#e8c8a0", "#9a2a2a", "box", "For knees that met the sidewalk.")),
      shelf("Housewares", w("Church Fan", 1, "#f4e6c0", "#7a1f1f", "flat", "Cardboard and a flat stick. The first air conditioning."), w("Box Fan", 14, "#7ab0d8", "#10304a", "box", "Put it in the window and thank God."), w("Barbecue Tongs", 4, "#38404a", "#ff8a3a", "flat", "Long enough to stand back.")),
      shelf("Records & radio", w("Transistor Radio", 12, "#d8402a", "#fff0d0", "box", "Fits in a shirt pocket. Picks up everything on the river."), w("Soul 45", 1, "#15151a", "#ffd23a", "record", "One good song a side."), w("Blank Cassettes", 3, "#f0f0f0", "#1f5fd0", "box", "For taping the radio. Hush while it's recording.")),
      CANDY,
      SODA,
    ],
    facts: [
      { title: "Ike's Deep Discount", text: "Ike's was the deep-discount sister of Super D, both of them Memphis's own drugstore chains. Pile it high, sell it cheap." },
      { title: "What a drugstore was", text: "You could fill a prescription, buy shoelaces, get a cold drink and hear the news about everybody on your street, all in one stop." },
    ],
  },
  {
    id: "superd",
    name: "Super D Drugs",
    style: "store",
    door: "Go in to Super D",
    look: { floor: ["#f0ece2", "#c8323a"], wall: 0xf6f0e4, trim: 0xe0262a, neon: "#ff3b3b" },
    keeper: { name: "Mr. Dupree", art: "guayabera", hello: ["Super D, filling prescriptions and minding everybody's business.", "Pharmacist's in the back. The good magazines are up front.", "You're Benji? My granddaughter has your shirt."] },
    shelves: [
      shelf("Pharmacy", w("Aspirin", 2, "#f2f2f2", "#c8202c", "can", "Take two and turn the music down."), w("Vitamins", 5, "#ffb02e", "#4a2a00", "can", "One a day. Not a candy."), w("Stomach Mints", 1, "#8ad0b0", "#0a4a34", "box", "For after the ribs.")),
      shelf("Magazines", w("Crossword Book", 2, "#f4e04a", "#1a1a1a", "flat", "Seven letters: city on the river."), w("Comic Book", 1, "#e02a5a", "#fff34a", "flat", "Read it in the aisle, everybody does."), w("Road Map of Tennessee", 1, "#3a9a5a", "#ffffff", "flat", "It will never fold back the same way.")),
      shelf("Photo counter", w("Flash Cubes", 2, "#4a5a9a", "#ffffff", "box", "Four flashes, four people blinking."), w("Roll of Film, 24", 4, "#ffcc00", "#c8202c", "can", "Back in three days. Order doubles."), w("Photo Album", 6, "#7a3a2a", "#ffe0a0", "box", "Sticky pages. Forever.")),
      shelf("Seasonal", w("Beach Ball", 2, "#2aa8e0", "#ffffff", "bag", "Take it to Adventure River."), w("Snow Shovel", 8, "#6a7a8a", "#ffffff", "flat", "Memphis buys these once every ten years, all on the same day."), w("String of Lights", 3, "#1f7a3a", "#ffd23a", "box", "One goes out, they all go out.")),
      shelf("Bath", w("Bar Soap, 3", 2, "#f8c8d8", "#8a2a4a", "box", "Smells like a clean cousin."), w("Bubble Bath", 2, "#ff9ad0", "#ffffff", "can", "Half the bottle, every time."), w("Shoe Polish", 2, "#2a1a12", "#ffd98a", "can", "Sunday starts on Saturday night.")),
      shelf("Cards & gifts", w("Birthday Card", 1, "#ffd84a", "#c82a6a", "flat", "Put a five in it."), w("Box of Chocolates", 5, "#a01a3a", "#ffe0c0", "box", "The map in the lid lies.", 90), w("Memphis Postcard", 1, "#ff8a4a", "#2a1a5a", "flat", "The bridge at sunset. Wish you were here.")),
      CANDY,
      SODA,
    ],
    facts: [{ title: "Super D", text: SITES.superd.text }, { title: "Look up", text: "The red block letters on the front were how you gave directions: turn left at the Super D." }],
  },
  {
    id: "seessels",
    name: "Seessel's",
    style: "grocery",
    door: "Go in to Seessel's",
    look: { floor: ["#f2ece6", "#e2d8d2"], wall: 0xf6ece8, trim: 0x3a8a7a, neon: "#ff8ab0" },
    paint: 0xc4355f,
    crew: ["uncle", "pixie", "lavender", "student", "reader"],
    keeper: { name: "Miss Loretta", art: "sundress", hello: ["Welcome to Seessel's. The bakery just put out the cakes.", "Bag boy will carry that to your car. That's how we do.", "The butcher will cut it how you like. Just ask nice."] },
    shelves: [
      shelf("Produce", w("Ripley Tomatoes", 3, "#d83a2a", "#ffffff", "bag", "West Tennessee's best. Slice, salt, stand over the sink.", 60), w("Collard Greens", 2, "#2a6a2a", "#e8ffd0", "bag", "Two bunches. They cook down.", 60), w("Georgia Peaches", 3, "#ffa86a", "#7a2a10", "bag", "Lean over when you bite.", 60)),
      shelf("Bakery", w("Caramel Cake", 9, "#c88a3a", "#fff3d8", "box", "Three layers, burnt-sugar icing. Somebody's birthday somewhere.", 180), w("Dinner Rolls", 2, "#e8b870", "#5a2a10", "bag", "Butter them while they're hot.", 60), w("Pecan Pie", 7, "#7a4418", "#ffe0a0", "flat", "One slice. Then the other slice.", 150)),
      shelf("Meat counter", w("Slab of Ribs", 12, "#a8302a", "#ffffff", "flat", "Dry rub or wet, that's between you and your family."), w("Country Ham", 14, "#c86a5a", "#fff0e0", "bag", "Salt-cured. Soak it first."), w("Smoked Sausage", 5, "#7a2a1a", "#ffd98a", "bag", "For red beans or for right now.")),
      shelf("Baking", w("Corn Meal", 2, "#ffe07a", "#7a3a00", "bag", "White or yellow is a family argument."), w("Self-Rising Flour", 2, "#f4f4f4", "#1f4a9a", "bag", "Biscuit insurance."), w("Sorghum", 4, "#5a2a10", "#ffcf7a", "can", "Slow as anything, and worth it.")),
      shelf("Dairy", w("Buttermilk", 2, "#f0f4e8", "#2a6a4a", "can", "For the chicken, the biscuits and the cornbread."), w("Sweet Butter", 2, "#fff0a0", "#a86a00", "box", "Real. Don't bring that other stuff."), w("Pimento Cheese", 3, "#ff9a3a", "#5a1a00", "can", "White bread, crusts off.", 60)),
      shelf("Canned", w("Black-Eyed Peas", 1, "#3a2a5a", "#ffe8c0", "can", "New Year's Day, every year."), w("Hot Sauce", 1, "#d81a1a", "#ffffff", "can", "Three drops. All right, ten."), w("Sweet Potatoes", 1, "#d8702a", "#ffffff", "can", "There's a pie in there.")),
      CANDY,
      SODA,
      BREAKFAST,
      HOUSEHOLD,
    ],
    facts: [{ title: "Seessel's", text: SITES.seessels.text }, { title: "The bag boys", text: "They carried your groceries to the car and would not take a tip, or said so the first time." }],
  },
  {
    id: "bigstar",
    name: "Big Star",
    style: "grocery",
    door: "Go in to Big Star",
    look: { floor: ["#f2f2ee", "#d6dee6"], wall: 0xf2f0ea, trim: 0x0f62a4, neon: "#8fd0ff" },
    paint: 0x1a6fb0,
    crew: ["cornrows", "floral", "greenDress", "jersey", "flatcap"],
    keeper: { name: "Miss Patrice", art: "locs", hello: ["Welcome to Big Star. Get you a basket, baby, they're right by the door.", "Smokehouse is all the way in the back. Follow your nose.", "Yes, like the band. They got it from us, not the other way round."] },
    shelves: [
      shelf("Produce", w("Watermelon", 4, "#2f7a3a", "#ff5a6a", "bag", "Thump it. If it answers, take it home.", 90), w("Turnip Greens", 2, "#3a8a3a", "#f0ffd8", "bag", "Wash them twice. Then once more.", 60), w("Bananas", 1, "#ffdc3a", "#5a3a00", "bag", "Two days early or one day late.", 45)),
      shelf("Bakery", w("Sheet Cake", 8, "#ffffff", "#1a6fb0", "box", "They'll write a name on it while you wait.", 180), w("Sweet Potato Pie", 6, "#c8702a", "#fff0d0", "flat", "Tell people you made it. Nobody will ask.", 150), w("Honey Buns", 2, "#e0a050", "#5a2400", "bag", "Ten seconds in the microwave.", 60)),
      shelf("Smokehouse", w("Smoked Turkey Leg", 6, "#8a4a22", "#ffe0a8", "bag", "One for the greens. One for the ride home.", 120), w("Hickory Bacon", 5, "#c8483a", "#fff0e0", "flat", "The smoke is real. So is the grease."), w("Rib Tips", 7, "#7a1f14", "#ffcf8a", "box", "The best part, sold as the leftover part.", 120)),
      shelf("Baking", w("Pancake Mix", 3, "#ffd23a", "#7a1a1a", "box", "Just add water, and somebody to eat with."), w("Brown Sugar", 2, "#a8642a", "#fff0d8", "bag", "For the yams. For the ham. For the spoon."), w("Vegetable Shortening", 3, "#2a6ab0", "#ffffff", "can", "Save the can. Everybody saves the can.")),
      shelf("Dairy", w("Sweet Milk", 2, "#ffffff", "#1a6fb0", "can", "Cold as January."), w("Dozen Eggs", 2, "#e8dcc8", "#7a4a2a", "box", "Open the lid and check. You know to check."), w("Hoop Cheese", 4, "#ffa82a", "#8a1a1a", "flat", "Red wax, sharp knife, soda crackers.", 60)),
      shelf("Canned", w("Pinto Beans", 1, "#b06a3a", "#fff3d8", "can", "Supper by itself, with cornbread."), w("Potted Meat", 1, "#c82a3a", "#ffe8a0", "can", "Do not read the label.", 45), w("Tomato Soup", 1, "#d8301f", "#ffffff", "can", "For rain.", 60)),
      CANDY,
      SODA,
      BREAKFAST,
      HOUSEHOLD,
    ],
    facts: [
      { title: "Big Star, the store", text: "The chain began in 1937 with a grocery company in Virginia and spread across the South. In 1995 every Big Star in Memphis became a Super-Lo or a Piggly Wiggly." },
      { title: "Big Star, the band", text: "In 1971 four Memphis musicians stepped out of Ardent Studios for some air, looked at the grocery store's sign, and had a name. Their first album was called #1 Record." },
    ],
  },
  {
    id: "gibsons",
    name: "Gibson's Donuts",
    style: "diner",
    door: "Go in to Gibson's",
    look: { floor: ["#f4efe4", "#e07a9a"], wall: 0xfff1dc, trim: 0xd8262e, neon: "#ff4a4a" },
    keeper: { name: "Big Roy", art: "uncle", hello: ["Hot ones coming up. Sit anywhere.", "Buttermilk's gone by nine most days. You're lucky.", "Cops, nurses, preachers, night shift: everybody sits at this counter."] },
    shelves: [
      shelf("The donut case", dn(w("Glazed", 2, "#f0c070", "#ffffff", "flat", "Still warm. Nobody in Memphis stops at one.", 90), [GLAZED]), dn(w("Maple Bacon", 3, "#b8742a", "#5a1a10", "flat", "Breakfast, all of it, on one donut.", 120), [MAPLE]), dn(w("Buttermilk", 2, "#d89a4a", "#fff3d8", "flat", "The ugly one. The best one.", 100), [BUTTERMILK])),
      shelf("By the box", dn(w("A Dozen Mixed", 14, "#ffffff", "#d8262e", "box", "Carry it flat. Everybody at work will love you.", 300), DOZEN), dn(w("Donut Holes", 3, "#ffe0a0", "#8a4a10", "bag", "Don't count them.", 60), HOLES), dn(w("New Orleans", 3, "#8a5ac8", "#ffffff", "flat", "Cream-filled and powdered. Wear a dark shirt at your own risk.", 100), [ORLEANS])),
      shelf("Drinks", w("Black Coffee", 1, "#3a2010", "#ffe0b0", "can", "Refills until you leave.", 60), w("Chocolate Milk", 2, "#7a4a2a", "#ffffff", "can", "The right answer.", 60), w("Orange Juice", 2, "#ffa02a", "#ffffff", "can", "So you can say you had fruit.", 60)),
    ],
    facts: [{ title: "Gibson's", text: SITES.gibsons.text }],
  },
  {
    id: "fourway",
    name: "The Four Way",
    style: "diner",
    door: "Go in to the Four Way",
    look: { floor: ["#d8c4a0", "#8a4a2a"], wall: 0xf2dcb4, trim: 0x7a3a1a, neon: "#ffb04a" },
    keeper: { name: "Miss Patrice", art: "greenDress", hello: ["Sit down, sugar, before it gets cold.", "Meat and two, or meat and three if you're honest with yourself.", "Dr. King sat right in here. So did everybody from Stax, down the street."] },
    shelves: [
      shelf("Plates", w("Catfish Plate", 6, "#d8a04a", "#3a1a00", "flat", "Catfish, greens, yams and a square of cornbread. That will hold you all day.", 240), w("Fried Chicken Plate", 7, "#b8702a", "#fff0d0", "flat", "Crackles when you look at it.", 240), w("Turkey & Dressing", 7, "#8a5a34", "#ffe8c0", "flat", "Thanksgiving, on a weekday.", 240)),
      shelf("Sides", w("Macaroni & Cheese", 3, "#ffc02a", "#7a3a00", "flat", "Baked, with the corner piece.", 120), w("Turnip Greens", 3, "#2a5a2a", "#e0ffd0", "flat", "Drink what's left in the bowl.", 120), w("Fried Green Tomatoes", 3, "#7a9a2a", "#ffffff", "flat", "Tart and crisp.", 120)),
      shelf("Dessert", w("Lemon Icebox Pie", 4, "#ffe86a", "#8a6a00", "flat", "Cold, sharp and gone.", 120), w("Peach Cobbler", 4, "#e8803a", "#fff3d8", "flat", "You came for this. Everybody did.", 120), w("Sweet Tea", 1, "#a8602a", "#ffffff", "can", "Sweeter than you think, and you think sweet.", 60)),
    ],
    facts: [
      { title: "Since 1946", text: "Irene and Clint Cleaves opened the Four Way in 1946. During segregation it was one of the few places in Memphis where Black and white diners ate in the same room." },
      { title: "Who sat here", text: "Dr. King, Isaac Hayes, Aretha Franklin, and half the Stax payroll. The studio is a short walk away." },
    ],
  },
  {
    id: "arcade",
    name: "The Arcade Restaurant",
    style: "diner",
    door: "Go in to the Arcade",
    look: { floor: ["#f0ead8", "#2a8a80"], wall: 0xf8ecd0, trim: 0x2a9a90, neon: "#35e0d0" },
    keeper: { name: "Teddy", art: "flannel", hello: ["Counter or a booth? Booth in the back's the famous one.", "Sweet potato pancakes. I'm not asking, I'm telling.", "Trolley stops right outside, so take your time. There's another one."] },
    shelves: [
      shelf("Breakfast", w("Sweet Potato Pancakes", 9, "#d8782a", "#fff3d8", "flat", "A stack as big as your head.", 200), w("Country Ham & Eggs", 9, "#c85a4a", "#ffe86a", "flat", "With grits, which you will eat with butter.", 200), w("Biscuits & Gravy", 6, "#e8d8b8", "#5a3a1a", "flat", "A nap on a plate.", 180)),
      shelf("Lunch", w("Peanut Butter & Banana", 5, "#c8923a", "#3a1a00", "flat", "Fried in butter, like the man in the back booth had it.", 150), w("Pizza Slice", 4, "#d8402a", "#ffe08a", "flat", "They've been making it here a long time.", 120), w("Chocolate Shake", 4, "#5a3018", "#ffffff", "can", "Comes with the extra in the tin.", 90)),
      shelf("To take home", w("Coffee Mug", 8, "#2a9a90", "#ffffff", "can", "Heavy enough to win an argument."), w("Arcade Postcard", 1, "#ff8a5a", "#ffffff", "flat", "The corner, with the neon on."), w("Bag of Coffee", 7, "#3a2416", "#ffd98a", "bag", "The same as in the pot.")),
    ],
    facts: [
      { title: "Since 1919", text: "Speros Zepatos, from Greece, opened it in 1919. It is the oldest café in Memphis, across from Central Station, where people came off the trains hungry." },
      { title: "The back booth", text: "Elvis Presley liked the booth by the back door, so he could slip out when the room noticed him." },
      { title: "In the pictures", text: "Jim Jarmusch shot Mystery Train here on South Main in 1989. The corner has been in films ever since." },
    ],
  },
  {
    id: "cherokee",
    name: "Cherokee Lanes",
    style: "lanes",
    door: "Go in to Cherokee Lanes",
    look: { floor: ["#5a2a3a", "#2f6a66"], wall: 0xd8c8a8, trim: 0x2f6a66, neon: "#7ae0d0" },
    keeper: { name: "Dot", art: "pixie", hello: ["What size, hon? And leave me one of yours so you come back.", "Fifty lanes and I can hear every one of them.", "Special rates after midnight. Bring your own socks."] },
    shelves: [
      shelf("Snack bar", w("Chili Cheese Fries", 3, "#d8782a", "#fff0a0", "flat", "One fork, two people, no mercy.", 120), w("Corn Dog", 2, "#c88a3a", "#ffe04a", "flat", "Lane food.", 90), w("Fountain Cola", 1, "#7a1a1a", "#ffffff", "can", "Mostly ice. Perfect.", 45)),
      shelf("Pro shop", w("Bowling Shirt", 12, "#2f8a80", "#ffe0a0", "box", "Your name on the pocket. Somebody's name, anyway."), w("Rosin Bag", 2, "#c0a070", "#3a2a10", "bag", "For the grip, and to look like you know."), w("Lucky Towel", 3, "#c82a3a", "#ffffff", "flat", "It is only lucky if you never wash it.")),
    ],
    facts: [{ title: "Cherokee Lanes", text: SITES.cherokee.text }],
  },
  {
    id: "imperial",
    name: "Imperial Lanes",
    style: "lanes",
    door: "Go in to Imperial Lanes",
    look: { floor: ["#3a3f5a", "#8a2a34"], wall: 0xd4d8e0, trim: 0x3a5a9a, neon: "#a8c8ff" },
    keeper: { name: "Coach Willis", art: "flatcap", hello: ["Pencil's on the string. We keep score by hand here.", "Follow through like you're shaking hands with the pins.", "League night's Thursday. Get here early or stand."] },
    shelves: [
      shelf("Snack bar", w("Grilled Cheese", 2, "#e8a83a", "#5a2a00", "flat", "Cut corner to corner, or send it back.", 90), w("Nachos", 3, "#ffc83a", "#a82a1a", "flat", "The jalapeños are a dare.", 100), w("Root Beer", 1, "#4a2410", "#ffffff", "can", "In a mug from the freezer.", 45)),
      shelf("Pro shop", w("Score Pad & Pencil", 1, "#f0f0e0", "#1f3a7a", "flat", "Ten boxes a line. Do the sums yourself."), w("Wrist Brace", 5, "#2a2a30", "#ff5a3a", "box", "Now you look serious."), w("Pocket Trophy", 6, "#d8a82a", "#3a2a00", "box", "World's okayest bowler.")),
    ],
    facts: [{ title: "Imperial Lanes", text: SITES.imperial.text }],
  },
  {
    id: "crosstown",
    name: "Crosstown Concourse",
    style: "hall",
    door: "Go in to Crosstown Concourse",
    look: { floor: ["#c8c2b4", "#a8a294"], wall: 0xcfc6b4, trim: 0xc8262e, neon: "#ff5a4a" },
    keeper: { name: "Jo", art: "locs", hello: ["First time? Look up. Everybody has to look up.", "There's a clinic, a school, a theater, a radio station and people living over all of it.", "Take the red stair. The elevator's for people who don't like views."] },
    shelves: [
      shelf("Art shop", w("Screen Print", 8, "#ff5a3a", "#fff3d8", "flat", "Pulled by hand upstairs, still smells of ink."), w("Clay Mug", 9, "#6a8a9a", "#ffffff", "can", "No two the same. Yours leans."), w("Zine", 3, "#f0e84a", "#1a1a1a", "flat", "Sixteen pages about one block of Memphis.")),
      shelf("Coffee bar", w("Iced Coffee", 3, "#4a2a18", "#ffe0b0", "can", "Strong enough to paint with.", 90), w("Fruit Popsicle", 3, "#ff4a7a", "#ffffff", "flat", "Hibiscus and strawberry.", 60), w("Morning Bun", 4, "#d89a4a", "#5a2a00", "flat", "Flaky, sticky, gone.", 100)),
    ],
    facts: [
      { title: "The Sears building", text: "Sears opened this giant in 1927. Whole families worked here, sending mail orders across the South: clothes, tools, even live chicks." },
      { title: "Empty, then not", text: "Sears left in 1993 and the building sat dark for more than twenty years. Neighbors and artists talked it back to life, and it opened again in 2017." },
      { title: "The red stair", text: "The spiral stair in the atrium goes up through what used to be warehouse floors, cut open so the daylight could get in." },
    ],
  },
  {
    id: "clayborn",
    name: "Clayborn Temple",
    style: "church",
    door: "Go in to Clayborn Temple",
    look: { floor: ["#6a3a2a", "#5a2a20"], wall: 0xe4d8c0, trim: 0x5a3420, neon: "#ffd98a" },
    keeper: { name: "Mother Ruth", art: "pinkHat", hello: ["Come on in, baby. This house has held up braver days than this one.", "They printed the signs in the basement, and carried them out that door.", "Sit as long as you want. Nobody will rush you."] },
    shelves: [shelf("Table by the door", w("Church Fan", 1, "#f4e6c0", "#7a1f1f", "flat", "Cardboard on a stick, and a picture of the choir."), w("Book: The Strike of 1968", 6, "#2a2a30", "#ffffff", "box", "Read about the men, and say their names."), w("Print: I AM A MAN", 5, "#ffffff", "#111111", "flat", "Four words. The whole argument."))],
    facts: [
      { title: "Two churches", text: "It was built in 1892 for Second Presbyterian. In 1949 an African Methodist Episcopal congregation bought it and named it for Bishop Jim Clayborn." },
      { title: "1968", text: "On February 1, 1968, Echol Cole and Robert Walker were crushed by a faulty garbage truck. 1,300 sanitation workers walked out, and every day they gathered in this church and marched." },
      { title: "I AM A MAN", text: "The signs were printed here. The men carried them down Main Street past lines of guardsmen, and the photographs went round the world." },
      { title: "The fire", text: "On April 28, 2025, a fire gutted the real building. In this Memphis it stands whole." },
    ],
  },
  {
    id: "mason",
    name: "Mason Temple",
    style: "church",
    door: "Go in to Mason Temple",
    look: { floor: ["#7a1f2a", "#6a1822"], wall: 0xe8e0d0, trim: 0x8a6a3a, neon: "#ffe0a0" },
    keeper: { name: "Elder James", art: "sundaySuit", hello: ["Welcome to Mason Temple. Choir's at seven.", "It stormed that night so hard the shutters banged. He came anyway.", "Stand up at that pulpit a minute. Then sit down and think."] },
    shelves: [shelf("Table by the door", w("Church Fan", 1, "#f4e6c0", "#7a1f1f", "flat", "You will need it by the second song."), w("Hymnal", 4, "#6a1822", "#ffd98a", "box", "Every page soft at the corner."), w("Tea Cakes", 2, "#e8c080", "#5a2a00", "bag", "Baked by the mothers' board.", 90))],
    facts: [
      { title: "The temple", text: "Mason Temple was finished in 1945, in wartime, for the Church of God in Christ, and named for its founder, Bishop Charles Harrison Mason." },
      { title: "April 3, 1968", text: "Dr. King was tired, and it was storming, and he nearly did not come. He spoke without notes. The next evening he was killed at the Lorraine Motel." },
      { title: "The last speech", text: "It is known as I've Been to the Mountaintop. He had come to Memphis to stand with the sanitation workers." },
    ],
  },
  {
    id: "museum",
    name: "The Civil Rights Museum",
    style: "museum",
    door: "Go in to the museum",
    look: { floor: ["#8a8a88", "#7c7c7a"], wall: 0xe0dcd2, trim: 0x2f8a86, neon: "#8ae0d8" },
    keeper: { name: "Mr. Coleman", art: "reader", hello: ["Take your time in here. It took the country a long time too.", "Start at the left wall and walk it in order.", "People get quiet by the end. That's all right."] },
    shelves: [shelf("Museum store", w("Book of Letters", 7, "#2a4a5a", "#ffffff", "box", "Written from jails, buses and kitchen tables."), w("Freedom Songs", 6, "#1a1a1e", "#ffd23a", "record", "Sung on the way there."), w("Wreath Pin", 3, "#c82a3a", "#ffffff", "flat", "Red and white, like the one on the balcony."))],
    facts: [
      { title: "The Lorraine", text: "Walter and Loree Bailey bought this motel in 1945 and made it a place Black travelers were welcome. Musicians from Stax stayed here, and wrote songs by the pool." },
      { title: "Montgomery, 1955", text: "Rosa Parks kept her seat. For 381 days Black Montgomery walked, shared cars and stayed off the buses, until the law changed." },
      { title: "The sit-ins, 1960", text: "Students sat down at lunch counters that would not serve them, and stayed sat. In Memphis they sat in at the libraries too, and were arrested for reading." },
      { title: "Freedom Rides, 1961", text: "Black and white riders sat together on buses into the Deep South to make the country keep its own laws. One bus was burned. They kept riding." },
      { title: "Tent City, 1960", text: "In Fayette County, just east of here, sharecroppers who registered to vote were thrown off the land. They lived in tents through the winter, and voted." },
      { title: "Memphis, 1968", text: "The sanitation workers' strike lasted 65 days. On April 16, 1968, the city recognized their union." },
      { title: "Room 306", text: "Dr. King was standing on the balcony outside it on April 4, 1968. The room is kept as it was. The museum opened round it in 1991." },
      { title: "Little Rock, 1957", text: "Nine Black students enrolled at Central High, across the river in Arkansas. A mob met them, and the president sent the Army to walk them in. Ernest Green graduated that spring." },
      { title: "Selma, 1965", text: "On March 7 marchers were beaten on the Edmund Pettus Bridge. Two weeks later they walked all the way to Montgomery. The Voting Rights Act was law by August." },
      { title: "The silent march", text: "Mrs. King led a silent march through downtown Memphis on April 8, 1968, four days after she lost her husband. Tens of thousands walked with her. The strike was settled eight days later." },
    ],
  },
  {
    id: "sun",
    name: "Sun Studio",
    style: "studio",
    door: "Look round inside Sun Studio",
    look: { floor: ["#d2c8b0", "#c6bba0"], wall: 0xf2ead4, trim: 0xd8a02a, neon: "#ffd23a" },
    keeper: { name: "Marion", art: "photographer", hello: ["Four dollars and you could make a record here for your mama. One truck driver did.", "Stand on the X. That's where they all stood.", "Same tiles on the ceiling. Clap once and listen."] },
    shelves: [RECORDS(w("Sun 45, Yellow Label", 3, "#ffc82a", "#5a2a00", "record", "The rooster and the sunrise."), w("Blues from the Bottom", 4, "#1f3a5a", "#ffffff", "record", "Howled into one microphone."), w("Rockabilly Night", 4, "#c82a2a", "#fff0c0", "record", "Slap bass and no drummer.")), shelf("Souvenirs", w("Guitar Pick Tin", 2, "#d8a02a", "#1a1a1a", "box", "Twelve picks. You will lose eleven."), w("Studio Mug", 7, "#ffd23a", "#3a1a00", "can", "For the coffee that made the records."), w("Rooster Shirt", 12, "#1a1a1e", "#ffd23a", "box", "Goes with everything SackReligious."))],
    facts: [
      { title: "January 3, 1950", text: "Sam Phillips opened the Memphis Recording Service here and said he'd record anything, anywhere, anytime." },
      { title: "Rocket 88", text: "Cut in this room in March 1951 by Jackie Brenston with Ike Turner's band. The amp had been damaged on the drive up, and the fuzz stayed on the record. Many call it the first rock and roll record." },
      { title: "Who stood here", text: "Howlin' Wolf, B.B. King, Rufus Thomas, Elvis Presley, Johnny Cash, Carl Perkins, Jerry Lee Lewis, Roy Orbison." },
      { title: "December 4, 1956", text: "Presley, Cash, Perkins and Lewis all happened to be in this room. Somebody left the tape running: the Million Dollar Quartet." },
    ],
  },
  {
    id: "stax",
    name: "Stax",
    style: "studio",
    door: "Look round inside Stax",
    look: { floor: ["#7a2a2a", "#3a1a2a"], wall: 0xd8b888, trim: 0xc8262e, neon: "#ff5a3a" },
    keeper: { name: "Deacon", art: "guitarPatch", hello: ["Floor slopes because it was a picture house. That's half the sound.", "Kids came in the record shop next door, and we'd play them the tape before we pressed it.", "The band wrote it, cut it and ate lunch, all before two."] },
    shelves: [RECORDS(w("Soulsville Single", 3, "#3a8ad8", "#ffffff", "record", "Finger snaps on the label, finger snaps on the record."), w("Horns & Organ", 4, "#2a7a3a", "#ffe86a", "record", "An instrumental. The organ does the talking."), w("Hot Buttered LP", 6, "#8a5a1a", "#ffe0a0", "record", "One song takes up most of a side.")), shelf("Souvenirs", w("Snap Poster", 4, "#ffd23a", "#c8262e", "flat", "For the wall over the turntable."), w("Tambourine", 6, "#c8a06a", "#5a2a00", "flat", "On the two and the four."), w("Gold Chain Keyring", 5, "#d8a82a", "#1a1a1a", "bag", "In honor of a certain vest."))],
    facts: [
      { title: "How it got its name", text: "Jim Stewart and his sister Estelle Axton: ST and AX. They moved into the old Capitol Theatre on McLemore in 1960." },
      { title: "The house band", text: "Booker T. & the M.G.'s, two Black men and two white men, playing together every day in a city that was still segregated. Green Onions came out of a jam in 1962." },
      { title: "The Dock of the Bay", text: "Otis Redding recorded it here in late 1967, days before he died. It went to number one in 1968." },
      { title: "The Academy Award", text: "Isaac Hayes won it for the Theme from Shaft in 1972, the first Black composer to win Best Original Song." },
    ],
  },
  {
    id: "royal",
    name: "Royal Studios",
    style: "studio",
    door: "Look round inside Royal Studios",
    look: { floor: ["#4a2a4a", "#2a1a30"], wall: 0xc8a878, trim: 0x7a4a9a, neon: "#d08aff" },
    keeper: { name: "Pops", art: "headphones", hello: ["Don't move that microphone. It has been right there since 1971.", "Number nine. That's the mic. Al Green sang into number nine.", "Slow it down. No, slower. There it is."] },
    shelves: [RECORDS(w("Hi Rhythm LP", 5, "#7a2a5a", "#ffe0a0", "record", "Laid back so far it nearly falls off the beat."), w("Rain on the Window", 4, "#2a4a7a", "#ffffff", "record", "You know the sound at the beginning."), w("Let's Stay In", 5, "#c84a2a", "#fff0d0", "record", "For slow dancing in the kitchen."))],
    facts: [
      { title: "Willie Mitchell", text: "Trumpet player, bandleader and the ear behind Hi Records. He made his sound in this old picture house, and his family still runs it." },
      { title: "Al Green", text: "Let's Stay Together was cut here in 1971. Mitchell made him sing it soft, over and over, until it was right." },
      { title: "Still working", text: "Part of Uptown Funk, by Mark Ronson and Bruno Mars, was recorded in this room in 2014." },
    ],
  },
  {
    id: "peabody",
    name: "The Peabody",
    style: "hotel",
    door: "Go in to the Peabody lobby",
    look: { floor: ["#d8c8a8", "#8a5a3a"], wall: 0xd8b888, trim: 0x5a3420, neon: "#ffd98a" },
    keeper: { name: "Mr. Beaumont", art: "suit", hello: ["Welcome to the Peabody. The ducks are in the fountain until five.", "They live on the roof, in better rooms than some of our guests.", "They say the Delta begins in this lobby."] },
    shelves: [shelf("Gift shop", w("Rubber Duck", 3, "#ffd82a", "#c86a00", "bag", "In a little red marching coat."), w("Duck Soap", 4, "#fff0b0", "#8a5a1a", "box", "Too nice to use."), w("Hotel Robe", 18, "#f8f4ec", "#7a1f2a", "box", "Paid for, unlike most people's.")), shelf("Lobby bar", w("Pot of Tea", 4, "#a86a3a", "#ffffff", "can", "With a tiny sandwich.", 90), w("Pecan Praline", 3, "#8a5a2a", "#ffe8c0", "flat", "The size of your palm.", 90), w("Lemonade", 2, "#ffe86a", "#8a6a00", "can", "In a glass with weight to it.", 60))],
    facts: [
      { title: "The ducks", text: "In 1933 the manager came back from a hunting trip with friends and, for a joke, put live ducks in the fountain. The guests loved them. They never left." },
      { title: "The Duckmaster", text: "Edward Pembroke, a bellman who had trained circus animals, taught them to march in 1940 and led them for fifty years." },
      { title: "Where the Delta begins", text: "The writer David Cohn said in 1935 that the Mississippi Delta begins in the lobby of the Peabody Hotel." },
    ],
  },
  {
    id: "shoe",
    name: "The Enchanted Shoe",
    style: "home",
    door: "Go in the Enchanted Shoe",
    look: { floor: ["#c89a6a", "#b8875a"], wall: 0xf6ead2, trim: 0x5a3a24, neon: "#ffd98a" },
    keeper: { name: "The Old Woman", art: "floral", hello: ["Wipe your feet. Yes, I know. In a shoe.", "I have so many children I had to put a balcony over the laces.", "Take a storybook if you like. Bring it back or don't."] },
    shelves: [shelf("Storybook shelf", w("Book of Rhymes", 3, "#3a8ad0", "#ffe86a", "box", "Read it out loud or it doesn't work."), w("Wooden Top", 2, "#d83a3a", "#ffffff", "flat", "Spins until somebody sneezes."), w("Gingerbread Man", 1, "#a8622a", "#ffffff", "flat", "Run.", 60))],
    facts: [{ title: "The Enchanted Shoe", text: SITES.shoe.text }, { title: "Who lived in it", text: "Nobody lived in it, but generations of Memphis children climbed around in it, and every one of them will tell you about it." }],
  },
  {
    id: "mendenhall",
    name: "The South Mendenhall House",
    style: "home",
    door: "Look round the Mendenhall House",
    look: { floor: ["#8a6a4a", "#7c5e40"], wall: 0xe8e4da, trim: 0x4a4e56, neon: "#ffe0b0" },
    keeper: { name: "The Owner", art: "bomber", hello: ["Everybody slows down. You're the first one who stopped.", "The point of that wall is that there isn't one. Go on, look up.", "Morning light comes in that glass and walks across the floor all day."] },
    shelves: [shelf("Coffee table", w("Book: Odd Houses", 6, "#4a4e56", "#ffffff", "box", "This one gets four pages."), w("Paper Model", 4, "#c8ccd2", "#2a2e36", "flat", "Cut, fold, swear, glue."), w("Glass of Tea", 1, "#c87a2a", "#ffffff", "can", "On the house. Well, a dollar.", 60))],
    facts: [{ title: "The house", text: SITES.mendenhall.text }],
  },
  {
    id: "graceland",
    name: "Graceland",
    style: "home",
    door: "Go in to Graceland",
    look: { floor: ["#e8e2d2", "#ded6c4"], wall: 0xf4f0e4, trim: 0x24408a, neon: "#ffd23a" },
    keeper: { name: "The Guide", art: "suit", hello: ["Welcome to Graceland. Everybody whispers at first. You don't have to.", "The piano still gets tuned.", "He'd come down those steps for breakfast at about supper time."] },
    shelves: [shelf("Gift table", w("Peanut Butter and Banana", 3, "#e8c080", "#5a2a00", "bag", "Fried in butter. Don't tell your doctor.", 120), w("Gold Record", 8, "#d8a93a", "#2a1a00", "record", "It's a copy. It still shines."), w("Pink Car Model", 6, "#f2a8bc", "#ffffff", "box", "Fins and all."))],
    facts: [
      { title: "The house", text: SITES.graceland.text },
      { title: "The name", text: "It was a farm first, named for Grace Toof. Her niece Ruth Moore and Dr. Thomas Moore built the house on it in 1939. The name was on it long before the singer was." },
      { title: "The gates", text: "The music gates went up in 1957. Fans have been writing their names on the stone wall next to them ever since." },
      { title: "Tupelo to Memphis", text: "Elvis came here from Tupelo at thirteen. He learned from gospel quartets, from Beale Street and from Black radio, and he said so. Memphis music was built by the people who were already singing it." },
    ],
  },
  {
    id: "woodruff",
    name: "Woodruff-Fontaine House",
    style: "home",
    door: "Go in the Woodruff-Fontaine House",
    look: { floor: ["#7a4a2a", "#6a3e22"], wall: 0xb88a8a, trim: 0x4a1f24, neon: "#ffd98a" },
    keeper: { name: "The Docent", art: "floral", hello: ["Mind the rug. It's older than all of us put together.", "Three floors and a tower, for one family and the people who worked for them.", "Go look out the front window. That was all carriages once."] },
    shelves: [shelf("Hall table", w("Calling Cards", 2, "#f4ecd8", "#4a1f24", "flat", "Leave one. It was the text message of 1870."), w("Hand Fan", 3, "#b83a5a", "#ffe0e8", "flat", "The air conditioning."), w("Tin of Tea", 4, "#2a4a3a", "#f0d8a0", "can", "Pinky optional.", 60))],
    facts: [
      { title: "The village", text: SITES.victorian.text },
      { title: "The carriage maker", text: "Amos Woodruff came to Memphis to build carriages and did very well. He finished this house in the early 1870s, French Victorian, with a mansard roof and a tower. The Fontaines, cotton people, had it from the 1880s on." },
      { title: "Who did the work", text: "Houses like these ran on cooks, maids, drivers and laundresses, nearly all of them Black, a few years out of slavery and paid very little. Their names are harder to find than the owners'. Museums are still looking." },
    ],
  },
  {
    id: "slavehaven",
    name: "Slave Haven",
    style: "home",
    door: "Go in to Slave Haven",
    look: { floor: ["#8a6a4a", "#7a5c3e"], wall: 0xe4dac4, trim: 0x3a4a3a, neon: "#ffc070" },
    keeper: { name: "Miss Elaine", art: "lavender", hello: ["Come in, baby. Watch your head by the cellar.", "Take your time with this one.", "They got this far. Think about that."] },
    shelves: [shelf("Museum table", w("Quilt Square", 5, "#2a4a7a", "#f0e6d0", "flat", "One star. You sew the rest."), w("North Star Lantern", 7, "#3a3a3a", "#ffc070", "box", "For the window."), w("Book of Songs", 4, "#5a2a2a", "#ffe6b0", "box", "Sung low."))],
    facts: [
      { title: "The house", text: SITES.slavehaven.text },
      { title: "The trade", text: "Before the Civil War Memphis was one of the big slave markets of the Mid-South. People were sold downtown, on Adams Avenue, a short walk from here." },
      { title: "The river", text: "The Mississippi was a road. A person who could get to a boat going north might get free. A person sold down the river went the other way, to the cotton and sugar country." },
      { title: "What we know", text: "Helping someone escape was a crime, so nobody wrote it down. Much of the story of this house comes from people telling it. That is how a lot of Black history was kept." },
    ],
  },
];

export const shopOf = (id: ShopId) => SHOPS.find((s) => s.id === id)!;

/** The street doors: where to stand, and which way he faces coming back out. */
const site = (id: SiteId, lx: number, lz: number) => ({ ...sitePoint(SITES[id], lx, lz), out: siteFrame(SITES[id]).yaw });
export const SHOP_DOORS: Record<ShopId, { x: number; z: number; out: number }> = {
  ikes: site("superd", 21, -20.6),
  superd: site("superd", -21, -20.6),
  seessels: site("seessels", 2.4, -15.4),
  bigstar: site("bigstar", 0, -15.6),
  gibsons: site("gibsons", 0, -5.6),
  fourway: site("fourway", -22, -2.2),
  arcade: { x: -398.6, z: 28.2, out: Math.PI / 2 },
  cherokee: site("cherokee", 0, -18.4),
  imperial: site("imperial", 0, -28.4),
  crosstown: site("crosstown", 4.6, -8.2),
  clayborn: site("clayborn", 14, -21),
  mason: site("mason", 0, -9),
  museum: { x: -363.2, z: 26, out: Math.PI },
  sun: { x: 136.4, z: 422.6, out: -Math.PI / 2 },
  stax: { x: -315.2, z: 236.8, out: Math.PI },
  royal: site("fourway", 19.7, -4.6),
  peabody: { x: 122.8, z: 85.4, out: Math.PI / 2 },
  shoe: site("shoe", -4, -9.2),
  mendenhall: site("mendenhall", 1.75, -14.4),
  graceland: site("graceland", 0, -22.2),
  woodruff: { x: 402.6, z: 282, out: Math.PI / 2 },
  slavehaven: site("slavehaven", -4, -14),
};
