import * as THREE from "three";
import { tex } from "../gfx/tex";
import { Frame, MAT, YAW, std, type BuildCtx } from "./kit";
import { CURB, ROOM, STREETS_X, STREETS_Z, ZOO, GARDEN } from "./map";

/**
 * Things to read, out where they happened. Three kinds: the cast markers a historical commission puts
 * up, the white one the NAACP and the Park Service put up for 1866 (its words are the real sign's
 * words), and the low slanted boards a zoo, a garden or a museum has beside what it is about.
 */
export type MarkerKind = "naacp" | "cast" | "board";
export type HistoryMarker = {
  id: string;
  set: "city" | "campus" | "zoo" | "garden" | "palace" | "forum";
  kind: MarkerKind;
  x: number;
  z: number;
  /** Which way its front looks. He reads it from that side. */
  yaw: number;
  title: string;
  text: string;
  foot?: string;
};

const X = STREETS_X;
const Z = STREETS_Z;
/** Just inside the walk's back edge at a corner: `sx`, `sz` say which side of each street. */
const corner = (c: number, r: number, sx: number, sz: number, along = 0) => ({ x: X[c]! + sx * 8.5 + along * sx, z: Z[r]! + sz * 8.5 });
const BANK = -193.2;
const E = YAW.east;
const S = YAW.south;
const N = YAW.north;
const W = YAW.west;

export const ARMY_PARK = { minX: -417, maxX: X[0] - 9, minZ: Z[3] + 9, maxZ: Z[4] - 9 };

