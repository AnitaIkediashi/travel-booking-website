// Real airports and airlines. Schedules and fares are simulated.
export const AIRPORTS = {
  LOS: {
    name: "Murtala Muhammed International",
    city: "Lagos",
    country: "Nigeria",
    lat: 6.577,
    lng: 3.321,
    tz: "Africa/Lagos",
  },
  ABV: {
    name: "Nnamdi Azikiwe International",
    city: "Abuja",
    country: "Nigeria",
    lat: 9.007,
    lng: 7.263,
    tz: "Africa/Lagos",
  },
  PHC: {
    name: "Port Harcourt International",
    city: "Port Harcourt",
    country: "Nigeria",
    lat: 5.015,
    lng: 6.95,
    tz: "Africa/Lagos",
  },
  KAN: {
    name: "Mallam Aminu Kano International",
    city: "Kano",
    country: "Nigeria",
    lat: 12.048,
    lng: 8.525,
    tz: "Africa/Lagos",
  },
  ENU: {
    name: "Akanu Ibiam International",
    city: "Enugu",
    country: "Nigeria",
    lat: 6.474,
    lng: 7.562,
    tz: "Africa/Lagos",
  },
  ACC: {
    name: "Accra International",
    city: "Accra",
    country: "Ghana",
    lat: 5.605,
    lng: -0.167,
    tz: "Africa/Accra",
  },
  NBO: {
    name: "Jomo Kenyatta International",
    city: "Nairobi",
    country: "Kenya",
    lat: -1.319,
    lng: 36.928,
    tz: "Africa/Nairobi",
  },
  JNB: {
    name: "O. R. Tambo International",
    city: "Johannesburg",
    country: "South Africa",
    lat: -26.139,
    lng: 28.246,
    tz: "Africa/Johannesburg",
  },
  ADD: {
    name: "Addis Ababa Bole International",
    city: "Addis Ababa",
    country: "Ethiopia",
    lat: 8.978,
    lng: 38.799,
    tz: "Africa/Addis_Ababa",
  },
  CAI: {
    name: "Cairo International",
    city: "Cairo",
    country: "Egypt",
    lat: 30.122,
    lng: 31.406,
    tz: "Africa/Cairo",
  },
  DXB: {
    name: "Dubai International",
    city: "Dubai",
    country: "United Arab Emirates",
    lat: 25.253,
    lng: 55.366,
    tz: "Asia/Dubai",
  },
  DOH: {
    name: "Hamad International",
    city: "Doha",
    country: "Qatar",
    lat: 25.273,
    lng: 51.608,
    tz: "Asia/Qatar",
  },
  IST: {
    name: "Istanbul Airport",
    city: "Istanbul",
    country: "Turkey",
    lat: 41.275,
    lng: 28.752,
    tz: "Europe/Istanbul",
  },
  LHR: {
    name: "Heathrow",
    city: "London",
    country: "United Kingdom",
    lat: 51.47,
    lng: -0.454,
    tz: "Europe/London",
  },
  CDG: {
    name: "Charles de Gaulle",
    city: "Paris",
    country: "France",
    lat: 49.01,
    lng: 2.548,
    tz: "Europe/Paris",
  },
  JFK: {
    name: "John F. Kennedy International",
    city: "New York",
    country: "United States",
    lat: 40.641,
    lng: -73.778,
    tz: "America/New_York",
  },
} as const;

export type AirportCode = keyof typeof AIRPORTS;

export const AIRLINES = {
  P4: "Air Peace",
  QI: "Ibom Air",
  VK: "ValueJet",
  AW: "Africa World Airlines",
  KQ: "Kenya Airways",
  ET: "Ethiopian Airlines",
  MS: "EgyptAir",
  EK: "Emirates",
  QR: "Qatar Airways",
  TK: "Turkish Airlines",
  BA: "British Airways",
  VS: "Virgin Atlantic",
  AF: "Air France",
  DL: "Delta Air Lines",
} as const;

export type AirlineCode = keyof typeof AIRLINES;

type Network = { hub: AirportCode; serves: readonly AirportCode[] };

