# APEX GT — 3D Car Racing

Realistic browser-based 3D car racing game built with **Three.js (WebGL2)**, ACESFilmic tone mapping, procedural atmospheric sky & PMREM reflections, calibrated bloom, dynamic shadows, drift physics, AI opponents, procedural Web Audio V10 engine sound, and a built-in **Meshy `.glb` / `.gltf` car model drag-and-drop loader**.

## Controls
- **W / A / S / D** or **Arrow Keys**: Drive / Steer / Brake
- **Space**: Drift / Handbrake
- **Shift**: Nitro Boost
- **C**: Switch Camera (Dynamic Chase / Close GT / Bonnet / Orbit)
- **R**: Reset Car to Track
- **M**: Mute / Unmute Audio
- **P / Esc**: Pause
- **Drag & Drop `.glb` / `.gltf`**: Replace player supercar with any Meshy 3D car model

## Rebuild
```bash
npm install
node build.mjs
```
`build.mjs` outputs the self-contained single-file bundle to `dist/index.html` (copied to `index.html` for GitHub Pages).