export const HISTORY: HistoryMarker[] = [
  {
    id: "massacre", set: "city", kind: "naacp", x: X[0] - 10.6, z: Z[3] + 13.4, yaw: E,
    title: "1866 Memphis Massacre",
    text: "On May 1, 2 and 3, 1866, mobs of white men led by law enforcement attacked black people in the areas near South St. (aka Calhoun & G.E. Patterson). By the end of the attack, the mobs had killed an estimated 46 black people; raped several black women; and committed numerous robberies, assaults and arsons. A congressional investigative committee reported that four churches, twelve schools and 91 other dwellings were burned. Although no one was ever prosecuted for this massacre, it became a rallying cry in the battle over the nation's reconstruction following the Civil War. Ultimately, the outrage that followed the massacre helped to ensure the adoption of the 14th Amendment to the United States Constitution.",
    foot: "Sponsored by the Memphis NAACP and the National Park Service",
  },
  { id: "founding", set: "city", kind: "cast", x: 372, z: BANK, yaw: S, title: "Memphis Begins", text: "The Chickasaw held these bluffs long before there was a city on them. They gave up the land in the treaty of 1818. On May 22, 1819, John Overton, James Winchester and Andrew Jackson founded a town here and named it for the old Memphis on the Nile. It became a city in 1826." },
  { id: "battle", set: "city", kind: "cast", x: 262, z: BANK, yaw: S, title: "The Battle of Memphis", text: "On the morning of June 6, 1862, thousands of people stood along this bluff and watched Union and Confederate boats fight on the river below. It lasted about ninety minutes. The Union took the city that day and held it for the rest of the Civil War." },
  { id: "fever", set: "city", kind: "cast", x: -330, z: BANK, yaw: S, title: "The Yellow Fever, 1878", text: "More than five thousand Memphians died of yellow fever in 1878. Most people who could leave, left. Others stayed to nurse the sick and bury the dead, and many of them died too. The city went broke and lost its charter in 1879, and did not get it back until 1893. Martyrs Park, on this bluff, honors the ones who stayed." },
  { id: "bridges", set: "city", kind: "cast", x: -388, z: BANK, yaw: S, title: "The Old Bridges", text: "The Frisco Bridge opened on May 12, 1892. It was the first across the Mississippi south of the Ohio River, and one of the longest in the world. The Harahan Bridge opened beside it on July 14, 1916. Today people walk and ride bikes across the river on it." },
  { id: "ida", set: "city", kind: "cast", ...corner(3, 5, -1, 1, 4), yaw: N, title: "Ida B. Wells", text: "In 1892 a mob lynched three Black grocers from Memphis: Thomas Moss, Calvin McDowell and Will Stewart. Moss was Ida B. Wells's friend. She wrote the truth about it in her newspaper, the Free Speech, which had its office in Beale Street Baptist Church. A mob destroyed the office while she was away. She never stopped writing. Her statue was unveiled here on July 16, 2021, her birthday." },
  { id: "grocery", set: "city", kind: "cast", ...corner(1, 6, 1, 1, 3), yaw: N, title: "The People's Grocery", text: "Thomas Moss and his partners opened a store of their own in South Memphis, and it did well. A white grocer across the way did not like it. On March 9, 1892, Moss, Calvin McDowell and Will Stewart were taken from jail and lynched. Thousands of Black Memphians left the city afterward. What happened here started Ida B. Wells's lifelong fight against lynching." },
  { id: "wdia", set: "city", kind: "cast", ...corner(5, 3, 1, -1, 3), yaw: S, title: "WDIA", text: "On October 25, 1948, a schoolteacher named Nat D. Williams went on the air in Memphis with Tan Town Jubilee. Soon WDIA was the first radio station in the nation programmed entirely for Black listeners, and number one in Memphis. B.B. King and Rufus Thomas both worked there." },
  { id: "piggly", set: "city", kind: "cast", ...corner(8, 2, -1, -1, 3), yaw: S, title: "Piggly Wiggly, 1916", text: "In September 1916 Clarence Saunders opened a grocery at 79 Jefferson Avenue where you picked up your own basket and your own food. No store worked that way before it. He patented the idea in 1917, and every supermarket you have ever been in came after." },
  { id: "cottonrow", set: "city", kind: "cast", ...corner(5, 1, 1, 1, 4), yaw: N, title: "Cotton Row", text: "The Memphis Cotton Exchange was organized in 1874, and for generations Front Street was where the South's cotton was graded and sold. The fortunes on this street were made from cotton planted and picked by enslaved people, and after them by sharecroppers. The old trading floor is a museum now." },
  { id: "aretha", set: "city", kind: "cast", ...corner(0, 6, 1, 1, 5), yaw: N, title: "Aretha Franklin", text: "The Queen of Soul was born in Memphis in 1942, in a little wooden house on Lucy Avenue. Her father was a preacher. The family moved away when she was about two, and the voice went with them. The city marked the house in 2017." },
  { id: "redsox", set: "city", kind: "cast", ...corner(0, 5, 1, -1, 5), yaw: S, title: "The Memphis Red Sox", text: "Memphis had a team in the Negro Leagues, and it had something almost none of the others did: its own ballpark. The Martin brothers, Black doctors in the city, owned the club and Martin Stadium, over on what is now Crump Boulevard. The team played into 1960 and the park came down in 1961." },
  { id: "lemoyne", set: "city", kind: "cast", ...corner(1, 6, -1, -1, 5), yaw: S, title: "LeMoyne-Owen College", text: "It began in 1862 as a school for people freed from slavery. The mobs of 1866 burned it down. It was rebuilt the next year, with 150 students. In 1871 it became the LeMoyne school, and in 1968 LeMoyne College and Owen College became one. It is still teaching." },
  { id: "thirteen", set: "city", kind: "cast", ...corner(4, 7, -1, -1, 4), yaw: S, title: "The Memphis 13", text: "On October 3, 1961, thirteen Black first graders walked into four white schools: Bruce, Gordon, Rozelle and Springdale. They were six years old. They were the first to desegregate the public schools of Memphis. Each of the four schools has a marker with their names." },
  { id: "mound", set: "city", kind: "cast", ...corner(2, 7, 1, 1, 3), yaw: N, title: "Orange Mound", text: "In 1890 a developer named Meacham split an old plantation into narrow lots and sold them to Black families for less than a hundred dollars each. Orange Mound is known as the first neighborhood in the country built for African Americans. The people here owned their homes." },
  { id: "express", set: "city", kind: "cast", ...corner(9, 3, -1, 1, 4), yaw: N, title: "The First Night", text: "On April 17, 1973, fourteen small jets left the Memphis airport with 186 packages for 25 cities. That was Federal Express, first night on the job, 389 people working. Now the sky over Memphis is full of its planes every night." },

  // On campus.
  { id: "campus-1912", set: "campus", kind: "cast", x: -285, z: 653.8, yaw: N, title: "The Normal School", text: "The University of Memphis opened in 1912 as the West Tennessee State Normal School, a college for training teachers. It became Memphis State, and then in 1994 the University of Memphis." },
  { id: "campus-eight", set: "campus", kind: "cast", x: -264, z: 765, yaw: N, title: "The Memphis State Eight", text: "In September 1959 eight Black students enrolled at Memphis State, the first the school ever let in. They were told to be off campus by noon and to stay out of the cafeteria and the student center. They came anyway, every day. A marker to them was put up outside the Administration Building in 2012." },
  { id: "campus-mall", set: "campus", kind: "cast", x: -286, z: 765, yaw: N, title: "Luther C. McClellan Alumni Mall", text: "Luther McClellan was one of the Memphis State Eight, and in 1962 he was the first Black student to graduate, with a degree in mathematics. In 2021 the walk through the middle of campus was named for him." },
  { id: "campus-tigers", set: "campus", kind: "cast", x: -264, z: 700, yaw: N, title: "The Painted Tigers", text: "For the school's hundredth birthday in 2012, painted tiger statues went up around the city and on campus, each one standing for a year of its history. A huge bronze TOM outside the University Center finished the set." },
  { id: "campus-tom", set: "campus", kind: "cast", x: -331, z: 726, yaw: N, title: "TOM", text: "It stands for Tigers of Memphis. The first live tiger mascot came in 1972, a cub bought by a booster club, the Highland Hundred. There were three TOMs in all. The last, TOM III, died in 2020." },
  { id: "campus-1973", set: "campus", kind: "cast", x: -207, z: 712, yaw: N, title: "The 1973 Tigers", text: "Larry Finch and Ronnie Robinson were from Memphis and stayed in Memphis to play. In 1973 their team went to the national championship game. Finch scored 29, and UCLA won 87 to 66. People here still say that team brought the city together." },

  // The zoo: more to know, on boards by the paths.
  { id: "zoo-start", set: "zoo", kind: "board", x: ZOO.gate.x - 13, z: 663, yaw: N, title: "How the zoo began", text: "The Park Commission set aside $1,200 for a zoo in Overton Park on April 4, 1906. Its first building was finished in 1907, and a house for the big cats followed in 1909. Today the zoo looks after more than 3,500 animals of over 500 kinds." },
  { id: "zoo-cats", set: "zoo", kind: "board", x: ZOO.gate.x + 28.5, z: 676, yaw: N, title: "Cat Country", text: "Opened in 1993, with moats and glass where the bars used to be. Cats are ambush hunters: soft feet, short bursts, and eyes that see well in the dark. Most can pull their claws in to keep them sharp. The cheetah is the odd one out." },
  { id: "zoo-panda", set: "zoo", kind: "board", x: ZOO.gate.x - 28.5, z: 676, yaw: N, title: "Red panda, giant panda", text: "They share a name and a love of bamboo, but they are not close family. The giant panda is a bear. The red panda is in a family all its own, and it had the name panda first." },
  { id: "zoo-trunks", set: "zoo", kind: "board", x: ZOO.gate.x - 28.5, z: 736, yaw: E, title: "Built to be big", text: "Elephants flap their ears to cool off: the blood runs through them close to the skin. A giraffe's tongue is about a foot and a half long and dark, and it can strip leaves off a thorn tree without getting stuck." },
  { id: "zoo-bears", set: "zoo", kind: "board", x: ZOO.gate.x + 28.5, z: 757, yaw: W, title: "Teton Trek", text: "Grizzlies, elk and wolves all live around Yellowstone. When wolves were brought back there in 1995, the elk had to keep moving again, and young trees got a chance to grow. One animal can change a whole valley." },
  { id: "zoo-water", set: "zoo", kind: "board", x: ZOO.gate.x - 28.5, z: 801, yaw: N, title: "River neighbors", text: "A hippo's skin makes its own reddish oil that helps protect it from the sun. A Nile crocodile carries her babies to the water in her mouth, very gently. Do not try to help." },

  // The Botanic Garden.
  { id: "garden-start", set: "garden", kind: "board", x: GARDEN.cx + 9, z: 752, yaw: N, title: "It started with irises", text: "In 1953 Mrs. Morgan Ketchum gave the park 2,500 irises from her own yard. The rose garden moved over from Overton Park in 1958, and in 1966 the whole place became the Memphis Botanic Garden. The iris is the state flower of Tennessee." },
  { id: "garden-bees", set: "garden", kind: "board", x: GARDEN.cx + 9, z: 780, yaw: N, title: "Who does the work", text: "Bees, butterflies, moths and hummingbirds carry pollen from flower to flower, and without them a lot of our food would not grow. Bees go for blue and purple. Hummingbirds love red. Plant some and see who comes." },
  { id: "garden-trees", set: "garden", kind: "board", x: GARDEN.cx - 9, z: 780, yaw: N, title: "The arboretum", text: "The W.C. Paul Arboretum was planted in 1957. An arboretum is a library of trees, except you read the leaves. Look for the tulip poplar, the Tennessee state tree: its leaves look like a cat's face cut out of paper." },
  { id: "garden-koi", set: "garden", kind: "board", x: GARDEN.cx + 8, z: 800.5, yaw: N, title: "Koi and stone", text: "In a Japanese garden nothing is there by accident. Raked gravel stands for water. Stones stand for mountains and islands. Koi can live for decades, and they learn who feeds them." },

  // In the Pink Palace.
  { id: "palace-start", set: "palace", kind: "board", x: ROOM.palace.x - 9.6, z: ROOM.palace.z + 11.2, yaw: N, title: "From mansion to museum", text: "The house opened to the public in 1930 as the Memphis Museum of Natural History and Industrial Arts. It took the name Pink Palace in 1967, and in 2021 became the Museum of Science & History. The lobby murals are by Memphis painter Burton Callicott." },
  { id: "palace-piggly", set: "palace", kind: "board", x: ROOM.palace.x - 6.6, z: ROOM.palace.z + 0.2, yaw: S, title: "What changed in 1916", text: "Before self-service, a clerk behind a counter fetched every item for you. Saunders gave shoppers baskets, marked a price on everything, and sent people round one path past all the shelves. Stores still lay their aisles out to make you do that." },
  { id: "palace-stars", set: "palace", kind: "board", x: ROOM.palace.x + 4, z: ROOM.palace.z + 7.4, yaw: S, title: "Steering by starlight", text: "The two stars at the end of the Big Dipper's cup point to the North Star. People escaping slavery followed it north. It is not the brightest star in the sky. It is just the one that stays put." },
  { id: "palace-fossil", set: "palace", kind: "board", x: ROOM.palace.x + 9.6, z: ROOM.palace.z + 11.2, yaw: N, title: "Memphis was under water", text: "Tens of millions of years ago a warm shallow sea reached up over this part of Tennessee. Sharks swam where the city is. Much later mammoths and mastodons walked here, and their bones still turn up in creek banks." },

  // In the lobby at FedExForum.
  { id: "forum-start", set: "forum", kind: "board", x: ROOM.forum.x - 5.2, z: ROOM.forum.z + 28.6, yaw: N, title: "The team on Beale Street", text: "The Grizzlies came to Memphis from Vancouver in 2001 and played their first three seasons in the Pyramid. FedExForum opened in September 2004, a block off Beale, and seats about 18,000. The first Grizzlies game here that counted was on November 3, 2004." },
  { id: "forum-blues", set: "forum", kind: "board", x: ROOM.forum.x + 3.6, z: ROOM.forum.z + 28.6, yaw: N, title: "Grit and grind", text: "That is what Memphis called the way its team played in the 2010s: hard on defense, slow and heavy and proud of it. It fit the city, so the city kept it. You will still see it on shirts." },
];

