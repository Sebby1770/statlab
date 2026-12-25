# StatLab

StatLab combines a **C17** engine, a **C++17** CLI and a **browser studio**
that works on local data.

[Locate the singer](https://sebby1770.github.io/statlab/ocean.html) ·
[Discover with Deepfield](https://sebby1770.github.io/statlab/deepfield.html) ·
[Find a moon](https://sebby1770.github.io/statlab/deepfield.html?lab=moon) ·
[Scan an atmosphere](https://sebby1770.github.io/statlab/deepfield.html?lab=spectrum) ·
[Explore the transit lab](https://sebby1770.github.io/statlab/?demo=transit) ·
[Open the A/B lab](https://sebby1770.github.io/statlab/?demo=mix) ·
[Stress-test a forecast](https://sebby1770.github.io/statlab/?demo=stress) ·
[Run the studio locally](#web-studio)

## The Singing Sea

[Play the hydrophone survey](https://sebby1770.github.io/statlab/ocean.html) ·
[Start the full expedition](https://sebby1770.github.io/murmurarium/deepfield.html?view=ocean) ·
[Open the offline file](web/ocean.html) · [Phone preview](docs/echo-mobile.png)

![A Choir ray above Vesper's ocean floor with four hydrophones, measured arrivals and a spectrogram](docs/echo.png)

Four hydrophones heard a five-note song under an icy moon. Find the animal
by comparing when each receiver heard it. Every system name creates another
simulated ocean. Try [Vela 76](https://sebby1770.github.io/statlab/ocean.html?system=Vela%2076).

1. **Listen.** Play the array or select a single hydrophone in Monitor.
   On the spectrogram, time runs to the right and pitch increases upwards.
2. **Locate.** Tap where the curves meet. Drag the pin or use the arrows
   and Enter. A positive B delay means B heard the click after A.
   **Focus at pin** combines the four recordings after compensating for
   the travel times to your pin. A guess within 40 m snaps to the fit.
3. **Try a blind survey.** Hide all three curves and try to find the
   singer in five pins using timing errors. Restore guides or select
   **Auto-locate** at any time.
4. **Check the fit.** Open **View data** to inspect the four raw traces,
   detected pitches and arrival times. Save all 30,400 samples per channel
   as CSV, the analysis as JSON, the current monitor mix as WAV or the
   finished survey as a JPEG. Play the aligned call to light the ray's wings.
5. **Dive.** The full expedition carries the measured position, map depth,
   song and illustrated chart forward. Starting from an answered radio
   signal brings its five-note motif into the recordings.

### What the survey measures

The simulator places one singer on a 1,200 × 900 m plane and generates four
synchronized 8 kHz recordings with noise, timing jitter and reflected sound.
The estimator receives only the four channels. A matched filter looks for
26 ms rising clicks. A Hann-windowed projection compares eight candidate
pitches after each attack. The first four clicks give average delays relative
to A. At each candidate position, subtracting the common time offset removes
the unknown emission time. Successive grids refine the position minimizing
the root mean square (RMS) arrival error.

The fifth click stays out of the fit. Its RMS timing error E determines a
consistency score of `1 / (1 + (E / 8 ms)²)`. It has no probability
interpretation. The model assumes straight paths and 1,500 m/s propagation.
Reported depth comes from the illustrated seafloor at the fitted coordinates.
The hydrophones estimate a horizontal position only.

The [source files](deepfield/ocean/) build with `npm run build:deepfield`.
The hub injects `window.deepfieldMission` with `mode: "ocean"`, a name,
moon and seed, and optionally source notes, a previous result or draft.
The instrument sends `deepfield:draft` and `deepfield:complete` for
stage `echo`. The completion record includes normalized east and south
coordinates from the northwest corner, depth in metres, first pitch in Hz,
the validation score, five note indices and a JPEG data URI. A host can set
`quickStart: "dive"` to compute and return the same fit immediately.

## Discover a world in Deepfield

![StatLab’s simulated Lyra 47 crossing with the folded measurements underneath](docs/deepfield.png)

[Start Deepfield](https://sebby1770.github.io/murmurarium/deepfield.html?view=space)
or [open Discover on its own](https://sebby1770.github.io/statlab/deepfield.html).
The same [single HTML file](web/deepfield.html) opens offline, including
on [mobile](docs/deepfield-mobile.png). From the regular studio, open
**Transit lab → Explore Deepfield**.

The star and its two transiting planets are simulated. The measurements
change with the star name. **Change star** or supply a name in the URL,
such as [Helio 8](https://sebby1770.github.io/statlab/deepfield.html?name=Helio%208).
The default target, Lyra 47, has 4,261 readings over 48 days.

1. Drag the planet or press **Play transit**. Each point on the light
   curve is one reading aligned to the nearest predicted transit.
   The white step is the fitted brightness. Orange points are the
   final 12 days, which the search never sees.
2. Open **View data** to inspect the periodogram and individual events.
   Download the original readings as CSV or the fit, searched grid,
   per-row phases and mask membership as JSON.
3. **Mask & search again** removes the first candidate’s windows and
   two adjacent phase bins on each side. This accounts for partial
   crossings near the edges. It can also hide overlapping events.
   Toggle **b** and **c** to compare the two searches.
4. Optionally **Find a moon** and choose an approach, **Scan atmosphere**
   or try both. **← Transits** keeps each successful follow-up attached
   to its own candidate. **Remove moon** and **Remove scan** discard
   the corresponding measurements.
5. In the full mission, **Tune signal** sends your chosen candidate and
   its measurements to the radio stage. In the independent version,
   **Save discovery** keeps the record and image together in JSON.
   **Save image** exports a 1080 × 648 JPEG with a 312-pixel panel
   for each included follow-up.

| Lyra 47 fit | Period | Search depth | Holdout depth | Search events |
| --- | ---: | ---: | ---: | ---: |
| b | 3.483 days | 1.044% | 0.955% | 11 |
| c | 5.837 days | 0.693% | 0.670% | 6 |

The generator projects circular orbits and integrates the area covered by
each opaque disk across a uniform stellar surface. The surface texture
and corona are illustrations. See [Mandel and Agol](https://arxiv.org/abs/astro-ph/0210099)
for background on transit geometry. Gaps and Gaussian measurement noise
share a deterministic seed. The runner supplies only timestamps, fluxes,
exclusions and period bounds to the same search used in Transit lab below.
The regular lab’s CLI mask uses the exact fitted box. Deepfield’s wider mask
is specific to its partial crossings.

### Moonfall — track a simulated moon

![Vesper crossing the orbit of Lyra 47 b with a timing fit and three future approaches](docs/moonfall.png)

[Open Moonfall](https://sebby1770.github.io/statlab/deepfield.html?lab=moon)
or choose **Transit lab → Moonfall**. The [mobile layout](docs/moonfall-mobile.png)
has the same controls. This follow-up imagines a radar probe already in the
target system. Both the echo timings and the small silhouette measurements
are synthetic. The experiment does not claim to detect a moon in the
original transit readings.

1. **Try a fit.** Change the period and drag around the orbital path to set
   the present phase. Both sliders work with the arrow keys. Follow the
   predicted timing curve through the measured dots. Gold marks the test
   interval. Missing the peaks by half an orbit can flatten the model, since
   it cannot fit a negative amplitude to reverse your chosen phase.
2. **Find the signal.** In **Scan**, click a peak or move the keyboard
   slider. The lab estimates the phase at that period. **Find orbit**
   chooses the strongest peak across all 1,001 trials. Switch to **Fold**
   to see the cycles stacked. The near side of the orbit gives the
   earliest echo at phase zero.
3. **Choose a launch window.** A match of at least 80% on both sets unlocks
   three future approaches. Pick one to play the preview, or scrub the
   timeline. The moon passes in front of the planet and disappears behind
   it. With reduced motion enabled, Play advances one tenth of the preview
   per press. The chosen approach travels with the discovery.
4. **Check the result.** In **Time** or **Fold**, **CSV** saves all 72
   echoes with predictions, errors and set membership. **How it works →
   Fit JSON** includes the raw delays and dips, search grid, trial
   parameters and timing uncertainties. **Spectroscopy →** lets you attach
   a spectrum to the same world.

| Assisted fit | Moon | Period | Phase now | Radius / planet | Match | Next approach |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Lyra 47 b | Vesper | 13.89 h | 58° | 0.251 | 98.9% | +11.65 h |
| Lyra 47 c | Lumen | 7.57 h | 60° | 0.321 | 96.0% | +6.31 h |

#### How the forecast works

- The probe collects 72 irregularly spaced [radar delays](https://ntrs.nasa.gov/api/citations/19960045321/downloads/19960045321.pdf#page=296)
  over three days. Delays are seconds relative to the planet's round-trip
  signal. Time `t` is measured in hours, with zero at the end of observing.
  The circular model is `offset − amplitude × cos(2π × (phase + t / period))`.
  The rendered planet and orbit use compressed distances.
- The first 54 echoes determine a [floating-mean sinusoidal fit](https://docs.astropy.org/en/stable/timeseries/lombscargle.html)
  at periods from 6 to 16 hours in 0.01-hour steps. The search fits
  an intercept and separate sine and cosine coefficients. It ranks
  periods by reduction in squared error against the search mean. At
  the chosen phase, rounded to one degree, the lab refits the intercept
  and a nonnegative amplitude on those same 54 echoes.
- The match is the smaller fractional error reduction across the first
  54 and last 18 echoes, floored at zero. Both comparisons use the search
  mean as the baseline. The gold test data never set the assisted fit.
  After manual tuning against those data, the score is exploratory.
  It is not a probability that a moon exists.
- Ten isolated moon-only dips estimate the radius ratio using
  `sqrt(mean moon depth / measured planet depth)`, assuming uniform
  illumination and [transit depth proportional to area](https://science.nasa.gov/citizen-science/exoplanet-watch/exoplanet-watch-glossary/).
  The radius error propagates the standard error of the mean dip at
  fixed planet depth. The slope of the timing curve does not set radius.
- The next approach times are `(k − phase) × period` for `k = 1, 2, 3`.
  The ± ranges approximate one standard error around a local solution.
  The lab factors the Jacobian of offset, amplitude, phase and frequency
  by QR, then propagates independent 0.135-second measurement errors.
  The intervals omit alternative periods and orbital-model uncertainty.
  A launch window here marks minimum radar delay. It does not compute
  a spacecraft transfer trajectory.

### Scan a simulated atmosphere

![The Lyra 47 b atmosphere, simulated measurements, six candidate gases and their evidence scores](docs/spectroscopy.png)

[Open the spectrometer](https://sebby1770.github.io/statlab/deepfield.html?lab=spectrum)
or choose **Transit lab → Spectroscopy** in the studio. The
[mobile view](docs/spectroscopy-mobile.png) uses the same controls.
All follow-up spectra come from simulated planets. This experiment uses
the fitted transit depth for its baseline and signal scale. It does
not interpret an uploaded brightness time series as spectroscopy.

**Try a controlled comparison.** Select CO₂ for Lyra 47 b. Set **1 min**,
then press **Stack**. Watch the line near 4.30 μm as new frames arrive.
Pause or use the slider to inspect ten minutes. Toggle **Without CO₂**
to see how well the remaining gases can explain that peak. Go back to
**Transits → Mask & search again**, then **Scan atmosphere** on c. Try
CO₂ there for a full hour. The same test gives different results.

| CO₂ focus | Lyra 47 b | Lyra 47 c |
| --- | --- | --- |
| 1 min | No gases pass | No gases pass |
| 10 min | H₂O, CO₂, CH₄ | H₂O |
| 60 min | H₂O, CO₂, CH₄ | H₂O, CH₄ |

Drag over the chart or use the arrow keys for a reading, its one-sigma
noise and the fitted value. The vertical scale shows **excess depth**
in parts per million relative to the transit baseline. The strip below
is a false-color guide to wavelength, darkened by the fitted absorption.
**CSV** exports all 221 channels with absolute depths, uncertainties,
both fits, the target profile and observing weights. **Method & fits**
shows both split tests, model diagnostics and a detailed JSON download.

#### What the evidence measures

- The simulated instrument covers 0.60 to 5.00 μm in 0.02 μm steps.
  Each candidate has a reproducible mixture, slope and noise realization.
  Water and one other gas have strong injected signals, two have weaker
  signals and two are absent. The fitter never reads these amplitudes.
- Three quarters of the exposure cover the whole range evenly. The rest
  follows the target template. For a channel with relative allocation
  `w` and `m` one-minute frames, measurement variance is
  `9² + readNoise² / (m × w)` in ppm². Frames accumulate in order.
  Changing targets reuses the random draws to make the designs comparable.
  The 9 ppm calibration offset is fixed per channel throughout a stack.
- Weighted least squares uses a QR factorization to fit a constant,
  slope and six signed amplitudes. The dashed curve drops only the
  target, then refits the other coefficients. The increase in χ² equals
  the squared full-fit target amplitude divided by its variance. A large
  change alone does not establish a **positive** absorption feature.
- Refit independently on alternating channels. Let `z` be the smaller
  signed amplitude divided by its own standard error across these two
  fits, clipped below at zero. The score is
  `max(0, 1 − 6 × exp(−z² / 2))`. A score ≥ 95% requires both estimates
  to exceed about 3.09 standard errors. This conservative Gaussian tail
  bound allows six templates for one fixed scan. It does not adjust for
  repeated choices of exposure or target. Scores can drop as frames
  accumulate. They are not posterior probabilities of gas presence.

This educational model uses independent Gaussian errors and broad,
illustrative bands. It cannot establish a real atmosphere or life.
For the approximate locations of bands, see the
[overview of atmospheric spectra](https://pmc.ncbi.nlm.nih.gov/articles/PMC6016572/),
[CH₄ observations](https://arxiv.org/abs/2403.03325),
[NH₃ modeling](https://iopscience.iop.org/article/10.3847/1538-4357/ac29be)
and [CO observations](https://arxiv.org/abs/2304.11994).
Widths, strengths and noise levels are specific to this simulation.

### Rebuild or embed Discover

Edit [deepfield/](deepfield/), run `npm run build:deepfield` from the
repository root, then run `npm test`. The build uses Node’s standard
library. Tests compare both generated files with the checked-in pages.

The parent supplies `window.deepfieldMission` before the page script runs.
It provides a name, a 32-bit seed, and optionally an earlier selection or
draft. The page works in a `srcdoc` iframe with `allow-scripts` and
`allow-downloads`. It sends `deepfield:draft` with the current selection,
mask, cursor, two-element `spectra` and `moons` arrays of optional
per-candidate settings and `spectrumOpen` and `moonOpen` flags. Explicit confirmation sends `deepfield:complete` with
`stage: "discover"` and a `value` containing the index, candidate name,
period in days, duration in hours, fractional depth, fractional holdout
depth or `null`, search event count and JPEG data URI. The parent should
validate the sending iframe and payload before accepting any record.

An optional `value.moon` contains the fitted satellite name, period
in **days**, phase in cycles at the end of observing, radius in planet
radii, confidence as the 0–1 match score and window in **hours** from
that epoch. A host requesting `quickStart: "moon"` runs the first
candidate's search and selects its first future approach before sending
the ordinary discovery completion event. That path also works inside a
hidden sandboxed frame. A normal launch keeps both follow-ups optional.

The optional `value.spectrum` includes `target`, `exposure` in seconds
(60 to 3,600 in whole minutes), `confidence` for the selected target
(0–1) and `gases`, the array of passing templates. Keys are `H2O`,
`CO2`, `CH4`, `O2`, `NH3` and `CO`. The array may be empty or exclude
the target. Only target and exposure are needed for replay. The desk
recomputes evidence from the seed and candidate. Existing transit-only
records continue to work and omit the spectrum field.


## Find a planet in the noise

![Transit lab with a simulated crossing, a folded light curve, and a separate time window for validation](docs/transit.png)

The **Transit lab** starts with a simulated 42-day campaign. See the
[mobile view](docs/transit-mobile.png) for its compact layout. The star,
planet silhouettes and measurements are all synthetic. Each dot is one
of 3,586 readings. The camera misses two stretches of time and skips
some exposures. The first 31.5 days determine the fit. StatLab keeps the
remaining 10.5 days out of the search and checks whether the predicted
windows dim again.

1. Press **Play** or drag the silhouette. The chart lines up readings
   by their distance in time from the nearest predicted dip. The white
   step shows the fitted levels. Teal dots come from the search, orange
   dots from the holdout. Choose any event below to highlight one cycle.
2. Click a peak in **Period search**, try **½×** or **2×**, or type
   a period. These alternatives can also line up some of the dips.
   Select **Strongest peak** to return to the best score.
3. Select **Mask & search again**. The first fit hides 172 readings and
   reveals a weaker signal. **Undo** restores the prior fit and data.
4. Try **High noise** and **Noise only**. Even noise has a highest peak.
   **Shuffle & search ×19** compares the original search maximum with
   19 complete searches after shuffling values across timestamps.
5. Select **Export → Interactive HTML replay** to share the entire
   experiment offline. Exports include the source readings. Review them
   before sharing. The original CSV can be loaded directly into the CLI.
   The folded CSV adds cycle, time offset, partition and mask membership.
   JSON includes all grid fits, per-event evidence and any shuffle results.

| Simulated experiment | Best period | Search depth | Holdout depth ± 1 SE |
| --- | ---: | ---: | ---: |
| Twin transits | 3.200 days | 1.315% | 1.289% ± 0.052% |
| First signal masked | 5.591 days | 0.504% | 0.399% ± 0.077% |
| Noise only | 3.066 days | 0.237% | −0.039% ± 0.067% |

The [reproducible fixture](examples/transit.csv) uses seed 728014,
a 15-minute nominal cadence and independent Gaussian noise with standard
deviation 0.0032. The high-noise setting uses 0.012. Two trapezoids with
periods of 3.2 and 5.6 days simulate dimming. The search receives only
the time series and period limits. The on-screen illustration approximates
the radius ratio using the square root of relative depth, with display
limits for legibility. The disk texture is decorative.

### Analyze a repeating drop in any series

Choose **Transit lab → Import data** and paste or drop a CSV with headers
`time,flux` for days and normalized brightness, or `time,value` for any
numeric measurement. For example, use elapsed hours and service throughput
to look for recurring slowdowns. Periods have the same units as time.
A row is one reading. Keep timestamps strictly increasing and omit missing
observations. No interpolation or automatic detrending is applied.

Use 24–25,000 rows in the browser, with at least 16 search points. Set
the minimum period to at least the time span divided by 5,000, and the
maximum to at most 37.5% of the span. The command line defaults to 1 and
8, accepts `-` for standard input and uses the same two-column format.

```sh
./build/statlab transit examples/transit.csv --format json
./build/statlab transit examples/transit.csv --mask-first --format csv
./build/statlab transit readings.csv --min 2 --max 12
```

### Method and limits

The C17 API (`stats_box_search` and `stats_box_mask`) and browser implement
an equal-weight, binned version of [box least squares](https://arxiv.org/abs/astro-ph/0206099).
For each of 3,137 evenly spaced frequencies, they try every circular
start position in 160 phase bins with widths of 3, 5, 8, 12 and 16 bins.
The box must contain at least five readings spanning two events, with
at least ten readings outside it. The score is the fraction of search
variance removed by fitting separate means inside and outside.
The frequency grid can miss very narrow dips or favor a harmonic.
See [Astropy’s BLS notes](https://docs.astropy.org/en/stable/timeseries/bls.html)
for background on phase folding and the periodogram.

Depth is the outside mean minus the inside mean. A negative value
indicates brightening. In the holdout, the fitted period and phase stay
fixed. StatLab estimates the standard error of depth as
`sqrt(s²_in/n_in + s²_out/n_out)` using sample variances. It needs
two measurements in each group. An unavailable estimate is `null` in JSON.
A positive depth above twice its standard error gets a descriptive
persistence label. The C API and CLI report depths in original value units.

Independent errors are assumed. Time-correlated noise can invalidate
both the standard errors and the exchangeability assumption behind the
shuffle comparison. Nineteen shuffles give a coarse comparison only.
Tuning after inspecting the holdout limits its value as a check. Masking
also hides overlapping dips. [NASA’s transit overview](https://science.nasa.gov/exoplanets/whats-a-transit/)
explains why an orbiting body can dim a star. [Other phenomena can mimic
that signal](https://science.nasa.gov/people/dennis-michael-conti/), so
a periodogram peak alone cannot establish a planet.


![Audience flow from each variant to a shared mix of checkout visitors](docs/audience-mix.png)

## How can B win every channel and lose overall?

In the checkout example, B converts more visitors within each channel.
It also gets far less email traffic, the highest-converting channel.
Across all 20,000 synthetic visitors, B trails by 9.60 percentage points.

| Channel | A | B | Shared audience | Contribution to B − A |
| --- | ---: | ---: | ---: | ---: |
| Email | 28% | 32% | 35% | +1.40 pp |
| Organic search | 14% | 17% | 30% | +0.90 pp |
| Paid social | 5% | 6% | 35% | +0.35 pp |
| **With the same audience** | **15.75%** | **18.40%** | **100%** | **+2.65 pp** |

1. Select **Replay**. Each band’s thickness shows a channel’s share of
   traffic. Both markers move toward the same target. **Jump to tie**
   finds the crossover at 78.4% alignment, when both rates reach 16.99%.
2. Drag a target share. The other shares adjust proportionally. Select
   a channel in the table to isolate it, or use **Pooled** to restore
   the combined visitor mix. Try the [device example](https://sebby1770.github.io/statlab/?demo=device)
   for a crossover where the segment winners disagree.
3. Choose **Export → Interactive HTML replay** to keep a self-contained,
   offline copy with the current weights and slider position. JSON includes
   the decomposition per channel. CSV contains counts and target weights.
   These exports include segment labels and counts, so review before sharing.

### Analyze your own experiment

In **A/B lab → Import data**, paste or drop [grouped counts](web/checkout.csv).
Use this header, with an optional final `weight` column.

```csv
segment,a_total,a_conversions,b_total,b_conversions
Email,6000,1680,1000,320
Organic search,3000,420,3000,510
Paid social,1000,50,6000,360
```

The browser also accepts one row per visitor with `segment,variant,converted`,
variant A or B, and outcome 0 or 1. Each segment needs visitors in both arms.
Counts must be whole numbers and each arm’s total must fit in 53 bits.
Nonnegative weights are normalized to sum to one. At least one must be
positive. Without weights the target is the pooled audience.

Use the same counts file with the CLI, or pass `-` for standard input.

```sh
./build/statlab mix web/checkout.csv --format json
./build/statlab mix web/device.csv --format csv --precision 8
```

The C API `stats_audience_mix` and CLI return fractions. The studio displays
differences as percentage points. All gaps are B minus A. Within each arm
the adjusted rate sums the segment rates multiplied by target shares.
The observed gap equals the adjusted gap plus the audience mix effect.
At alignment `t` each rate is `(1 − t) × observed + t × adjusted`.
A crossing is an interior tie where the gap changes sign. JSON returns
`null` without a crossing. The strict Simpson reversal flag uses exact
integer comparisons and requires one winner in every segment and the
opposite winner overall, regardless of the selected target.

Reweighting holds segment rates fixed. The result describes a scenario
under that assumption. It cannot establish causality or rule out sampling
variation, selection bias or unmeasured differences.

![Holding out the guided pilot changes the retention forecast at eleven minutes](docs/stress-test.png)

## Can one cohort change a launch decision?

Open **Stress test** to explore 25 synthetic launch cohorts. At 11 minutes
of onboarding, the full linear model predicts 64.00% retention, clearing a
60% target. Holding out the guided pilot drops that estimate to 56.54% and
reverses the slope. A robust Theil–Sen line gives 57.52% on the full sample.

1. Use **Restore row 25**, then select any point or table row to leave it out.
   Each scenario starts with all complete pairs. The source stays unchanged.
2. Move the forecast slider or type a target. **Jump to peak** finds the
   first of 101 evenly spaced X values with the most target changes. At the
   default target the peak is 5.803 minutes, where 14 of 25 refits change
   the result. **Target changes only** lists the affected rows.
3. Download **Diagnostics CSV** for original row IDs, leverage, residuals,
   Cook’s distance, deleted slopes, predictions and extrapolation flags.
   JSON includes the sensitivity profile. HTML captures the chart and the
   selected comparison. After importing a table, choose **Stress test** to
   repeat this analysis on your own data.

This measures sensitivity to individual observations. It cannot establish
causation or the probability of reaching the target. An unusual cohort
may be valid and worth modelling separately. A deletion with negligible
remaining X variation is marked unavailable and excluded from the count.

The C library computes all single-deletion coefficients and Cook’s distances
in linear time after computing the centered moments. The Theil–Sen reference
takes the median of all nonvertical pairwise slopes through 384 complete
pairs. Above this limit it estimates the slope from 384 equally spaced
ranks sorted by X then Y. Its intercept always uses all observations.
The browser applies the same rules. The sensitivity scan finds each line’s
target crossing via binary search over the grid.

```sh
./build/statlab --influence --column 1 --column2 2 --skip-header \
  --file web/cohorts.csv --format json
```

The CLI numbers complete pairs from one after filtering missing values.
The browser retains the original data row numbers. Text, JSON and CSV
outputs include robust slope sample size so approximate fits can be identified.

## Features

- C17 statistics core with a small C-compatible API
- C++17 CLI: text, JSON, CSV, and self-contained HTML
- Descriptive statistics (mean through Tukey fences, moments, geometric /
  harmonic means, Student-*t* CI, Jarque–Bera, …)
- Bivariate analysis: Pearson, Spearman, covariance, OLS, two-sample *t*,
  paired *t*, two-sample KS, Mann–Whitney U
- OLS predictions with configurable confidence and prediction intervals
- Series helpers: moving average, EMA, ACF / ACF series, ECDF, ranks, diffs,
  robust z-scores
- Bootstrap percentile CI for the mean (deterministic xorshift64)
- Gaussian KDE (Scott bandwidth) and normal Q–Q (Blom positions)
- ASCII histogram / boxplot, plus SVG in the HTML report
- Multi-column CSV (`--column`, `--column2`, `--skip-header`)
- Interactive regression, distribution and source data views with local CSV
  import, outlier filtering, logarithmic transforms, and downloadable reports
- CMake + CTest, Node tests for the JS port, GitHub Actions on Ubuntu

## Build

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build
```

## CLI

```sh
./build/statlab 2 4 4 4 5 5 7 9
./build/statlab --file examples/sample.csv
./build/statlab --format json --precision 2 1,2,3,4,5
./build/statlab --histogram 8 --file examples/sample.csv
./build/statlab --column 1 --column2 2 --correlate --skip-header --file examples/paired.csv
./build/statlab --bootstrap 2000 --seed 1 2 4 4 4 5 5 7 9
./build/statlab --qq --format csv 2 4 4 4 5 5 7 9
./build/statlab --kde 40 --file examples/sample.csv
./build/statlab --mwu examples/sample.csv 1 2 3 4 5 6 7 8 9 10
./build/statlab --html report.html --file examples/sample.csv
./build/statlab --format html --file examples/sample.csv
./build/statlab --ecdf 4.5 1 2 3 4 5 6 7 8 9
./build/statlab --acf --format csv 1 2 3 4 5 6
./build/statlab --column 1 --column2 2 --ks --skip-header --file examples/paired.csv
./build/statlab --column 1 --column2 2 --paired --skip-header --file examples/paired.csv
printf "1,2,3,4,5" | ./build/statlab --format csv
```

`--version` prints `statlab 2.2.0`. `-h` / `--help` lists every flag.
Existing flags from Hybrid Stats Lab still work; they now live on the
`statlab` binary.

### Regression and prediction

Choose two one-based columns and a predictor value. For example, the included
measurement file has four complete pairs and two rows with missing values.

```sh
./build/statlab --file examples/measurements.csv --skip-header \
  --column 2 --column2 3 --predict 2.5 --confidence 0.95 --format json
```

The fitted line gives **5** at X = 2.5. The 95% confidence interval for
the mean response is **1.958 to 8.042**. The 95% prediction interval for
one new observation is **−1.803 to 11.803**. A new observation includes
individual variation as well as uncertainty in the fitted mean.

The optional confidence level is a fraction between zero and one. It
defaults to 0.95. Prediction requires at least three complete pairs with
varying X. Text, JSON, CSV and standalone HTML reports include the fit,
residual standard error, both intervals, and an extrapolation flag.
For a file report use the HTML option with a destination path.

Intervals use a Student *t* critical value with *n* − 2 degrees of freedom.
For leverage *h* = 1/*n* + (x − x̄)² / Σ(xᵢ − x̄)², the standard errors
are *s*√*h* and *s*√(1 + *h*), where *s* is the residual standard error.
These are pointwise intervals under a linear model with independent,
normally distributed errors of constant variance. Check the residuals and
treat estimates beyond the observed range with care.

### HTML report

`--html <path>` writes a self-contained page (inline CSS, no CDN) with the
summary table, an ASCII histogram, an SVG histogram, a Tukey box plot, and
a scatter + OLS chart when two columns are available. `--format html` dumps
the same document to stdout.

### Bootstrap, Q–Q, KDE, Mann–Whitney

| Flag | What it does |
|------|----------------|
| `--bootstrap [nboot]` | Percentile 95% CI of the mean; default 2000 resamples, seed 1 |
| `--seed N` | xorshift64 seed for `--bootstrap` |
| `--qq` | Sorted sample vs Φ⁻¹ of Blom positions `(i−0.375)/(n+0.25)` |
| `--kde [bins]` | Gaussian KDE on a linspace of `[min, max]` (default 50 points) |
| `--mwu [file]` | Mann–Whitney U vs a second file, or two columns via `--column2` |
| `--ecdf <x>` | Empirical CDF F(x) = (count of values ≤ x) / n |
| `--acf [lag]` | Autocorrelation at lag; omit lag to print lags 0..min(20, n−1) |
| `--ks [file]` | Two-sample KS D vs a second file, or two columns via `--column2` |
| `--paired` | Paired *t*-test on two columns (`--column` / `--column2`) |

## Web studio

Start a local server from the repository root.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory web
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). A fresh session opens
the simulated transit campaign. Transit and A/B data stay separate in this tab.
Switch to **Stress test**, **Regression**, **Distribution** or **Data** to
work on a regular table. These four views share the same dataset. Use
**Import data** there to switch examples, choose a file or paste a table.
You can also drop a file anywhere.

- **Regression** fits Y against X on complete rows. Click the chart, move
  the slider or enter an X value to see the prediction. Change the confidence
  level to 90%, 95% or 99%. The shaded region shows pointwise prediction
  intervals for new observations. Two points give a line without intervals.
- **Distribution** uses all retained X values, including rows missing Y.
  Inspect histogram counts, overlay raw Y, explore kernel density, Q–Q,
  box, ECDF and autocorrelation plots, or read a percentile interval based
  on 800 bootstrap means. Resampling runs in a worker with seed 1.
- **Data** shows per-column counts and a paginated table of the original
  rows. Filter to excluded rows to identify missing X or Y and transformations.
- **Export** downloads an HTML report, JSON results or CSV values with
  original row numbers. Regression and Data export complete pairs when Y
  is selected. Distribution exports working X. The scatter plot also
  downloads separately as a PNG. Copy Markdown copies a summary table.

Quoted fields, doubled quotes, embedded newlines and comma, semicolon
or tab delimiters are supported. The browser treats a nonempty first row
without numbers as a header. A pasted numeric list on one line is one
series. For headerless files containing mixed text and numbers, a first
row with a numeric cell is retained as data.

**Remove outliers** drops values outside the original X Tukey fences.
**Log₁₀ scale** then excludes nonpositive values and transforms the rest.
Both operations preserve the original row indices and can be undone.
Independent comparisons use the entire transformed X and raw Y samples.
Use paired or independent tests only when the experimental design and
measurement units support them.

Files are processed in the browser. **Remember locally** stores the source
in browser storage between visits. Clear it from the import dialog. Switching
to an example clears the remembered file. Theme choice persists separately.
Use **S** for the solar example, **D** for the theme, and **Ctrl/⌘ + Enter**
to submit pasted data. **E** opens the export menu in Transit lab and A/B
lab, and downloads JSON from the four regular table views.

![StatLab fitting a regression with a prediction band to the sample solar data](docs/studio.png)

## C API highlights

```c
#include "stats_core.h"

StatsSummary s;
stats_summary(values, n, &s);

double lo, hi, mean;
stats_bootstrap_mean_ci(values, n, 2000, 1, 0.95, &lo, &hi, &mean);

double u, p;
stats_mannwhitney(x, nx, y, ny, &u, &p);   /* p is NaN if nx or ny < 8 */

double density;
stats_kde(values, n, x, &density);         /* Scott h = n^{-1/5} s */

double xs[50], dens[50];
stats_kde_grid(values, n, xs, 50, dens);

double sample_q[n], theo_q[n];
stats_normal_qq(values, n, sample_q, theo_q);

StatsInfluence diagnostics[n];
StatsRobustLine robust;
stats_influence(x, y, n, diagnostics);
stats_theil_sen(x, y, n, &robust);

StatsPrediction fit;
if (stats_predict(x, y, n, 2.5, 0.95, &fit) == STATS_OK) {
    /* fit.estimate, fit.mean_low/high, fit.prediction_low/high */
}

double p_t = stats_t_cdf(t, df);
double tcrit = stats_t_critical(0.95, df);

double F;
stats_ecdf(values, n, 4.5, &F);          /* (# <= 4.5) / n */

double acf[21];
stats_acf_series(values, n, 20, acf);    /* lags 0..20; requires 20 < n */

double D;
stats_ks_2samp(x, nx, y, ny, &D);        /* max |F_x − F_y| on pooled t */

double t_rel, df_rel;
stats_ttest_rel(x, y, n, &t_rel, &df_rel); /* paired; df = n-1 */

double dens = stats_normal_pdf(0.0, 0.0, 1.0); /* 0 if sd <= 0 */
```

NaN / error cases follow the existing `StatsStatus` contract and are
documented next to each prototype in [`include/stats_core.h`](include/stats_core.h).

## Test

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build
ctest --test-dir build --output-on-failure
npm test
```

`tests/reference_values_tests.cpp` asserts published definitions (not the
library’s own previous output). The Node tests check that `web/stats.js`
matches those C goldens for mean, median, stddev, Pearson, OLS,
Mann–Whitney, ECDF, ACF, two-sample KS, paired *t*, and the normal pdf
on shared fixtures. Native and JavaScript tests also cover hand-calculated
prediction bounds, incomplete rows, heavy tails and degenerate fits.
The transit tests cover a hand-built box that wraps across zero phase,
validation isolation and recovery of both simulated signals.

## Layout

```text
include/stats_core.h           C API
src/stats_core.c               C statistics implementation
src/box_search.c               C period search, masking and holdout estimates
src/main.cpp                   C++ CLI (`statlab`)
tests/                         C++ unit + reference-value tests
tests/js/                      Node tests for statistics and CSV handling
deepfield/                     Offline Discover and Singing Sea sources and build script
web/                           StatLab studio (index, CSS, JS, sample, 404)
examples/                      Sample CSVs
```

## License

MIT — see [LICENSE](LICENSE).
