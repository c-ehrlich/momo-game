# Momo: design

## What it is

A cozy 3D exploration game for a 7-year-old girl, played mainly on iPad. She plays as herself and travels between islands based on real places from her family's life. There is no way to fail. The light goals are:

- **Passport stamps:** one per city, stamped at passport control when she lands. Konan's is the welcome back from her first flight home.
- **Helping her family:** people ask her for small things (Baba needs bread and a tomato for dinner). Her notebook has the list, in pictures, a page per place. A quest can end in a photo she keeps. On Papa's day off she is the boss: she picks what they do and in what order, and he follows her. In Vienna she finds her own way to Omi's door with a picture postcard, orders and pays in the café, and is let in on Tobi's plan to get Papa with snowballs. It all leads up to the summer festival in Konan, where everyone she has visited comes to her.
- **Photos:** each place has a few things she wants a picture of, on a checklist in her notebook.

The game also works well as a goal-free toy. Most of the "doing stuff" is the world reacting when she touches it: petting cats, scaring pigeons, ringing bells, buying drinks, kicking balls.

## Islands (planned)

| Island          | Notes                                                                                                                             |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Konan, Shiga    | Home base. Her grandparents' house, her house, her street.                                                                        |
| Kansai Airport  | An airport on an actual island, the train from Konan. Ramen, takoyaki, a model plane over check-in.                               |
| Bangkok         | Where Papa lives. Tuk-tuks, street food, Skytrain, soi cats, Papa's apartment. A "Papa" NPC lives here (later: real multiplayer). |
| Bangkok Airport | Big roof on trusses, a golden serpent, pad thai and coconut ice, a skytrain to the city.                                          |
| Vienna          | Where the family lived. Tiled cathedral roof, Riesenrad, red-white trams, Würstelstand.                                           |
| Vienna Airport  | Box roof, a little Riesenrad, Würstel and wafers, fields and wind turbines, the train to the city.                                |

Every trip goes through airports: the train from a city to its airport, check in for one of the other cities (a boarding pass), security, the gate with that city on it, a flight, then passport control, the baggage carousel and the train into the new city. The three airports share one floor plan and differ in theme, food and the view outside. She never arrives alone the first time: someone she loves waits at the welcome doors, walks a few steps ahead of her to the train, rides along and brings her somewhere warm (Papa to his flat, Tobi to Papa and the postcard, Mama home to Baba and Jiji). She steers; they wait for her.

Islands are cozy miniatures of personal places, not accurate maps. Each island is its own scene, loaded when she lands, to keep iPad memory in check.

## Story

She types her name at the start (or a grown-up helps). On the first morning she wakes up and Mama comes into her room with a present: her own camera. From then on, each place has a few things she wants a photo of. When she has all of them, something special happens in that place, once (the events are still to be designed). When Jiji's wall has her photos from Bangkok and Vienna, it's festival night: Baba helps her into her yukata, Papa, Omi and Tobi step off the train, and the whole family plays at the stalls and watches the fireworks together. The photo of everyone hangs at home, and a lantern by the shrine brings the festival back whenever she likes. Mama talks her through it in short lines, and the camera flies into its button so she knows where it went.

## Look and feel

- Inspired by the _feel_ of cozy small-character exploration games: chunky rounded shapes, warm pastel colors, soft light, lots of small life everywhere. All art is original; don't copy any existing game's characters or assets.
- A small main character makes small spaces feel big. One street block should feel like a world.
- Every interaction gets feedback: a sound, particles, squash and stretch.
- Movement should feel bouncy and forgiving: coyote time, jump buffering, auto-step up curbs, a camera that follows on its own.

## Rules for a 7-year-old

- No reading required. Icons and pictures carry meaning. Labels are short (place names, item names, Thank you! / ありがとう！), in English or in hiragana/katakana.
- People may talk, in the talk box: one or two short sentences at a time, words she knows, and never a clock on it. How they feel shows on their face and in how they move, not in signs or icons. Whatever they ask her to do must also be clear without reading (a button that bounces, a pointing finger). Nobody speaks real words out loud; they babble.
- Big touch targets. Left thumb: floating joystick. Right side: jump button, plus a context action button that appears with an icon when something is usable.
- No fail states, no timers, nothing scary, autosave.

## Privacy

The repo is private. If a public web build is ever shared, leave her real house and other identifying details out of it, or put it behind a password.

## Current state

The prototype is a rural Shiga-style neighborhood for tuning the feel (generic, not her real street): a narrow lane lined with concrete block walls, old tiled-roof houses with pruned pines, utility poles and gutters, a wider road crossing it, rice paddies behind the houses with egrets and scarecrows, mountains on the horizon, and a little railway with a level crossing, a two-car train and a station. There is also a shop with a climbable roof, a park with a hill, a shrine, cats, pigeons, butterflies, balls, benches to sit on and vending machines. Progress is saved in the browser.

## Next steps (rough order)

1. Tune the feel on a real iPad.
2. The avatar maker.
3. Konan island with the grandparents' house.
4. Kansai Airport and flying between islands.
5. Bangkok.
6. Install as an app (Capacitor) if the home-screen web app isn't enough.
7. Multiplayer with Papa.