const SERIF = 'Georgia, "Times New Roman", serif';

function wrap(g: CanvasRenderingContext2D, text: string, w: number) {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > w && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** The body set as large as it goes in the room there is. */
function body(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, most: number, face: (px: number) => string, middle = true) {
  let px = most;
  let lines: string[] = [];
  for (; px > 7; px -= 0.5) {
    g.font = face(px);
    lines = wrap(g, text, w);
    if (lines.length * px * 1.22 <= h) break;
  }
  g.textAlign = middle ? "center" : "left";
  const top = y + (h - lines.length * px * 1.22) / 2 + px * 0.62;
  lines.forEach((l, i) => g.fillText(l, middle ? x + w / 2 : x, top + i * px * 1.22));
}

/** The NAACP's seal, as it stands in the arch of the real sign: gold ring, blue field, the scales. */
export function seal(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const disc = (k: number, c: string) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, r * k, 0, 7);
    g.fill();
  };
  disc(1, "#1c2f6e");
  disc(0.95, "#e8b93a");
  disc(0.68, "#1c2f6e");
  disc(0.64, "#f6f0dc");
  g.save();
  g.translate(x, y);
  g.fillStyle = "#1c2f6e";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `700 ${r * 0.155}px Arial, sans-serif`;
  const ring = "NATIONAL ASSOCIATION FOR THE ADVANCEMENT OF COLORED PEOPLE ★ ";
  [...ring].forEach((ch, i) => {
    g.save();
    g.rotate((i / ring.length) * Math.PI * 2 - Math.PI * 0.93);
    g.fillText(ch, 0, -r * 0.81);
    g.restore();
  });
  g.strokeStyle = "#1c2f6e";
  g.lineWidth = r * 0.045;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(0, -r * 0.42);
  g.lineTo(0, r * 0.12);
  g.moveTo(-r * 0.36, -r * 0.3);
  g.lineTo(r * 0.36, -r * 0.3);
  for (const s of [-1, 1]) {
    g.moveTo(s * r * 0.36, -r * 0.3);
    g.lineTo(s * r * 0.5, -r * 0.02);
    g.moveTo(s * r * 0.36, -r * 0.3);
    g.lineTo(s * r * 0.22, -r * 0.02);
  }
  g.stroke();
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(s * r * 0.36, -r * 0.02, r * 0.15, 0, Math.PI);
    g.fill();
  }
  g.font = `900 ${r * 0.19}px Arial, sans-serif`;
  g.fillText("NAACP", 0, r * 0.26);
  g.font = `700 ${r * 0.11}px Arial, sans-serif`;
  g.fillText("FOUNDED 1909", 0, r * 0.42);
  g.restore();
}

