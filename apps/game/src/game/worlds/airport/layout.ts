/**
 * The airport's floor plan: one long hall, two floors, the same in every theme.
 *
 *   +z  landside glass ───────────────────────────────────────────────────────────────── Z1
 *       │ check-in hall                 │ station │ meeting │▕ baggage hall             │
 *       │  (centerpiece, check-in desks,│  track  │  area   │▕  (carousel, escalators   │
 *       │   escalators up)              │  x = 0  │         │▕   down from arrivals)    │
 *       ├─ back wall (ground floor) ── ZB ── balcony edge (2F) ───────────────────────────┤
 *       │ 2F before security (café,  │sec│ 2F airside: food, shop, gates 1 and 2 │arrivals│
 *       │  play plane)               │   │                                       │corridor│
 *   −z  airside glass, planes outside ────────────────────────────────────────────────── Z0
 *       X0                         SEC_X                                     ARR_X       X1
 *
 * The ground floor (y = 0) is the landside band z ∈ [ZB, Z1]; the upper floor (y = F2) is the
 * airside band z ∈ [Z0, ZB], a balcony along the whole hall that looks down into it. Everything
 * on the ground floor is open to the roof, so the follow camera sees both floors.
 */

export const X0 = -30;
export const X1 = 32;
export const Z0 = -14;
export const Z1 = 12;
/** The balcony edge: ground floor in front of it (+z), upper floor behind it (−z). */
export const ZB = -2;
/** Upper floor height, and the slab's thickness under it. */
export const F2 = 4.2;
export const SLAB = 0.4;
/** Thin floor surface on the ground floor. */
export const FLOOR = 0.06;

// --- Ground floor ---
/** The station between the check-in hall and the meeting area: one track along z, a platform on each side. */
export const STATION = { x0: -6, x1: 6, track: 0, edge: 1.6, buffer: 1.4 };
/** The baggage hall's wall, with the welcome doors in it at z = WELCOME_Z. */
export const BAG_X = 14;
export const WELCOME_Z = 0.2;
export const CHECKIN = { x0: -27, x1: -15, z: 4.2 };
export const CENTER = { x: -21, z: 8.6 };
export const CAROUSEL = { x: 21, z: 6.6, L: 5, ri: 1.35, ro: 2.65, top: 0.36, hood: 0.95, speed: 1.4 };

// --- Escalators: pairs (up and down) from the ground floor at z = ESC_Z to the balcony edge ---
export const ESC_Z = 5.2;
export const ESC_W = 1.1;
/** In the check-in hall up to departures, and from the arrivals corridor down to the baggage hall. */
export const ESC_DEP = { up: -10.8, down: -9.2 };
export const ESC_ARR = { up: 30.0, down: 28.4 };

// --- Upper floor ---
/** The security line across the balcony (an X-ray arch in the middle of a low partition). */
export const SEC_X = -6;
export const ARCH_Z = -7.5;
/** The glass between the departures area and the arrivals corridor. */
export const ARR_X = 24;
/** Departure gates (door in the airside glass) and the arrival gate. */
export const GATES = [2, 16];
export const ARR_GATE = 28;
/** Food court stalls, the shop and the toy cart, on the upper floor. */
export const STALLS = [4.2, 19.6];
export const SHOP = { x: 11.6, z: -8.2 };
export const TOY = { x: 9, z: -11.4 };
/** Moving walkways along the balcony edge. */
export const BELTS_Z = [-2.95, -4.65];
export const BELTS_X = [-3, 21.4];
/** Before security: the café and the play plane. */
export const CAFE = { x: -26.6, z: -8.6 };
export const PLAY = { x: -15.4, z: -9.2 };
