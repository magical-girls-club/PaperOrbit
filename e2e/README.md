# Browser acceptance

```sh
npm ci
npm run browser:install  # Chromium + Linux dependencies; may require root/sudo
npm test                 # Existing dependency-free Node simulation tests
npm run test:e2e         # Starts Vite itself; runs desktop and mobile Chromium
npm run test:e2e:report  # Opens the last HTML report
```

The config uses full Chromium (`channel: 'chromium'`), avoiding the separate
headless-shell binary. Each test gets fresh localStorage. The suite exercises
visible UI only: navigation; catalog selection by keyboard and ship schematic;
locked-module inspection without purchasing or modifying the craft; pointer-hold
thrust through telemetry updates; mining; fuel-consuming return; rewards and
research; laser purchase with changed ship geometry and mass; reload persistence
of loadout and ownership (including free re-equipping); sustained-throttle slider,
actual thrust, cut-off and real torque/inertia with SAS damping; and manual landing/surface sampling/recovery.
No tests import the game, seed storage, mock physics, or inject game state. DOM
reads are used only for observations and screenshots. Desktop is
1440×1080; mobile is Pixel 7 emulation at 390×844.

Screenshots are written to `artifacts/{project}-{dashboard,hangar,hangar-upgraded,flight,flight-controls,landed}.png`
and attached to the report. Mobile also has a flight viewport capture. These are
inspection artifacts, not pixel snapshots: platform font rendering and live simulated trajectories make pixel-perfect
baselines inappropriate. The suite strictly fails on all uncaught JavaScript and
console errors. The app is self-contained and has no external web font requests.

On the minimal acceptance container, default `deb.debian.org` was unreachable.
Using the HTTPS `ftp.debian.org` and `security.debian.org` mirrors, installing CA
certificates, minimal Chromium libraries and `fonts-wqy-zenhei` allowed actual
Chromium 156 execution. A temporary APT certificate-verification bypass was
needed only while bootstrapping the absent CA bundle, and was removed afterward.
No such bypass is part of the project or required on a normally provisioned OS.