/** The face of a sign, painted to be read from in front of it. */
function face(m: HistoryMarker) {
  if (m.kind === "naacp")
    return tex(1024, 1024, (g, w, h) => {
      g.fillStyle = "#f3f2ec";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#15171c";
      g.textBaseline = "middle";
      g.textAlign = "center";
      g.font = "900 70px Arial, Helvetica, sans-serif";
      g.fillText(m.title.toUpperCase(), w / 2, 74, w - 90);
      body(g, m.text, 50, 126, w - 100, 806, 60, (px) => `700 ${px}px Arial, Helvetica, sans-serif`);
      g.font = "700 26px Arial, Helvetica, sans-serif";
      g.fillText(m.foot!.toUpperCase(), w / 2, 972, w - 80);
    }, { repeat: false, aniso: 16 });
  if (m.kind === "cast")
    return tex(640, 512, (g, w, h) => {
      g.fillStyle = "#1c3a2c";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#d8b45a";
      g.lineWidth = 7;
      g.strokeRect(12, 12, w - 24, h - 24);
      g.fillStyle = "#f2dc9c";
      g.textBaseline = "middle";
      g.textAlign = "center";
      g.font = `700 48px ${SERIF}`;
      g.fillText(m.title.toUpperCase(), w / 2, 58, w - 70);
      body(g, m.text, 36, 92, w - 72, h - 118, 34, (px) => `600 ${px}px ${SERIF}`);
    }, { repeat: false, aniso: 12 });
  const [bg, ink] = m.set === "zoo" ? ["#2e6a3a", "#e8a03a"] : m.set === "garden" ? ["#4a3a7a", "#c8e08a"] : ["#8a3a48", "#f2c8b8"];
  return tex(640, 416, (g, w, h) => {
    g.fillStyle = "#f7f1e2";
    g.fillRect(0, 0, w, h);
    g.fillStyle = bg;
    g.fillRect(0, 0, w, 92);
    g.fillStyle = ink;
    g.fillRect(0, 92, w, 8);
    g.fillStyle = "#ffffff";
    g.textBaseline = "middle";
    g.textAlign = "left";
    g.font = `700 46px ${SERIF}`;
    g.fillText(m.title, 28, 50, w - 56);
    g.fillStyle = "#2a2a26";
    body(g, m.text, 28, 112, w - 56, h - 128, 34, (px) => `600 ${px}px ${SERIF}`, false);
  }, { repeat: false, aniso: 12 });
}

