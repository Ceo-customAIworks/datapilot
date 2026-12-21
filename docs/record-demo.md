# Recording the demo GIF

You can't record a real demo until Part 4 (the frontend) ships. This file
exists as a marker so the README isn't broken in the meantime.

## When you're ready

1. `cd backend && make dev` (backend on :8000)
2. `cd frontend && npm run dev` (frontend on :3000)
3. Open http://localhost:3000
4. Record a 10-second clip of:
   - dragging `tips.csv` into the upload zone
   - typing: *"Which day has the highest average tip?"*
   - watching SQL stream in, then a bar chart render
   - typing: *"How many parties of 4 or more people?"*
5. Convert to GIF:
   - Linux: [peek](https://github.com/phw/peek)
   - macOS/Win: [LICEcap](https://www.cockos.com/licecap/)
   - ffmpeg: `ffmpeg -i demo.mp4 -vf "fps=15,scale=800:-1" docs/demo.gif`
6. Update the README: change `docs/demo-placeholder.svg` → `docs/demo.gif`.
