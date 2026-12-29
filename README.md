# Apex GP — Original Teams

[**Play Original Teams**](https://nyfeblade.github.io/apex-gp/) · [Download the offline game](https://github.com/nyfeblade/apex-gp/releases/latest) · [Deployment history](https://github.com/nyfeblade/apex-gp/actions/workflows/pages.yml)

Race a three or five lap Grand Prix, drive solo, compete in a championship or play through *The Second Seat*. Use **↑ / ↓** for progressive throttle and braking, **A / D** for steering, **C** for the camera and **P** to pause. Xbox and DualSense controllers are supported.

Use a WebGL 2 browser with hardware acceleration. The hosted menu accepts a launch choice while the circuit loads. Hosted textures, fonts and audio have separate cacheable URLs. Story dialogue and camera tracking load on demand. For offline play, open the standalone HTML with its built-in game assets. Saves stay in that browser profile and location. Click or press a key to enable audio. If a circuit reload suspends sound, click the audio button in the game. The **Ultra** setting uses extra antialiasing and resolution. Switch to **High** or **Low** if the game stutters.

## Setting up Ultra

Open **Settings → Graphics → Ultra** for live mirrors, wet reflections, heat haze and close-up visor effects. The desktop **Pixel budget** limits the scene to Auto, 1440p or 4K within your native resolution. **Frame target** offers 60, 90 and 120 fps. With **Render scale → Adaptive** the game measures display cadence, adjusts scene resolution after repeated missed frames and waits before retrying a resolution that stuttered. **Fixed** holds the selected pixel budget within the native screen size, even when frame rate falls. Both Ultra modes keep 4× multisampling and full ambient occlusion and shutter sampling. The HUD stays sharp. **Settings → Frame meter → On** shows actual fps, the 95th percentile frame interval and the current internal resolution per view. At a steady 60 fps, frames arrive about 16.7 ms apart. Adaptive can use a smaller internal image on busy grids, including on high-density displays. Performance depends on the device, display, browser and field of view.

In single-player, press **I** or **D-pad down** to open the wheel menu. Check tire temperatures across the tread, individual brake temperatures, power unit heat and remaining life. Use **U** or **D-pad up** to select front brake bias, engine map or next tires. Adjust with **comma / period** or **D-pad left / right**. Close the panel to restore normal pit shortcuts. Use **V**, or **Y / Triangle** while the panel is open, to peel the visor film.

Use **Attack** for brief passes. Sustained heat costs power and can end a race with full damage enabled. **Save** cools the power unit faster. Only Story has spoken dialogue and team radio. **Settings → Race engineer → Story voice** keeps captions in all other modes. Choose **Captions** for text-only radio everywhere, or **Off** to hide radio calls. Live Story advice uses an installed English voice where available. Helmet breathing has its own switch.

## Two players on one screen

Choose **Split screen**, press **L** or click **R3** from the garage. Player 1 drives on top, Player 2 on the bottom. This is local multiplayer on one computer. Both players see the same race, weather and flags. Choose the circuit, weather, driving assists and damage level in **Race setup** before opening split screen.

1. Connect two Xbox or PS5 DualSense controllers in any combination and press a button on each. Use USB or Bluetooth and a browser with standard gamepad mapping. You can also use a controller plus a keyboard, or share the keyboard using WASD and the arrows.
2. Check the assigned devices and choose different teams. Use the shoulders to change your own car. Select **Duel** or **12 cars** with ten AI drivers, then 1, 3 or 5 laps. Open **Controls** for the bindings. Press **Menu / Options** to launch.
3. Use the left stick to steer, RT / R2 for throttle and LT / L2 for brakes. X / Square changes only your camera. Both cars can pit in multi-lap races. Service takes place in real time so the other player can keep driving.
4. Press **Menu / Options** or **Esc** to pause both views. Disconnecting a pad pauses the race. Reconnect it or claim the free seat with A / Cross on a spare controller, W or ↑. Rumble depends on device and browser support.
5. Both drivers can finish their laps. If one finishes or retires, the remaining player can keep racing or choose **End race** from pause to record a DNF. Split-screen results do not change the solo championship or story.

## Original Teams

Choose **Veloce**, **Orion**, **Vertex**, **Corsa**, **Riviera** or **Aurelia**. The game uses fictional team colors, numbers and decals. All releases and deployments from this project build Original Teams.

Choose **Inspect car** or press **V** in the menu to see the OpenWeld car under studio lights. Drag to orbit, use the slider or mouse wheel to zoom, and press left or right to change teams. Select **Trackside** to compare the same angle at the circuit. Press **X** to switch lighting and **S** or **Save photo** to export a PNG without menus at the current rendering resolution. Escape returns to the menu.

On a controller, press **Y / Triangle** to inspect. Use the left stick to rotate, triggers to zoom, shoulders to change teams, **X / Square** to switch lighting, **A / Cross** to save and **B / Circle** to leave.

## The Second Seat

Select **Story campaign** under the quick race buttons, press **J** or click the left stick from the main menu. You drive Veloce 27. Pick Club, Pro or Elite rivals and choose Sprint (1–3 laps) or Long (3–5 laps). Listen to Mara’s briefings, make your own calls and race all eight rounds. Navigate with the arrows and Enter, a pointer, or D-pad and A / Cross. Escape or B / Circle goes back. The X in the corner closes the story.

- Outscore your teammate Nico Reyes in car 92. A race win earns 25 points. The other scoring places earn 18, 15, 12, 10, 8, 6, 4, 2 and 1. Ties go to countback, starting with wins. Your decisions, targets and contract offers can lead to five different endings.
- Chapters four and eight have one-lap qualifying. Summit requires a stop. Press B on the keyboard or D-pad up before pit entry on the indicated lap. A missed stop carries a 25-second penalty. Contact targets use the incident counter.
- The objective under the standings turns green while you are meeting it. Team radio uses the effects level and has captions. The garage scenes play automatically, with two synthetic English voices. You and Nico have been friends since karting. Now you have eight races to earn the same seat. The debrief and ending depend on your results. In-engine introductions, racing, onboard cameras, highlights and replays use your usual controls and cinematic settings.
- During a scene, press Space or P to pause, Left or Right to move between lines, M for sound, C for captions, or S to skip. Drag the time bar to scrub. On a gamepad use A / Cross for pause, X / Square for captions, Y / Triangle to skip and D-pad left or right to move by line. Skipping a scene leaves the choice or result up to you.
- Open **Story debrief** after a race. Accepting a result locks it in, including a retirement. On retirement, the running order at the time determines points, with retired cars scoring zero. Retry returns to that race’s grid. Your current choice, qualifying grid, pending result and accepted rounds save locally under `apex-gp-second-seat-v1`. Keep site storage enabled. You may see a brief reload when changing tracks. Leaving mid-race restarts from the grid.
- **Season record** shows all twelve drivers, your decisions and the targets you met. Use the replay buttons to revisit a chapter. **New story** asks before erasing the campaign. This leaves Championship untouched. Browser and desktop saves are separate.

### Desktop playtest

The optional `desktop/` folder contains an Electron project for Original Teams. See its README for building on Windows or macOS. The Apple Silicon playtest uses a local ad hoc signature. It has no publisher signature, notarization, Steamworks connection or cloud save. Other platforms and real controllers need testing before release. Review all artwork, recording and music permissions for the intended release.

## Your first weekend

- **Quick race** on the home screen starts a standalone race from P8 against eleven rivals. Click **3 laps** or **5 laps**, or press **3** or **5** on the keyboard. Both buttons stay available in Free Drive. Qualifying is skipped and pit stops are optional. The saved championship is unaffected.
- **Championship** starts a six-round season with one-lap qualifying, a required stop, a 12-driver points table and two entries per team. Select a team on the home screen before starting. Choose 3, 5 or 12 laps per round. Your qualifying grid and completed results save automatically in the same browser when storage is available. Return to Championship to continue. An unfinished race resumes from its grid. Resetting the championship requires confirmation.
- In the championship garage, walk around the car with **A / D**, the left stick or a drag. Pick a qualifying or race strategy with the arrows or D-pad. The selection sets tires and engine map. Press **Enter** or **A / Cross** to get in, then press again to skip the camera move. Finish in the top three with cutscenes enabled to see the podium. Points, teammate results and contacts shape reputation, rivalries and contract offers for the next season.
- **Grand Prix** supports quick starts in P8 and one-lap qualifying against eleven simulations on clear track. Race setup offers 1, 3, 5 or 12 laps. The five longer layouts add full distance. In races of at least 12 laps, fuel mass, consumption, stint length and tire wear affect strategy. Pit stops do not add fuel.
- **Free drive** starts on an empty circuit with no countdown or lap limit. Use **Pause → Lap analysis** to review three sectors and your best clean lap. Service, recovery and barrier-contact laps are flagged. **Time trial** is a separate standing-start medal challenge.
- Open **Race setup** for a circuit map and Clear, Sunset, Rain or Dynamic conditions. Rain reduces tire grip, cools tires faster and makes painted curbs slippery for the whole field. In fixed Rain, all three tire grades use directional tread and blue sidewall markings. Soft, Medium and Hard still determine grip, temperature and wear. Spray and diffuser mist follow moving cars. High and Ultra show refracted droplets on the cockpit and onboard cameras, with a separate view for each local driver. Ultra adds track reflections.
- **Dynamic** starts dry. Showers build on the race clock and water drains more slowly than the rain eases. Traffic clears a line through standing water. Use intermediates for shallow water and wets for deep water. The pit wall updates the suggested tires until you select a set manually. In later championship seasons Coast uses this forecast.

| Round | Layout | Length | Weather | Full-distance GP |
| --- | --- | --- | --- | --- |
| 1 | Grand Prix | 5.42 km | Clear | 57 laps |
| 2 | Mistral | 6.84 km | Sunset | 45 laps |
| 3 | Coast | 6.28 km | Rain | 49 laps |
| 4 | Summit | 4.76 km | Clear | 65 laps |
| 5 | Sprint | 2.98 km | Sunset | Short formats |
| 6 | Harbour | 5.90 km | Clear | 52 laps |

The top ten score 25, 18, 15, 12, 10, 8, 6, 4, 2 and 1. Equal totals use wins, then second places, and so on. Retired cars get zero. When you finish, the simulation runs on to classify the other drivers. If you retire, rivals are scored in their order at your retirement. The round history marks that snapshot. Saves belong to each edition and browser location. Changing file paths or clearing site storage can make them unavailable.

## Race control and pit stops

The four wheel crews work on staggered clocks. Each socket follows its own nut, the old tires retain their stopped rotation, and replacement tires seat before the gun withdraws. A damaged front wing brings additional mechanics to the box. A camera above the nose follows the incoming assembly as the fitters lower it into place.

Select **Pit practice** on the home screen or press **B** for a close look at your team changing four tires. Choose a different team in the menu to see its colors and garage. The stop uses the same animated crew, camera cuts and wheel-gun sounds as the race.

Choose **Race setup → Grand Prix** and at least three laps. **One stop** adds a 25-second penalty for missing service. **Free** allows optional stops. In three- and five-lap races, one teammate can extend a healthy set to the finish. A driver in the top three may also stay out to protect a small lead. Rivals plan staggered stops and can change their calls because of tire wear, punctures or front-wing damage. The entry closes on approach to the final lap. Time trials, qualifying and one-lap races have no pit calls.

1. **T** cycles the next compound. **B** requests or cancels a stop. You can also use the on-screen box and tire buttons, the pause menu or the D-pad. Call before the split, roughly 240 m before the timing line. To enter manually instead, follow the blue PIT IN lane on the right and cross its line. If you miss the entry, the crew waits for the next available lap.
2. At the entry the driver takes over the lane, uses the 80 km/h limiter, waits for a teammate if needed, and stops on the marks. The camera follows the four wheel crews, jacks and stabilizers. Slow motion affects the whole simulation. The timing display counts race seconds.
3. A clear four-tire change takes about 2.47 race seconds. Significant front-wing damage extends service to about 5.38 seconds. Tire pressure and wear reset. Suspension, floor, power unit and rear-wing damage remain. A red release light means hold for service or traffic. Control returns after the automatic exit.
4. Choose **Trackside replay** at the end of practice or promptly after a racing stop to review it. Seek or slow playback to inspect the work. The game stores the last 20 race seconds.

**Battles → Race** varies the risks by driver and situation. **Intense** makes braking errors more likely under pressure. It keeps the same underlying pace targets. Rivals look for a run in the tow, check both passing lanes and can cover the inside before braking. They race either player in split screen and stay committed across the timing line. Lapped traffic leaves room without counting as a pass for position. A late brake can cause tire smoke, a missed turn, a spin or contact. Incidents depend on the seed and how the field develops. A clean race is possible.

A **local yellow** slows cars near a spin, heavy impact or retirement. Passing is restricted in that zone. Once you clear it, you can race again. Drivers elsewhere on the circuit continue at racing speed.

The flag zones, automatic speed control and optional stop penalty are simplified rules for these fictional layouts. Crew roles and flag meanings draw on Formula 1’s [pit-stop guide](https://www.formula1.com/en/latest/article/anatomy-of-a-pit-stop-how-do-f1-teams-service-their-cars-in-less-than-two.5p9LNdd8XJdvP4mRsXoGsB) and [flag guide](https://www.formula1.com/en/latest/article/the-beginners-guide-to-f1-flags.T5DqOqbWI6S4Va8Y5yMld).

## Drive

The first visit opens the Grand Prix layout in a field of 12. Choose a team and hold the accelerator during the countdown. The start is automatic when the five lights go out.

For two-handed driving, steer with **A / D** and use **↑** and **↓** as pedals. A short press of ↑ feeds in a little power. Hold for 240 ms to request full power and release to lift off. The brake reaches full travel in 125 ms and takes priority over throttle. **W / S** still request full input immediately, and **← / →** still steer. Tap for a small correction, hold to tighten a turn and release to let the wheel unwind. All previous bindings still work.

| Control | Keyboard |
| --- | --- |
| Accelerate | ↑ progressively or W for full input |
| Brake and engage reverse | ↓ progressively or S for full input. Hold through a stop to reverse. |
| Drift | Hold Shift while steering, then ease off Shift and countersteer |
| Steer | A and D, or left and right |
| Deploy electric boost | Hold Space |
| Cycle chase, cockpit, nose and T-cam | C |
| Lower or raise the cockpit seat 1 cm | [ or ] |
| Camera wheel settings or disconnect | K |
| Skip a film | Space or Enter |
| Look behind | Hold X |
| Recover position at reduced speed | R |
| Call or cancel a stop / select next tires | B / T |
| Wheel menu / next item / adjust | I / U / comma or period |
| Visor tear-off | V |
| Shift down and up | Q and E |
| Return to automatic gears | G |
| Hide or restore overlays during driving or replay | H |
| Pause or resume | Escape or P |
| Mute or toggle fullscreen | M or F |

While reversing, use W to brake and return to forward drive. In reverse, an extra mirror above the car shows traffic behind you. With **Ultra** graphics, the onboard mirrors are live during forward driving too.

The initial camera is inside the cockpit. The halo has a 20 mm central support in this model. The cockpit softens its visibility to approximate binocular sight on a single display. External cameras show the solid structure. Settings adjusts seat height by up to 4 cm either way. T-cam is the higher broadcast view. Press **H** to keep only the steering wheel display, shift lights and mirrors in view. Try **Settings → Camera motion → Reduced** if you prefer a steadier picture.

For a controlled slide, turn in at moderate speed and hold **Shift** or **B / Circle**. With camera steering, lower the wheel about one sixth of your grip width while turning at least 10°. A live drift angle appears on the HUD. Ease off the drift control and steer briefly against the slide to catch it. The drift input is a gameplay aid. It changes the rear grip, rotation and speed loss of your car only. Normal steering and opponent pace are unchanged.

## Camera wheel

Press **K** in the menu and select **Hands** or **Object**. Choose **Enable camera** and allow access. For Hands, hold something rigid with both hands visible at nine and three. For Object, center two distinct printed details in the rings. Keep level and still until the calibration locks. Test the gauges before driving.

Turn the object to steer. Push it toward the screen to accelerate, draw it back to brake and lower it while turning to drift. Keep your grip width fixed because image scale estimates depth. Avoid glare, strong backlighting and featureless objects. The model, motion tracking and frame processing are local. There is no microphone capture, video upload or recording. Small motions near centre are filtered more heavily than deliberate turns. A lost hand cuts the pedals immediately and lets steering return to centre over 225 ms. Brief dropouts preserve calibration. After a longer gap, bring the wheel back to centre to relock. A prolonged loss pauses driving. Press **K** to disconnect. Auto-throttle is suspended when the camera wheel is enabled. Keyboard, touch and gamepad controls remain available.

Use a browser that supports camera permissions, local WebAssembly and WebGL 2. If local files cannot access the camera, serve the HTML on localhost or HTTPS. Validation used simulated camera feeds and controller mappings. Real hardware, lighting, camera rate and latency will affect handling.

## Soundtrack and films

The default mix uses **Effects 85%** and **Music 70%**. The settings are independent. Double-click either slider to reset it. M toggles the master sound switch. **Settings → Race music** defaults to **Events**, keeping ordinary laps quiet. **+ Battles** brings music in for sustained fights with the driver one position ahead or behind and for the final racing lap. Choose **Continuous** to open with Dry Metallic Ticking. The music carries from the grid film into the race and crossfades through Half-Beat Silence, Pre-Qualifying Garage and Post-Race Drift before returning to the opener. The same rotation plays in free drive, time trials and qualifying. Both driving modes build intensity in a battle and on the last lap. Dry Metallic Ticking brings its bass and metallic hits forward during close racing. The other three tracks use extra percussion from the original recordings, synchronized to their beat. The mix gives the engine more space when driving music is off, and lowers the music under shifts, tire slip and impacts. Pit music dips below the wheel guns, then the driving track resumes. You can change modes from the pause menu and your preference saves in this browser. **Cutscenes → Off, Short or Full** sets film length. Camera wheel starts, free drive and pit practice skip the grid film.

| Recording | In the game |
| --- | --- |
| Dry Metallic Ticking | Continuous opener, including the grid and qualifying films |
| Pre-Qualifying Garage | Menu and qualifying introduction |
| Half-Beat Silence | Grid, optional close battles, highlight reel, replay and a separate pit riff |
| Dead Silence After Impact | Replay of a retirement caused by a recorded impact |
| Finish Line Burst | Victory or pole position |
| Post-Race Drift | Other race finishes |

The broadcasts render the game’s cars, track, timing and replay data. Space, Enter, A or Cross skips a film. Music can be muted independently of cutscenes.

## Corners and setup

Steering and braking have separate switches in **Race setup** and in **Pause → Settings**. New profiles start with steering assist, brake assist, auto-throttle and the racing line off. Saved settings carry over. Use **Race setup → Turn off all assists** to switch an existing profile to the same settings, including manual gears and ERS. The wheel follows your input. With the stick or keys centered, the car continues on its heading, including through a bend. You can still run wide if you carry too much speed. Brake assist reduces throttle and applies the brakes on approach without turning the car.

**Sport** and **Full** help you follow the curvature at your current offset. Steer to change your position across the road. Full leaves extra space at the edges. Brake assist uses the upcoming bends, road position, tire condition and damage to plan braking, regardless of steering mode. With both assists off, brake on the straight, ease off while turning and accelerate as you unwind the wheel. The green, amber and red racing line is a visual guide. With the line on and steering assist off, **AIM** gives an approximate apex speed in km/h based on the upcoming curvature and grip. Allow extra margin when running wide, following another car or carrying damage.

With steering assist off, tap A or D for small corrections. Hold the key as the bend tightens. Lifting and pressing again starts a fresh turn, so repeated taps give you less lock than one continuous press. On a controller, start with a partial stick movement and roll it farther as needed. **Settings → Steering response** offers Fine, Normal and Quick. Fine softens small movements, Quick responds sooner and all three allow full lock.

The tire model treats the front and rear axles separately. Heavy braking uses some of the grip you need to turn. Release pressure progressively into the bend. With the racing line on, look for an edge warning before the outside tire reaches the curb, or a front grip warning if the front tires are sliding.

**Gearbox** defaults to manual. Press E or the right shoulder button to shift up and Q or the left shoulder button to shift down. G or clicking the left stick restores automatic shifts for this run. The label by the speedometer shows AUTO, MAN or PAD. Choose **Paddles** in **Car setup** to shift up yourself and have the car downshift as you slow down. Watch RPM and the suggested gear. Selecting eighth early leaves very little wheel torque for corner exits. Each ratio changes engine speed, wheel torque, engine braking and the speed where the limiter cuts power. The gear change takes a fraction of a second. A downshift that would over-rev the engine is blocked.

**ERS** defaults to Manual. Hold Space, A or Cross to deploy battery power on a straight. The optional Race setting deploys earlier with a well-charged battery and holds back roughly 24% for a manual push.

**Pause → Live standings** and the final classification show each driver's peak speed in km/h. All gearbox modes share the same eighth-gear speed limit. In cockpit view, watch the fingers pull the paddles and the thumbs operate the pit and overtake buttons. A blocked downshift gives a paddle click without a gearbox impact.

**Rivals** use the same two-axle steering and tire model as a player with direct steering. Each driver has a reaction time, turn-in preference and willingness to defend. Drivers can leave room, take an alternative line, miss an apex, use too much curb or run wide. Close racing, dirty air, worn tires and damage can all increase error. Each start varies the decisions. Club drivers leave more room for braking and use less throttle. Pro and Elite can spend stored energy to attack or defend, keeping a smaller reserve for the last lap. Elite drives closer to the limit. Rivals plan their own paths through traffic, start on medium tires and can lock up, take damage or retire. Local yellow warnings appear as you approach a disabled car. Stopped rival cars are cleared after 10 seconds.

After a turn, open **Pause → Corner data**. Compare each driver's speed 80 m before the turn, minimum speed within 25 m of it, highest brake pressure across the approach and turn, and nearest tire clearance in the turn. A negative clearance means part of a tire crossed the inside of the painted line. Amber indicates raised curb contact. Drivers who haven't completed the window show dashes. Use Previous turn and Next turn or the D-pad to review earlier corners. In a time trial you get one row per turn.

Open **Race setup → Car setup** to choose tires, front brake bias, gearbox, ERS, steering response and damage. Soft tires warm quickly and wear faster. Hards take longer to get up to temperature. The HUD shows compound, modeled tire temperature, remaining life and lateral acceleration. The thin red and green bars show brake and throttle. A higher front brake bias can make the rear more stable but can lock the fronts. Manual mode blocks downshifts that would over-rev the engine.

## Impact and retirement

**Full damage** is on by default. Your car and detached parts retain their livery through contact, recovery and replay. The renderer uses the location, direction and energy of each hit to bend the mesh and mark the surface. The deformations are an approximation. Wings detach in sections and impact height is estimated. Glancing contact can scuff the floor and sidepod. A hard impact can tear off a wing, bend the suspension on the struck side, puncture a tire, damage the gearbox or open a cooling leak. A puncture continues to lose pressure. Running fast on the rim can finish off a weakened suspension link. A cooling leak can cause power loss and eventually overheating.

**R**, the right stick click and **Pause → Recover position** reposition a running car if space is available. Nothing is repaired. The race clock, tire condition and component damage carry over. Pause and scroll down for a component report. Impact load and energy are estimates from the simulation. Suspension, gearbox, chassis or engine failure cuts drive and ends your race once the car stops. Use **Replay incident** to review the crash or restart the session for a fresh car. A DNF cannot earn a medal or replace a best time. **Visual only** keeps immediate impact effects and loss of control while disabling lasting damage.

## Xbox and PS5 DualSense

Connect the controller to your computer, open the game in a browser with standard Gamepad mapping, then press a button to make the pad visible. If the browser blocks sound, click the game. The settings menu offers vibration and stick dead zone adjustment. Vibration requires a browser and controller that expose dual rumble. Controller input was tested through simulated standard mappings. Physical devices, adaptive triggers and console deployment were outside those tests.

| Action | Xbox | PS5 |
| --- | --- | --- |
| Steer | Left stick | Left stick |
| Accelerate / brake | RT / LT | R2 / L2 |
| Deploy boost / drift | A / B | Cross / Circle |
| Camera / look back | X / Y | Square / Triangle |
| Pit call / next tires | D-pad up / right | D-pad up / right |
| Single-player wheel menu | D-pad down | D-pad down |
| Manual down / up | LB / RB | L1 / R1 |
| Recover position | Click right stick | R3 |
| Return to automatic gears | Click left stick | L3 |
| Pause / HUD | Menu / View | Options / Create |
| Menu start / setup / inspect | A / X / Y | Cross / Square / Triangle |
| Select team | LB / RB | L1 / R1 |

Use the D-pad to navigate and change settings, the bottom face button to select and the right face button to go back. In the inspector, rotate with the stick and zoom with the triggers. The game pauses if the controller in use disconnects. Touch controls and digital shift buttons are available in mobile landscape.

Choose **Race setup → Time trial** for the selected layout’s gold, silver and bronze targets. Race and time trial bests are stored separately, with separate wet records.

## Race highlights

Choose **Race highlights** on pause or at the finish once two distinct moments are available. The game keeps selected clips from the current race including the start, passes, battles, pit work, contact, speed and finish. Use the chapter buttons, keyboard left/right or D-pad up/down. Each chapter has its own seek bar. Starting another session clears the clips. Highlights are separate from the continuous replay buffer.

## Trackside replay

Pause after driving for a second or finish the session and choose **Trackside replay**. The last 20 seconds are available. Director shot lengths vary with speed, track shape and traffic. The camera holds through large impacts. Choose **Continuous** for an uncut moving side view or **Aerial** for a continuous overhead view. Change cameras with C, pause with P, drag the timeline to seek, or select 0.25×, 0.5×, 0.8× or 1× playback. **View crash** jumps to just before the largest recorded player impact. H hides the overlays and Escape exits.

On a controller the bottom face button pauses, the left changes camera, the top jumps to an incident and the right exits. Use the bumpers to cycle speed and D-pad left/right to seek.

## Scope

Apex GP supports one or two local drivers in a browser with six fictional layouts at a shared Riviera venue. Sprint and Grand Prix share a plan at different scales. The longer layouts use a 15.2 m track width and 8 m grid spacing. This is an independent approximation using a common OpenWeld chassis, procedural animation and game physics. There is no official telemetry, circuit homologation, licensed championship, detailed material fracture simulation, changing weather, online play or Steam integration. Three tire compounds are modeled. Rain applies a grip model to them without separate wet tire types.

The standalone game can be served as index.html on a static HTTPS host. Check the credits before redistributing third-party assets.

## Rebuild

The source includes game-ready assets in `media/`. Use Node.js 22 or newer. Run these commands inside the extracted project.

```sh
npm ci
npm test
npm run build
```

The build creates `Apex GP - Original Teams.html`. See **SIMULATION.md** for the simulation interface. The normal suite covers input, handling, service, weather, highlights, championship scoring and all six layouts. Use `npm run test:pit` for jack, crew, tire and wing clearance checks. Use `npm run test:steering` to run 240 scripted laps across six layouts with steering assist off, varying input timing, controls and brake help. Run `npm run test:distance` separately for two complete long races.

## GitHub Pages

The [Pages workflow](.github/workflows/pages.yml) runs the tests on pushes to `main` and publishes Original Teams after they pass. To reproduce the site, run `npm ci` and `npm run build:pages` with Node.js 24. Serve the entire `_site` directory over HTTP. The menu in `index.html` loads the game script and local assets by relative URL. The standalone copy in `_site/offline.html` matches `Apex GP - Original Teams.html`. The site also includes [credits](CREDITS.txt) and the [adapted performance database](media/performances.json).

The public entry point is `build.mjs`. It always builds the six fictional teams defined via `livery.js`. The Pages step checks the team list, the embedded PNG and the files in `_site` before upload. Keep generated HTML, archives and alternate artwork out of this repository.

## Edit the car

Open **Veloce 27.openweld.json** in OpenWeld. Save your changes as a separate file. The game applies its own decals, paint finishes, tire textures and lights at runtime. Keep the original material and wheel group names for compatibility.

Rebaking requires an OpenWeld source checkout with its dependencies installed. The bundled car is already baked, so you can skip this step if you are only editing the game. To bake an edited car, point OPENWELD to the checkout containing src/engine.js and run the following from this project.

```sh
OPENWELD="/path/to/openweld" npm run model -- "/path/to/edited.openweld.json"
npm run build
```

The bake writes **media/car.dat** with vertex ambient occlusion and two levels of detail. Running the model command without the optional file regenerates the original JSON and baked mesh.

## Source guide

- **model.mjs** builds and bakes the OpenWeld car. **sidepods.mjs** shapes the intake lips, radiator ducts and cooling blades.
- **foreplane.js**, **aero-skin.js** and **rear-wing.js** add the detailed wing profiles and hardware at runtime. **driver-seat.js** fits the suit and restraints behind the wheel. Use **Inspect car** to check the assembled model after rebuilding.
- **tyre-surface.js**, **wheel-cover.js** and **rain-tread.js** shade each tire using its recorded rotation, temperature and wear. **rain-skin.js** and **rain-signal.js** handle water on the car and the flashing rear lamps.
- **circuits.js** and **course-data.js** define the layouts. **base.js**, **world.js** and **weather.js** render the venue and conditions. **grove.js** shapes the trees and **riviera.js** builds the town.
- **main.js**, **car.js**, **broadcast.js**, **post.js** and **particles.js** render the field, cameras and effects. **car-rivals.js** batches the field by mechanical assembly and animates nearby drivers.
- **sunlight.js** blends the moving and stationary shadow maps. **track-finish.js** and **pit-exterior.js** shade the track edges and garage bays. **rain-optics.js** refracts the mounted camera views in rain.
- **helmet.js** builds and animates the driver’s helmet. **cockpit.js** and **drivers-arms.js** handle the moving gloves, steering wheel and dashboard display.
- **originals.js** and **custom.js** define the fictional teams, colors, decals and driver numbers.
- **session.js** exchanges control and telemetry packets with the fixed-step simulation in **race.js**, **dynamics.js**, **driver.js**, **racecraft.js**, **damage.js** and **collisions.js**. **corner-log.js** records corner comparisons from telemetry. **wreck.js** deforms the model and adds torn surfaces. **impact.js** renders the breakaway wing parts, smoke, sparks and debris.
- **traffic.js**, **duels.js**, **steward.js** and **pit.js** handle rival attacks, cautions, classification inputs and pit strategy. **marshal.js**, **crew.js** and **box-scene.js** animate the flags and pit work.
- **engine.js** and **power.js** mix a continuous V6 pulse train with filtered exhaust, overrun, kerbs, wind, shifts, tires, impacts and individually positioned rival engines.
- **pads.js**, **controls.js**, **ui.js**, **hud.js**, **layout.html** and **style.css** handle the menus, controls and timing displays.

- **weekend.js**, **lap-trace.js** and **championship.js** run qualifying, sector timing and persistent standings.
- **director.js**, **race-score.js**, **film-camera.js**, **moments.js** and **broadcast.js** handle music cues, shots and race highlights.
- **camera-wheel.js**, **wheel-worker.js**, **wheel-math.js** and **prop-tracker.js** handle local camera input.

See **CREDITS.txt** for assets and licenses.


### Editing the campaign scenes

The paths, turns and prop cues live in `story-blocking.js`. `story-walk.js` plans the foot contacts and drives the hips, knees and shoes. `story-props.js` supplies the work cart and racing boots. `story-foley.js` schedules footsteps and handling sounds on the same clock as the dialogue. The game animates the actors in real time using `story-actors.js` and `story-faces.js`. The garage, lighting and camera moves live in `story-set.js` and `story-camera.js`. The performance clock in `story-stage.js` also schedules the audio. Keep cue times, captions and jaw movement data in `story-voices.js` in sync with the mono recording in `media/story-voices.mp3`. Run `node cinema-check.mjs` to test dialogue coverage and mouth movement across the campaign.

The packed head models ship with the source. A normal game build uses those files directly. For optional asset development the archive includes a separate `face-source` directory. Run `npm install --no-save sharp` there in a disposable copy, followed by `sh rebuild.sh`. This step needs internet access, uv, curl, shasum and unzip. The script checks downloaded MakeHuman sources against their recorded checksums and writes a new `face-rig.dat` locally. Replace the copy in `media` to use it.

### Captured performances

Mara and Nico use adapted human motion in the story scenes, debriefs and endings. The actors in the reference performances spoke different dialogue. The voices here are the original synthetic game voices. The face animation combines markerless tracking of filmed expressions with phonetic alignment of those voices. The game needs no webcam, microphone or online tracking service for character animation.

- The walk cycles and upper-body performances in `story-body-capture.js` come from four CMU Graphics Lab trials. `story-walk.js` and `story-actors.js` place footsteps and hands against the floor, tablet, headset, wheel and boots. The acting around props is directed in the game. See `body-capture/README.md` to rebuild the captured motion samples.
- `media/performances.json` contains calibrated expression coefficients, shot assignments and timing maps adapted from CREMA-D. The data are available under ODbL 1.0 and DbCL 1.0. Source details and license links are in `CREDITS.txt` and `face-takes/README.md`. The browser edition also exports the database from **Story campaign → Motion credits → Save motion data**. In an active season choose **Contract** to find the credits.
- `story-performance.js` mixes each speaker and listener on the scene clock. `story-articulation.js` holds estimated speech timings for all 77 recordings. See `articulation/README.md` to update those timings. If replacing a line, update the transcript, timestamp, duration, loudness envelope, phonetic timing and expression assignment together. The bundled tracks already match this release.
- `node cinema-check.mjs` checks 1,536 campaign outcomes, 60 distinct performance timelines and all five endings, including camera and motion continuity, resting jaw checks during reactions, speech closures and F/V shapes. For the detailed consonant timing test, run `node articulation/check-articulation.mjs . articulation/phones.json` from the game directory.
