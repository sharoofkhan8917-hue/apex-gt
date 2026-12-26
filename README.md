# APEX GT — Photorealistic 3D Car Racing

Browser-based 3D car racing game powered by **Three.js (WebGL2)**, **Ferrari 458 Italia PBR** geometry, **Poly Haven CC0 photogrammetry textures & HDRI skies**, ACESFilmic tone mapping, dynamic shadows, calibrated bloom, drift physics, AI racers, procedural Web Audio V10 engine synth, and a built-in **Meshy `.glb` / `.gltf` drag-and-drop hot-swap loader**.

## Play Online
https://sharoofkhan8917-hue.github.io/apex-gt/

## Controls
- **W / A / S / D** or **Arrow Keys**: Drive / Steer / Brake
- **Space**: Drift / Handbrake
- **Shift**: Nitro Boost
- **C**: Switch Camera (Dynamic Chase / Close GT / Bonnet / Orbit)
- **R**: Reset Car to Track
- **M**: Mute / Unmute Audio
- **P / Esc**: Pause
- **Drag & Drop `.glb` / `.gltf`**: Swap the player car for any Meshy 3D model

## Credits & Asset Licenses
- **Ferrari 458 Italia 3D Model** (`assets/ferrari.glb`, `assets/ferrari_ao.png`) by **vicent091036** — [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), sourced via Three.js official examples.
- **PBR Textures & HDRI Skies** (`asphalt_pit_lane`, `aerial_grass_rock`, `concrete_wall_003`, `belfast_sunset_puresky`, `kloofendal_48d_partly_cloudy_puresky`, `kiara_1_dawn`) by [Poly Haven](https://polyhaven.com/) — **CC0 1.0 Public Domain**.
- **Three.js** — MIT License; **Draco Decoder** — Apache License 2.0.

## Rebuild
```bash
npm install
node build.mjs
cp dist/index.html index.html
```
