/**
 * What the car radio picks up. The city's community, public and school stations play in the car
 * from the stream each one puts out itself; where that stream is today is looked up by the server
 * (/api/radio), never written down here. The big commercial ones only allow their own player, so
 * those open it.
 */
export type Station = {
  id: string;
  /** Call sign, as it is listed. */
  call: string;
  name: string;
  freq: string;
  line: string;
  site: string;
  /** False: only their own player may play it. */
  inCar: boolean;
};

export const STATIONS: Station[] = [
  { id: "wyxr", call: "WYXR", name: "WYXR", freq: "91.7 FM", line: "Community radio from Crosstown Concourse", site: "https://wyxr.org/", inCar: true },
  { id: "wevl", call: "WEVL", name: "WEVL", freq: "89.9 FM", line: "Volunteer radio: blues, soul, country, anything", site: "https://wevl.org/", inCar: true },
  { id: "wqox", call: "WQOX", name: "WQOX", freq: "88.5 FM", line: "R&B and soul from Memphis schools", site: "https://tunein.com/radio/Memphis-r100048/", inCar: true },
  { id: "wkno", call: "WKNO", name: "WKNO", freq: "91.1 FM", line: "NPR for the Mid-South", site: "https://www.wknofm.org/", inCar: true },
  { id: "wlok", call: "WLOK", name: "WLOK", freq: "1340 AM", line: "Gospel, on Second Street since the fifties", site: "https://wlok.com/", inCar: true },
  { id: "k97", call: "WHRK", name: "K97", freq: "97.1 FM", line: "Hip hop and R&B", site: "https://k97fm.iheart.com/", inCar: false },
  { id: "v101", call: "KJMS", name: "V101", freq: "101.1 FM", line: "R&B and old school", site: "https://www.iheart.com/live/v1011-2121/", inCar: false },
  { id: "wdia", call: "WDIA", name: "WDIA", freq: "1070 AM", line: "The Heart and Soul of Memphis", site: "https://www.iheart.com/live/1070-wdia-2129/", inCar: false },
];
