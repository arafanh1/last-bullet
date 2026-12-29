# Last Bullet · The Last Call

**[Play in your browser](https://last-bullet.amityonline-9548.chatgpt.site/)** &nbsp; · &nbsp; [Watch the 30-second trailer](https://last-bullet.amityonline-9548.chatgpt.site/art/Last-Bullet-Trailer.mp4) &nbsp; · &nbsp; [Read the master prompt](PROMPT.txt)

[![Lina and Unit 06 step out of Shelter Six into the rain](preview/shelter-six.jpg)](https://last-bullet.amityonline-9548.chatgpt.site/)

> “Dad… don’t shoot him. He’s the one who saved me.”

At 03:47, the city declares Shelter Six empty. Then your daughter calls from inside.

You’re on a rooftop with a rifle. Three machines are closing in on Lina. A fourth is trying to get her out. Pull the trigger, follow the round into the rain and steer it through all three hostile cores.

| The first shot | The evacuation |
| --- | --- |
| ![The view over the rifle and three exposed robot cores](preview/rooftop.jpg) | ![Driving to the ferry through a rain-soaked intersection](preview/river-road.jpg) |
| Use Focus to line up your next hit while the round is still in flight. | Get three survivors to the ferry, then prove they’re alive to a city that erased them. |

## Choose a route

**Start story** follows Lina, her father and Unit 06 from the shelter to the final rooftop. Open the story log if you lose track of the mission.

**Free Ride** puts you straight into the city. Choose a motorcycle or car, escort a bus, hunt a jammer or race the river circuit.

## Controls

| Action | Desktop | Mobile & tablet |
| --- | --- | --- |
| Fire and guide the round | Click, then WASD | Tap to fire, then use the arrows |
| Slow time | Hold Shift | Hold Focus |
| Look around | Mouse | Swipe |
| Drive and brake | WASD and Space | Left stick and Brake |
| Interact or change vehicle | E or V at a stop | Action or Car/Bike |
| Fire or zoom in the city | F or Q | Fire or Aim |
| Map and story log | M and J | Tap the radar or objective |

Choose your input mode in **Settings**. The passenger pickup requires a car.

## Run locally

The [game folder](game/) contains the JavaScript source, models, audio, fonts, videos and local libraries from the published build. From the repository root, use Python 3 to serve it over HTTP.

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory game
```

Open [localhost:8080](http://localhost:8080) in a WebGL 2 browser. No package installation, build step or API key is needed.

## Behind the game

Created and directed by [@arafanh1](https://github.com/arafanh1). I used ChatGPT and Codex for writing, programming and testing, Three.js for rendering, Tripo Studio for 3D assets, OpenAI image generation for visual development, Kokoro for the voices and Sound for the score.

The [master prompt](PROMPT.txt) condenses the design and playtest revisions into one brief. It contains story spoilers. The [trailer](game/art/Last-Bullet-Trailer.mp4) and [English captions](game/art/trailer.vtt) are included in the repository.

See [in-game credits](game/credits.js) for asset sources and attribution, including tevy, ambientCG and MakeHuman. Bundled notices cover [Three.js](game/vendor/LICENSE), [meshoptimizer](game/vendor/LICENSE-meshoptimizer.txt), [Barlow](game/art/barlow_OFL.txt) and [Barlow Condensed](game/art/barlowcondensed_OFL.txt).

### 3D asset credits

The following game models were AI-generated in [Tripo Studio](https://studio.tripo3d.ai/). Some files were optimized for browser playback.

| Use | Files in [game/models](game/models/) |
| --- | --- |
| Lina, her father, civilians and the rider | `lina.glb`, `daughter.glb`, `father.glb`, `marksman.glb`, `civilian.glb`, `operative.glb` |
| Unit 06, rescue poses and patrols | `guardian.glb`, `rescuer.glb`, `sentry.glb` |
| Car, bus, shelter, barricade and guided round | `sedan.glb`, `coach.glb`, `shelter.glb`, `barricade.glb`, `copper.glb` |

The motorcycle is [Sport Motorcycle v1 by tevy](https://tevy.dev/models/sport-motorcycle), with textures converted for the game. Dental geometry comes from [MakeHuman](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html), and the facade texture is [ambientCG Facade021A](https://ambientcg.com/view?id=Facade021A). These three sources are credited under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

This repository shares the game and its source for viewing and play. It grants no blanket reuse license. Please check the individual asset terms before reusing files.