/** A half-round head for a marker, `w` wide, standing on y 0. */
function arch(w: number, depth: number, rise: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(-w * 0.27, 0);
  s.absarc(0, 0, w * 0.27, Math.PI, 0, true);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, -rise);
  s.lineTo(-w / 2, -rise);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -depth / 2);
}

export function buildMarker(ctx: BuildCtx, m: HistoryMarker, y0 = CURB) {
  const f = new Frame(ctx, m.x, m.z, m.yaw);
  const map = face(m);
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.6, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.05 });
  ctx.glow.emissive(mat, 0.04, 0.2);
  if (m.kind === "board") {
    // Two legs and a face laid back to be looked down at.
    const leg = std(0x4a4d50, 0.5, 0.5);
    const tilt = -0.72;
    for (const s of [-1, 1]) f.box(0.07, 0.95, 0.07, s * 0.5, y0 + 0.47, -0.05, leg);
    f.add(new THREE.BoxGeometry(1.34, 0.9, 0.05), leg, 0, y0 + 1.06, 0, ctx.solid, 0, tilt);
    f.add(new THREE.PlaneGeometry(1.26, 0.82).translate(0, 0, 0.03), mat, 0, y0 + 1.06, 0, ctx.flat, 0, tilt);
    f.solid(-0.6, 0.6, -0.2, 0.2);
    return;
  }
  const white = m.kind === "naacp";
  const w = white ? 1.5 : 1.3;
  const h = white ? 1.5 : 1.04;
  const mid = y0 + (white ? 1.88 : 1.72);
  const post = white ? std(0xf0efe9, 0.5) : std(0x1c3a2c, 0.5, 0.3);
  const rim = white ? std(0x1b1d22, 0.45, 0.4) : MAT.gold();
  f.add(new THREE.CylinderGeometry(0.06, 0.07, mid - h / 2 - y0, 14), post, 0, y0 + (mid - h / 2 - y0) / 2, 0);
  f.add(new THREE.CylinderGeometry(0.13, 0.16, 0.12, 14), white ? std(0xc9ccd0, 0.25, 0.9) : post, 0, y0 + 0.06, 0);
  f.box(w + 0.07, h + 0.07, 0.07, 0, mid, 0, rim);
  f.wall(w, h, 0, mid, 0.038, mat, ctx.flat);
  f.wall(w, h, 0, mid, -0.038, mat, ctx.flat, Math.PI);
  f.add(arch(w + 0.07, 0.07, 0.02), rim, 0, mid + h / 2 + 0.03, 0);
  const R = (w + 0.07) * 0.27 - 0.03;
  const crest = tex(256, 128, (g, cw, ch) => {
    g.fillStyle = white ? "#f3f2ec" : "#1c3a2c";
    g.fillRect(0, 0, cw, ch);
    if (white) return;
    // The state's three stars.
    g.fillStyle = "#d8b45a";
    for (const [sx, sy] of [[-24, -8], [24, -8], [0, 26]] as const) {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 ? 7 : 17;
        g.lineTo(cw / 2 + sx + Math.cos(a) * r, ch * 0.56 + sy + Math.sin(a) * r);
      }
      g.fill();
    }
  }, { repeat: false });
  const headMat = new THREE.MeshStandardMaterial({ map: crest, roughness: 0.6 });
  const half = new THREE.CircleGeometry(R, 24, 0, Math.PI);
  for (const [lz, yaw] of [[0.038, 0], [-0.038, Math.PI]] as const) f.add(half, headMat, 0, mid + h / 2 + 0.036, lz, ctx.flat, yaw);
  if (white) {
    const map = tex(512, 512, (g, cw) => {
      g.clearRect(0, 0, cw, cw);
      seal(g, cw / 2, cw / 2, cw / 2 - 2);
    }, { repeat: false, aniso: 12 });
    const badge = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const [lz, yaw] of [[0.044, 0], [-0.044, Math.PI]] as const) f.add(new THREE.CircleGeometry(R * 0.5, 32), badge, 0, mid + h / 2 + 0.036 + R * 0.5, lz, ctx.flat, yaw);
  }
  f.solid(-0.7, 0.7, -0.12, 0.12);
}

/** Where he stands to read one. */
export const readSpot = (m: HistoryMarker) => {
  const d = m.kind === "naacp" ? 1.7 : 1.3;
  return { x: m.x + Math.sin(m.yaw) * d, z: m.z + Math.cos(m.yaw) * d };
};