// Each airline flies from its hub to the airports it serves, like a real network.
// Any two airports the same airline covers are connected, directly or through its hub.
const NETWORK: Record<AirlineCode, Network> = {
  P4: { hub: "LOS", serves: ["ABV", "PHC", "KAN", "ENU", "ACC", "LHR"] },
  QI: { hub: "LOS", serves: ["ABV", "PHC", "ENU"] },
  VK: { hub: "LOS", serves: ["ABV", "PHC"] },
  AW: { hub: "ACC", serves: ["LOS", "ABV"] },
  KQ: {
    hub: "NBO",
    serves: ["LOS", "ACC", "JNB", "ADD", "CAI", "DXB", "LHR", "CDG"],
  },
  ET: {
    hub: "ADD",
    serves: [
      "LOS",
      "ABV",
      "ACC",
      "NBO",
      "JNB",
      "CAI",
      "DXB",
      "DOH",
      "IST",
      "LHR",
      "CDG",
      "JFK",
    ],
  },
  MS: {
    hub: "CAI",
    serves: [
      "LOS",
      "ABV",
      "ACC",
      "NBO",
      "JNB",
      "ADD",
      "DXB",
      "DOH",
      "IST",
      "LHR",
      "CDG",
      "JFK",
    ],
  },
  EK: {
    hub: "DXB",
    serves: [
      "LOS",
      "ABV",
      "ACC",
      "NBO",
      "JNB",
      "ADD",
      "CAI",
      "DOH",
      "IST",
      "LHR",
      "CDG",
      "JFK",
    ],
  },
  QR: {
    hub: "DOH",
    serves: [
      "LOS",
      "ABV",
      "ACC",
      "NBO",
      "JNB",
      "ADD",
      "CAI",
      "DXB",
      "IST",
      "LHR",
      "CDG",
      "JFK",
    ],
  },
  TK: {
    hub: "IST",
    serves: [
      "LOS",
      "ABV",
      "ACC",
      "NBO",
      "JNB",
      "ADD",
      "CAI",
      "DXB",
      "DOH",
      "LHR",
      "CDG",
      "JFK",
    ],
  },
  BA: {
    hub: "LHR",
    serves: [
      "LOS",
      "ABV",
      "ACC",
      "NBO",
      "JNB",
      "CAI",
      "DXB",
      "DOH",
      "IST",
      "CDG",
      "JFK",
    ],
  },
  VS: { hub: "LHR", serves: ["LOS", "NBO", "JNB", "JFK"] },
  AF: {
    hub: "CDG",
    serves: [
      "LOS",
      "ABV",
      "ACC",
      "NBO",
      "JNB",
      "ADD",
      "CAI",
      "DXB",
      "DOH",
      "IST",
      "LHR",
      "JFK",
    ],
  },
  DL: { hub: "JFK", serves: ["LOS", "ACC", "JNB", "LHR", "CDG"] },
};

export type RouteOption = { airline: AirlineCode; via?: AirportCode };

function covers(airline: AirlineCode, code: string) {
  const { hub, serves } = NETWORK[airline];
  return hub === code || serves.some((s) => s === code);
}

// Direct flights if any airline has them, otherwise up to 3 one-stop options.
export function findRoute(from: string, to: string): RouteOption[] {
  if (from === to) return [];
  const all = (Object.keys(NETWORK) as AirlineCode[]).flatMap(
    (airline): RouteOption[] => {
      if (!covers(airline, from) || !covers(airline, to)) return [];
      const { hub } = NETWORK[airline];
      return hub === from || hub === to
        ? [{ airline }]
        : [{ airline, via: hub }];
    },
  );
  const direct = all.filter((o) => !o.via);
  return (direct.length > 0 ? direct : all).slice(0, 3);
}

// Fills the "To" dropdown, so users can only pick places they can actually fly to.
export function destinationsFrom(from: string): AirportCode[] {
  return (Object.keys(AIRPORTS) as AirportCode[]).filter(
    (code) => findRoute(from, code).length > 0,
  );
}
