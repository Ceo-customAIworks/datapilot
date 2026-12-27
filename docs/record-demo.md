# Recording the demo GIF

The frontend has shipped, so record the real demo from the guided tour.

## When you're ready

1. `make dev` (backend on :8000)
2. `cd frontend && npm run dev` (frontend on :3000)
3. Open http://localhost:3000
4. Click **Take the guided tour** and record a 60-second clip of:
   - loading `tips.csv` with one click
   - asking *"Average tip per day, highest first"* and watching the bar chart render
   - asking *"How many parties of 4 or more people?"*
   - opening the Pipeline tab to show which stages fired
5. Convert to GIF:
   - Linux: [peek](https://github.com/phw/peek)
   - macOS/Win: [LICEcap](https://www.cockos.com/licecap/)
   - ffmpeg: `ffmpeg -i demo.mp4 -vf "fps=15,scale=800:-1" docs/demo.gif`
6. Update the README: change `docs/demo-placeholder.svg` → `docs/demo.gif`.
