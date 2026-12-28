# xThreatLab — Football Expected Threat (xT 12×8) & Tactical Ball-Progression Explorer

**xThreatLab** is an open-source, 100% client-side, zero-cost ($0) football analytics workbench built for the **AQX Sports Analytics Data Bowl 5.0**. It solves the **12×8 Markov-chain Expected Threat (xT)** Bellman fixed-point equation directly in the browser, quantifies both **Progressive xT** (passes & carries) and **Counter-xT Conceded** (flipped-pitch turnover risk), and lets coaches, scouts, and analysts inspect pressing traps or upload their own CSV event logs.

- **Live Demo (GitHub Pages):** `https://yrdika.github.io/xthreat-lab/`
- **Tech Stack:** React 18 · TypeScript · Vite · Tailwind CSS · Recharts · Lucide React · Vitest
- **Cost & Privacy:** 100% client-side static app — no backend, no paid APIs, no data leaves your browser.

---

## Why Expected Threat (xT)?

Traditional goals and Expected Goals (xG) only value the **final shot**, leaving the progressive passes and ball carries that actually unlock a defense uncredited. **Expected Threat (xT)** assigns every zone on a `120 × 80` pitch an exact probability of producing a goal within the current possession chain, allowing us to value every progressive action and every dangerous turnover on a unified scale.

---

## Mathematical Formulation

The pitch (`120 × 80`) is discretized into `12 × 8 = 96` zones (`col ∈ [0..11]` attacking left-to-right, `row ∈ [0..7]` top-to-bottom). From match event logs, each zone estimates empirical probabilities with light Laplace/Dirichlet smoothing toward distance-and-angle geometric priors:

- **Shot probability:** $s_{x,y} = \frac{\text{shots}_{x,y} + \alpha_s s^{\text{prior}}_{x,y}}{\text{actions}_{x,y} + \alpha_s}$
- **Conversion / xG-per-shot:** $g_{x,y} = \frac{\sum \text{xG}_{x,y} + \alpha_g g^{\text{prior}}_{x,y}}{\text{shots}_{x,y} + \alpha_g}$
- **Move probability:** $m_{x,y} = 1 - s_{x,y}$
- **Transition matrix:** $T_{(x,y)\to(z,w)} = \frac{\text{completed moves }(x,y)\to(z,w)}{\text{total moves}_{x,y} + \alpha_m}$

Starting from $xT^{(0)}_{x,y} = 0$, the solver iterates the Bellman fixed-point equation for $k = 1 \dots N$ (default $N = 8$, configurable $1 \dots 10$ in the UI):

$$xT^{(k+1)}_{x,y} = s_{x,y}\,g_{x,y} + m_{x,y}\,\gamma \sum_{z,w} T_{(x,y)\to(z,w)}\,xT^{(k)}_{z,w}$$

### Event Valuation & Pressing-Trap Vulnerability
- **Progressive Action Value:** For every completed pass or carry, $\Delta xT = xT(\text{end}) - xT(\text{start})$.
- **Counter-xT Conceded:** When a turnover occurs in zone $(c, r)$, the opponent attacks in the opposite direction from flipped zone $(11 - c, 7 - r)$, incurring immediate threat $xT(11 - c, 7 - r)$.
- **Pressing-Trap Vulnerability Index:** Combines turnover volume and flipped-pitch opponent xT ($\text{turnovers}_{c,r} \times xT_{11-c, 7-r}$), normalized `0–100` to expose high-risk build-up zones.

---

## Verified Tactical Archetype Evaluation (5 Simulated Matches Each, $k = 8$)

| Tactical Archetype | Club | Events | Total xT | Pass / Carry Split | Counter-xT Risk | Net xT | Pass % | Avg xG/Shot | Bellman Residual | Top Progressor |
| --- | --- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | --- |
| **High-Press 4-3-3** (Gegenpress) | FC NordPress | 2,100 | **+12.73** | 67% / 33% | 1.47 | **+11.26** | 73.1% | 0.128 | `1.16e-5` | J. Brandtner (+2.443 xT) |
| **Possession 3-2-5** (Positional Play) | Club Meridien | 2,350 | **+20.52** | 85% / 15% | 0.65 | **+19.87** | 88.6% | 0.120 | `4.71e-5` | J. Dokun (+3.436 xT) |
| **Low-Block 5-3-2** (Direct Counter) | Atletico Contre | 1,850 | **+7.30** | 49% / 51% | 1.74 | **+5.56** | 69.9% | 0.143 | `8.39e-6` | A. Griezmanno (+1.678 xT) |

---

## Custom CSV Event-Log Schema

Upload any CSV file in the **Pressing Traps & Convergence** tab (or click **Download Sample CSV**):

```csv
player,position,action_type,start_x,start_y,end_x,end_y,outcome,xg
R. Hernand,DM,pass,58,40,78,28,success,0
P. Fodeno,AM,carry,78,28,94,24,success,0
E. Haalund,ST,shot,108,36,120,39,goal,0.42
```

- `position`: `GK | CB | FB | DM | CM | AM | W | ST`
- `action_type`: `pass | carry | shot`
- `start_x, end_x`: `0..120` (left-to-right attacking)
- `start_y, end_y`: `0..80` (top-to-bottom)
- `outcome`: `success | turnover | goal | miss`
- `xg`: `0..1` (used for shots, `0` for passes/carries)

---

## Local Development & Verification

```bash
npm install
npm test        # Runs 12 Vitest unit tests (solver, convergence, analytics, CSV parser)
npm run dev     # Starts local Vite dev server
npm run build   # Type-checks and builds static bundle to dist/
```

---

## License

MIT License © 2026 Muhamad Yusuf Rama Dika. See [LICENSE](./LICENSE).
